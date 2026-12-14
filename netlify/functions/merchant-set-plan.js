// POST /api/merchant-set-plan  (main/admin only)
// body: { id, plan: 'basic'|'premium', billing: 'monthly'|'yearly' }
// Changes a client's plan. Upgrades and downgrades take effect immediately.
// (Renewal dates and proration are handled by the billing stage.)
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');
const { periodEndFrom } = require('./_billing');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  if (getBranch(event) !== 'main') return unauthorized();
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }
  const { id, plan, billing } = body;
  if (!/^m_[a-f0-9]{12}$/.test(String(id || ''))) return badRequest('Choose a valid client account.');
  if (!['basic', 'premium'].includes(plan)) return badRequest('Plan must be basic or premium.');
  const period = plan === 'premium' ? (billing === 'yearly' ? 'yearly' : 'monthly') : 'monthly';
  try {
    const { data, error } = await getSupabase()
      .from('merchants').update({ plan, billing: period, current_period_end: periodEndFrom(new Date().toISOString(), period) }).eq('id', id)
      .select('id, plan, billing, status').single();
    if (error || !data) return badRequest('That account was not found.');
    return ok({ merchant: data });
  } catch (err) {
    return serverError(err.message);
  }
};
