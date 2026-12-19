const crypto = require('crypto');
const env = require('../config/env');
const { localYmd } = require('./dates');

// No 0/O/1/I/L: easy to read out over the phone.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** e.g. OIP-261215-7KQ4MZ (reservations) or TRP-261215-7KQ4MZ (trips: several tours sent together). */
function generateReferenceNo(prefix = env.BOOKING_REF_PREFIX) {
  const ymd = localYmd().replace(/-/g, '').slice(2);
  let suffix = '';
  const bytes = crypto.randomBytes(6);
  for (const b of bytes) suffix += ALPHABET[b % ALPHABET.length];
  return `${prefix}-${ymd}-${suffix}`;
}

module.exports = { generateReferenceNo };
