/**
 * Every reservation needs a 50% deposit before it is confirmed. The deposit is paid to the agency
 * (Wise, GCash, bank…), never on this website; the other half is paid in person on the tour day.
 */
const { D, ZERO, Decimal } = require('./money');

const DEPOSIT_RATE = 0.5;

/** Half the total, rounded up to the centavo. */
const depositOf = (total) => D(total).mul(DEPOSIT_RATE).toDecimalPlaces(2, Decimal.ROUND_UP);

/** What is still missing from the deposit (zero once enough has been received). */
function depositDue(b) {
  const due = depositOf(b.totalAmount).sub(D(b.amountPaid));
  return due.gt(0) ? due : ZERO;
}

const depositMet = (b) => depositDue(b).lte(0);

module.exports = { DEPOSIT_RATE, depositOf, depositDue, depositMet };
