// POST /api/login
// body: { username, password }
// A login is a name (the house account name, a client's username or a
// branch name) plus its password. The name decides which single account is
// checked, so a wrong name and a wrong password look identical to the user,
// and the work done is the same either way.
const { issueToken, SESSION_HOURS } = require('./_auth');
const { effectiveStatus } = require('./_billing');
const { getSupabase } = require('./_supabase');
const { verifyPassword, hashPassword } = require('./_passwords');
const { normaliseName, sameName, houseAccountFor } = require('./_login-accounts');
const { ok, badRequest, unauthorized, methodNotAllowed, serverError } = require('./_respond');

// Hash used when no account matches, so a miss costs the same time as a hit.
const DECOY_HASH = hashPassword('decoy-password-for-timing');

const closedGate = () => ({
  statusCode: 403,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify({ error: 'This account is suspended or closed.', gate: 'closed' })
});

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return methodNotAllowed();

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return badRequest('Could not read that request.'); }

  const name = normaliseName(body.username);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!name) return badRequest('Enter your business or branch name.');
  if (!password) return badRequest('Enter your password.');

  try {
    // 1) House accounts (names come from environment variables)
    const house = houseAccountFor(name);
    if (house) {
      const expected = process.env[house.passwordVar];
      if (expected && password === expected) {
        return ok({ token: issueToken(house.branch), expiresInHours: SESSION_HOURS, branch: house.branch, plan: 'premium' });
      }
      return unauthorized('Incorrect name or password.');
    }

    const supabase = getSupabase();

    // 2) Client merchant accounts
    const { data: merchants, error: mErr } = await supabase
      .from('merchants').select('id, username, password_hash, status, suspended_at, closed_at, plan');
    if (mErr) throw mErr;
    const merchant = (merchants || []).find(m => m.username && sameName(name, m.username));
    if (merchant) {
      if (!verifyPassword(password, merchant.password_hash)) return unauthorized('Incorrect name or password.');
      if (effectiveStatus(merchant) !== 'active') return closedGate();
      return ok({ token: issueToken(merchant.id), expiresInHours: SESSION_HOURS, branch: merchant.id, plan: merchant.plan });
    }

    // 3) Branches (shared password per branch)
    const { data: branches, error: bErr } = await supabase
      .from('branches').select('id, name, merchant_id, password_hash');
    if (bErr) throw bErr;
    const branch = (branches || []).find(b => sameName(name, b.name));
    if (branch) {
      if (!verifyPassword(password, branch.password_hash)) return unauthorized('Incorrect name or password.');
      const { data: parent } = await supabase
        .from('merchants').select('plan, status, suspended_at, closed_at').eq('id', branch.merchant_id).single();
      if (!parent || effectiveStatus(parent) !== 'active') return closedGate();
      return ok({ token: issueToken(branch.id), expiresInHours: SESSION_HOURS, branch: branch.id, plan: parent.plan });
    }

    // 4) No account has this name: do the same work, then refuse.
    verifyPassword(password, DECOY_HASH);
    return unauthorized('Incorrect name or password.');
  } catch (err) {
    return serverError('Could not check your details. Please try again.');
  }
};
