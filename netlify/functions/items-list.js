// GET /api/items-list?section=stock|new|misc
// Public endpoint. Returns only items currently listed in that section.
const { getSupabase } = require('./_supabase');
const { attachPrices, VALID_SECTIONS } = require('./_pricing');
const { attachThresholds } = require('./_thresholds');
const { HOUSE_BRANCHES } = require('./_plans');
const { ok, badRequest, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();

  const section = (event.queryStringParameters || {}).section;
  if (!VALID_SECTIONS.includes(section)) {
    return badRequest(`section must be one of: ${VALID_SECTIONS.join(', ')}`);
  }

  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('items')
      .select('id, type, model_name, description, stock_count, target, images, manual_price, branch, created_at, is_bulk')
      .contains('target', [section])
      .in('branch', HOUSE_BRANCHES)
      .or('stock_count.gt.0,type.eq.announcement') // announcements bypass the stock filter — they have no stock concept
      .order('created_at', { ascending: false });

    if (error) throw error;

    const withPrices = await attachPrices(data);
    const withThresholds = await attachThresholds(withPrices);
    return ok({ items: withThresholds });
  } catch (err) {
    return serverError(err.message);
  }
};
