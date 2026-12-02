// Orkestrasi export konten CMS: hitung jumlah, ambil data dengan filter, dan
// bangun berkas sesuai format. Hanya empat kategori konten yang diizinkan;
// tidak ada tabel user/sesi/kredensial yang bisa disentuh dari sini.
import { prisma } from '../db.js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http.js';
import { jakartaCompactTimestamp } from '../utils/date.js';
import {
  CATEGORY_DEFINITIONS, CATEGORY_KEYS, selectFor,
} from './contentExport/models.js';
import { serializeSql } from './contentExport/sqlSerializer.js';
import { serializeJson } from './contentExport/jsonSerializer.js';
import { serializeMarkdownZip } from './contentExport/markdownSerializer.js';
import { serializeWordPressWxr } from './contentExport/wordpressWxrSerializer.js';
import { buildWhere, normalizeFilters, EXPORT_FORMATS, EXPORT_STATUSES } from './contentExport/filters.js';

export { EXPORT_FORMATS, EXPORT_STATUSES, buildWhere };

const MAX_RECORDS = env.CONTENT_EXPORT_MAX_RECORDS;

function emptyCategories() {
  return Object.fromEntries(CATEGORY_KEYS.map((key) => [key, 0]));
}

// Jumlah record untuk kategori terpilih (atau semua bila tidak diberi daftar).
export async function countContent(input = {}, categoryKeys = CATEGORY_KEYS) {
  const filters = normalizeFilters(input);
  const keys = categoryKeys.filter((key) => CATEGORY_KEYS.includes(key));

  const entries = await Promise.all(keys.map(async (key) => {
    const def = CATEGORY_DEFINITIONS[key];
    const count = await prisma[def.model].count({ where: buildWhere(def, filters) });
    return [key, count];
  }));

  const counts = { ...emptyCategories() };
  for (const [key, count] of entries) counts[key] = count;

  const categories = Object.fromEntries(CATEGORY_KEYS.map((key) => {
    const def = CATEGORY_DEFINITIONS[key];
    return [key, {
      label: def.label,
      count: counts[key],
      statusFilterable: def.statusFilterable,
    }];
  }));

  const total = keys.reduce((sum, key) => sum + counts[key], 0);
  return { filters, categories, total };
}

async function fetchRows(categoryKeys, filters) {
  const rowsByCategory = {};
  let total = 0;

  for (const key of categoryKeys) {
    const def = CATEGORY_DEFINITIONS[key];
    // take MAX+1 sebagai pengaman bila data bertambah di antara count dan fetch.
    // eslint-disable-next-line no-await-in-loop -- kategori dibatasi maksimal 4
    const rows = await prisma[def.model].findMany({
      where: buildWhere(def, filters),
      orderBy: def.orderBy,
      select: selectFor(def),
      take: MAX_RECORDS + 1,
    });
    total += rows.length;
    if (total > MAX_RECORDS) {
      throw new HttpError(
        413,
        `Jumlah record melebihi batas export (${MAX_RECORDS}). Persempit filter atau kategori.`,
        'export_too_large',
      );
    }
    rowsByCategory[key] = rows;
  }

  return rowsByCategory;
}

const FILENAMES = {
  sql: (stamp) => ({ filename: `smktelkom-konten-${stamp}.sql`, contentType: 'application/sql; charset=utf-8' }),
  json: (stamp) => ({ filename: `smktelkom-konten-${stamp}.json`, contentType: 'application/json; charset=utf-8' }),
  markdown: (stamp) => ({ filename: `smktelkom-konten-${stamp}.zip`, contentType: 'application/zip' }),
  wordpress_wxr: (stamp) => ({ filename: `smktelkom-wordpress-export-${stamp}.xml`, contentType: 'application/xml; charset=utf-8' }),
};

/**
 * Membangun berkas export lengkap.
 * @param {{ categories: string[], format: string, status?: string, dateFrom?: string, dateTo?: string }} input
 * @returns {Promise<{ buffer: Buffer, filename: string, contentType: string, total: number }>}
 */
export async function buildContentExport(input) {
  const categories = [...new Set(input.categories || [])].filter((key) => CATEGORY_KEYS.includes(key));
  if (!categories.length) {
    throw new HttpError(400, 'Pilih minimal satu kategori konten.', 'validation_error');
  }
  const format = input.format;
  if (!EXPORT_FORMATS.includes(format)) {
    throw new HttpError(400, 'Format export tidak didukung.', 'validation_error');
  }

  const filters = normalizeFilters(input);
  const exportCategories = CATEGORY_KEYS.filter((key) => categories.includes(key));

  const counts = await countContent(filters, exportCategories);
  if (counts.total > MAX_RECORDS) {
    throw new HttpError(
      413,
      `Jumlah record (${counts.total}) melebihi batas export (${MAX_RECORDS}). Persempit filter atau kategori.`,
      'export_too_large',
    );
  }

  const rowsByCategory = await fetchRows(exportCategories, filters);
  const exportedAt = new Date();
  const stamp = jakartaCompactTimestamp(exportedAt);
  const { filename, contentType } = FILENAMES[format](stamp);

  const context = { rowsByCategory, categories: exportCategories, filters, exportedAt };
  let buffer;
  if (format === 'sql') {
    buffer = Buffer.from(serializeSql(context), 'utf8');
  } else if (format === 'json') {
    buffer = Buffer.from(serializeJson(context), 'utf8');
  } else if (format === 'markdown') {
    buffer = serializeMarkdownZip(context);
  } else {
    buffer = Buffer.from(serializeWordPressWxr(context), 'utf8');
  }

  return { buffer, filename, contentType, total: counts.total };
}