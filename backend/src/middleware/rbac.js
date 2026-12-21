/**
 * Role-Based Access Control middleware.
 * Roles come from JWT claims (set at login) and are enforced here.
 *
 *   requireRole('admin')            -> only admin
 *   requireRole('admin', 'user')    -> admin and user (writes), read-only denied
 */
function requireRole(...allowedRoles) {
  return function rbac(req, res, next) {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: `Role '${req.user.role}' is not allowed to perform this action. Required: ${allowedRoles.join(' or ')}.`,
      });
    }
    return next();
  };
}

/** True when the role may create/update/delete transactions. */
function canWrite(role) {
  return role === 'admin' || role === 'user';
}

module.exports = { requireRole, canWrite };
