// POST /api/upload-image  (dashboard only, phone-type items only)
// body: { filename, contentType, base64 }  — base64 is the raw file, no data-URL prefix
// Picks the first storage bucket (of 15) with room, uploads, and returns the public URL.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { allowed: planAllows } = require('./_plans');
const { json } = require('./_respond');
const { pickBucket, recordUsage } = require('./_buckets');
const { created, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

const MAX_BYTES = 200 * 1024; // 200KB per image, per the brief
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  if (!(await canDo(branch, 'add', 'write'))) return denied();
  if (!(await planAllows(branch, 'phone_photos'))) {
    return json(403, { error: 'Phone photo uploads are included in the Premium plan.' });
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return badRequest('Could not read that request.');
  }

  const { filename, contentType, base64 } = body;
  if (!filename || !contentType || !base64) {
    return badRequest('filename, contentType, and base64 are all required.');
  }
  if (!ALLOWED_TYPES.includes(contentType)) {
    return badRequest('Only JPEG, PNG, or WEBP images are allowed.');
  }

  let buffer;
  try {
    buffer = Buffer.from(base64, 'base64');
  } catch {
    return badRequest('Image data could not be decoded.');
  }

  if (buffer.length === 0) return badRequest('Image appears to be empty.');
  if (buffer.length > MAX_BYTES) {
    return badRequest(`Each image must be under ${Math.round(MAX_BYTES / 1024)}KB (this one is ${Math.round(buffer.length / 1024)}KB).`);
  }

  try {
    const bucket = await pickBucket(buffer.length);
    if (!bucket) {
      return serverError('All image storage buckets are full. Please contact the site administrator.');
    }

    const supabase = getSupabase();
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from(bucket)
      .upload(path, buffer, { contentType, upsert: false });

    if (uploadError) throw uploadError;

    await recordUsage(bucket, buffer.length);

    const { data: publicUrlData } = supabase.storage.from(bucket).getPublicUrl(path);

    return created({
      url: publicUrlData.publicUrl,
      bucket,
      path,
      size: buffer.length
    });
  } catch (err) {
    return serverError(err.message);
  }
};
