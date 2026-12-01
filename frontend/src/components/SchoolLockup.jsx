import lockup from '../assets/fasilitas/hero-logo.png';
import './SchoolLockup.css';

// The symbol stays a bitmap so browser dark modes keep the brand red and grey.
// The lettering is painted as text (see the CSS) so those same modes turn it light.
const SchoolLockup = ({ className = '' }) => (
  <span role="img" aria-label="SMK Telkom Purwokerto" className={`school-lockup ${className}`}>
    <span className="school-lockup-symbol"><img src={lockup} alt="" width="1000" height="287" /></span>
    <span aria-hidden="true" className="school-lockup-text">{' '.repeat(99)}</span>
  </span>
);

export default SchoolLockup;
