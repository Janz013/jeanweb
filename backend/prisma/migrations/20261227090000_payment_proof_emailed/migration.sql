-- When the customer's screenshot of their payment was emailed to the agency with "I've paid".
-- The image itself is not stored: it is only in that email.
ALTER TABLE `bookings` ADD COLUMN `payment_claim_proof_sent_at` DATETIME(3) NULL;
