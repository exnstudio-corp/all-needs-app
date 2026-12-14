// Plan rules, enforced on the server. The browser hides features, but the
// server decides. House branches (the original shop and its branches) are
// never limited.
const { getSupabase } = require('./_supabase');
const { isValidTenant } = require('./_auth');
const { effectiveStatus } = require('./_billing');

const HOUSE_BRANCHES = ['main', 'new_station', 'left_corner'];
const KNOWN_ITEM_TYPES = ['phone', 'screen', 'screen_protector', 'pouch', 'engine', 'sub', 'other', 'announcement'];

// Features that Basic does not include.
const PREMIUM_ONLY = {
  phone_photos: true,
  gallery_uploads: true,
  custom_types: true,
  extra_branches: true,
  per_model_pricing: true,
  inbox_messages: true
};

function isHouse(tenant) { return HOUSE_BRANCHES.includes(tenant); }

// Returns 'premium' for house branches, otherwise the merchant's plan.
// A missing or closed merchant gets no plan at all (null).
async function planFor(tenant) {
  if (!isValidTenant(tenant)) return null;
  if (isHouse(tenant)) return 'premium';
  if (/^b_/.test(tenant)) {
    const { data: br } = await getSupabase().from('branches').select('merchant_id').eq('id', tenant).single();
    if (!br) return null;
    tenant = br.merchant_id; // a branch uses its client's plan
  }
  const { data, error } = await getSupabase()
    .from('merchants').select('plan, status, suspended_at').eq('id', tenant).single();
  if (error || !data || effectiveStatus(data) !== 'active') return null;
  return data.plan;
}

// True if this tenant may use the feature right now.
async function allowed(tenant, feature) {
  const plan = await planFor(tenant);
  if (!plan) return false;
  if (!PREMIUM_ONLY[feature]) return true;
  return plan === 'premium';
}

function isCustomType(type) {
  return !KNOWN_ITEM_TYPES.includes(String(type || '').trim().toLowerCase());
}

module.exports = { HOUSE_BRANCHES, isHouse, planFor, allowed, isCustomType, PREMIUM_ONLY };
