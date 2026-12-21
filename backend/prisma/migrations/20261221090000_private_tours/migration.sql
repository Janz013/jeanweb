-- Private or joiners: each tour says which it offers (and a per-person price for private);
-- each reservation records which one the customer chose. Existing tours and reservations are joiners.
ALTER TABLE `tour_packages`
  ADD COLUMN `offers_joiners` BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN `offers_private` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `private_price` DECIMAL(12, 2) NULL;

ALTER TABLE `bookings` ADD COLUMN `tour_type` ENUM('JOINERS', 'PRIVATE') NOT NULL DEFAULT 'JOINERS';
