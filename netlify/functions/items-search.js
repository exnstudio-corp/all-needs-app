// GET /api/items-search?q=phrase
// Public endpoint. Exact-phrase (substring) match across model name and
// description, case-insensitive, restricted to items currently listed in
// at least one section.
//
// Security note: the match itself is done in JS against a small,
// already-scoped result set (same target/stock filters as items-list),
// rather than interpolating the search phrase into a PostgREST filter
// string. Building a `.or('model_name.ilike.%<value>%')` string by hand
// would mean any comma, dot, or parenthesis the person typed becomes part
// of Postgrest's own filter syntax — a real (if narrow) injection surface
// into the query itself, not just the text it searches. Filtering in JS
// after the fact removes that risk entirely: the phrase is only ever
// compared as a plain string, never parsed as part of a query.
const { getSupabase } = require('./_supabase');
const { attachPrices } = require('./_pricing');
const { attachThresholds } = require('./_thresholds');
const { HOUSE_BRANCHES } = require('./_plans');
const { ok, badRequest, methodNotAllowed, serverError } = require('./_respond');

const MAX_QUERY_LENGTH = 100;
const MAX_RESULTS = 60;

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();

  const q = ((event.queryStringParameters || {}).q || '').trim();
  if (!q) return badRequest('A search phrase is required.');
  if (q.length > MAX_QUERY_LENGTH) return badRequest('Search phrase is too long.');

  const needle = q.toLowerCase();

  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('items')
      .select('id, type, model_name, description, stock_count, target, images, manual_price, branch, created_at')
      .not('target', 'eq', '{}')
      .in('branch', HOUSE_BRANCHES)
      .or('stock_count.gt.0,type.eq.announcement') // out-of-stock (0) items are hidden from public search; announcements are exempt
      .order('created_at', { ascending: false });

    if (error) throw error;

    const matches = data
      .filter(item =>
        String(item.model_name || '').toLowerCase().includes(needle) ||
        String(item.description || '').toLowerCase().includes(needle)
      )
      .slice(0, MAX_RESULTS);

    const withPrices = await attachPrices(matches);
    const withThresholds = await attachThresholds(withPrices);
    return ok({ items: withThresholds, query: q });
  } catch (err) {
    return serverError(err.message);
  }
};
