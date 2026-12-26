-- A shared review link per reservation: everyone in the group can review (one review per traveler).

-- Several reviews per reservation: a plain index replaces the unique one (the foreign key needs an index).
CREATE INDEX `reviews_booking_id_idx` ON `reviews`(`booking_id`);
DROP INDEX `reviews_booking_id_key` ON `reviews`;

-- The group's review link key.
ALTER TABLE `bookings` ADD COLUMN `review_key` VARCHAR(40) NULL;
CREATE UNIQUE INDEX `bookings_review_key_key` ON `bookings`(`review_key`);

-- Reservations already completed get their key now (22 random URL-safe characters).
UPDATE `bookings`
   SET `review_key` = TRIM(TRAILING '=' FROM REPLACE(REPLACE(TO_BASE64(RANDOM_BYTES(16)), '+', '-'), '/', '_'))
 WHERE `status` = 'COMPLETED' AND `review_key` IS NULL;
