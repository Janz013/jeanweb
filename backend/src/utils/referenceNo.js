const crypto = require('crypto');
const env = require('../config/env');
const { localYmd } = require('./dates');

// No 0/O/1/I/L: easy to read out over the phone.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/**
 * e.g. OIP-261215-7KQ4MZ. Tours reserved together from the cart share one reference with a line
 * number (OIP-261215-7KQ4MZ-1, -2…). Older carts used a TRP- prefix.
 */
function generateReferenceNo(prefix = env.BOOKING_REF_PREFIX) {
  const ymd = localYmd().replace(/-/g, '').slice(2);
  let suffix = '';
  const bytes = crypto.randomBytes(6);
  for (const b of bytes) suffix += ALPHABET[b % ALPHABET.length];
  return `${prefix}-${ymd}-${suffix}`;
}

module.exports = { generateReferenceNo };
