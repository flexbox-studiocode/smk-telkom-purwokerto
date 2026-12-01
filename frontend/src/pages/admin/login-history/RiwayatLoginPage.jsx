import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Eye,
  History,
  LoaderCircle,
  LogOut,
  Monitor,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
  Users,
} from 'lucide-react';
import Modal from '../../../components/dashboard/Modal';
import { useAuth } from '../../../context/AuthContext';
import {
  getLoginHistoryDetail,
  getLoginHistoryStats,
  listLoginHistory,
  revokeLoginHistory,
} from '../../../services/adminLoginHistoryService';
import { apiErrorMessage } from '../../../utils/apiError';
import {
  DEVICE_TYPE_LABEL,
  END_REASON_LABEL,
  browserLabel,
  deviceSummary,
  formatJakartaDateTime,
  osLabel,
  statusMeta,
} from '../../../utils/loginHistory';

const STATUS_OPTIONS = [
  { value: '', label: 'Semua status' },
  { value: 'active', label: 'Aktif' },
  { value: 'logged_out', label: 'Logout' },
  { value: 'expired', label: 'Kedaluwarsa' },
  { value: 'revoked', label: 'Dicabut' },
];
const DEVICE_OPTIONS = [
  { value: '', label: 'Semua perangkat' },
  { value: 'desktop', label: 'Desktop' },
  { value: 'mobile', label: 'Mobile' },
  { value: 'tablet', label: 'Tablet' },
  { value: 'unknown', label: 'Tidak diketahui' },
];
const SORT_OPTIONS = [
  { value: 'newest', label: 'Terbaru dulu' },
  { value: 'oldest', label: 'Terlama dulu' },
];

const inputClass = 'w-full rounded-xl border border-dark-200 bg-white px-3.5 py-2.5 text-sm text-dark-700 outline-none transition-[border-color,box-shadow] placeholder:text-dark-400 focus:border-primary focus:ring-2 focus:ring-primary/20';
const secondaryButton = 'inline-flex items-center justify-center gap-2 rounded-xl border border-dark-200 bg-white px-4 py-2.5 text-sm font-semibold text-dark-700 transition hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50';
const dangerButton = 'inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50';

const DeviceIcon = ({ type, className = 'h-4 w-4' }) => {
  if (type === 'mobile') return <Smartphone className={className} aria-hidden="true" />;
  if (type === 'tablet') return <Tablet className={className} aria-hidden="true" />;
  return <Monitor className={className} aria-hidden="true" />;
};

