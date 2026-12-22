const express = require('express');
const bcrypt = require('bcryptjs');
const { body } = require('express-validator');
const { query } = require('../db/pool');
const { signToken } = require('../utils/jwt');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { sanitizeEmail, sanitizeText } = require('../utils/sanitize');

const router = express.Router();
const { authLimiter } = require('../middleware/rateLimiter');

function publicUser(row) {
  return { id: row.id, name: row.name, email: row.email, role: row.role, created_at: row.created_at };
}

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Register a new user (role defaults to 'user')
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, password]
 *             properties:
 *               name:   { type: string, example: "Asha Sharma" }
 *               email:  { type: string, format: email, example: "asha@example.com" }
 *               password: { type: string, minLength: 6, example: "Secret@123" }
 *     responses:
 *       201: { description: User created, returns token + user }
 *       400: { description: Validation error }
 *       409: { description: Email already registered }
 */
router.post(
  '/register',
  authLimiter,
  [
    body('name').trim().isLength({ min: 2, max: 120 }).withMessage('name must be 2-120 chars'),
    body('email').isEmail().withMessage('valid email required').normalizeEmail(),
    body('password').isLength({ min: 6, max: 72 }).withMessage('password must be 6+ chars'),
  ],
  validate,
  async (req, res, next) => {
    try {
      const name = sanitizeText(req.body.name, 120);
      const email = sanitizeEmail(req.body.email);
      const existing = await query(`SELECT id FROM users WHERE email = $1`, [email]);
      if (existing.rows.length) {
        return res.status(409).json({ error: 'Email already registered' });
      }

      const hash = await bcrypt.hash(req.body.password, 10);
      const inserted = await query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, 'user')
         RETURNING id, name, email, role, created_at`,
        [name, email, hash]
      );
      const user = inserted.rows[0];
      const token = signToken(user);
      return res.status(201).json({ token, user: publicUser(user) });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Log in and receive a JWT
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email:    { type: string, example: "user@demo.com" }
 *               password: { type: string, example: "User@123" }
 *     responses:
 *       200: { description: Returns token + user (incl. role) }
 *       401: { description: Invalid credentials }
 *       429: { description: Rate limited (5 per 15 min) }
 */
router.post(
  '/login',
  authLimiter,
  [
    body('email').isEmail().withMessage('valid email required').normalizeEmail(),
    body('password').notEmpty().withMessage('password required'),
  ],
  validate,
  async (req, res, next) => {
    try {
      const email = sanitizeEmail(req.body.email);
      const result = await query(`SELECT * FROM users WHERE email = $1`, [email]);
      const user = result.rows[0];

      const ok = user && (await bcrypt.compare(req.body.password, user.password_hash));
      if (!ok) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      const token = signToken(user);
      return res.json({ token, user: publicUser(user) });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * @swagger
 * /api/auth/me:
 *   get:
 *     summary: Current authenticated user
 *     tags: [Auth]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: User profile }
 *       401: { description: Not authenticated }
 */
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const result = await query(
      `SELECT id, name, email, role, created_at FROM users WHERE id = $1`,
      [req.user.id]
    );
    if (!result.rows.length) return res.status(401).json({ error: 'User not found' });
    return res.json({ user: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
