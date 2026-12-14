// Resolves the price for a list of items within one scope: a matching row in
// `pricing` for that scope (model name matched case-insensitively) wins;
// otherwise the item's own manual_price is used. Announcements never have a
// price. The scope defaults to 'house' so existing callers are unchanged.
const { getSupabase } = require('./_supabase');

const ANNOUNCEMENT_TYPE = 'announcement';

function isAnnouncement(type) {
  return String(type || '').trim().toLowerCase() === ANNOUNCEMENT_TYPE;
}

async function attachPrices(items, scope = 'house') {
  if (!items.length) return items;

  const supabase = getSupabase();
  const { data: priceRows, error } = await supabase
    .from('pricing')
    .select('model_name, price')
    .eq('scope', scope);

  if (error) throw error;

  const priceMap = new Map(priceRows.map(row => [row.model_name.trim().toLowerCase(), Number(row.price)]));

  return items.map(item => {
    if (isAnnouncement(item.type)) {
      return { ...item, price: null, price_source: 'not_applicable' };
    }
    const matched = priceMap.get(String(item.model_name).trim().toLowerCase());
    const price = matched !== undefined ? matched : (item.manual_price !== null && item.manual_price !== undefined ? Number(item.manual_price) : null);
    return { ...item, price, price_source: matched !== undefined ? 'pricing_table' : (price !== null ? 'manual' : 'none') };
  });
}

const VALID_SECTIONS = ['stock', 'new', 'misc'];
// Types offered in the dashboard's dropdown by default. The `type` column
// accepts any non-empty string (up to 40 chars); this is only the picker list.
// 'announcement' is a reserved type: New-only, no price, no stock count.
const VALID_TYPES = ['phone', 'screen', 'screen_protector', 'pouch', 'engine', 'sub', 'other'];

module.exports = { attachPrices, VALID_SECTIONS, VALID_TYPES, ANNOUNCEMENT_TYPE, isAnnouncement };
