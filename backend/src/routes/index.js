const { Router } = require('express');
const prisma = require('../config/prisma');

const router = Router();

router.get('/health', async (_req, res) => {
  let database = 'connected';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = 'unreachable';
  }
  const ok = database === 'connected';
  res.status(ok ? 200 : 503).json({
    success: ok,
    data: { status: ok ? 'ok' : 'degraded', database, time: new Date().toISOString() },
  });
});

router.use('/cron', require('./cronRoutes'));
router.use('/auth', require('./authRoutes'));
router.use('/bookings', require('./bookingRoutes'));
router.use('/admin', require('./adminRoutes'));
router.use('/', require('./catalogueRoutes'));
router.use('/', require('./publicRoutes'));

module.exports = router;
