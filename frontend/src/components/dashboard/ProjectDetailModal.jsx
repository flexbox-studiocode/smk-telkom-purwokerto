import { Pencil } from 'lucide-react';
import ContentImage from '../ContentImage';
import RichContent from '../RichContent';
import AdminModal from '../../pages/admin/shared/AdminModal';
import { formatDateOnly } from '../../utils/date';
import { safeExternalHref } from '../../utils/externalUrl';

// Modal detail read-only Project Showcase. Dialog & scroll mengikuti AdminModal;
// RichContent menyanitasi deskripsi sebelum dirender.
const ProjectDetailModal = ({ item, onClose, onEdit }) => {
  const members = item.members || [];
  const images = item.images || [];
  return (
    <AdminModal
      title="Detail Proyek"
      description="Pratinjau data proyek. Mode hanya-baca; gunakan tombol Edit untuk mengubah."
      onClose={onClose}
      size="max-w-4xl"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${item.status === 'published' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
            {item.status === 'published' ? 'Published' : 'Draft'}
          </span>
          {item.kategori && <span className="inline-flex rounded-full bg-primary-50 px-2.5 py-1 text-[10px] font-bold text-primary">{item.kategori}</span>}
          {item.programKeahlian && <span className="inline-flex rounded-full bg-dark-100 px-2.5 py-1 text-[10px] font-bold text-dark-600">{item.programKeahlian}</span>}
        </div>

        <div>
          <h3 className="text-lg font-extrabold leading-snug text-dark-900">{item.judul}</h3>
          <p className="mt-1 break-all text-xs text-dark-500">/{item.slug}</p>
        </div>

        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-[11px] font-bold uppercase tracking-wide text-dark-500">Nama tim</dt><dd className="mt-0.5 text-dark-800">{item.namaTim || '-'}</dd></div>
          <div><dt className="text-[11px] font-bold uppercase tracking-wide text-dark-500">Tanggal</dt><dd className="mt-0.5 text-dark-800">{item.tanggal ? formatDateOnly(item.tanggal) : '-'}</dd></div>
          <div><dt className="text-[11px] font-bold uppercase tracking-wide text-dark-500">Urutan tampil</dt><dd className="mt-0.5 text-dark-800">{item.urutan ?? 0}</dd></div>
          <div><dt className="text-[11px] font-bold uppercase tracking-wide text-dark-500">Jumlah anggota</dt><dd className="mt-0.5 text-dark-800">{members.length || (item.namaSiswa ? 1 : 0)} siswa</dd></div>
        </dl>

        <section>
          <h4 className="text-xs font-bold uppercase tracking-wide text-dark-500">Anggota proyek</h4>
          {members.length > 0 ? (
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {members.map((member, index) => (
                <li key={member.id || `${member.nama}-${index}`} className="rounded-xl border border-dark-200 bg-dark-50 px-3 py-2">
                  <p className="text-sm font-bold text-dark-900">{member.nama}</p>
                  <p className="mt-0.5 text-xs text-dark-600">{[member.kelas, member.programKeahlian].filter(Boolean).join(' · ') || 'Kelas/jurusan belum diisi'}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-dark-500">{item.namaSiswa ? item.namaSiswa : 'Belum ada anggota terdaftar.'}</p>
          )}
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wide text-dark-500">Thumbnail</h4>
            <ContentImage src={item.thumbnailUrl} alt={`Thumbnail ${item.judul}`} className="mt-2 aspect-video w-full rounded-xl object-cover" variant="umum" />
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wide text-dark-500">Gambar utama</h4>
            <ContentImage src={item.gambarUtamaUrl} alt={`Gambar utama ${item.judul}`} className="mt-2 aspect-video w-full rounded-xl object-cover" variant="umum" />
          </div>
        </section>

        {item.ringkasan && (
          <section>
            <h4 className="text-xs font-bold uppercase tracking-wide text-dark-500">Ringkasan</h4>
            <p className="mt-2 text-sm leading-relaxed text-dark-700">{item.ringkasan}</p>
          </section>
        )}

        <section>
          <h4 className="text-xs font-bold uppercase tracking-wide text-dark-500">Deskripsi</h4>
          <RichContent className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-dark-700" value={item.deskripsi} />
        </section>

        {item.teknologi && (
          <section>
            <h4 className="text-xs font-bold uppercase tracking-wide text-dark-500">Teknologi</h4>
            <div className="mt-2 flex flex-wrap gap-2">
              {String(item.teknologi).split(',').map((technology) => technology.trim()).filter(Boolean).map((technology) => (
                <span key={technology} className="rounded-full bg-dark-100 px-3 py-1.5 text-xs font-semibold text-dark-600">{technology}</span>
              ))}
            </div>
          </section>
        )}

        <section>
          <h4 className="text-xs font-bold uppercase tracking-wide text-dark-500">Galeri foto</h4>
          {images.length > 0 ? (
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {images.map((image, index) => (
                <ContentImage key={image.id || `${image.imageUrl}-${index}`} src={image.imageUrl} alt={image.altText || `Galeri ${index + 1} ${item.judul}`} className="aspect-video w-full rounded-xl object-cover" variant="umum" />
              ))}
            </div>
          ) : (
            <p className="mt-2 text-xs text-dark-500">Belum ada foto galeri.</p>
          )}
        </section>

        <section className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wide text-dark-500">URL demo</h4>
            {safeExternalHref(item.demoUrl) ? <a href={safeExternalHref(item.demoUrl)} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-primary underline underline-offset-2">{item.demoUrl}</a> : <p className="mt-1 text-dark-500">-</p>}
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wide text-dark-500">URL repository</h4>
            {safeExternalHref(item.repositoryUrl) ? <a href={safeExternalHref(item.repositoryUrl)} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-primary underline underline-offset-2">{item.repositoryUrl}</a> : <p className="mt-1 text-dark-500">-</p>}
          </div>
        </section>
      </div>

      <div className="mt-5 flex flex-col-reverse gap-2 border-t border-dark-100 pt-4 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className="rounded-lg border border-dark-200 px-4 py-2.5 text-xs font-bold text-dark-600 hover:border-dark-400">Tutup</button>
        <button type="button" onClick={onEdit} className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-800">
          <Pencil className="h-4 w-4" aria-hidden="true" />Edit Proyek
        </button>
      </div>
    </AdminModal>
  );
};

export default ProjectDetailModal;