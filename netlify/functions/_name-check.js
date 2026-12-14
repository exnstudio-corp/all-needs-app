// Is a login name free? Checks house names (environment), client usernames
// and branch names, case-insensitively. `ignoreMerchantId` lets an account
// keep its own name when it is being edited.
const { getSupabase } = require('./_supabase');
const { HOUSE_ACCOUNTS, sameName } = require('./_login-accounts');

async function nameTaken(name, { ignoreMerchantId = null, ignoreBranchId = null } = {}) {
  for (const acc of HOUSE_ACCOUNTS) {
    const configured = process.env[acc.nameVar];
    if (configured && sameName(name, configured)) return true;
  }
  const supabase = getSupabase();
  const { data: merchants, error: mErr } = await supabase.from('merchants').select('id, username');
  if (mErr) throw mErr;
  if ((merchants || []).some(m => m.id !== ignoreMerchantId && m.username && sameName(name, m.username))) return true;
  const { data: branches, error: bErr } = await supabase.from('branches').select('id, name');
  if (bErr) throw bErr;
  if ((branches || []).some(b => b.id !== ignoreBranchId && sameName(name, b.name))) return true;
  return false;
}

module.exports = { nameTaken };
