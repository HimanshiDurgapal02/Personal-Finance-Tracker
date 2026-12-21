const express = require('express');
const { body, param } = require('express-validator');
const { authenticate } = require('../middleware/auth');
const { requireRole, canWrite } = require('../middleware/rbac');
const { validate } = require('../middleware/validate');
const service = require('../services/transactionService');

const router = express.Router();

router.use(authenticate);

/**
 * @swagger
 * /api/transactions:
 *   get:
 *     summary: List transactions (search, filter, sort, paginate)
 *     description: |
 *       Accessible to all roles. Admins see every transaction;
 *       users and read-only users see only their own.
 *     tags: [Transactions]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: page,     in: query, schema: { type: integer, default: 1 } }
 *       - { name: limit,    in: query, schema: { type: integer, default: 10, maximum: 100 } }
 *       - { name: search,   in: query, schema: { type: string }, description: Matches description/category }
 *       - { name: type,     in: query, schema: { type: string, enum: [income, expense] } }
 *       - { name: category, in: query, schema: { type: string } }
 *       - { name: from,     in: query, schema: { type: string, format: date } }
 *       - { name: to,       in: query, schema: { type: string, format: date } }
 *       - { name: sortBy,   in: query, schema: { type: string, enum: [tx_date, amount, created_at, description] } }
 *       - { name: order,    in: query, schema: { type: string, enum: [asc, desc] } }
 *     responses:
 *       200: { description: Paginated transaction list }
 *       401: { description: Unauthorized }
 */
router.get('/', async (req, res, next) => {
  try {
    const { page, limit, search, type, category, from, to, sortBy, order } = req.query;
    const result = await service.list(req.user.id, req.user.role, {
      page,
      limit,
      search,
      type,
      category,
      from,
      to,
      sortBy,
      order,
    });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

/**
 * @swagger
 * /api/transactions:
 *   post:
 *     summary: Create a transaction (admin and user roles only)
 *     tags: [Transactions]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [type, amount, category_id, date]
 *             properties:
 *               type:        { type: string, enum: [income, expense] }
 *               amount:      { type: number, example: 250.5 }
 *               category_id: { type: integer, example: 1 }
 *               description: { type: string, example: "Groceries" }
 *               date:        { type: string, format: date, example: "2026-12-22" }
 *     responses:
 *       201: { description: Created transaction }
 *       403: { description: read-only role forbidden }
 *       429: { description: Rate limited (100 per hour) }
 */
router.post(
  '/',
  requireRole('admin', 'user'),
  [
    body('type').isIn(['income', 'expense']).withMessage('type must be income or expense'),
    body('amount').isFloat({ gt: 0 }).withMessage('amount must be > 0'),
    body('category_id').isInt({ min: 1 }).withMessage('category_id required'),
    body('date').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('date must be YYYY-MM-DD'),
    body('description').optional().isString().trim().isLength({ max: 300 }),
  ],
  validate,
  async (req, res, next) => {
    try {
      const created = await service.create(req.user.id, req.body);
      return res.status(201).json({ transaction: created });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * @swagger
 * /api/transactions/{id}:
 *   put:
 *     summary: "Update a transaction (admin: any, user: own only)"
 *     tags: [Transactions]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: id, in: path, required: true, schema: { type: integer } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               type:        { type: string, enum: [income, expense] }
 *               amount:      { type: number }
 *               category_id: { type: integer }
 *               description: { type: string }
 *               date:        { type: string, format: date }
 *     responses:
 *       200: { description: Updated transaction }
 *       403: { description: Not allowed (read-only role or foreign record) }
 *       404: { description: Not found }
 */
router.put(
  '/:id',
  requireRole('admin', 'user'),
  [
    param('id').isInt({ min: 1 }).withMessage('invalid id'),
    body('type').optional().isIn(['income', 'expense']),
    body('amount').optional().isFloat({ gt: 0 }),
    body('category_id').optional().isInt({ min: 1 }),
    body('date').optional().matches(/^\d{4}-\d{2}-\d{2}$/),
    body('description').optional().isString().trim().isLength({ max: 300 }),
  ],
  validate,
  async (req, res, next) => {
    try {
      const updated = await service.update(Number(req.params.id), req.user, req.body);
      return res.json({ transaction: updated });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * @swagger
 * /api/transactions/{id}:
 *   delete:
 *     summary: "Delete a transaction (admin: any, user: own only)"
 *     tags: [Transactions]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: id, in: path, required: true, schema: { type: integer } }
 *     responses:
 *       200: { description: Deleted }
 *       403: { description: Not allowed (read-only role or foreign record) }
 *       404: { description: Not found }
 */
router.delete('/:id', requireRole('admin', 'user'), async (req, res, next) => {
  try {
    await service.remove(Number(req.params.id), req.user);
    return res.json({ success: true });
  } catch (err) {
    return next(err);
  }
});

/** Exposed for route-level capability checks in the UI. */
router.getCapabilities = (role) => ({ canWrite: canWrite(role) });

module.exports = router;
