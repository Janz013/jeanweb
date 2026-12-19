-- Pick-up time, "I've paid" claims, cancellation requests, partner transfers, reminder tracking
ALTER TABLE `bookings`
  ADD COLUMN `pickup_time` VARCHAR(5) NULL,
  ADD COLUMN `payment_claim_reference` VARCHAR(120) NULL,
  ADD COLUMN `payment_claim_amount` DECIMAL(12, 2) NULL,
  ADD COLUMN `payment_claim_note` VARCHAR(500) NULL,
  ADD COLUMN `payment_claimed_at` DATETIME(3) NULL,
  ADD COLUMN `cancel_requested_at` DATETIME(3) NULL,
  ADD COLUMN `cancel_request_reason` VARCHAR(500) NULL,
  ADD COLUMN `transferred_to` VARCHAR(150) NULL,
  ADD COLUMN `transferred_travelers` INTEGER NULL,
  ADD COLUMN `transfer_note` VARCHAR(500) NULL,
  ADD COLUMN `transferred_at` DATETIME(3) NULL,
  ADD COLUMN `trip_reminder_sent_at` DATETIME(3) NULL,
  ADD COLUMN `payment_reminder_sent_at` DATETIME(3) NULL;

CREATE INDEX `bookings_payment_claimed_at_idx` ON `bookings`(`payment_claimed_at`);
CREATE INDEX `bookings_cancel_requested_at_idx` ON `bookings`(`cancel_requested_at`);

-- Tour page extras
ALTER TABLE `tour_packages`
  ADD COLUMN `what_to_bring` TEXT NULL,
  ADD COLUMN `faqs` JSON NULL;
