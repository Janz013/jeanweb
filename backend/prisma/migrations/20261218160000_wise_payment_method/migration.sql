-- AlterTable: Wise is recorded like the other manual methods (staff record it once received).
ALTER TABLE `manual_payments` MODIFY `method` ENUM('CASH', 'GCASH', 'MAYA', 'BANK_TRANSFER', 'WISE', 'OTHER') NOT NULL;
