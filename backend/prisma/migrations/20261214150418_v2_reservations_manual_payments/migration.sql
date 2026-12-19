-- DropForeignKey
ALTER TABLE `payment_proofs` DROP FOREIGN KEY `payment_proofs_payment_id_fkey`;

-- DropForeignKey
ALTER TABLE `payment_proofs` DROP FOREIGN KEY `payment_proofs_uploaded_by_id_fkey`;

-- DropForeignKey
ALTER TABLE `payments` DROP FOREIGN KEY `payments_booking_id_fkey`;

-- DropForeignKey
ALTER TABLE `payments` DROP FOREIGN KEY `payments_recorded_by_id_fkey`;

-- DropForeignKey
ALTER TABLE `payments` DROP FOREIGN KEY `payments_verified_by_id_fkey`;

-- DropForeignKey
ALTER TABLE `reviews` DROP FOREIGN KEY `reviews_customer_id_fkey`;

-- DropForeignKey
ALTER TABLE `staff_permissions` DROP FOREIGN KEY `staff_permissions_granted_by_id_fkey`;

-- DropForeignKey
ALTER TABLE `staff_permissions` DROP FOREIGN KEY `staff_permissions_user_id_fkey`;

-- DropIndex
DROP INDEX `bookings_hold_expires_at_idx` ON `bookings`;

-- AlterTable
ALTER TABLE `bookings` DROP COLUMN `hold_expires_at`,
    ADD COLUMN `admin_notes` TEXT NULL,
    ADD COLUMN `amount_paid` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `guest_access_token_hash` CHAR(64) NULL,
    ADD COLUMN `idempotency_key` VARCHAR(64) NULL,
    MODIFY `customer_id` INTEGER NULL,
    MODIFY `payment_status` ENUM('UNPAID', 'PARTIALLY_PAID', 'PAID', 'REFUNDED') NOT NULL DEFAULT 'UNPAID';

-- AlterTable
ALTER TABLE `destination_images` ADD COLUMN `caption` VARCHAR(255) NULL,
    ADD COLUMN `show_in_gallery` BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE `inquiries` ADD COLUMN `archived_at` DATETIME(3) NULL,
    MODIFY `status` ENUM('NEW', 'IN_PROGRESS', 'RESOLVED') NOT NULL DEFAULT 'NEW';

-- AlterTable
ALTER TABLE `notifications` MODIFY `type` ENUM('BOOKING', 'PAYMENT', 'INQUIRY', 'SYSTEM') NOT NULL DEFAULT 'SYSTEM';

-- AlterTable
ALTER TABLE `reviews` ADD COLUMN `is_featured` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `reviewer_name` VARCHAR(150) NOT NULL,
    MODIFY `booking_id` INTEGER NULL,
    MODIFY `tour_package_id` INTEGER NULL,
    MODIFY `customer_id` INTEGER NULL;

-- AlterTable
ALTER TABLE `tour_images` ADD COLUMN `caption` VARCHAR(255) NULL,
    ADD COLUMN `show_in_gallery` BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE `tour_packages` ADD COLUMN `travel_requirements` TEXT NULL;

-- AlterTable
ALTER TABLE `tour_schedules` MODIFY `status` ENUM('OPEN', 'CLOSED', 'CANCELLED', 'COMPLETED') NOT NULL DEFAULT 'OPEN';

-- DropTable
DROP TABLE `newsletter_subscribers`;

-- DropTable
DROP TABLE `payment_proofs`;

-- DropTable
DROP TABLE `payments`;

-- DropTable
DROP TABLE `staff_permissions`;

-- CreateTable
CREATE TABLE `manual_payments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `booking_id` INTEGER NOT NULL,
    `type` ENUM('PAYMENT', 'REFUND') NOT NULL DEFAULT 'PAYMENT',
    `amount` DECIMAL(12, 2) NOT NULL,
    `method` ENUM('CASH', 'GCASH', 'MAYA', 'BANK_TRANSFER', 'OTHER') NOT NULL,
    `payment_date` DATE NOT NULL,
    `transaction_reference` VARCHAR(100) NULL,
    `notes` VARCHAR(500) NULL,
    `recorded_by_id` INTEGER NOT NULL,
    `updated_by_id` INTEGER NULL,
    `voided_at` DATETIME(3) NULL,
    `voided_by_id` INTEGER NULL,
    `void_reason` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `manual_payments_booking_id_idx`(`booking_id`),
    INDEX `manual_payments_payment_date_idx`(`payment_date`),
    INDEX `manual_payments_method_idx`(`method`),
    INDEX `manual_payments_type_idx`(`type`),
    INDEX `manual_payments_voided_at_idx`(`voided_at`),
    INDEX `manual_payments_recorded_by_id_idx`(`recorded_by_id`),
    INDEX `manual_payments_updated_by_id_idx`(`updated_by_id`),
    INDEX `manual_payments_voided_by_id_idx`(`voided_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `bookings_idempotency_key_key` ON `bookings`(`idempotency_key`);

-- CreateIndex
CREATE INDEX `bookings_contact_email_idx` ON `bookings`(`contact_email`);

-- CreateIndex
CREATE INDEX `destination_images_show_in_gallery_idx` ON `destination_images`(`show_in_gallery`);

-- CreateIndex
CREATE INDEX `inquiries_archived_at_idx` ON `inquiries`(`archived_at`);

-- CreateIndex
CREATE INDEX `reviews_status_is_featured_idx` ON `reviews`(`status`, `is_featured`);

-- CreateIndex
CREATE INDEX `tour_images_show_in_gallery_idx` ON `tour_images`(`show_in_gallery`);

-- AddForeignKey
ALTER TABLE `manual_payments` ADD CONSTRAINT `manual_payments_booking_id_fkey` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `manual_payments` ADD CONSTRAINT `manual_payments_recorded_by_id_fkey` FOREIGN KEY (`recorded_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `manual_payments` ADD CONSTRAINT `manual_payments_updated_by_id_fkey` FOREIGN KEY (`updated_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `manual_payments` ADD CONSTRAINT `manual_payments_voided_by_id_fkey` FOREIGN KEY (`voided_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

