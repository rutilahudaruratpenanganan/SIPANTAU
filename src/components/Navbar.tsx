import React from 'react';
import { 
  Users, 
  FileText, 
  ShieldCheck, 
  UserCheck, 
  Printer,
  ChevronDown,
  LayoutDashboard,
  HardDriveDownload,
  KeyRound,
  LogOut,
  UserCog,
  CalendarDays,
  BriefcaseBusiness,
  CalendarRange
} from 'lucide-react';
import { LoginAccount, NotifikasiDisposisi, Role, SuratMasuk } from '../types';
import { canAccessBackup, canManagePersonel, isFullAccessRole } from '../utils/disposisiLogic';
import { NotificationBell } from './NotificationBell';
import {
  TahunAnggaranFilter,
  getArchiveYearStatus,
} from '../utils/tahunAnggaranLogic';

export type NavTab = 'dashboard' | 'surat' | 'agenda' | 'pekerjaan' | 'personel' | 'rekap' | 'backup' | 'akun';

interface NavbarProps {
  currentRole: Role;
  currentAccount: LoginAccount;
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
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

export const Navbar: React.FC<NavbarProps> = ({
  currentRole,
  currentAccount,
  activeTab,
  onChangeTab,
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

  return (
    <header className="sticky top-0 z-30 bg-slate-900 border-b border-slate-800 text-white shadow-sm print:hidden">
      <div className="w-full max-w-[2000px] mx-auto px-2.5 sm:px-5 lg:px-6 xl:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-1.5 sm:gap-2 lg:gap-3">
          
          {/* Brand Wordmark & Department */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink">
            <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl overflow-hidden bg-slate-900 shadow-sm ring-1 ring-white/15 shrink-0 flex items-center justify-center">
              <img
                src="/assets/aistudio/Document_Verification_App_Icon_ef2df0ab.png"
                alt="Logo SIPANTAU-WASDAL"
                className="w-full h-full object-cover scale-[1.12]"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-bold text-[12px] sm:text-[15px] tracking-tight text-white truncate">
                  SIPANTAU-WASDAL
                </span>
                <span className="hidden 2xl:inline-block text-[11px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 font-medium border border-blue-400/20">
                  v2.0
                </span>
              </div>
              <p className="text-[11px] text-slate-400 whitespace-nowrap hidden 2xl:block">
                Tim Pengawasan dan Pengendalian Perumahan · DPKP
              </p>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1 text-[11px] xl:text-xs font-medium min-w-0 overflow-x-auto">
            <button
              onClick={() => onChangeTab('dashboard')}
              className={`flex items-center gap-1 xl:gap-1.5 px-2 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'dashboard'
                  ? 'bg-slate-800 text-white font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-blue-400 shrink-0" />
              <span>Dashboard</span>
            </button>
            <button
              onClick={() => onChangeTab('surat')}
              className={`flex items-center gap-1 xl:gap-1.5 px-2 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'surat'
                  ? 'bg-slate-800 text-white font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <FileText className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-emerald-400 shrink-0" />
              <span>
                Daftar Surat<span className="hidden 2xl:inline"> &amp; Disposisi</span>
              </span>
            </button>
            <button
              onClick={() => onChangeTab('agenda')}
              className={`flex items-center gap-1 xl:gap-1.5 px-2 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'agenda'
                  ? 'bg-slate-800 text-white font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
              title="Kalender & Agenda Kegiatan Tim"
            >
              <CalendarDays className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-cyan-400 shrink-0" />
              <span>Agenda</span>
            </button>
            <button
              onClick={() => onChangeTab('pekerjaan')}
              className={`flex items-center gap-1 xl:gap-1.5 px-2 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'pekerjaan'
                  ? 'bg-slate-800 text-white font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
              title="Kegiatan & Pekerjaan serta Alur Tahapan"
            >
              <BriefcaseBusiness className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-indigo-400 shrink-0" />
              <span>Kegiatan &amp; Pekerjaan</span>
            </button>
            {canManagePersonel(currentRole) && (
              <button
                onClick={() => onChangeTab('personel')}
                className={`flex items-center gap-1 xl:gap-1.5 px-2 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'personel'
                    ? 'bg-slate-800 text-white font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Users className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-amber-400 shrink-0" />
                <span>Personel</span>
              </button>
            )}
            <button
              onClick={() => onChangeTab('rekap')}
              className={`flex items-center gap-1 xl:gap-1.5 px-2 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'rekap'
                  ? 'bg-slate-800 text-white font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Printer className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-purple-400 shrink-0" />
              <span>
                <span className="hidden 2xl:inline">Cetak </span>Rekap
              </span>
            </button>
            {canAccessBackup(currentRole) && (
              <button
                onClick={() => onChangeTab('backup')}
                className={`flex items-center gap-1 xl:gap-1.5 px-2 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'backup'
                    ? 'bg-emerald-700/80 text-white font-semibold border border-emerald-500/40'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                }`}
                title="Backup surat masuk berstatus selesai ke laptop (Ketua Tim & Administrator)"
              >
                <HardDriveDownload className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-emerald-400 shrink-0" />
                <span>
                  Backup<span className="hidden 2xl:inline"> Arsip</span>
                </span>
              </button>
            )}
            <button
              onClick={() => onChangeTab('akun')}
              className={`flex items-center gap-1 xl:gap-1.5 px-2 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'akun'
                  ? 'bg-slate-800 text-white font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
              title="Halaman Akun & Ubah Password"
            >
              <UserCog className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-sky-400 shrink-0" />
              <span>Akun</span>
            </button>
          </nav>

          {/* Global Fiscal Year Switcher, Notification Bell & Active Authenticated Account Menu */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <div className="relative flex items-center">
              <CalendarRange
                className={`w-3 h-3 sm:w-3.5 sm:h-3.5 absolute left-1.5 sm:left-2 top-1/2 -translate-y-1/2 pointer-events-none ${
                  yearStatus.isArchive
                    ? 'text-amber-300'
                    : yearStatus.isFuture
                    ? 'text-cyan-300'
                    : yearStatus.isAll
                    ? 'text-indigo-300'
                    : 'text-emerald-300'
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
                className={`appearance-none w-[88px] sm:w-auto text-ellipsis pl-5.5 sm:pl-7 pr-4.5 sm:pr-6 py-1 sm:py-1.5 rounded-lg border text-[10px] sm:text-[11px] font-bold tracking-tight cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  yearStatus.isArchive
                    ? 'bg-amber-900/70 border-amber-500/60 text-amber-100 hover:bg-amber-900'
                    : yearStatus.isFuture
                    ? 'bg-cyan-950/80 border-cyan-500/50 text-cyan-100 hover:bg-cyan-900/80'
                    : yearStatus.isAll
                    ? 'bg-indigo-950/80 border-indigo-400/50 text-indigo-100 hover:bg-indigo-900/80'
                    : 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700/80'
                }`}
              >
                {tahunOptions.map((yr) => (
                  <option key={yr} value={String(yr)} className="bg-slate-900 text-white">
                    {yr === currentCalendarYear
                      ? `TA ${yr}`
                      : yr < currentCalendarYear
                      ? `TA ${yr} (Arsip)`
                      : `TA ${yr} (Rencana)`}
                  </option>
                ))}
                <option value="all" className="bg-slate-900 text-white">
                  Semua TA
                </option>
              </select>
              <ChevronDown className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-slate-400 absolute right-1 sm:right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <NotificationBell
              currentAccountName={currentAccount.nama}
              notifications={notifications}
              unreadCount={unreadNotificationsCount}
              suratList={suratList}
              onClickNotification={onClickNotification}
              onMarkAllRead={onMarkAllNotificationsRead}
            />

            <div className="relative">
              <button
                onClick={() => setShowUserDropdown(!showUserDropdown)}
                className="flex items-center gap-1 sm:gap-2 px-1.5 py-1 sm:px-2.5 sm:py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700/80 border border-slate-700 text-left transition-colors text-xs"
                title="Menu Akun & Ubah Password"
                aria-label="Menu Akun Aktif"
              >
                <div className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center font-bold text-xs ${
                  isFullAccessRole(currentRole) ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                }`}>
                  {isFullAccessRole(currentRole) ? <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <UserCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
                </div>
                <div className="hidden md:block leading-tight">
                  <div className="font-semibold text-slate-100 truncate max-w-[120px]">
                    {currentAccount.nama}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {currentAccount.displayRole}
                  </div>
                </div>
                <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400" />
              </button>

              {/* Account Action Dropdown */}
              {showUserDropdown && (
                <>
                  <div 
                    className="fixed inset-0 z-40" 
                    onClick={() => setShowUserDropdown(false)} 
                  />
                  <div className="absolute right-0 mt-2 w-68 bg-slate-900 border border-slate-700 rounded-xl shadow-xl z-50 py-2 text-xs">
                    <div className="px-3.5 py-2.5 border-b border-slate-800">
                      <div className="font-semibold text-slate-100 truncate">
                        {currentAccount.nama}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                        {currentAccount.jabatan}
                      </div>
                      <span className={`inline-block mt-1.5 text-[10px] px-2 py-0.5 rounded font-semibold ${
                        isFullAccessRole(currentRole)
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-blue-500/20 text-blue-300'
                      }`}>
                        {currentAccount.displayRole}
                      </span>
                    </div>

                    <div className="p-1.5 space-y-1">
                      <button
                        onClick={() => {
                          onChangeTab('akun');
                          setShowUserDropdown(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-white flex items-center gap-2 transition-colors font-medium"
                      >
                        <KeyRound className="w-4 h-4 text-sky-400 shrink-0" />
                        <span>Akun Saya &amp; Ubah Password</span>
                      </button>
                      <button
                        onClick={() => {
                          setShowUserDropdown(false);
                          onLogout();
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg text-rose-300 hover:bg-rose-950/60 hover:text-rose-200 flex items-center gap-2 transition-colors font-medium"
                      >
                        <LogOut className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>Keluar / Ganti Akun</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

          </div>

        </div>
      </div>

      {/* Compact Mobile/Tablet Navigation Strip */}
      <nav
        aria-label="Navigasi seluler"
        className="lg:hidden border-t border-slate-800 bg-slate-900/95 px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto text-[11px] font-medium"
      >
        <button
          onClick={() => onChangeTab('dashboard')}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 ${
            activeTab === 'dashboard' ? 'bg-slate-800 text-white font-semibold' : 'text-slate-300'
          }`}
        >
          <LayoutDashboard className="w-3.5 h-3.5 text-blue-400" />
          <span>Dashboard</span>
        </button>
        <button
          onClick={() => onChangeTab('surat')}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 ${
            activeTab === 'surat' ? 'bg-slate-800 text-white font-semibold' : 'text-slate-300'
          }`}
        >
          <FileText className="w-3.5 h-3.5 text-emerald-400" />
          <span>Daftar Surat</span>
        </button>
        <button
          onClick={() => onChangeTab('agenda')}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 ${
            activeTab === 'agenda' ? 'bg-slate-800 text-white font-semibold' : 'text-slate-300'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5 text-cyan-400" />
          <span>Agenda</span>
        </button>
        <button
          onClick={() => onChangeTab('pekerjaan')}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 ${
            activeTab === 'pekerjaan' ? 'bg-slate-800 text-white font-semibold' : 'text-slate-300'
          }`}
        >
          <BriefcaseBusiness className="w-3.5 h-3.5 text-indigo-400" />
          <span>Kegiatan &amp; Pekerjaan</span>
        </button>
        {canManagePersonel(currentRole) && (
          <button
            onClick={() => onChangeTab('personel')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 ${
              activeTab === 'personel' ? 'bg-slate-800 text-white font-semibold' : 'text-slate-300'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-amber-400" />
            <span>Personel</span>
          </button>
        )}
        <button
          onClick={() => onChangeTab('rekap')}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 ${
            activeTab === 'rekap' ? 'bg-slate-800 text-white font-semibold' : 'text-slate-300'
          }`}
        >
          <Printer className="w-3.5 h-3.5 text-purple-400" />
          <span>Cetak Rekap</span>
        </button>
        {canAccessBackup(currentRole) && (
          <button
            onClick={() => onChangeTab('backup')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 ${
              activeTab === 'backup'
                ? 'bg-emerald-700/80 text-white font-semibold'
                : 'text-emerald-300'
            }`}
          >
            <HardDriveDownload className="w-3.5 h-3.5 text-emerald-400" />
            <span>Backup Arsip</span>
          </button>
        )}
        <button
          onClick={() => onChangeTab('akun')}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 ${
            activeTab === 'akun' ? 'bg-slate-800 text-white font-semibold' : 'text-slate-300'
          }`}
        >
          <UserCog className="w-3.5 h-3.5 text-sky-400" />
          <span>Akun Saya</span>
        </button>
      </nav>
    </header>
  );
};
