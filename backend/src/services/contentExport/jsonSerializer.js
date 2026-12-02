// Serializer JSON untuk export konten CMS.
//
// Format stabil dan berversi. Field record memakai nama properti Prisma
// (camelCase) agar konsisten dengan kontrak API publik. Tanggal menjadi ISO
// 8601, null tetap null, dan enum kategori Event dinormalisasi ke bentuk API
// (hyphen). Tidak ada data auth/secret karena hanya field allowlist yang dipilih.

import { CATEGORY_DEFINITIONS, CATEGORY_KEYS, eventCategoryApiValue, isEventCategoryField } from './models.js';

export const JSON_EXPORT_FORMAT = 'smktelkom-content-export';
export const JSON_EXPORT_VERSION = 1;

function serializeValue(def, spec, row) {
  const value = row[spec.field];
  if (value === null || value === undefined) return null;
  switch (spec.type) {
    case 'date':
      return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
    case 'datetime':
      return new Date(value).toISOString();
    case 'enum':
      return isEventCategoryField(def, spec) ? eventCategoryApiValue(value) : value;
    case 'json':
      return value;
    default:
      return value;
  }
}

function serializeRecord(def, row) {
  const record = Object.fromEntries(def.fields.map((spec) => [spec.field, serializeValue(def, spec, row)]));
  // Relasi (anggota tim) dikirim sebagai array bersarang pada record induk.
  for (const relation of def.relations || []) {
    record[relation.field] = (row[relation.field] || []).map((item) => ({
      id: item.id ?? null,
      nama: item.nama ?? null,
      kelas: item.kelas ?? null,
      programKeahlian: item.programKeahlian ?? null,
      urutan: item.urutan ?? null,
    }));
  }
  return record;
}

/**
 * @param {{ rowsByCategory: Record<string, object[]>, categories: string[], filters: object, exportedAt: Date }} input
 * @returns {string} JSON yang sudah diformat (2 spasi).
 */
export function serializeJson({ rowsByCategory, categories, filters, exportedAt }) {
  const data = {};
  const counts = {};
  let totalRecords = 0;

  for (const key of CATEGORY_KEYS) {
    const def = CATEGORY_DEFINITIONS[key];
    const rows = categories.includes(key) ? (rowsByCategory[key] || []) : [];
    data[key] = rows.map((row) => serializeRecord(def, row));
    counts[key] = data[key].length;
    totalRecords += data[key].length;
  }

  const payload = {
    format: JSON_EXPORT_FORMAT,
    version: JSON_EXPORT_VERSION,
    exportedAt: exportedAt.toISOString(),
    filters: {
      categories,
      status: filters.status,
      dateFrom: filters.dateFrom ?? null,
      dateTo: filters.dateTo ?? null,
    },
    metadata: { totalRecords, counts },
    data,
  };

  return `${JSON.stringify(payload, null, 2)}\n`;
}