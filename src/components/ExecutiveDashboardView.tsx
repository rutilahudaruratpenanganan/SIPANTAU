import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileText,
  TrendingUp,
} from 'lucide-react';
import {
  AgendaEvent,
  PaketPekerjaan,
  Personel,
  RekeningAnggaran,
  SubKegiatanMaster,
  SuratMasuk,
  TahapTindakLanjutId,
} from '../types';
import {
  DonutSegmentArc,
  computeDailyActivityForMonth,
  computeExecutiveSummary,
  formatPersenId,
  formatRupiahCompact,
  getSelectableMonthOptions,
} from '../utils/executiveSummaryLogic';
import { formatRupiah, getTodayLocalIso } from '../utils/pekerjaanLogic';
import {
  formatAgendaTimeRange,
  formatIndonesianDateFull,
} from '../utils/agendaLogic';
import type { TahunAnggaranFilter } from '../utils/tahunAnggaranLogic';

interface ExecutiveDashboardViewProps {
  suratList: SuratMasuk[];
  agendaList: AgendaEvent[];
  paketList: PaketPekerjaan[];
  rekeningList: RekeningAnggaran[];
  subKegiatanList?: SubKegiatanMaster[];
  personelList: Personel[];
  activeTahunAnggaran: TahunAnggaranFilter;
  activeTahunLabel: string;
  onNavigateTab: (tab: 'surat' | 'agenda' | 'pekerjaan') => void;
  onOpenSuratWithFilter: (opts: {
    tahap?: TahapTindakLanjutId | 'selesai' | 'perlu_disposisi' | 'aktif' | 'all';
    personel?: string;
  }) => void;
  onOpenAgendaEvent: (event: AgendaEvent) => void;
  onOpenPaketWorkflow: (paketId: string) => void;
}

const DONUT_RADIUS = 44;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

