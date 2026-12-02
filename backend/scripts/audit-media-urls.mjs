// Audit URL media CMS (Hall of Fame, Project Showcase, galeri).
//
// Aman secara default: DRY-RUN, tidak mengubah database. Gunakan `--apply`
// untuk mengganti HANYA origin URL loopback (`localhost`, `127.0.0.1`, `::1`)
// menjadi base URL publik yang dikonfigurasi, tanpa mengubah path/nama berkas.
//
//   node scripts/audit-media-urls.mjs                 # laporan + pratinjau
//   node scripts/audit-media-urls.mjs --check-files   # cek keberadaan berkas
//   node scripts/audit-media-urls.mjs --apply         # tulis perbaikan origin
//   node scripts/audit-media-urls.mjs --json          # keluaran mesin
//
// Tidak pernah menghapus data/berkas. File yang tidak ditemukan hanya
// dilaporkan agar admin mengunggah ulang.
import 'dotenv/config';
import { prisma, closeDatabase } from '../src/db.js';
import { storage, isUsableMediaBaseUrl } from '../src/utils/storage.js';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const checkFiles = args.includes('--check-files') || apply;
const asJson = args.includes('--json');
const configuredBase = (process.env.MEDIA_BASE_URL || process.env.PUBLIC_STORAGE_URL || '').replace(/\/$/, '');
const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0']);

function classify(value) {
  if (!value || !String(value).trim()) return 'empty';
  const text = String(value).trim();
  let url;
  try { url = new URL(text); } catch { return /^\/(?!\/)/.test(text) ? 'relative' : 'invalid'; }
  if (!['http:', 'https:'].includes(url.protocol)) return 'invalid';
  if (url.username || url.password) return 'invalid';
  if (LOOPBACK.has(url.hostname.toLowerCase())) return 'loopback';
  if (!url.pathname.startsWith('/uploads/')) return 'external';
  return 'ok';
}

function mediaTarget(value) {
  try {
    const url = new URL(value);
    const parts = url.pathname.replace(/^\/uploads\//, '').split('/').filter(Boolean).map(decodeURIComponent);
    if (parts.length < 2) return null;
    return { bucket: parts[0], key: parts.slice(1).join('/') };
  } catch { return null; }
}

async function fileStatus(value) {
  const target = mediaTarget(value);
  if (!target) return 'unknown';
  try { return (await storage.exists(target.bucket, target.key)) ? 'found' : 'missing'; } catch { return 'error'; }
}

function rewrite(value) {
  const url = new URL(String(value).trim());
  return `${configuredBase}${url.pathname}${url.search}${url.hash}`;
}

async function main() {
  if (apply && !isUsableMediaBaseUrl(configuredBase)) {
    console.error('[media-audit] --apply memerlukan MEDIA_BASE_URL/PUBLIC_STORAGE_URL publik yang valid (bukan localhost).');
    process.exitCode = 1;
    return;
  }

  const [hallOfFame, projects, projectImages] = await Promise.all([
    prisma.hallOfFame.findMany({ select: { id: true, nama: true, slug: true, fotoUrl: true, logoInstansiUrl: true } }),
    prisma.studentProject.findMany({ select: { id: true, judul: true, slug: true, thumbnailUrl: true, gambarUtamaUrl: true } }),
    prisma.studentProjectImage.findMany({ select: { id: true, imageUrl: true, projectId: true } }),
  ]);

  const findings = [];
  const add = (entity, record, field, value) => {
    findings.push({
      entity,
      id: record.id,
      label: record.nama || record.judul || record.slug || record.projectId,
      slug: record.slug || null,
      field,
      value: value || null,
      status: classify(value),
    });
  };
  for (const row of hallOfFame) { add('hall_of_fame', row, 'fotoUrl', row.fotoUrl); add('hall_of_fame', row, 'logoInstansiUrl', row.logoInstansiUrl); }
  for (const row of projects) { add('student_project', row, 'thumbnailUrl', row.thumbnailUrl); add('student_project', row, 'gambarUtamaUrl', row.gambarUtamaUrl); }
  for (const row of projectImages) add('student_project_image', row, 'imageUrl', row.imageUrl);

  if (checkFiles) {
    for (const finding of findings) {
      finding.file = ['ok', 'loopback'].includes(finding.status) ? await fileStatus(finding.value) : null;
    }
  }

  const actionable = findings.filter((finding) => finding.status === 'loopback' || finding.file === 'missing' || ['invalid', 'relative'].includes(finding.status));
  const summary = findings.reduce((acc, finding) => { acc[finding.status] = (acc[finding.status] || 0) + 1; return acc; }, {});
  const missingFiles = findings.filter((finding) => finding.file === 'missing').length;

  if (asJson) {
    console.log(JSON.stringify({ mode: apply ? 'APPLY' : 'DRY-RUN', configuredBase, summary, missingFiles, findings }, null, 2));
  } else {
    console.log(`[media-audit] mode=${apply ? 'APPLY' : 'DRY-RUN'} total=${findings.length} base=${configuredBase || '(belum diatur)'}`);
    console.log(`[media-audit] status=${JSON.stringify(summary)} berkas_hilang=${missingFiles}`);
    for (const finding of actionable) {
      const next = finding.status === 'loopback' ? ` -> ${rewrite(finding.value)}` : '';
      console.log(`  [${finding.status}${finding.file ? `/${finding.file}` : ''}] ${finding.entity}/${finding.id}.${finding.field} (${finding.label}) ${finding.value || '-'}${next}`);
    }
    if (findings.length > actionable.length) console.log(`  ... ${findings.length - actionable.length} URL lain valid/tidak perlu tindakan.`);
  }

  if (!apply) {
    console.log('[media-audit] DRY-RUN selesai. Tidak ada perubahan. Jalankan dengan --apply untuk memperbaiki origin loopback.');
    return;
  }

  let updated = 0;
  for (const finding of findings.filter((row) => row.status === 'loopback')) {
    const next = rewrite(finding.value);
    // Pertahankan path & nama file; hanya origin yang diganti.
    if (finding.entity === 'hall_of_fame') {
      await prisma.hallOfFame.update({ where: { id: finding.id }, data: { [finding.field]: next } });
    } else if (finding.entity === 'student_project') {
      await prisma.studentProject.update({ where: { id: finding.id }, data: { [finding.field]: next } });
    } else {
      await prisma.studentProjectImage.update({ where: { id: finding.id }, data: { imageUrl: next } });
    }
    updated += 1;
  }
  console.log(`[media-audit] APPLY selesai. URL loopback diperbaiki=${updated}. Tidak ada berkas/database lain yang diubah.`);
}

main()
  .catch((error) => { console.error('[media-audit] gagal:', error.message); process.exitCode = 1; })
  .finally(() => closeDatabase());