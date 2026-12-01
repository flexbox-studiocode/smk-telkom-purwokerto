-- Audit minimal penghapusan riwayat login admin.
--
-- Hanya menyimpan jumlah record, jumlah record yang masih aktif, lingkup, waktu,
-- dan pelaku. Tidak menyimpan email, IP, User-Agent, atau session_id baris yang
-- dihapus, sehingga tabel ini tidak dapat dipakai untuk memulihkan data pribadi.
--
-- Tidak ada foreign key ke `users`: pelaku tetap tercatat walau akunnya dihapus,
-- dan penghapusan user tidak memblokir audit.
CREATE TABLE `admin_login_history_deletions` (
    `id` CHAR(36) NOT NULL,
    `actor_user_id` CHAR(36) NULL,
    `scope` VARCHAR(20) NOT NULL,
    `deleted_count` INT NOT NULL,
    `deleted_active_count` INT NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `admin_login_history_deletions_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;