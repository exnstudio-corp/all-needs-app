// Per-model "demand priority" thresholds, within one scope ('house' by
// default, or a client's id). A model with no custom row falls back to
// DEFAULT_LOW_STOCK_THRESHOLD.
const { getSupabase } = require('./_supabase');

const DEFAULT_LOW_STOCK_THRESHOLD = 5;

async function getThresholdMap(scope = 'house') {
  const { data, error } = await getSupabase()
    .from('stock_thresholds')
    .select('model_name, threshold')
    .eq('scope', scope);
  if (error) throw error;
  return new Map(data.map(row => [row.model_name.trim().toLowerCase(), row.threshold]));
}

function resolveThreshold(modelName, map) {
  const found = map.get(String(modelName).trim().toLowerCase());
  return found !== undefined ? found : DEFAULT_LOW_STOCK_THRESHOLD;
}

async function attachThresholds(items, scope = 'house') {
  if (!items.length) return items;
  const map = await getThresholdMap(scope);
  return items.map(item => ({ ...item, low_stock_threshold: resolveThreshold(item.model_name, map) }));
}

module.exports = { DEFAULT_LOW_STOCK_THRESHOLD, getThresholdMap, resolveThreshold, attachThresholds };
