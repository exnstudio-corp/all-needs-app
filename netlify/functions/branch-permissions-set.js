// POST /api/branch-permissions-set  (main/admin only)
// body: { branch_id, permissions: { stock: 'write'|'view'|'none', ... } }
// Sets what a branch can do in each area. Only listed areas change.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { AREAS } = require('./_perms');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

const LEVELS = ['none', 'view', 'write'];

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  if (getBranch(event) !== 'main') return unauthorized();
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }
  const id = String(body.branch_id || '');
  if (!/^b_[a-f0-9]{12}$/.test(id)) return badRequest('Choose a valid branch.');
  const perms = body.permissions || {};
  const rows = [];
  for (const [area, level] of Object.entries(perms)) {
    if (!AREAS.includes(area)) return badRequest(`Unknown area: ${area}.`);
    if (!LEVELS.includes(level)) return badRequest(`Level for ${area} must be none, view or write.`);
    rows.push({ branch_id: id, area, level });
  }
  if (!rows.length) return badRequest('Nothing to change.');
  try {
    const supabase = getSupabase();
    const { data: exists } = await supabase.from('branches').select('id').eq('id', id).maybeSingle();
    if (!exists) return badRequest('That branch was not found.');
    const { error } = await supabase.from('branch_permissions').upsert(rows, { onConflict: 'branch_id,area' });
    if (error) throw error;
    return ok({ updated: rows.length });
  } catch (err) {
    return serverError('Could not save the permissions.');
  }
};