const StatusBadge = ({ status }) => {
  const meta = statusMeta(status);
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${meta.className}`}>
      {meta.label}
    </span>
  );
};

const StatCard = ({ icon: Icon, label, value, hint }) => (
  <div className="rounded-2xl border border-dark-100 bg-white p-4 shadow-card">
    <div className="flex items-center gap-2 text-dark-500">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-50 text-primary">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <p className="text-[11px] font-bold uppercase tracking-[0.08em]">{label}</p>
    </div>
    <p className="mt-3 font-heading text-2xl font-extrabold text-dark-900">{value}</p>
    {hint && <p className="mt-1 text-[11px] text-dark-500">{hint}</p>}
  </div>
);

const DetailRow = ({ label, value, mono = false }) => (
  <div className="flex items-start justify-between gap-4 border-b border-dark-100 py-2.5 last:border-0">
    <dt className="shrink-0 text-xs font-medium text-dark-500">{label}</dt>
    <dd className={`min-w-0 break-words text-right text-sm font-semibold text-dark-800 ${mono ? 'font-mono text-xs' : ''}`}>{value ?? '—'}</dd>
  </div>
);

// Bagian presentational dipisah supaya bisa diuji tanpa efek jaringan. Semua
// nilai datang dari backend; tidak ada markup HTML mentah yang dirender.
export const FilterBar = ({
  searchInput, setSearchInput, status, setStatus, deviceType, setDeviceType,
  userId, setUserId, startDate, setStartDate, endDate, setEndDate, sort, setSort,
  adminOptions = [], adaFilter, resetFilter, setPage,
}) => (
  <div className="mt-5 rounded-2xl border border-dark-100 bg-white p-4 shadow-card">
    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
      <label className="relative block md:col-span-2 lg:col-span-1">
        <span className="sr-only">Cari nama atau email admin</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-dark-400" aria-hidden="true" />
        <input type="search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Cari nama atau email admin..." className={`${inputClass} pl-10`} />
      </label>
      <label className="block">
        <span className="sr-only">Filter status</span>
        <select value={status} onChange={(event) => { setStatus(event.target.value); setPage?.(1); }} className={inputClass}>
          {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="sr-only">Filter perangkat</span>
        <select value={deviceType} onChange={(event) => { setDeviceType(event.target.value); setPage?.(1); }} className={inputClass}>
          {DEVICE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="sr-only">Filter admin</span>
        <select value={userId} onChange={(event) => { setUserId(event.target.value); setPage?.(1); }} className={inputClass}>
          <option value="">Semua admin</option>
          {adminOptions.map((option) => (
            <option key={option.id} value={option.id}>{option.name || option.email}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="sr-only">Dari tanggal</span>
        <input type="date" value={startDate} onChange={(event) => { setStartDate(event.target.value); setPage?.(1); }} aria-label="Dari tanggal" className={inputClass} />
      </label>
      <label className="block">
        <span className="sr-only">Sampai tanggal</span>
        <input type="date" value={endDate} onChange={(event) => { setEndDate(event.target.value); setPage?.(1); }} aria-label="Sampai tanggal" className={inputClass} />
      </label>
      <label className="block">
        <span className="sr-only">Urutan</span>
        <select value={sort} onChange={(event) => { setSort(event.target.value); setPage?.(1); }} className={inputClass}>
          {SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <div className="flex items-center">
        <button type="button" onClick={resetFilter} disabled={!adaFilter && sort === 'newest'} className={`${secondaryButton} w-full`}>
          <CalendarClock className="h-4 w-4" aria-hidden="true" />Atur ulang filter
        </button>
      </div>
    </div>
  </div>
);

export const ListBody = ({ items = [], loading, adaFilter, onDetail, onRevoke }) => (
  <div className="mt-5 overflow-hidden rounded-2xl border border-dark-100 bg-white shadow-card">
    {loading && !items.length ? (
      <div role="status" className="p-10 text-center text-sm text-dark-500">
        <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <span className="mt-3 block">Memuat riwayat login...</span>
      </div>
    ) : items.length === 0 ? (
      <div className="p-10 text-center">
        <History className="mx-auto h-8 w-8 text-dark-300" aria-hidden="true" />
        <p className="mt-3 text-sm font-semibold text-dark-700">Belum ada riwayat login yang cocok.</p>
        <p className="mt-1 text-xs text-dark-500">{adaFilter ? 'Ubah kata kunci atau filter yang dipakai.' : 'Riwayat akan muncul setelah admin login.'}</p>
      </div>
    ) : (
      <>
        {/* Desktop: tabel ringkas. */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-dark-100 bg-dark-50/70 text-[11px] uppercase tracking-wide text-dark-500">
                <th scope="col" className="px-4 py-3 font-semibold">Admin</th>
                <th scope="col" className="px-4 py-3 font-semibold">Perangkat</th>
                <th scope="col" className="px-4 py-3 font-semibold">Waktu login</th>
                <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id} className="border-b border-dark-100 last:border-0 hover:bg-dark-50/60">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-dark-900">{row.adminName || row.email}</p>
                    <p className="text-xs text-dark-500">{row.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 text-dark-700">
                      <DeviceIcon type={row.deviceType} className="h-4 w-4 text-dark-400" />
                      <span className="text-xs">{deviceSummary(row)}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-dark-600">{formatJakartaDateTime(row.loginAt)}</td>
                  <td className="px-4 py-3"><StatusBadge status={row.status} /></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button type="button" onClick={() => onDetail?.(row.id)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary-50">
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />Detail
                      </button>
                      {row.status === 'active' && (
                        <button type="button" onClick={() => onRevoke?.(row)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary-50">
                          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />Cabut
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile: kartu bertumpuk. */}
        <ul className="divide-y divide-dark-100 md:hidden">
          {items.map((row) => (
            <li key={row.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-dark-900">{row.adminName || row.email}</p>
                  <p className="truncate text-xs text-dark-500">{row.email}</p>
                </div>
                <StatusBadge status={row.status} />
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-dark-600">
                <DeviceIcon type={row.deviceType} className="h-4 w-4 text-dark-400" />
                <span>{deviceSummary(row)}</span>
              </div>
              <p className="mt-1 text-xs text-dark-500">{formatJakartaDateTime(row.loginAt)}</p>
              <div className="mt-3 flex items-center gap-2">
                <button type="button" onClick={() => onDetail?.(row.id)} className={`${secondaryButton} flex-1 py-2`}>
                  <Eye className="h-4 w-4" aria-hidden="true" />Detail
                </button>
                {row.status === 'active' && (
                  <button type="button" onClick={() => onRevoke?.(row)} className={`${secondaryButton} flex-1 py-2 text-primary`}>
                    <LogOut className="h-4 w-4" aria-hidden="true" />Cabut sesi
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </>
    )}
  </div>
);

export const DetailBody = ({ detail, detailLoading, detailError }) => {
  if (detailLoading) {
    return (
      <div role="status" className="py-8 text-center text-sm text-dark-500">
        <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <span className="mt-3 block">Memuat detail...</span>
      </div>
    );
  }
  if (detailError) {
    return <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{detailError}</div>;
  }
  if (!detail) return <p className="text-sm text-dark-500">Detail tidak tersedia.</p>;
  return (
    <>
      <dl>
        <DetailRow label="Nama admin" value={detail.adminName || '—'} />
        <DetailRow label="Email" value={detail.email} />
        <DetailRow label="Tipe perangkat" value={DEVICE_TYPE_LABEL[detail.deviceType] ?? DEVICE_TYPE_LABEL.unknown} />
        <DetailRow label="Nama perangkat" value={detail.deviceName} />
        <DetailRow label="Sistem operasi" value={osLabel(detail)} />
        <DetailRow label="Browser" value={browserLabel(detail)} />
        <DetailRow label="IP Address" value={detail.ipAddress || '—'} mono />
        <DetailRow label="User-Agent" value={detail.userAgent || '—'} mono />
        <DetailRow label="Waktu login" value={formatJakartaDateTime(detail.loginAt)} />
        <DetailRow label="Aktivitas terakhir" value={formatJakartaDateTime(detail.lastActivityAt)} />
        <DetailRow label="Waktu logout" value={formatJakartaDateTime(detail.logoutAt)} />
        <DetailRow label="Kedaluwarsa" value={formatJakartaDateTime(detail.expiresAt)} />
        <DetailRow label="Dicabut" value={formatJakartaDateTime(detail.revokedAt)} />
        <DetailRow label="Status sesi" value={<StatusBadge status={detail.status} />} />
        <DetailRow label="Alasan berakhir" value={END_REASON_LABEL[detail.endReason] ?? '—'} />
      </dl>
      <p className="mt-3 rounded-xl border border-dark-100 bg-dark-50 p-3 text-[11px] leading-relaxed text-dark-500">
        Aktivitas terakhir diperbarui berkala (maksimal tiap beberapa menit), jadi nilainya perkiraan terakhir yang tercatat. Waktu memakai zona Asia/Jakarta.
      </p>
    </>
  );
};

export const RevokeConfirmBody = ({ revokeTarget, revokeError, currentUserId }) => {
  if (!revokeTarget) return null;
  return (
    <div className="space-y-3 text-sm text-dark-700">
      <p>
        Sesi milik <strong className="font-semibold text-dark-900">{revokeTarget.adminName || revokeTarget.email}</strong> pada perangkat ini akan diakhiri. Riwayat login tetap tersimpan.
      </p>
      {revokeTarget.userId === currentUserId && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Anda mencabut sesi perangkat ini sendiri. Anda akan keluar dan harus login ulang.
        </div>
      )}
      {revokeError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">{revokeError}</p>}
    </div>
  );
};

export default function RiwayatLoginPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState('');

  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [deviceType, setDeviceType] = useState('');
  const [userId, setUserId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sort, setSort] = useState('newest');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [detail, setDetail] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const detailRequest = useRef(0);

  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState('');

  // Pencarian diberi jeda singkat agar setiap ketikan tidak memicu request.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadStats = useCallback(async () => {
    setStatsError('');
    try {
      setStats(await getLoginHistoryStats());
    } catch (err) {
      setStatsError(apiErrorMessage(err, 'Ringkasan riwayat login gagal dimuat.'));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadStats();
  }, [loadStats]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await listLoginHistory({ page, limit: 20, search, status, deviceType, userId, startDate, endDate, sort });
      setItems(Array.isArray(result.data) ? result.data : []);
      setPagination(result.pagination);
    } catch (err) {
      setError(apiErrorMessage(err, 'Riwayat login gagal dimuat. Coba muat ulang halaman.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, status, deviceType, userId, startDate, endDate, sort]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const muatUlang = async () => {
    setRefreshing(true);
    await Promise.all([load(), loadStats()]);
    setRefreshing(false);
  };

  const bukaDetail = async (id) => {
    const requestId = ++detailRequest.current;
    setDetailOpen(true);
    setDetail(null);
    setDetailError('');
    setDetailLoading(true);
    try {
      const data = await getLoginHistoryDetail(id);
      if (requestId === detailRequest.current) setDetail(data);
    } catch (err) {
      if (requestId === detailRequest.current) setDetailError(apiErrorMessage(err, 'Detail riwayat gagal dimuat.'));
    } finally {
      if (requestId === detailRequest.current) setDetailLoading(false);
    }
  };

  const tutupDetail = () => {
    detailRequest.current += 1;
    setDetailOpen(false);
    setDetail(null);
    setDetailError('');
    setDetailLoading(false);
  };

  const mintaCabut = (row) => {
    setRevokeError('');
    setRevokeTarget(row);
  };

  const tutupCabut = () => {
    if (revoking) return;
    setRevokeTarget(null);
    setRevokeError('');
  };

  const konfirmasiCabut = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    setRevokeError('');
    try {
      const result = await revokeLoginHistory(revokeTarget.id);
      const mencabutSesiSendiri = Boolean(result?.self) || revokeTarget.userId === user?.id;
      setRevokeTarget(null);
      if (mencabutSesiSendiri) {
        await signOut().catch(() => {});
        navigate('/login', { replace: true });
        return;
      }
      await muatUlang();
      tutupDetail();
    } catch (err) {
      setRevokeError(apiErrorMessage(err, 'Sesi gagal dicabut. Coba lagi.'));
      await muatUlang();
    } finally {
      setRevoking(false);
    }
  };

  const adminOptions = useMemo(() => stats?.adminOptions ?? [], [stats]);
  const totalPages = pagination?.pages ?? 0;
  const total = pagination?.total ?? 0;
  const ringkasHalaman = useMemo(() => {
    if (!total) return 'Belum ada data';
    const awal = (page - 1) * (pagination?.limit ?? 20) + 1;
    const akhir = Math.min(page * (pagination?.limit ?? 20), total);
    return `${awal}–${akhir} dari ${total} riwayat`;
  }, [page, pagination, total]);

  const adaFilter = Boolean(search || status || deviceType || userId || startDate || endDate);
  const resetFilter = () => {
    setSearchInput('');
    setSearch('');
    setStatus('');
    setDeviceType('');
    setUserId('');
    setStartDate('');
    setEndDate('');
    setSort('newest');
    setPage(1);
  };

  return (
    <section className="mx-auto max-w-6xl">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Panel Admin</p>
          <h1 className="mt-2 font-heading text-2xl font-extrabold text-dark-900 sm:text-3xl">Riwayat Login</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-dark-500">
            Pantau siapa yang login, perangkat yang dipakai, dan status sesinya. Waktu ditampilkan dalam WIB sampai detik. Data hanya dapat dilihat admin berwenang.
          </p>
        </div>
        <button type="button" onClick={() => void muatUlang()} disabled={refreshing} className={secondaryButton}>
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />Muat ulang
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={History} label="Login hari ini" value={stats ? stats.loginsToday : '—'} hint="Dihitung dari waktu server" />
        <StatCard icon={ShieldCheck} label="Sesi aktif" value={stats ? stats.activeSessions : '—'} hint="Belum kedaluwarsa" />
        <StatCard icon={Monitor} label="Perangkat tercatat" value={stats ? stats.devices : '—'} hint="Kombinasi OS, browser, perangkat" />
        <StatCard icon={Users} label="Admin pernah login" value={stats ? stats.admins : '—'} hint="Akun admin berbeda" />
      </div>
      {statsError && <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{statsError}</p>}

      <FilterBar
        searchInput={searchInput} setSearchInput={setSearchInput}
        status={status} setStatus={setStatus}
        deviceType={deviceType} setDeviceType={setDeviceType}
        userId={userId} setUserId={setUserId}
        startDate={startDate} setStartDate={setStartDate}
        endDate={endDate} setEndDate={setEndDate}
        sort={sort} setSort={setSort}
        adminOptions={adminOptions} adaFilter={adaFilter} resetFilter={resetFilter} setPage={setPage}
      />

      {error && <div role="alert" className="mt-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{error}</div>}

      <ListBody items={items} loading={loading} adaFilter={adaFilter} onDetail={bukaDetail} onRevoke={mintaCabut} />

      <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
        <p className="text-xs text-dark-500">{ringkasHalaman}</p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={loading || page <= 1} className={secondaryButton}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />Sebelumnya
          </button>
          <span className="min-w-16 text-center text-xs font-semibold text-dark-600">Halaman {page}{totalPages ? ` / ${totalPages}` : ''}</span>
          <button type="button" onClick={() => setPage((value) => value + 1)} disabled={loading || !totalPages || page >= totalPages} className={secondaryButton}>
            Berikutnya<ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p className="mt-5 flex items-start gap-2 rounded-xl border border-dark-100 bg-white p-4 text-xs leading-relaxed text-dark-600">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-green-700" aria-hidden="true" />
        Alamat IP dan User-Agent hanya ditampilkan pada detail. Informasi perangkat berasal dari User-Agent dan bisa dipalsukan, sehingga tidak dipakai sebagai faktor keamanan. Password, token, dan cookie tidak pernah disimpan atau ditampilkan di halaman ini.
      </p>

      <Modal terbuka={detailOpen} onTutup={tutupDetail} judul="Detail Riwayat Login" deskripsi={detail ? `${detail.adminName || detail.email} · ${detail.email}` : 'Memuat detail...'} busy={detailLoading} lebar="max-w-lg" labelTutup="Tutup detail riwayat login">
        <DetailBody detail={detail} detailLoading={detailLoading} detailError={detailError} />
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" onClick={tutupDetail} className={secondaryButton}>Tutup</button>
          {detail?.status === 'active' && (
            <button type="button" onClick={() => { tutupDetail(); mintaCabut(detail); }} className={dangerButton}>
              <LogOut className="h-4 w-4" aria-hidden="true" />Cabut Sesi
            </button>
          )}
        </div>
      </Modal>

      <Modal terbuka={Boolean(revokeTarget)} onTutup={tutupCabut} judul="Cabut sesi ini?" deskripsi={revokeTarget ? deviceSummary(revokeTarget) : ''} busy={revoking} lebar="max-w-md" labelTutup="Tutup konfirmasi pencabutan">
        <RevokeConfirmBody revokeTarget={revokeTarget} revokeError={revokeError} currentUserId={user?.id} />
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" onClick={tutupCabut} disabled={revoking} className={secondaryButton}>Batal</button>
          <button type="button" onClick={() => void konfirmasiCabut()} disabled={revoking} className={dangerButton}>
            {revoking ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <LogOut className="h-4 w-4" aria-hidden="true" />}
            {revoking ? 'Mencabut...' : 'Ya, cabut sesi'}
          </button>
        </div>
      </Modal>
    </section>
  );
}