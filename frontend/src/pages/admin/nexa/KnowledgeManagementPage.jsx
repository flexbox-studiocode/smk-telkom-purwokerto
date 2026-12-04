import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Archive, CheckCircle2, FileText, LoaderCircle, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { api } from '../../../services/apiClient';
import { apiErrorMessage } from '../../../utils/apiError';
import Modal from '../../../components/dashboard/Modal';
import StatusToast from '../../../components/dashboard/StatusToast';

// Knowledge Management NEXA.
// Alur: unggah -> ekstraksi (server) -> status ready_for_review -> admin meninjau
// teks -> aktifkan indexing -> status indexed -> dokumen dipakai RAG.
// Tidak ada aksi destruktif tanpa konfirmasi modal (tanpa confirm()).

const STATUS_LABEL = {
  uploaded: 'Diunggah',
  processing: 'Diproses',
  ready_for_review: 'Perlu review',
  indexed: 'Terindeks',
  failed: 'Gagal',
  disabled: 'Nonaktif',
  archived: 'Diarsipkan',
};

const STATUS_STYLE = {
  uploaded: 'bg-dark-100 text-dark-700',
  processing: 'bg-primary-50 text-primary-800',
  ready_for_review: 'bg-primary-100 text-primary-900',
  indexed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  disabled: 'bg-dark-100 text-dark-600',
  archived: 'bg-dark-100 text-dark-600',
};

