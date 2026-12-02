import { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Link } from 'react-router-dom';
import ContentImage from '../ContentImage';
import PrestasiCarousel from '../PrestasiCarousel';
import { getStudentProjects } from '../../services/studentProjectService';

const JurusanShowcaseSection = () => {
  const { t, language } = useLanguage();
  const [items, setItems] = useState([]);

  useEffect(() => {
    let active = true;
    getStudentProjects({ limit: 16 }).then(({ data }) => {
      if (active) setItems(data);
    }).catch(() => { if (active) setItems([]); });
    return () => { active = false; };
  }, []);

  if (!items.length) return null;

  return (
    <section className="overflow-hidden bg-white py-8 lg:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 [container-type:inline-size]">
        <h2 className="font-heading text-[clamp(1.25rem,2.296cqw,2.5rem)] font-extrabold text-dark-900">
          {language === 'en' ? t('Student Project Showcase') : <>Pameran <span className="text-primary">Proyek Siswa</span></>}
        </h2>
        <PrestasiCarousel items={items} showIndicators={false} labels={{ previous: 'Project sebelumnya', next: 'Project berikutnya', slide: 'Ke slide project {number}' }} renderCard={(item) => (
          <Link to={`/jurusan/project/${item.slug}`} className="block h-full overflow-hidden rounded-2xl border border-dark-100 bg-white shadow-card transition-transform hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-primary">
            <div className="relative">
              <ContentImage src={item.thumbnailUrl || item.gambarUtamaUrl} alt={item.judul} className="w-full aspect-[16/10] object-cover object-top" />
              {item.kategori && <span className="absolute bottom-2 left-2 rounded bg-primary px-2 py-1 text-[9px] font-bold text-white">{item.kategori}</span>}
            </div>
            <h3 className="px-4 pt-3 font-heading text-sm font-bold leading-snug text-dark-900">{item.judul}</h3>
            <p className="px-4 pb-4 pt-2 text-xs leading-relaxed text-dark-500">{item.ringkasan || item.namaTim || (item.members?.length > 1 ? `Dikerjakan oleh ${item.members.length} siswa` : item.members?.[0]?.nama) || item.namaSiswa || ''}</p>
          </Link>
        )} />
      </div>
    </section>
  );
};

export default JurusanShowcaseSection;