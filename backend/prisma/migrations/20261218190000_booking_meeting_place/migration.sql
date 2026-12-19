-- AlterTable: where the customer wants to be picked up or met, per reservation.
ALTER TABLE `bookings` ADD COLUMN `meeting_place` VARCHAR(255) NULL AFTER `special_requests`;
