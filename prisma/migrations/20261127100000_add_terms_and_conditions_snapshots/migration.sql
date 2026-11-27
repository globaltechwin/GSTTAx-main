ALTER TABLE `purchases`
  ADD COLUMN `terms_and_conditions` TEXT NULL;

ALTER TABLE `purchase_orders`
  ADD COLUMN `terms_and_conditions` TEXT NULL;

ALTER TABLE `delivery_challans`
  ADD COLUMN `terms_and_conditions` TEXT NULL;
