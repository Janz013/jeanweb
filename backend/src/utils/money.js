const { Prisma } = require('@prisma/client');

const D = (v) => new Prisma.Decimal(v ?? 0);
const ZERO = D(0);

/** "1234.50" for JSON responses. */
const money = (v) => (v === null || v === undefined ? null : D(v).toFixed(2));

module.exports = { D, ZERO, money, Decimal: Prisma.Decimal };
