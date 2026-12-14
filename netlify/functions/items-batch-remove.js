// POST /api/items-batch-remove  (dashboard only — Manage "select more")
// body: { ids: [...] }
// Delists every item in the list in one query: clears target/images/stock
// so they drop off Stock/New/Misc, but keeps the rows (and any matching
// pricing) intact, exactly like a single items-remove "delist".
//
// Scoped to the caller's own branch — ids belonging to the other branch
// are silently excluded from the update rather than erroring, since a
// batch selection only ever comes from that branch's own Manage table.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

const MAX_IDS = 200;

const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
const { editableScopes } = require('./_ownership');
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  if (!(await canDo(branch, 'manage', 'write'))) return denied();

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return badRequest('Could not read that request.');
  }

  const { ids } = body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return badRequest('Select at least one item to remove.');
  }
  if (ids.length > MAX_IDS) {
    return badRequest(`You can remove at most ${MAX_IDS} items at once.`);
  }

  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('items')
      .update({ target: [], stock_count: 0, images: [] })
      .in('id', ids)
      .in('branch', await editableScopes(branch))
      .select('id');

    if (error) throw error;
    return ok({ removed: data.map(row => row.id) });
  } catch (err) {
    return serverError(err.message);
  }
};
