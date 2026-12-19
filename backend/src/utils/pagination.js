const MAX_LIMIT = 100;

/** From validated query values → Prisma skip/take plus page info. */
function paginate({ page, limit } = {}, defaultLimit = 12) {
  const p = Math.max(1, Number.parseInt(page, 10) || 1);
  const l = Math.min(MAX_LIMIT, Math.max(1, Number.parseInt(limit, 10) || defaultLimit));
  return { page: p, limit: l, skip: (p - 1) * l, take: l };
}

const pageMeta = ({ page, limit }, total) => ({
  page,
  limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});

module.exports = { paginate, pageMeta, MAX_LIMIT };
