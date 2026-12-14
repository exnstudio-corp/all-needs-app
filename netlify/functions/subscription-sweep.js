// Scheduled daily (see the schedule below). Does four things:
//  1. Closes suspended accounts whose 48 days have run out, and records when.
//  2. Sends a renewal reminder when a plan is 3 days or less from renewing.
//  3. Sends an "expired" notice once a plan's period has passed. It does NOT
//     suspend automatically; suspension is always an admin decision.
//  4. Deletes messages older than their expiry (one month).
// planSweep() makes the decisions as a pure function so they can be tested.
const { getSupabase } = require('./_supabase');
const { effectiveStatus, closureTime, DAY_MS } = require('./_billing');
const { notify, notifyMerchant } = require('./_push');

const REMINDER_DAYS = 3;

function planSweep(merchants, now = Date.now()) {
  const actions = [];
  for (const m of merchants) {
    const eff = effectiveStatus(m, now);
    if (eff === 'closed' && m.status !== 'closed') {
      const closedAt = closureTime(m);
      actions.push({ type: 'close', id: m.id, closed_at: closedAt });
      actions.push({ type: 'message', id: m.id, kind: 'notice',
        body: 'Your All Needs account has been closed after 48 days of suspension. An activation fee of $0.20 per day now applies until it is reinstated. Contact All Needs to reinstate it.' });
    }
    if (m.status === 'active' && m.current_period_end) {
      const endIso = new Date(m.current_period_end).toISOString();
      const end = Date.parse(endIso);
      const daysLeft = Math.ceil((end - now) / DAY_MS);
      if (now < end && daysLeft <= REMINDER_DAYS && m.last_reminder_period !== endIso) {
        actions.push({ type: 'message', id: m.id, kind: 'renewal_due', period: endIso,
          body: `Your All Needs ${m.plan === 'premium' ? 'Premium' : 'Basic'} subscription renews in ${Math.max(daysLeft, 0)} day${daysLeft === 1 ? '' : 's'}. Please make your payment to keep your shop open.` });
        actions.push({ type: 'remember', id: m.id, field: 'last_reminder_period', period: endIso });
      }
      if (now >= end && m.last_expired_notice_period !== endIso) {
        actions.push({ type: 'message', id: m.id, kind: 'expired', period: endIso,
          body: `Your All Needs ${m.plan === 'premium' ? 'Premium' : 'Basic'} subscription has expired. Please renew to keep your shop running.` });
        actions.push({ type: 'remember', id: m.id, field: 'last_expired_notice_period', period: endIso });
      }
    }
  }
  return actions;
}

exports.planSweep = planSweep;

exports.handler = async () => {
  try {
    const supabase = getSupabase();
    const now = Date.now();
    const { data: merchants, error } = await supabase.from('merchants')
      .select('id, status, plan, suspended_at, closed_at, current_period_end, last_reminder_period, last_expired_notice_period');
    if (error) throw error;

    const actions = planSweep(merchants, now);
    let closed = 0, messages = 0;
    for (const a of actions) {
      if (a.type === 'close') {
        await supabase.from('merchants').update({ status: 'closed', closed_at: a.closed_at }).eq('id', a.id);
        closed++;
      } else if (a.type === 'message') {
        await supabase.from('merchant_messages').insert({ merchant_id: a.id, kind: a.kind, body: a.body });
        await notifyMerchant(a.id, { title: 'All Needs', body: a.body.slice(0, 120), url: './dashboard.html', tag: 'billing' });
        messages++;
      } else if (a.type === 'remember') {
        await supabase.from('merchants').update({ [a.field]: a.period }).eq('id', a.id);
      }
    }
    const { count } = await supabase.from('merchant_messages')
      .delete({ count: 'exact' }).lt('expires_at', new Date(now).toISOString());

    return { statusCode: 200, body: JSON.stringify({ closed, messages, expiredMessagesDeleted: count || 0 }) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
};

// Netlify Scheduled Function: once a day.
exports.config = { schedule: '@daily' };
