// GET /api/models-list  (dashboard only)
// Model names for the autocomplete: the caller's own items and its own
// prices, never another branch's or client's.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { scopeFor } = require('./_scope');
const { ok, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  try {
    const supabase = getSupabase();
    const [{ data: items, error: iErr }, { data: pricing, error: pErr }] = await Promise.all([
      supabase.from('items').select('model_name, type, is_bulk').eq('branch', branch),
      supabase.from('pricing').select('model_name').eq('scope', scopeFor(branch))
    ]);
    if (iErr) throw iErr;
    if (pErr) throw pErr;
    const names = new Set([...items.filter(i => !i.is_bulk).map(i => i.model_name), ...pricing.map(p => p.model_name)]);
    // pairs: each model with the type(s) it is held under, so the form can offer
    // only the models of the chosen type (type first, then model).
    const specific = items.filter(i => !i.is_bulk);
    const pairs = Array.from(new Set(specific.map(i => JSON.stringify([i.model_name, i.type]))))
      .map(s => JSON.parse(s)).map(([model, type]) => ({ model, type }));
    return ok({ models: Array.from(names).sort((a, b) => a.localeCompare(b)), pairs });
  } catch (err) {
    return serverError(err.message);
  }
};
