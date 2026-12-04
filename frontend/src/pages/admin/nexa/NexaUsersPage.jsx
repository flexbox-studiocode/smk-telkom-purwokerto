import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, LoaderCircle, RefreshCw, Search, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import Modal from '../../../components/dashboard/Modal';
import StatusToast from '../../../components/dashboard/StatusToast';
import { deleteNexaUser, getNexaUser, listNexaUsers } from '../../../services/nexaUserService';
import { apiErrorMessage } from '../../../utils/apiError';

const KATEGORI_LABEL = { sekolah: 'Sekolah', instansi: 'Instansi' };
const KATEGORI_OPTIONS = [
  { value: '', label: 'Semua kategori' },
  { value: 'sekolah', label: 'Sekolah' },
  { value: 'instansi', label: 'Instansi' },
];

const formatTanggal = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatTanggalWaktu = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const inputClass = 'w-full rounded-xl border border-dark-200 bg-white px-3.5 py-2.5 text-sm text-dark-700 outline-none transition-[border-color,box-shadow] placeholder:text-dark-400 focus:border-primary focus:ring-2 focus:ring-primary/20';
const secondaryButton = 'inline-flex items-center justify-center gap-2 rounded-xl border border-dark-200 bg-white px-4 py-2.5 text-sm font-semibold text-dark-700 transition hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50';
const primaryButton = 'inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50';

const RetentionBadge = ({ status }) => (
  status === 'active'
    ? <span className="inline-flex items-center rounded-full bg-green-50 px-2.5 py-1 text-[11px] font-semibold text-green-700">Aktif</span>
    : <span className="inline-flex items-center rounded-full bg-dark-100 px-2.5 py-1 text-[11px] font-semibold text-dark-600">Kedaluwarsa</span>
);

const DetailRow = ({ label, value }) => (
  <div className="flex items-start justify-between gap-4 border-b border-dark-100 py-2.5 last:border-0">
    <dt className="shrink-0 text-xs font-medium text-dark-500">{label}</dt>
    <dd className="min-w-0 break-words text-right text-sm font-semibold text-dark-800">{value ?? '—'}</dd>
  </div>
);

