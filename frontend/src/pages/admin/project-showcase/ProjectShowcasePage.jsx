import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, Code, Eye, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import PageHeader from '../../../components/dashboard/PageHeader';
import StatusToast from '../../../components/dashboard/StatusToast';
import ContentImage from '../../../components/ContentImage';
import ProjectDetailModal from '../../../components/dashboard/ProjectDetailModal';
import AdminModal from '../shared/AdminModal';
import ProjectShowcaseForm from './ProjectShowcaseForm';
import {
  createStudentProject, deleteStudentProject, getStudentProjectsAdmin, updateStudentProject,
} from '../../../services/studentProjectService';
import { apiErrorMessage } from '../../../utils/apiError';
import { formatDateOnly } from '../../../utils/date';

const inputClass = 'w-full rounded-xl border border-dark-200 bg-white px-3.5 py-2.5 text-sm text-dark-700 outline-none transition-[border-color,box-shadow] placeholder:text-dark-400 focus:border-primary focus:ring-2 focus:ring-primary/20';
const PROJECT_ERRORS = {
  duplicate: 'Slug tersebut sudah digunakan. Ubah slug lalu simpan lagi.',
  not_found: 'Data proyek sudah tidak tersedia. Muat ulang daftar.',
};

const ProjectShowcasePage = () => {
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [query, setQuery] = useState(() => searchParams.get('cari') || '');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modal, setModal] = useState(() => (searchParams.get('baru') === '1' ? { type: 'create' } : null));
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await getStudentProjectsAdmin({ limit: 100 });
      setItems(data);
    } catch (loadError) {
      setError(apiErrorMessage(loadError, 'Daftar Project Showcase gagal dimuat.'));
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
      const haystack = [item.judul, item.slug, item.kategori, item.programKeahlian, item.namaSiswa, item.namaTim].filter(Boolean).join(' ').toLowerCase();
      return matchesStatus && (!term || haystack.includes(term));
    });
  }, [items, query, statusFilter]);

  const closeModal = () => {
    if (!submitting) setModal(null);
  };

  const detailItem = modal?.type === 'detail' ? modal.item : null;

  const handleSave = async (data) => {
    setSubmitting(true);
    try {
      if (modal.type === 'create') {
        const created = await createStudentProject(data);
        setToast({ type: 'success', title: 'Proyek ditambahkan', message: `${created.judul} berhasil disimpan sebagai ${created.status}.` });
      } else {
        const updated = await updateStudentProject(modal.item.id, data);
        setToast({ type: 'success', title: 'Perubahan disimpan', message: `${updated.judul} berhasil diperbarui.` });
      }
      setModal(null);
      await load();
      return null;
    } catch (saveError) {
      const message = apiErrorMessage(saveError, 'Data proyek gagal disimpan.', PROJECT_ERRORS);
      setToast({ type: 'error', title: 'Gagal menyimpan', message });
      return message;
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    setSubmitting(true);
    try {
      await deleteStudentProject(modal.item.id);
      setModal(null);
      setToast({ type: 'success', title: 'Proyek dihapus', message: `${modal.item.judul} berhasil dihapus.` });
      await load();
    } catch (deleteError) {
      setToast({ type: 'error', title: 'Gagal menghapus', message: apiErrorMessage(deleteError, 'Data proyek gagal dihapus.', PROJECT_ERRORS) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section>
      <PageHeader
        judul="Project Showcase Siswa"
        breadcrumb={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Konten Sekolah' }, { label: 'Project Showcase Siswa' }]}
        aksi={(
          <button type="button" onClick={() => setModal({ type: 'create' })} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-primary-800">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Proyek
          </button>
        )}
      />

      <p className="mb-6 max-w-3xl text-sm text-dark-600">
        Kelola karya dan proyek siswa yang tampil di halaman Jurusan. Hanya proyek berstatus
        <strong> published</strong> yang tampil di website publik.
      </p>

      {toast && (
        <div className="fixed bottom-5 right-5 z-[60] w-full max-w-sm">
          <StatusToast toast={toast} onClose={() => setToast(null)} />
        </div>
      )}

      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-dark-100 bg-white p-4 shadow-card sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Cari proyek</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dark-400" aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari judul, siswa, tim, atau kategori..." className={`${inputClass} pl-10`} />
        </label>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={`${inputClass} sm:max-w-44`} aria-label="Filter status proyek">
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
        <div className="rounded-2xl border border-dark-100 bg-white p-12 text-center text-sm text-dark-500 shadow-card">Memuat data proyek...</div>
      ) : error ? (
        <div className="rounded-2xl border border-primary-200 bg-primary-50 p-8 text-center shadow-card">
          <AlertCircle className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-primary-800">{error}</p>
          <button type="button" onClick={load} className="mt-4 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary-800">Coba Lagi</button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-dark-300 bg-white p-12 text-center shadow-card">
          <Code className="mx-auto h-9 w-9 text-dark-300" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-dark-700">Belum ada proyek siswa.</p>
          <p className="mt-1 text-xs text-dark-500">Tambahkan proyek pertama untuk mengisi showcase.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-dark-300 bg-white p-12 text-center text-sm text-dark-500 shadow-card">Tidak ada proyek yang cocok dengan pencarian atau filter.</div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-dark-100 bg-white shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-dark-50 text-[11px] uppercase tracking-wide text-dark-500">
                <tr>
                  <th scope="col" className="px-4 py-3">Proyek</th>
                  <th scope="col" className="px-4 py-3">Kategori</th>
                  <th scope="col" className="px-4 py-3">Tanggal</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="align-top">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {item.thumbnailUrl || item.gambarUtamaUrl ? (
                          <ContentImage src={item.thumbnailUrl || item.gambarUtamaUrl} alt={item.judul} className="h-12 w-16 shrink-0 rounded-lg object-cover" />
                        ) : (
                          <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg bg-dark-100 text-dark-400"><Code className="h-5 w-5" aria-hidden="true" /></span>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-dark-900">{item.judul}</p>
                          <p className="truncate text-xs text-dark-500">/{item.slug}</p>
                          <p className="mt-0.5 truncate text-[11px] text-dark-400">{[item.namaSiswa, item.namaTim, item.kelas].filter(Boolean).join(' · ') || 'Tanpa nama siswa'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-dark-700">
                      {item.kategori || '-'}
                      {item.programKeahlian && <span className="mt-0.5 block text-xs text-dark-500">{item.programKeahlian}</span>}
                    </td>
                    <td className="px-4 py-3 text-dark-700">{item.tanggal ? formatDateOnly(item.tanggal) : '-'}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${item.status === 'published' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
                        {item.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setModal({ type: 'detail', item })} className="rounded-lg border border-dark-200 p-2 text-dark-600 hover:border-primary hover:text-primary" aria-label={`Lihat detail ${item.judul}`} title="Detail">
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => setModal({ type: 'edit', item })} className="rounded-lg border border-dark-200 p-2 text-dark-600 hover:border-primary hover:text-primary" aria-label={`Edit ${item.judul}`} title="Edit">
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => setModal({ type: 'delete', item })} className="rounded-lg border border-dark-200 p-2 text-dark-600 hover:border-primary hover:text-primary" aria-label={`Hapus ${item.judul}`} title="Hapus">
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

      {!loading && !error && items.length > 0 && <p className="mt-3 text-center text-xs text-dark-400">Menampilkan {filtered.length} dari {items.length} proyek</p>}

      {modal?.type === 'create' || modal?.type === 'edit' ? (
        <AdminModal title={modal.type === 'create' ? 'Tambah Proyek' : 'Edit Proyek'} description="Isi detail proyek siswa. Data hanya tampil di publik setelah berstatus published." onClose={closeModal} size="max-w-4xl">
          <ProjectShowcaseForm key={modal.item?.id || 'new'} initialData={modal.item} onSubmit={handleSave} onCancel={closeModal} submitting={submitting} />
        </AdminModal>
      ) : null}

      {detailItem && (
        <ProjectDetailModal
          item={detailItem}
          onClose={closeModal}
          onEdit={() => setModal({ type: 'edit', item: detailItem })}
        />
      )}

      {modal?.type === 'delete' && (
        <AdminModal title="Hapus Proyek" onClose={closeModal} size="max-w-md">
          <p className="text-sm leading-relaxed text-dark-600">Yakin ingin menghapus proyek <strong className="text-dark-900">{modal.item.judul}</strong>? Tindakan ini tidak dapat dibatalkan.</p>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={closeModal} disabled={submitting} className="rounded-lg border border-dark-200 px-4 py-2.5 text-xs font-bold text-dark-600 hover:border-dark-400 disabled:opacity-50">Batal</button>
            <button type="button" onClick={handleDelete} disabled={submitting} className="rounded-lg bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-60">{submitting ? 'Menghapus...' : 'Ya, Hapus'}</button>
          </div>
        </AdminModal>
      )}
    </section>
  );
};

export default ProjectShowcasePage;