import { api } from './apiClient';

// Statistik dashboard diambil dari satu endpoint agregasi (GET /api/admin/dashboard)
// supaya halaman tidak perlu menembak belasan request sekaligus.
//
// Penting: TIDAK ada angka cadangan/hardcoded. Bila backend belum mengirim sebuah
// hitungan, field tersebut bernilai null dan UI menampilkan status "tidak tersedia".
const num = (value) => (Number.isFinite(value) ? value : null);

export async function getDashboardStats() {
  const dashboard = await api.get('/api/admin/dashboard');
  const counts = dashboard?.counts ?? {};
  const drafts = counts.drafts ?? {};

  return {
    counts: {
      berita: num(counts.berita),
      pengumuman: num(counts.pengumuman),
      prestasi: num(counts.prestasi),
      bkk: num(counts.bkk),
      bkkAktif: num(counts.bkkAktif),
      ppdb: num(counts.ppdb),
      event: num(counts.event),
      hallOfFame: num(counts.hallOfFame),
      studentProject: num(counts.studentProject),
      wordpress: num(counts.wordpress),
      wordpressPending: num(counts.wordpressPending),
      wordpressReady: num(counts.wordpressReady),
    },
    drafts: {
      berita: num(drafts.berita),
      pengumuman: num(drafts.pengumuman),
      prestasi: num(drafts.prestasi),
      event: num(drafts.event),
      hallOfFame: num(drafts.hallOfFame),
      studentProject: num(drafts.studentProject),
    },
    beritaTerbaru: (dashboard?.recentBerita ?? []).map((row) => ({
      id: row.id,
      judul: row.judul,
      penulis: row.penulis,
      status: row.status,
      created_at: row.createdAt,
    })),
    pengumumanTerbaru: (dashboard?.recentPengumuman ?? []).map((row) => ({
      id: row.id,
      judul: row.judul,
      status: row.status,
      created_at: row.createdAt,
    })),
    eventMendatang: (dashboard?.upcomingEvents ?? []).map((row) => ({
      id: row.id,
      judul: row.judul,
      kategori: row.kategori,
      tanggal: row.tanggalMulai,
      lokasi: row.lokasi,
    })),
    ppdbTerbaru: (dashboard?.recentPpdb ?? []).map((row) => ({
      id: row.id,
      nama_lengkap: row.namaLengkap,
      asal_sekolah: row.asalSekolah,
      pilihan_jurusan: row.pilihanJurusan,
      status: row.status,
      created_at: row.createdAt,
    })),
  };
}

// Pencarian lintas konten untuk header dashboard. Backend membatasi jumlah hasil
// per kategori, jadi browser tidak pernah mengunduh seluruh isi CMS.
export async function searchDashboard(q) {
  const response = await api.get(`/api/admin/search?q=${encodeURIComponent(q)}`);
  return Array.isArray(response?.data) ? response.data : [];
}
