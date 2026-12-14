// Prices and demand thresholds follow the item's OWNER, not the viewer.
// A branch's items use the branch's own price/threshold when it has one, and
// otherwise fall back to its client's. A client's and the house's items use
// their own scope. Callers pass items that carry `branch`.
const { getSupabase } = require('./_supabase');
const { scopeFor } = require('./_scope');
const { DEFAULT_LOW_STOCK_THRESHOLD } = require('./_thresholds');

async function parentScopeOf(branch) {
  if (!/^b_/.test(branch)) return null;
  const { data } = await getSupabase().from('branches').select('merchant_id').eq('id', branch).single();
  return data ? data.merchant_id : null;
}

// Map of scope -> Map(model -> value), loaded once for every scope needed.
async function loadRows(table, valueColumn, scopes) {
  const supabase = getSupabase();
  const out = new Map();
  for (const scope of scopes) {
    const { data, error } = await supabase.from(table).select(`model_name, ${valueColumn}`).eq('scope', scope);
    if (error) throw error;
    out.set(scope, new Map((data || []).map(r => [String(r.model_name).trim().toLowerCase(), Number(r[valueColumn])])));
  }
  return out;
}

// Returns, for each item, the ordered list of scopes to try (owner first).
async function scopeChain(items) {
  const chains = new Map();
  for (const item of items) {
    if (chains.has(item.branch)) continue;
    const own = scopeFor(item.branch);
    const parent = /^b_/.test(item.branch) ? scopeFor(await parentScopeOf(item.branch)) : null;
    chains.set(item.branch, [own, parent].filter(Boolean));
  }
  return chains;
}

async function attachOwned(items, table, valueColumn, resultKey, fallback) {
  if (!items.length) return items;
  const chains = await scopeChain(items);
  const scopes = Array.from(new Set([].concat(...Array.from(chains.values()))));
  const rows = await loadRows(table, valueColumn, scopes);
  return items.map(item => {
    const key = String(item.model_name).trim().toLowerCase();
    let value = null;
    for (const scope of chains.get(item.branch) || []) {
      const map = rows.get(scope);
      if (map && map.has(key)) { value = map.get(key); break; }
    }
    return { ...item, [resultKey]: value === null ? fallback(item) : value };
  });
}

// Price per item: owner's pricing row, else client's, else the item's own manual price.
async function attachOwnedPrices(items) {
  const priced = await attachOwned(items, 'pricing', 'price', 'price', () => null);
  return priced.map((item, idx) => {
    const original = items[idx];
    const hasRow = item.price !== null;
    const manual = original.manual_price !== null && original.manual_price !== undefined ? Number(original.manual_price) : null;
    const price = hasRow ? item.price : manual;
    const isAnnouncement = String(original.type || '').toLowerCase() === 'announcement';
    return { ...original, price: isAnnouncement ? null : price, price_source: hasRow ? 'pricing_table' : (manual !== null ? 'manual' : 'none') };
  });
}

async function attachOwnedThresholds(items) {
  return attachOwned(items, 'stock_thresholds', 'threshold', 'low_stock_threshold', () => DEFAULT_LOW_STOCK_THRESHOLD);
}

module.exports = { attachOwnedPrices, attachOwnedThresholds, parentScopeOf };
