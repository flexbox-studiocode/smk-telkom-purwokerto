import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft, Building2, CalendarDays, GraduationCap, Link2, Sparkles,
} from 'lucide-react';
import MainLayout from '../layouts/MainLayout';
import ContentImage from '../components/ContentImage';
import PublicDataState from '../components/PublicDataState';
import RichContent from '../components/RichContent';
import { getHallOfFame, getHallOfFameBySlug } from '../services/hallOfFameService';
import { resolveHallOfFameOrigin } from '../components/hall-of-fame/hallOfFameNavigation';
import { applyPageMetadata } from '../utils/seo';
import { richTextToPlain } from '../utils/richText';

// Ikon kecil untuk baris identitas. Kunci mengikuti nama field profil.
const FACT_ICONS = {
  programKeahlian: GraduationCap,
  kelas: GraduationCap,
  tahunLulus: CalendarDays,
  namaInstansi: Building2,
};

const HallOfFameDetailPage = ({ initialPerson = null }) => {
  const { slug } = useParams();
  const location = useLocation();
  // Tombol kembali mengikuti halaman asal profil dibuka. State yang tidak valid
  // (URL eksternal, path sembarang, atau pengunjung langsung) jatuh ke Beranda.
  const origin = resolveHallOfFameOrigin(location.state?.from);
  const [person, setPerson] = useState(initialPerson);
  const [status, setStatus] = useState(initialPerson ? 'ready' : 'loading');
  const [related, setRelated] = useState([]);
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    if (initialPerson) return undefined;
    let active = true;
    getHallOfFameBySlug(slug).then((data) => {
      if (!active) return;
      setPerson(data);
      setStatus('ready');
      const summary = richTextToPlain(data.deskripsi) || data.prestasi || data.jabatanSekarang
        || data.aktivitasSekarang || `${data.nama} — ${data.jenisProfil === 'pelajar' ? 'pelajar' : 'alumni'} SMK Telkom Purwokerto.`;
      const description = summary.replace(/\s+/g, ' ').trim().slice(0, 300);
      applyPageMetadata({ pathname: `/hall-of-fame/${data.slug}`, title: `${data.nama} | Hall of Fame SMK Telkom Purwokerto`, description, indexable: true });
      // applyPageMetadata selalu memakai OG_IMAGE sekolah; untuk profil yang
      // punya foto sendiri, pakai foto itu sebagai gambar berbagi.
      const image = data.fotoUrl && /^https?:\/\//.test(data.fotoUrl) ? data.fotoUrl : null;
      if (image) {
        const upsert = (selector, attributes) => {
          const node = document.head.querySelector(selector) || document.head.appendChild(document.createElement('meta'));
          Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
        };
        upsert('meta[property="og:image"]', { property: 'og:image', content: image });
        upsert('meta[name="twitter:image"]', { name: 'twitter:image', content: image });
      }
      // Profil lain untuk tautan internal. Gagal memuat daftar tidak boleh
      // merusak halaman detail yang sudah tampil.
      getHallOfFame({ limit: 12 }).then(({ data: list }) => {
        if (active) setRelated(list.filter((item) => item.slug !== data.slug).slice(0, 3));
      }).catch(() => { if (active) setRelated([]); });
    }).catch(() => {
      if (!active) return;
      setPerson(null);
      setStatus('error');
      applyPageMetadata({ pathname: `/hall-of-fame/${slug}`, title: 'Profil Hall of Fame tidak ditemukan | SMK Telkom Purwokerto', description: 'Profil Hall of Fame yang Anda cari tidak tersedia.', indexable: false });
    });
    return () => { active = false; };
  }, [slug, requestVersion, initialPerson]);

  const isPelajar = person?.jenisProfil === 'pelajar';
  const roleText = isPelajar ? person?.aktivitasSekarang : person?.jabatanSekarang;
  const linkedin = person?.linkedinUrl && /^https?:\/\//.test(person.linkedinUrl) ? person.linkedinUrl : null;
  const facts = person ? [
    ['programKeahlian', 'Program keahlian'],
    isPelajar ? ['kelas', 'Kelas saat ini'] : ['tahunLulus', 'Tahun lulus'],
  ].filter(([key]) => person[key] !== null && person[key] !== undefined && person[key] !== '') : [];
  const hasInstitution = Boolean(person && (person.namaInstansi || person.logoInstansiUrl));

  return (
    <MainLayout>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-sm font-medium text-dark-500">
          <Link to="/" className="rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d] hover:text-[#cd091d]">Beranda</Link>
          <span aria-hidden="true">/</span>
          <Link
            to={origin.path === '/' ? '/#hall-of-fame' : origin.path}
            className="rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d] hover:text-[#cd091d]"
          >
            Hall of Fame
          </Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="text-dark-900">{person?.nama || 'Detail profil'}</span>
        </nav>

        {status === 'error' ? (
          <PublicDataState
            loading={false}
            error="Profil Hall of Fame tidak ditemukan atau belum dipublikasikan."
            onRetry={() => setRequestVersion((value) => value + 1)}
            label="profil Hall of Fame"
          />
        ) : status === 'loading' ? (
          <PublicDataState loading label="profil Hall of Fame" />
        ) : person && (
          <div className="space-y-8">
            <article className="overflow-hidden rounded-3xl border border-red-100 bg-white shadow-[0_24px_70px_-32px_rgba(15,23,42,0.4)]">
              <div className="grid gap-8 p-6 sm:p-9 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-10 lg:p-10">
                <div className="mx-auto w-full max-w-[320px] lg:mx-0">
                  <div className="relative">
                    <span aria-hidden="true" className="absolute -inset-2 rounded-[30px] bg-gradient-to-br from-red-100 via-white to-red-50" />
                    <ContentImage
                      variant="orang"
                      src={person.fotoUrl}
                      alt={`Foto ${person.nama}`}
                      loading="eager"
                      className="relative aspect-[4/5] w-full rounded-3xl object-cover object-top"
                    />
                  </div>
                </div>

                <div className="flex min-w-0 flex-col">
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-red-50 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-[#cd091d]">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    {isPelajar ? 'Pelajar berprestasi' : 'Alumni'}
                  </span>
                  <h1 className="mt-4 break-words text-3xl font-extrabold leading-tight text-dark-900 sm:text-4xl lg:text-[2.75rem]">{person.nama}</h1>
                  {roleText && <p className="mt-3 text-lg font-semibold text-dark-600">{roleText}</p>}

                  {facts.length > 0 && (
                    <dl className="mt-6 grid gap-3 sm:grid-cols-2">
                      {facts.map(([key, label]) => {
                        const Icon = FACT_ICONS[key] || GraduationCap;
                        return (
                          <div key={key} className="flex items-start gap-3 rounded-2xl bg-red-50/60 px-4 py-3">
                            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#cd091d]" aria-hidden="true" />
                            <div className="min-w-0">
                              <dt className="text-xs font-semibold uppercase tracking-wide text-dark-500">{label}</dt>
                              <dd className="mt-0.5 break-words font-bold text-dark-900">{String(person[key])}</dd>
                            </div>
                          </div>
                        );
                      })}
                    </dl>
                  )}

                  {hasInstitution && (
                    <div className="mt-6 flex items-center gap-4 rounded-2xl border border-red-100 bg-red-50/40 px-4 py-3">
                      {person.logoInstansiUrl && (
                        <ContentImage
                          variant="umum"
                          src={person.logoInstansiUrl}
                          alt={person.namaInstansi ? `Logo ${person.namaInstansi}` : 'Logo instansi'}
                          className="h-12 w-20 shrink-0 object-contain"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wide text-dark-500">{isPelajar ? 'Organisasi/instansi' : 'Instansi saat ini'}</p>
                        <p className="truncate font-bold text-dark-900">{person.namaInstansi || 'Instansi terdaftar'}</p>
                      </div>
                    </div>
                  )}

                  {linkedin && (
                    <div className="mt-6">
                      <a
                        href={linkedin}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#cd091d] px-5 py-2.5 font-semibold text-white transition-colors hover:bg-[#a8071a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d]"
                      >
                        <Link2 className="h-4 w-4" aria-hidden="true" />
                        Profil LinkedIn
                      </a>
                    </div>
                  )}

                  <div className="mt-6 hidden lg:block">
                    <Link
                      to={origin.path}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-red-200 bg-white px-5 py-2.5 text-sm font-bold text-[#a8071a] transition-colors hover:border-[#cd091d] hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d] active:bg-red-100"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      {origin.label}
                    </Link>
                  </div>
                </div>
              </div>

              {(person.prestasi || person.deskripsi) && (
                <div className="border-t border-red-100 bg-[#fffafb] p-6 sm:p-9 lg:p-10">
                  {person.prestasi && (
                    <section aria-labelledby="hof-prestasi">
                      <h2 id="hof-prestasi" className="text-xl font-extrabold text-dark-900">Prestasi dan pencapaian</h2>
                      <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-dark-600">{person.prestasi}</p>
                    </section>
                  )}
                  {person.deskripsi && (
                    <section aria-labelledby="hof-deskripsi" className={person.prestasi ? 'mt-10' : ''}>
                      <h2 id="hof-deskripsi" className="text-xl font-extrabold text-dark-900">
                        {isPelajar ? 'Tentang profil' : 'Perjalanan karier'}
                      </h2>
                      <RichContent value={person.deskripsi} className="mt-3 text-base text-dark-600" />
                    </section>
                  )}
                </div>
              )}
            </article>

            {related.length > 0 && (
              <section aria-labelledby="hof-lainnya" className="rounded-3xl border border-dark-100 bg-white p-6 shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)] sm:p-8">
                <h2 id="hof-lainnya" className="text-lg font-extrabold text-dark-900">Profil Hall of Fame lainnya</h2>
                <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {related.map((item) => (
                    <li key={item.id || item.slug}>
                      <Link
                        to={`/hall-of-fame/${encodeURIComponent(item.slug)}`}
                        state={{ from: origin.path }}
                        className="group flex items-center gap-4 rounded-2xl border border-dark-100 bg-white p-3 transition-all hover:-translate-y-0.5 hover:border-red-200 hover:shadow-[0_16px_40px_-28px_rgba(15,23,42,0.4)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d]"
                      >
                        <ContentImage
                          variant="orang"
                          src={item.fotoUrl}
                          alt={item.nama}
                          loading="lazy"
                          className="h-16 w-16 shrink-0 rounded-2xl object-cover object-top"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-bold text-dark-900 group-hover:text-[#cd091d]">{item.nama}</p>
                          <p className="mt-0.5 truncate text-xs text-dark-500">
                            {[item.jenisProfil === 'pelajar' ? 'Pelajar' : 'Alumni', item.programKeahlian].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <p className="text-center text-sm lg:hidden">
              <Link
                to={origin.path}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-red-200 bg-white px-5 py-2.5 font-bold text-[#a8071a] transition-colors hover:border-[#cd091d] hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d] active:bg-red-100"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {origin.label}
              </Link>
            </p>
          </div>
        )}
      </div>
    </MainLayout>
  );
};

export default HallOfFameDetailPage;
