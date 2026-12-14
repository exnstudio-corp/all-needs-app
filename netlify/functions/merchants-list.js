// GET /api/merchants-list  (main/admin only)
// Client accounts with their effective status, renewal date and any
// activation fee owed. Password hashes are never returned.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { effectiveStatus, owedFeeCents } = require('./_billing');
const { ok, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  if (getBranch(event) !== 'main') return unauthorized();
  try {
    const { data, error } = await getSupabase()
      .from('merchants')
      .select('id, username, first_name, last_name, business_name, business_type, email, whatsapp, plan, billing, status, suspended_at, closed_at, fees_paid_cents, current_period_end, created_at')
      .order('created_at', { ascending: false });
    if (error) throw error;
    const now = Date.now();
    const merchants = data.map(m => {
      const eff = effectiveStatus(m, now);
      return { ...m, status: eff, fee_owed_cents: owedFeeCents(m, now) };
    });
    return ok({ merchants });
  } catch (err) {
    return serverError(err.message);
  }
};
