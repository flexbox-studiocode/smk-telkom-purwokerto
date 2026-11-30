-- Profil pengguna NEXA dipisahkan dari sesi chat.
--
-- Tujuan:
-- 1. Data yang diisi pada form pra-chat tetap tersedia untuk admin sesuai masa
--    retensi, meskipun sesi chat (cookie 24 jam) sudah berakhir.
-- 2. Sesi chat tetap boleh dihapus otomatis tanpa menghapus profil pengguna.
--
-- Catatan kompatibilitas:
-- - Data lama di nexa_sessions disalin ke nexa_users sebelum relasi dipakai.
-- - ID profil lama memakai ID sesi agar pemetaan 1:1 deterministik dan tidak
--   ada baris pengguna lama yang hilang.
CREATE TABLE `nexa_users` (
  `id` CHAR(36) NOT NULL,
  `request_key` VARCHAR(64) NULL,
  `full_name` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(20) NOT NULL,
  `age` TINYINT UNSIGNED NOT NULL,
  `category` ENUM('sekolah','instansi') NOT NULL,
  `organization` VARCHAR(100) NULL,
  `consent_at` DATETIME(3) NOT NULL,
  `consent_version` VARCHAR(40) NOT NULL,
  `retention_until` DATETIME(3) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `nexa_users_request_key_key` (`request_key`),
  INDEX `nexa_users_created_at_idx` (`created_at`),
  INDEX `nexa_users_category_created_at_idx` (`category`, `created_at`),
  INDEX `nexa_users_retention_until_idx` (`retention_until`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `nexa_sessions`
  ADD COLUMN `nexa_user_id` CHAR(36) NULL AFTER `id`,
  ADD INDEX `nexa_sessions_nexa_user_id_idx` (`nexa_user_id`),
  ADD CONSTRAINT `nexa_sessions_nexa_user_id_fkey`
    FOREIGN KEY (`nexa_user_id`) REFERENCES `nexa_users`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;

-- Salin seluruh sesi lama sebagai profil. Versi consent lama ditandai eksplisit
-- agar admin dapat membedakan profil sebelum kebijakan ini diberlakukan.
INSERT INTO `nexa_users`
  (`id`, `request_key`, `full_name`, `phone`, `age`, `category`, `organization`,
   `consent_at`, `consent_version`, `retention_until`, `created_at`, `updated_at`)
SELECT
  `id`, NULL, `full_name`, `phone`, `age`, `category`, `organization`,
  `created_at`, 'legacy-2026-11-10', DATE_ADD(`created_at`, INTERVAL 365 DAY), `created_at`, `created_at`
FROM `nexa_sessions`;

-- Hubungkan sesi lama ke profil hasil salinan (ID sama).
UPDATE `nexa_sessions` SET `nexa_user_id` = `id`;