const DonutChart: React.FC<{
  segments: DonutSegmentArc[];
  total: number;
  centerLabel: string;
  centerSublabel?: string;
  testId?: string;
}> = ({ segments, total, centerLabel, centerSublabel, testId }) => {
  return (
    <div className="relative w-32 h-32 shrink-0 flex items-center justify-center" data-testid={testId}>
      <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90" role="img" aria-label={centerLabel}>
        <circle
          cx="56"
          cy="56"
          r={DONUT_RADIUS}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="12"
        />
        {total > 0 &&
          segments.map((seg) =>
            seg.dashLength > 0 ? (
              <circle
                key={seg.key}
                cx="56"
                cy="56"
                r={DONUT_RADIUS}
                fill="none"
                stroke={seg.color}
                strokeWidth="12"
                strokeDasharray={`${seg.dashLength} ${DONUT_CIRCUMFERENCE}`}
                strokeDashoffset={seg.dashOffset}
                strokeLinecap="butt"
              >
                <title>{`${seg.label}: ${seg.count} (${seg.pct}%)`}</title>
              </circle>
            ) : null
          )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
        <span className="text-xl font-bold text-slate-900 tabular-nums leading-none">
          {total}
        </span>
        <span className="text-[10px] font-medium text-slate-500 mt-1 leading-tight">
          {centerSublabel || centerLabel}
        </span>
      </div>
    </div>
  );
};

export const ExecutiveDashboardView: React.FC<ExecutiveDashboardViewProps> = ({
  suratList,
  agendaList,
  paketList,
  rekeningList,
  subKegiatanList = [],
  personelList,
  activeTahunAnggaran,
  activeTahunLabel,
  onNavigateTab,
  onOpenSuratWithFilter,
  onOpenAgendaEvent,
  onOpenPaketWorkflow,
}) => {
  const todayIso = getTodayLocalIso();

  const summary = useMemo(
    () =>
      computeExecutiveSummary({
        suratList,
        agendaList,
        paketList,
        rekeningList,
        subKegiatanList,
        personelList,
        todayIso,
      }),
    [suratList, agendaList, paketList, rekeningList, subKegiatanList, personelList, todayIso]
  );

  const monthOptionsInfo = useMemo(
    () =>
      getSelectableMonthOptions({
        suratList,
        agendaList,
        activeTahun: activeTahunAnggaran,
        todayIso,
      }),
    [suratList, agendaList, activeTahunAnggaran, todayIso]
  );

  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(
    monthOptionsInfo.defaultMonthKey
  );
  const [hasUserPickedMonth, setHasUserPickedMonth] = useState<boolean>(false);
  const [inspectedDay, setInspectedDay] = useState<number | null>(null);

  useEffect(() => {
    setHasUserPickedMonth(false);
    setSelectedMonthKey(monthOptionsInfo.defaultMonthKey);
    setInspectedDay(null);
  }, [activeTahunAnggaran]);

  useEffect(() => {
    const isStillValid = monthOptionsInfo.options.some(
      (o) => o.monthKey === selectedMonthKey
    );
    if (!hasUserPickedMonth || !isStillValid) {
      setSelectedMonthKey(monthOptionsInfo.defaultMonthKey);
      setInspectedDay(null);
    }
  }, [monthOptionsInfo, selectedMonthKey, hasUserPickedMonth]);

  const dailySummary = useMemo(
    () =>
      computeDailyActivityForMonth({
        suratList,
        agendaList,
        monthKey: selectedMonthKey,
      }),
    [suratList, agendaList, selectedMonthKey]
  );

  const currentMonthIndex = monthOptionsInfo.options.findIndex(
    (o) => o.monthKey === selectedMonthKey
  );
  const canPrevMonth = currentMonthIndex > 0;
  const canNextMonth =
    currentMonthIndex >= 0 && currentMonthIndex < monthOptionsInfo.options.length - 1;

  const handleSelectMonthKey = (nextKey: string) => {
    setHasUserPickedMonth(true);
    setSelectedMonthKey(nextKey);
    setInspectedDay(null);
  };

  const inspectedPoint =
    inspectedDay !== null
      ? dailySummary.days.find((d) => d.day === inspectedDay) ?? null
      : null;

  const { persuratan, agenda, pekerjaan } = summary;
  const maxStageCount = Math.max(
    1,
    ...persuratan.tahapDistribution.map((t) => t.totalCount)
  );
  const maxPersonelCount = Math.max(
    1,
    ...persuratan.personelBreakdown.map((p) => p.total)
  );
  const maxAgendaKatCount = Math.max(
    1,
    ...agenda.kategoriDistribution.map((k) => k.count)
  );

  const suratPctSelesai = persuratan.total > 0 ? (persuratan.selesai / persuratan.total) * 100 : 0;
  const suratPctProses =
    persuratan.total > 0 ? (persuratan.sedangDiproses / persuratan.total) * 100 : 0;
  const suratPctPerluDisposisi =
    persuratan.total > 0 ? (persuratan.perluDisposisi / persuratan.total) * 100 : 0;

  const agendaPctTerjadwal = agenda.total > 0 ? (agenda.terjadwal / agenda.total) * 100 : 0;
  const agendaPctUlang = agenda.total > 0 ? (agenda.dijadwalkanUlang / agenda.total) * 100 : 0;
  const agendaPctBatal = agenda.total > 0 ? (agenda.dibatalkan / agenda.total) * 100 : 0;

  return (
    <div data-testid="executive-dashboard" className="space-y-6">
      {/* Executive Header Strip */}
      <section className="bg-slate-900 rounded-2xl p-5 sm:p-6 text-white border border-slate-800 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-300">
              Ringkasan Eksekutif · {activeTahunLabel}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white mt-1 text-balance">
              Ikhtisar Kinerja Persuratan, Agenda, Kegiatan &amp; Pekerjaan
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Tim Pengawasan dan Pengendalian Perumahan · Pemantauan progres lintas modul secara menyeluruh
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('surat')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Buka Daftar Surat</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('agenda')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <CalendarDays className="w-3.5 h-3.5 text-cyan-400" />
              <span>Kalender Agenda</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('pekerjaan')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <BriefcaseBusiness className="w-3.5 h-3.5 text-indigo-400" />
              <span>Kegiatan &amp; Pekerjaan</span>
            </button>
          </div>
        </div>
      </section>

      {/* Row 1: 3 Cross-Module Progress Cards */}
      <section
        aria-label="Kartu Progres Lintas Modul"
        className="grid grid-cols-1 lg:grid-cols-3 gap-5"
      >
        {/* Kartu Progres 1: Surat & Disposisi */}
        <article
          data-testid="exec-card-surat"
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4 min-w-0"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                <h2 className="text-sm font-bold text-slate-900 truncate">
                  Surat &amp; Disposisi
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('surat')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0"
              >
                <span>Detail</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div>
                <div className="text-2xl font-bold text-slate-900 tabular-nums">
                  {persuratan.persentaseSelesai}%
                </div>
                <div className="text-xs text-slate-500">
                  Tingkat penyelesaian ({persuratan.selesai}/{persuratan.total} surat)
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold text-slate-900 tabular-nums">
                  {persuratan.denganSuratKeluar} PDF
                </div>
                <div className="text-[11px] text-slate-500">Surat Keluar Terbit</div>
              </div>
            </div>

            {/* Stacked Progress Bar */}
            <div className="space-y-1.5">
              <div
                className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex"
                role="progressbar"
                aria-valuenow={persuratan.persentaseSelesai}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Progres penyelesaian surat"
              >
                {suratPctSelesai > 0 && (
                  <div
                    className="bg-emerald-600 h-full transition-all"
                    style={{ width: `${suratPctSelesai}%` }}
                    title={`Selesai: ${persuratan.selesai}`}
                  />
                )}
                {suratPctProses > 0 && (
                  <div
                    className="bg-blue-600 h-full transition-all"
                    style={{ width: `${suratPctProses}%` }}
                    title={`Sedang Diproses: ${persuratan.sedangDiproses}`}
                  />
                )}
                {suratPctPerluDisposisi > 0 && (
                  <div
                    className="bg-amber-500 h-full transition-all"
                    style={{ width: `${suratPctPerluDisposisi}%` }}
                    title={`Perlu Disposisi: ${persuratan.perluDisposisi}`}
                  />
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  {persuratan.terlambatTenggat > 0
                    ? `${persuratan.terlambatTenggat} melewati tenggat · ${persuratan.mendekatiTenggat} mendekati tenggat`
                    : persuratan.mendekatiTenggat > 0
                    ? `${persuratan.mendekatiTenggat} surat mendekati tenggat`
                    : 'Tidak ada surat melewati tenggat'}
                </span>
                <span className="font-mono tabular-nums text-slate-600">
                  PESONA: {persuratan.dalamPesona}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 grid grid-cols-3 divide-x divide-slate-100 text-center">
            <button
              type="button"
              onClick={() => onOpenSuratWithFilter({ tahap: 'perlu_disposisi' })}
              className="px-1.5 py-1 hover:bg-slate-50 rounded-md transition-colors text-left sm:text-center"
              title="Lihat surat yang menunggu disposisi"
            >
              <div className="text-base font-bold text-amber-700 tabular-nums">
                {persuratan.perluDisposisi}
              </div>
              <div className="text-[11px] text-slate-500 truncate">Perlu Disposisi</div>
            </button>
            <button
              type="button"
              onClick={() => onOpenSuratWithFilter({ tahap: 'aktif' })}
              className="px-1.5 py-1 hover:bg-slate-50 rounded-md transition-colors text-left sm:text-center"
              title="Lihat surat yang sedang aktif diproses"
            >
              <div className="text-base font-bold text-blue-700 tabular-nums">
                {persuratan.aktif}
              </div>
              <div className="text-[11px] text-slate-500 truncate">Proses Aktif</div>
            </button>
            <button
              type="button"
              onClick={() => onOpenSuratWithFilter({ tahap: 'selesai' })}
              className="px-1.5 py-1 hover:bg-slate-50 rounded-md transition-colors text-left sm:text-center"
              title="Lihat surat yang telah selesai"
            >
              <div className="text-base font-bold text-emerald-700 tabular-nums">
                {persuratan.selesai}
              </div>
              <div className="text-[11px] text-slate-500 truncate">Selesai</div>
            </button>
          </div>
        </article>

        {/* Kartu Progres 2: Agenda Kegiatan */}
        <article
          data-testid="exec-card-agenda"
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4 min-w-0"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CalendarDays className="w-4 h-4 text-cyan-600 shrink-0" />
                <h2 className="text-sm font-bold text-slate-900 truncate">
                  Agenda Kegiatan
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('agenda')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0"
              >
                <span>Kalender</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div>
                <div className="text-2xl font-bold text-slate-900 tabular-nums">
                  {agenda.aktifTotal}
                </div>
                <div className="text-xs text-slate-500">
                  Agenda aktif ({agenda.persentaseAktif}% dari {agenda.total} tercatat)
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold text-slate-900 tabular-nums">
                  {agenda.hariAktif} Hari
                </div>
                <div className="text-[11px] text-slate-500">Hari Teragenda</div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div
                className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex"
                role="progressbar"
                aria-valuenow={agenda.persentaseAktif}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Rasio agenda aktif"
              >
                {agendaPctTerjadwal > 0 && (
                  <div
                    className="bg-sky-600 h-full transition-all"
                    style={{ width: `${agendaPctTerjadwal}%` }}
                    title={`Terjadwal: ${agenda.terjadwal}`}
                  />
                )}
                {agendaPctUlang > 0 && (
                  <div
                    className="bg-amber-500 h-full transition-all"
                    style={{ width: `${agendaPctUlang}%` }}
                    title={`Dijadwalkan Ulang: ${agenda.dijadwalkanUlang}`}
                  />
                )}
                {agendaPctBatal > 0 && (
                  <div
                    className="bg-rose-500 h-full transition-all"
                    style={{ width: `${agendaPctBatal}%` }}
                    title={`Dibatalkan: ${agenda.dibatalkan}`}
                  />
                )}
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  {agenda.hariIniAktif > 0
                    ? `${agenda.hariIniAktif} agenda berlangsung hari ini`
                    : 'Tidak ada agenda aktif hari ini'}
                </span>
                <span className="font-mono tabular-nums text-slate-600">
                  7 Hari: {agenda.tujuhHariKeDepan}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 grid grid-cols-3 divide-x divide-slate-100 text-center">
            <div className="px-1.5 py-1">
              <div className="text-base font-bold text-sky-700 tabular-nums">
                {agenda.terjadwal}
              </div>
              <div className="text-[11px] text-slate-500 truncate">Terjadwal</div>
            </div>
            <div className="px-1.5 py-1">
              <div className="text-base font-bold text-amber-700 tabular-nums">
                {agenda.dijadwalkanUlang}
              </div>
              <div className="text-[11px] text-slate-500 truncate">Jadwal Ulang</div>
            </div>
            <div className="px-1.5 py-1">
              <div className="text-base font-bold text-rose-700 tabular-nums">
                {agenda.dibatalkan}
              </div>
              <div className="text-[11px] text-slate-500 truncate">Dibatalkan</div>
            </div>
          </div>
        </article>

        {/* Kartu Progres 3: Kegiatan & Pekerjaan */}
        <article
          data-testid="exec-card-pekerjaan"
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4 min-w-0"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BriefcaseBusiness className="w-4 h-4 text-indigo-600 shrink-0" />
                <h2 className="text-sm font-bold text-slate-900 truncate">
                  Kegiatan &amp; Pekerjaan
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('pekerjaan')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0"
              >
                <span>Pantau</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div>
                <div className="text-2xl font-bold text-slate-900 tabular-nums">
                  {pekerjaan.rataRataProgres}%
                </div>
                <div className="text-xs text-slate-500">
                  Progres fisik ({pekerjaan.selesai}/{pekerjaan.totalPaket} paket · {pekerjaan.subKegiatanRingkasan.jumlahSubKegiatan} sub kegiatan)
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold text-emerald-700 tabular-nums">
                  {formatPersenId(pekerjaan.subKegiatanRingkasan.persentaseCapaianTotal)}
                </div>
                <div className="text-[11px] text-slate-500">Capaian Sub Kegiatan</div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div
                className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden"
                role="progressbar"
                aria-valuenow={pekerjaan.rataRataProgres}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Rata-rata progres fisik pekerjaan"
              >
                <div
                  className="bg-indigo-600 h-full rounded-full transition-all"
                  style={{ width: `${Math.min(100, pekerjaan.rataRataProgres)}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  {pekerjaan.terlambat > 0
                    ? `${pekerjaan.terlambat} paket terlambat · ${pekerjaan.mendekatiTenggat} mendekati tenggat`
                    : pekerjaan.mendekatiTenggat > 0
                    ? `${pekerjaan.mendekatiTenggat} paket mendekati tenggat`
                    : `${pekerjaan.jumlahRekeningUnik} kode rekening aktif`}
                </span>
                <span className="font-mono tabular-nums text-slate-600">
                  Kontrak: {formatPersenId(pekerjaan.subKegiatanRingkasan.persentaseKontrakTotal)}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 grid grid-cols-3 divide-x divide-slate-100 text-center">
            <div className="px-1.5 py-1 min-w-0">
              <div className="text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap" title={formatRupiah(pekerjaan.subKegiatanRingkasan.paguTotal)}>
                {formatRupiahCompact(pekerjaan.subKegiatanRingkasan.paguTotal)}
              </div>
              <div className="text-[11px] text-slate-500 truncate">Pagu Sub Keg.</div>
            </div>
            <div className="px-1.5 py-1 min-w-0">
              <div className="text-sm font-bold text-blue-700 tabular-nums whitespace-nowrap" title={formatRupiah(pekerjaan.totalNilaiKontrak)}>
                {formatRupiahCompact(pekerjaan.totalNilaiKontrak)}
              </div>
              <div className="text-[11px] text-slate-500 truncate">Terkontrak</div>
            </div>
            <div className="px-1.5 py-1 min-w-0">
              <div className="text-sm font-bold text-emerald-700 tabular-nums whitespace-nowrap" title={formatRupiah(pekerjaan.subKegiatanRingkasan.totalSudahCair)}>
                {formatRupiahCompact(pekerjaan.subKegiatanRingkasan.totalSudahCair)}
              </div>
              <div className="text-[11px] text-slate-500 truncate">Capaian Cair</div>
            </div>
          </div>
        </article>
      </section>

      {/* Row 2: Persuratan Pipeline Infographic & Monthly Trend + Personel Chart */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left 5 cols: Donut + 7-Stage Pipeline Chart */}
        <article
          data-testid="exec-chart-persuratan"
          className="xl:col-span-5 bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-5 min-w-0"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Infografis Status &amp; Tahapan Surat
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Komposisi penyelesaian dan sebaran naskah di 7 tahap tindak lanjut
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('surat')}
              className="text-xs font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0"
            >
              Lihat Tabel
            </button>
          </div>

          {/* Donut + Legend */}
          <div className="flex flex-col sm:flex-row items-center gap-5">
            <DonutChart
              segments={persuratan.donutSegments}
              total={persuratan.total}
              centerLabel="Distribusi Status Surat"
              centerSublabel="Total Surat"
              testId="donut-persuratan"
            />
            <div className="flex-1 w-full space-y-2.5">
              {persuratan.donutSegments.map((seg) => (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() =>
                    onOpenSuratWithFilter({
                      tahap:
                        seg.key === 'selesai'
                          ? 'selesai'
                          : seg.key === 'perlu_disposisi'
                          ? 'perlu_disposisi'
                          : 'aktif',
                    })
                  }
                  className="w-full flex items-center justify-between gap-2 text-xs py-1 px-2 -mx-2 rounded-lg hover:bg-slate-50 transition-colors text-left"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="font-medium text-slate-700 truncate">{seg.label}</span>
                  </span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                    {seg.count} ({seg.pct}%)
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* 7-Stage Pipeline Bar Infographic */}
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Sebaran per Tahap (T1–T7)</span>
              <span className="text-[11px] text-slate-500">
                Aktif (biru) · Selesai (hijau)
              </span>
            </div>
            <div className="space-y-2">
              {persuratan.tahapDistribution.map((st) => {
                const aktifPct = (st.aktifCount / maxStageCount) * 100;
                const selesaiPct = (st.selesaiCount / maxStageCount) * 100;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onOpenSuratWithFilter({ tahap: st.id })}
                    className="w-full group flex items-center gap-2.5 text-xs text-left hover:bg-slate-50 rounded-md py-0.5 px-1 -mx-1 transition-colors"
                    title={`${st.nama}: ${st.aktifCount} aktif, ${st.selesaiCount} selesai`}
                  >
                    <span className="w-36 sm:w-40 text-[11px] font-medium text-slate-700 truncate shrink-0 group-hover:text-blue-700">
                      {st.shortLabel}
                    </span>
                    <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
                      {aktifPct > 0 && (
                        <div
                          className="bg-blue-600 h-full"
                          style={{ width: `${aktifPct}%` }}
                        />
                      )}
                      {selesaiPct > 0 && (
                        <div
                          className="bg-emerald-600 h-full"
                          style={{ width: `${selesaiPct}%` }}
                        />
                      )}
                    </div>
                    <span className="w-10 text-right font-mono text-[11px] font-bold text-slate-800 tabular-nums shrink-0">
                      {st.totalCount}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </article>

        {/* Right 7 cols: Monthly Activity Chart + Personel Workload Bar Chart */}
        <article
          data-testid="exec-chart-bulanan-personel"
          className="xl:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-5 min-w-0"
        >
          {/* Daily Activity Bar Chart (Per Selected Month) */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Grafik Tren Aktivitas Harian</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {dailySummary.monthLabel}: {dailySummary.totalSurat} Surat Masuk · {dailySummary.totalAgenda} Agenda Kegiatan
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    aria-label="Bulan sebelumnya"
                    disabled={!canPrevMonth}
                    onClick={() => {
                      if (canPrevMonth) {
                        handleSelectMonthKey(monthOptionsInfo.options[currentMonthIndex - 1].monthKey);
                      }
                    }}
                    className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-35 disabled:pointer-events-none transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <select
                    data-testid="exec-month-select"
                    aria-label="Pilih bulan tren aktivitas harian"
                    value={selectedMonthKey}
                    onChange={(e) => handleSelectMonthKey(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-slate-800 px-1.5 py-1 focus:outline-none cursor-pointer"
                  >
                    {monthOptionsInfo.options.map((opt) => (
                      <option key={opt.monthKey} value={opt.monthKey}>
                        {opt.shortLabel} ({opt.suratCount} srt · {opt.agendaCount} agd)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label="Bulan berikutnya"
                    disabled={!canNextMonth}
                    onClick={() => {
                      if (canNextMonth) {
                        handleSelectMonthKey(monthOptionsInfo.options[currentMonthIndex + 1].monthKey);
                      }
                    }}
                    className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-35 disabled:pointer-events-none transition-colors"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
                  <span>Surat Masuk</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-cyan-500 inline-block" />
                  <span>Agenda Kegiatan</span>
                </span>
              </div>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {inspectedPoint
                  ? `Tgl ${inspectedPoint.day} ${dailySummary.monthLabel}: ${inspectedPoint.suratCount} surat (${inspectedPoint.suratSelesaiCount} selesai), ${inspectedPoint.agendaCount} agenda`
                  : dailySummary.totalSurat === 0 && dailySummary.totalAgenda === 0
                  ? `Belum ada surat maupun agenda pada ${dailySummary.monthLabel}`
                  : `Rentang Tanggal 1–${dailySummary.daysInMonth} (klik tanggal untuk detail)`}
              </span>
            </div>

            <div
              data-testid="chart-daily-activity"
              style={{
                gridTemplateColumns: `repeat(${dailySummary.daysInMonth}, minmax(0, 1fr))`,
              }}
              className="grid gap-[2px] sm:gap-1 items-end h-44 pt-5 pb-1 px-0.5 border-b border-slate-200"
            >
              {dailySummary.days.map((pt) => {
                const suratH =
                  pt.suratCount > 0
                    ? Math.max(10, Math.round((pt.suratCount / dailySummary.maxDailyValue) * 100))
                    : 0;
                const agendaH =
                  pt.agendaCount > 0
                    ? Math.max(10, Math.round((pt.agendaCount / dailySummary.maxDailyValue) * 100))
                    : 0;
                const showTick =
                  pt.day === 1 ||
                  (pt.day % 5 === 0 && dailySummary.daysInMonth - pt.day >= 2) ||
                  pt.day === dailySummary.daysInMonth;
                const isToday = pt.isoDate === todayIso;
                const isSelected = inspectedDay === pt.day;
                const hasActivity = pt.suratCount > 0 || pt.agendaCount > 0;

                return (
                  <button
                    key={pt.day}
                    type="button"
                    onClick={() => setInspectedDay((prev) => (prev === pt.day ? null : pt.day))}
                    aria-label={`Tanggal ${pt.day} ${dailySummary.monthLabel}: ${pt.suratCount} surat masuk, ${pt.agendaCount} agenda`}
                    title={`Tgl ${pt.day} ${dailySummary.monthLabel}: ${pt.suratCount} surat masuk (${pt.suratSelesaiCount} selesai), ${pt.agendaCount} agenda`}
                    className={`flex flex-col items-center justify-end h-full min-w-0 group rounded-t-sm transition-colors ${
                      isSelected
                        ? 'bg-slate-100'
                        : isToday
                        ? 'bg-blue-50/70'
                        : hasActivity
                        ? 'hover:bg-slate-50'
                        : ''
                    }`}
                  >
                    <div className="w-full flex-1 flex items-end justify-center gap-[1px] sm:gap-[2px] min-h-0">
                      <div className="flex flex-col items-center justify-end h-full w-1/2 max-w-[10px]">
                        {pt.suratCount > 0 && (
                          <span className="hidden sm:block text-[9px] font-mono font-semibold text-blue-700 leading-none mb-0.5 tabular-nums">
                            {pt.suratCount}
                          </span>
                        )}
                        {pt.suratCount > 0 && (
                          <div
                            className="w-full rounded-t-[2px] transition-all bg-blue-600 group-hover:bg-blue-500"
                            style={{ height: `${suratH}%` }}
                          />
                        )}
                      </div>
                      <div className="flex flex-col items-center justify-end h-full w-1/2 max-w-[10px]">
                        {pt.agendaCount > 0 && (
                          <span className="hidden sm:block text-[9px] font-mono font-semibold text-cyan-700 leading-none mb-0.5 tabular-nums">
                            {pt.agendaCount}
                          </span>
                        )}
                        {pt.agendaCount > 0 && (
                          <div
                            className="w-full rounded-t-[2px] transition-all bg-cyan-500 group-hover:bg-cyan-400"
                            style={{ height: `${agendaH}%` }}
                          />
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-[9px] sm:text-[10px] mt-1.5 leading-none tabular-nums ${
                        isToday || isSelected
                          ? 'font-bold text-blue-700'
                          : showTick
                          ? 'font-medium text-slate-500'
                          : 'text-transparent select-none'
                      }`}
                    >
                      {showTick || isToday || isSelected ? pt.day : '\u00A0'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Personel Workload Infographic */}
          <div className="pt-2 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                Beban Disposisi Personel
              </span>
              <span className="text-[11px] text-slate-500">
                Aktif (biru) · Selesai (hijau) · Klik nama untuk filter
              </span>
            </div>
            {persuratan.personelBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                Belum ada personel terdaftar.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2">
                {persuratan.personelBreakdown.map((p) => {
                  const selesaiW = (p.selesai / maxPersonelCount) * 100;
                  const aktifW = (p.aktif / maxPersonelCount) * 100;
                  return (
                    <button
                      key={p.nama}
                      type="button"
                      onClick={() => onOpenSuratWithFilter({ personel: p.nama })}
                      className="flex items-center gap-2.5 text-xs text-left hover:bg-slate-50 rounded-md py-1 px-1.5 -mx-1.5 transition-colors min-w-0"
                      title={`${p.nama}: ${p.aktif} aktif, ${p.selesai} selesai`}
                    >
                      <span className="w-32 sm:w-36 font-medium text-slate-700 truncate shrink-0">
                        {p.nama}
                      </span>
                      <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden flex min-w-[40px]">
                        {selesaiW > 0 && (
                          <div
                            className="bg-emerald-600 h-full"
                            style={{ width: `${selesaiW}%` }}
                          />
                        )}
                        {aktifW > 0 && (
                          <div
                            className="bg-blue-600 h-full"
                            style={{ width: `${aktifW}%` }}
                          />
                        )}
                      </div>
                      <span className="w-16 text-right font-mono text-[11px] font-bold text-slate-800 tabular-nums shrink-0">
                        {p.total} srt
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </article>
      </section>

      {/* Row 3: Pekerjaan Financial & Physical Progress + Agenda Category & Upcoming */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left 7 cols: Pekerjaan Budget Funnel, Status Donut, and Priority Paket Progress */}
        <article
          data-testid="exec-chart-pekerjaan"
          className="xl:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-5 min-w-0"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Infografis Serapan Anggaran &amp; Progres Pekerjaan
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan pagu unik rekening, nilai kontrak, realisasi pencairan, dan progres tahapan
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('pekerjaan')}
              className="text-xs font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0"
            >
              Kelola Pekerjaan
            </button>
          </div>

          {/* Budget Funnel Bars */}
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="font-medium text-slate-700">
                  Pagu Anggaran Unik ({pekerjaan.jumlahRekeningUnik} Kode Rekening)
                </span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {formatRupiah(pekerjaan.totalAnggaran)}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="bg-slate-700 h-full rounded-full"
                  style={{ width: pekerjaan.totalAnggaran > 0 ? '100%' : '0%' }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="font-medium text-slate-700">
                  Nilai Terkontrak / Realisasi ({pekerjaan.persentaseKontrakDariPagu}% dari Pagu)
                </span>
                <span className="font-mono font-bold text-blue-700 tabular-nums">
                  {formatRupiah(pekerjaan.totalNilaiKontrak)}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="bg-blue-600 h-full rounded-full transition-all"
                  style={{ width: `${Math.min(100, pekerjaan.persentaseKontrakDariPagu)}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="font-medium text-slate-700">
                  Sudah Dicairkan ({pekerjaan.persentaseCairDariKontrak}% Kontrak · {pekerjaan.persentaseCairDariPagu}% Pagu)
                </span>
                <span className="font-mono font-bold text-emerald-700 tabular-nums">
                  {formatRupiah(pekerjaan.totalNilaiSudahCair)}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="bg-emerald-600 h-full rounded-full transition-all"
                  style={{ width: `${Math.min(100, pekerjaan.persentaseCairDariPagu)}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
              <span>
                Sisa Pagu: <strong className="text-slate-700 tabular-nums">{formatRupiah(pekerjaan.sisaPaguTotal)}</strong>
              </span>
              <span>
                {pekerjaan.byJenis
                  .map((j) => `${j.jenisPelaksanaan}: ${j.totalPaket} paket (${j.selesai} selesai)`)
                  .join(' · ')}
              </span>
            </div>
          </div>

          {/* Status Donut + Priority Paket Progress Bars */}
          <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-5 flex flex-col items-center gap-4 min-w-0">
              <DonutChart
                segments={pekerjaan.statusDonutSegments}
                total={pekerjaan.totalPaket}
                centerLabel="Status Paket Pekerjaan"
                centerSublabel="Total Paket"
                testId="donut-pekerjaan"
              />
              <div className="w-full space-y-1.5">
                {pekerjaan.statusDonutSegments.map((seg) => (
                  <div
                    key={seg.key}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="text-slate-700 truncate">{seg.label}</span>
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                      {seg.count} ({seg.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="md:col-span-7 space-y-2.5 min-w-0">
              <div className="text-xs font-semibold text-slate-700">
                Progres Paket Prioritas
              </div>
              {pekerjaan.paketHighlights.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  Belum ada paket kegiatan/pekerjaan pada cakupan tahun ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pekerjaan.paketHighlights.map((pkt) => {
                    const barColor =
                      pkt.overallStatus === 'selesai'
                        ? 'bg-emerald-600'
                        : pkt.overallStatus === 'terlambat'
                        ? 'bg-rose-600'
                        : pkt.overallStatus === 'sedang_berjalan'
                        ? 'bg-indigo-600'
                        : 'bg-slate-400';
                    const statusText =
                      pkt.overallStatus === 'selesai'
                        ? 'Selesai'
                        : pkt.overallStatus === 'terlambat'
                        ? 'Terlambat'
                        : pkt.overallStatus === 'sedang_berjalan'
                        ? 'Berjalan'
                        : 'Belum Mulai';
                    return (
                      <button
                        key={pkt.id}
                        type="button"
                        onClick={() => onOpenPaketWorkflow(pkt.id)}
                        className="w-full text-left hover:bg-slate-50 rounded-lg p-1.5 -mx-1.5 transition-colors space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-800 truncate">
                            {pkt.judul}
                          </span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                            {pkt.persentase}%
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`${barColor} h-full rounded-full transition-all`}
                            style={{ width: `${pkt.persentase}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="truncate">
                            {statusText} · {pkt.jenisPelaksanaan}
                          </span>
                          <span className="font-mono tabular-nums shrink-0">
                            Tenggat: {pkt.tenggatWaktu || '-'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </article>

        {/* Right 5 cols: Agenda Status Donut, Kategori Bars & Upcoming Schedule */}
        <article
          data-testid="exec-chart-agenda"
          className="xl:col-span-5 bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-5 min-w-0"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Infografis Agenda &amp; Jadwal Terdekat
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sebaran status, kategori kegiatan, dan agenda terdekat tim
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('agenda')}
              className="text-xs font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0"
            >
              Buka Agenda
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            <DonutChart
              segments={agenda.statusDonutSegments}
              total={agenda.total}
              centerLabel="Status Agenda"
              centerSublabel="Total Agenda"
              testId="donut-agenda"
            />
            <div className="flex-1 w-full space-y-2">
              {agenda.kategoriDistribution.map((kat) => {
                const w = (kat.count / maxAgendaKatCount) * 100;
                return (
                  <div key={kat.kategori} className="space-y-0.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-700 font-medium truncate">
                        {kat.kategori}
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                        {kat.count}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${w}%`, backgroundColor: kat.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Upcoming Agenda List */}
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                Agenda Terdekat (Aktif)
              </span>
              <span className="text-[11px] text-slate-500">
                Klik agenda untuk lihat detail
              </span>
            </div>
            {agenda.upcomingEvents.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                Belum ada agenda terjadwal mulai hari ini ke depan.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {agenda.upcomingEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onOpenAgendaEvent(ev)}
                    className="w-full py-2 px-1.5 -mx-1.5 hover:bg-slate-50 rounded-md transition-colors text-left flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {ev.judul}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {formatIndonesianDateFull(ev.tanggal)} · {formatAgendaTimeRange(ev)} · {ev.lokasi}
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-blue-700 shrink-0">
                      {ev.kategori}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </article>
      </section>

      {/* Row 4: Pagu Total & Capaian Per Sub Kegiatan */}
      <section
        data-testid="exec-subkegiatan-section"
        aria-label="Ringkasan Pagu dan Capaian Sub Kegiatan"
        className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4 min-w-0"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BriefcaseBusiness className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Pagu &amp; Persentase Capaian Sub Kegiatan</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Rekapitulasi pagu total Sub Kegiatan, pagu per Sub Kegiatan, realisasi pencairan, serta persentase capaian pada {activeTahunLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('pekerjaan')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <span>Buka Kegiatan &amp; Pekerjaan</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 4 Ringkasan Total Sub Kegiatan */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div
            data-testid="exec-subkegiatan-pagu-total"
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 min-w-0"
          >
            <div className="text-[11px] font-medium text-slate-500">
              Pagu Total Sub Kegiatan
            </div>
            <div className="text-base sm:text-lg font-bold text-slate-900 font-mono tabular-nums mt-1 truncate" title={formatRupiah(pekerjaan.subKegiatanRingkasan.paguTotal)}>
              {formatRupiah(pekerjaan.subKegiatanRingkasan.paguTotal)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {pekerjaan.subKegiatanRingkasan.jumlahSubKegiatan} Sub Kegiatan · {pekerjaan.jumlahRekeningUnik} Rekening
            </div>
          </div>

          <div
            data-testid="exec-subkegiatan-capaian-total"
            className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 min-w-0"
          >
            <div className="text-[11px] font-medium text-emerald-800">
              Persentase Capaian Total Sub Kegiatan
            </div>
            <div className="text-base sm:text-lg font-bold text-emerald-700 font-mono tabular-nums mt-1">
              {formatPersenId(pekerjaan.subKegiatanRingkasan.persentaseCapaianTotal)}
            </div>
            <div className="text-[11px] text-emerald-800/80 font-mono tabular-nums mt-0.5 truncate" title={formatRupiah(pekerjaan.subKegiatanRingkasan.totalSudahCair)}>
              Realisasi Cair: {formatRupiah(pekerjaan.subKegiatanRingkasan.totalSudahCair)}
            </div>
          </div>

          <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 min-w-0">
            <div className="text-[11px] font-medium text-blue-800">
              Total Nilai Terkontrak
            </div>
            <div className="text-base sm:text-lg font-bold text-blue-700 font-mono tabular-nums mt-1 truncate" title={formatRupiah(pekerjaan.subKegiatanRingkasan.totalNilaiKontrak)}>
              {formatRupiah(pekerjaan.subKegiatanRingkasan.totalNilaiKontrak)}
            </div>
            <div className="text-[11px] text-blue-800/80 font-mono tabular-nums mt-0.5">
              {formatPersenId(pekerjaan.subKegiatanRingkasan.persentaseKontrakTotal)} dari Pagu Total
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500">
              Sisa Pagu Sub Kegiatan
            </div>
            <div className={`text-base sm:text-lg font-bold font-mono tabular-nums mt-1 truncate ${pekerjaan.subKegiatanRingkasan.sisaPagu < 0 ? 'text-rose-700' : 'text-slate-900'}`} title={formatRupiah(pekerjaan.subKegiatanRingkasan.sisaPagu)}>
              {pekerjaan.subKegiatanRingkasan.sisaPagu < 0 ? '-' : ''}
              {formatRupiah(Math.abs(pekerjaan.subKegiatanRingkasan.sisaPagu))}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              Rata-rata fisik: {pekerjaan.rataRataProgres}% ({pekerjaan.selesai}/{pekerjaan.totalPaket} selesai)
            </div>
          </div>
        </div>

        {/* Tabel Pagu & Capaian Per Sub Kegiatan */}
        {pekerjaan.subKegiatanRingkasan.items.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">
            Belum ada data Sub Kegiatan atau Kode Rekening pada cakupan {activeTahunLabel}.
          </p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table
              data-testid="exec-subkegiatan-table"
              className="w-full text-left border-collapse text-xs min-w-[760px]"
            >
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wide">
                  <th className="py-2.5 px-3 w-36">Kode</th>
                  <th className="py-2.5 px-3">Sub Kegiatan</th>
                  <th className="py-2.5 px-3 text-right">Pagu Sub Kegiatan</th>
                  <th className="py-2.5 px-3 text-right">Realisasi / Cair</th>
                  <th className="py-2.5 px-3 w-44">Capaian (%)</th>
                  <th className="py-2.5 px-3 text-right">Sisa Pagu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pekerjaan.subKegiatanRingkasan.items.map((item) => {
                  const barPct = Math.min(100, Math.max(0, item.persentaseCapaian));
                  const barColor =
                    item.persentaseCapaian >= 80
                      ? 'bg-emerald-600'
                      : item.persentaseCapaian >= 40
                      ? 'bg-blue-600'
                      : 'bg-amber-500';
                  return (
                    <tr key={item.groupKey} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-3 align-top font-mono text-[11px] font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                        {item.kodeSubKegiatan || '-'}
                      </td>
                      <td className="py-3 px-3 align-top">
                        <div className="font-semibold text-slate-900 leading-snug">
                          {item.namaSubKegiatan}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {item.jumlahRekening} kode rekening · {item.jumlahPaket} kegiatan ({item.paketSelesai} selesai · fisik {item.rataRataProgresFisik}%)
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatRupiah(item.paguTotal)}
                      </td>
                      <td className="py-3 px-3 align-top text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-emerald-700">
                          {formatRupiah(item.totalSudahCair)}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Kontrak: {formatRupiahCompact(item.totalNilaiKontrak)} ({formatPersenId(item.persentaseKontrak)})
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top">
                        <div className="flex items-center justify-between gap-2 font-mono font-bold text-slate-900 tabular-nums">
                          <span>{formatPersenId(item.persentaseCapaian)}</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden mt-1.5">
                          <div
                            className={`${barColor} h-full rounded-full transition-all`}
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </td>
                      <td
                        className={`py-3 px-3 align-top text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          item.sisaPagu < 0 ? 'text-rose-700' : 'text-slate-700'
                        }`}
                      >
                        {item.sisaPagu < 0 ? '-' : ''}
                        {formatRupiah(Math.abs(item.sisaPagu))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-900 text-white font-semibold">
                  <td className="py-2.5 px-3 text-[11px] uppercase tracking-wide" colSpan={2}>
                    Total Keseluruhan Sub Kegiatan ({pekerjaan.subKegiatanRingkasan.jumlahSubKegiatan})
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatRupiah(pekerjaan.subKegiatanRingkasan.paguTotal)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-emerald-300">
                    {formatRupiah(pekerjaan.subKegiatanRingkasan.totalSudahCair)}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-emerald-300">
                    {formatPersenId(pekerjaan.subKegiatanRingkasan.persentaseCapaianTotal)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {pekerjaan.subKegiatanRingkasan.sisaPagu < 0 ? '-' : ''}
                    {formatRupiah(Math.abs(pekerjaan.subKegiatanRingkasan.sisaPagu))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
