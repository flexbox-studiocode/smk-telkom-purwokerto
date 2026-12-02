// Pemetaan allowlist untuk export konten CMS.
//
// SEMUA nama model, tabel, kolom, dan field berasal dari berkas ini. Frontend
// hanya boleh mengirim kunci kategori (`prestasi`, `bkk`, `berita`, `pengumuman`,
// `events`) dan opsi filter yang sudah divalidasi Zod. Tidak ada nama
// tabel/kolom mentah dari klien yang pernah menyentuh Prisma atau serializer SQL.
//
// `field` adalah nama properti Prisma Client, `column` adalah nama kolom
// database (hasil @map di schema.prisma), dan `type` menentukan cara nilai
// diserialisasi ke SQL.

// Urutan ini menentukan urutan kartu di UI dan urutan blok pada berkas export.
export const CATEGORY_KEYS = ['prestasi', 'bkk', 'berita', 'pengumuman', 'events', 'hall_of_fame', 'project_showcase'];

const datetime = (field, column) => ({ field, column, type: 'datetime' });
const date = (field, column) => ({ field, column, type: 'date' });
const text = (field, column = field) => ({ field, column, type: 'string' });

export const CATEGORY_DEFINITIONS = {
  prestasi: {
    key: 'prestasi',
    label: 'Prestasi',
    model: 'prestasi',
    table: 'prestasi',
    // Model Prestasi memakai ContentStatus (draft/published), sama seperti berita.
    statusFilterable: true,
    // `tanggal` adalah tanggal prestasi dan nullable; record tanpa tanggal
    // memakai created_at sebagai fallback saat filter tanggal aktif.
    datePolicy: { primary: 'tanggal', fallback: 'createdAt' },
    orderBy: { tanggal: 'desc' },
    markdownDir: 'prestasi',
    wordpress: { postType: 'post', categoryName: 'Prestasi', categoryNicename: 'prestasi' },
    // Field mengikuti model Prestasi di backend/prisma/schema.prisma. Model ini
    // tidak memiliki kolom ringkasan/konten; isi utamanya ada di `deskripsi`.
    fields: [
      { field: 'id', column: 'id', type: 'id' },
      text('judul'),
      text('slug'),
      text('kategori'),
      text('deskripsi'),
      text('tingkat'),
      text('instagramUrl', 'instagram_url'),
      text('gambarUrl', 'gambar_url'),
      datetime('tanggal', 'tanggal'),
      { field: 'status', column: 'status', type: 'enum' },
      datetime('createdAt', 'created_at'),
      datetime('updatedAt', 'updated_at'),
    ],
  },
  berita: {
    key: 'berita',
    label: 'Berita',
    model: 'berita',
    table: 'berita',
    // Status konten draft/published memang ada di model ini.
    statusFilterable: true,
    // Berita tidak punya kolom tanggal terbit tersendiri; tanggal konten yang
    // paling tepat adalah created_at.
    datePolicy: { primary: 'createdAt', fallback: null },
    orderBy: { createdAt: 'desc' },
    markdownDir: 'berita',
    wordpress: { postType: 'post', categoryName: 'Berita', categoryNicename: 'berita' },
    fields: [
      { field: 'id', column: 'id', type: 'id' },
      text('judul'),
      text('slug'),
      text('ringkasan'),
      text('konten'),
      text('gambarUrl', 'gambar_url'),
      text('penulis'),
      { field: 'status', column: 'status', type: 'enum' },
      datetime('createdAt', 'created_at'),
      datetime('updatedAt', 'updated_at'),
    ],
  },
  pengumuman: {
    key: 'pengumuman',
    label: 'Pengumuman',
    model: 'pengumuman',
    table: 'pengumuman',
    statusFilterable: true,
    // `tanggal` adalah tanggal pengumuman. Nullable, jadi record tanpa tanggal
    // memakai created_at sebagai fallback saat filter tanggal aktif.
    datePolicy: { primary: 'tanggal', fallback: 'createdAt' },
    orderBy: { createdAt: 'desc' },
    markdownDir: 'pengumuman',
    wordpress: { postType: 'post', categoryName: 'Pengumuman', categoryNicename: 'pengumuman' },
    fields: [
      { field: 'id', column: 'id', type: 'id' },
      text('judul'),
      text('slug'),
      text('ringkasan'),
      text('konten'),
      text('gambarUrl', 'gambar_url'),
      { field: 'status', column: 'status', type: 'enum' },
      datetime('tanggal', 'tanggal'),
      datetime('createdAt', 'created_at'),
      datetime('updatedAt', 'updated_at'),
    ],
  },
  bkk: {
    key: 'bkk',
    label: 'BKK',
    model: 'bkk',
    table: 'bkk',
    // Kolom `status` BKK memakai enum BkkStatus (aktif/ditutup), bukan
    // ContentStatus (draft/published). Karena itu filter status draft/published
    // tidak dipaksakan pada kategori ini.
    statusFilterable: false,
    // Deadline lowongan; fallback created_at bila deadline kosong.
    datePolicy: { primary: 'deadline', fallback: 'createdAt' },
    orderBy: { createdAt: 'desc' },
    markdownDir: 'bkk',
    wordpress: { postType: 'post', categoryName: 'BKK', categoryNicename: 'bkk' },
    fields: [
      { field: 'id', column: 'id', type: 'id' },
      text('perusahaan'),
      text('posisi'),
      text('deskripsi'),
      text('lokasi'),
      text('tipePekerjaan', 'tipe_pekerjaan'),
      datetime('deadline', 'deadline'),
      { field: 'status', column: 'status', type: 'enum' },
      text('linkPendaftaran', 'link_pendaftaran'),
      text('logoUrl', 'logo_url'),
      datetime('createdAt', 'created_at'),
      datetime('updatedAt', 'updated_at'),
    ],
  },
  events: {
    key: 'events',
    label: 'Calendar of Events',
    model: 'event',
    table: 'events',
    statusFilterable: true,
    // Event punya tanggal mulai (wajib) dan tanggal selesai (opsional). Filter
    // tanggal memakai irisan rentang: event ikut bila rentangnya beririsan
    // dengan [tanggal_mulai, tanggal_selesai ?? tanggal_mulai].
    datePolicy: { primary: 'tanggalMulai', rangeEnd: 'tanggalSelesai', fallback: null },
    orderBy: { tanggalMulai: 'asc' },
    markdownDir: 'events',
    wordpress: { postType: 'post', categoryName: 'Calendar of Events', categoryNicename: 'calendar-of-events' },
    fields: [
      { field: 'id', column: 'id', type: 'id' },
      text('judul'),
      text('ringkasan'),
      text('deskripsi'),
      { field: 'kategori', column: 'kategori', type: 'enum' },
      date('tanggalMulai', 'tanggal_mulai'),
      text('waktuMulai', 'waktu_mulai'),
      date('tanggalSelesai', 'tanggal_selesai'),
      text('waktuSelesai', 'waktu_selesai'),
      text('lokasi'),
      text('penyelenggara'),
      text('gambarUrl', 'gambar_url'),
      text('linkInformasi', 'link_informasi'),
      { field: 'status', column: 'status', type: 'enum' },
      datetime('createdAt', 'created_at'),
      datetime('updatedAt', 'updated_at'),
    ],
  },
  hall_of_fame: {
    key: 'hall_of_fame',
    label: 'Hall of Fame',
    model: 'hallOfFame',
    table: 'hall_of_fame',
    statusFilterable: true,
    datePolicy: { primary: 'createdAt', fallback: null },
    orderBy: [{ urutan: 'asc' }, { nama: 'asc' }],
    markdownDir: 'hall-of-fame',
    wordpress: { postType: 'post', categoryName: 'Hall of Fame', categoryNicename: 'hall-of-fame' },
    fields: [
      { field: 'id', column: 'id', type: 'id' },
      text('nama'), text('slug'), { field: 'jenisProfil', column: 'jenis_profil', type: 'enum' }, text('fotoUrl', 'foto_url'),
      text('kelas'), text('prestasi'), text('aktivitasSekarang', 'aktivitas_sekarang'),
      { field: 'tahunLulus', column: 'tahun_lulus', type: 'int' },
      text('programKeahlian', 'program_keahlian'), text('jabatanSekarang', 'jabatan_sekarang'),
      text('namaInstansi', 'nama_instansi'), text('logoInstansiUrl', 'logo_instansi_url'),
      text('deskripsi'), text('linkedinUrl', 'linkedin_url'),
      { field: 'urutan', column: 'urutan', type: 'int' },
      { field: 'status', column: 'status', type: 'enum' },
      datetime('createdAt', 'created_at'), datetime('updatedAt', 'updated_at'),
    ],
  },
  project_showcase: {
    key: 'project_showcase',
    label: 'Project Showcase Siswa',
    model: 'studentProject',
    table: 'student_projects',
    statusFilterable: true,
    datePolicy: { primary: 'tanggal', fallback: 'createdAt' },
    orderBy: [{ urutan: 'asc' }, { tanggal: 'desc' }, { createdAt: 'desc' }],
    markdownDir: 'project-showcase',
    wordpress: { postType: 'post', categoryName: 'Project Showcase Siswa', categoryNicename: 'project-showcase-siswa' },
    fields: [
      { field: 'id', column: 'id', type: 'id' },
      text('judul'), text('slug'), text('thumbnailUrl', 'thumbnail_url'), text('gambarUtamaUrl', 'gambar_utama_url'),
      text('ringkasan'), text('deskripsi'), text('namaSiswa', 'nama_siswa'), text('namaTim', 'nama_tim'), text('kelas'),
      text('programKeahlian', 'program_keahlian'), text('kategori'), text('teknologi'), text('demoUrl', 'demo_url'), text('repositoryUrl', 'repository_url'),
      datetime('tanggal', 'tanggal'), { field: 'urutan', column: 'urutan', type: 'int' },
      { field: 'status', column: 'status', type: 'enum' }, datetime('createdAt', 'created_at'), datetime('updatedAt', 'updated_at'),
    ],
    // Relasi anggota tim: diekspor terpisah lalu ditempelkan ke record induk.
    // `relations[].select` membatasi kolom yang terbaca dari tabel relasi.
    relations: [{
      field: 'members',
      table: 'student_project_members',
      orderBy: [{ urutan: 'asc' }, { nama: 'asc' }],
      select: { id: true, nama: true, kelas: true, programKeahlian: true, urutan: true, createdAt: true, updatedAt: true },
    }],
  },
};

