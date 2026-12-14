// POST /api/items-bulk  (dashboard, needs 'add' write)
// body: { model_name, count }
// Adds a count to ONE model at a time. If the model already exists in this
// branch, its stock is increased by count (the final figure is the total).
// If it is new, it is created with the default type 'other' and listed on
// Stock, so the merchant can refine it afterwards.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
const { resolveThreshold, getThresholdMap } = require('./_thresholds');
const { scopeFor } = require('./_scope');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

// Main models are the stock categories. Only these can be bulk-added, and each
// one is stored with its category type. Item models (specific phones and parts,
// which can sit under several categories) are added with the item form.
const MAIN_MODELS = {
  'LCD': 'lcd',
  'Big screens': 'big screens',
  'Middle screens': 'middle screens',
  'Small screens': 'small screens',
  'Back cover': 'back cover',
  'Housing': 'housing',
  'Screen protector': 'screen protector',
  'Smartphone batteries': 'smartphone batteries',
  'C/C': 'c/c',
  'Charger': 'charger',
  'Cable': 'cable',
  'Pouch': 'pouch',
  'Speaker': 'speaker',
  'Headset': 'headset',
  'Memory card': 'memory',
  'Glue': 'glue'
};
const MAIN_MODEL_BY_LOWER = new Map(Object.keys(MAIN_MODELS).map(k => [k.toLowerCase(), k]));

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  if (!(await canDo(branch, 'add', 'write'))) return denied();
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }
  const name = String(body.model_name || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ');
  const count = Number(body.count);
  const mainName = MAIN_MODEL_BY_LOWER.get(name.toLowerCase());
  if (!mainName) return badRequest('Bulk add is only for main models: ' + Object.keys(MAIN_MODELS).join(', ') + '. Add item models with the item form.');
  const category = MAIN_MODELS[mainName];
  if (!Number.isInteger(count) || count < 1 || count > 100000) return badRequest('Enter a whole number of pieces to add (1 or more).');
  try {
    const supabase = getSupabase();
    const { data: rows, error } = await supabase.from('items')
      .select('id, type, model_name, stock_count, target, low_stock_since, is_bulk')
      .eq('branch', branch).neq('type', 'announcement');
    if (error) throw error;
    const wanted = mainName.toLowerCase();
    const same = (rows || []).filter(r => String(r.model_name).trim().toLowerCase() === wanted && String(r.type).toLowerCase() === category && r.is_bulk === true);
    const thresholds = await getThresholdMap(scopeFor(branch));
    const threshold = resolveThreshold(name, thresholds);
    const now = new Date().toISOString();

    if (same.length) {
      // one row per model: keep the first, fold the others into it
      const keep = same[0];
      const previous = same.reduce((sum, r) => sum + Number(r.stock_count || 0), 0); // before the update
      const total = previous + count;
      const listed = Array.from(new Set(same.flatMap(r => r.target || [])));
      const target = listed.length ? listed : ['stock'];
      const { data, error: upErr } = await supabase.from('items').update({
        stock_count: total, target, low_stock_since: total < threshold ? (keep.low_stock_since || now) : null, updated_at: now
      }).eq('id', keep.id).eq('branch', branch).select().single();
      if (upErr) throw upErr;
      for (const extra of same.slice(1)) {
        await supabase.from('items').delete().eq('id', extra.id).eq('branch', branch);
      }
      return ok({ item: data, merged: true, previous, added: count, total, folded: same.length - 1 });
    }

    const { data, error: insErr } = await supabase.from('items').insert({
      type: category, model_name: mainName, is_bulk: true, description: null, stock_count: count, target: ['stock'], images: [], manual_price: null,
      low_stock_since: count < threshold ? now : null, branch
    }).select().single();
    if (insErr) throw insErr;
    return ok({ item: data, merged: false, previous: 0, added: count, total: count, folded: 0 });
  } catch (err) {
    return serverError('Could not add the stock. Nothing was changed.');
  }
};
