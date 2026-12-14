// POST /api/push-unsubscribe  (any dashboard login)
// body: { endpoint } — removes this device's subscription for the caller's branch only.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }
  const endpoint = String(body.endpoint || '');
  if (!endpoint) return badRequest('Endpoint is required.');
  try {
    await getSupabase().from('push_subscriptions').delete().eq('endpoint', endpoint).eq('branch', branch);
    return ok({ unsubscribed: true });
  } catch (err) {
    return serverError('Could not turn off notifications.');
  }
};
