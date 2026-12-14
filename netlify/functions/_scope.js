// Which pricing/threshold "scope" a branch uses. The three house branches
// share one scope (they always have, by design). A client account has its
// own scope, equal to its id.
const { isHouse } = require('./_plans');

function scopeFor(branch) {
  return isHouse(branch) ? 'house' : String(branch);
}

module.exports = { scopeFor };
