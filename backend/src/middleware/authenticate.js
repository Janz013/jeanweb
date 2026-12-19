const jwt = require('jsonwebtoken');
const env = require('../config/env');
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');

/** Resolve the logged-in user from the auth cookie, or null. Never throws for a bad token. */
async function resolveUser(req) {
  const token = req.cookies?.[env.AUTH_COOKIE_NAME];
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return null;
  }
  const id = Number.parseInt(payload.sub, 10);
  if (!id) return null;
  const user = await prisma.user.findUnique({ where: { id }, include: { role: true } });
  // tokenVersion mismatch = logged out / password changed / suspended since the token was issued.
  if (!user || user.status !== 'ACTIVE' || user.tokenVersion !== payload.tv) return null;
  // Only staff and admins have accounts; sessions of leftover customer accounts are ignored.
  if (!['ADMIN', 'STAFF'].includes(user.role?.name)) return null;
  return user;
}

/** Requires a valid session. Sets req.user (with role) and req.role. */
async function authenticate(req, _res, next) {
  const user = await resolveUser(req);
  if (!user) throw ApiError.unauthorized();
  req.user = user;
  req.role = user.role.name;
  next();
}

/** Sets req.user if logged in; continues as anonymous otherwise (e.g. contact form). */
async function optionalAuth(req, _res, next) {
  const user = await resolveUser(req);
  if (user) {
    req.user = user;
    req.role = user.role.name;
  }
  next();
}

module.exports = { authenticate, optionalAuth, resolveUser };
