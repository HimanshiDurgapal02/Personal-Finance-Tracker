const { verifyToken } = require('../utils/jwt');

/**
 * Authentication middleware.
 * Expects:  Authorization: Bearer <JWT>
 * On success attaches { id, email, role, name } to req.user.
 */
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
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
