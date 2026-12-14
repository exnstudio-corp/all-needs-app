// GET /api/pricing-list  (dashboard only)
// The model prices for the caller's own scope: house branches see the house
// list; a client sees only its own.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { scopeFor } = require('./_scope');
const { ok, unauthorized, methodNotAllowed, serverError } = require('./_respond');

const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  if (!(await canDo(branch, 'pricing', 'view'))) return denied();
  try {
    const { data, error } = await getSupabase()
      .from('pricing')
      .select('id, model_name, price, updated_at')
      .eq('scope', scopeFor(branch))
      .order('model_name', { ascending: true });
    if (error) throw error;
    return ok({ pricing: data });
  } catch (err) {
    return serverError(err.message);
  }
};
