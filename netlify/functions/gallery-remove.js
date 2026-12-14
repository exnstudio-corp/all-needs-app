// POST /api/gallery-remove  (dashboard only)
// body: { id }
// Deletes a standalone gallery entry and frees up its share of bucket usage.
// (Item-derived gallery photos aren't stored here — remove those via the
// item itself in Add Item/Manage.) Scoped to the caller's own branch.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { recordUsage } = require('./_gallery-buckets');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  if (!(await canDo(branch, 'gallery', 'write'))) return denied();

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return badRequest('Could not read that request.');
  }

  const { id } = body;
  if (!id) return badRequest('Gallery item id is required.');

  try {
    const supabase = getSupabase();

    const { data: existing, error: readError } = await supabase
      .from('gallery_images')
      .select('image')
      .eq('id', id)
      .eq('branch', branch)
      .single();

    if (readError) return badRequest('Gallery item not found.');

    const { error: deleteError } = await supabase.from('gallery_images').delete().eq('id', id).eq('branch', branch);
    if (deleteError) throw deleteError;

    if (existing && existing.image && existing.image.bucket && existing.image.size) {
      try {
        await recordUsage(existing.image.bucket, -existing.image.size);
      } catch {
        // Non-fatal — the row is already gone; usage bookkeeping can drift slightly.
      }
    }

    return ok({ id, deleted: true });
  } catch (err) {
    return serverError(err.message);
  }
};
