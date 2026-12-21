const express = require('express');
const { body } = require('express-validator');
const { query } = require('../db/pool');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const { validate } = require('../middleware/validate');
const cache = require('../services/cache');
const config = require('../config');
const { sanitizeText } = require('../utils/sanitize');

const router = express.Router();

/**
 * @swagger
 * /api/categories:
 *   get:
 *     summary: List categories (all roles)
 *     description: Cached for 1 hour (invalidated when categories change).
 *     tags: [Categories]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Array of categories }
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const categories = await cache.wrap(
      'categories:all',
      config.cacheTtl.categories,
      async () => {
        const result = await query(
          `SELECT id, name, kind, color FROM categories ORDER BY kind, name`
        );
        return result.rows;
      }
    );
    return res.json({ categories });
  } catch (err) {
    return next(err);
  }
});

/**
 * @swagger
 * /api/categories:
 *   post:
 *     summary: Create a category (admin only)
 *     tags: [Categories]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name:  { type: string, example: "Subscriptions" }
 *               kind:  { type: string, enum: [expense, income, both], default: expense }
 *               color: { type: string, example: "#10b981" }
 *     responses:
 *       201: { description: Created }
 *       403: { description: Non-admin }
 */
router.post(
  '/',
  authenticate,
  requireRole('admin'),
  [
    body('name').trim().isLength({ min: 2, max: 80 }),
    body('kind').optional().isIn(['expense', 'income', 'both']),
    body('color').optional().matches(/^#[0-9a-fA-F]{3,8}$/),
  ],
  validate,
  async (req, res, next) => {
    try {
      const name = sanitizeText(req.body.name, 80);
      const kind = req.body.kind || 'expense';
      const color = req.body.color || '#6366f1';
      const result = await query(
        `INSERT INTO categories (name, kind, color) VALUES ($1, $2, $3)
         RETURNING id, name, kind, color`,
        [name, kind, color]
      );
      await cache.del('categories:all');
      return res.status(201).json({ category: result.rows[0] });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'Category already exists' });
      }
      return next(err);
    }
  }
);

module.exports = router;
