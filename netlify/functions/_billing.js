// Subscription and suspension rules. Pure functions (no I/O) so the money
// and timing rules can be tested directly.
//
// - A suspended account has 48 days. After that it is closed.
// - From closure, an activation fee of $0.20 (20 cents) accrues per full day
//   until the account is reinstated. The fee is paid off by an admin, who
//   records the amount cleared; reinstatement is refused while any is owed.
// - Renewal periods: monthly = 1 month, yearly = 1 year from the period start.

const DAY_MS = 24 * 60 * 60 * 1000;
const SUSPENSION_DAYS = 48;
const FEE_CENTS_PER_DAY = 20;

// The status a merchant has right now, taking the 48-day rule into account
// even before the daily job has written 'closed' to the row.
function effectiveStatus(merchant, now = Date.now()) {
  if (!merchant) return null;
  if (merchant.status === 'closed') return 'closed';
  if (merchant.status === 'suspended' && merchant.suspended_at) {
    const elapsed = now - new Date(merchant.suspended_at).getTime();
    if (elapsed >= SUSPENSION_DAYS * DAY_MS) return 'closed';
  }
  return merchant.status;
}

// When a suspended account closes (suspension start + 48 days).
function closureTime(merchant) {
  return new Date(new Date(merchant.suspended_at).getTime() + SUSPENSION_DAYS * DAY_MS).toISOString();
}

// Total activation fee accrued in cents since closure, whole days only.
function accruedFeeCents(merchant, now = Date.now()) {
  if (!merchant || effectiveStatus(merchant, now) !== 'closed') return 0;
  const since = merchant.closed_at || closureTime(merchant);
  const days = Math.floor((now - new Date(since).getTime()) / DAY_MS);
  return Math.max(0, days) * FEE_CENTS_PER_DAY;
}

// Fee still owed in cents = accrued minus what has been paid off.
function owedFeeCents(merchant, now = Date.now()) {
  return Math.max(0, accruedFeeCents(merchant, now) - Number(merchant.fees_paid_cents || 0));
}

// New period end after a plan is set: now + 1 month (monthly) or + 1 year.
function periodEndFrom(start, billing) {
  const d = new Date(start);
  const day = d.getUTCDate();
  const monthsToAdd = billing === 'yearly' ? 12 : 1;
  // Move to the 1st of the target month, then clamp the day to that month's
  // length (31 Jan + 1 month = 28/29 Feb; 29 Feb + 1 year = 28 Feb).
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + monthsToAdd);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.toISOString();
}

module.exports = {
  effectiveStatus, closureTime, accruedFeeCents, owedFeeCents, periodEndFrom,
  SUSPENSION_DAYS, FEE_CENTS_PER_DAY, DAY_MS
};
