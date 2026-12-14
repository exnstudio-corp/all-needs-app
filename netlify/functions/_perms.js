// Per-branch permissions. Every login resolves to one of:
//  - house branches (main, new_station, left_corner): full access, as before;
//  - a client's own login (m_…): full access to its own account;
//  - a branch login (b_…): access per area, set by the main account.
// A branch area with no row defaults to 'write' so a new branch is usable at
// once; the main account then narrows it.
const { getSupabase } = require('./_supabase');
const { isHouse } = require('./_plans');

const AREAS = ['stock', 'new', 'misc', 'gallery', 'manage', 'sort', 'add', 'pricing', 'inbox'];
const RANK = { none: 0, view: 1, write: 2 };

async function levelFor(tenant, area) {
  if (!AREAS.includes(area)) return 'none';
  if (isHouse(tenant) || /^m_/.test(String(tenant))) return 'write';
  if (!/^b_[a-f0-9]{12}$/.test(String(tenant))) return 'none';
  const { data, error } = await getSupabase()
    .from('branch_permissions').select('level').eq('branch_id', tenant).eq('area', area).maybeSingle();
  if (error) return 'none';
  return data ? data.level : 'write';
}

// True if the tenant has at least `need` ('view' or 'write') in the area.
async function can(tenant, area, need = 'view') {
  const level = await levelFor(tenant, area);
  return RANK[level] >= RANK[need];
}

module.exports = { AREAS, RANK, levelFor, can };
