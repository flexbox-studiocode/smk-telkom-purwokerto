import ContentImage from '../ContentImage';
import schoolLogo from '../../assets/landing/logo-smk-telkom-purwokerto.png';
import './hall-of-fame-card.css';

// Satu komponen kartu Hall of Fame untuk preview admin, export PNG/PDF, dan print.
// Boleh dipakai lebih dari satu instance sekaligus (portal berbeda).
//
// `photoPosition` mengatur framing foto (object-position) tanpa mengubah data
// profil. Default 50% 25% menjaga kepala/wajah tetap utuh pada foto portrait.
export default function HallOfFameExportCard({ person, id, photoPosition = '50% 25%' }) {
  const isPelajar = person.jenisProfil === 'pelajar';
  const typeLabel = isPelajar ? 'PELAJAR' : 'ALUMNI';
  const metaParts = [
    person.programKeahlian,
    isPelajar ? person.kelas : person.tahunLulus ? `Lulus ${person.tahunLulus}` : null,
  ].filter(Boolean);
  const roleText = isPelajar ? person.aktivitasSekarang : person.jabatanSekarang;
  const achievementText = (isPelajar && roleText && roleText !== person.prestasi) ? person.prestasi : null;
  const showInstitution = Boolean(person.namaInstansi || person.logoInstansiUrl);
  const cardId = id || 'hof-card-export';

  return (
    <article
      className="hof-card"
      id={cardId}
      aria-label={`Kartu profil ${person.nama}`}
      role="article"
    >
      {/* Header merah */}
      <header className="hof-card__header">
        {/* Dekorasi dikurung di layer sendiri agar tidak memotong foto. */}
        <div className="hof-card__decor" aria-hidden="true" />
        <div className="hof-card__brand">
          <span className="hof-card__brand-logo" aria-hidden="true">
            <img src={schoolLogo} alt="" width={88} height={88} />
          </span>
          <span className="hof-card__brand-text">
            <span className="hof-card__brand-name">SMK Telkom Purwokerto</span>
            <span className="hof-card__brand-sub">Hall of Fame</span>
          </span>
          <span className="hof-card__type">{typeLabel}</span>
        </div>

        <div className="hof-card__photo-wrap">
          <ContentImage
            variant="orang"
            src={person.fotoUrl}
            alt={person.nama}
            className="hof-card__photo"
            style={{ objectPosition: photoPosition }}
          />
        </div>
      </header>

      {/* Body */}
      <div className="hof-card__body">
        <h3 className="hof-card__name">{person.nama}</h3>

        {metaParts.length > 0 && (
          <p className="hof-card__meta">{metaParts.join(' · ')}</p>
        )}

        {roleText && (
          <p className="hof-card__role">{roleText}</p>
        )}

        {achievementText && (
          <p className="hof-card__achievement">{achievementText}</p>
        )}

        {showInstitution && (
          <div className="hof-card__instansi">
            {person.logoInstansiUrl && (
              <span className="hof-card__instansi-logo">
                <ContentImage
                  variant="umum"
                  src={person.logoInstansiUrl}
                  alt={person.namaInstansi ? `Logo ${person.namaInstansi}` : 'Logo instansi'}
                  className="hof-card__instansi-img"
                />
              </span>
            )}
            {person.namaInstansi && (
              <span className="hof-card__instansi-name">{person.namaInstansi}</span>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="hof-card__footer">
        <span className="hof-card__site">smktelkom-pwt.sch.id</span>
        <span className="hof-card__tag">#HallOfFame</span>
      </footer>
    </article>
  );
}
