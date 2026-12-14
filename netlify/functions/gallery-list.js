// GET /api/gallery-list  (public — storefront; also dashboard, with a
// bearer token, for branch-scoped management)
//
// Merges two sources into one photo grid:
//  1. Standalone gallery_images rows (uploaded directly to the Gallery)
//  2. Every photo already attached to a listed phone item — so a phone's
//     product shots show up here too without re-uploading them.
//
// Auth here is OPTIONAL, not required: called with no token (the public
// storefront), every entry from both branches comes back, each carrying
// its own `branch` so the frontend can show the "New Station" indicator.
// Called with a valid dashboard token, only that branch's own entries
// come back — so each branch's dashboard manages just its own photos,
// same as Manage/Sort, while the public Gallery still shows everything.
const { getSupabase } = require('./_supabase');
const { scopeFor } = require('./_scope');
const { attachPrices } = require('./_pricing');
const { getBranch } = require('./_auth');
const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
const { HOUSE_BRANCHES } = require('./_plans');
const { ok, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();

  const branch = getBranch(event); // null when called without a valid dashboard token
  if (branch && !(await canDo(branch, 'gallery', 'view'))) return denied();

  try {
    const supabase = getSupabase();

    let galleryQuery = supabase
      .from('gallery_images')
      .select('id, model_name, manual_price, description, image, branch, created_at')
      .order('created_at', { ascending: false });
    let itemsQuery = supabase
      .from('items')
      .select('id, type, model_name, description, images, manual_price, target, branch, created_at')
      .eq('type', 'phone')
      .not('target', 'eq', '{}');

    if (branch) {
      galleryQuery = galleryQuery.eq('branch', branch);
      itemsQuery = itemsQuery.eq('branch', branch);
    } else {
      // Public storefront: house branches only. Client merchants' photos
      // are never shown here.
      galleryQuery = galleryQuery.in('branch', HOUSE_BRANCHES);
      itemsQuery = itemsQuery.in('branch', HOUSE_BRANCHES);
    }

    const [{ data: standalone, error: gErr }, { data: phoneItems, error: iErr }] = await Promise.all([galleryQuery, itemsQuery]);

    if (gErr) throw gErr;
    if (iErr) throw iErr;

    const standaloneEntries = standalone.map(row => ({
      id: `gallery-${row.id}`,
      source: 'gallery',
      gallery_id: row.id,
      model_name: row.model_name,
      description: row.description,
      price: row.manual_price !== null && row.manual_price !== undefined ? Number(row.manual_price) : null,
      image: row.image,
      branch: row.branch,
      created_at: row.created_at
    }));

    // Resolve phone items' prices the same way the storefront does (pricing
    // table match first, manual_price fallback), then flatten each item's
    // photo array into individual gallery entries.
    const pricedPhoneItems = await attachPrices(phoneItems.filter(i => Array.isArray(i.images) && i.images.length), scopeFor(branch || 'main'));
    const itemEntries = [];
    pricedPhoneItems.forEach(item => {
      item.images.forEach((img, idx) => {
        itemEntries.push({
          id: `item-${item.id}-${idx}`,
          source: 'item',
          item_id: item.id,
          model_name: item.model_name,
          description: item.description,
          price: item.price,
          image: img,
          branch: item.branch,
          created_at: item.created_at
        });
      });
    });

    const all = [...standaloneEntries, ...itemEntries].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    return ok({ images: all });
  } catch (err) {
    return serverError(err.message);
  }
};
