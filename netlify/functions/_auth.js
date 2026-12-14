// Shared auth helpers for the merchant dashboard (JWT-based sessions).
// Each dashboard login is scoped to a "branch" (which physical shop the
// merchant is managing) — encoded in the token itself and never trusted
// from a request body, so a branch can only ever manage its own data.
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const SESSION_HOURS = 12;

const BRANCHES = { MAIN: 'main', NEW_STATION: 'new_station', LEFT_CORNER: 'left_corner' };
// Merchant-scoped ids: "m_" for a client account, "b_" for a branch under
// one. Twelve lowercase hex characters, e.g. m_3f9a0c1d2e4b.
const TENANT_RE = /^(main|new_station|left_corner|[mb]_[a-f0-9]{12})$/;
function isValidTenant(value) { return typeof value === 'string' && TENANT_RE.test(value); }
const BRANCH_LABELS = { main: 'Main', new_station: 'New Station', left_corner: 'Left Corner' };

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('Missing JWT_SECRET environment variable.');
  return secret;
}

function issueToken(branch) {
  const safeBranch = isValidTenant(branch) ? branch : BRANCHES.MAIN;
  return jwt.sign({ role: 'merchant', branch: safeBranch }, getSecret(), { expiresIn: `${SESSION_HOURS}h` });
}

// Returns { branch } on a valid merchant token, or null. Never throws.
function verifyToken(token) {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getSecret());
    if (!decoded || decoded.role !== 'merchant') return null;
    // A token with no branch claim at all predates multi-branch support and
    // was always the original shop's. A token naming a branch we don't
    // recognise (e.g. one that's since been removed) is rejected outright
    // rather than quietly granted the main shop's data.
    if (decoded.branch === undefined) return { branch: BRANCHES.MAIN };
    if (!isValidTenant(decoded.branch)) return null;
    return { branch: decoded.branch };
  } catch (err) {
    return null;
  }
}

// Pulls "Bearer <token>" out of a Netlify event's headers.
function tokenFromEvent(event) {
  const header = (event.headers && (event.headers.authorization || event.headers.Authorization)) || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : null;
}

function requireAuth(event) {
  return !!verifyToken(tokenFromEvent(event));
}

// The branch the caller's token is scoped to, or null if unauthenticated.
// Endpoints use this single call to both gate access and know which
// branch's rows they're allowed to read/write.
function getBranch(event) {
  const decoded = verifyToken(tokenFromEvent(event));
  return decoded ? decoded.branch : null;
}

// Constant-time string comparison so checking a login password never leaks
// timing information about how much of it was correct. Falls back to a
// same-length dummy compare when lengths differ, rather than short-circuiting.
function safeCompare(a, b) {
  const bufA = Buffer.from(String(a ?? ''), 'utf8');
  const bufB = Buffer.from(String(b ?? ''), 'utf8');
  if (bufA.length !== bufB.length) {
    // Compare against a same-length buffer so the timing profile still
    // resembles a real comparison, then report the (already-known) mismatch.
    crypto.timingSafeEqual(bufA, Buffer.alloc(bufA.length));
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

module.exports = {
  issueToken, verifyToken, tokenFromEvent, requireAuth, getBranch, safeCompare,
  SESSION_HOURS, BRANCHES, BRANCH_LABELS, isValidTenant
};
