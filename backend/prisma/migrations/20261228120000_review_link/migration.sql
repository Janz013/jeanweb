-- Reviews sent from the secret review link the admin gives to travelers.
ALTER TABLE `reviews` ADD COLUMN `via_link` BOOLEAN NOT NULL DEFAULT false;
