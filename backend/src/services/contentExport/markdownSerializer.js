// Serializer Markdown (arsip ZIP) untuk export konten CMS.
//
// Setiap record menjadi satu berkas .md dengan YAML frontmatter yang valid
// (nilai string ditulis sebagai JSON string, yang juga valid sebagai YAML
// scalar ber-kutip ganda). Direktori mengikuti kategori, ditambah manifest.json.
// Nama berkas disanitasi lewat slugify() sehingga tidak mungkin mengandung
// "../" atau path absolut.

import { CATEGORY_DEFINITIONS, CATEGORY_KEYS, eventCategoryApiValue } from './models.js';
import { slugify } from '../../utils/slug.js';
import { createZip } from './zipWriter.js';

export const MARKDOWN_EXPORT_FORMAT = 'smktelkom-markdown-archive';
export const MARKDOWN_EXPORT_VERSION = 1;
const ROOT_DIR = 'smktelkom-export';

const isoDate = (value) => {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
};

// Tanggal utama tiap kategori, mengikuti kebijakan filter tanggal.
function recordDate(def, row) {
  if (def.datePolicy.primary === 'tanggalMulai') {
    return isoDate(row.tanggalMulai);
  }
  return isoDate(row[def.datePolicy.primary]) ?? isoDate(row.createdAt) ?? null;
}

const yamlString = (value) => JSON.stringify(value ?? '');

function frontmatter(def, row) {
  const lines = ['---'];
  lines.push(`title: ${yamlString(row.judul || row.nama || row.posisi || 'Tanpa judul')}`);
  lines.push(`category: ${yamlString(def.label)}`);
  if (row.slug) lines.push(`slug: ${yamlString(row.slug)}`);
  const date = recordDate(def, row);
  if (date) lines.push(`date: ${yamlString(date)}`);
  if (row.status) lines.push(`status: ${yamlString(String(row.status))}`);
  const image = row.gambarUrl || row.logoUrl;
  if (image) lines.push(`image: ${yamlString(image)}`);
  if (row.perusahaan) lines.push(`company: ${yamlString(row.perusahaan)}`);
  if (row.penulis) lines.push(`author: ${yamlString(row.penulis)}`);
  if (def.key === 'hall_of_fame') {
    if (row.jenisProfil) lines.push(`profile_type: ${yamlString(String(row.jenisProfil))}`);
    if (row.kelas) lines.push(`class: ${yamlString(row.kelas)}`);
    if (row.prestasi) lines.push(`achievement: ${yamlString(row.prestasi)}`);
    if (row.aktivitasSekarang) lines.push(`current_activity: ${yamlString(row.aktivitasSekarang)}`);
    if (row.tahunLulus) lines.push(`graduation_year: ${yamlString(row.tahunLulus)}`);
    if (row.programKeahlian) lines.push(`program: ${yamlString(row.programKeahlian)}`);
    if (row.jabatanSekarang) lines.push(`current_position: ${yamlString(row.jabatanSekarang)}`);
    if (row.namaInstansi) lines.push(`institution: ${yamlString(row.namaInstansi)}`);
    if (row.fotoUrl) lines.push(`image: ${yamlString(row.fotoUrl)}`);
  }
  if (def.key === 'project_showcase') {
    if (row.kategori) lines.push(`project_category: ${yamlString(row.kategori)}`);
    if (row.programKeahlian) lines.push(`program: ${yamlString(row.programKeahlian)}`);
    if (Array.isArray(row.members) && row.members.length > 0) lines.push(`members_count: ${yamlString(row.members.length)}`);
    if (row.namaSiswa) lines.push(`student: ${yamlString(row.namaSiswa)}`);
    if (row.namaTim) lines.push(`team: ${yamlString(row.namaTim)}`);
    if (row.demoUrl) lines.push(`demo_url: ${yamlString(row.demoUrl)}`);
    if (row.repositoryUrl) lines.push(`repository_url: ${yamlString(row.repositoryUrl)}`);
    if (row.thumbnailUrl) lines.push(`image: ${yamlString(row.thumbnailUrl)}`);
  }
  // `kategori` hanya enum pada Event; pada Prestasi berupa teks bebas.
  if (def.key === 'events' && row.kategori) lines.push(`event_category: ${yamlString(eventCategoryApiValue(row.kategori))}`);
  if (def.key === 'prestasi') {
    if (row.kategori) lines.push(`achievement_category: ${yamlString(row.kategori)}`);
    if (row.tingkat) lines.push(`achievement_level: ${yamlString(row.tingkat)}`);
    if (row.instagramUrl) lines.push(`instagram_url: ${yamlString(row.instagramUrl)}`);
  }
  if (row.lokasi) lines.push(`location: ${yamlString(row.lokasi)}`);
  if (row.penyelenggara) lines.push(`organizer: ${yamlString(row.penyelenggara)}`);
  if (row.tipePekerjaan) lines.push(`job_type: ${yamlString(row.tipePekerjaan)}`);
  if (row.deadline) lines.push(`deadline: ${yamlString(isoDate(row.deadline))}`);
  if (row.linkPendaftaran) lines.push(`apply_url: ${yamlString(row.linkPendaftaran)}`);
  if (row.linkInformasi) lines.push(`info_url: ${yamlString(row.linkInformasi)}`);
  lines.push(`source_id: ${yamlString(row.id)}`);
  lines.push('---');
  return lines.join('\n');
}

