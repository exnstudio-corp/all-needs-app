// GET /api/my-permissions  (any dashboard login)
// The caller's own access level for each area, so the dashboard can hide the
// tabs a branch may not use. Enforcement is still on the server.
const { getBranch } = require('./_auth');
const { AREAS, levelFor } = require('./_perms');
const { ok, unauthorized, methodNotAllowed, serverError } = require('./_respond');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  try {
    const levels = {};
    for (const area of AREAS) levels[area] = await levelFor(branch, area);
    return ok({ levels });
  } catch (err) {
    return serverError('Could not load your access.');
  }
};
