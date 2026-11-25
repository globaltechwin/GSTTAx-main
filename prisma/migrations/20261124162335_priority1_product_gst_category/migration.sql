ALTER TABLE `products`
  ADD COLUMN `purchase_gst_rate` DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN `sales_gst_rate` DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN `category` VARCHAR(100) NULL;

UPDATE `products`
SET
  `purchase_gst_rate` = `gst_rate`,
  `sales_gst_rate` = `gst_rate`;
