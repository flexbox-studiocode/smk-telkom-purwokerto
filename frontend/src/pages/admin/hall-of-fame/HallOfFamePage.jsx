import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, Award, Download, Eye, FileDown, LoaderCircle, Pencil, Plus, Printer, RefreshCw, Search, Trash2 } from 'lucide-react';
import PageHeader from '../../../components/dashboard/PageHeader';
import StatusToast from '../../../components/dashboard/StatusToast';
import ContentImage from '../../../components/ContentImage';
import HallOfFameExportCard from '../../../components/hall-of-fame/HallOfFameExportCard';
import HallOfFameCardPreview from '../../../components/hall-of-fame/HallOfFameCardPreview';
import AdminModal from '../shared/AdminModal';
import { hallOfFameCardPdf, hallOfFameCardPng, downloadBlob, downloadDataUrl, printHallOfFameCard } from '../../../utils/hallOfFameCardExport';
import HallOfFameForm from './HallOfFameForm';
import {
  createHallOfFame, deleteHallOfFame, getHallOfFame, updateHallOfFame,
} from '../../../services/hallOfFameService';
import { apiErrorMessage } from '../../../utils/apiError';
import { formatDateOnly } from '../../../utils/date';

const inputClass = 'w-full rounded-xl border border-dark-200 bg-white px-3.5 py-2.5 text-sm text-dark-700 outline-none transition-[border-color,box-shadow] placeholder:text-dark-400 focus:border-primary focus:ring-2 focus:ring-primary/20';
const HOF_ERRORS = {
  duplicate: 'Slug tersebut sudah digunakan. Ubah slug lalu simpan lagi.',
  not_found: 'Data profil sudah tidak tersedia. Muat ulang daftar.',
  ORDER_ALREADY_USED: 'Nomor urutan ini sudah digunakan oleh profil Hall of Fame lain. Silakan gunakan nomor urutan yang berbeda.',
};

