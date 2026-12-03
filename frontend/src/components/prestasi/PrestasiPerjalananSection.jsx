import { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { getHallOfFame } from '../../services/hallOfFameService';
import HallOfFameCard from '../hall-of-fame/HallOfFameCard';
import PrestasiHallDecoration from './PrestasiHallDecoration';
import star from '../../assets/prestasi-remake/AntDesignStarFilled.svg';
import previousIcon from '../../assets/prestasi-remake/Group65.svg';

// Karosel Hall of Fame halaman Prestasi. Sumber datanya sama dengan beranda
// (GET /api/hall-of-fame, hanya status published), bukan data statis.
const PrestasiPerjalananSection = ({ initialItems }) => {
  const { t } = useLanguage();
  const [people, setPeople] = useState(initialItems || []);
  const [loading, setLoading] = useState(!initialItems);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [start, setStart] = useState(0);
  const [perPage, setPerPage] = useState(3);

  useEffect(() => {
    if (initialItems) return undefined;
    let active = true;
    getHallOfFame({ limit: 50 })
      .then(({ data }) => { if (active) { setPeople(data); setStart(0); } })
      .catch(() => active && setError('Hall of Fame belum dapat dimuat. Silakan coba lagi nanti.'))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [retry, initialItems]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const tablet = window.matchMedia('(min-width: 640px)');
    const update = () => setPerPage(desktop.matches ? 3 : tablet.matches ? 2 : 1);
    update();
    desktop.addEventListener('change', update);
    tablet.addEventListener('change', update);
    return () => {
      desktop.removeEventListener('change', update);
      tablet.removeEventListener('change', update);
    };
  }, []);

  const shown = people.slice(start, start + perPage);
  const canPrev = start > 0;
  const canNext = start + perPage < people.length;
  const canMove = canNext || canPrev;
  const move = (step) => {
    setStart((current) => Math.min(Math.max(current + step * perPage, 0), Math.max(people.length - perPage, 0)));
  };

  return (
    <section id="hall-of-fame" aria-labelledby="hall-of-fame-title" className="relative isolate overflow-hidden bg-[#cd091d] py-6 font-[family-name:var(--font-poppins)] [container-type:inline-size] lg:pb-[1.6811cqw] lg:pt-[1.3015cqw]">
      <PrestasiHallDecoration />
      <h2 id="hall-of-fame-title" className="relative flex items-center justify-center gap-2 text-2xl font-extrabold leading-tight text-white lg:gap-[0.4338cqw] lg:text-[2.603cqw]">
        <span aria-hidden="true" className="relative block size-6 lg:size-[2.17cqw]">
          <img src={star} alt="" className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 -rotate-12 scale-[0.6] lg:scale-[calc(100cqw/1844px)]" />
        </span>
        {t('Hall of Fame')}
        <span className="relative block size-6 lg:size-[2.17cqw]">
          <img src={star} alt="" aria-hidden="true" className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 scale-[0.6] lg:scale-[calc(100cqw/1844px)]" />
        </span>
      </h2>

      {loading ? (
        <p role="status" className="relative py-8 text-center text-sm text-white">{t('Memuat Hall of Fame...')}</p>
      ) : error ? (
        <div role="alert" className="relative mx-auto mt-6 max-w-xl rounded-xl bg-white/10 px-4 py-4 text-center text-sm text-white">
          <p>{t(error)}</p>
          <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-3 min-h-11 rounded-full border border-white px-5 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">{t('Coba lagi')}</button>
        </div>
      ) : people.length ? (
        <div className="relative mx-auto mt-6 w-[92%] max-w-[1512px] lg:mt-[1.3557cqw] lg:w-[82%]">
          <div id="hall-of-fame-cards" role="group" aria-roledescription={t('Karusel')} aria-label={t('Hall of Fame')} tabIndex={canMove ? 0 : undefined} onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return;
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault();
              move(event.key === 'ArrowLeft' ? -1 : 1);
            }
          }} className="mx-auto flex w-[75%] items-stretch justify-center gap-5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:w-[80%] lg:w-full lg:gap-[3.1453cqw]">
            {shown.map((person) => <HallOfFameCard key={person.id || person.slug} person={person} variant="public" origin="/prestasi" />)}
          </div>
          {canMove && [-1, 1].map((step) => (
            <button key={step} type="button" onClick={() => move(step)} disabled={step < 0 ? !canPrev : !canNext} aria-controls="hall-of-fame-cards" aria-label={t(step < 0 ? 'Alumni sebelumnya' : 'Alumni berikutnya')} className={`absolute top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:cursor-default disabled:opacity-60 lg:size-[3.9046cqw] ${step < 0 ? 'left-0 lg:-left-[0.1627cqw]' : 'right-0 lg:-right-[0.1627cqw]'}`}>
              <span className={`relative block size-full ${step > 0 ? 'rotate-180' : ''}`}>
                <img src={previousIcon} alt="" aria-hidden="true" className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 scale-[0.55] lg:scale-[calc(100cqw/1844px)]" />
              </span>
            </button>
          ))}
          <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">{shown.map((person) => person.nama).join(', ')}</p>
        </div>
      ) : <p className="relative py-8 text-center text-sm text-white">{t('Profil Hall of Fame belum tersedia.')}</p>}
    </section>
  );
};

export default PrestasiPerjalananSection;
