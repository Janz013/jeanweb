-- Consent record and personal-data erasure (Data Privacy Act)
ALTER TABLE `bookings`
  ADD COLUMN `terms_accepted_at` DATETIME(3) NULL,
  ADD COLUMN `personal_data_erased_at` DATETIME(3) NULL;

ALTER TABLE `trips`
  ADD COLUMN `terms_accepted_at` DATETIME(3) NULL,
  ADD COLUMN `personal_data_erased_at` DATETIME(3) NULL;

ALTER TABLE `inquiries`
  ADD COLUMN `personal_data_erased_at` DATETIME(3) NULL;
