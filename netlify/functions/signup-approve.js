// POST /api/signup-approve  (main/admin only)
// body: { request_id }
// Creates the merchant account from an approved signup request. The
// password is generated here, returned ONCE in this response, and only its
// scrypt hash is stored. The request is marked approved only after the
// account has been created successfully.
const crypto = require('crypto');
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { hashPassword, generatePassword } = require('./_passwords');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');
const { nameTaken } = require('./_name-check');
const { normaliseName } = require('./_login-accounts');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();
  if (getBranch(event) !== 'main') return unauthorized();

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }
  if (!body.request_id) return badRequest('Choose a signup request to approve.');
  const username = normaliseName(body.username);
  const businessName = normaliseName(body.business_name);

  try {
    const supabase = getSupabase();
    const { data: request, error: readErr } = await supabase
      .from('signup_requests').select('*').eq('id', body.request_id).single();
    if (readErr || !request) return badRequest('That signup request was not found.');
    if (request.status !== 'pending') return badRequest('That request has already been handled.');

    const d = request.data || {};
    // Plan upgrades from an existing client: change the plan, no new account.
    if (d.kind === 'upgrade') {
      const { periodEndFrom } = require('./_billing');
      const billing = d.plan === 'premium' && d.billing === 'yearly' ? 'yearly' : 'monthly';
      const { error: upErr } = await supabase.from('merchants')
        .update({ plan: d.plan === 'premium' ? 'premium' : 'basic', billing, current_period_end: periodEndFrom(new Date().toISOString(), billing) })
        .eq('id', d.merchant_id);
      if (upErr) throw upErr;
      const { error: markErr } = await supabase.from('signup_requests').update({ status: 'approved' }).eq('id', request.id);
      if (markErr) throw markErr;
      return ok({ upgraded: true, merchant_id: d.merchant_id, plan: d.plan, billing });
    }
    // A new account needs a login name; a plan change does not.
    if (!username || username.length < 3) return badRequest('Login name must be at least 3 characters.');
    if (await nameTaken(username)) return badRequest('That login name is already taken. Choose another.');
    const id = 'm_' + crypto.randomBytes(6).toString('hex');
    const password = generatePassword(12);

    const { error: insertErr } = await supabase.from('merchants').insert({
      id,
      username,
      first_name: d.first_name,
      last_name: d.last_name,
      business_name: businessName || d.business_name,
      business_type: d.business_type,
      email: d.email,
      whatsapp: d.whatsapp,
      plan: d.plan === 'premium' ? 'premium' : 'basic',
      billing: d.billing === 'yearly' && d.plan === 'premium' ? 'yearly' : 'monthly',
      status: 'active',
      password_hash: hashPassword(password),
      signup_reference: request.reference
    });
    if (insertErr) throw insertErr;

    const { error: updErr } = await supabase
      .from('signup_requests').update({ status: 'approved' }).eq('id', request.id);
    if (updErr) throw updErr;

    return ok({ merchant_id: id, email: d.email, password, note: 'Shown once. Copy it now and send it to the merchant.' });
  } catch (err) {
    return serverError('Could not create the account. Nothing was approved.');
  }
};
