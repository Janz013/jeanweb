const prisma = require('../config/prisma');

/** In-app notification for one registered user. Never throws. */
async function notifyUser(userId, { type = 'SYSTEM', title, message, link = null }) {
  if (!userId) return;
  try {
    await prisma.notification.create({ data: { userId, type, title, message, link } });
  } catch (err) {
    console.error('[notify] failed:', err.message);
  }
}

/** In-app notification for every active ADMIN and STAFF user. Never throws. */
async function notifyStaff({ type = 'SYSTEM', title, message, link = null }) {
  try {
    const staff = await prisma.user.findMany({
      where: { status: 'ACTIVE', role: { name: { in: ['ADMIN', 'STAFF'] } } },
      select: { id: true },
    });
    if (!staff.length) return;
    await prisma.notification.createMany({
      data: staff.map((u) => ({ userId: u.id, type, title, message, link })),
    });
  } catch (err) {
    console.error('[notify] staff failed:', err.message);
  }
}

module.exports = { notifyUser, notifyStaff };
