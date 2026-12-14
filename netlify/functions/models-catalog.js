// GET /api/models-catalog  (public)
// Every specific model the house branches carry, with its type, whatever its
// stock. Used by the storefront's model dropdown, so a model with no stock still
// appears (and the page then says it is not in stock). Bulk rows are excluded:
// they are not specific models.
const { getSupabase } = require('./_supabase');
const { ok, methodNotAllowed, serverError } = require('./_respond');

const HOUSE = ['main', 'new_station', 'left_corner'];

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  try {
    const { data, error } = await getSupabase().from('items')
      .select('model_name, type, is_bulk')
      .in('branch', HOUSE);
    if (error) throw error;
    const seen = new Set();
    const pairs = [];
    for (const row of data || []) {
      if (row.is_bulk || String(row.type).toLowerCase() === 'announcement') continue;
      const key = `${String(row.type).toLowerCase()}|${String(row.model_name).trim().toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push({ model: row.model_name, type: row.type });
    }
    return ok({ pairs });
  } catch (err) {
    return serverError('Could not load the model list.');
  }
};
