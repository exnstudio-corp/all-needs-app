// POST /api/push-subscribe  (any dashboard login)
// body: { subscription: { endpoint, keys: { p256dh, auth } } }
// Saves this device's push subscription against the caller's branch.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }
  const sub = body.subscription || {};
  const endpoint = String(sub.endpoint || '');
  const p256dh = sub.keys && String(sub.keys.p256dh || '');
  const auth = sub.keys && String(sub.keys.auth || '');
  if (!/^https:\/\/.{10,2000}$/.test(endpoint)) return badRequest('That device could not be registered for notifications.');
  if (!p256dh || p256dh.length > 200 || !auth || auth.length > 100) return badRequest('That device could not be registered for notifications.');
  try {
    const { error } = await getSupabase().from('push_subscriptions').upsert(
      { endpoint, branch, subscription: { endpoint, keys: { p256dh, auth } } }, { onConflict: 'endpoint' });
    if (error) throw error;
    return ok({ subscribed: true });
  } catch (err) {
    return serverError('Could not save notifications for this device.');
  }
};
