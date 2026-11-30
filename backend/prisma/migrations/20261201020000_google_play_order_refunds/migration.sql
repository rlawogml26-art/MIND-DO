CREATE TABLE `google_play_order_refunds` (
    `order_id` VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
    `token_hash` CHAR(64) COLLATE utf8mb4_bin NOT NULL,
    `refunded_at` DATETIME(3) NULL,
    PRIMARY KEY (`order_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
