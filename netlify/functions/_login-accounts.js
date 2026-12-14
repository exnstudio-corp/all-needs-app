// Account names for login. Every login has a name (username) and a password.
// House accounts take their name from environment variables; client accounts
// and branches store theirs in the database. Names are unique across all
// three sources, compared case-insensitively.
const HOUSE_ACCOUNTS = [
  { nameVar: 'DASHBOARD_USERNAME', passwordVar: 'DASHBOARD_PASSWORD', branch: 'main' },
  { nameVar: 'DASHBOARD_USERNAME_BRANCH2', passwordVar: 'DASHBOARD_PASSWORD_BRANCH2', branch: 'new_station' },
  { nameVar: 'DASHBOARD_USERNAME_BRANCH3', passwordVar: 'DASHBOARD_PASSWORD_BRANCH3', branch: 'left_corner' }
];

function normaliseName(value) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ').slice(0, 60);
}

function sameName(a, b) {
  return normaliseName(a).toLowerCase() === normaliseName(b).toLowerCase();
}

// Returns the house account whose name matches, or null.
function houseAccountFor(name) {
  for (const acc of HOUSE_ACCOUNTS) {
    const configured = process.env[acc.nameVar];
    if (configured && sameName(name, configured)) return acc;
  }
  return null;
}

module.exports = { HOUSE_ACCOUNTS, normaliseName, sameName, houseAccountFor };