const HallOfFamePage = () => {
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [query, setQuery] = useState(() => searchParams.get('cari') || '');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modal, setModal] = useState(() => (searchParams.get('baru') === '1' ? { type: 'create' } : null));
  const [submitting, setSubmitting] = useState(false);
  const [exporting, setExporting] = useState('');
  const [exportError, setExportError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await getHallOfFame({ limit: 100 });
      setItems(data);
    } catch (loadError) {
      setError(apiErrorMessage(loadError, 'Daftar Hall of Fame gagal dimuat.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Sinkronisasi awal dengan backend.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
      const haystack = [item.nama, item.slug, item.jabatanSekarang, item.namaInstansi, item.programKeahlian].filter(Boolean).join(' ').toLowerCase();
      return matchesStatus && (!term || haystack.includes(term));
    });
  }, [items, query, statusFilter]);

  const closeModal = () => {
    if (!submitting && !exporting) setModal(null);
  };

  const exportFilenameBase = (item) => {
    const slug = String(item.slug || item.nama || 'profil').normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'profil';
    return `hall-of-fame-${slug}`;
  };

  const runExport = async (format) => {
    const exportCard = document.getElementById('hof-card-export-source');
    if (!exportCard || exporting) return;
    setExporting(format);
    setExportError('');
    try {
      const base = exportFilenameBase(modal.item);
      if (format === 'png') downloadDataUrl(await hallOfFameCardPng(exportCard), `${base}.png`);
      else if (format === 'pdf') downloadBlob(await hallOfFameCardPdf(exportCard), `${base}.pdf`);
      else await printHallOfFameCard(exportCard);
    } catch (error) {
      setExportError(error?.message || 'Kartu gagal disiapkan. Silakan coba lagi.');
    } finally {
      setExporting('');
    }
  };

  const handleSave = async (data) => {
    setSubmitting(true);
    try {
      if (modal.type === 'create') {
        const created = await createHallOfFame(data);
        setToast({ type: 'success', title: 'Alumni ditambahkan', message: `${created.nama} berhasil disimpan sebagai ${created.status}.` });
      } else {
        const updated = await updateHallOfFame(modal.item.id, data);
        setToast({ type: 'success', title: 'Perubahan disimpan', message: `${updated.nama} berhasil diperbarui.` });
      }
      setModal(null);
      await load();
      return null;
    } catch (saveError) {
      const message = apiErrorMessage(saveError, 'Data alumni gagal disimpan.', HOF_ERRORS);
      setToast({ type: 'error', title: 'Gagal menyimpan', message });
      return message;
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    setSubmitting(true);
    try {
      await deleteHallOfFame(modal.item.id);
      setModal(null);
      setToast({ type: 'success', title: 'Alumni dihapus', message: `${modal.item.nama} berhasil dihapus.` });
      await load();
    } catch (deleteError) {
      setToast({ type: 'error', title: 'Gagal menghapus', message: apiErrorMessage(deleteError, 'Data alumni gagal dihapus.', HOF_ERRORS) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section>
      <PageHeader
        judul="Hall of Fame"
        breadcrumb={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Konten Sekolah' }, { label: 'Hall of Fame' }]}
        aksi={(
          <button type="button" onClick={() => setModal({ type: 'create' })} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-primary-800">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Profil
          </button>
        )}
      />

      <p className="mb-6 max-w-3xl text-sm text-dark-600">
        Kelola profil pelajar berprestasi dan alumni yang tampil di karosel Hall of Fame halaman utama.
        Hanya profil berstatus <strong>published</strong> yang tampil di website publik.
      </p>

      {toast && (
        <div className="fixed bottom-5 right-5 z-[60] w-full max-w-sm">
          <StatusToast toast={toast} onClose={() => setToast(null)} />
        </div>
      )}

      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-dark-100 bg-white p-4 shadow-card sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Cari profil</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dark-400" aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari nama, jabatan, instansi, atau kelas..." className={`${inputClass} pl-10`} />
        </label>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={`${inputClass} sm:max-w-44`} aria-label="Filter status profil">
          <option value="all">Semua Status</option>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
        </select>
        <button type="button" onClick={load} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl border border-dark-200 px-3.5 py-2.5 text-xs font-bold text-dark-600 hover:border-primary hover:text-primary disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Muat ulang
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-dark-100 bg-white p-12 text-center text-sm text-dark-500 shadow-card">Memuat data profil...</div>
      ) : error ? (
        <div className="rounded-2xl border border-primary-200 bg-primary-50 p-8 text-center shadow-card">
          <AlertCircle className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-primary-800">{error}</p>
          <button type="button" onClick={load} className="mt-4 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary-800">Coba Lagi</button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-dark-300 bg-white p-12 text-center shadow-card">
          <Award className="mx-auto h-9 w-9 text-dark-300" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-dark-700">Belum ada profil di Hall of Fame.</p>
          <p className="mt-1 text-xs text-dark-500">Tambahkan profil pertama.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-dark-300 bg-white p-12 text-center text-sm text-dark-500 shadow-card">Tidak ada profil yang cocok dengan pencarian atau filter.</div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-dark-100 bg-white shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-dark-50 text-[11px] uppercase tracking-wide text-dark-500">
                <tr>
                  <th scope="col" className="px-4 py-3">Alumni</th>
                  <th scope="col" className="px-4 py-3">Jabatan</th>
                  <th scope="col" className="px-4 py-3">Tahun</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="align-top">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {item.fotoUrl ? (
                          <ContentImage src={item.fotoUrl} alt={item.nama} variant="orang" className="h-10 w-10 shrink-0 rounded-full object-cover object-top" />
                        ) : (
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-dark-100 text-dark-400"><Award className="h-5 w-5" aria-hidden="true" /></span>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-dark-900">{item.nama}</p>
                          <p className="truncate text-xs text-dark-500">/{item.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-dark-700">
                      {item.jabatanSekarang || '-'}
                      {item.namaInstansi && <span className="mt-0.5 block text-xs text-dark-500">{item.namaInstansi}</span>}
                    </td>
                    <td className="px-4 py-3 text-dark-700">{item.tahunLulus || '-'}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${item.status === 'published' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
                        {item.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setModal({ type: 'preview', item })} className="rounded-lg border border-dark-200 p-2 text-dark-600 hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" aria-label={`Lihat preview card ${item.nama}`} title="Preview card">
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => setModal({ type: 'edit', item })} className="rounded-lg border border-dark-200 p-2 text-dark-600 hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" aria-label={`Edit ${item.nama}`} title="Edit">
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => setModal({ type: 'delete', item })} className="rounded-lg border border-dark-200 p-2 text-dark-600 hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" aria-label={`Hapus ${item.nama}`} title="Hapus">
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && !error && items.length > 0 && <p className="mt-3 text-center text-xs text-dark-400">Menampilkan {filtered.length} dari {items.length} profil</p>}

      {modal?.type === 'create' || modal?.type === 'edit' ? (
        <AdminModal title={modal.type === 'create' ? 'Tambah Alumni' : 'Edit Alumni'} description="Isi profil alumni. Data hanya tampil di publik setelah berstatus published." onClose={closeModal} size="max-w-3xl">
          <HallOfFameForm key={modal.item?.id || 'new'} initialData={modal.item} onSubmit={handleSave} onCancel={closeModal} submitting={submitting} usedOrders={items} currentId={modal.item?.id ?? null} />
        </AdminModal>
      ) : null}

      {modal?.type === 'preview' && (
        <AdminModal title="Preview Card" description="Pratinjau kartu profil untuk publikasi. Unduh PNG/PDF atau cetak langsung." onClose={closeModal} size="max-w-lg">
          <div className="flex flex-col items-center">
            <div className="flex flex-wrap justify-center gap-2">
              <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${modal.item.status === 'published' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
                {modal.item.status === 'published' ? 'Published' : 'Draft'}
              </span>
              <span className="inline-flex rounded-full bg-dark-100 px-2.5 py-1 text-[10px] font-bold text-dark-600">
                {modal.item.jenisProfil === 'pelajar' ? 'Pelajar' : 'Alumni'}
              </span>
            </div>
            <div className="mt-4 w-full">
              <HallOfFameCardPreview person={modal.item} />
            </div>
            <div className="absolute left-[-99999px] top-0" aria-hidden="true">
              <HallOfFameExportCard person={modal.item} id="hof-card-export-source" />
            </div>
            <div className="mt-5 grid w-full grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                ['png', Download, 'Download PNG'],
                ['pdf', FileDown, 'Download PDF'],
                ['print', Printer, 'Cetak'],
              ].map(([format, Icon, label]) => (
                <button key={format} type="button" onClick={() => void runExport(format)} disabled={Boolean(exporting)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-dark-200 bg-white px-2 py-2 text-xs font-bold text-dark-700 transition-colors hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50">
                  {exporting === format ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Icon className="h-4 w-4" aria-hidden="true" />}
                  <span>{exporting === format ? 'Menyiapkan...' : label}</span>
                </button>
              ))}
            </div>
            {exportError && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-center text-xs leading-relaxed text-red-700">{exportError}</p>}
            <p className="mt-4 text-center text-xs text-dark-500">
              {modal.item.status === 'published' ? 'Profil ini sudah tampil di website publik.' : 'Profil draft belum tampil di website publik.'}
            </p>
          </div>
          <div className="mt-6 flex flex-col-reverse gap-2 border-t border-dark-100 pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={closeModal} className="rounded-lg border border-dark-200 px-4 py-2.5 text-xs font-bold text-dark-600 hover:border-dark-400">Tutup</button>
            <button type="button" onClick={() => setModal({ type: 'edit', item: modal.item })} className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-800">
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Edit Profil
            </button>
          </div>
        </AdminModal>
      )}

      {modal?.type === 'delete' && (
        <AdminModal title="Hapus Profil" onClose={closeModal} size="max-w-md">
          <p className="text-sm leading-relaxed text-dark-600">Yakin ingin menghapus <strong className="text-dark-900">{modal.item.nama}</strong> dari Hall of Fame? Tindakan ini tidak dapat dibatalkan.</p>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={closeModal} disabled={submitting} className="rounded-lg border border-dark-200 px-4 py-2.5 text-xs font-bold text-dark-600 hover:border-dark-400 disabled:opacity-50">Batal</button>
            <button type="button" onClick={handleDelete} disabled={submitting} className="rounded-lg bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-60">{submitting ? 'Menghapus...' : 'Ya, Hapus'}</button>
          </div>
        </AdminModal>
      )}

      {modal?.type === 'edit' && modal.item?.updatedAt && <p className="mt-3 text-center text-[11px] text-dark-400">Terakhir diperbarui {formatDateOnly(modal.item.updatedAt)}</p>}
    </section>
  );
};

export default HallOfFamePage;
