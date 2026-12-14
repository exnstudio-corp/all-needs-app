// POST /api/gallery-add  (dashboard only)
// body: { model_name, manual_price?, description?, image: {url,bucket,path,size} }
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { allowed: planAllows } = require('./_plans');
const { json } = require('./_respond');
const { created, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

const MAX_DESCRIPTION_WORDS = 50;

const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  if (!(await canDo(branch, 'gallery', 'write'))) return denied();
  if (!(await planAllows(branch, 'gallery_uploads'))) {
    return json(403, { error: 'Gallery uploads are included in the Premium plan.' });
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return badRequest('Could not read that request.');
  }

  const { model_name, manual_price = null, description = '', image } = body;

  if (!model_name || !model_name.trim()) {
    return badRequest('Item/model name is required.');
  }
  if (description && description.trim().split(/\s+/).filter(Boolean).length > MAX_DESCRIPTION_WORDS) {
    return badRequest(`Description must be ${MAX_DESCRIPTION_WORDS} words or fewer.`);
  }
  if (manual_price !== null && (isNaN(manual_price) || Number(manual_price) < 0)) {
    return badRequest('Manual price must be a positive number.');
  }
  if (!image || !image.url) {
    return badRequest('An image is required.');
  }

  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('gallery_images')
      .insert({
        model_name: model_name.trim(),
        manual_price: manual_price !== null ? Number(manual_price) : null,
        description: description ? description.trim() : null,
        image,
        branch
      })
      .select()
      .single();

    if (error) throw error;
    return created({ item: data });
  } catch (err) {
    return serverError(err.message);
  }
};
