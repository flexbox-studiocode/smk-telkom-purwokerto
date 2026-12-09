import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Bot,
  BriefcaseBusiness,
  CalendarDays,
  ClipboardCheck,
  Code,
  Download,
  FileText,
  Library,
  Megaphone,
  Newspaper,
  Plus,
  RefreshCw,
  Trophy,
} from 'lucide-react';
import { getDashboardStats } from '../../services/dashboardService';
import { useAppConfig } from '../../context/AppConfigContext';
import { useAuth } from '../../context/AuthContext';
import { apiErrorMessage } from '../../utils/apiError';

const formatTanggal = (value, options = {}) => {
  if (!value) return '-';
  const tanggal = new Date(value);
  if (Number.isNaN(tanggal.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', ...options }).format(tanggal);
};

const formatTanggalPanjang = (value) => formatTanggal(value, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

const STATUS_PPDB = {
  menunggu: { label: 'Menunggu', kelas: 'bg-orange-50 text-orange-600' },
  diproses: { label: 'Diproses', kelas: 'bg-blue-50 text-blue-600' },
  diterima: { label: 'Diterima', kelas: 'bg-green-50 text-green-600' },
  ditolak: { label: 'Ditolak', kelas: 'bg-primary-50 text-primary' },
};

// Angka nol dan "belum tersedia" dibedakan: kalau backend belum mengirim
// hitungannya, kartu menampilkan tanda hubung, bukan angka karangan.
const Angka = ({ value }) => (
  <span>{value === null || value === undefined ? <span className="text-dark-300">—</span> : value}</span>
);

const QUICK_ACTIONS = [
  { label: 'Tambah Berita', to: '/dashboard/berita?baru=1', icon: Newspaper, nada: 'bg-primary-50 text-primary' },
  { label: 'Tambah Pengumuman', to: '/dashboard/pengumuman?baru=1', icon: Megaphone, nada: 'bg-blue-50 text-blue-600' },
  { label: 'Tambah Prestasi', to: '/dashboard/prestasi?baru=1', icon: Trophy, nada: 'bg-purple-50 text-purple-600' },
  { label: 'Tambah Lowongan BKK', to: '/dashboard/bkk?baru=1', icon: BriefcaseBusiness, nada: 'bg-green-50 text-green-600' },
  { label: 'Tambah Event', to: '/dashboard/kalender?baru=1', icon: CalendarDays, nada: 'bg-orange-50 text-orange-600' },
  { label: 'Tambah Hall of Fame', to: '/dashboard/hall-of-fame?baru=1', icon: Award, nada: 'bg-purple-50 text-purple-600' },
  { label: 'Tambah Project Showcase', to: '/dashboard/project-showcase?baru=1', icon: Code, nada: 'bg-blue-50 text-blue-600' },
  { label: 'Import WordPress', to: '/dashboard/wordpress/import', icon: Download, nada: 'bg-dark-100 text-dark-700' },
];

const STAT_UTAMA = [
  { key: 'berita', label: 'Total Berita', to: '/dashboard/berita', icon: Newspaper, nada: 'bg-primary text-white' },
  { key: 'pengumuman', label: 'Total Pengumuman', to: '/dashboard/pengumuman', icon: Megaphone, nada: 'bg-blue-600 text-white' },
  { key: 'prestasi', label: 'Total Prestasi', to: '/dashboard/prestasi', icon: Trophy, nada: 'bg-purple-600 text-white' },
  { key: 'bkkAktif', label: 'BKK Aktif', to: '/dashboard/bkk', icon: BriefcaseBusiness, nada: 'bg-green-600 text-white' },
  { key: 'event', label: 'Calendar of Events', to: '/dashboard/kalender', icon: CalendarDays, nada: 'bg-orange-500 text-white' },
  { key: 'hallOfFame', label: 'Hall of Fame', to: '/dashboard/hall-of-fame', icon: Award, nada: 'bg-purple-600 text-white' },
  { key: 'studentProject', label: 'Project Showcase', to: '/dashboard/project-showcase', icon: Code, nada: 'bg-blue-600 text-white' },
  { key: 'wordpress', label: 'Konten WordPress', to: '/dashboard/wordpress/library', icon: Library, nada: 'bg-dark-700 text-white' },
];

const Card = ({ children, className = '' }) => (
  <div className={`rounded-2xl border border-dark-100 bg-white shadow-card ${className}`}>{children}</div>
);

const SectionTitle = ({ children, to, aksiLabel = 'Lihat semua' }) => (
  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
    <h2 className="font-heading text-base font-extrabold text-dark-900">{children}</h2>
    {to && (
      <Link to={to} className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline">
        {aksiLabel}
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    )}
  </div>
);

const DashboardHomePage = () => {
  const { spmbInternalEnabled } = useAppConfig();
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setStats(await getDashboardStats());
    } catch (cause) {
      setStats(null);
      setError(apiErrorMessage(cause, 'Ringkasan dashboard belum dapat dimuat.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Fetch awal menyinkronkan state halaman dengan data backend.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadStats();
  }, [loadStats]);

  const counts = stats?.counts ?? {};
  const drafts = stats?.drafts ?? {};
  const beritaTerbaru = stats?.beritaTerbaru ?? [];
  const pengumumanTerbaru = stats?.pengumumanTerbaru ?? [];
  const eventMendatang = stats?.eventMendatang ?? [];
  const ppdbTerbaru = stats?.ppdbTerbaru ?? [];

  const totalDraft = Object.values(drafts).reduce((total, value) => total + (value ?? 0), 0);
  const perluReview = (counts.wordpressPending ?? 0) + (counts.wordpressReady ?? 0);
  const namaAdmin = typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()
    ? user.user_metadata.full_name
    : user?.email || 'Administrator';

  return (
    <section>
      {/* ── Welcome header ── */}
      <Card className="mb-5 overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 bg-gradient-to-r from-primary to-primary-800 px-5 py-5 text-white sm:px-6">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[.08em] text-white/70">Dashboard Admin</p>
            <h1 className="mt-1 font-heading text-xl font-extrabold leading-tight sm:text-2xl">
              Selamat datang, {namaAdmin}
            </h1>
            <p className="mt-1 text-xs text-white/80">{formatTanggalPanjang(new Date())}</p>
            <p className="mt-2 max-w-xl text-xs leading-relaxed text-white/85">
              {loading
                ? 'Memuat ringkasan data terbaru dari server...'
                : error
                  ? 'Ringkasan data belum tersedia. Gunakan tombol muat ulang di bawah.'
                  : totalDraft > 0 || perluReview > 0
                    ? `${totalDraft} konten masih draft${perluReview > 0 ? ` dan ${perluReview} konten WordPress menunggu audit` : ''}.`
                    : 'Semua konten sudah dipublikasikan. Tidak ada antrean audit.'}
            </p>
          </div>
          <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadStats}
              disabled={loading}
              className="inline-flex min-h-9 items-center gap-2 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-white/25 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Muat ulang
            </button>
            {spmbInternalEnabled && (
              <Link to="/dashboard/spmb" className="inline-flex min-h-9 items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-primary transition-transform hover:-translate-y-0.5">
                Manajemen SPMB
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      </Card>

      {error && (
        <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary-200 bg-primary-50 px-5 py-4 text-xs text-primary-900">
          <span>{error}</span>
          <button type="button" onClick={loadStats} disabled={loading} className="rounded-lg bg-primary px-4 py-2 font-bold text-white hover:bg-primary-800 disabled:opacity-60">
            Coba lagi
          </button>
        </div>
      )}

      {/* ── Statistik website ── */}
      <div className="mb-6">
        <SectionTitle>Statistik Website</SectionTitle>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {STAT_UTAMA.map(({ key, label, to, icon: Icon, nada }) => (
            <Link
              key={key}
              to={to}
              className="group flex items-center gap-3 rounded-2xl border border-dark-100 bg-white px-4 py-4 shadow-card transition-shadow hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${nada}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold text-dark-500">{label}</span>
                <span className="block font-heading text-xl font-extrabold leading-tight text-dark-900">
                  {loading ? <span className="inline-block h-5 w-8 animate-pulse rounded bg-dark-100" /> : <Angka value={counts[key]} />}
                </span>
              </span>
            </Link>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
          <Link to="/dashboard/wordpress/audit" className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1.5 font-bold text-orange-700 hover:bg-orange-100">
            <ClipboardCheck className="h-3.5 w-3.5" /> Perlu review WordPress: <Angka value={counts.wordpressPending} />
          </Link>
          <Link to="/dashboard/wordpress/audit" className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1.5 font-bold text-blue-700 hover:bg-blue-100">
            <Library className="h-3.5 w-3.5" /> Siap diaudit: <Angka value={counts.wordpressReady} />
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-dark-100 px-3 py-1.5 font-bold text-dark-700">
            <FileText className="h-3.5 w-3.5" /> Konten draft: <Angka value={stats ? totalDraft : null} />
          </span>
        </div>
      </div>

      {/* ── Quick actions ── */}
      <div className="mb-6">
        <SectionTitle>Aksi Cepat</SectionTitle>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {QUICK_ACTIONS.map(({ label, to, icon: Icon, nada }) => (
            <Link
              key={label}
              to={to}
              className="flex min-h-11 items-center gap-2 rounded-xl border border-dark-100 bg-white px-3 py-2.5 text-[11px] font-bold text-dark-800 shadow-card transition-colors hover:border-primary hover:text-primary"
            >
              <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg ${nada}`}>
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="min-w-0 leading-tight">{label}</span>
            </Link>
          ))}
        </div>
      </div>

      {/* ── Content overview ── */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div>
          <SectionTitle to="/dashboard/berita">Berita Terbaru</SectionTitle>
          <Card className="divide-y divide-dark-100">
            {loading ? (
              <div className="space-y-3 p-4">{[0, 1, 2].map((i) => <div key={i} className="h-9 animate-pulse rounded-lg bg-dark-50" />)}</div>
            ) : beritaTerbaru.length === 0 ? (
              <p className="p-5 text-xs text-dark-500">Belum ada berita.</p>
            ) : beritaTerbaru.map((item) => (
              <Link key={item.id} to="/dashboard/berita" className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-dark-50/70">
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-dark-800">{item.judul}</span>
                  <span className="mt-0.5 block text-[10.67px] text-dark-500">{formatTanggal(item.created_at)}{item.penulis ? ` • ${item.penulis}` : ''}</span>
                </span>
                <span className={`flex-shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${item.status === 'published' ? 'bg-green-50 text-green-600' : 'bg-orange-50 text-orange-600'}`}>
                  {item.status === 'published' ? 'Terbit' : 'Draft'}
                </span>
              </Link>
            ))}
          </Card>
        </div>

        <div>
          <SectionTitle to="/dashboard/pengumuman">Pengumuman Terbaru</SectionTitle>
          <Card className="divide-y divide-dark-100">
            {loading ? (
              <div className="space-y-3 p-4">{[0, 1, 2].map((i) => <div key={i} className="h-9 animate-pulse rounded-lg bg-dark-50" />)}</div>
            ) : pengumumanTerbaru.length === 0 ? (
              <p className="p-5 text-xs text-dark-500">Belum ada pengumuman.</p>
            ) : pengumumanTerbaru.map((item) => (
              <Link key={item.id} to="/dashboard/pengumuman" className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-dark-50/70">
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-dark-800">{item.judul}</span>
                  <span className="mt-0.5 block text-[10.67px] text-dark-500">{formatTanggal(item.created_at)}</span>
                </span>
                <span className={`flex-shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${item.status === 'published' ? 'bg-green-50 text-green-600' : 'bg-orange-50 text-orange-600'}`}>
                  {item.status === 'published' ? 'Terbit' : 'Draft'}
                </span>
              </Link>
            ))}
          </Card>
        </div>

        <div>
          <SectionTitle to="/dashboard/kalender">Event Mendatang</SectionTitle>
          <Card className="divide-y divide-dark-100">
            {loading ? (
              <div className="space-y-3 p-4">{[0, 1, 2].map((i) => <div key={i} className="h-9 animate-pulse rounded-lg bg-dark-50" />)}</div>
            ) : eventMendatang.length === 0 ? (
              <p className="p-5 text-xs text-dark-500">Belum ada event mendatang yang sudah dipublikasikan.</p>
            ) : eventMendatang.map((item) => (
              <Link key={item.id} to="/dashboard/kalender" className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-dark-50/70">
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-dark-800">{item.judul}</span>
                  <span className="mt-0.5 block text-[10.67px] text-dark-500">{formatTanggal(item.tanggal)}{item.lokasi ? ` • ${item.lokasi}` : ''}</span>
                </span>
                <span className="flex-shrink-0 rounded-full bg-dark-100 px-2.5 py-1 text-[10px] font-bold text-dark-600">{item.kategori}</span>
              </Link>
            ))}
          </Card>
        </div>

        <div>
          <SectionTitle>Akses Cepat Sistem</SectionTitle>
          <Card className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2">
            {[
              { label: 'Pustaka Konten WordPress', to: '/dashboard/wordpress/library', icon: Library },
              { label: 'Audit Konten', to: '/dashboard/wordpress/audit', icon: ClipboardCheck },
              { label: 'Export Konten', to: '/dashboard/export-konten', icon: Download },
              { label: 'Pengaturan AI', to: '/dashboard/pengaturan-ai', icon: Bot },
              { label: 'Riwayat Login', to: '/dashboard/riwayat-login', icon: FileText },
              { label: 'Data Pengguna NEXA', to: '/dashboard/data-pengguna-nexa', icon: Award },
            ].map(({ label, to, icon: Icon }) => (
              <Link key={to} to={to} className="flex min-h-10 items-center gap-2 rounded-xl px-3 py-2 text-[11px] font-semibold text-dark-700 transition-colors hover:bg-primary-50 hover:text-primary">
                <Icon className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
                {label}
              </Link>
            ))}
          </Card>
        </div>
      </div>

      {/* ── Ringkasan SPMB (hanya saat portal internal aktif) ── */}
      {spmbInternalEnabled && (
        <div className="mt-6">
          <SectionTitle to="/dashboard/spmb">Pendaftar SPMB Terbaru</SectionTitle>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[42rem] border-collapse text-left">
                <thead>
                  <tr className="bg-dark-50">
                    <th scope="col" className="px-4 py-3 text-[11px] font-bold text-dark-600">Nama</th>
                    <th scope="col" className="px-4 py-3 text-[11px] font-bold text-dark-600">Asal Sekolah</th>
                    <th scope="col" className="px-4 py-3 text-[11px] font-bold text-dark-600">Jurusan</th>
                    <th scope="col" className="px-4 py-3 text-[11px] font-bold text-dark-600">Status</th>
                    <th scope="col" className="px-4 py-3 text-[11px] font-bold text-dark-600">Tanggal</th>
                  </tr>
                </thead>
                <tbody>
                  {ppdbTerbaru.length === 0 && (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-xs text-dark-500">Belum ada pendaftar.</td></tr>
                  )}
                  {ppdbTerbaru.slice(0, 5).map((row) => {
                    const status = STATUS_PPDB[row.status] ?? { label: row.status, kelas: 'bg-dark-100 text-dark-600' };
                    return (
                      <tr key={row.id} className="border-b border-dark-100 last:border-b-0">
                        <td className="px-4 py-3 text-xs font-semibold text-dark-800">{row.nama_lengkap}</td>
                        <td className="px-4 py-3 text-xs text-dark-700">{row.asal_sekolah || '-'}</td>
                        <td className="px-4 py-3 text-xs text-dark-700">{row.pilihan_jurusan || '-'}</td>
                        <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${status.kelas}`}>{status.label}</span></td>
                        <td className="px-4 py-3 text-xs text-dark-600">{formatTanggal(row.created_at)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      <p className="mt-6 flex items-center gap-1.5 text-[10.67px] text-dark-400">
        <Plus className="h-3 w-3" aria-hidden="true" />
        Semua angka di halaman ini dibaca langsung dari database melalui API admin.
      </p>
    </section>
  );
};

export default DashboardHomePage;
