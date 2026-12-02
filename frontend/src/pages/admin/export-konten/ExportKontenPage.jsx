import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  FileText,
  Globe,
  LoaderCircle,
  Megaphone,
  Newspaper,
  RefreshCw,
  Trophy,
  Award,
  Code,
} from 'lucide-react';
import PageHeader from '../../../components/dashboard/PageHeader';
import { downloadContentExport, getContentExportCounts, saveBlob } from '../../../services/contentExportService';
import { apiErrorMessage } from '../../../utils/apiError';

// Deskripsi kategori tampil di kartu. Jumlah record selalu datang dari backend.
const CATEGORY_META = {
  prestasi: { label: 'Prestasi', icon: Trophy, desc: 'Pencapaian dan prestasi siswa SMK Telkom Purwokerto.' },
  bkk: { label: 'BKK', icon: BriefcaseBusiness, desc: 'Lowongan kerja dan informasi karier.' },
  berita: { label: 'Berita', icon: Newspaper, desc: 'Artikel berita dan kabar sekolah.' },
  pengumuman: { label: 'Pengumuman', icon: Megaphone, desc: 'Pengumuman resmi sekolah.' },
  events: { label: 'Calendar of Events', icon: CalendarDays, desc: 'Agenda dan kalender kegiatan.' },
  hall_of_fame: { label: 'Hall of Fame', icon: Award, desc: 'Profil alumni berprestasi dan pencapaian karier.' },
  project_showcase: { label: 'Project Showcase Siswa', icon: Code, desc: 'Karya dan proyek unggulan siswa.' },
};
// Urutan kartu mengikuti kebutuhan UI export.
const CATEGORY_ORDER = ['prestasi', 'bkk', 'berita', 'pengumuman', 'events', 'hall_of_fame', 'project_showcase'];

const FORMATS = [
  { value: 'sql', label: 'SQL', icon: Database, ext: '.sql', desc: 'Untuk backup dan migrasi database dengan schema kompatibel.' },
  { value: 'json', label: 'JSON', icon: FileJson, ext: '.json', desc: 'Untuk backup terstruktur dan integrasi aplikasi.' },
  { value: 'markdown', label: 'Markdown', icon: FileText, ext: '.zip', desc: 'Untuk dokumentasi dan arsip konten yang mudah dibaca. Berisi satu .md per konten plus manifest.' },
  { value: 'wordpress_wxr', label: 'WordPress WXR', icon: Globe, ext: '.xml', desc: 'Untuk migrasi artikel dan konten ke WordPress melalui Tools > Import.' },
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'Semua status' },
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
];

const inputClass = 'w-full rounded-xl border border-dark-200 bg-white px-3.5 py-2.5 text-sm text-dark-700 outline-none transition-[border-color,box-shadow] placeholder:text-dark-400 focus:border-primary focus:ring-2 focus:ring-primary/20';
const secondaryButton = 'inline-flex items-center justify-center gap-2 rounded-xl border border-dark-200 bg-white px-3.5 py-2 text-sm font-semibold text-dark-700 transition hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50';

// Timestamp contoh untuk nama file mengikuti zona Asia/Jakarta, sama seperti backend.
function jakartaStamp() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).formatToParts(new Date()).filter((p) => p.type !== 'literal').map((p) => [p.type, p.value]),
  );
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return `${parts.year}${parts.month}${parts.day}-${hour}${parts.minute}${parts.second}`;
}

const formatCardBase = 'flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition';

