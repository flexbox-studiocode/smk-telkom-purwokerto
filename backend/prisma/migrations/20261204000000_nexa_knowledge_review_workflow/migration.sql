-- Alur review Knowledge Management untuk NEXA.
--
-- Additif saja: memperluas enum status dokumen dan menambah metadata hasil
-- ekstraksi agar admin dapat meninjau teks sebelum embedding dijalankan.
-- Tidak ada kolom/tabel yang dihapus atau diubah tipenya.

ALTER TABLE `nexa_knowledge_documents`
  MODIFY COLUMN `status` ENUM('uploaded', 'processing', 'ready_for_review', 'indexed', 'failed', 'disabled', 'archived') NOT NULL DEFAULT 'uploaded',
  ADD COLUMN `page_count` INTEGER NULL,
  ADD COLUMN `word_count` INTEGER NULL,
  ADD COLUMN `checksum` VARCHAR(64) NULL,
  ADD COLUMN `extracted_preview` TEXT NULL,
  ADD COLUMN `approved_at` DATETIME(3) NULL,
  ADD COLUMN `archived_at` DATETIME(3) NULL;
