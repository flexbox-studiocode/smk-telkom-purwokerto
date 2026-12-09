import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BriefcaseBusiness,
  CalendarDays,
  ChevronDown,
  FileUp,
  FolderOpen,
  ClipboardCheck,
  Award,
  Code,
  GraduationCap,
  History,
  Info,
  LayoutDashboard,
  Library,
  Megaphone,
  Newspaper,
  School,
  Download,
  Trophy,
  Bot,
  BrainCircuit,
  Users,
} from 'lucide-react';
import Logo from '../Logo';
import { adminMenu, adminSekolah } from '../../data/dummyData';
import { useAppConfig } from '../../context/AppConfigContext';

const SPMB_INTERNAL_MENU = new Set(['/dashboard/spmb', '/dashboard/informasi-spmb']);

// Nama ikon disimpan sebagai teks di dummyData lalu dipetakan di sini, mengikuti
// pola yang sudah dipakai HeroStatsBar.
const ikon = {
  dashboard: LayoutDashboard,
  riwayatLogin: History,
  ppdb: GraduationCap,
  informasiSpmb: Info,
  prestasi: Trophy,
  bkk: BriefcaseBusiness,
  berita: Newspaper,
  pengumuman: Megaphone,
  kalender: CalendarDays,
  hallOfFame: Award,
  projectShowcase: Code,
  schoolContent: School,
  contentExport: Download,
  wordpressFolder: FolderOpen,
  wordpressImport: FileUp,
  wordpressLibrary: Library,
  wordpressAudit: ClipboardCheck,
  pengaturanAi: Bot,
  menuAi: BrainCircuit,
  dataPenggunaNexa: Users,
  knowledgeNexa: Library,
};

// Status aktif grup menu dihitung dari satu hook useLocation, sehingga tidak ada
// hook yang dipanggil di dalam loop/callback.
function useMatchGroupActive(children) {
  const { pathname } = useLocation();
  return children.some(({ to }) => pathname === to || pathname.startsWith(`${to}/`));
}

const linkClass = (isActive, nested = false) =>
  `flex items-center gap-3 rounded-full py-2.5 pl-2.5 pr-4 text-[14.22px] font-bold leading-[normal] tracking-[.03em] transition-colors ${
    isActive ? 'bg-primary text-white shadow-card' : 'text-dark-700 hover:bg-primary-50 hover:text-primary'
  }${nested ? ' text-[13.5px]' : ''}`;

