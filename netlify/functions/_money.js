// Zambia time is UTC+2 all year (no daylight saving).
const ZAMBIA_OFFSET = '+02:00';

// Start and end instants (ISO) for an inclusive Zambia-date range.
function zambiaRange(fromDate, toDate) {
  return {
    from: new Date(`${fromDate}T00:00:00${ZAMBIA_OFFSET}`).toISOString(),
    to: new Date(`${toDate}T23:59:59.999${ZAMBIA_OFFSET}`).toISOString()
  };
}

// The Zambia date of a moment, as YYYY-MM-DD.
function zambiaDate(ms) {
  return new Date(ms + 2 * 3600 * 1000).toISOString().slice(0, 10);
}

// "K870" for whole amounts, "K870.50" otherwise.
function kwachaText(amount) {
  const n = Number(amount);
  return 'K' + (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2));
}

// Percent difference of actual against ideal, rounded to one decimal.
function variancePercent(ideal, actual) {
  if (!ideal) return null;
  return Math.round(((actual - ideal) / ideal) * 1000) / 10;
}

module.exports = { zambiaRange, zambiaDate, kwachaText, variancePercent };
