-- Private tours and vans: the vehicles a group can choose, each with one price for the whole vehicle.
ALTER TABLE `tour_packages` ADD COLUMN `private_vehicles` JSON NULL;

-- The vehicle the group chose, kept as it was when booked.
ALTER TABLE `bookings` ADD COLUMN `vehicle_name` VARCHAR(100) NULL;
