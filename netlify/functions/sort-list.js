// GET /api/sort-list  (dashboard only — Sort tab)
// Every non-announcement item currently listed on Stock, New, and/or
// Misc that belongs to the caller's OWN branch, with its resolved
// demand-priority threshold attached.
const { getSupabase } = require('./_supabase');
const { scopeFor } = require('./_scope');
const { getBranch } = require('./_auth');
const { attachThresholds } = require('./_thresholds');
const { ok, unauthorized, methodNotAllowed, serverError } = require('./_respond');

const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  if (!(await canDo(branch, 'sort', 'view'))) return denied();

  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('items')
      .select('id, type, model_name, stock_count, target, branch, updated_at')
      .eq('branch', branch)
      .not('target', 'eq', '{}')
      .neq('type', 'announcement')
      .order('model_name', { ascending: true });

    if (error) throw error;
    const withThresholds = await attachThresholds(data, scopeFor(branch));
    return ok({ items: withThresholds });
  } catch (err) {
    return serverError(err.message);
  }
};
