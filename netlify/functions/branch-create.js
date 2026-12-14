// POST /api/branch-create  (main/admin only)
// body: { merchant_id, name }
// Creates a branch under a client account, with a generated password that is
// shown ONCE and stored only as a hash. Branches are a Premium feature.
const crypto = require('crypto');
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { hashPassword, generatePassword } = require('./_passwords');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError, json } = require('./_respond');
const { nameTaken } = require('./_name-check');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  if (getBranch(event) !== 'main') return unauthorized();
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }
  const merchantId = String(body.merchant_id || '');
  const name = String(body.name || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ');
  if (!/^m_[a-f0-9]{12}$/.test(merchantId)) return badRequest('Choose a client account.');
  if (!name || name.length > 60) return badRequest('Branch name must be 1–60 characters.');
  try {
    const supabase = getSupabase();
    const { data: parent, error: pErr } = await supabase.from('merchants')
      .select('id, plan, status').eq('id', merchantId).single();
    if (pErr || !parent) return badRequest('That client account was not found.');
    if (parent.plan !== 'premium') return json(403, { error: 'Branches are included in the Premium plan.' });
    if (await nameTaken(name)) return badRequest('That name is already used by another account or branch. Names must be unique.');
    const id = 'b_' + crypto.randomBytes(6).toString('hex');
    const password = generatePassword(12);
    const { error } = await supabase.from('branches').insert({ id, merchant_id: merchantId, name, password_hash: hashPassword(password) });
    if (error) throw error;
    return ok({ branch_id: id, name, password, note: 'Shown once. Share this password with the branch staff.' });
  } catch (err) {
    return serverError('Could not create the branch. Nothing was created.');
  }
};
