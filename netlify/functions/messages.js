// /api/messages
//   GET  (client or house): the caller's own messages that have not expired.
//   POST (main/admin only): send a message to chosen client accounts.
//        body: { ids: ['m_…', …], body: '…' }   (max 50 recipients)
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { isHouse } = require('./_plans');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');
const { notify, notifyMerchant } = require('./_push');

const MAX_BODY = 1000;
const MAX_RECIPIENTS = 50;

exports.handler = async (event) => {
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  const supabase = getSupabase();

  if (event.httpMethod === 'GET') {
    if (isHouse(branch)) return ok({ messages: [] }); // house inbox uses its own sections
    try {
      const { data, error } = await supabase.from('merchant_messages')
        .select('id, kind, body, created_at, expires_at')
        .eq('merchant_id', branch)
        .gte('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false });
      if (error) throw error;
      return ok({ messages: data });
    } catch (err) {
      return serverError(err.message);
    }
  }

  if (event.httpMethod !== 'POST') return methodNotAllowed();
  if (branch !== 'main') return unauthorized();
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }
  const text = String(body.body || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  if (!text || text.length > MAX_BODY) return badRequest(`Message must be 1–${MAX_BODY} characters.`);
  const ids = Array.isArray(body.ids) ? Array.from(new Set(body.ids)) : [];
  if (!ids.length || ids.length > MAX_RECIPIENTS) return badRequest(`Choose between 1 and ${MAX_RECIPIENTS} client accounts.`);
  if (!ids.every(id => /^m_[a-f0-9]{12}$/.test(String(id)))) return badRequest('One or more client accounts are invalid.');
  try {
    const rows = ids.map(merchant_id => ({ merchant_id, kind: 'admin', body: text }));
    const { error } = await supabase.from('merchant_messages').insert(rows);
    if (error) throw error;
    for (const id of ids) {
      await notifyMerchant(id, { title: 'Message from All Needs', body: text.slice(0, 120), url: './dashboard.html', tag: 'admin-msg' });
    }
    return ok({ sent: rows.length });
  } catch (err) {
    return serverError('Could not send the message.');
  }
};
