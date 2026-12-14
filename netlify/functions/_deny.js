// A 403 response for an area the caller's branch is not allowed to use.
function denied(message) {
  return {
    statusCode: 403,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify({ error: message || 'Your branch does not have access to this area.' })
  };
}
module.exports = { denied };
