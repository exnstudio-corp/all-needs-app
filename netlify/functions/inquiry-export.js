// GET /api/inquiry-export?since=ISO_DATETIME  (dashboard only)
// Powers "Create Inquiry" in the Inbox: every stock item that has been
// depleted (0) or fallen under ITS OWN per-model threshold (dashboard ->
// Sort), since the merchant-chosen start date/time. Only items — never
// suggestion messages — feed this export.
const { getSupabase } = require('./_supabase');
const { scopeFor } = require('./_scope');
const { getBranch } = require('./_auth');
const { resolveThreshold, getThresholdMap } = require('./_thresholds');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();

  const since = (event.queryStringParameters || {}).since;
  if (!since) return badRequest('A start date & time is required.');

  const sinceDate = new Date(since);
  if (isNaN(sinceDate.getTime())) return badRequest('That start date & time could not be read.');

  try {
    const supabase = getSupabase();
    const [{ data: candidates, error }, thresholdMap] = await Promise.all([
      supabase
        .from('items')
        .select('id, model_name, stock_count, low_stock_since')
        .eq('branch', branch)
        .not('target', 'eq', '{}')
        .neq('type', 'announcement')
        .gte('low_stock_since', sinceDate.toISOString()),
      getThresholdMap(scopeFor(branch))
    ]);

    if (error) throw error;

    const items = candidates
      .filter(item => item.stock_count < resolveThreshold(item.model_name, thresholdMap))
      .sort((a, b) => a.stock_count - b.stock_count)
      .map(i => ({ model_name: i.model_name, stock_count: i.stock_count }));

    return ok({ since: sinceDate.toISOString(), items });
  } catch (err) {
    return serverError(err.message);
  }
};
