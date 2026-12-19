-- Tours that run every day: the system keeps their departures filled in (see dailyDepartureService);
-- staff only switch single dates off or on.
ALTER TABLE `tour_packages`
  ADD COLUMN `daily_departures` BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN `daily_departure_time` VARCHAR(5) NULL,
  ADD COLUMN `book_ahead_days` INTEGER NOT NULL DEFAULT 90,
  ADD COLUMN `daily_capacity` INTEGER NOT NULL DEFAULT 20;

CREATE INDEX `tour_schedules_tour_package_id_departure_date_idx` ON `tour_schedules`(`tour_package_id`, `departure_date`);

-- Departures the system created for a daily tour (as opposed to ones staff added by hand).
ALTER TABLE `tour_schedules` ADD COLUMN `auto` BOOLEAN NOT NULL DEFAULT false;
