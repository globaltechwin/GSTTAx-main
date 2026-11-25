ALTER TABLE `purchase_orders`
  ADD COLUMN `logo_url` LONGTEXT NULL;

ALTER TABLE `delivery_challans`
  ADD COLUMN `logo_url` LONGTEXT NULL;

ALTER TABLE `purchases`
  ADD COLUMN `logo_url` LONGTEXT NULL,
  ADD COLUMN `signature_url` LONGTEXT NULL,
  ADD COLUMN `signature_width` INTEGER NULL,
  ADD COLUMN `signature_height` INTEGER NULL;

UPDATE `purchase_orders` AS po
INNER JOIN `companies` AS c ON c.`id` = po.`company_id`
SET po.`logo_url` = c.`logo_url`
WHERE po.`logo_url` IS NULL;

UPDATE `delivery_challans` AS dc
INNER JOIN `companies` AS c ON c.`id` = dc.`company_id`
SET dc.`logo_url` = c.`logo_url`
WHERE dc.`logo_url` IS NULL;

UPDATE `purchases` AS p
INNER JOIN `companies` AS c ON c.`id` = p.`company_id`
SET p.`logo_url` = COALESCE(p.`logo_url`, c.`logo_url`),
    p.`signature_url` = COALESCE(p.`signature_url`, c.`signature_url`),
    p.`signature_width` = COALESCE(p.`signature_width`, c.`signature_width`),
    p.`signature_height` = COALESCE(p.`signature_height`, c.`signature_height`);
