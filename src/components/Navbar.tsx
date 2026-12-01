import React, { useEffect } from 'react';
import {
  Users,
  FileText,
  ShieldCheck,
  UserCheck,
  Printer,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  HardDriveDownload,
  KeyRound,
  LogOut,
  UserCog,
  CalendarDays,
  BriefcaseBusiness,
  CalendarRange,
} from 'lucide-react';
import { LoginAccount, NotifikasiDisposisi, Role, SuratMasuk } from '../types';
import { canAccessBackup, canManagePersonel, isFullAccessRole } from '../utils/disposisiLogic';
import { NotificationBell } from './NotificationBell';
import {
  TahunAnggaranFilter,
  getArchiveYearStatus,
} from '../utils/tahunAnggaranLogic';

export type NavTab =
  | 'dashboard'
  | 'surat'
  | 'agenda'
  | 'pekerjaan'
  | 'personel'
  | 'rekap'
  | 'backup'
  | 'akun';

export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'sipantau_sidebar_collapsed_v1';

export const NAV_TAB_LABELS: Record<NavTab, string> = {
  dashboard: 'Dashboard',
  surat: 'Daftar Surat & Disposisi',
  agenda: 'Agenda Kegiatan',
  pekerjaan: 'Kegiatan & Pekerjaan',
  personel: 'Personel',
  rekap: 'Cetak Rekap',
  backup: 'Backup Arsip',
  akun: 'Akun Saya',
};

interface NavItemConfig {
  id: NavTab;
  label: string;
  icon: React.ReactNode;
  accentActiveClass?: string;
}

interface NavbarProps {
  currentRole: Role;
  currentAccount: LoginAccount;
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  isCollapsed: boolean;
  onCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentRole,
  currentAccount,
  activeTab,
  onChangeTab,
  isCollapsed,
  onCollapse,
  isMobileOpen,
  onCloseMobile,
  onLogout,
}) => {
  useEffect(() => {
    if (!isMobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const navItems: NavItemConfig[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard className="w-4 h-4 text-blue-400 shrink-0" />,
    },
    {
      id: 'surat',
      label: 'Daftar Surat & Disposisi',
      icon: <FileText className="w-4 h-4 text-emerald-400 shrink-0" />,
    },
    {
      id: 'agenda',
      label: 'Agenda',
      icon: <CalendarDays className="w-4 h-4 text-cyan-400 shrink-0" />,
    },
    {
      id: 'pekerjaan',
      label: 'Kegiatan & Pekerjaan',
      icon: <BriefcaseBusiness className="w-4 h-4 text-indigo-400 shrink-0" />,
    },
    ...(canManagePersonel(currentRole)
      ? [
          {
            id: 'personel' as NavTab,
            label: 'Personel',
            icon: <Users className="w-4 h-4 text-amber-400 shrink-0" />,
          },
        ]
      : []),
    {
      id: 'rekap',
      label: 'Cetak Rekap',
      icon: <Printer className="w-4 h-4 text-purple-400 shrink-0" />,
    },
    ...(canAccessBackup(currentRole)
      ? [
          {
            id: 'backup' as NavTab,
            label: 'Backup Arsip',
            icon: <HardDriveDownload className="w-4 h-4 text-emerald-400 shrink-0" />,
            accentActiveClass: 'bg-emerald-700/80 text-white font-semibold border border-emerald-500/40',
          },
        ]
      : []),
    {
      id: 'akun',
      label: 'Akun Saya',
      icon: <UserCog className="w-4 h-4 text-sky-400 shrink-0" />,
    },
  ];

  const renderSidebarBody = (mode: 'desktop' | 'mobile') => (
    <>
      {/* Brand Wordmark + "<" Hide Button */}
      <div className="h-14 px-3.5 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg overflow-hidden bg-slate-950 shadow-sm ring-1 ring-white/15 shrink-0 flex items-center justify-center">
            <img
              src="/assets/aistudio/Document_Verification_App_Icon_ef2df0ab.png"
              alt="Logo SIPANTAU-WASDAL"
              className="w-full h-full object-cover scale-[1.12]"
            />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-[13px] tracking-tight text-white truncate">
              SIPANTAU-WASDAL
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              Tim Wasdal Perumahan
            </div>
          </div>
        </div>

        <button
          type="button"
          data-testid={mode === 'desktop' ? 'sidebar-collapse-btn' : 'sidebar-collapse-mobile-btn'}
          onClick={mode === 'desktop' ? onCollapse : onCloseMobile}
          aria-label="Sembunyikan navbar"
          title="Sembunyikan navbar"
          className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Vertical Navigation Links */}
      <nav
        aria-label={mode === 'desktop' ? 'Navigasi utama' : 'Navigasi seluler'}
        className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1 text-xs font-medium"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onChangeTab(item.id);
                if (mode === 'mobile') {
                  onCloseMobile();
                }
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-colors text-left whitespace-nowrap ${
                isActive
                  ? item.accentActiveClass ||
                    'bg-slate-800 text-white font-semibold border border-slate-700/80 shadow-2xs'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70 border border-transparent'
              }`}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Sidebar Account Footer */}
      <div className="p-3 border-t border-slate-800 bg-slate-950/40 space-y-2 shrink-0">
        <div className="flex items-center gap-2.5 px-1">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
              isFullAccessRole(currentRole)
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
            }`}
          >
            {isFullAccessRole(currentRole) ? (
              <ShieldCheck className="w-4 h-4" />
            ) : (
              <UserCheck className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0 leading-tight">
            <div className="text-xs font-semibold text-slate-100 truncate">
              {currentAccount.nama}
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              {currentAccount.displayRole}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (mode === 'mobile') onCloseMobile();
            onLogout();
          }}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-rose-300 hover:bg-rose-950/60 hover:text-rose-200 border border-transparent hover:border-rose-500/20 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span>Keluar / Ganti Akun</span>
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Sticky Left Sidebar */}
      {!isCollapsed && (
        <aside
          data-testid="left-sidebar"
          aria-label="Navbar Samping"
          className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-slate-900 border-r border-slate-800 text-white z-20 print:hidden"
        >
          {renderSidebarBody('desktop')}
        </aside>
      )}

      {/* Mobile/Tablet Slide-Over Left Drawer */}
      {isMobileOpen && (
        <div className="lg:hidden print:hidden">
          <div
            className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            data-testid="mobile-left-sidebar"
            aria-label="Navbar Samping Seluler"
            className="fixed inset-y-0 left-0 z-50 w-64 bg-slate-900 border-r border-slate-800 text-white flex flex-col shadow-2xl"
          >
            {renderSidebarBody('mobile')}
          </aside>
        </div>
      )}
    </>
  );
};

