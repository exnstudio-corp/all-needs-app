// GET /api/billing-status  (client or branch login)
// The client's plan, renewal date, and whether a plan change is allowed now.
// A change is allowed only when 3 days or less remain, or after expiry.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { effectiveStatus } = require('./_billing');
const { ok, unauthorized, methodNotAllowed, serverError, badRequest } = require('./_respond');

const CHANGE_WINDOW_DAYS = 3;

async function ownerOf(tenant) {
  if (/^m_/.test(tenant)) return tenant;
  if (/^b_/.test(tenant)) {
    const { data } = await getSupabase().from('branches').select('merchant_id').eq('id', tenant).single();
    return data ? data.merchant_id : null;
  }
  return null; // house accounts have no billing
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  try {
    const owner = await ownerOf(branch);
    if (!owner) return badRequest('Billing is for client accounts.');
    const { data: m, error } = await getSupabase().from('merchants')
      .select('id, username, business_name, plan, billing, status, suspended_at, closed_at, current_period_end').eq('id', owner).single();
    if (error || !m) return badRequest('Account not found.');
    const now = Date.now();
    const end = m.current_period_end ? Date.parse(m.current_period_end) : null;
    const daysLeft = end === null ? null : Math.ceil((end - now) / 86400000);
    const expired = end !== null && now >= end;
    const canChange = expired || (daysLeft !== null && daysLeft <= CHANGE_WINDOW_DAYS);
    return ok({
      business_name: m.business_name,
      plan: m.plan,
      billing: m.billing,
      status: effectiveStatus(m, now),
      current_period_end: m.current_period_end,
      days_left: daysLeft,
      expired,
      can_change: canChange,
      change_window_days: CHANGE_WINDOW_DAYS
    });
  } catch (err) {
    return serverError('Could not load billing details.');
  }
};
