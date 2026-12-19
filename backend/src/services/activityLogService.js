const prisma = require('../config/prisma');

/**
 * Audit trail for staff/admin actions. Never throws: a logging failure must not break the action.
 * @param {import('express').Request} req
 */
async function log(req, action, entityType = null, entityId = null, details = null, db = prisma) {
  try {
    await db.activityLog.create({
      data: {
        userId: req?.user?.id ?? null,
        action,
        entityType,
        entityId,
        details: details ?? undefined,
        ipAddress: req?.ip?.slice(0, 45) ?? null,
        userAgent: req?.get?.('user-agent')?.slice(0, 255) ?? null,
      },
    });
  } catch (err) {
    console.error('[activityLog] failed:', err.message);
  }
}

module.exports = { log };
