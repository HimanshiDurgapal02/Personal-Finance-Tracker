const { validationResult } = require('express-validator');

/**
 * Runs after express-validator chains; returns 400 with field errors.
 */
function validate(req, res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();

  const details = errors.array().map((e) => ({
    field: e.path,
    message: e.msg,
  }));
  return res.status(400).json({ error: 'Validation failed', details });
}

module.exports = { validate };
