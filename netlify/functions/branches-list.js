// GET /api/branches-list  (main/admin only)
// Branches with their parent client and per-area permissions. Password hashes
// are never returned.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { AREAS } = require('./_perms');
const { ok, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  if (getBranch(event) !== 'main') return unauthorized();
  try {
    const supabase = getSupabase();
    const [{ data: branches, error: bErr }, { data: perms, error: pErr }] = await Promise.all([
      supabase.from('branches').select('id, merchant_id, name, created_at').order('created_at', { ascending: false }),
      supabase.from('branch_permissions').select('branch_id, area, level')
    ]);
    if (bErr) throw bErr;
    if (pErr) throw pErr;
    const out = (branches || []).map(b => {
      const map = {};
      AREAS.forEach(a => { map[a] = 'write'; });
      (perms || []).filter(p => p.branch_id === b.id).forEach(p => { map[p.area] = p.level; });
      return { ...b, permissions: map };
    });
    return ok({ branches: out, areas: AREAS });
  } catch (err) {
    return serverError(err.message);
  }
};
