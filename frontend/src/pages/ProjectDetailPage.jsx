import { useEffect, useState } from 'react';
import { ExternalLink, Code2, ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import ContentImage from '../components/ContentImage';
import RichContent from '../components/RichContent';
import PublicDataState from '../components/PublicDataState';
import { getStudentProjectBySlug } from '../services/studentProjectService';
import { formatDateOnly } from '../utils/date';
import { safeExternalHref } from '../utils/externalUrl';
import { applyPageMetadata, detailDescription } from '../utils/seo';

const ProjectDetailPage = () => {
  const { slug } = useParams();
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    // Reset request state before loading new slug.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError('');
    getStudentProjectBySlug(slug).then((data) => {
      if (active) setItem(data);
    }).catch((requestError) => {
      if (active) setError(requestError?.message || 'Proyek tidak ditemukan.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);

  useEffect(() => {
    if (!item) return;
    applyPageMetadata({ pathname: `/jurusan/project/${item.slug}`, title: `${item.judul} | SMK Telkom Purwokerto`, description: detailDescription({ title: item.judul, lead: item.ringkasan || '' }), indexable: true });
  }, [item]);

  return (
    <MainLayout>
      <main className="bg-white py-8 lg:py-12">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h1 className="sr-only">{item?.judul || 'Project Showcase Siswa'}</h1>
          {loading || error ? <PublicDataState loading={loading} error={error} onRetry={() => window.location.reload()} emptyMessage="Proyek tidak ditemukan." /> : item && (
            <article>
              <nav aria-label="Jejak navigasi" className="flex flex-wrap items-center gap-2 text-xs text-primary"><Link to="/">Beranda</Link><span>/</span><Link to="/jurusan">Jurusan</Link><span>/</span><span aria-current="page" className="text-dark-500">{item.judul}</span></nav>
              <div className="mt-6 flex flex-wrap gap-2 text-xs font-semibold">
                {item.kategori && <span className="rounded bg-primary-50 px-2.5 py-1 text-primary">{item.kategori}</span>}
                {item.programKeahlian && <span className="rounded bg-dark-100 px-2.5 py-1 text-dark-600">{item.programKeahlian}</span>}
              </div>
              <h2 className="mt-4 font-heading text-3xl font-extrabold leading-tight text-dark-900 sm:text-4xl">{item.judul}</h2>
              {(item.namaSiswa || item.namaTim || item.tanggal || item.members?.length) && <p className="mt-2 text-sm text-dark-500">{[item.namaTim || item.members?.[0]?.nama || item.namaSiswa, item.tanggal ? formatDateOnly(item.tanggal) : null].filter(Boolean).join(' · ')}</p>}
              <div className="mt-7 overflow-hidden rounded-2xl"><ContentImage src={item.gambarUtamaUrl || item.thumbnailUrl} alt={item.judul} className="aspect-video w-full object-cover" /></div>
              {item.ringkasan && <p className="mt-7 text-base font-medium leading-relaxed text-dark-700">{item.ringkasan}</p>}
              <RichContent value={item.deskripsi} className="mt-5 text-sm leading-relaxed text-dark-700" />
               {item.members?.length > 0 && <section className="mt-8"><h2 className="font-heading text-lg font-extrabold text-dark-900">Tim Pengembang / Anggota Proyek</h2><ul className="mt-3 grid gap-3 sm:grid-cols-2">{item.members.map((member) => <li key={member.id} className="rounded-xl border border-dark-200 bg-dark-50 px-4 py-3"><p className="text-sm font-bold text-dark-900">{member.nama}</p>{[member.kelas, member.programKeahlian].filter(Boolean).length > 0 && <p className="mt-1 text-xs text-dark-600">{[member.kelas, member.programKeahlian].filter(Boolean).join(' ? ')}</p>}</li>)}</ul></section>}
              {item.teknologi && <section className="mt-8"><h2 className="font-heading text-lg font-extrabold text-dark-900">Teknologi</h2><div className="mt-3 flex flex-wrap gap-2">{String(item.teknologi).split(',').map((technology) => technology.trim()).filter(Boolean).map((technology) => <span key={technology} className="rounded-full bg-dark-100 px-3 py-1.5 text-xs font-semibold text-dark-600">{technology}</span>)}</div></section>}
              {(safeExternalHref(item.demoUrl) || safeExternalHref(item.repositoryUrl)) && <div className="mt-8 flex flex-wrap gap-3">{safeExternalHref(item.demoUrl) && <a href={item.demoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-xs font-bold text-white hover:bg-primary-800">Lihat Demo <ExternalLink className="h-4 w-4" /></a>}{safeExternalHref(item.repositoryUrl) && <a href={item.repositoryUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-dark-200 px-5 py-3 text-xs font-bold text-dark-700 hover:border-primary hover:text-primary"><Code2 className="h-4 w-4" />Repository</a>}</div>}
              {item.images?.length > 0 && <section className="mt-10"><h2 className="font-heading text-lg font-extrabold text-dark-900">Galeri Proyek</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">{item.images.map((image) => <ContentImage key={image.id} src={image.imageUrl} alt={image.altText || `Galeri ${item.judul}`} className="aspect-video w-full rounded-xl object-cover" />)}</div></section>}
              <Link to="/jurusan" className="mt-10 inline-flex items-center gap-2 rounded-full border border-dark-200 bg-white px-6 py-3 text-xs font-semibold text-dark-700 hover:border-primary hover:text-primary"><ArrowLeft className="h-4 w-4" />Kembali ke Jurusan</Link>
            </article>
          )}
        </div>
      </main>
    </MainLayout>
  );
};

export default ProjectDetailPage;