-- Where a customer's screenshot of their payment is kept (private storage, only staff can open it).
ALTER TABLE `bookings` ADD COLUMN `payment_claim_proof` VARCHAR(255) NULL;
