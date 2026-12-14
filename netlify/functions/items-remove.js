// POST /api/items-remove  (dashboard only)
// body: { id, mode: "delist" | "delete" }
// "delist"  -> clears target + images + stock so it disappears from the
//              storefront, but keeps the model_name row (and its price
//              mapping in `pricing`) intact for next time it's restocked.
// "delete"  -> permanently removes the row, used only from the explicit
//              edit/delete flow.
//
// Scoped to the caller's own branch (from the token) so one branch's
// dashboard can never delist or delete the other branch's item.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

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

  const { id, mode = 'delist' } = body;
  if (!id) return badRequest('Item id is required.');
  if (!['delist', 'delete'].includes(mode)) return badRequest('mode must be "delist" or "delete".');

  try {
    const supabase = getSupabase();

    if (mode === 'delete') {
      const { error, count } = await supabase.from('items').delete({ count: 'exact' }).eq('id', id).in('branch', await editableScopes(branch));
      if (error) throw error;
      if (!count) return badRequest('Item not found.');
      return ok({ id, deleted: true });
    }

    const { data, error } = await supabase
      .from('items')
      .update({ target: [], stock_count: 0, images: [] })
      .eq('id', id)
      .in('branch', await editableScopes(branch))
      .select()
      .single();

    if (error) return badRequest('Item not found.');
    return ok({ item: data, delisted: true });
  } catch (err) {
    return serverError(err.message);
  }
};
