const { verifyToken } = require('../utils/jwt');

/**
 * Authentication middleware.
 * Accepts the JWT from (in order):
 *   1. Authorization: Bearer <JWT>   (standard)
 *   2. X-Access-Token: <JWT>         (fallback when a proxy strips Authorization)
 *   3. ?access_token=<JWT>           (last-resort fallback, auto-retried by the client)
 * On success attaches { id, email, role, name } to req.user.
 */
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, bearer] = header.split(' ');

  let token = scheme === 'Bearer' ? bearer : '';
  if (!token) token = req.headers['x-access-token'] || '';
  if (!token) token = req.query.access_token || '';

  if (!token) {
    return res.status(401).json({
      error: 'Authentication required',
      message: 'Send a valid JWT in the Authorization: Bearer <token> header.',
    });
  }

  try {
    const claims = verifyToken(token);
    req.user = {
      id: Number(claims.sub),
      email: claims.email,
      role: claims.role,
      name: claims.name,
    };
    return next();
  } catch (err) {
    const expired = err.name === 'TokenExpiredError';
    return res.status(401).json({
      error: expired ? 'Token expired' : 'Invalid token',
      message: expired ? 'Please log in again.' : 'The access token is not valid.',
    });
  }
}

module.exports = { authenticate };
