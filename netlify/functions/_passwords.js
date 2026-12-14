// Password hashing with Node's built-in scrypt (no extra dependency).
// Stored form: "scrypt$<N>$<saltHex>$<hashHex>". Plain passwords are never
// stored or logged. Verification is constant-time.
const crypto = require('crypto');

const N = 16384, R = 8, P = 1, KEYLEN = 64;

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(String(password), salt, KEYLEN, { N, r: R, p: P });
  return `scrypt$${N}$${salt.toString('hex')}$${key.toString('hex')}`;
}

function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'scrypt') return false;
  const n = Number(parts[1]);
  const salt = Buffer.from(parts[2], 'hex');
  const expected = Buffer.from(parts[3], 'hex');
  const actual = crypto.scryptSync(String(password), salt, expected.length, { N: n, r: R, p: P });
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

// 12 characters from letters, digits and symbols, using a cryptographic RNG.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%^&*-_=+?';
function generatePassword(length = 12) {
  const all = LETTERS + DIGITS + SYMBOLS;
  const pick = (set) => set[crypto.randomInt(0, set.length)];
  const chars = [pick(LETTERS), pick(DIGITS), pick(SYMBOLS)];
  while (chars.length < length) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

module.exports = { hashPassword, verifyPassword, generatePassword };
