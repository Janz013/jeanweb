-- AlterTable
ALTER TABLE `bookings` ADD COLUMN `trip_id` INTEGER NULL;

-- CreateTable
CREATE TABLE `trips` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reference_no` VARCHAR(30) NOT NULL,
    `contact_name` VARCHAR(200) NOT NULL,
    `contact_email` VARCHAR(191) NOT NULL,
    `contact_phone` VARCHAR(30) NOT NULL,
    `guest_access_token_hash` CHAR(64) NOT NULL,
    `idempotency_key` VARCHAR(64) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `trips_reference_no_key`(`reference_no`),
    UNIQUE INDEX `trips_idempotency_key_key`(`idempotency_key`),
    INDEX `trips_contact_email_idx`(`contact_email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `bookings_trip_id_idx` ON `bookings`(`trip_id`);

-- AddForeignKey
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_trip_id_fkey` FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
