const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const cache = require('../services/cache');

const router = express.Router();

/**
 * @swagger
 * /api/metrics/cache:
 *   get:
 *     summary: Cache performance metrics (admin only)
 *     description: Shows hit rate proving caching effectiveness.
 *     tags: [Metrics]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Cache statistics }
 *       403: { description: Non-admin }
 */
router.get('/cache', authenticate, requireRole('admin'), (req, res) => {
  res.json({ cache: cache.getStats() });
});

module.exports = router;
