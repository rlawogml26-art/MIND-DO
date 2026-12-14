-- 스티커 팩 (12/2): 유료 스티커는 팩 단위로 판다. 18팩 중 9팩 유료(VIP는 무료), 9팩 무료.
-- 유료 팩 가격은 2900원이다 (12/11). 가격이 바뀌면 데이터로 바꾼다.

-- CreateTable
CREATE TABLE `sticker_packs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `price` INTEGER NOT NULL,
    `vip_included` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `sticker_packs_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sticker_pack_purchases` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `pack_id` INTEGER NOT NULL,
    `paid_price` INTEGER NOT NULL,
    `acquisition_type` ENUM('FREE', 'VIP') NULL,
    `purchased_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `refunded_at` DATETIME(3) NULL,

    INDEX `sticker_pack_purchases_pack_id_idx`(`pack_id`),
    UNIQUE INDEX `sticker_pack_purchases_user_id_pack_id_key`(`user_id`, `pack_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable
ALTER TABLE `assets` ADD COLUMN `pack_id` INTEGER NULL;

-- CreateIndex
CREATE INDEX `assets_pack_id_idx` ON `assets`(`pack_id`);

-- AddForeignKey
ALTER TABLE `assets` ADD CONSTRAINT `assets_pack_id_fkey` FOREIGN KEY (`pack_id`) REFERENCES `sticker_packs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sticker_pack_purchases` ADD CONSTRAINT `sticker_pack_purchases_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sticker_pack_purchases` ADD CONSTRAINT `sticker_pack_purchases_pack_id_fkey` FOREIGN KEY (`pack_id`) REFERENCES `sticker_packs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- 팩 18개 등록 (유료 9개는 랜덤으로 골랐다, 12/2)
INSERT INTO `sticker_packs` (`code`, `name`, `price`, `vip_included`, `updated_at`) VALUES
  ('aqua-digital-v1', 'Aqua Digital', 2900, true, CURRENT_TIMESTAMP(3)),
  ('bold-emoticons-v1', 'Bold Emoticons', 0, false, CURRENT_TIMESTAMP(3)),
  ('chrome-celestial-v1', 'Chrome Celestial', 2900, true, CURRENT_TIMESTAMP(3)),
  ('cutout-alphabet-v1', 'Cutout Alphabet', 2900, true, CURRENT_TIMESTAMP(3)),
  ('gothic-crystal-v1', 'Gothic Crystal', 0, false, CURRENT_TIMESTAMP(3)),
  ('marker-doodles-pink-v1', 'Marker Doodles Pink', 2900, true, CURRENT_TIMESTAMP(3)),
  ('marker-doodles-v1', 'Marker Doodles', 0, false, CURRENT_TIMESTAMP(3)),
  ('pastel-jelly-v1', 'Pastel Jelly', 0, false, CURRENT_TIMESTAMP(3)),
  ('pastel-music-v1', 'Pastel Music', 2900, true, CURRENT_TIMESTAMP(3)),
  ('pixel-chat-v1', 'Pixel Chat', 2900, true, CURRENT_TIMESTAMP(3)),
  ('retro-desktop-v1', 'Retro Desktop', 0, false, CURRENT_TIMESTAMP(3)),
  ('retro-tech-frames-v1', 'Retro Tech Frames', 2900, true, CURRENT_TIMESTAMP(3)),
  ('simple-bakery-v1', 'Simple Bakery', 2900, true, CURRENT_TIMESTAMP(3)),
  ('soccer-v1', 'Soccer', 0, false, CURRENT_TIMESTAMP(3)),
  ('vintage-cassette-v1', 'Vintage Cassette', 2900, true, CURRENT_TIMESTAMP(3)),
  ('vintage-paper-v1', 'Vintage Paper', 0, false, CURRENT_TIMESTAMP(3)),
  ('white-celestial-v1', 'White Celestial', 0, false, CURRENT_TIMESTAMP(3)),
  ('y2k-glam-punk-v1', 'Y2k Glam Punk', 0, false, CURRENT_TIMESTAMP(3));

-- 스티커를 팩에 연결한다. 스티커 name은 "팩/스티커" 형식이다.
-- 스토어 API가 팩 단위로 바뀌기 전까지 지금 API(스티커 한 개 단위)도 유료 팩을 막도록
-- 스티커의 가격·VIP 포함 여부도 팩과 같게 맞춘다. (유료 팩 스티커: 결제 기능 전까지 VIP만 사용 가능)
UPDATE `assets` a
JOIN `sticker_packs` p ON a.`name` LIKE CONCAT(p.`code`, '/%')
SET a.`pack_id` = p.`id`, a.`price` = p.`price`, a.`vip_included` = p.`vip_included`
WHERE a.`type` = 'STICKER';
