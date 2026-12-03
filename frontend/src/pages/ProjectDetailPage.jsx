import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Code2, ArrowLeft, CalendarDays, GraduationCap, Layers, Users } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import ContentImage from '../components/ContentImage';
import RichContent from '../components/RichContent';
import PublicDataState from '../components/PublicDataState';
import { getStudentProjectBySlug } from '../services/studentProjectService';
import { formatDateOnly } from '../utils/date';
import { safeExternalHref } from '../utils/externalUrl';
import { applyPageMetadata, detailDescription } from '../utils/seo';
import { richTextToPlain } from '../utils/richText';

// Teknologi disimpan sebagai satu string berkoma; badge dipecah, dibersihkan,
// dan dideduplikasi tanpa mengubah urutan aslinya.
const parseTechnologies = (value) => {
  if (!value) return [];
  const list = Array.isArray(value) ? value : String(value).split(',');
  return [...new Set(list.map((item) => String(item).trim()).filter(Boolean))];
};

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
    applyPageMetadata({ pathname: `/jurusan/project/${item.slug}`, title: `${item.judul} | SMK Telkom Purwokerto`, description: detailDescription({ title: item.judul, lead: item.ringkasan || richTextToPlain(item.deskripsi) }), indexable: true });
    const image = [item.gambarUtamaUrl, item.thumbnailUrl].find((value) => value && /^https?:\/\//.test(value));
    if (image) {
      const upsert = (selector, attributes) => {
        const node = document.head.querySelector(selector) || document.head.appendChild(document.createElement('meta'));
        Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
      };
      upsert('meta[property="og:image"]', { property: 'og:image', content: image });
      upsert('meta[name="twitter:image"]', { name: 'twitter:image', content: image });
    }
  }, [item]);

  const members = item?.members || [];
  const technologies = useMemo(() => parseTechnologies(item?.teknologi), [item?.teknologi]);
  const images = item?.images || [];
  const mainImage = item?.gambarUtamaUrl || item?.thumbnailUrl;
  const demoHref = safeExternalHref(item?.demoUrl);
  const repoHref = safeExternalHref(item?.repositoryUrl);
  const teamLabel = [item?.namaTim, members[0]?.nama, item?.namaSiswa].filter(Boolean)[0];
  const hasDetails = Boolean(item?.ringkasan || item?.deskripsi);

  return (
    <MainLayout>
      <div className="bg-white py-8 lg:py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-10">
          <h1 className="sr-only">{item?.judul || 'Project Showcase Siswa'}</h1>
          {loading || error ? <PublicDataState loading={loading} error={error} onRetry={() => window.location.reload()} emptyMessage="Proyek tidak ditemukan." /> : item && (
            <div className="space-y-8">
              <nav aria-label="Jejak navigasi" className="flex flex-wrap items-center gap-2 text-sm font-medium text-dark-500">
                <Link to="/" className="rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d] hover:text-[#cd091d]">Beranda</Link>
                <span aria-hidden="true">/</span>
                <Link to="/jurusan" className="rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d] hover:text-[#cd091d]">Jurusan</Link>
                <span aria-hidden="true">/</span>
                <span aria-current="page" className="truncate text-dark-900">{item.judul}</span>
              </nav>

              {/* Hero proyek */}
              <article className="overflow-hidden rounded-3xl border border-red-100 bg-white shadow-[0_24px_70px_-32px_rgba(15,23,42,0.4)]">
                <div className="grid gap-8 p-6 sm:p-9 lg:grid-cols-2 lg:items-center lg:gap-10 lg:p-10">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      {item.kategori && <span className="rounded-full bg-red-50 px-3 py-1 uppercase tracking-wide text-[#cd091d]">{item.kategori}</span>}
                      {item.programKeahlian && <span className="rounded-full bg-dark-100 px-3 py-1 text-dark-600">{item.programKeahlian}</span>}
                    </div>
                    <h2 className="mt-4 break-words text-3xl font-extrabold leading-tight text-dark-900 sm:text-4xl">{item.judul}</h2>
                    {item.ringkasan && <p className="mt-4 text-base font-medium leading-relaxed text-dark-600">{item.ringkasan}</p>}
                    <dl className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm">
                      {teamLabel && (
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4 text-[#cd091d]" aria-hidden="true" />
                          <div>
                            <dt className="text-[11px] font-semibold uppercase tracking-wide text-dark-500">Tim / pembuat</dt>
                            <dd className="font-bold text-dark-800">{teamLabel}</dd>
                          </div>
                        </div>
                      )}
                      {item.tanggal && (
                        <div className="flex items-center gap-2">
                          <CalendarDays className="h-4 w-4 text-[#cd091d]" aria-hidden="true" />
                          <div>
                            <dt className="text-[11px] font-semibold uppercase tracking-wide text-dark-500">Tanggal</dt>
                            <dd className="font-bold text-dark-800">{formatDateOnly(item.tanggal)}</dd>
                          </div>
                        </div>
                      )}
                    </dl>
                    {(demoHref || repoHref) && (
                      <div className="mt-7 flex flex-wrap gap-3">
                        {demoHref && (
                          <a href={demoHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#cd091d] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#a8071a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d]">
                            Lihat Demo
                            <ExternalLink className="h-4 w-4" aria-hidden="true" />
                          </a>
                        )}
                        {repoHref && (
                          <a href={repoHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-dark-200 px-6 py-3 text-sm font-bold text-dark-700 transition-colors hover:border-[#cd091d] hover:text-[#cd091d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d]">
                            <Code2 className="h-4 w-4" aria-hidden="true" />
                            Repository
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="relative">
                    <span aria-hidden="true" className="absolute -inset-2 rounded-[30px] bg-gradient-to-br from-red-100 via-white to-red-50" />
                    <ContentImage
                      variant="umum"
                      src={mainImage}
                      alt={`Gambar utama proyek ${item.judul}`}
                      loading="eager"
                      className="relative aspect-video w-full rounded-3xl object-cover"
                    />
                  </div>
                </div>
              </article>

              {hasDetails && (
                <section aria-labelledby="project-tentang" className="rounded-3xl border border-dark-100 bg-white p-6 shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)] sm:p-9">
                  <h2 id="project-tentang" className="text-xl font-extrabold text-dark-900">Tentang Proyek</h2>
                  {item.ringkasan && <p className="mt-3 text-base leading-relaxed text-dark-700">{item.ringkasan}</p>}
                  {item.deskripsi && <RichContent value={item.deskripsi} className={`${item.ringkasan ? 'mt-5' : 'mt-3'} text-base text-dark-700`} />}
                </section>
              )}

              {members.length > 0 && (
                <section aria-labelledby="project-tim" className="rounded-3xl border border-dark-100 bg-white p-6 shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)] sm:p-9">
                  <h2 id="project-tim" className="flex items-center gap-2 text-xl font-extrabold text-dark-900">
                    <Users className="h-5 w-5 text-[#cd091d]" aria-hidden="true" />
                    Tim Pengembang / Anggota Proyek
                  </h2>
                  <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {members.map((member, index) => (
                      <li key={member.id || `${member.nama}-${index}`} className="rounded-2xl border border-dark-100 bg-dark-50/60 p-4">
                        <p className="text-base font-bold text-dark-900">{member.nama}</p>
                        {[member.kelas, member.programKeahlian].filter(Boolean).length > 0 && (
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-dark-600">
                            <GraduationCap className="h-3.5 w-3.5 text-dark-400" aria-hidden="true" />
                            {[member.kelas, member.programKeahlian].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {technologies.length > 0 && (
                <section aria-labelledby="project-teknologi" className="rounded-3xl border border-dark-100 bg-white p-6 shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)] sm:p-9">
                  <h2 id="project-teknologi" className="flex items-center gap-2 text-xl font-extrabold text-dark-900">
                    <Layers className="h-5 w-5 text-[#cd091d]" aria-hidden="true" />
                    Teknologi yang Digunakan
                  </h2>
                  <ul className="mt-5 flex flex-wrap gap-2">
                    {technologies.map((technology) => (
                      <li key={technology} className="rounded-full bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-[#a8071a]">{technology}</li>
                    ))}
                  </ul>
                </section>
              )}

              {images.length > 0 && (
                <section aria-labelledby="project-galeri" className="rounded-3xl border border-dark-100 bg-white p-6 shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)] sm:p-9">
                  <h2 id="project-galeri" className="text-xl font-extrabold text-dark-900">Galeri Proyek</h2>
                  <ul className="mt-5 grid gap-4 sm:grid-cols-2">
                    {images.map((image, index) => (
                      <li key={image.id || `${image.imageUrl}-${index}`}>
                        <ContentImage
                          variant="umum"
                          src={image.imageUrl}
                          alt={image.altText || `Galeri ${index + 1} proyek ${item.judul}`}
                          loading="lazy"
                          decoding="async"
                          className="aspect-video w-full rounded-2xl object-cover"
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <div className="pt-4 sm:pt-6">
                <Link
                  to="/jurusan"
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#cd091d] px-6 py-3 text-sm font-bold text-white shadow-[0_14px_30px_-14px_rgba(205,9,29,0.7)] transition-colors hover:bg-[#a8071a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d] active:bg-[#8f0616] sm:w-auto"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Kembali ke Jurusan
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
};

export default ProjectDetailPage;
