// POST /api/thresholds-batch-set  (dashboard only — Sort tab)
// body: { model_names: [...], threshold }
// Sets one demand-priority threshold across the given models in the caller's
// own scope, then recalculates low_stock_since for the caller's OWN items
// with those model names. Items belonging to any other branch or client are
// never touched.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { scopeFor } = require('./_scope');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

const MAX_MODELS = 200;

const { can: canDo } = require('./_perms');
const { denied } = require('./_deny');
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  if (!(await canDo(branch, 'sort', 'write'))) return denied();

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }

  const { model_names, threshold } = body;
  if (!Array.isArray(model_names) || model_names.length === 0) {
    return badRequest('Select at least one item to set a demand priority for.');
  }
  if (model_names.length > MAX_MODELS) return badRequest(`You can update at most ${MAX_MODELS} models at once.`);
  if (!Number.isInteger(threshold) || threshold < 0) {
    return badRequest('Demand priority must be a whole number of 0 or more.');
  }
  const uniqueModels = Array.from(new Set(model_names.map(m => String(m).trim()).filter(Boolean)));
  if (!uniqueModels.length) return badRequest('Select at least one item to set a demand priority for.');

  const now = new Date().toISOString();
  const scope = scopeFor(branch);
  const rows = uniqueModels.map(model_name => ({ model_name, scope, threshold, updated_at: now }));

  try {
    const supabase = getSupabase();
    const { data: thresholdRows, error: upsertError } = await supabase
      .from('stock_thresholds')
      .upsert(rows, { onConflict: 'scope,model_name' })
      .select();
    if (upsertError) throw upsertError;

    // Only this branch's own items are recalculated.
    const { data: affectedItems, error: readError } = await supabase
      .from('items')
      .select('id, model_name, stock_count, low_stock_since')
      .eq('branch', branch)
      .in('model_name', uniqueModels);
    if (readError) throw readError;

    const changes = [];
    for (const item of affectedItems) {
      let low_stock_since = item.low_stock_since;
      if (item.stock_count < threshold && !low_stock_since) low_stock_since = now;
      else if (item.stock_count >= threshold) low_stock_since = null;
      if (low_stock_since !== item.low_stock_since) changes.push({ id: item.id, low_stock_since });
    }
    if (changes.length) {
      await Promise.all(changes.map(u =>
        supabase.from('items').update({ low_stock_since: u.low_stock_since }).eq('id', u.id).eq('branch', branch)
      ));
    }
    return ok({ thresholds: thresholdRows, itemsRecomputed: changes.length });
  } catch (err) {
    return serverError(err.message);
  }
};
