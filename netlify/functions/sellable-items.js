// GET /api/sellable-items  (any dashboard login)
// Items this login may sell: only ones in its own jurisdiction, with stock.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { editableScopes, ownerLabels } = require('./_ownership');
const { attachOwnedPrices, attachOwnedThresholds } = require('./_owner-lookup');
const { ok, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  try {
    const scopes = await editableScopes(branch);
    const { data, error } = await getSupabase().from('items')
      .select('id, type, model_name, description, stock_count, target, images, manual_price, branch, is_bulk')
      .in('branch', scopes).gt('stock_count', 0).neq('type', 'announcement')
      .order('model_name', { ascending: true });
    if (error) throw error;
    const priced = await attachOwnedPrices(data || []);
    const withThresholds = await attachOwnedThresholds(priced);
    const label = await ownerLabels();
    const items = withThresholds.map(i => ({ ...i, own: i.branch === branch, owner_label: label(i.branch) }));
    return ok({ items });
  } catch (err) {
    return serverError(err.message);
  }
};
