-- The payment screenshot option was removed: nothing records an emailed screenshot any more.
ALTER TABLE `bookings` DROP COLUMN `payment_claim_proof_sent_at`;
