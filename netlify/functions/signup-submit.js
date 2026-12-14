// POST /api/signup-submit  (public)
// Validates the signup form on the server and stores the request for the
// main dashboard's inbox. No account is created here and no password is
// issued: the admin reviews the request, confirms payment, then creates
// the account. Requests expire from the inbox after 30 days.
const { getSupabase } = require('./_supabase');
const { validateSignup, newReference } = require('./_signup-rules');
const { created, badRequest, methodNotAllowed, serverError } = require('./_respond');
const { notify } = require('./_push');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }

  const { errors, data } = validateSignup(body);
  if (errors.length) return badRequest(errors[0], { errors });

  try {
    const supabase = getSupabase();
    const reference = newReference();
    const { error } = await supabase.from('signup_requests').insert({ reference, data });
    if (error) throw error;
    await notify('main', { title: 'New signup request', body: `${data.business_name} (${data.plan}) — ${reference}`, url: './dashboard.html', tag: 'signup' });
    return created({ reference, message: 'Request received.' });
  } catch (err) {
    return serverError('Could not save your request. Please try again.');
  }
};
