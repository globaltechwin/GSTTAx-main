ALTER TABLE `vendors`
ADD COLUMN `product_ids` LONGTEXT NULL;

UPDATE `vendors`
SET `product_ids` = '[]'
WHERE `product_ids` IS NULL;

ALTER TABLE `vendors`
MODIFY COLUMN `product_ids` LONGTEXT NOT NULL;
