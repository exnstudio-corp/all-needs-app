// GET /api/signup-requests-list  (main/admin dashboard only)
// Pending and recent signup requests. Anything older than 30 days is
// excluded here and deleted by the scheduled cleanup below.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { ok, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  if (getBranch(event) !== 'main') return unauthorized();
  try {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('signup_requests')
      .select('id, reference, data, status, created_at')
      .gte('created_at', cutoff)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return ok({ requests: data });
  } catch (err) {
    return serverError(err.message);
  }
};
