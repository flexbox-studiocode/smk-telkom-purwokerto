-- Modul Manajemen AI NEXA.
--
-- Aditif dan aman: tidak menghapus atau mengubah data lama. Menambahkan kolom
-- permission admin, memperluas enum fitur AI dengan 'embedding', lalu membuat
-- tabel percakapan, pesan, event penggunaan, log provider, knowledge base, dan
-- audit.
--
-- CATATAN: MariaDB/MySQL tidak punya tipe vektor. Embedding disimpan sebagai
-- JSON array float ternormalisasi; pencarian kemiripan dilakukan di aplikasi.
-- Riwayat Prisma dijalankan oleh `prisma migrate deploy` (jangan mengisi
-- _prisma_migrations manual).

-- 1. Permission NEXA per admin. NULL = dianggap berwenang penuh (kompatibel
--    dengan admin lama); isi array untuk membatasi akses data sensitif.
ALTER TABLE `admins` ADD COLUMN `nexa_permissions` JSON NULL;

-- 2. Provider embedding terpisah dari provider chat.
ALTER TABLE `ai_provider_configs`
  MODIFY COLUMN `feature` ENUM('stela', 'nexttel', 'embedding') NOT NULL;

ALTER TABLE `ai_daily_attempts`
  MODIFY COLUMN `feature` ENUM('stela', 'nexttel', 'embedding') NOT NULL;

