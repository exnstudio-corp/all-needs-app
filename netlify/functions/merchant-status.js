// POST /api/merchant-status  (main/admin only)
// body: { id, action: 'suspend' | 'unsuspend', confirm: true, clear_fees?: true }
//
// suspend   — active -> suspended. The 48-day countdown starts now.
// unsuspend — suspended -> active, or closed -> active once the activation
//             fee has been cleared (clear_fees: true records the full amount
//             owed as paid). Every change needs confirm: true, which the
//             dashboard only sends after an explicit yes.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { effectiveStatus, accruedFeeCents, owedFeeCents } = require('./_billing');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  if (getBranch(event) !== 'main') return unauthorized();

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }
  const { id, action, confirm, clear_fees } = body;
  if (!/^m_[a-f0-9]{12}$/.test(String(id || ''))) return badRequest('Choose a valid client account.');
  if (confirm !== true) return badRequest('Confirm the change first.');
  if (!['suspend', 'unsuspend'].includes(action)) return badRequest('Action must be suspend or unsuspend.');

  try {
    const supabase = getSupabase();
    const { data: m, error } = await supabase.from('merchants')
      .select('id, status, suspended_at, closed_at, fees_paid_cents').eq('id', id).single();
    if (error || !m) return badRequest('That account was not found.');
    const now = new Date();
    const current = effectiveStatus(m, now.getTime());

    if (action === 'suspend') {
      if (current !== 'active') return badRequest('Only an active account can be suspended.');
      const { data, error: upErr } = await supabase.from('merchants')
        .update({ status: 'suspended', suspended_at: now.toISOString() }).eq('id', id)
        .select('id, status, suspended_at').single();
      if (upErr) throw upErr;
      return ok({ merchant: data });
    }

    // unsuspend
    if (current === 'active') return badRequest('This account is already active.');
    if (current === 'closed') {
      const owed = owedFeeCents({ ...m, status: 'closed' }, now.getTime());
      if (owed > 0 && clear_fees !== true) {
        return badRequest(`Clear the activation fee first ($${(owed / 100).toFixed(2)} owed). Confirm payment to reinstate.`);
      }
      const accrued = accruedFeeCents({ ...m, status: 'closed' }, now.getTime());
      const { data, error: upErr } = await supabase.from('merchants')
        .update({ status: 'active', suspended_at: null, closed_at: null, fees_paid_cents: accrued })
        .eq('id', id).select('id, status').single();
      if (upErr) throw upErr;
      return ok({ merchant: data, fee_cleared_cents: owed });
    }
    const { data, error: upErr } = await supabase.from('merchants')
      .update({ status: 'active', suspended_at: null }).eq('id', id).select('id, status').single();
    if (upErr) throw upErr;
    return ok({ merchant: data });
  } catch (err) {
    return serverError('Could not change the account status. Nothing was changed.');
  }
};
