const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const { randomToken, sha256 } = require('../utils/tokens');
const emailService = require('./emailService');

// Used to keep login timing the same whether or not the email exists.
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer-not-a-real-password', 10);

function durationMs(spec) {
  const m = /^(\d+)\s*([smhd])$/.exec(String(spec).trim());
  if (!m) throw new Error(`Invalid duration "${spec}" (use e.g. 1d, 12h, 30m)`);
  return Number(m[1]) * { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[m[2]];
}

function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/',
    ...(maxAge !== undefined && { maxAge }),
  };
}

/** Sign a session JWT and set it as an httpOnly cookie. */
function startSession(res, user, remember = false) {
  const expiresIn = remember ? env.JWT_REMEMBER_EXPIRES_IN : env.JWT_EXPIRES_IN;
  const token = jwt.sign({ sub: String(user.id), tv: user.tokenVersion }, env.JWT_SECRET, { algorithm: 'HS256', expiresIn });
  res.cookie(env.AUTH_COOKIE_NAME, token, cookieOptions(durationMs(expiresIn)));
}

function clearSession(res) {
  res.clearCookie(env.AUTH_COOKIE_NAME, cookieOptions());
}

const withRole = { role: true };

/** Only agency staff and admins have accounts; the public books as guests. */
const STAFF_ROLES = ['ADMIN', 'STAFF'];
const isStaffUser = (user) => STAFF_ROLES.includes(user?.role?.name);

async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email }, include: withRole });
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  // Leftover customer accounts (from before guest-only booking) get the same generic answer.
  if (!user || !valid || !isStaffUser(user)) throw ApiError.unauthorized('Incorrect email or password');
  if (user.status !== 'ACTIVE') throw ApiError.forbidden('This account is not active. Please contact us for help.');
  return prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() }, include: withRole });
}

/** Invalidate every existing session of this user (all devices). */
async function revokeSessions(userId) {
  await prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
}

/** Always resolves the same way, whether or not the email exists. */
async function forgotPassword(email) {
  const user = await prisma.user.findUnique({ where: { email }, include: withRole });
  if (!user || user.status !== 'ACTIVE' || !isStaffUser(user)) return;
  const token = randomToken();
  await prisma.user.update({
    where: { id: user.id },
    data: {
      resetTokenHash: sha256(token),
      resetTokenExpiresAt: new Date(Date.now() + env.PASSWORD_RESET_TOKEN_TTL_MINUTES * 60 * 1000),
    },
  });
  emailService.passwordReset(user, token);
}

async function resetPassword(token, newPassword) {
  const user = await prisma.user.findFirst({
    where: { resetTokenHash: sha256(token), resetTokenExpiresAt: { gt: new Date() } },
  });
  if (!user) throw ApiError.badRequest('This reset link is invalid or has expired. Please request a new one.');
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await bcrypt.hash(newPassword, env.BCRYPT_SALT_ROUNDS),
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      tokenVersion: { increment: 1 }, // log out everywhere
    },
  });
}

async function updateProfile(userId, data) {
  const allowed = {};
  for (const k of ['firstName', 'lastName', 'phone']) if (data[k] !== undefined) allowed[k] = data[k] || (k === 'phone' ? null : data[k]);
  return prisma.user.update({ where: { id: userId }, data: allowed, include: withRole });
}

/** Changes the password and returns the user with the new tokenVersion (caller re-issues the cookie). */
async function changePassword(user, currentPassword, newPassword) {
  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) throw ApiError.badRequest('Your current password is incorrect');
  return prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(newPassword, env.BCRYPT_SALT_ROUNDS), tokenVersion: { increment: 1 } },
    include: withRole,
  });
}

module.exports = {
  login,
  revokeSessions,
  forgotPassword,
  resetPassword,
  updateProfile,
  changePassword,
  startSession,
  clearSession,
  durationMs,
};
