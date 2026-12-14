// Who owns which items, and who may change them.
//
//  - Each item belongs to the login that posted it (items.branch).
//  - A branch may change only its own items. Its sibling branches' items are
//    visible to it, read-only.
//  - A client account may change its own items and the items of every branch
//    under it. Full control.
//  - The main (admin) account owns the three house branches and may change
//    their items. Client accounts are not visible to it here.
//
// Area permissions (Stock, Manage, Pricing, ...) still apply on top of this.
const { getSupabase } = require('./_supabase');
const { HOUSE_BRANCHES } = require('./_plans');

const HOUSE_SET = HOUSE_BRANCHES;

// Scopes the login may change.
async function editableScopes(tenant) {
  // Only the Main account owns all three house branches. New Station and Left
  // Corner are branches: they change only their own items.
  if (tenant === 'main') return [...HOUSE_SET];
  if (HOUSE_SET.includes(tenant)) return [tenant];
  if (/^m_/.test(tenant)) {
    const { data } = await getSupabase().from('branches').select('id').eq('merchant_id', tenant);
    return [tenant, ...((data || []).map(b => b.id))];
  }
  if (/^b_/.test(tenant)) return [tenant];
  return [];
}

// Scopes the login may see. A branch sees only its own items. The Main account
// sees its own items and the other houses' items (clearly labelled); a client
// sees its own and its branches' items.
async function visibleScopes(tenant) {
  if (tenant === 'main') return [...HOUSE_SET];
  if (HOUSE_SET.includes(tenant) || /^b_/.test(tenant)) return [tenant];
  return editableScopes(tenant);
}

// Who owns an item, for labels: 'Main', 'New Station', a branch name, or a client name.
async function ownerLabels() {
  const supabase = getSupabase();
  const { data: merchants } = await supabase.from('merchants').select('id, business_name, username');
  const { data: branches } = await supabase.from('branches').select('id, name');
  const names = new Map([
    ['main', 'Main'], ['new_station', 'New Station'], ['left_corner', 'Left Corner']
  ]);
  (merchants || []).forEach(m => names.set(m.id, m.business_name || m.username || m.id));
  (branches || []).forEach(b => names.set(b.id, b.name));
  return (owner) => names.get(owner) || owner;
}

module.exports = { editableScopes, visibleScopes, ownerLabels, HOUSE_SET };
