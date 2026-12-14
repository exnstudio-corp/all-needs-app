// POST /api/pricing-set  (dashboard only)
// body: { model_name, price }
// Upserts a price in the caller's own scope. Per-model pricing is a Premium
// feature; Basic accounts set a price on each item instead.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { scopeFor } = require('./_scope');
const { allowed } = require('./_plans');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError, json } = require('./_respond');

const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  if (!(await canDo(branch, 'pricing', 'write'))) return denied();
  if (!(await allowed(branch, 'per_model_pricing'))) {
    return json(403, { error: 'Per-model pricing is included in the Premium plan. Set prices on each item instead.' });
  }
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }
  const { model_name, price } = body;
  if (!model_name || !String(model_name).trim()) return badRequest('Model name is required.');
  if (price === undefined || price === null || isNaN(price) || Number(price) < 0) {
    return badRequest('Price must be a positive number.');
  }
  try {
    const { data, error } = await getSupabase()
      .from('pricing')
      .upsert(
        { model_name: String(model_name).trim(), scope: scopeFor(branch), price: Number(price), updated_at: new Date().toISOString() },
        { onConflict: 'scope,model_name' }
      )
      .select().single();
    if (error) throw error;
    return ok({ pricing: data });
  } catch (err) {
    return serverError(err.message);
  }
};
