ALTER TABLE `purchase_orders`
  ADD COLUMN `bank_name` VARCHAR(100) NULL,
  ADD COLUMN `bank_holder_name` VARCHAR(100) NULL,
  ADD COLUMN `bank_account_number` VARCHAR(30) NULL,
  ADD COLUMN `bank_ifsc_code` VARCHAR(20) NULL,
  ADD COLUMN `bank_branch_name` VARCHAR(100) NULL;

ALTER TABLE `delivery_challans`
  ADD COLUMN `bank_name` VARCHAR(100) NULL,
  ADD COLUMN `bank_holder_name` VARCHAR(100) NULL,
  ADD COLUMN `bank_account_number` VARCHAR(30) NULL,
  ADD COLUMN `bank_ifsc_code` VARCHAR(20) NULL,
  ADD COLUMN `bank_branch_name` VARCHAR(100) NULL;
