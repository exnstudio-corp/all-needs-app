// /api/custom-types
//   GET  (any dashboard): admin-approved custom item types for every dropdown.
//   POST (main/admin only): add one permanently for all branches.
//        body: { name }
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

const RESERVED = ['phone', 'screen', 'screen_protector', 'pouch', 'engine', 'sub', 'other', 'announcement'];

exports.handler = async (event) => {
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  const supabase = getSupabase();

  if (event.httpMethod === 'GET') {
    try {
      const { data, error } = await supabase.from('custom_types').select('name').order('name', { ascending: true });
      if (error) throw error;
      return ok({ types: data.map(r => r.name) });
    } catch (err) {
      return serverError(err.message);
    }
  }

  if (event.httpMethod !== 'POST') return methodNotAllowed();
  if (branch !== 'main') return unauthorized();
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }
  const name = String(body.name || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 40) return badRequest('Type name must be 1–40 characters.');
  if (RESERVED.includes(name.toLowerCase())) return badRequest('That type already exists in the list.');
  try {
    const { error } = await supabase.from('custom_types').upsert({ name }, { onConflict: 'name' });
    if (error) throw error;
    return ok({ name });
  } catch (err) {
    return serverError('Could not save the type.');
  }
};
