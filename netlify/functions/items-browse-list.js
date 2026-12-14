// GET /api/items-browse-list?section=stock|new|misc  (dashboard, needs 'stock'/'new'/'misc' view)
// The items a login may see in one section, with prices and thresholds, and an
// `editable` flag saying whether this login may change each one. Replaces the
// public storefront list for the dashboard, so no login sees another owner's
// stock unless it is one of its own branches (read-only).
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
const { visibleScopes, editableScopes, ownerLabels } = require('./_ownership');
const { VALID_SECTIONS } = require('./_pricing');
const { attachOwnedPrices, attachOwnedThresholds } = require('./_owner-lookup');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  const section = (event.queryStringParameters || {}).section;
  if (!VALID_SECTIONS.includes(section)) return badRequest('Choose stock, new or misc.');
  if (!(await canDo(branch, section, 'view'))) return denied();
  try {
    const visible = await visibleScopes(branch);
    const editable = await editableScopes(branch);
    const { data, error } = await getSupabase()
      .from('items')
      .select('id, type, model_name, description, stock_count, target, images, manual_price, branch, created_at, is_bulk')
      .in('branch', visible)
      .contains('target', [section])
      .or('stock_count.gt.0,type.eq.announcement')
      .order('created_at', { ascending: false });
    if (error) throw error;
    const priced = await attachOwnedPrices(data || []);
    const withThresholds = await attachOwnedThresholds(priced);
    const label = await ownerLabels();
    return ok({ items: withThresholds.map(i => ({ ...i, editable: editable.includes(i.branch), own: i.branch === branch, owner_label: label(i.branch) })) });
  } catch (err) {
    return serverError(err.message);
  }
};
