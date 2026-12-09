import { useCallback, useEffect, useRef, useState } from 'react';
import { History, LoaderCircle, LogOut, Menu, Search, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { canLeaveSettings } from '../../hooks/useUnsavedSettings';
import { useAuth } from '../../context/AuthContext';
import { adminProfil } from '../../data/dummyData';
import { searchDashboard } from '../../services/dashboardService';
import { apiErrorMessage } from '../../utils/apiError';
import telkomLogo from '../../assets/landing/logo-smk-telkom-purwokerto.png';

const MIN_KATA = 2;

const DashboardHeader = ({ onBukaMenu }) => {
  const [cari, setCari] = useState('');
  const [hasil, setHasil] = useState([]);
  const [buka, setBuka] = useState(false);
  const [mencari, setMencari] = useState(false);
  const [pesan, setPesan] = useState('');
  const [sorot, setSorot] = useState(-1);
  const { signOut, user } = useAuth();
  const navigate = useNavigate();
  const kotakRef = useRef(null);

  // Debounce: hasil dikirim ke backend, jumlah per kategori dibatasi server.
  useEffect(() => {
    const kata = cari.trim();
    let aktif = true;
    const timer = window.setTimeout(async () => {
      if (kata.length < MIN_KATA) {
        setHasil([]);
        setPesan('');
        setMencari(false);
        return;
      }
      setMencari(true);
      try {
        const data = await searchDashboard(kata);
        if (!aktif) return;
        setHasil(data);
        setPesan(data.length === 0 ? 'Tidak ada konten yang cocok.' : '');
      } catch (cause) {
        if (!aktif) return;
        setHasil([]);
        setPesan(apiErrorMessage(cause, 'Pencarian gagal. Coba lagi.'));
      } finally {
        if (aktif) setMencari(false);
      }
    }, kata.length < MIN_KATA ? 0 : 300);
    return () => { aktif = false; window.clearTimeout(timer); };
  }, [cari]);

  // Tutup dropdown saat klik di luar.
  useEffect(() => {
    const onKlikLuar = (event) => {
      if (kotakRef.current && !kotakRef.current.contains(event.target)) setBuka(false);
    };
    document.addEventListener('mousedown', onKlikLuar);
    return () => document.removeEventListener('mousedown', onKlikLuar);
  }, []);

  const keluar = async () => {
    if (!canLeaveSettings()) return;
    try {
      await signOut();
    } finally {
      navigate('/login', { replace: true });
    }
  };

  const bukaHasil = useCallback((item) => {
    if (!item) return;
    if (!canLeaveSettings()) return;
    setBuka(false);
    setCari('');
    navigate(item.to);
  }, [navigate]);

  const onKeyDown = (event) => {
    if (!buka || hasil.length === 0) {
      // Enter tanpa hasil tetap mengantar ke daftar berita dengan kata kunci,
      // supaya kotak ini tidak pernah jadi jalan buntu.
      if (event.key === 'Enter' && cari.trim().length >= MIN_KATA && canLeaveSettings()) {
        event.preventDefault();
        navigate(`/dashboard/berita?cari=${encodeURIComponent(cari.trim())}`);
        setBuka(false);
      }
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSorot((current) => (current + 1) % hasil.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSorot((current) => (current - 1 + hasil.length) % hasil.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      bukaHasil(hasil[sorot >= 0 ? sorot : 0]);
    } else if (event.key === 'Escape') {
      setBuka(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-dark-100 bg-white">
      <div className="flex items-center gap-3 px-4 py-3.5 sm:gap-5 sm:px-6">
        <button
          type="button"
          onClick={onBukaMenu}
          aria-label="Buka menu"
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-dark-600 transition-colors hover:bg-dark-100 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div ref={kotakRef} className="relative min-w-0 flex-1" role="search">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-dark-400" />
          <label htmlFor="cari-admin" className="sr-only">
            {adminProfil.placeholderCari}
          </label>
          <input
            id="cari-admin"
            type="search"
            value={cari}
            onChange={(event) => { setCari(event.target.value); setSorot(-1); setBuka(true); }}
            onFocus={() => setBuka(true)}
            onKeyDown={onKeyDown}
            placeholder={adminProfil.placeholderCari}
            autoComplete="off"
            aria-expanded={buka}
            aria-controls="hasil-cari-admin"
            className="w-full rounded-2xl border border-dark-200 py-3 pl-11 pr-10 text-xs font-light leading-[normal] tracking-[.03em] text-dark-800 outline-none transition-colors placeholder:text-dark-400 focus:border-primary"
          />
          {cari && (
            <button
              type="button"
              onClick={() => { setCari(''); setHasil([]); setPesan(''); }}
              aria-label="Bersihkan pencarian"
              className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-lg text-dark-400 hover:bg-dark-100 hover:text-dark-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {buka && cari.trim().length >= MIN_KATA && (
            <div id="hasil-cari-admin" role="listbox" className="absolute left-0 right-0 top-full z-40 mt-2 max-h-96 overflow-y-auto rounded-2xl border border-dark-100 bg-white py-2 shadow-lg">
              {mencari && (
                <p className="flex items-center gap-2 px-4 py-3 text-xs text-dark-500">
                  <LoaderCircle className="h-4 w-4 animate-spin" /> Mencari...
                </p>
              )}
              {!mencari && pesan && <p className="px-4 py-3 text-xs text-dark-500">{pesan}</p>}
              {!mencari && hasil.map((item, index) => (
                <button
                  key={`${item.type}-${item.id}`}
                  type="button"
                  role="option"
                  aria-selected={sorot === index}
                  onMouseEnter={() => setSorot(index)}
                  onClick={() => bukaHasil(item)}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${sorot === index ? 'bg-primary-50' : 'hover:bg-dark-50'}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-dark-800">{item.title}</span>
                    <span className="mt-0.5 block text-[10.67px] text-dark-500">{item.subtitle}</span>
                  </span>
                  <span className="flex-shrink-0 rounded-full bg-dark-100 px-2.5 py-1 text-[10px] font-bold text-dark-600">{item.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <Link
          to="/dashboard/riwayat-login"
          aria-label="Riwayat login"
          title="Riwayat login"
          className="relative flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-dark-600 transition-colors hover:bg-dark-100"
        >
          <History className="h-5 w-5" />
        </Link>

        <div className="flex flex-shrink-0 items-center gap-3">
          <img src={telkomLogo} alt="Logo SMK Telkom Purwokerto" width="40" height="40" className="h-10 w-10 rounded-full bg-dark-200 p-1.5 object-contain" />
          <div className="hidden sm:block">
            <p className="font-heading text-[14.22px] font-bold leading-[normal] tracking-[.03em] text-dark-900">
              {typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : user?.email || adminProfil.nama}
            </p>
            <p className="text-[11.38px] font-medium leading-[normal] tracking-[.03em] text-dark-500">{adminProfil.peran}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={keluar}
          aria-label="Keluar dari akun"
          title="Keluar dari akun"
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-dark-500 transition-colors hover:bg-primary-50 hover:text-primary"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};

export default DashboardHeader;
