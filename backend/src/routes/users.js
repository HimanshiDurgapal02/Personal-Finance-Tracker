const express = require('express');
const { body } = require('express-validator');
const { query } = require('../db/pool');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const { validate } = require('../middleware/validate');

const router = express.Router();

// All user-management routes are admin-only.
router.use(authenticate, requireRole('admin'));

/**
 * @swagger
 * /api/users:
 *   get:
 *     summary: List all users (admin only)
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: page,  in: query, schema: { type: integer, default: 1 } }
 *       - { name: limit, in: query, schema: { type: integer, default: 20 } }
 *     responses:
 *       200: { description: Paginated users with transaction counts }
 *       403: { description: Non-admin }
 */
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;

    const countRes = await query(`SELECT COUNT(*)::int AS total FROM users`);
    const total = countRes.rows[0].total;

    const result = await query(
      `SELECT u.id, u.name, u.email, u.role, u.created_at,
              COUNT(t.id)::int AS transaction_count
         FROM users u
         LEFT JOIN transactions t ON t.user_id = u.id
        GROUP BY u.id
        ORDER BY u.id
        LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    return res.json({
      users: result.rows,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * @swagger
 * /api/users/{id}/role:
 *   patch:
 *     summary: Change a user's role (admin only)
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: id, in: path, required: true, schema: { type: integer } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [role]
 *             properties:
 *               role: { type: string, enum: [admin, user, read-only] }
 *     responses:
 *       200: { description: Updated user }
 *       403: { description: Non-admin or self-demotion guard }
 */
router.patch(
  '/:id/role',
  [
    body('role').isIn(['admin', 'user', 'read-only']).withMessage('invalid role'),
  ],
  validate,
  async (req, res, next) => {
    try {
      const targetId = Number(req.params.id);
      if (targetId === req.user.id && req.body.role !== 'admin') {
        return res.status(403).json({ error: 'You cannot change your own role' });
      }
      const result = await query(
        `UPDATE users SET role = $1 WHERE id = $2
         RETURNING id, name, email, role, created_at`,
        [req.body.role, targetId]
      );
      if (!result.rows.length) return res.status(404).json({ error: 'User not found' });
      return res.json({ user: result.rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * @swagger
 * /api/users/{id}:
 *   delete:
 *     summary: Delete a user (admin only, cannot delete yourself)
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: id, in: path, required: true, schema: { type: integer } }
 *     responses:
 *       200: { description: Deleted }
 *       403: { description: Self-delete blocked }
 */
router.delete('/:id', async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    if (targetId === req.user.id) {
      return res.status(403).json({ error: 'You cannot delete your own account' });
    }
    const result = await query(`DELETE FROM users WHERE id = $1 RETURNING id`, [targetId]);
    if (!result.rows.length) return res.status(404).json({ error: 'User not found' });
    return res.json({ success: true });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
