-- Staff accepted the request (the date works); the customer can now pay the 50% deposit.
ALTER TABLE `bookings` ADD COLUMN `accepted_at` DATETIME(3) NULL;
