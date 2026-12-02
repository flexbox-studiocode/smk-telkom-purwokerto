-- Project Showcase: anggota proyek disimpan ter-normalisasi agar satu proyek
-- dapat memiliki banyak siswa. Kolom lama dipertahankan demi kompatibilitas.
CREATE TABLE `student_project_members` (
  `id` CHAR(36) NOT NULL,
  `project_id` CHAR(36) NOT NULL,
  `nama` VARCHAR(180) NOT NULL,
  `kelas` VARCHAR(60) NULL,
  `program_keahlian` VARCHAR(120) NULL,
  `urutan` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `student_project_members_project_id_urutan_idx` (`project_id`, `urutan`),
  CONSTRAINT `student_project_members_project_id_fkey`
    FOREIGN KEY (`project_id`) REFERENCES `student_projects`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migrasi konservatif: bila nama siswa lama ada, buat satu anggota. Tidak ada
-- project atau data lama yang dihapus/ditimpa.
INSERT INTO `student_project_members` (`id`, `project_id`, `nama`, `kelas`, `program_keahlian`, `urutan`, `created_at`, `updated_at`)
SELECT UUID(), `id`, `nama_siswa`, `kelas`, `program_keahlian`, 0, `created_at`, `updated_at`
FROM `student_projects`
WHERE `nama_siswa` IS NOT NULL AND TRIM(`nama_siswa`) <> '';