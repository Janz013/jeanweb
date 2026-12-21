-- Van transfers: a package is a tour or a van transfer. Vans show a pick-up area ("from"), a travel
-- time and can leave several times a day; they need no tour category.
ALTER TABLE `tour_packages` DROP FOREIGN KEY `tour_packages_category_id_fkey`;

ALTER TABLE `tour_packages`
  ADD COLUMN `kind` ENUM('TOUR', 'VAN') NOT NULL DEFAULT 'TOUR',
  ADD COLUMN `route_from` VARCHAR(150) NULL,
  ADD COLUMN `travel_time` VARCHAR(100) NULL,
  ADD COLUMN `daily_departure_times` JSON NULL,
  MODIFY `category_id` INTEGER NULL;

ALTER TABLE `tour_packages` ADD CONSTRAINT `tour_packages_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `tour_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX `tour_packages_kind_idx` ON `tour_packages`(`kind`);

-- A private van is priced for the whole van, not per person: the reservation remembers it.
ALTER TABLE `bookings` ADD COLUMN `per_vehicle` BOOLEAN NOT NULL DEFAULT false;