function bodyFor(def, row) {
  const blocks = [];
  const title = row.judul || row.nama || (row.posisi ? `${row.posisi} - ${row.perusahaan}` : 'Tanpa judul');
  blocks.push(`# ${title}`);

  if (row.ringkasan) {
    blocks.push('## Ringkasan\n');
    blocks.push(row.ringkasan.trim());
  }

  if (def.key === 'prestasi') {
    blocks.push('## Detail Prestasi\n');
    const detail = [
      ['Kategori', row.kategori],
      ['Tingkat', row.tingkat],
      ['Tanggal', isoDate(row.tanggal)],
      ['Status', row.status],
      ['Instagram', row.instagramUrl],
    ].filter(([, value]) => value !== null && value !== undefined && value !== '');
    blocks.push(detail.map(([label, value]) => `- **${label}:** ${value}`).join('\n'));
    if (row.deskripsi) {
      blocks.push('## Deskripsi\n');
      blocks.push(row.deskripsi.trim());
    }
  } else if (def.key === 'bkk') {
    blocks.push('## Detail Lowongan\n');
    const detail = [
      ['Perusahaan', row.perusahaan],
      ['Posisi', row.posisi],
      ['Lokasi', row.lokasi],
      ['Tipe Pekerjaan', row.tipePekerjaan],
      ['Deadline', isoDate(row.deadline)],
      ['Status', row.status],
      ['Link Pendaftaran', row.linkPendaftaran],
    ].filter(([, value]) => value !== null && value !== undefined && value !== '');
    blocks.push(detail.map(([label, value]) => `- **${label}:** ${value}`).join('\n'));
    if (row.deskripsi) {
      blocks.push('## Deskripsi\n');
      blocks.push(row.deskripsi.trim());
    }
  } else if (def.key === 'events') {
    blocks.push('## Detail Acara\n');
    const detail = [
      ['Kategori', eventCategoryApiValue(row.kategori)],
      ['Tanggal Mulai', isoDate(row.tanggalMulai)],
      ['Waktu Mulai', row.waktuMulai],
      ['Tanggal Selesai', isoDate(row.tanggalSelesai)],
      ['Waktu Selesai', row.waktuSelesai],
      ['Lokasi', row.lokasi],
      ['Penyelenggara', row.penyelenggara],
      ['Status', row.status],
      ['Link Informasi', row.linkInformasi],
    ].filter(([, value]) => value !== null && value !== undefined && value !== '');
    blocks.push(detail.map(([label, value]) => `- **${label}:** ${value}`).join('\n'));
    if (row.deskripsi) {
      blocks.push('## Deskripsi\n');
      blocks.push(row.deskripsi.trim());
    }
  } else if (def.key === 'hall_of_fame') {
    const isPelajar = String(row.jenisProfil ?? '') === 'pelajar';
    blocks.push(isPelajar ? '## Detail Pelajar\n' : '## Detail Alumni\n');
    const detail = [['Jenis Profil', row.jenisProfil], ['Nama', row.nama], ['Kelas', row.kelas], ['Prestasi', row.prestasi], ['Aktivitas Sekarang', row.aktivitasSekarang], ['Tahun Lulus', row.tahunLulus], ['Program Keahlian', row.programKeahlian], ['Jabatan', row.jabatanSekarang], ['Instansi', row.namaInstansi], ['Urutan', row.urutan], ['LinkedIn', row.linkedinUrl], ['Status', row.status]].filter(([, value]) => value !== null && value !== undefined && value !== '');
    blocks.push(detail.map(([label, value]) => `- **${label}:** ${value}`).join('\n'));
    if (row.deskripsi) blocks.push(row.deskripsi.trim());
    if (row.fotoUrl) blocks.push(`![${row.nama}](${row.fotoUrl})`);
  } else if (def.key === 'project_showcase') {
    blocks.push('## Detail Proyek\n');
    const detail = [['Kategori', row.kategori], ['Program Keahlian', row.programKeahlian], ['Tim', row.namaTim], ['Jumlah Anggota', row.members?.length || 0], ['Siswa', row.namaSiswa], ['Kelas', row.kelas], ['Teknologi', row.teknologi], ['Demo', row.demoUrl], ['Repository', row.repositoryUrl], ['Status', row.status]].filter(([, value]) => value !== null && value !== undefined && value !== '');
    blocks.push(detail.map(([label, value]) => `- **${label}:** ${value}`).join('\n'));
    if (Array.isArray(row.members) && row.members.length > 0) {
      blocks.push('## Anggota Tim\n');
      blocks.push(row.members.map((member, index) => `- **${index + 1}. ${member.nama}**${[member.kelas, member.programKeahlian].filter(Boolean).length ? ` - ${[member.kelas, member.programKeahlian].filter(Boolean).join(' / ')}` : ''}`).join('\n'));
    }
    if (row.deskripsi) blocks.push(row.deskripsi.trim());
    if (row.gambarUtamaUrl) blocks.push(`![${row.judul}](${row.gambarUtamaUrl})`);
  } else if (row.konten) {
    blocks.push('## Konten\n');
    // Konten disimpan sebagai HTML dari editor rich text. Dipertahankan apa
    // adanya agar tidak ada informasi yang hilang; banyak editor Markdown
    // merender HTML inline dengan benar.
    blocks.push(row.konten.trim());
  }

  const image = row.gambarUrl || row.logoUrl;
  if (image) {
    blocks.push(`![${title}](${image})`);
  }
  return blocks.filter(Boolean).join('\n\n');
}