interface TopUtilityBarProps {
  currentRole: Role;
  currentAccount: LoginAccount;
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  isSidebarCollapsed: boolean;
  onExpandSidebar: () => void;
  onOpenMobileSidebar: () => void;
  activeTahun: TahunAnggaranFilter;
  tahunOptions: number[];
  currentCalendarYear: number;
  onChangeTahun: (tahun: TahunAnggaranFilter) => void;
  onLogout: () => void;
  notifications: NotifikasiDisposisi[];
  unreadNotificationsCount: number;
  suratList: SuratMasuk[];
  onClickNotification: (notif: NotifikasiDisposisi) => void;
  onMarkAllNotificationsRead: () => void;
}

export const TopUtilityBar: React.FC<TopUtilityBarProps> = ({
  currentRole,
  currentAccount,
  activeTab,
  onChangeTab,
  isSidebarCollapsed,
  onExpandSidebar,
  onOpenMobileSidebar,
  activeTahun,
  tahunOptions,
  currentCalendarYear,
  onChangeTahun,
  onLogout,
  notifications,
  unreadNotificationsCount,
  suratList,
  onClickNotification,
  onMarkAllNotificationsRead,
}) => {
  const [showUserDropdown, setShowUserDropdown] = React.useState(false);
  const yearStatus = getArchiveYearStatus(activeTahun, currentCalendarYear);
  const activePageTitle = NAV_TAB_LABELS[activeTab];

  return (
    <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 text-slate-800 shadow-2xs print:hidden">
      <div className="w-full h-full max-w-[2000px] mx-auto px-2.5 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left Zone: ">" Expand Navbar Button + Active View Context */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
          {/* Mobile ">" Button to Open Left Sidebar Drawer */}
          <button
            type="button"
            data-testid="sidebar-expand-mobile-btn"
            onClick={onOpenMobileSidebar}
            aria-label="Tampilkan navbar"
            title="Tampilkan navbar"
            className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-white shadow-2xs transition-colors shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {/* Desktop ">" Button (visible when left sidebar is collapsed) */}
          {isSidebarCollapsed && (
            <button
              type="button"
              data-testid="sidebar-expand-btn"
              onClick={onExpandSidebar}
              aria-label="Tampilkan navbar"
              title="Tampilkan navbar"
              className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-2xs transition-colors shrink-0"
            >
              <ChevronRight className="w-3.5 h-3.5" />
              <span>Menu</span>
            </button>
          )}

          {/* Compact Brand Mark when Sidebar is Hidden (or on Mobile) */}
          <div
            className={`flex items-center gap-2 min-w-0 ${
              isSidebarCollapsed ? '' : 'lg:hidden'
            }`}
          >
            <div className="w-7 h-7 rounded-lg overflow-hidden bg-slate-900 ring-1 ring-slate-200 shrink-0 flex items-center justify-center">
              <img
                src="/assets/aistudio/Document_Verification_App_Icon_ef2df0ab.png"
                alt="Logo SIPANTAU-WASDAL"
                className="w-full h-full object-cover scale-[1.12]"
              />
            </div>
            <span className="font-bold text-[12px] sm:text-sm tracking-tight text-slate-900 truncate">
              SIPANTAU-WASDAL
            </span>
            <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
              /
            </span>
          </div>

          {/* Active Section Title */}
          <h2
            className={`text-xs sm:text-sm font-bold text-slate-800 truncate ${
              isSidebarCollapsed ? 'hidden sm:block' : 'hidden lg:block'
            }`}
          >
            {activePageTitle}
          </h2>
        </div>

        {/* Right Zone: Fiscal Year Switcher, Notification Bell, Account Menu */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <div className="relative flex items-center">
            <CalendarRange
              className={`w-3 h-3 sm:w-3.5 sm:h-3.5 absolute left-1.5 sm:left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                yearStatus.isArchive
                  ? 'text-amber-700'
                  : yearStatus.isFuture
                  ? 'text-cyan-700'
                  : yearStatus.isAll
                  ? 'text-indigo-700'
                  : 'text-emerald-700'
              }`}
            />
            <select
              id="navbar-tahun-anggaran"
              data-testid="navbar-tahun-select"
              aria-label="Tahun Anggaran Aktif"
              title="Ganti Tahun Anggaran aktif di seluruh menu"
              value={String(activeTahun)}
              onChange={(e) => {
                const val = e.target.value;
                onChangeTahun(val === 'all' ? 'all' : Number(val));
              }}
              className={`appearance-none w-[86px] sm:w-auto text-ellipsis pl-5.5 sm:pl-7.5 pr-4.5 sm:pr-6.5 py-1 sm:py-1.5 rounded-lg border text-[10px] sm:text-[11px] font-bold tracking-tight cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                yearStatus.isArchive
                  ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                  : yearStatus.isFuture
                  ? 'bg-cyan-50 border-cyan-300 text-cyan-900 hover:bg-cyan-100'
                  : yearStatus.isAll
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-900 hover:bg-indigo-100'
                  : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
              }`}
            >
              {tahunOptions.map((yr) => (
                <option key={yr} value={String(yr)} className="bg-white text-slate-900">
                  {yr === currentCalendarYear
                    ? `TA ${yr}`
                    : yr < currentCalendarYear
                    ? `TA ${yr} (Arsip)`
                    : `TA ${yr} (Rencana)`}
                </option>
              ))}
              <option value="all" className="bg-white text-slate-900">
                Semua TA
              </option>
            </select>
            <ChevronDown className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-slate-500 absolute right-1 sm:right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <NotificationBell
            tone="light"
            currentAccountName={currentAccount.nama}
            notifications={notifications}
            unreadCount={unreadNotificationsCount}
            suratList={suratList}
            onClickNotification={onClickNotification}
            onMarkAllRead={onMarkAllNotificationsRead}
          />

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowUserDropdown(!showUserDropdown)}
              className="flex items-center gap-1 sm:gap-2 px-1.5 py-1 sm:px-2.5 sm:py-1 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-300 text-left transition-colors text-xs"
              title="Menu Akun & Ubah Password"
              aria-label="Menu Akun Aktif"
            >
              <div
                className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center font-bold text-xs ${
                  isFullAccessRole(currentRole)
                    ? 'bg-amber-100 text-amber-800 border border-amber-300'
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                }`}
              >
                {isFullAccessRole(currentRole) ? (
                  <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                ) : (
                  <UserCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                )}
              </div>
              <div className="hidden md:block leading-tight">
                <div className="font-semibold text-slate-900 truncate max-w-[120px]">
                  {currentAccount.nama}
                </div>
                <div className="text-[10px] text-slate-500">
                  {currentAccount.displayRole}
                </div>
              </div>
              <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-500" />
            </button>

            {showUserDropdown && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowUserDropdown(false)}
                />
                <div className="absolute right-0 mt-2 w-68 bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-2 text-xs text-slate-800">
                  <div className="px-3.5 py-2.5 border-b border-slate-100">
                    <div className="font-semibold text-slate-900 truncate">
                      {currentAccount.nama}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {currentAccount.jabatan}
                    </div>
                    <span
                      className={`inline-block mt-1.5 text-[10px] px-2 py-0.5 rounded font-semibold ${
                        isFullAccessRole(currentRole)
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-blue-100 text-blue-900'
                      }`}
                    >
                      {currentAccount.displayRole}
                    </span>
                  </div>

                  <div className="p-1.5 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        onChangeTab('akun');
                        setShowUserDropdown(false);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-100 hover:text-slate-950 flex items-center gap-2 transition-colors font-medium"
                    >
                      <KeyRound className="w-4 h-4 text-sky-600 shrink-0" />
                      <span>Akun Saya &amp; Ubah Password</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserDropdown(false);
                        onLogout();
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-rose-700 hover:bg-rose-50 flex items-center gap-2 transition-colors font-medium"
                    >
                      <LogOut className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Keluar / Ganti Akun</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
