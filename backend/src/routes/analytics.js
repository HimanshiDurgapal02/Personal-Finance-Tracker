const express = require('express');
const { authenticate } = require('../middleware/auth');
const { analyticsLimiter } = require('../middleware/rateLimiter');
const { getAnalytics } = require('../services/analyticsService');

const router = express.Router();

/**
 * @swagger
 * /api/analytics:
 *   get:
 *     summary: Dashboard analytics (all roles, including read-only)
 *     description: |
 *       Returns KPI summary, 12-month income/expense trend, category-wise
 *       expense breakdown and yearly overview. Cached for 15 minutes per
 *       user and invalidated on every transaction mutation.
 *     tags: [Analytics]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: year
 *         in: query
 *         description: Year for the report (defaults to current year)
 *         schema: { type: integer, example: 2026 }
 *     responses:
 *       200:
 *         description: Analytics payload
 *       401: { description: Unauthorized }
 *       429: { description: Rate limited (50 per hour) }
 */
router.get('/', authenticate, analyticsLimiter, async (req, res, next) => {
  try {
    const data = await getAnalytics(req.user.id, req.user.role, {
      year: req.query.year,
    });
    return res.json(data);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
