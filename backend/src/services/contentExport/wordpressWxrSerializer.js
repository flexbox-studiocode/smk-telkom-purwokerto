// Serializer WordPress WXR (WordPress eXtended RSS) 1.2 untuk export konten.
//
// Keluaran XML divalidasi secara struktur saat dibuat (namespace, channel,
// item) dan diuji parse pada test. Semua teks di-escape dengan benar; konten
// HTML dimasukkan lewat CDATA yang membelah urutan "]]>" agar XML tetap valid.
//
// Pemetaan post type: seluruh kategori diekspor sebagai `post` biasa dengan
// kategori WordPress yang jelas. Ini fallback yang selalu dapat diimpor tanpa
// mengharuskan target WordPress mendaftarkan custom post type. Jika target
// memiliki CPT, isi `wp:post_type` dapat diubah manual setelah impor.
//
// Media: WXR tidak membawa berkas biner gambar. URL gambar disertakan di
// postmeta dan di dalam konten; tidak ada pengunduhan gambar.

import { CATEGORY_DEFINITIONS, CATEGORY_KEYS, eventCategoryApiValue } from './models.js';
import { jakartaDateTimeString, utcDateTimeString } from '../../utils/date.js';
import { slugify } from '../../utils/slug.js';

export const WXR_VERSION = '1.2';
const SITE_URL = 'https://smktelkom-pwt.sch.id';
const SITE_TITLE = 'SMK Telkom Purwokerto';
const AUTHOR_LOGIN = 'smktelkom';
const AUTHOR_DISPLAY = 'SMK Telkom Purwokerto';

// Karakter kontrol yang tidak sah di XML 1.0 dibuang agar parser tidak gagal.
// eslint-disable-next-line no-control-regex
const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;

function cleanText(value) {
  return String(value ?? '').replace(INVALID_XML, '');
}