-- 3. Pengaturan tunggal Knowledge Base / RAG.
CREATE TABLE `nexa_ai_settings` (
  `id` BOOLEAN NOT NULL DEFAULT true,
  `rag_enabled` BOOLEAN NOT NULL DEFAULT false,
  `embedding_provider` VARCHAR(40) NULL,
  `embedding_model` VARCHAR(180) NULL,
  `retrieval_top_k` INTEGER NOT NULL DEFAULT 5,
  `similarity_threshold` DOUBLE NOT NULL DEFAULT 0.35,
  `max_context_chars` INTEGER NOT NULL DEFAULT 6000,
  `chunk_size` INTEGER NOT NULL DEFAULT 800,
  `chunk_overlap` INTEGER NOT NULL DEFAULT 100,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed baris tunggal (id=true). Aman dijalankan sekali oleh Prisma.
INSERT INTO `nexa_ai_settings` (`id`, `updated_at`) VALUES (true, CURRENT_TIMESTAMP(3))
  ON DUPLICATE KEY UPDATE `id` = `id`;

-- 4. Percakapan NEXA. Satu baris per sesi; ringkasan untuk daftar admin.
CREATE TABLE `nexa_conversations` (
  `id` CHAR(36) NOT NULL,
  `session_id` CHAR(36) NOT NULL,
  `nexa_user_id` CHAR(36) NULL,
  `full_name` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(20) NOT NULL,
  `age` TINYINT UNSIGNED NOT NULL,
  `category` ENUM('sekolah', 'instansi') NOT NULL,
  `organization` VARCHAR(100) NULL,
  `status` ENUM('active', 'closed', 'expired') NOT NULL DEFAULT 'active',
  `provider` VARCHAR(40) NULL,
  `model` VARCHAR(180) NULL,
  `topic_counts` JSON NULL,
  `message_count` INTEGER NOT NULL DEFAULT 0,
  `day` DATE NOT NULL,
  `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `last_activity_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `nexa_conversations_session_id_key` (`session_id`),
  INDEX `nexa_conversations_day_idx` (`day`),
  INDEX `nexa_conversations_last_activity_at_idx` (`last_activity_at`),
  INDEX `nexa_conversations_provider_model_idx` (`provider`, `model`),
  INDEX `nexa_conversations_status_last_activity_at_idx` (`status`, `last_activity_at`),
  INDEX `nexa_conversations_nexa_user_id_last_activity_at_idx` (`nexa_user_id`, `last_activity_at`),
  PRIMARY KEY (`id`),
  CONSTRAINT `nexa_conversations_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `nexa_sessions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `nexa_conversations_nexa_user_id_fkey` FOREIGN KEY (`nexa_user_id`) REFERENCES `nexa_users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Pesan percakapan. `topic` diisi klasifikasi lokal saat simpan.
CREATE TABLE `nexa_messages` (
  `id` CHAR(36) NOT NULL,
  `conversation_id` CHAR(36) NOT NULL,
  `role` ENUM('user', 'assistant', 'system') NOT NULL,
  `content` LONGTEXT NOT NULL,
  `topic` VARCHAR(40) NULL,
  `status` ENUM('sent', 'failed') NOT NULL DEFAULT 'sent',
  `provider` VARCHAR(40) NULL,
  `model` VARCHAR(180) NULL,
  `error_code` VARCHAR(60) NULL,
  `error_detail` TEXT NULL,
  `latency_ms` INTEGER NULL,
  `input_tokens` INTEGER NULL,
  `output_tokens` INTEGER NULL,
  `references` JSON NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `nexa_messages_conversation_id_created_at_idx` (`conversation_id`, `created_at`),
  INDEX `nexa_messages_role_created_at_idx` (`role`, `created_at`),
  INDEX `nexa_messages_topic_idx` (`topic`),
  PRIMARY KEY (`id`),
  CONSTRAINT `nexa_messages_conversation_id_fkey` FOREIGN KEY (`conversation_id`) REFERENCES `nexa_conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Event penggunaan untuk analitik.
CREATE TABLE `nexa_usage_events` (
  `id` CHAR(36) NOT NULL,
  `feature` ENUM('stela', 'nexttel', 'embedding') NOT NULL,
  `operation` ENUM('chat_completion', 'embedding', 'retrieval', 'document_indexing', 'provider_test') NOT NULL DEFAULT 'chat_completion',
  `conversation_id` CHAR(36) NULL,
  `nexa_user_id` CHAR(36) NULL,
  `provider` VARCHAR(40) NULL,
  `model` VARCHAR(180) NULL,
  `success` BOOLEAN NOT NULL DEFAULT true,
  `latency_ms` INTEGER NULL,
  `input_tokens` INTEGER NULL,
  `output_tokens` INTEGER NULL,
  `day` DATE NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `nexa_usage_events_day_idx` (`day`),
  INDEX `nexa_usage_events_feature_day_idx` (`feature`, `day`),
  INDEX `nexa_usage_events_nexa_user_id_day_idx` (`nexa_user_id`, `day`),
  INDEX `nexa_usage_events_conversation_id_idx` (`conversation_id`),
  INDEX `nexa_usage_events_provider_day_idx` (`provider`, `day`),
  INDEX `nexa_usage_events_model_day_idx` (`model`, `day`),
  INDEX `nexa_usage_events_operation_day_idx` (`operation`, `day`),
  PRIMARY KEY (`id`),
  CONSTRAINT `nexa_usage_events_conversation_id_fkey` FOREIGN KEY (`conversation_id`) REFERENCES `nexa_conversations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `nexa_usage_events_nexa_user_id_fkey` FOREIGN KEY (`nexa_user_id`) REFERENCES `nexa_users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Log teknis provider AI (tanpa secret / isi percakapan).
CREATE TABLE `nexa_provider_logs` (
  `id` CHAR(36) NOT NULL,
  `request_id` VARCHAR(40) NULL,
  `feature` ENUM('stela', 'nexttel', 'embedding') NOT NULL,
  `operation` ENUM('chat_completion', 'embedding', 'retrieval', 'document_indexing', 'provider_test') NOT NULL,
  `provider` VARCHAR(40) NULL,
  `model` VARCHAR(180) NULL,
  `status` ENUM('success', 'error') NOT NULL DEFAULT 'success',
  `http_status` INTEGER NULL,
  `latency_ms` INTEGER NULL,
  `input_tokens` INTEGER NULL,
  `output_tokens` INTEGER NULL,
  `cost_estimate` DECIMAL(12, 6) NULL,
  `error_category` VARCHAR(60) NULL,
  `error_message` TEXT NULL,
  `conversation_id` CHAR(36) NULL,
  `nexa_user_id` CHAR(36) NULL,
  `day` DATE NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `nexa_provider_logs_created_at_idx` (`created_at`),
  INDEX `nexa_provider_logs_status_created_at_idx` (`status`, `created_at`),
  INDEX `nexa_provider_logs_provider_created_at_idx` (`provider`, `created_at`),
  INDEX `nexa_provider_logs_model_created_at_idx` (`model`, `created_at`),
  INDEX `nexa_provider_logs_operation_created_at_idx` (`operation`, `created_at`),
  INDEX `nexa_provider_logs_error_category_created_at_idx` (`error_category`, `created_at`),
  INDEX `nexa_provider_logs_request_id_idx` (`request_id`),
  PRIMARY KEY (`id`),
  CONSTRAINT `nexa_provider_logs_conversation_id_fkey` FOREIGN KEY (`conversation_id`) REFERENCES `nexa_conversations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `nexa_provider_logs_nexa_user_id_fkey` FOREIGN KEY (`nexa_user_id`) REFERENCES `nexa_users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Dokumen Knowledge Base.
CREATE TABLE `nexa_knowledge_documents` (
  `id` CHAR(36) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `source_type` ENUM('upload', 'url') NOT NULL,
  `file_name` VARCHAR(255) NULL,
  `mime_type` VARCHAR(120) NULL,
  `file_size` BIGINT NULL,
  `file_key` VARCHAR(512) NULL,
  `source_url` VARCHAR(2048) NULL,
  `status` ENUM('uploaded', 'processing', 'indexed', 'failed', 'disabled') NOT NULL DEFAULT 'uploaded',
  `status_message` TEXT NULL,
  `enabled` BOOLEAN NOT NULL DEFAULT true,
  `embedding_provider` VARCHAR(40) NULL,
  `embedding_model` VARCHAR(180) NULL,
  `chunk_size` INTEGER NOT NULL DEFAULT 800,
  `chunk_overlap` INTEGER NOT NULL DEFAULT 100,
  `chunk_count` INTEGER NOT NULL DEFAULT 0,
  `last_indexed_at` DATETIME(3) NULL,
  `uploaded_by` CHAR(36) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  INDEX `nexa_knowledge_documents_status_idx` (`status`),
  INDEX `nexa_knowledge_documents_enabled_status_idx` (`enabled`, `status`),
  INDEX `nexa_knowledge_documents_created_at_idx` (`created_at`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Chunk + embedding dokumen.
CREATE TABLE `nexa_knowledge_chunks` (
  `id` CHAR(36) NOT NULL,
  `document_id` CHAR(36) NOT NULL,
  `chunk_index` INTEGER NOT NULL,
  `content` LONGTEXT NOT NULL,
  `embedding` JSON NOT NULL,
  `embedding_provider` VARCHAR(40) NOT NULL,
  `embedding_model` VARCHAR(180) NOT NULL,
  `token_estimate` INTEGER NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `nexa_knowledge_chunks_document_id_chunk_index_key` (`document_id`, `chunk_index`),
  INDEX `nexa_knowledge_chunks_document_id_idx` (`document_id`),
  INDEX `nexa_knowledge_chunks_embedding_model_idx` (`embedding_model`),
  PRIMARY KEY (`id`),
  CONSTRAINT `nexa_knowledge_chunks_document_id_fkey` FOREIGN KEY (`document_id`) REFERENCES `nexa_knowledge_documents`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Audit aktivitas admin pada modul NEXA.
CREATE TABLE `nexa_audit_logs` (
  `id` CHAR(36) NOT NULL,
  `actor_user_id` CHAR(36) NULL,
  `action` VARCHAR(60) NOT NULL,
  `target_type` VARCHAR(40) NULL,
  `target_id` CHAR(36) NULL,
  `detail` JSON NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `nexa_audit_logs_action_created_at_idx` (`action`, `created_at`),
  INDEX `nexa_audit_logs_created_at_idx` (`created_at`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
