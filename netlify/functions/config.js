// GET /api/config  (public)
// The only values here are ones the public is meant to see: the shop's
// WhatsApp, the payment numbers and account names customers send money
// to, and the kwacha rate used to display dollar prices. Secrets (keys,
// passwords, JWT secret) are never returned.
const { ok, methodNotAllowed } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  const rate = Number(process.env.KWACHA_PER_USD);
  return ok({
    siteName: 'All Needs',
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || null,
    whatsappNumber: process.env.WHATSAPP_NUMBER || '',
    kwachaPerUsd: rate > 0 ? rate : null,
    payment: {
      mtn: { number: process.env.MTN_NUMBER || '', accountName: process.env.MTN_ACCOUNT_NAME || '' },
      airtel: { number: process.env.AIRTEL_NUMBER || '', accountName: process.env.AIRTEL_ACCOUNT_NAME || '' }
    }
  });
};
