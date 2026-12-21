const jwt = require('jsonwebtoken');
const config = require('../config');

/** Sign a JWT carrying the identity + role claims used for RBAC. */
function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, name: user.name },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
}

/** Verify a JWT and return its claims, or throw. */
function verifyToken(token) {
  return jwt.verify(token, config.jwt.secret);
}

module.exports = { signToken, verifyToken };
