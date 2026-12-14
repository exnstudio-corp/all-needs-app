// Small helpers to keep responses consistent across every function.
function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    },
    body: JSON.stringify(body)
  };
}

function ok(body) { return json(200, body); }
function created(body) { return json(201, body); }
function badRequest(message) { return json(400, { error: message || 'Bad request.' }); }
function unauthorized(message) { return json(401, { error: message || 'Not authenticated.' }); }
function methodNotAllowed() { return json(405, { error: 'Method not allowed.' }); }
function serverError(message) { return json(500, { error: message || 'Something went wrong on our end.' }); }

module.exports = { json, ok, created, badRequest, unauthorized, methodNotAllowed, serverError };