export default function NexaUsersPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [detail, setDetail] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const detailRequest = useRef(0);

  // Penghapusan profil: konfirmasi modal (bukan confirm()) lalu muat ulang daftar.
  const [hapusTarget, setHapusTarget] = useState(null);
  const [hapusBusy, setHapusBusy] = useState(false);
  const [hapusError, setHapusError] = useState('');
  const [toast, setToast] = useState(null);

  // Pencarian diberi jeda singkat agar setiap ketikan tidak memicu request.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await listNexaUsers({ page, limit: 20, search, category });
      setItems(Array.isArray(result.data) ? result.data : []);
      setPagination(result.pagination);
    } catch (err) {
      setError(apiErrorMessage(err, 'Data pengguna NEXA gagal dimuat. Coba muat ulang halaman.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, category]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const bukaDetail = async (id) => {
    const requestId = ++detailRequest.current;
    setDetailOpen(true);
    setDetail(null);
    setDetailError('');
    setDetailLoading(true);
    try {
      const data = await getNexaUser(id);
      if (requestId === detailRequest.current) setDetail(data);
    } catch (err) {
      if (requestId === detailRequest.current) setDetailError(apiErrorMessage(err, 'Detail pengguna gagal dimuat.'));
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

  const mintaHapus = (row) => {
    setHapusTarget(row);
    setHapusError('');
  };

  const tutupHapus = () => {
    if (hapusBusy) return;
    setHapusTarget(null);
    setHapusError('');
  };

  const konfirmasiHapus = async () => {
    if (!hapusTarget || hapusBusy) return;
    setHapusBusy(true);
    setHapusError('');
    try {
      const result = await deleteNexaUser(hapusTarget.id);
      setToast({ type: 'success', title: 'Pengguna dihapus', message: `${hapusTarget.fullName} dihapus beserta ${result?.sessions ?? 0} sesi aktif. Pengguna harus mendaftar ulang untuk memakai NEXA.` });
      setHapusTarget(null);
      // Halaman terakhir bisa kosong setelah penghapusan: mundur satu halaman.
      if (items.length === 1 && page > 1) setPage((value) => value - 1);
      else await load();
    } catch (err) {
      setHapusError(apiErrorMessage(err, 'Pengguna gagal dihapus. Coba lagi.'));
    } finally {
      setHapusBusy(false);
    }
  };

  const totalPages = pagination?.pages ?? 0;
  const total = pagination?.total ?? 0;
  const ringkasHalaman = useMemo(() => {
    if (!total) return 'Belum ada data';
    const awal = (page - 1) * (pagination?.limit ?? 20) + 1;
    const akhir = Math.min(page * (pagination?.limit ?? 20), total);
    return `${awal}–${akhir} dari ${total} pengguna`;
  }, [page, pagination, total]);

  return (
    <section className="mx-auto max-w-6xl">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Panel Admin</p>
          <h1 className="mt-2 font-heading text-2xl font-extrabold text-dark-900 sm:text-3xl">Data Pengguna NEXA</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-dark-500">Daftar pengguna yang mengisi formulir sebelum memakai NEXA. Data diurutkan dari yang terbaru dan hanya dapat dilihat admin berwenang.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className={secondaryButton}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />Muat ulang
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <label className="relative block">
          <span className="sr-only">Cari nama pengguna</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-dark-400" aria-hidden="true" />
          <input type="search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Cari nama lengkap..." className={`${inputClass} pl-10`} />
        </label>
        <label className="block">
          <span className="sr-only">Filter kategori</span>
          <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} className={inputClass}>
            {KATEGORI_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      </div>

      {error && <div role="alert" className="mt-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{error}</div>}

      <div className="mt-5 overflow-hidden rounded-2xl border border-dark-100 bg-white shadow-card">
        {loading && !items.length ? (
          <div role="status" className="p-10 text-center text-sm text-dark-500">
            <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-primary" aria-hidden="true" />
            <span className="mt-3 block">Memuat data pengguna...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center">
            <UserRound className="mx-auto h-8 w-8 text-dark-300" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-dark-700">Belum ada pengguna yang cocok.</p>
            <p className="mt-1 text-xs text-dark-500">Ubah kata kunci atau filter kategori.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-dark-100 bg-dark-50/70 text-[11px] uppercase tracking-wide text-dark-500">
                  <th scope="col" className="px-4 py-3 font-semibold">Nama</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Kategori</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Usia</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Sekolah / Instansi</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Dibuat</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Retensi</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr key={row.id} className="border-b border-dark-100 last:border-0 hover:bg-dark-50/60">
                    <td className="px-4 py-3 font-semibold text-dark-900">{row.fullName}</td>
                    <td className="px-4 py-3 text-dark-700">{KATEGORI_LABEL[row.category] ?? row.category}</td>
                    <td className="px-4 py-3 text-dark-700">{row.age}</td>
                    <td className="px-4 py-3 text-dark-600">{row.organization || '—'}</td>
                    <td className="px-4 py-3 text-dark-600">{formatTanggal(row.createdAt)}</td>
                    <td className="px-4 py-3"><RetentionBadge status={row.retentionStatus} /></td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => void bukaDetail(row.id)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary-50">Detail</button>
                        <button type="button" onClick={() => mintaHapus(row)} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary-50">
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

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
        Nomor HP hanya ditampilkan pada detail pengguna. Token sesi dan kunci API tidak pernah disimpan atau ditampilkan di halaman ini. Data yang lewat masa retensi ditandai kedaluwarsa agar dapat ditinjau.
      </p>

      <Modal terbuka={detailOpen} onTutup={tutupDetail} judul="Detail Pengguna NEXA" deskripsi={detail ? detail.fullName : 'Memuat detail...'} busy={detailLoading} lebar="max-w-md" labelTutup="Tutup detail pengguna">
        {detailLoading ? (
          <div role="status" className="py-8 text-center text-sm text-dark-500">
            <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-primary" aria-hidden="true" />
            <span className="mt-3 block">Memuat detail...</span>
          </div>
        ) : detailError ? (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{detailError}</div>
        ) : detail ? (
          <dl>
            <DetailRow label="Nama lengkap" value={detail.fullName} />
            <DetailRow label="Nomor HP" value={detail.phone} />
            <DetailRow label="Usia" value={detail.age} />
            <DetailRow label="Kategori" value={KATEGORI_LABEL[detail.category] ?? detail.category} />
            <DetailRow label="Sekolah / Instansi" value={detail.organization} />
            <DetailRow label="Persetujuan" value={formatTanggalWaktu(detail.consentAt)} />
            <DetailRow label="Versi kebijakan" value={detail.consentVersion} />
            <DetailRow label="Dibuat" value={formatTanggalWaktu(detail.createdAt)} />
            <DetailRow label="Retensi sampai" value={formatTanggalWaktu(detail.retentionUntil)} />
          </dl>
        ) : (
          <p className="text-sm text-dark-500">Detail tidak tersedia.</p>
        )}
        <div className="mt-6 flex justify-end">
          <button type="button" onClick={tutupDetail} className={primaryButton}>Tutup</button>
        </div>
      </Modal>

      <Modal
        terbuka={Boolean(hapusTarget)}
        onTutup={tutupHapus}
        judul="Hapus Pengguna NEXA"
        deskripsi="Tindakan ini permanen dan tidak dapat dibatalkan."
        busy={hapusBusy}
        lebar="max-w-md"
        labelTutup="Tutup konfirmasi hapus"
        footer={
          <>
            <button type="button" onClick={tutupHapus} disabled={hapusBusy} className={secondaryButton}>Batal</button>
            <button type="button" onClick={() => void konfirmasiHapus()} disabled={hapusBusy} className={primaryButton}>
              {hapusBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Trash2 className="h-4 w-4" aria-hidden="true" />}
              {hapusBusy ? 'Menghapus...' : 'Hapus permanen'}
            </button>
          </>
        }
      >
        {hapusTarget && (
          <div className="space-y-3 text-sm text-dark-700">
            <dl className="rounded-xl border border-dark-100 bg-dark-50/60 p-4">
              <DetailRow label="Nama" value={hapusTarget.fullName} />
              <DetailRow label="Kategori" value={KATEGORI_LABEL[hapusTarget.category] ?? hapusTarget.category} />
              <DetailRow label="Dibuat" value={formatTanggal(hapusTarget.createdAt)} />
            </dl>
            <p className="flex items-start gap-2 rounded-xl border border-primary-100 bg-primary-50 p-3 text-xs leading-relaxed text-primary-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Semua sesi NEXA aktif milik pengguna ini dicabut, cookie lama menjadi tidak berlaku, dan riwayat percakapan terkait ikut dihapus. Pengguna harus mengisi formulir pra-chat kembali sebelum dapat memakai NEXA.
            </p>
            {hapusError && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{hapusError}</div>}
          </div>
        )}
      </Modal>

      <StatusToast toast={toast} onClose={() => setToast(null)} className="fixed bottom-5 right-5 z-50 max-w-sm" />
    </section>
  );
}