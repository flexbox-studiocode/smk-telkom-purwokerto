import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import ContentImage from '../components/ContentImage';
import PublicDataState from '../components/PublicDataState';
import { getHallOfFameBySlug } from '../services/hallOfFameService';
import { applyPageMetadata } from '../utils/seo';

const LABELS = {
  programKeahlian: 'Program keahlian',
  kelas: 'Kelas',
  tahunLulus: 'Tahun lulus',
  namaInstansi: 'Instansi',
};

const HallOfFameDetailPage = ({ initialPerson = null }) => {
  const { slug } = useParams();
  const [person, setPerson] = useState(initialPerson);
  const [status, setStatus] = useState(initialPerson ? 'ready' : 'loading');
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    if (initialPerson) return undefined;
    let active = true;
    getHallOfFameBySlug(slug).then((data) => {
      if (!active) return;
      setPerson(data);
      setStatus('ready');
      const summary = data.deskripsi || data.prestasi || data.jabatanSekarang || data.aktivitasSekarang
        || `${data.nama} — ${data.jenisProfil === 'pelajar' ? 'pelajar' : 'alumni'} SMK Telkom Purwokerto.`;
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
    }).catch(() => {
      if (!active) return;
      setPerson(null);
      setStatus('error');
      applyPageMetadata({ pathname: `/hall-of-fame/${slug}`, title: 'Profil Hall of Fame tidak ditemukan | SMK Telkom Purwokerto', description: 'Profil Hall of Fame yang Anda cari tidak tersedia.', indexable: false });
    });
    return () => { active = false; };
  }, [slug, requestVersion, initialPerson]);

  const facts = person ? Object.entries(LABELS).filter(([key]) => person[key] !== null && person[key] !== undefined && person[key] !== '') : [];
  const isPelajar = person?.jenisProfil === 'pelajar';
  const linkedin = person?.linkedinUrl && /^https?:\/\//.test(person.linkedinUrl) ? person.linkedinUrl : null;

  return (
    <MainLayout>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-sm font-medium text-dark-500">
          <Link to="/" className="rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d] hover:text-[#cd091d]">Beranda</Link>
          <span aria-hidden="true">/</span>
          <Link to="/prestasi" className="rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d] hover:text-[#cd091d]">Hall of Fame</Link>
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
          <article className="overflow-hidden rounded-3xl border border-red-100 bg-white shadow-[0_20px_60px_rgba(15,23,42,0.08)]">
            <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[260px_1fr]">
              <div className="mx-auto w-full max-w-64">
                <ContentImage variant="orang" src={person.fotoUrl} alt={person.nama} className="aspect-square w-full rounded-3xl object-cover object-top" />
              </div>
              <div className="min-w-0">
                <p className="inline-flex rounded-full bg-red-50 px-4 py-1 text-xs font-bold uppercase tracking-widest text-[#cd091d]">{isPelajar ? 'Pelajar' : 'Alumni'}</p>
                <h1 className="mt-3 text-3xl font-extrabold leading-tight text-dark-900 sm:text-4xl lg:text-5xl">{person.nama}</h1>
                {(person.jabatanSekarang || person.aktivitasSekarang) && <p className="mt-3 text-lg font-semibold text-dark-600">{person.jabatanSekarang || person.aktivitasSekarang}</p>}
                {facts.length > 0 && (
                  <dl className="mt-6 grid gap-4 sm:grid-cols-2">
                    {facts.map(([key, label]) => (
                      <div key={key} className="rounded-2xl bg-red-50/60 px-4 py-3">
                        <dt className="text-xs font-semibold uppercase tracking-wide text-dark-500">{label}</dt>
                        <dd className="mt-1 font-bold text-dark-900">{String(person[key])}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {(linkedin || person.logoInstansiUrl) && (
                  <div className="mt-6 flex flex-wrap items-center gap-4">
                    {person.logoInstansiUrl && <ContentImage variant="umum" src={person.logoInstansiUrl} alt={person.namaInstansi ? `Logo ${person.namaInstansi}` : 'Logo instansi'} className="h-12 w-24 object-contain" />}
                    {linkedin && <a href={linkedin} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full bg-[#cd091d] px-5 py-2 font-semibold text-white transition-colors hover:bg-[#a8071a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d]">LinkedIn</a>}
                  </div>
                )}
              </div>
            </div>
            {(person.prestasi || person.deskripsi) && (
              <div className="border-t border-red-100 bg-[#fffbfb] p-6 sm:p-10">
                {person.prestasi && (
                  <section aria-labelledby="hof-prestasi">
                    <h2 id="hof-prestasi" className="text-xl font-extrabold text-dark-900">Prestasi dan pencapaian</h2>
                    <p className="mt-2 whitespace-pre-line leading-relaxed text-dark-600">{person.prestasi}</p>
                  </section>
                )}
                {person.deskripsi && (
                  <section aria-labelledby="hof-deskripsi" className={person.prestasi ? 'mt-8' : ''}>
                    <h2 id="hof-deskripsi" className="text-xl font-extrabold text-dark-900">{isPelajar ? 'Tentang profil' : 'Perjalanan karier'}</h2>
                    <p className="mt-2 whitespace-pre-line leading-relaxed text-dark-600">{person.deskripsi}</p>
                  </section>
                )}
              </div>
            )}
          </article>
        )}

        <p className="mt-8 text-center text-sm">
          <Link to="/prestasi" className="font-semibold text-[#cd091d] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cd091d]">Lihat semua Hall of Fame</Link>
        </p>
      </div>
    </MainLayout>
  );
};

export default HallOfFameDetailPage;
