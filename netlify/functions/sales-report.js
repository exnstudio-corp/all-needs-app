// GET /api/sales-report?from=YYYY-MM-DD&to=YYYY-MM-DD  (any dashboard login)
// The sales report for a date range (Zambia dates), for the caller's jurisdiction
// (the main account sees everything). Expected cash is the listed prices; it is
// left blank if any sold item had no price. Actual cash is what was charged.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { editableScopes } = require('./_ownership');
const { zambiaRange, kwachaText, variancePercent } = require('./_money');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  const q = event.queryStringParameters || {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(q.from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(q.to || '')) return badRequest('Choose both dates.');
  if (q.from > q.to) return badRequest('The start date must be before the end date.');
  try {
    const r = zambiaRange(q.from, q.to);
    let query = getSupabase().from('sales')
      .select('model_name, units, listed_price, unit_price, sold_at, branch')
      .gte('sold_at', r.from).lte('sold_at', r.to).order('sold_at', { ascending: true });
    if (branch !== 'main') query = query.in('branch', await editableScopes(branch));
    const { data, error } = await query;
    if (error) throw error;
    const rows = data || [];

    const lines = rows.map(s => {
      const actual = s.units * Number(s.unit_price);
      const ideal = s.listed_price === null || s.listed_price === undefined ? null : s.units * Number(s.listed_price);
      return {
        model: s.model_name, units: s.units, sold_at: s.sold_at,
        listed_price: s.listed_price === null ? null : Number(s.listed_price),
        unit_price: Number(s.unit_price),
        ideal, actual,
        variance_pct: ideal === null ? null : variancePercent(ideal, actual)
      };
    });
    const actualTotal = lines.reduce((sum, l) => sum + l.actual, 0);
    const anyMissing = lines.some(l => l.ideal === null);
    const expectedTotal = lines.length && !anyMissing ? lines.reduce((sum, l) => sum + l.ideal, 0) : null;
    const expectedBlank = lines.length === 0 || anyMissing;
    const conclusion = [
      expectedBlank ? 'Cash expected: (blank — some sold items had no listed price)' : `Cash expected: ${kwachaText(expectedTotal)} (ideal, from listed prices)`,
      `Cash at hand: ${kwachaText(actualTotal)} (real, from the sales)`
    ];
    return ok({
      from: q.from, to: q.to, count: lines.length, lines,
      expected_total: expectedBlank ? null : expectedTotal,
      actual_total: actualTotal,
      variance_pct: expectedBlank ? null : variancePercent(expectedTotal, actualTotal),
      conclusion
    });
  } catch (err) {
    return serverError('Could not build the report.');
  }
};
