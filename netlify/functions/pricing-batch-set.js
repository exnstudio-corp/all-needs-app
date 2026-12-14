// POST /api/pricing-batch-set  (dashboard only — Manage "set uniform price")
// body: { model_names: [...], price }
// Sets one price across the given models in the caller's own scope.
// Per-model pricing is a Premium feature.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { scopeFor } = require('./_scope');
const { allowed } = require('./_plans');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError, json } = require('./_respond');

const MAX_MODELS = 200;

const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  if (!(await canDo(branch, 'pricing', 'write'))) return denied();
  if (!(await allowed(branch, 'per_model_pricing'))) {
    return json(403, { error: 'Per-model pricing is included in the Premium plan.' });
  }
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }
  const { model_names, price } = body;
  if (!Array.isArray(model_names) || model_names.length === 0) return badRequest('Select at least one item to price.');
  if (model_names.length > MAX_MODELS) return badRequest(`You can price at most ${MAX_MODELS} models at once.`);
  if (price === undefined || price === null || isNaN(price) || Number(price) < 0) {
    return badRequest('Price must be a positive number.');
  }
  const uniqueModels = Array.from(new Set(model_names.map(m => String(m).trim()).filter(Boolean)));
  if (!uniqueModels.length) return badRequest('Select at least one item to price.');
  const now = new Date().toISOString();
  const scope = scopeFor(branch);
  const rows = uniqueModels.map(model_name => ({ model_name, scope, price: Number(price), updated_at: now }));
  try {
    const { data, error } = await getSupabase()
      .from('pricing').upsert(rows, { onConflict: 'scope,model_name' }).select();
    if (error) throw error;
    return ok({ pricing: data });
  } catch (err) {
    return serverError(err.message);
  }
};