function safeFileBase(def, row) {
  const title = row.judul || row.nama || [row.posisi, row.perusahaan].filter(Boolean).join('-') || row.id;
  const base = slugify(title, def.key).slice(0, 80).replace(/-+$/g, '') || def.key;
  const idSuffix = String(row.id || '').slice(0, 8) || 'record';
  return `${base}-${idSuffix}`;
}

/**
 * @param {{ rowsByCategory: Record<string, object[]>, categories: string[], filters: object, exportedAt: Date }} input
 * @returns {Buffer} isi ZIP
 */
export function serializeMarkdownZip({ rowsByCategory, categories, filters, exportedAt }) {
  const entries = [];
  const manifestFiles = [];
  const usedPaths = new Set();

  for (const key of CATEGORY_KEYS) {
    if (!categories.includes(key)) continue; // eslint-disable-line no-continue
    const def = CATEGORY_DEFINITIONS[key];
    const rows = rowsByCategory[key] || [];
    for (const row of rows) {
      let path = `${ROOT_DIR}/${def.markdownDir}/${safeFileBase(def, row)}.md`;
      let counter = 2;
      while (usedPaths.has(path)) {
        path = `${ROOT_DIR}/${def.markdownDir}/${safeFileBase(def, row)}-${counter}.md`;
        counter += 1;
      }
      usedPaths.add(path);
      const markdown = `${frontmatter(def, row)}\n\n${bodyFor(def, row)}\n`;
      entries.push({ name: path, data: markdown });
      manifestFiles.push({
        category: key,
        label: def.label,
        id: row.id,
        title: row.judul || row.nama || row.posisi || null,
        path: path.slice(ROOT_DIR.length + 1),
      });
    }
  }

  const manifest = {
    format: MARKDOWN_EXPORT_FORMAT,
    version: MARKDOWN_EXPORT_VERSION,
    exportedAt: exportedAt.toISOString(),
    filters: {
      categories,
      status: filters.status,
      dateFrom: filters.dateFrom ?? null,
      dateTo: filters.dateTo ?? null,
    },
    counts: Object.fromEntries(categories.map((key) => [key, (rowsByCategory[key] || []).length])),
    files: manifestFiles,
  };

  entries.unshift({ name: `${ROOT_DIR}/manifest.json`, data: `${JSON.stringify(manifest, null, 2)}\n` });
  return createZip(entries, { mtime: exportedAt });
}