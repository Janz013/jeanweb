const crypto = require('crypto');

/** URL-safe random token (default 32 bytes → 43 chars). */
const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

/** Hex SHA-256: tokens are stored only as hashes. */
const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

/** Constant-time comparison of two hex digests. */
function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

module.exports = { randomToken, sha256, safeEqualHex };
