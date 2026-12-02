-- Modul CMS baru: Hall of Fame dan Project Showcase Siswa.
--
-- Tiga tabel ditambahkan, tidak ada tabel/kolom lama yang diubah:
-- 1. hall_of_fame            : alumni berprestasi + pencapaian karier.
-- 2. student_projects        : karya/proyek siswa.
-- 3. student_project_images  : galeri foto proyek (FK cascade ke proyek).
--
-- `status` memakai enum ContentStatus yang sama (draft/published) sehingga
-- filter publik maupun export tetap konsisten dengan konten CMS lain.
CREATE TABLE `hall_of_fame` (
    `id` CHAR(36) NOT NULL,
    `nama` VARCHAR(180) NOT NULL,
    `slug` VARCHAR(255) NOT NULL,
    `foto_url` VARCHAR(2048) NULL,
    `tahun_lulus` INTEGER NULL,
    `program_keahlian` VARCHAR(120) NULL,
    `jabatan_sekarang` VARCHAR(180) NULL,
    `nama_instansi` VARCHAR(180) NULL,
    `logo_instansi_url` VARCHAR(2048) NULL,
    `deskripsi` TEXT NULL,
    `linkedin_url` VARCHAR(2048) NULL,
    `urutan` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `hall_of_fame_slug_key`(`slug`),
    INDEX `hall_of_fame_status_urutan_idx`(`status`, `urutan`),
    INDEX `hall_of_fame_urutan_idx`(`urutan`),
    INDEX `hall_of_fame_tahun_lulus_idx`(`tahun_lulus`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `student_projects` (
    `id` CHAR(36) NOT NULL,
    `judul` VARCHAR(255) NOT NULL,
    `slug` VARCHAR(255) NOT NULL,
    `thumbnail_url` VARCHAR(2048) NULL,
    `gambar_utama_url` VARCHAR(2048) NULL,
    `ringkasan` TEXT NULL,
    `deskripsi` LONGTEXT NOT NULL,
    `nama_siswa` VARCHAR(180) NULL,
    `nama_tim` VARCHAR(180) NULL,
    `kelas` VARCHAR(60) NULL,
    `program_keahlian` VARCHAR(120) NULL,
    `kategori` VARCHAR(120) NULL,
    `teknologi` TEXT NULL,
    `demo_url` VARCHAR(2048) NULL,
    `repository_url` VARCHAR(2048) NULL,
    `tanggal` DATETIME(3) NULL,
    `urutan` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `student_projects_slug_key`(`slug`),
    INDEX `student_projects_status_tanggal_idx`(`status`, `tanggal`),
    INDEX `student_projects_tanggal_idx`(`tanggal`),
    INDEX `student_projects_kategori_idx`(`kategori`),
    INDEX `student_projects_program_keahlian_idx`(`program_keahlian`),
    INDEX `student_projects_urutan_idx`(`urutan`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `student_project_images` (
    `id` CHAR(36) NOT NULL,
    `project_id` CHAR(36) NOT NULL,
    `image_url` VARCHAR(2048) NOT NULL,
    `alt_text` VARCHAR(255) NULL,
    `urutan` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `student_project_images_project_id_urutan_idx`(`project_id`, `urutan`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `student_project_images` ADD CONSTRAINT `student_project_images_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `student_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