// Prisma `select` eksplisit: hanya field yang tercantum diekspor. Ini mencegah
// kolom baru yang sensitif ikut terbawa tanpa sengaja di masa depan.
export function selectFor(def) {
  const select = Object.fromEntries(def.fields.map(({ field }) => [field, true]));
  // Relasi (mis. anggota tim proyek) ikut dipilih dengan urutan stabil agar
  // serializer dapat menempelkannya ke record induk.
  for (const relation of def.relations || []) {
    select[relation.field] = { orderBy: relation.orderBy, select: relation.select };
  }
  return select;
}

export function fieldsFor(categoryKey) {
  return CATEGORY_DEFINITIONS[categoryKey].fields;
}

// Enum kategori Event di Prisma memakai identifier underscore (`awal_pkl`),
// sedangkan nilai kolom database memakai hyphen (`awal-pkl`). SQL export harus
// memakai nilai database; JSON/WXR memakai bentuk API (hyphen) yang identik.
export function eventCategoryDbValue(value) {
  if (value === undefined || value === null) return value;
  return String(value).replace(/_/g, '-');
}

// Nilai enum kategori Event untuk JSON/WXR (kontrak API memakai hyphen).
export function eventCategoryApiValue(value) {
  return eventCategoryDbValue(value);
}

// Label kategori konten (untuk metadata, mis. taksonomi WXR). Untuk kategori
// prestasi, `kategori` juga berupa teks bebas, jadi helper ini hanya dipakai
// bila pemanggil memang membutuhkan label taksonomi.
export function categoryNicename(key) {
  return CATEGORY_DEFINITIONS[key]?.wordpress?.categoryNicename ?? key;
}

// Field `kategori` hanya berupa enum pada model Event. Pada model Prestasi,
// `kategori` adalah teks bebas (mis. "Web Technology"), jadi tidak boleh
// dinormalisasi seperti enum Event.
export function isEventCategoryField(def, spec) {
  return def.key === 'events' && spec.field === 'kategori';
}

export function getCategoryDefinition(key) {
  return CATEGORY_DEFINITIONS[key] || null;
}