// Menu induk dengan submenu (accordion). Status terbuka diturunkan dari rute
// aktif: bila salah satu submenu sedang dibuka, panel dipaksa terbuka tanpa
// memerlukan effect/state tambahan.
const MenuGroup = ({ label, icon, children, onPilihMenu }) => {
  const Ikon = ikon[icon];
  const groupActive = useMatchGroupActive(children);
  const [manualOpen, setManualOpen] = useState(true);
  const open = groupActive || manualOpen;

  const panelId = `menu-grup-${icon}`;
  return (
    <div>
      <button
        type="button"
        onClick={() => setManualOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={panelId}
        className={`flex w-full items-center gap-3 rounded-full py-2.5 pl-2.5 pr-4 text-left text-[14.22px] font-bold leading-[normal] tracking-[.03em] transition-colors ${
          groupActive ? 'bg-primary-50 text-primary' : 'text-dark-700 hover:bg-primary-50 hover:text-primary'
        }`}
      >
        <span className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full transition-colors ${groupActive ? 'bg-primary text-white' : 'bg-dark-500 text-white'}`}>
          {Ikon && <Ikon className="h-4 w-4" />}
        </span>
        <span className="flex-1">{label}</span>
        <ChevronDown className={`h-4 w-4 flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul id={panelId} className="mt-1 space-y-1 border-l border-dark-100 pl-3 ml-[26px]">
          {children.map(({ label: childLabel, to, icon: childIcon, end }) => {
            const ChildIcon = ikon[childIcon];
            return (
              <li key={to}>
                <NavLink to={to} end={end} onClick={onPilihMenu} className={({ isActive }) => linkClass(isActive, true)}>
                  {({ isActive }) => (
                    <>
                      <span className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full transition-colors ${isActive ? 'bg-white text-primary' : 'bg-dark-100 text-dark-600'}`}>
                        {ChildIcon && <ChildIcon className="h-3.5 w-3.5" />}
                      </span>
                      <span className="min-w-0 flex-1">{childLabel}</span>
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

const DashboardSidebar = ({ onPilihMenu }) => {
  const { spmbInternalEnabled } = useAppConfig();
  // Menu grup (Muat Konten) selalu ditampilkan; hanya menu datar yang disaring
  // oleh feature flag SPMB.
  const menu = spmbInternalEnabled
    ? adminMenu
    : adminMenu
      .filter(({ to }) => !SPMB_INTERNAL_MENU.has(to))
      .map((entry) => (entry.children
        ? { ...entry, children: entry.children.filter(({ to }) => !SPMB_INTERNAL_MENU.has(to)) }
        : entry));

  return (
  <div className="flex h-full flex-col bg-white">
    <Link to="/" onClick={onPilihMenu} aria-label="Kembali ke beranda SMK Telkom Purwokerto" className="flex items-center gap-3 rounded-lg px-6 py-6 transition-colors hover:bg-dark-50">
      <Logo className="h-11 w-11" />
      <div>
        <p className="font-heading text-base font-extrabold leading-tight text-dark-900">SMK Telkom</p>
        <p className="text-xs text-dark-500">Purwokerto</p>
      </div>
    </Link>

    <p className="px-6 pb-3 text-[11.38px] font-extrabold leading-[normal] uppercase tracking-figma-copy text-dark-400">
      Menu Utama
    </p>

    <nav className="flex-1 space-y-1.5 overflow-y-auto px-4 pb-4" aria-label="Menu admin">
      {menu.map((entry, index) => {
        const heading = entry.grup && entry.grup !== menu[index - 1]?.grup
          ? <p key={`grup-${entry.grup}`} className="px-2 pb-1.5 pt-4 text-[10.67px] font-extrabold uppercase tracking-figma-copy text-dark-400">{entry.grup}</p>
          : null;
        if (Array.isArray(entry.children)) {
          return (
            <div key={entry.label}>
              {heading}
              <MenuGroup {...entry} onPilihMenu={onPilihMenu} />
            </div>
          );
        }
        const { label, to, icon, end } = entry;
        const Ikon = ikon[icon];
        return (
          <div key={to}>
            {heading}
            <NavLink
              to={to}
              end={end}
              onClick={onPilihMenu}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-full py-2.5 pl-2.5 pr-4 text-[14.22px] font-bold leading-[normal] tracking-[.03em] transition-colors ${
                  isActive
                    ? 'bg-primary text-white shadow-card'
                    : 'text-dark-700 hover:bg-primary-50 hover:text-primary'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full transition-colors ${
                      isActive ? 'bg-white text-primary' : 'bg-dark-500 text-white'
                    }`}
                  >
                    {Ikon && <Ikon className="h-4 w-4" />}
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          </div>
        );
      })}
    </nav>

    <div className="p-4">
      <div className="rounded-2xl border border-dark-100 bg-white px-5 py-4 shadow-card">
        <p className="font-heading text-[12.8px] font-extrabold leading-[normal] tracking-[.02em] text-dark-900">{adminSekolah.nama}</p>
        {adminSekolah.alamat.map((baris) => (
          <p key={baris} className="mt-1 text-[10.67px] font-semibold leading-[15.64px] tracking-[.03em] text-dark-500">
            {baris}
          </p>
        ))}
      </div>
    </div>
  </div>
  );
};

export default DashboardSidebar;
