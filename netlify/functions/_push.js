// Web push via the `web-push` library. Sending is best-effort: a failed push
// never blocks the action that caused it. Subscriptions belong to a branch,
// so every staff member on that branch receives the same alerts. Devices
// whose subscription has expired (HTTP 404/410) are removed automatically.
const { getSupabase } = require('./_supabase');

let client = null;

function pushClient() {
  if (client) return client;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  try {
    const webpush = require('web-push');
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', publicKey, privateKey);
    client = webpush;
    return client;
  } catch (err) {
    return null;
  }
}

async function sendToBranch(branch, payload) {
  const webpush = pushClient();
  if (!webpush) return { sent: 0, skipped: 'push is not configured' };
  const supabase = getSupabase();
  const { data: subs, error } = await supabase
    .from('push_subscriptions').select('endpoint, subscription').eq('branch', branch);
  if (error) return { sent: 0, error: error.message };

  let sent = 0, removed = 0;
  const message = JSON.stringify(payload);
  for (const row of subs || []) {
    try {
      await webpush.sendNotification(row.subscription, message, { TTL: 60 * 60 * 24 });
      sent++;
    } catch (err) {
      if (err && (err.statusCode === 404 || err.statusCode === 410)) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', row.endpoint);
        removed++;
      }
    }
  }
  return { sent, removed };
}

// Fire-and-forget wrapper: never throws, never blocks the caller for long.
async function notify(branch, payload) {
  try { return await sendToBranch(branch, payload); } catch (err) { return { sent: 0, error: 'push failed' }; }
}

// A client account's alerts reach its own login and every branch under it:
// staff log in through those, so each device is subscribed under one of them.
async function notifyMerchant(merchantId, payload) {
  try {
    const supabase = getSupabase();
    const { data: branches } = await supabase.from('branches').select('id').eq('merchant_id', merchantId);
    const targets = [merchantId, ...((branches || []).map(b => b.id))];
    const results = [];
    for (const t of targets) results.push(await notify(t, payload));
    return results;
  } catch (err) {
    return [{ sent: 0, error: 'push failed' }];
  }
}

module.exports = { sendToBranch, notify, notifyMerchant, pushClient };
