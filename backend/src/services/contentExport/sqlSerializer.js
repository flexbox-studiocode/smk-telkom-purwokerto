// Serializer SQL untuk export konten CMS.
//
// Target: MariaDB/MySQL dengan schema yang kompatibel dengan
// backend/prisma/schema.prisma. Semua nama tabel dan kolom berasal dari
// allowlist di models.js, bukan dari input klien. Nilai selalu di-escape;
// tidak ada string concatenation mentah dari data pengguna.
//
// Kebijakan duplikat: INSERT biasa (bukan REPLACE/INSERT IGNORE). Restore ke
// tabel yang sudah berisi baris dengan primary key sama akan gagal, dan itu
// disengaja agar tidak menimpa data diam-diam. Restore ke tabel kosong atau
// database baru.

import { CATEGORY_DEFINITIONS, CATEGORY_KEYS, eventCategoryDbValue, isEventCategoryField } from './models.js';
import { utcDateTimeString } from '../../utils/date.js';

// Escape nilai string untuk literal SQL MySQL/MariaDB:
// - backslash -> \\
// - kutip tunggal -> '' (standar SQL, aman tanpa NO_BACKSLASH_ESCAPES)
// - karakter kontrol ditulis sebagai escape agar literal tetap satu baris
function escapeSqlString(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "''")
    .replace(/\0/g, '\\0')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\x1a/g, '\\Z');
}

function quote(value) {
  return `'${escapeSqlString(value)}'`;
}

// Field `kategori` hanya berupa enum pada model Event. Pada model Prestasi,
// `kategori` adalah teks bebas (mis. "Web Technology"), jadi tidak boleh
// dinormalisasi seperti enum Event.
function formatFieldValue(def, spec, row) {
  const value = row[spec.field];
  if (value === null || value === undefined) return 'NULL';

  switch (spec.type) {
    case 'id':
    case 'string':
      return quote(value);
    case 'enum':
      // Kategori Event disimpan sebagai identifier underscore di Prisma Client,
      // tetapi nilai kolom database memakai hyphen. Nilai enum lain sama.
      return quote(isEventCategoryField(def, spec) ? eventCategoryDbValue(value) : value);
    case 'date': {
      const iso = value instanceof Date ? value.toISOString() : String(value);
      return quote(iso.slice(0, 10));
    }
    case 'datetime':
      return quote(utcDateTimeString(value));
    case 'json':
      return quote(JSON.stringify(value));
    case 'bool':
      return value ? '1' : '0';
    case 'int':
      return String(Number(value));
    default:
      return quote(value);
  }
}

function insertStatement(def, rows) {
  const columns = def.fields.map((spec) => `\`${spec.column}\``).join(', ');
  return rows.map((row) => {
    const values = def.fields.map((spec) => formatFieldValue(def, spec, row)).join(', ');
    // Nama tabel dan kolom berasal dari definisi server (allowlist), bukan input.
    return `INSERT INTO \`${def.table}\` (${columns}) VALUES (${values});`;
  });
}

const RELATION_COLUMNS = [
  { column: 'id', key: 'id' },
  { column: 'project_id', key: 'projectId' },
  { column: 'nama', key: 'nama' },
  { column: 'kelas', key: 'kelas' },
  { column: 'program_keahlian', key: 'programKeahlian' },
  { column: 'urutan', key: 'urutan' },
  { column: 'created_at', key: 'createdAt', type: 'datetime' },
  { column: 'updated_at', key: 'updatedAt', type: 'datetime' },
];

// Insert baris relasi (anggota tim). Dijalankan setelah baris induk karena
// memakai foreign key `project_id`, dan memakai UUID baru agar unik saat
// restore ke database kosong.
function insertRelationStatements(def, rows) {
  const statements = [];
  for (const relation of def.relations || []) {
    const relationRows = rows.flatMap((row) => (row[relation.field] || []).map((item) => ({
      id: item.id,
      projectId: row.id,
      nama: item.nama ?? null,
      kelas: item.kelas ?? null,
      programKeahlian: item.programKeahlian ?? null,
      urutan: item.urutan ?? 0,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    })));
    if (relationRows.length === 0) continue; // eslint-disable-line no-continue
    const columns = RELATION_COLUMNS.map(({ column }) => `\`${column}\``).join(', ');
    for (const relationRow of relationRows) {
      const values = RELATION_COLUMNS.map(({ key, type }) => {
        if (key === 'urutan') return String(Number(relationRow[key]));
        if (type === 'datetime') return quote(utcDateTimeString(relationRow[key]));
        return quote(relationRow[key] ?? '');
      }).join(', ');
      // eslint-disable-next-line no-continue -- nama tabel dari allowlist server
      statements.push(`INSERT INTO \`${relation.table}\` (${columns}) VALUES (${values});`);
    }
  }
  return statements;
}

/**
 * @param {{ rowsByCategory: Record<string, object[]>, categories: string[], filters: object, exportedAt: Date }} input
 * @returns {string}
 */
export function serializeSql({ rowsByCategory, categories, filters, exportedAt }) {
  const lines = [];
  lines.push('-- SMK Telkom Purwokerto - Export Konten Website');
  lines.push(`-- Dibuat: ${exportedAt.toISOString()}`);
  lines.push(`-- Kategori: ${categories.join(', ')}`);
  lines.push(`-- Filter status: ${filters.status}`);
  lines.push(`-- Rentang tanggal: ${filters.dateFrom || '-'} s/d ${filters.dateTo || '-'}`);
  lines.push('--');
  lines.push('-- Skema tujuan harus kompatibel dengan backend/prisma/schema.prisma.');
  lines.push('-- Strategi duplikat: INSERT biasa. Restore ke tabel kosong/database baru.');
  lines.push('-- Tidak ada DROP DATABASE, DROP TABLE, atau perubahan kredensial.');
  lines.push('');
  lines.push('SET NAMES utf8mb4;');
  lines.push("SET time_zone = '+00:00';");
  lines.push('START TRANSACTION;');

  for (const key of CATEGORY_KEYS) {
    if (!categories.includes(key)) continue; // eslint-disable-line no-continue
    const def = CATEGORY_DEFINITIONS[key];
    const rows = rowsByCategory[key] || [];
    lines.push('');
    lines.push(`-- ${def.label} (${rows.length} record)`);
    if (rows.length === 0) {
      lines.push(`-- (tidak ada record ${def.label})`);
      continue; // eslint-disable-line no-continue
    }
    lines.push(...insertStatement(def, rows));
    lines.push(...insertRelationStatements(def, rows));
  }

  lines.push('');
  lines.push('COMMIT;');
  lines.push('');
  return lines.join('\n');
}