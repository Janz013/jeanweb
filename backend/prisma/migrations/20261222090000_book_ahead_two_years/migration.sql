-- Daily tours are bookable on any date: keep a rolling two years of open dates for every tour.
ALTER TABLE `tour_packages` ALTER COLUMN `book_ahead_days` SET DEFAULT 730;
UPDATE `tour_packages` SET `book_ahead_days` = 730 WHERE `book_ahead_days` < 730;
