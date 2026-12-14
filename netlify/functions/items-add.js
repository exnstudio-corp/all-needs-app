// POST /api/items-add  (dashboard only)
// body: { type, model_name, description?, stock_count, target[], images[], manual_price? }
//
// type = 'announcement' is a reserved special case: New-only, no price,
// no stock. stock_count/manual_price/images are ignored and forced to
// their "not applicable" values regardless of what's sent.
const { getSupabase } = require('./_supabase');
const { scopeFor } = require('./_scope');
const { getBranch } = require('./_auth');
const { allowed: planAllows, isCustomType } = require('./_plans');
const { json } = require('./_respond');
const { VALID_SECTIONS, isAnnouncement } = require('./_pricing');
const { resolveThreshold, getThresholdMap } = require('./_thresholds');
const { created, ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

const MAX_DESCRIPTION_WORDS = 50;
const MAX_IMAGES = 3;
const MAX_TYPE_LENGTH = 40;

const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  if (!(await canDo(branch, 'add', 'write'))) return denied();


  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return badRequest('Could not read that request.');
  }

  const {
    type,
    model_name,
    description = '',
    stock_count,
    target = [],
    images = [],
    manual_price = null,
    merge_existing
  } = body;

  const cleanType = (type || '').trim();
  // Plan limits are checked before any data is written.
  if (cleanType && isCustomType(cleanType) && !(await planAllows(branch, 'custom_types'))) {
    return json(403, { error: 'Custom item types are included in the Premium plan.' });
  }
  if (!cleanType) {
    return badRequest('A type is required — pick one from the list or enter a custom one.');
  }
  if (cleanType.length > MAX_TYPE_LENGTH) {
    return badRequest(`Type must be ${MAX_TYPE_LENGTH} characters or fewer.`);
  }
  if (!model_name || !model_name.trim()) {
    return badRequest('Model/name is required.');
  }
  if (description && description.trim().split(/\s+/).filter(Boolean).length > MAX_DESCRIPTION_WORDS) {
    return badRequest(`Description must be ${MAX_DESCRIPTION_WORDS} words or fewer.`);
  }

  const announcement = isAnnouncement(cleanType);

  // Announcements only ever go on New — force it rather than trust the client.
  const resolvedTarget = announcement ? ['new'] : target;
  if (!Array.isArray(resolvedTarget) || resolvedTarget.length === 0 || !resolvedTarget.every(t => VALID_SECTIONS.includes(t))) {
    return badRequest('Select at least one listing target: stock, new, and/or misc.');
  }

  // Announcements have no stock/price concept — normalize instead of validating client input for them.
  const resolvedStock = announcement ? 0 : stock_count;
  const resolvedManualPrice = announcement ? null : manual_price;
  const resolvedImages = announcement ? [] : images;

  if (!announcement && (!Number.isInteger(resolvedStock) || resolvedStock < 0)) {
    return badRequest('Stock count must be a whole number of 0 or more.');
  }
  if (resolvedImages.length > 0 && !(await planAllows(branch, 'phone_photos'))) {
    return json(403, { error: 'Phone photos are included in the Premium plan.' });
  }
  if (resolvedImages.length > MAX_IMAGES) {
    return badRequest(`A maximum of ${MAX_IMAGES} images is allowed.`);
  }
  if (resolvedImages.length > 0 && cleanType !== 'phone') {
    return badRequest('Images can only be attached to phone-type items.');
  }
  if (resolvedManualPrice !== null && (isNaN(resolvedManualPrice) || Number(resolvedManualPrice) < 0)) {
    return badRequest('Manual price must be a positive number.');
  }

  try {
    const supabase = getSupabase();

    const thresholdMap = announcement ? null : await getThresholdMap(scopeFor(branch));
    const threshold = announcement ? null : resolveThreshold(model_name.trim(), thresholdMap);

    // Duplicate merge: the same model (case-insensitive) and type already
    // in this branch becomes ONE row. Stock values are added together;
    // targets are combined; photos are kept up to the 3-image limit. The
    // match is done in JS (not a filter string) so typed characters can
    // never change the query. Announcements are never merged (no stock).
    // merge_existing: true = add to this model's existing total (refused if it has none);
    // false = always a separate new item; missing = older behaviour (same model and type).
    if (!announcement && merge_existing !== false) {
      const wantName = model_name.trim().toLowerCase();
      const wantType = cleanType.toLowerCase();
      const { data: sameBranch, error: findError } = await supabase
        .from('items')
        .select('id, type, model_name, stock_count, target, images, description, manual_price, low_stock_since, is_bulk')
        .eq('branch', branch)
        .neq('type', 'announcement');
      if (findError) throw findError;

      // Bulk rows are never merged into: specific models stay separate from bulk.
      const sameModel = (row) => !row.is_bulk && String(row.model_name).trim().toLowerCase() === wantName && String(row.type).trim().toLowerCase() === wantType;
      let existing;
      if (merge_existing === true) {
        // Add under this model AND its type (a model is only counted under its own type).
        existing = (sameBranch || []).filter(sameModel).sort((a, b) => Number(b.stock_count || 0) - Number(a.stock_count || 0))[0];
        if (!existing || Number(existing.stock_count || 0) <= 0) {
          return badRequest('That model has no stock to add to. Add it as a new item instead.');
        }
      } else {
        existing = (sameBranch || []).find(row => sameModel(row));
      }

      if (existing) {
        const mergedStock = Number(existing.stock_count || 0) + resolvedStock;
        const mergedTarget = Array.from(new Set([...(existing.target || []), ...resolvedTarget]));
        const mergedImages = [...(existing.images || []), ...resolvedImages].slice(0, MAX_IMAGES);
        const mergedDescription = description ? description.trim() : existing.description;
        const mergedPrice = resolvedManualPrice !== null ? Number(resolvedManualPrice) : existing.manual_price;
        const lowSince = mergedStock < threshold
          ? (existing.low_stock_since || new Date().toISOString())
          : null;

        const { data: merged, error: mergeError } = await supabase
          .from('items')
          .update({
            stock_count: mergedStock,
            target: mergedTarget,
            images: mergedImages,
            description: mergedDescription,
            manual_price: mergedPrice,
            low_stock_since: lowSince,
            updated_at: new Date().toISOString()
          })
          .eq('id', existing.id)
          .eq('branch', branch)
          .select()
          .single();
        if (mergeError) throw mergeError;
        return ok({ item: merged, merged: true, added: resolvedStock });
      }
    }

    const { data, error } = await supabase
      .from('items')
      .insert({
        type: cleanType,
        model_name: model_name.trim(),
        description: description ? description.trim() : null,
        stock_count: resolvedStock,
        target: resolvedTarget,
        images: resolvedImages,
        manual_price: resolvedManualPrice !== null ? Number(resolvedManualPrice) : null,
        low_stock_since: (!announcement && resolvedStock < threshold) ? new Date().toISOString() : null,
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
