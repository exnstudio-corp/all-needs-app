// POST /api/sell-confirm  (any dashboard login, only for items in its jurisdiction)
// body: { item_id, units, unit_price }
// Takes the units off the item's stock, records the sale, and notifies the item's
// owning branch (only that branch's devices). Stock never goes below zero.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { editableScopes } = require('./_ownership');
const { attachOwnedPrices, attachOwnedThresholds } = require('./_owner-lookup');
const { notify, notifyMerchant } = require('./_push');
const { kwachaText } = require('./_money');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }
  const clientRequestId = String(body.client_request_id || '').slice(0, 64);
  const itemId = String(body.item_id || '');
  const units = Number(body.units);
  if (!/^[0-9a-f-]{36}$/i.test(itemId)) return badRequest('Choose an item to sell.');
  if (!Number.isInteger(units) || units < 1) return badRequest('Enter how many units were sold (1 or more).');
  const hasPrice = body.unit_price !== undefined && body.unit_price !== null && body.unit_price !== '';
  const priceIn = hasPrice ? Number(body.unit_price) : null;
  if (hasPrice && (!Number.isFinite(priceIn) || priceIn < 0)) return badRequest('The price must be zero or more.');

  try {
    const supabase = getSupabase();
    // A retry of a sale that was already recorded returns that sale, unchanged.
    if (clientRequestId) {
      const { data: prior } = await supabase.from('sales').select('*')
        .eq('branch_key', branch).eq('client_request_id', clientRequestId).maybeSingle();
      if (prior) return ok({ sale: prior, stock_left: null, total: prior.units * prior.unit_price, duplicate: true });
    }
    const scopes = await editableScopes(branch);
    const { data: item, error } = await supabase.from('items')
      .select('id, type, model_name, stock_count, target, images, manual_price, branch, low_stock_since')
      .eq('id', itemId).in('branch', scopes).single();
    if (error || !item) return badRequest('That item is not in your jurisdiction, so it cannot be sold here.');
    if (String(item.type).toLowerCase() === 'announcement') return badRequest('Announcements cannot be sold.');
    if (units > Number(item.stock_count)) return badRequest(`Only ${item.stock_count} left in stock.`);

    const [priced] = await attachOwnedPrices([item]);
    const [withThreshold] = await attachOwnedThresholds([priced]);
    const listed = withThreshold.price;
    const price = hasPrice ? priceIn : listed;
    if (price === null || price === undefined) return badRequest('Enter the price per unit.');

    const newStock = Number(item.stock_count) - units;
    const threshold = withThreshold.low_stock_threshold;
    const now = new Date().toISOString();
    const lowSince = newStock < threshold ? (item.low_stock_since || now) : null;
    // Only update if the stock is still what we read (guards against two sales at once).
    const { data: updated, error: upErr } = await supabase.from('items')
      .update({ stock_count: newStock, low_stock_since: lowSince, updated_at: now })
      .eq('id', item.id).eq('stock_count', item.stock_count).select('id').maybeSingle();
    if (upErr) throw upErr;
    if (!updated) return badRequest('The stock changed while you were selling. Refresh and try again.');

    const { data: sale, error: saleErr } = await supabase.from('sales').insert({
      branch: item.branch, sold_by: branch, item_id: item.id, model_name: item.model_name,
      client_request_id: clientRequestId || null, branch_key: clientRequestId ? branch : null,
      units, listed_price: listed, unit_price: price, sold_at: now
    }).select().single();
    if (saleErr) throw saleErr;

    const message = `${units} × ${item.model_name} sold at ${kwachaText(price)} each (${kwachaText(units * price)}). ${newStock} left.`;
    const payload = { title: 'Sale confirmed', body: message, url: './dashboard.html', tag: 'sale' };
    if (/^m_/.test(item.branch)) await notifyMerchant(item.branch, payload);
    else await notify(item.branch, payload);
    // The Main account is told about every sale made outside its own shop, even
    // when its dashboard is closed or logged out: its devices receive the push.
    if (item.branch !== 'main') await notify('main', { ...payload, title: 'Sale at ' + (item.branch === 'new_station' ? 'New Station' : item.branch === 'left_corner' ? 'Left Corner' : 'a branch') });

    return ok({ sale, stock_left: newStock, total: units * price, listed_total: listed === null ? null : units * listed });
  } catch (err) {
    return serverError('Could not record the sale. Nothing was changed.');
  }
};
