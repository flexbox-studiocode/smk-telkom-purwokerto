import { Link } from 'react-router-dom';
import ContentImage from '../ContentImage';
import { hallOfFameLinkState } from './hallOfFameNavigation';

// Satu sumber markup card Hall of Fame untuk halaman publik dan preview admin.
// `public` memakai ukuran container-query milik karosel landing; `preview`
// memakai ukuran tetap agar card yang sama tetap proporsional di dalam modal.
const VARIANTS = {
  public: {
    card: 'flex w-full min-w-0 flex-col items-center rounded-[20px] bg-white px-3 pb-4 pt-3 text-center shadow-[0_0_24px_rgba(130,130,130,0.25)] sm:min-h-84 sm:w-[calc((100%-1.25rem)/2)] sm:pb-6 sm:pt-4 lg:min-h-[20.12cqw] lg:w-[15.3471cqw] lg:shrink-0 lg:rounded-[1.0846cqw] lg:px-[1.0846cqw] lg:pb-[2.061cqw] lg:pt-[0.8134cqw]',
    photo: 'size-24 shrink-0 rounded-full object-cover object-top lg:size-[6.5629cqw]',
    name: 'mt-2 text-sm font-bold leading-tight text-black sm:mt-3 lg:mt-[0.5423cqw] lg:text-[clamp(0.75rem,1.0846cqw,1.25rem)]',
    meta: 'mt-0.5 text-xs font-medium leading-snug text-black/70 sm:mt-1 lg:text-[clamp(0.6875rem,0.8677cqw,1rem)]',
    detail: 'mt-3 flex flex-col items-center sm:mt-auto sm:pt-5 lg:pt-[0.7592cqw]',
    logo: 'h-9 w-20 object-contain lg:h-[2.4403cqw] lg:w-[2.603cqw]',
    achievement: 'mt-1.5 text-xs font-medium leading-snug text-black/70 sm:mt-2 lg:text-[clamp(0.6875rem,0.8677cqw,1rem)]',
  },
  preview: {
    card: 'flex w-full min-w-0 flex-col items-center rounded-[20px] bg-white px-5 pb-7 pt-5 text-center shadow-[0_0_24px_rgba(130,130,130,0.25)]',
    photo: 'size-28 shrink-0 rounded-full object-cover object-top',
    name: 'mt-4 text-lg font-bold leading-tight text-black',
    meta: 'mt-1 text-sm font-medium leading-snug text-black/70',
    detail: 'mt-5 flex flex-col items-center',
    logo: 'h-12 w-24 object-contain',
    achievement: 'mt-2 text-sm font-medium leading-snug text-black/70',
  },
};

// `origin` adalah pathname halaman asal (mis. '/' dari Beranda, '/prestasi' dari
// Prestasi). Hanya rute internal yang diizinkan yang akan diteruskan sebagai
// location state; nilai lain diabaikan sehingga bukan kanal redirect.
const HallOfFameCard = ({ person, variant = 'public', origin = null }) => {
  const styles = VARIANTS[variant] ?? VARIANTS.public;
  const achievement = person.jenisProfil === 'pelajar'
    ? (person.aktivitasSekarang || person.prestasi)
    : person.jabatanSekarang;
  const meta = [person.programKeahlian, person.kelas, person.tahunLulus ? `Lulus ${person.tahunLulus}` : null]
    .filter(Boolean)
    .join(' · ');
  const showDetails = Boolean(achievement || person.namaInstansi || person.logoInstansiUrl);

  const content = (
    <>
      <ContentImage
        variant="orang"
        src={person.fotoUrl}
        alt={person.nama}
        loading={variant === 'public' ? 'lazy' : undefined}
        className={styles.photo}
      />
      <h3 className={styles.name}>{person.nama}</h3>
      {meta && <p className={styles.meta}>{meta}</p>}
      {showDetails && (
        <div className={styles.detail}>
          <ContentImage
            variant="umum"
            src={person.logoInstansiUrl}
            alt={person.namaInstansi ? `Logo ${person.namaInstansi}` : 'Logo instansi belum tersedia'}
            className={styles.logo}
          />
          {(achievement || person.namaInstansi) && (
            <p className={styles.achievement}>
              {achievement}
              {achievement && person.namaInstansi && <br />}
              {person.namaInstansi}
            </p>
          )}
        </div>
      )}
    </>
  );

  // Preview admin tidak pernah navigasi ke profil publik.
  if (variant === 'preview' || !person.slug) return <article className={styles.card}>{content}</article>;
  return (
    <Link
      to={`/hall-of-fame/${encodeURIComponent(person.slug)}`}
      state={hallOfFameLinkState(origin)}
      aria-label={`Lihat profil ${person.nama}`}
      className={`${styles.card} transition-transform hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white`}
    >
      {content}
    </Link>
  );
};

export default HallOfFameCard;
