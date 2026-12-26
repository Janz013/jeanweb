const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const s = require('../utils/serializers');
const { paginate, pageMeta } = require('../utils/pagination');
const emailService = require('./emailService');
const notify = require('./notificationService');
const activity = require('./activityLogService');

const include = { assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } } };
// The whole conversation: every reply emailed, oldest first.
const threadInclude = { ...include, replies: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], include: { sentBy: { select: { id: true, firstName: true, lastName: true } } } } };

/** Public contact form. */
async function create(data, user) {
  const i = await prisma.inquiry.create({
    data: { userId: user?.id ?? null, name: data.name, email: data.email, phone: data.phone || null, subject: data.subject, message: data.message },
    include,
  });
  emailService.adminNewInquiry(i);
  notify.notifyStaff({ type: 'INQUIRY', title: 'New inquiry', message: `${i.name}: ${i.subject}`, link: `/admin/inquiries/${i.id}` });
  return i;
}

async function list(q) {
  const pg = paginate(q, 20);
  const where = {
    archivedAt: q.archived ? { not: null } : null,
    ...(q.status && { status: q.status }),
    ...(q.assignedToId && { assignedToId: q.assignedToId }),
    ...(q.q && { OR: [{ name: { contains: q.q } }, { email: { contains: q.q } }, { subject: { contains: q.q } }, { message: { contains: q.q } }] }),
  };
  const [rows, total, counts] = await Promise.all([
    prisma.inquiry.findMany({ where, include, orderBy: { createdAt: 'desc' }, skip: pg.skip, take: pg.take }),
    prisma.inquiry.count({ where }),
    prisma.inquiry.groupBy({ by: ['status'], where: { archivedAt: null }, _count: { _all: true } }),
  ]);
  return { items: rows.map(s.inquiry), meta: { ...pageMeta(pg, total), statusCounts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) } };
}

async function get(id) {
  const i = await prisma.inquiry.findUnique({ where: { id }, include: threadInclude });
  if (!i) throw ApiError.notFound('Inquiry not found');
  return s.inquiry(i);
}

/** Update status/assignee; a `response` is emailed to the person and marks it IN_PROGRESS/RESOLVED. */
async function update(id, data, req) {
  const current = await prisma.inquiry.findUnique({ where: { id } });
  if (!current) throw ApiError.notFound('Inquiry not found');
  if (data.assignedToId) {
    const staff = await prisma.user.findFirst({ where: { id: data.assignedToId, status: 'ACTIVE', role: { name: { in: ['ADMIN', 'STAFF'] } } } });
    if (!staff) throw ApiError.unprocessable('Assignee must be an active staff member', [{ field: 'assignedToId', message: 'Choose an active staff member' }]);
  }
  const patch = {};
  if (data.status) patch.status = data.status;
  if (data.assignedToId !== undefined) patch.assignedToId = data.assignedToId || null;
  if (data.response) {
    patch.response = data.response;
    patch.respondedAt = new Date();
    if (!data.status && current.status === 'NEW') patch.status = 'IN_PROGRESS';
  }
  const i = await prisma.$transaction(async (tx) => {
    // Each reply is kept, so the conversation shows them all.
    if (data.response) await tx.inquiryReply.create({ data: { inquiryId: id, body: data.response, sentById: req.user?.id ?? null } });
    return tx.inquiry.update({ where: { id }, data: patch, include: threadInclude });
  });
  if (data.response) emailService.inquiryResponse(i);
  await activity.log(req, data.response ? 'INQUIRY_RESPONDED' : 'INQUIRY_UPDATED', 'Inquiry', id, { status: patch.status, assignedToId: patch.assignedToId });
  return s.inquiry(i);
}

async function setArchived(id, archived, req) {
  const current = await prisma.inquiry.findUnique({ where: { id } });
  if (!current) throw ApiError.notFound('Inquiry not found');
  const i = await prisma.inquiry.update({ where: { id }, data: { archivedAt: archived ? new Date() : null }, include: threadInclude });
  await activity.log(req, archived ? 'INQUIRY_ARCHIVED' : 'INQUIRY_UNARCHIVED', 'Inquiry', id);
  return s.inquiry(i);
}

module.exports = { create, list, get, update, setArchived };
