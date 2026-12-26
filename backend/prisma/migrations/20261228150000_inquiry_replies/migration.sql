-- Every reply to an inquiry, so the admin shows the whole conversation.
CREATE TABLE `inquiry_replies` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `inquiry_id` INTEGER NOT NULL,
    `body` TEXT NOT NULL,
    `sent_by_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `inquiry_replies_inquiry_id_created_at_idx`(`inquiry_id`, `created_at`),
    INDEX `inquiry_replies_sent_by_id_idx`(`sent_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `inquiry_replies` ADD CONSTRAINT `inquiry_replies_inquiry_id_fkey` FOREIGN KEY (`inquiry_id`) REFERENCES `inquiries`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `inquiry_replies` ADD CONSTRAINT `inquiry_replies_sent_by_id_fkey` FOREIGN KEY (`sent_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- The reply already sent for each inquiry (only the last one was kept) starts its conversation,
-- with who sent it taken from the activity log when it is there.
INSERT INTO `inquiry_replies` (`inquiry_id`, `body`, `sent_by_id`, `created_at`)
SELECT i.`id`, i.`response`,
       (SELECT a.`user_id` FROM `activity_logs` a
         WHERE a.`action` = 'INQUIRY_RESPONDED' AND a.`entity_type` = 'Inquiry' AND a.`entity_id` = i.`id`
         ORDER BY a.`created_at` DESC LIMIT 1),
       COALESCE(i.`responded_at`, i.`updated_at`)
  FROM `inquiries` i
 WHERE i.`response` IS NOT NULL AND i.`response` <> '';
