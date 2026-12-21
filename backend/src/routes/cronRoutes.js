/**
 * POST /api/cron/run: lets an outside cron job (e.g. Hostinger hPanel → Cron Jobs) run the timed
 * jobs, and wakes the app up if the host paused it. Off unless CRON_SECRET (32+ characters) is set.
 * The secret is sent in a header, never in the address, so it does not end up in access logs:
 *   curl -fsS -X POST -H "Authorization: Bearer <CRON_SECRET>" https://your-site/api/cron/run
 */
const crypto = require('crypto');
const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');
const tasks = require('../services/scheduledTasks');

const router = Router();

const digest = (s) => crypto.createHash('sha256').update(String(s)).digest();
const secretMatches = (given) => Boolean(env.CRON_SECRET && given) && crypto.timingSafeEqual(digest(given), digest(env.CRON_SECRET));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test' && !process.env.TEST_RATE_LIMITS,
  handler: (_req, res) => res.status(429).json({ success: false, message: 'Too many requests. Please try again later.' }),
});

router.post('/run', limiter, async (req, res) => {
  // Not set up: behave as if the address did not exist.
  if (!env.CRON_SECRET) return res.status(404).json({ success: false, message: 'Not found' });
  const header = req.get('authorization') ?? '';
  const given = header.startsWith('Bearer ') ? header.slice(7).trim() : req.get('x-cron-key');
  if (!secretMatches(given)) return res.status(401).json({ success: false, message: 'Not allowed' });
  const result = await tasks.runDue();
  if (result.ran.length || result.failed.length) console.log(`[cron] ran: ${result.ran.join(', ') || 'none'}; failed: ${result.failed.join(', ') || 'none'}`);
  res.status(result.failed.length ? 500 : 200).json({ success: result.failed.length === 0, data: result });
});

module.exports = router;
