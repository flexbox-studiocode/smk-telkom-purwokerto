-- Hall of Fame: dukung dua jenis profil (pelajar aktif & alumni).
-- Baris existing dianggap alumni agar tetap terbaca tanpa perubahan data.
ALTER TABLE `hall_of_fame`
  ADD COLUMN `jenis_profil` ENUM('pelajar', 'alumni') NOT NULL DEFAULT 'alumni',
  ADD COLUMN `kelas` VARCHAR(60) NULL,
  ADD COLUMN `prestasi` TEXT NULL,
  ADD COLUMN `aktivitas_sekarang` VARCHAR(255) NULL;

CREATE INDEX `hall_of_fame_jenis_profil_idx` ON `hall_of_fame`(`jenis_profil`);