// POST /api/billing-request  (client or branch login)
// body: { plan, billing, payment_method }
// Records a plan change for the admin to confirm after payment. Allowed only
// when 3 days or less remain on the current period, or after expiry.
const crypto = require('crypto');
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { effectiveStatus } = require('./_billing');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError, json } = require('./_respond');

const CHANGE_WINDOW_DAYS = 3;
const PRICES = { basic: { monthly: 19 }, premium: { monthly: 50, yearly: 500 } };

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }
  const plan = String(body.plan || '');
  const billing = plan === 'premium' ? String(body.billing || '') : 'monthly';
  const method = String(body.payment_method || '');
  if (!PRICES[plan] || !PRICES[plan][billing]) return badRequest('Choose a valid plan and billing period.');
  if (!['mtn', 'airtel'].includes(method)) return badRequest('Choose a payment method (MTN or Airtel).');
  try {
    const supabase = getSupabase();
    const owner = /^m_/.test(branch) ? branch
      : (await supabase.from('branches').select('merchant_id').eq('id', branch).single()).data?.merchant_id;
    if (!owner) return badRequest('Billing is for client accounts.');
    const { data: m, error } = await supabase.from('merchants')
      .select('id, business_name, first_name, last_name, email, whatsapp, plan, billing, status, suspended_at, closed_at, current_period_end')
      .eq('id', owner).single();
    if (error || !m) return badRequest('Account not found.');
    if (effectiveStatus(m) !== 'active') return json(403, { error: 'Your account is not active. Contact All Needs.' });
    const now = Date.now();
    const end = m.current_period_end ? Date.parse(m.current_period_end) : null;
    const expired = end !== null && now >= end;
    const daysLeft = end === null ? 0 : Math.ceil((end - now) / 86400000);
    if (!(expired || daysLeft <= CHANGE_WINDOW_DAYS)) {
      return json(403, { error: `You can change your plan when 3 days or less remain. ${daysLeft} days remain.` });
    }
    const reference = 'AN-' + crypto.randomBytes(4).toString('hex').toUpperCase();
    const data = {
      kind: 'upgrade', merchant_id: m.id, business_name: m.business_name, first_name: m.first_name, last_name: m.last_name,
      email: m.email, whatsapp: m.whatsapp, plan, billing, payment_method: method,
      amount_usd: PRICES[plan][billing], from_plan: m.plan, from_billing: m.billing
    };
    const { error: insErr } = await supabase.from('signup_requests').insert({ reference, data });
    if (insErr) throw insErr;
    return ok({ reference, amount_usd: PRICES[plan][billing], message: 'Request received.' });
  } catch (err) {
    return serverError('Could not send the request. Please try again.');
  }
};
