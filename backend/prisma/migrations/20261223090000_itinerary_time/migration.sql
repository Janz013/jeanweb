-- Day tours: an itinerary item can have a time of day ("HH:mm", Asia/Manila), shown as an hour-by-hour plan.
ALTER TABLE `tour_itineraries` ADD COLUMN `start_time` VARCHAR(5) NULL;