const ExportKontenPage = () => {
  const [counts, setCounts] = useState(null);
  const [loadingCounts, setLoadingCounts] = useState(true);
  const [countsError, setCountsError] = useState('');
  const [selected, setSelected] = useState(() => new Set(CATEGORY_ORDER));
  const [status, setStatus] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [format, setFormat] = useState('sql');
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);

  const loadCounts = useCallback(async () => {
    setLoadingCounts(true);
    setCountsError('');
    try {
      const data = await getContentExportCounts({ status, dateFrom, dateTo });
      setCounts(data);
    } catch (loadError) {
      setCountsError(apiErrorMessage(loadError, 'Jumlah konten gagal dimuat.'));
      setCounts(null);
    } finally {
      setLoadingCounts(false);
    }
  }, [status, dateFrom, dateTo]);

  useEffect(() => {
    const task = window.setTimeout(() => void loadCounts(), 0);
    return () => window.clearTimeout(task);
  }, [loadCounts]);

  useEffect(() => {
    if (!feedback) return undefined;
    const timer = window.setTimeout(() => setFeedback(null), 8000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const toggleCategory = (key) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectedKeys = useMemo(() => CATEGORY_ORDER.filter((key) => selected.has(key)), [selected]);
  const totalSelectedRecords = useMemo(
    () => selectedKeys.reduce((sum, key) => sum + (counts?.categories?.[key]?.count || 0), 0),
    [selectedKeys, counts],
  );
  const activeFormat = FORMATS.find((item) => item.value === format) || FORMATS[0];
  const previewName = `smktelkom-${format === 'wordpress_wxr' ? 'wordpress-export' : 'konten'}-${jakartaStamp()}${activeFormat.ext}`;
  const statusApplies = selectedKeys.some((key) => counts?.categories?.[key]?.statusFilterable);

  const exportNow = async () => {
    setError('');
    setFeedback(null);
    if (selectedKeys.length === 0) {
      setError('Pilih minimal satu kategori konten untuk diekspor.');
      return;
    }
    setExporting(true);
    try {
      // Notifikasi sukses hanya muncul setelah respons biner benar-benar diterima.
      const { blob, filename, total } = await downloadContentExport({
        categories: selectedKeys,
        format,
        status,
        dateFrom,
        dateTo,
      });
      saveBlob(blob, filename);
      setFeedback({ filename, total: total || totalSelectedRecords });
    } catch (exportError) {
      setError(apiErrorMessage(exportError, 'Export konten gagal diproses.'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        judul="Export Konten Sekolah"
        breadcrumb={[
          { label: 'Dashboard', to: '/dashboard' },
          { label: 'Konten Sekolah' },
          { label: 'Export Konten' },
        ]}
      />

      <p className="mb-6 max-w-3xl text-sm text-dark-600">
        Ekspor konten website SMK Telkom Purwokerto untuk backup, dokumentasi, atau migrasi ke platform lain.
      </p>

      {error && (
        <div role="alert" className="mb-5 flex items-start gap-2 rounded-2xl border border-primary/30 bg-primary-50 px-4 py-3 text-sm text-primary">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      {feedback && (
        <div role="status" className="mb-5 flex items-start gap-2 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Export selesai: <strong>{feedback.filename}</strong> ({feedback.total} record) telah diunduh.</span>
        </div>
      )}

      {/* Pilihan kategori */}
      <section aria-labelledby="pilih-kategori" className="mb-6 rounded-2xl border border-dark-100 bg-white p-4 shadow-card sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="pilih-kategori" className="font-heading text-base font-extrabold text-dark-900">Pilih Kategori Konten</h2>
            <p className="mt-0.5 text-xs text-dark-500">Dapat memilih satu, beberapa, atau semua kategori.</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className={secondaryButton} onClick={() => setSelected(new Set(CATEGORY_ORDER))}>Pilih Semua</button>
            <button type="button" className={secondaryButton} onClick={() => setSelected(new Set())}>Hapus Pilihan</button>
          </div>
        </div>

        {countsError && (
          <div className="mb-4 flex items-center gap-2 text-sm text-primary">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <span>{countsError}</span>
            <button type="button" onClick={() => void loadCounts()} className="underline">Coba lagi</button>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {CATEGORY_ORDER.map((key) => {
            const meta = CATEGORY_META[key];
            const Icon = meta.icon;
            const isSelected = selected.has(key);
            const count = counts?.categories?.[key]?.count;
            return (
              <label
                key={key}
                className={`${formatCardBase} ${isSelected ? 'border-primary bg-primary-50/60' : 'border-dark-100 hover:border-dark-200'}`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={isSelected}
                  onChange={() => toggleCategory(key)}
                />
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${isSelected ? 'bg-primary text-white' : 'bg-dark-500 text-white'}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-heading text-sm font-extrabold text-dark-900">{meta.label}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${isSelected ? 'bg-primary text-white' : 'bg-dark-100 text-dark-600'}`}>
                      {isSelected ? 'Dipilih' : 'Tidak dipilih'}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs text-dark-500">{meta.desc}</span>
                  <span className="mt-2 block text-xs font-semibold text-dark-700">
                    {loadingCounts && counts == null ? 'Memuat jumlah…' : `${count ?? 0} record`}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        {status === 'draft' || status === 'published' ? (
          <p className="mt-3 text-[11px] text-dark-500">Filter status hanya berlaku untuk Prestasi, Berita, Pengumuman, dan Calendar of Events. BKK memakai status Aktif/Ditutup sehingga tidak difilter.</p>
        ) : null}
      </section>

      {/* Filter */}
      <section aria-labelledby="filter-konten" className="mb-6 rounded-2xl border border-dark-100 bg-white p-4 shadow-card sm:p-5">
        <h2 id="filter-konten" className="mb-3 font-heading text-base font-extrabold text-dark-900">Filter Konten</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-dark-600">Status</span>
            <select value={status} onChange={(event) => setStatus(event.target.value)} className={inputClass}>
              {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-dark-600">Dari tanggal (opsional)</span>
            <input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-dark-600">Sampai tanggal (opsional)</span>
            <input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} className={inputClass} />
          </label>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-dark-500">
          Rentang tanggal memakai kolom tanggal utama tiap kategori: Prestasi memakai tanggal prestasi (fallback tanggal dibuat), Berita memakai tanggal dibuat, Pengumuman memakai tanggal pengumuman (fallback tanggal dibuat), BKK memakai deadline (fallback tanggal dibuat), dan Calendar of Events memakai irisan rentang tanggal mulai–selesai.
        </p>
        {!statusApplies && (status === 'draft' || status === 'published') && selectedKeys.length > 0 ? (
          <p className="mt-2 text-[11px] text-dark-500">Tidak ada kategori terpilih yang punya status draft/published.</p>
        ) : null}
      </section>

      {/* Format */}
      <section aria-labelledby="pilih-format" className="mb-6 rounded-2xl border border-dark-100 bg-white p-4 shadow-card sm:p-5">
        <h2 id="pilih-format" className="mb-1 font-heading text-base font-extrabold text-dark-900">Format Export</h2>
        <p className="mb-4 text-xs text-dark-500">Setiap format memakai serializer tersendiri, bukan sekadar ganti ekstensi.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {FORMATS.map((item) => {
            const Icon = item.icon;
            const isActive = format === item.value;
            return (
              <label key={item.value} className={`${formatCardBase} ${isActive ? 'border-primary bg-primary-50/60' : 'border-dark-100 hover:border-dark-200'}`}>
                <input type="radio" name="format-export" className="sr-only" checked={isActive} onChange={() => setFormat(item.value)} />
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${isActive ? 'bg-primary text-white' : 'bg-dark-500 text-white'}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-heading text-sm font-extrabold text-dark-900">{item.label}</span>
                    <span className="rounded-full bg-dark-100 px-2 py-0.5 font-mono text-[11px] font-bold text-dark-600">{item.ext}</span>
                  </span>
                  <span className="mt-0.5 block text-xs text-dark-500">{item.desc}</span>
                </span>
              </label>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] text-dark-500">WordPress WXR adalah format pertukaran konten WordPress (eXtended RSS). Impor melalui Tools &gt; Import &gt; WordPress. Gambar tidak ikut dibawa, hanya URL-nya.</p>
      </section>

      {/* Ringkasan */}
      <section aria-labelledby="ringkasan-export" className="mb-6 rounded-2xl border border-dark-100 bg-white p-4 shadow-card sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="ringkasan-export" className="font-heading text-base font-extrabold text-dark-900">Ringkasan Export</h2>
          <button type="button" onClick={() => void loadCounts()} disabled={loadingCounts} className={secondaryButton} aria-label="Muat ulang jumlah">
            {loadingCounts ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
            Segarkan
          </button>
        </div>
        <dl className="divide-y divide-dark-100">
          <div className="flex items-start justify-between gap-4 py-2.5">
            <dt className="text-xs font-medium text-dark-500">Kategori dipilih</dt>
            <dd className="text-right text-sm font-semibold text-dark-800">{selectedKeys.length ? selectedKeys.map((key) => CATEGORY_META[key].label).join(', ') : '—'}</dd>
          </div>
          {selectedKeys.map((key) => (
            <div key={key} className="flex items-start justify-between gap-4 py-2.5">
              <dt className="text-xs font-medium text-dark-500">Jumlah {CATEGORY_META[key].label}</dt>
              <dd className="text-right text-sm font-semibold text-dark-800">{counts?.categories?.[key]?.count ?? 0} record</dd>
            </div>
          ))}
          <div className="flex items-start justify-between gap-4 py-2.5">
            <dt className="text-xs font-medium text-dark-500">Total record</dt>
            <dd className="text-right font-heading text-lg font-extrabold text-dark-900">{totalSelectedRecords}</dd>
          </div>
          <div className="flex items-start justify-between gap-4 py-2.5">
            <dt className="text-xs font-medium text-dark-500">Filter status</dt>
            <dd className="text-right text-sm font-semibold text-dark-800">{STATUS_OPTIONS.find((option) => option.value === status)?.label}</dd>
          </div>
          <div className="flex items-start justify-between gap-4 py-2.5">
            <dt className="text-xs font-medium text-dark-500">Rentang tanggal</dt>
            <dd className="text-right text-sm font-semibold text-dark-800">{(dateFrom || dateTo) ? `${dateFrom || '…'} s/d ${dateTo || '…'}` : 'Semua tanggal'}</dd>
          </div>
          <div className="flex items-start justify-between gap-4 py-2.5">
            <dt className="text-xs font-medium text-dark-500">Format / ekstensi</dt>
            <dd className="text-right text-sm font-semibold text-dark-800">{activeFormat.label} <span className="font-mono text-xs text-dark-500">{activeFormat.ext}</span></dd>
          </div>
          <div className="flex items-start justify-between gap-4 py-2.5">
            <dt className="text-xs font-medium text-dark-500">Perkiraan nama file</dt>
            <dd className="break-all text-right font-mono text-xs text-dark-700">{previewName}</dd>
          </div>
        </dl>
      </section>

      <div className="mb-10 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void exportNow()}
          disabled={exporting || selectedKeys.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {exporting ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
          {exporting ? 'Menyiapkan berkas…' : 'Export Sekarang'}
        </button>
        {exporting ? <span className="text-xs text-dark-500">Mengambil data dan menyusun berkas. Jangan tutup halaman ini.</span> : null}
      </div>
    </div>
  );
};

export default ExportKontenPage;