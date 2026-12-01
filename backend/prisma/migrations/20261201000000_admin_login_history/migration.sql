-- Riwayat login admin yang terpisah dari tabel `sessions`.
--
-- Tujuan:
-- 1. Jejak audit login tetap tersedia walau sesi autentikasi aktif sudah dihapus
--    (logout, kedaluwarsa, atau dicabut).
-- 2. Menyimpan metadata perangkat/browser/IP dari request server, tanpa pernah
--    menyimpan password, token plaintext, hash token, cookie, atau header auth.
-- 3. `session_id` berupa kolom biasa dengan UNIQUE, bukan foreign key ke
--    `sessions`, supaya tautan ke sesi asal tetap ada setelah sesi dihapus dan
--    satu sesi tidak bisa punya dua baris riwayat.
--
-- Relasi user memakai ON DELETE SET NULL: menghapus user tidak menghapus jejak
-- auditnya. Identitas tetap terbaca lewat `email_snapshot`.
--
-- Migrasi ini hanya menambah tabel baru dan tidak menyentuh baris `sessions`
-- yang sudah ada. Riwayat dimulai dari login setelah fitur aktif; sesi lama
-- sengaja tidak diberi history palsu.
CREATE TABLE `admin_login_history` (
    `id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NULL,
    `session_id` CHAR(36) NOT NULL,
    `email_snapshot` VARCHAR(254) NOT NULL,
    `device_type` VARCHAR(20) NOT NULL DEFAULT 'unknown',
    `device_name` VARCHAR(120) NOT NULL,
    `browser` VARCHAR(80) NOT NULL,
    `browser_version` VARCHAR(40) NULL,
    `operating_system` VARCHAR(80) NOT NULL,
    `os_version` VARCHAR(40) NULL,
    `user_agent` VARCHAR(512) NULL,
    `ip_address` VARCHAR(45) NULL,
    `login_at` DATETIME(3) NOT NULL,
    `last_activity_at` DATETIME(3) NULL,
    `logout_at` DATETIME(3) NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `revoked_at` DATETIME(3) NULL,
    `revoked_by` CHAR(36) NULL,
    `status` ENUM('active', 'logged_out', 'expired', 'revoked') NOT NULL DEFAULT 'active',
    `end_reason` ENUM('logout', 'expired', 'revoked', 'password_reset') NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `admin_login_history_session_id_key`(`session_id`),
    INDEX `admin_login_history_user_id_login_at_idx`(`user_id`, `login_at`),
    INDEX `admin_login_history_status_login_at_idx`(`status`, `login_at`),
    INDEX `admin_login_history_login_at_idx`(`login_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `admin_login_history` ADD CONSTRAINT `admin_login_history_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;