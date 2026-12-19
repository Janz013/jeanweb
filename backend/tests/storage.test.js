const { prisma, ADMIN, loginAs, newStaff } = require('./helpers');
const storage = require('../src/services/storageService');

const DAY = 24 * 60 * 60 * 1000;
let admin;
let adminUser;
beforeAll(async () => {
  admin = await loginAs(ADMIN);
  adminUser = await prisma.user.findUniqueOrThrow({ where: { email: ADMIN.email } });
});

describe('Database storage', () => {
  it('shows the size of each table and what can be cleaned up (admins only)', async () => {
    const res = await admin.get('/api/admin/storage');
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.totalBytes).toBeGreaterThan(0);
    expect(d.tables.find((t) => t.table === 'bookings')).toMatchObject({ label: 'Reservations' });
    expect(d.tables.some((t) => t.table.startsWith('_prisma'))).toBe(false);
    expect(d.rules).toEqual({ notificationDays: storage.NOTIFICATION_DAYS, activityLogDays: storage.ACTIVITY_LOG_DAYS });
    expect((await (await newStaff()).get('/api/admin/storage')).status).toBe(403);
  });

  it('removes only old notifications and old activity-log entries', async () => {
    const now = Date.now();
    const oldNote = await prisma.notification.create({ data: { userId: adminUser.id, title: 'Old', message: 'old note', createdAt: new Date(now - 120 * DAY) } });
    const newNote = await prisma.notification.create({ data: { userId: adminUser.id, title: 'New', message: 'new note' } });
    const oldLog = await prisma.activityLog.create({ data: { action: 'TEST_OLD', createdAt: new Date(now - 3 * 365 * DAY) } });
    const newLog = await prisma.activityLog.create({ data: { action: 'TEST_NEW', createdAt: new Date(now - 400 * DAY) } });
    const bookingsBefore = await prisma.booking.count();

    const before = (await admin.get('/api/admin/storage')).body.data.cleanable;
    expect(before.notifications).toBeGreaterThanOrEqual(1);
    expect(before.activityLogs).toBeGreaterThanOrEqual(1);

    const res = await admin.post('/api/admin/storage/clean-up');
    expect(res.status).toBe(200);
    expect(res.body.data.removed.notifications).toBeGreaterThanOrEqual(1);
    expect(res.body.data.removed.activityLogs).toBeGreaterThanOrEqual(1);
    expect(res.body.data.freedBytes).toBeGreaterThanOrEqual(0);

    expect(await prisma.notification.findUnique({ where: { id: oldNote.id } })).toBeNull();
    expect(await prisma.notification.findUnique({ where: { id: newNote.id } })).not.toBeNull();
    expect(await prisma.activityLog.findUnique({ where: { id: oldLog.id } })).toBeNull();
    expect(await prisma.activityLog.findUnique({ where: { id: newLog.id } })).not.toBeNull();
    expect(await prisma.booking.count()).toBe(bookingsBefore);
    expect((await admin.get('/api/admin/storage')).body.data.cleanable).toEqual({ notifications: 0, activityLogs: 0 });
    expect(await prisma.activityLog.findFirst({ where: { action: 'STORAGE_CLEANED' } })).not.toBeNull();
  });
});
