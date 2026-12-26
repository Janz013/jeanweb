-- Guests from another agency, added by staff: which agency they came from. No amounts are tracked for them.
ALTER TABLE `bookings` ADD COLUMN `partner_agency` VARCHAR(150) NULL;
-- Such a guest may have no email address.
ALTER TABLE `bookings` MODIFY `contact_email` VARCHAR(191) NULL;
