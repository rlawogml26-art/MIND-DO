ALTER TABLE `assets`
  ADD COLUMN `google_play_product_id` VARCHAR(255) COLLATE utf8mb4_bin NULL,
  ADD UNIQUE INDEX `assets_google_play_product_id_key` (`google_play_product_id`);

ALTER TABLE `purchases`
  ADD COLUMN `google_play_order_id` VARCHAR(255) COLLATE utf8mb4_bin NULL,
  ADD COLUMN `google_play_token_hash` CHAR(64) COLLATE utf8mb4_bin NULL,
  ADD COLUMN `google_play_acknowledged_at` DATETIME(3) NULL,
  ADD UNIQUE INDEX `purchases_google_play_order_id_key` (`google_play_order_id`),
  ADD UNIQUE INDEX `purchases_google_play_token_hash_key` (`google_play_token_hash`);