const formatSize = (size) => `${(Number(size || 0) / 1024 / 1024).toFixed(2)} MB`;
const formatTanggal = (value) => (value ? new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

const primaryButton = 'inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-700 disabled:opacity-60';
const secondaryButton = 'inline-flex items-center justify-center gap-2 rounded-xl border border-dark-200 bg-white px-4 py-2.5 text-sm font-semibold text-dark-700 transition hover:bg-dark-50 disabled:opacity-60';
const iconButton = 'inline-flex h-9 w-9 items-center justify-center rounded-lg text-dark-600 transition hover:bg-dark-100 disabled:opacity-50';

export default function KnowledgeManagementPage() {
  const [rows, setRows] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [hapusTarget, setHapusTarget] = useState(null);
  const [arsipTarget, setArsipTarget] = useState(null);
  const input = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [docs, cfg] = await Promise.all([
        api.get('/api/admin/nexa-knowledge'),
        api.get('/api/admin/nexa-knowledge/settings'),
      ]);
      setRows(docs?.data ?? []);
      setSettings(cfg?.data ?? null);
    } catch (err) {
      setError(apiErrorMessage(err, 'Knowledge gagal dimuat.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const upload = async (file) => {
    if (!file || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.upload('/api/admin/nexa-knowledge', file);
      setToast({ type: 'success', title: 'Dokumen diunggah', message: `${file.name} diekstrak dan menunggu review sebelum dipakai NEXA.` });
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, 'Upload dokumen gagal.'));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const bukaPreview = async (row) => {
    setPreview({ id: row.id, title: row.title, status: row.status, preview: '', wordCount: row.wordCount });
    setPreviewLoading(true);
    try {
      const result = await api.get(`/api/admin/nexa-knowledge/${encodeURIComponent(row.id)}/preview`);
      setPreview({ ...preview, ...(result?.data ?? {}) });
    } catch (err) {
      setPreview((current) => ({ ...current, preview: apiErrorMessage(err, 'Preview gagal dimuat.') }));
    } finally {
      setPreviewLoading(false);
    }
  };

  const jalankanIndexing = async (row) => {
    setBusy(true);
    setError('');
    try {
      await api.post(`/api/admin/nexa-knowledge/${encodeURIComponent(row.id)}/index`, {});
      setToast({ type: 'success', title: 'Indexing selesai', message: `${row.title} kini aktif dan dapat dipakai sebagai sumber jawaban NEXA.` });
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, 'Indexing gagal. Periksa konfigurasi provider embedding.'));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const arsipkan = async () => {
    if (!arsipTarget) return;
    setBusy(true);
    setError('');
    try {
      await api.patch(`/api/admin/nexa-knowledge/${encodeURIComponent(arsipTarget.id)}/archive`, {});
      setToast({ type: 'success', title: 'Dokumen diarsipkan', message: `${arsipTarget.title} tidak lagi dipakai sebagai sumber jawaban.` });
      setArsipTarget(null);
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, 'Gagal mengarsipkan dokumen.'));
    } finally {
      setBusy(false);
    }
  };

  const hapus = async () => {
    if (!hapusTarget) return;
    setBusy(true);
    setError('');
    try {
      await api.delete(`/api/admin/nexa-knowledge/${encodeURIComponent(hapusTarget.id)}`);
      setToast({ type: 'success', title: 'Dokumen dihapus', message: `${hapusTarget.title} dihapus permanen beserta potongan teksnya.` });
      setHapusTarget(null);
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, 'Gagal menghapus dokumen.'));
    } finally {
      setBusy(false);
    }
  };

  const simpanPengaturan = async (patch) => {
    setBusy(true);
    setError('');
    try {
      const result = await api.patch('/api/admin/nexa-knowledge/settings', patch);
      setSettings(result?.data ?? settings);
      setToast({ type: 'success', title: 'Pengaturan disimpan', message: 'Konfigurasi retrieval berlaku untuk permintaan NEXA berikutnya.' });
    } catch (err) {
      setError(apiErrorMessage(err, 'Pengaturan gagal disimpan.'));
    } finally {
      setBusy(false);
    }
  };

  const ringkasan = ['ready_for_review', 'indexed', 'failed', 'archived'].map((status) => ({
    status,
    jumlah: rows.filter((row) => row.status === status).length,
  }));

  return (
    <section className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Menu AI</p>
          <h1 className="mt-2 font-heading text-2xl font-extrabold text-dark-900 sm:text-3xl">Knowledge Management</h1>
          <p className="mt-2 max-w-2xl text-sm text-dark-500">
            Unggah dokumen resmi sekolah, tinjau hasil ekstraksi, lalu aktifkan indexing. Dokumen hanya dipakai NEXA setelah disetujui admin.
          </p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className={secondaryButton}>
          <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} aria-hidden="true" />
          Muat ulang
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ringkasan.map(({ status, jumlah }) => (
          <div key={status} className="rounded-2xl border border-dark-100 bg-white p-4 shadow-card">
            <p className="text-xs font-semibold uppercase tracking-wide text-dark-500">{STATUS_LABEL[status]}</p>
            <p className="mt-2 text-2xl font-extrabold text-dark-900">{jumlah}</p>
          </div>
        ))}
      </div>

      <div
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => { event.preventDefault(); void upload(event.dataTransfer.files?.[0]); }}
        className="mt-6 rounded-2xl border-2 border-dashed border-primary-200 bg-primary-50/40 p-8 text-center"
      >
        <UploadCloud className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
        <p className="mt-3 text-sm font-bold text-dark-800">Tarik dokumen ke area ini atau pilih file</p>
        <p className="mt-1 text-xs text-dark-500">PDF, MD, DOC, DOCX, TXT. Maksimal 20 MB. File disimpan privat.</p>
        <input
          ref={input}
          type="file"
          accept=".pdf,.md,.txt,.doc,.docx"
          disabled={busy}
          onChange={(event) => void upload(event.target.files?.[0])}
          className="mx-auto mt-4 block max-w-full text-sm"
          aria-label="Pilih dokumen knowledge"
        />
      </div>

      {error && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      )}

      <div className="mt-6 overflow-x-auto rounded-2xl border border-dark-100 bg-white shadow-card">
        <table className="w-full min-w-[52rem] text-left text-sm">
          <thead className="border-b border-dark-100 bg-dark-50 text-xs uppercase tracking-wide text-dark-500">
            <tr>
              <th className="px-4 py-3">Dokumen</th>
              <th className="px-4 py-3">Ukuran</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Potongan</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-dark-100 last:border-0">
                <td className="px-4 py-3">
                  <button type="button" onClick={() => void bukaPreview(row)} className="flex items-center gap-2 text-left font-semibold text-dark-900 hover:text-primary">
                    <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    {row.fileName || row.title}
                  </button>
                  <p className="mt-1 text-xs text-dark-500">{row.statusMessage || 'Menunggu proses'}</p>
                  <p className="mt-0.5 text-[11px] text-dark-400">Diperbarui {formatTanggal(row.updatedAt)}</p>
                </td>
                <td className="px-4 py-3 text-dark-600">{formatSize(row.fileSize)}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[row.status] ?? 'bg-dark-100 text-dark-700'}`}>
                    {STATUS_LABEL[row.status] ?? row.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-dark-600">{row.chunkCount || '—'}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    {(row.status === 'ready_for_review' || row.status === 'failed' || row.status === 'archived') && (
                      <button type="button" disabled={busy} onClick={() => void jalankanIndexing(row)} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary-50">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {row.status === 'ready_for_review' ? 'Setujui & indexing' : 'Indexing ulang'}
                      </button>
                    )}
                    {row.status !== 'archived' && (
                      <button type="button" disabled={busy} onClick={() => setArsipTarget(row)} className={iconButton} aria-label={`Arsipkan ${row.title}`} title="Arsipkan">
                        <Archive className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    <button type="button" disabled={busy} onClick={() => setHapusTarget(row)} className={iconButton} aria-label={`Hapus ${row.title}`} title="Hapus permanen">
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!rows.length && !loading && (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-dark-500">Belum ada dokumen knowledge.</td></tr>
            )}
            {loading && (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-dark-500"><LoaderCircle className="mx-auto h-5 w-5 animate-spin" aria-hidden="true" /></td></tr>
            )}
          </tbody>
        </table>
      </div>

      {settings && (
        <div className="mt-6 rounded-2xl border border-dark-100 bg-white p-5 shadow-card">
          <h2 className="font-heading text-lg font-bold text-dark-900">Pengaturan Retrieval (RAG)</h2>
          <p className="mt-1 text-sm text-dark-500">
            NEXA hanya menjawab dengan sumber Knowledge Base bila RAG aktif dan provider embedding dikonfigurasi pada halaman Pengaturan AI.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-dark-700">
              <input
                type="checkbox"
                checked={Boolean(settings.ragEnabled)}
                disabled={busy}
                onChange={(event) => void simpanPengaturan({ ragEnabled: event.target.checked })}
                className="h-4 w-4 rounded border-dark-300 text-primary"
              />
              Aktifkan RAG
            </label>
            <p className="text-xs text-dark-500">
              Provider embedding: <span className="font-semibold text-dark-700">{settings.embeddingProvider || 'belum diatur'}</span>
              {settings.embeddingModel ? ` · ${settings.embeddingModel}` : ''}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void simpanPengaturan({ retrievalTopK: 5, similarityThreshold: 0.35, maxContextChars: 6000 })}
              className={secondaryButton}
            >
              Kembalikan default
            </button>
          </div>
        </div>
      )}

      <Modal
        terbuka={Boolean(preview)}
        onTutup={() => setPreview(null)}
        judul={preview?.title || 'Preview dokumen'}
        deskripsi="Teks hasil ekstraksi yang akan dipakai NEXA setelah indexing."
        lebar="max-w-3xl"
        labelTutup="Tutup preview"
        footer={<button type="button" onClick={() => setPreview(null)} className={primaryButton}>Tutup</button>}
      >
        {previewLoading ? (
          <p className="flex items-center gap-2 text-sm text-dark-500"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />Memuat teks...</p>
        ) : (
          <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-xl border border-dark-100 bg-dark-50/60 p-4 text-xs leading-relaxed text-dark-800">
            {preview?.preview || 'Tidak ada teks hasil ekstraksi.'}
          </pre>
        )}
      </Modal>

      <Modal
        terbuka={Boolean(arsipTarget)}
        onTutup={() => setArsipTarget(null)}
        judul="Arsipkan Dokumen"
        deskripsi="Dokumen berhenti dipakai sebagai sumber jawaban NEXA."
        busy={busy}
        lebar="max-w-md"
        labelTutup="Tutup konfirmasi arsip"
        footer={(
          <>
            <button type="button" onClick={() => setArsipTarget(null)} disabled={busy} className={secondaryButton}>Batal</button>
            <button type="button" onClick={() => void arsipkan()} disabled={busy} className={primaryButton}>
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Archive className="h-4 w-4" aria-hidden="true" />}
              Arsipkan
            </button>
          </>
        )}
      >
        <p className="text-sm text-dark-700">
          <span className="font-semibold">{arsipTarget?.title}</span> akan ditandai arsip dan dikeluarkan dari retrieval. Dokumen tetap dapat di-indexing ulang kapan saja.
        </p>
      </Modal>

      <Modal
        terbuka={Boolean(hapusTarget)}
        onTutup={() => setHapusTarget(null)}
        judul="Hapus Dokumen Permanen"
        deskripsi="Tindakan ini tidak dapat dibatalkan."
        busy={busy}
        lebar="max-w-md"
        labelTutup="Tutup konfirmasi hapus"
        footer={(
          <>
            <button type="button" onClick={() => setHapusTarget(null)} disabled={busy} className={secondaryButton}>Batal</button>
            <button type="button" onClick={() => void hapus()} disabled={busy} className={primaryButton}>
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Trash2 className="h-4 w-4" aria-hidden="true" />}
              Hapus permanen
            </button>
          </>
        )}
      >
        <p className="text-sm text-dark-700">
          <span className="font-semibold">{hapusTarget?.title}</span> akan dihapus bersama seluruh potongan teks dan file privatnya. NEXA tidak dapat lagi memakai dokumen ini sebagai sumber.
        </p>
      </Modal>

      <StatusToast toast={toast} onClose={() => setToast(null)} className="fixed bottom-5 right-5 z-50 max-w-sm" />
    </section>
  );
}
