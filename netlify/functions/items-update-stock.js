// POST /api/items-update-stock  (dashboard only — Manage tab)
// body: { id, stock_count }
// Updates just the stock count for an item. Setting it to 0 does NOT
// delete the item or clear its target sections — items-list/items-search
// simply stop returning anything with stock_count = 0, so it disappears
// from Stock/New/Misc without losing its listing, model, or price data.
//
// Every read/write here is scoped to the caller's own branch (from the
// token, not the request body) so one branch's dashboard can never see
// or edit the other branch's item, even by guessing/replaying an id.
const { getSupabase } = require('./_supabase');
const { scopeFor } = require('./_scope');
const { getBranch } = require('./_auth');
const { notify } = require('./_push');
const { resolveThreshold, getThresholdMap } = require('./_thresholds');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
const { editableScopes } = require('./_ownership');
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  if (!(await canDo(branch, 'manage', 'write'))) return denied();

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return badRequest('Could not read that request.');
  }

  const { id, stock_count } = body;
  if (!id) return badRequest('Item id is required.');
  if (!Number.isInteger(stock_count) || stock_count < 0) {
    return badRequest('Stock count must be a whole number of 0 or more.');
  }

  try {
    const supabase = getSupabase();

    const { data: existing, error: readError } = await supabase
      .from('items')
      .select('type, model_name, stock_count, low_stock_since, branch')
      .eq('id', id)
      .in('branch', await editableScopes(branch))
      .single();

    if (readError) return badRequest('Item not found.');

    if (String(existing.type).trim().toLowerCase() === 'announcement') {
      return badRequest('Announcements don\u2019t have a stock count.');
    }

    const thresholdMap = await getThresholdMap(scopeFor(branch));
    const threshold = resolveThreshold(existing.model_name, thresholdMap);

    let low_stock_since = existing.low_stock_since;
    if (stock_count < threshold && !low_stock_since) {
      low_stock_since = new Date().toISOString();
    } else if (stock_count >= threshold) {
      low_stock_since = null;
    }

    const { data, error } = await supabase
      .from('items')
      .update({ stock_count, low_stock_since, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('branch', existing.branch)
      .select()
      .single();

    if (error) throw error;
    if (stock_count < threshold && stock_count > 0) {
      await notify(branch, { title: 'Low on stock', body: `Low on ${existing.model_name}. Remaining in stock: ${stock_count}.`, url: './dashboard.html', tag: 'low-stock' });
    }
    return ok({ item: data });
  } catch (err) {
    return serverError(err.message);
  }
};
