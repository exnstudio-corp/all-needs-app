// POST /api/suggestions-add  (public — the Misc-section suggestion box)
// body: { message, contact? }
const { getSupabase } = require('./_supabase');
const { created, badRequest, methodNotAllowed, serverError } = require('./_respond');

const MAX_MESSAGE_LENGTH = 400;
const MAX_CONTACT_LENGTH = 80;

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return badRequest('Could not read that request.');
  }

  const message = (body.message || '').trim();
  const contact = (body.contact || '').trim();

  if (!message) return badRequest('Tell us what you\u2019d like to see — the suggestion can\u2019t be empty.');
  if (message.length > MAX_MESSAGE_LENGTH) return badRequest(`Suggestions are limited to ${MAX_MESSAGE_LENGTH} characters.`);
  if (contact.length > MAX_CONTACT_LENGTH) return badRequest('Contact info is too long.');

  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('suggestions')
      .insert({ message, contact: contact || null })
      .select()
      .single();

    if (error) throw error;
    return created({ suggestion: data });
  } catch (err) {
    return serverError(err.message);
  }
};
