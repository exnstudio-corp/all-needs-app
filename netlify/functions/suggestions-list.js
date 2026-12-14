// GET /api/suggestions-list  (dashboard Inbox only)
// Suggestions have no branch of their own (a client submits one to the
// shop as a whole) so both dashboards share the same inbox of them.
// Low-stock alerts ARE branch-specific — they're about that branch's own
// inventory.
// Returns client suggestions plus synthetic low-stock alerts for any
// currently-listed, non-announcement item under ITS OWN per-model
// threshold (dashboard -> Sort; falls back to the app default if the
// model has no custom value). Alerts fall out of the list on their own
// 48 hours after the item first went low, and suggestions older than 3
// weeks are excluded (the scheduled cleanup-suggestions function deletes
// them outright around the same time).
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { resolveThreshold, getThresholdMap } = require('./_thresholds');
const { ok, unauthorized, methodNotAllowed, serverError } = require('./_respond');

const ALERT_WINDOW_HOURS = 48;
const SUGGESTION_MAX_AGE_DAYS = 21;

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  // Client accounts get their own low-stock alerts (below) but no shop-wide
  // suggestions, which belong to the house inbox.
  const { isHouse } = require('./_plans');
  const showSuggestions = isHouse(branch);

  try {
    const supabase = getSupabase();

    const suggestionCutoff = new Date(Date.now() - SUGGESTION_MAX_AGE_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const alertCutoff = new Date(Date.now() - ALERT_WINDOW_HOURS * 60 * 60 * 1000).toISOString();

    const [{ data: suggestions, error: sErr }, { data: candidates, error: iErr }, thresholdMap] = await Promise.all([
      supabase
        .from('suggestions')
        .select('id, message, contact, is_read, created_at')
        .gte('created_at', suggestionCutoff)
        .order('created_at', { ascending: false }),
      supabase
        .from('items')
        .select('id, model_name, stock_count, low_stock_since')
        .eq('branch', branch)
        .not('target', 'eq', '{}')
        .neq('type', 'announcement')
        .gte('low_stock_since', alertCutoff),
      getThresholdMap('house')
    ]);

    if (sErr) throw sErr;
    if (iErr) throw iErr;

    const alerts = candidates
      .filter(item => item.stock_count < resolveThreshold(item.model_name, thresholdMap))
      .map(item => ({
        id: `low-stock-${item.id}`,
        type: 'low_stock',
        message: `Low on ${item.model_name}. Remaining in stock: ${item.stock_count}.`,
        item_id: item.id,
        stock_count: item.stock_count
      }));

    return ok({ suggestions: showSuggestions ? suggestions : [], alerts });
  } catch (err) {
    return serverError(err.message);
  }
};
