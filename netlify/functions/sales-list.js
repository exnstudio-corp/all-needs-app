// GET /api/sales-list?from=YYYY-MM-DD&to=YYYY-MM-DD  (any dashboard login)
// The sales this login may see: the main account sees every sale (SALES inbox);
// everyone else sees sales of items in its own jurisdiction.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { editableScopes } = require('./_ownership');
const { zambiaRange } = require('./_money');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  const q = event.queryStringParameters || {};
  let query = getSupabase().from('sales').select('id, branch, sold_by, model_name, units, listed_price, unit_price, sold_at')
    .order('sold_at', { ascending: false }).limit(500);
  if (q.from || q.to) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(q.from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(q.to || '')) return badRequest('Choose both dates.');
    const r = zambiaRange(q.from, q.to);
    query = query.gte('sold_at', r.from).lte('sold_at', r.to);
  }
  try {
    if (branch !== 'main') query = query.in('branch', await editableScopes(branch));
    const { data, error } = await query;
    if (error) throw error;
    return ok({ sales: data || [] });
  } catch (err) {
    return serverError(err.message);
  }
};