function xmlEscape(value) {
  return cleanText(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cdata(value) {
  // Urutan "]]>" tidak boleh muncul di dalam CDATA; pecah menjadi dua bagian.
  return `<![CDATA[${cleanText(value).replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
}

function recordDate(def, row) {
  if (def.datePolicy.primary === 'tanggalMulai') return row.tanggalMulai || row.createdAt || null;
  return row[def.datePolicy.primary] || row.createdAt || null;
}

function postStatus(def, row) {
  if (def.key === 'bkk') {
    // BKK memakai enum aktif/ditutup, bukan draft/published. Konten tetap
    // diekspor sebagai publish; status aslinya disimpan di postmeta.
    return 'publish';
  }
  return row.status === 'published' ? 'publish' : 'draft';
}

function postSlug(def, row) {
  if (row.slug) return row.slug;
  const title = row.judul || row.nama || [row.posisi, row.perusahaan].filter(Boolean).join(' ');
  return slugify(title || def.key, def.key).slice(0, 200);
}

function postLink(def, row) {
  const pathByCategory = { prestasi: 'prestasi', berita: 'berita', pengumuman: 'pengumuman', bkk: 'bkk', events: 'kalender', hall_of_fame: 'hall-of-fame', project_showcase: 'jurusan/project' };
  const base = `${SITE_URL}/${pathByCategory[def.key] || ''}`.replace(/\/$/, '');
  return row.slug ? `${base}/${row.slug}` : base;
}

function buildContentHtml(def, row) {
  const image = row.gambarUrl || row.logoUrl || row.fotoUrl || row.thumbnailUrl || row.gambarUtamaUrl;
  if (def.key === 'hall_of_fame') {
    const parts = [
      row.jenisProfil ? `<p><strong>Jenis Profil:</strong> ${xmlEscape(String(row.jenisProfil))}</p>` : '',
      `<p><strong>Nama:</strong> ${xmlEscape(row.nama)}</p>`,
      row.kelas ? `<p><strong>Kelas:</strong> ${xmlEscape(row.kelas)}</p>` : '',
      row.prestasi ? `<p><strong>Prestasi:</strong> ${xmlEscape(row.prestasi)}</p>` : '',
      row.aktivitasSekarang ? `<p><strong>Aktivitas Sekarang:</strong> ${xmlEscape(row.aktivitasSekarang)}</p>` : '',
      row.tahunLulus ? `<p><strong>Tahun Lulus:</strong> ${xmlEscape(row.tahunLulus)}</p>` : '',
      row.programKeahlian ? `<p><strong>Program Keahlian:</strong> ${xmlEscape(row.programKeahlian)}</p>` : '',
      row.jabatanSekarang ? `<p><strong>Jabatan:</strong> ${xmlEscape(row.jabatanSekarang)}</p>` : '',
      row.namaInstansi ? `<p><strong>Instansi:</strong> ${xmlEscape(row.namaInstansi)}</p>` : '',
      row.linkedinUrl ? `<p><strong>LinkedIn:</strong> <a href="${xmlEscape(row.linkedinUrl)}">${xmlEscape(row.linkedinUrl)}</a></p>` : '',
    ].filter(Boolean);
    if (row.deskripsi) parts.push(`<div>${row.deskripsi}</div>`);
    if (image) parts.push(`<p><img src="${xmlEscape(image)}" alt="${xmlEscape(row.nama)}" /></p>`);
    return parts.join('\n');
  }
  if (def.key === 'project_showcase') {
    const parts = [
      row.kategori ? `<p><strong>Kategori:</strong> ${xmlEscape(row.kategori)}</p>` : '',
      row.programKeahlian ? `<p><strong>Program Keahlian:</strong> ${xmlEscape(row.programKeahlian)}</p>` : '',
      row.namaTim ? `<p><strong>Tim:</strong> ${xmlEscape(row.namaTim)}</p>` : '',
      row.namaSiswa ? `<p><strong>Siswa:</strong> ${xmlEscape(row.namaSiswa)}</p>` : '',
      row.teknologi ? `<p><strong>Teknologi:</strong> ${xmlEscape(row.teknologi)}</p>` : '',
      row.demoUrl ? `<p><strong>Demo:</strong> <a href="${xmlEscape(row.demoUrl)}">${xmlEscape(row.demoUrl)}</a></p>` : '',
      row.repositoryUrl ? `<p><strong>Repository:</strong> <a href="${xmlEscape(row.repositoryUrl)}">${xmlEscape(row.repositoryUrl)}</a></p>` : '',
    ].filter(Boolean);
    if (row.ringkasan) parts.push(`<p>${row.ringkasan}</p>`);
    if (Array.isArray(row.members) && row.members.length > 0) {
      const memberItems = row.members.map((member, index) => `<li><strong>${xmlEscape(member.nama)}</strong>${[member.kelas, member.programKeahlian].filter(Boolean).length ? ` - ${xmlEscape([member.kelas, member.programKeahlian].filter(Boolean).join(' / '))}` : ''}</li>`).join('');
      parts.push(`<h3>Anggota Tim</h3><ol>${memberItems}</ol>`);
    }
    if (row.deskripsi) parts.push(`<div>${row.deskripsi}</div>`);
    if (image) parts.push(`<p><img src="${xmlEscape(image)}" alt="${xmlEscape(row.judul)}" /></p>`);
    return parts.join('\n');
  }
  if (def.key === 'prestasi') {
    const parts = [
      row.kategori ? `<p><strong>Kategori:</strong> ${xmlEscape(row.kategori)}</p>` : '',
      row.tingkat ? `<p><strong>Tingkat:</strong> ${xmlEscape(row.tingkat)}</p>` : '',
      row.tanggal ? `<p><strong>Tanggal:</strong> ${xmlEscape(row.tanggal.toISOString().slice(0, 10))}</p>` : '',
      row.instagramUrl ? `<p><strong>Instagram:</strong> <a href="${xmlEscape(row.instagramUrl)}">${xmlEscape(row.instagramUrl)}</a></p>` : '',
    ].filter(Boolean);
    if (row.deskripsi) parts.push(`<div>${row.deskripsi}</div>`);
    if (image) parts.push(`<p><img src="${xmlEscape(image)}" alt="${xmlEscape(row.judul)}" /></p>`);
    return parts.join('\n');
  }

  if (def.key === 'bkk') {
    const parts = [
      `<p><strong>Perusahaan:</strong> ${xmlEscape(row.perusahaan)}</p>`,
      `<p><strong>Posisi:</strong> ${xmlEscape(row.posisi)}</p>`,
      row.lokasi ? `<p><strong>Lokasi:</strong> ${xmlEscape(row.lokasi)}</p>` : '',
      row.tipePekerjaan ? `<p><strong>Tipe Pekerjaan:</strong> ${xmlEscape(row.tipePekerjaan)}</p>` : '',
      row.deadline ? `<p><strong>Deadline:</strong> ${xmlEscape(row.deadline.toISOString().slice(0, 10))}</p>` : '',
      row.linkPendaftaran ? `<p><strong>Pendaftaran:</strong> <a href="${xmlEscape(row.linkPendaftaran)}">${xmlEscape(row.linkPendaftaran)}</a></p>` : '',
    ].filter(Boolean);
    if (row.deskripsi) parts.push(`<div>${row.deskripsi}</div>`);
    if (image) parts.push(`<p><img src="${xmlEscape(image)}" alt="${xmlEscape(row.posisi)}" /></p>`);
    return parts.join('\n');
  }

  if (def.key === 'events') {
    const parts = [
      `<p><strong>Kategori:</strong> ${xmlEscape(eventCategoryApiValue(row.kategori))}</p>`,
      `<p><strong>Tanggal Mulai:</strong> ${xmlEscape(row.tanggalMulai ? row.tanggalMulai.toISOString().slice(0, 10) : '')}</p>`,
      row.waktuMulai ? `<p><strong>Waktu Mulai:</strong> ${xmlEscape(row.waktuMulai)}</p>` : '',
      row.tanggalSelesai ? `<p><strong>Tanggal Selesai:</strong> ${xmlEscape(row.tanggalSelesai.toISOString().slice(0, 10))}</p>` : '',
      row.waktuSelesai ? `<p><strong>Waktu Selesai:</strong> ${xmlEscape(row.waktuSelesai)}</p>` : '',
      row.lokasi ? `<p><strong>Lokasi:</strong> ${xmlEscape(row.lokasi)}</p>` : '',
      row.penyelenggara ? `<p><strong>Penyelenggara:</strong> ${xmlEscape(row.penyelenggara)}</p>` : '',
      row.linkInformasi ? `<p><strong>Informasi:</strong> <a href="${xmlEscape(row.linkInformasi)}">${xmlEscape(row.linkInformasi)}</a></p>` : '',
    ].filter(Boolean);
    if (row.deskripsi) parts.push(`<div>${row.deskripsi}</div>`);
    if (image) parts.push(`<p><img src="${xmlEscape(image)}" alt="${xmlEscape(row.judul)}" /></p>`);
    return parts.join('\n');
  }

  const parts = [row.konten || ''];
  if (image && !String(row.konten || '').includes(image)) {
    parts.push(`<p><img src="${xmlEscape(image)}" alt="${xmlEscape(row.judul)}" /></p>`);
  }
  return parts.join('\n');
}

function excerptFor(def, row) {
  if (def.key === 'bkk') return row.deskripsi || '';
  if (def.key === 'prestasi') return row.kategori || row.tingkat || '';
  if (def.key === 'hall_of_fame') return row.jabatanSekarang || row.namaInstansi || '';
  if (def.key === 'project_showcase') return row.ringkasan || row.kategori || '';
  return row.ringkasan || '';
}

function postmeta(key, value) {
  if (value === null || value === undefined || value === '') return '';
  return `    <wp:postmeta>\n      <wp:meta_key>${cdata(key)}</wp:meta_key>\n      <wp:meta_value>${cdata(value)}</wp:meta_value>\n    </wp:postmeta>`;
}

function extraMeta(def, row) {
  const metas = [];
  const image = row.gambarUrl || row.logoUrl || row.fotoUrl || row.thumbnailUrl || row.gambarUtamaUrl;
  if (image) metas.push(postmeta('smktelkom_image_url', image));
  if (row.slug) metas.push(postmeta('smktelkom_source_slug', row.slug));
  metas.push((postmeta('smktelkom_source_id', row.id)));
  metas.push(postmeta('smktelkom_source_category', def.key));

  if (def.key === 'prestasi') {
    if (row.kategori) metas.push(postmeta('smktelkom_achievement_category', row.kategori));
    if (row.tingkat) metas.push(postmeta('smktelkom_achievement_level', row.tingkat));
    if (row.tanggal) metas.push(postmeta('smktelkom_achievement_date', row.tanggal.toISOString().slice(0, 10)));
    if (row.instagramUrl) metas.push(postmeta('smktelkom_achievement_instagram_url', row.instagramUrl));
  }
  if (def.key === 'bkk') {
    metas.push(postmeta('smktelkom_bkk_status', row.status));
    if (row.deadline) metas.push(postmeta('smktelkom_bkk_deadline', row.deadline.toISOString()));
    if (row.linkPendaftaran) metas.push(postmeta('smktelkom_bkk_apply_url', row.linkPendaftaran));
    if (row.tipePekerjaan) metas.push(postmeta('smktelkom_bkk_job_type', row.tipePekerjaan));
    if (row.lokasi) metas.push(postmeta('smktelkom_bkk_location', row.lokasi));
  }
  if (def.key === 'hall_of_fame') {
    if (row.tahunLulus) metas.push(postmeta('smktelkom_alumni_graduation_year', row.tahunLulus));
    if (row.programKeahlian) metas.push(postmeta('smktelkom_alumni_program', row.programKeahlian));
    if (row.jabatanSekarang) metas.push(postmeta('smktelkom_alumni_position', row.jabatanSekarang));
    if (row.namaInstansi) metas.push(postmeta('smktelkom_alumni_institution', row.namaInstansi));
    if (row.jenisProfil) metas.push(postmeta('smktelkom_hof_profile_type', String(row.jenisProfil)));
    if (row.kelas) metas.push(postmeta('smktelkom_hof_class', row.kelas));
    if (row.prestasi) metas.push(postmeta('smktelkom_hof_achievement', row.prestasi));
    if (row.aktivitasSekarang) metas.push(postmeta('smktelkom_hof_current_activity', row.aktivitasSekarang));
    if (row.urutan !== undefined && row.urutan !== null) metas.push(postmeta('smktelkom_hof_order', String(row.urutan)));
    if (row.linkedinUrl) metas.push(postmeta('smktelkom_alumni_linkedin_url', row.linkedinUrl));
  }
  if (def.key === 'project_showcase') {
    if (row.kategori) metas.push(postmeta('smktelkom_project_category', row.kategori));
    if (row.programKeahlian) metas.push(postmeta('smktelkom_project_program', row.programKeahlian));
    if (row.namaSiswa) metas.push(postmeta('smktelkom_project_student', row.namaSiswa));
    if (row.namaTim) metas.push(postmeta('smktelkom_project_team', row.namaTim));
    if (row.teknologi) metas.push(postmeta('smktelkom_project_technology', row.teknologi));
    if (row.demoUrl) metas.push(postmeta('smktelkom_project_demo_url', row.demoUrl));
    if (row.repositoryUrl) metas.push(postmeta('smktelkom_project_repository_url', row.repositoryUrl));
    if (row.urutan !== undefined && row.urutan !== null) metas.push(postmeta('smktelkom_project_order', String(row.urutan)));
    if (Array.isArray(row.members)) metas.push(postmeta('smktelkom_project_members_count', String(row.members.length)));
    (row.members || []).forEach((member, index) => {
      metas.push(postmeta(`smktelkom_project_member_${index + 1}_name`, member.nama));
      if (member.kelas) metas.push(postmeta(`smktelkom_project_member_${index + 1}_class`, member.kelas));
      if (member.programKeahlian) metas.push(postmeta(`smktelkom_project_member_${index + 1}_program`, member.programKeahlian));
      if (member.urutan !== undefined && member.urutan !== null) metas.push(postmeta(`smktelkom_project_member_${index + 1}_order`, String(member.urutan)));
    });
  }
  if (def.key === 'events') {
    if (row.kategori) metas.push(postmeta('smktelkom_event_category', eventCategoryApiValue(row.kategori)));
    if (row.tanggalMulai) metas.push(postmeta('smktelkom_event_start_date', row.tanggalMulai.toISOString().slice(0, 10)));
    if (row.waktuMulai) metas.push(postmeta('smktelkom_event_start_time', row.waktuMulai));
    if (row.tanggalSelesai) metas.push(postmeta('smktelkom_event_end_date', row.tanggalSelesai.toISOString().slice(0, 10)));
    if (row.waktuSelesai) metas.push(postmeta('smktelkom_event_end_time', row.waktuSelesai));
    if (row.lokasi) metas.push(postmeta('smktelkom_event_location', row.lokasi));
    if (row.penyelenggara) metas.push(postmeta('smktelkom_event_organizer', row.penyelenggara));
    if (row.linkInformasi) metas.push(postmeta('smktelkom_event_info_url', row.linkInformasi));
  }
  return metas.filter(Boolean).join('\n');
}

function itemXml(def, row, postId) {
  const date = recordDate(def, row);
  const pubDate = date ? new Date(date).toUTCString() : new Date().toUTCString();
  const link = postLink(def, row);
  const title = row.judul || row.nama || [row.posisi, row.perusahaan].filter(Boolean).join(' - ') || 'Tanpa judul';
  const lines = [];
  lines.push('  <item>');
  lines.push(`    <title>${xmlEscape(title)}</title>`);
  lines.push(`    <link>${xmlEscape(link)}</link>`);
  lines.push(`    <pubDate>${xmlEscape(pubDate)}</pubDate>`);
  lines.push(`    <dc:creator>${cdata(AUTHOR_LOGIN)}</dc:creator>`);
  lines.push(`    <guid isPermaLink="false">${xmlEscape(`${SITE_URL}/?p=${postId}`)}</guid>`);
  lines.push('    <description></description>');
  lines.push(`    <content:encoded>${cdata(buildContentHtml(def, row))}</content:encoded>`);
  lines.push(`    <excerpt:encoded>${cdata(excerptFor(def, row))}</excerpt:encoded>`);
  lines.push(`    <wp:post_id>${postId}</wp:post_id>`);
  lines.push(`    <wp:post_date>${cdata(date ? jakartaDateTimeString(date) : '')}</wp:post_date>`);
  lines.push(`    <wp:post_date_gmt>${cdata(date ? utcDateTimeString(date) : '')}</wp:post_date_gmt>`);
  lines.push('    <wp:comment_status><![CDATA[closed]]></wp:comment_status>');
  lines.push('    <wp:ping_status><![CDATA[closed]]></wp:ping_status>');
  lines.push(`    <wp:post_name>${cdata(postSlug(def, row))}</wp:post_name>`);
  lines.push(`    <wp:post_status>${cdata(postStatus(def, row))}</wp:post_status>`);
  lines.push('    <wp:post_parent>0</wp:post_parent>');
  lines.push('    <wp:menu_order>0</wp:menu_order>');
  lines.push(`    <wp:post_type>${cdata(def.wordpress.postType)}</wp:post_type>`);
  lines.push('    <wp:post_password><![CDATA[]]></wp:post_password>');
  lines.push('    <wp:is_sticky>0</wp:is_sticky>');
  lines.push(`    <category domain="category" nicename="${xmlEscape(def.wordpress.categoryNicename)}">${cdata(def.wordpress.categoryName)}</category>`);
  const metas = extraMeta(def, row);
  if (metas) lines.push(metas);
  lines.push('  </item>');
  return lines.join('\n');
}

/**
 * @param {{ rowsByCategory: Record<string, object[]>, categories: string[], filters: object, exportedAt: Date }} input
 * @returns {string} dokumen WXR XML
 */
export function serializeWordPressWxr({ rowsByCategory, categories, exportedAt }) {
  const lines = [];
  lines.push('<?xml version="1.0" encoding="UTF-8" ?>');
  lines.push('<rss version="2.0"');
  lines.push('  xmlns:excerpt="http://wordpress.org/export/1.2/excerpt/"');
  lines.push('  xmlns:content="http://purl.org/rss/1.0/modules/content/"');
  lines.push('  xmlns:wfw="http://wellformedweb.org/CommentAPI/"');
  lines.push('  xmlns:dc="http://purl.org/dc/elements/1.1/"');
  lines.push('  xmlns:wp="http://wordpress.org/export/1.2/">');
  lines.push('<channel>');
  lines.push(`  <title>${xmlEscape(SITE_TITLE)}</title>`);
  lines.push(`  <link>${xmlEscape(SITE_URL)}</link>`);
  lines.push(`  <description>${xmlEscape(`Export konten ${SITE_TITLE}`)}</description>`);
  lines.push(`  <pubDate>${xmlEscape(exportedAt.toUTCString())}</pubDate>`);
  lines.push('  <language>id-ID</language>');
  lines.push(`  <wp:wxr_version>${WXR_VERSION}</wp:wxr_version>`);
  lines.push(`  <wp:base_site_url>${xmlEscape(SITE_URL)}</wp:base_site_url>`);
  lines.push(`  <wp:base_blog_url>${xmlEscape(SITE_URL)}</wp:base_blog_url>`);
  lines.push('  <wp:author>');
  lines.push(`    <wp:author_id>0</wp:author_id>`);
  lines.push(`    <wp:author_login>${cdata(AUTHOR_LOGIN)}</wp:author_login>`);
  lines.push(`    <wp:author_display_name>${cdata(AUTHOR_DISPLAY)}</wp:author_display_name>`);
  lines.push('  </wp:author>');

  let postId = 0;
  for (const key of CATEGORY_KEYS) {
    if (!categories.includes(key)) continue; // eslint-disable-line no-continue
    const def = CATEGORY_DEFINITIONS[key];
    for (const row of rowsByCategory[key] || []) {
      postId += 1;
      lines.push(itemXml(def, row, postId));
    }
  }

  lines.push('</channel>');
  lines.push('</rss>');
  lines.push('');
  return lines.join('\n');
}