// GET /api/items-manage-list  (dashboard, needs 'manage' view)
// Every item the login may see on Manage, one row each, with `editable`.
// Includes zero-stock items (Manage is where they are restocked).
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
const { visibleScopes, editableScopes, ownerLabels } = require('./_ownership');
const { attachOwnedThresholds } = require('./_owner-lookup');
const { ok, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  if (!(await canDo(branch, 'manage', 'view'))) return denied();
  try {
    const visible = await visibleScopes(branch);
    const editable = await editableScopes(branch);
    const { data, error } = await getSupabase()
      .from('items')
      .select('id, type, model_name, stock_count, target, branch, updated_at, is_bulk')
      .in('branch', visible)
      .not('target', 'eq', '{}')
      .neq('type', 'announcement')
      .order('model_name', { ascending: true });
    if (error) throw error;
    const withThresholds = await attachOwnedThresholds(data || []);
    const label = await ownerLabels();
    return ok({ items: withThresholds.map(i => ({ ...i, editable: editable.includes(i.branch), own: i.branch === branch, owner_label: label(i.branch) })) });
  } catch (err) {
    return serverError(err.message);
  }
};
