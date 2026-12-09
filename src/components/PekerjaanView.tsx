import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BriefcaseBusiness,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileSpreadsheet,
  Gift,
  Landmark,
  Layers,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import {
  JenisPelaksanaan,
  KategoriBelanjaKhusus,
  PaketPekerjaan,
  PejabatConfig,
  Personel,
  RekeningAnggaran,
  Role,
  SkemaPembayaran,
  StatusPencairan,
  SubKegiatanMaster,
} from '../types';
import { INITIAL_PEJABAT } from '../data/initialData';
import { SubKegiatanEditTarget } from './ModalSubKegiatan';
import {
  JENIS_PELAKSANAAN_LIST,
  PaketOverallStatus,
  SKEMA_PEMBAYARAN_LIST,
  STATUS_PENCAIRAN_LIST,
  calculatePekerjaanStats,
  computePaketProgress,
  filterPaketPekerjaan,
  formatRupiah,
  formatTanggalDdMmYyyy,
  formatTanggalDisplay,
  getAvailableKodeRekeningOptions,
  getAvailablePicNames,
  getAvailableSubKegiatanOptions,
  getAvailableTahunAnggaran,
  getPaketKategoriBelanja,
  getPaketTahunAnggaran,
  getTodayLocalIso,
  groupRekeningSummariesBySubKegiatan,
  matchesSubKegiatanFilter,
  normalizeKodeRekening,
  resolvePaketPaguInfo,
  resolveTerminNominal,
  summarizeMakananMinuman,
  summarizePaketByJenis,
  summarizePaketByTahunAnggaran,
  summarizeRekeningAnggaran,
  summarizeSubKegiatanMaster,
  summarizeTerminPencairan,
} from '../utils/pekerjaanLogic';
import { exportPekerjaanRekapXlsx } from '../utils/xlsxReports';
import { TahunAnggaranFilter } from '../utils/tahunAnggaranLogic';

interface SubKegiatanColorTheme {
  groupBg: string;
  groupBorder: string;
  headerBg: string;
  headerBorder: string;
  dotBg: string;
  titleText: string;
  metaText: string;
  prefixBadge: string;
  cardBorder: string;
  cardSelected: string;
  subStrip: string;
}

const SUBKEGIATAN_COLOR_THEMES: SubKegiatanColorTheme[] = [
  {
    groupBg: 'bg-blue-50/55',
    groupBorder: 'border-blue-200',
    headerBg: 'bg-blue-100/75',
    headerBorder: 'border-blue-200',
    dotBg: 'bg-blue-600',
    titleText: 'text-blue-950',
    metaText: 'text-blue-800',
    prefixBadge: 'bg-white border-blue-300 text-blue-900',
    cardBorder: 'border-blue-200 bg-white hover:border-blue-400',
    cardSelected: 'border-blue-600 bg-blue-50/90 ring-2 ring-blue-500/40',
    subStrip: 'bg-blue-50/90 border-blue-200 border-l-blue-600 text-blue-950',
  },
  {
    groupBg: 'bg-emerald-50/55',
    groupBorder: 'border-emerald-200',
    headerBg: 'bg-emerald-100/75',
    headerBorder: 'border-emerald-200',
    dotBg: 'bg-emerald-600',
    titleText: 'text-emerald-950',
    metaText: 'text-emerald-800',
    prefixBadge: 'bg-white border-emerald-300 text-emerald-900',
    cardBorder: 'border-emerald-200 bg-white hover:border-emerald-400',
    cardSelected: 'border-emerald-600 bg-emerald-50/90 ring-2 ring-emerald-500/40',
    subStrip: 'bg-emerald-50/90 border-emerald-200 border-l-emerald-600 text-emerald-950',
  },
  {
    groupBg: 'bg-violet-50/55',
    groupBorder: 'border-violet-200',
    headerBg: 'bg-violet-100/75',
    headerBorder: 'border-violet-200',
    dotBg: 'bg-violet-600',
    titleText: 'text-violet-950',
    metaText: 'text-violet-800',
    prefixBadge: 'bg-white border-violet-300 text-violet-900',
    cardBorder: 'border-violet-200 bg-white hover:border-violet-400',
    cardSelected: 'border-violet-600 bg-violet-50/90 ring-2 ring-violet-500/40',
    subStrip: 'bg-violet-50/90 border-violet-200 border-l-violet-600 text-violet-950',
  },
  {
    groupBg: 'bg-amber-50/55',
    groupBorder: 'border-amber-200',
    headerBg: 'bg-amber-100/75',
    headerBorder: 'border-amber-200',
    dotBg: 'bg-amber-600',
    titleText: 'text-amber-950',
    metaText: 'text-amber-900',
    prefixBadge: 'bg-white border-amber-300 text-amber-900',
    cardBorder: 'border-amber-200 bg-white hover:border-amber-400',
    cardSelected: 'border-amber-600 bg-amber-50/90 ring-2 ring-amber-500/40',
    subStrip: 'bg-amber-50/90 border-amber-200 border-l-amber-600 text-amber-950',
  },
  {
    groupBg: 'bg-cyan-50/55',
    groupBorder: 'border-cyan-200',
    headerBg: 'bg-cyan-100/75',
    headerBorder: 'border-cyan-200',
    dotBg: 'bg-cyan-600',
    titleText: 'text-cyan-950',
    metaText: 'text-cyan-900',
    prefixBadge: 'bg-white border-cyan-300 text-cyan-900',
    cardBorder: 'border-cyan-200 bg-white hover:border-cyan-400',
    cardSelected: 'border-cyan-600 bg-cyan-50/90 ring-2 ring-cyan-500/40',
    subStrip: 'bg-cyan-50/90 border-cyan-200 border-l-cyan-600 text-cyan-950',
  },
  {
    groupBg: 'bg-rose-50/55',
    groupBorder: 'border-rose-200',
    headerBg: 'bg-rose-100/75',
    headerBorder: 'border-rose-200',
    dotBg: 'bg-rose-600',
    titleText: 'text-rose-950',
    metaText: 'text-rose-900',
    prefixBadge: 'bg-white border-rose-300 text-rose-900',
    cardBorder: 'border-rose-200 bg-white hover:border-rose-400',
    cardSelected: 'border-rose-600 bg-rose-50/90 ring-2 ring-rose-500/40',
    subStrip: 'bg-rose-50/90 border-rose-200 border-l-rose-600 text-rose-950',
  },
];

const UNASSIGNED_SUBKEGIATAN_THEME: SubKegiatanColorTheme = {
  groupBg: 'bg-slate-50/80',
  groupBorder: 'border-slate-300',
  headerBg: 'bg-slate-100',
  headerBorder: 'border-slate-300',
  dotBg: 'bg-slate-500',
  titleText: 'text-slate-800',
  metaText: 'text-slate-600',
  prefixBadge: 'bg-white border-slate-300 text-slate-700',
  cardBorder: 'border-slate-200 bg-white hover:border-slate-400',
  cardSelected: 'border-slate-700 bg-slate-100 ring-2 ring-slate-400/40',
  subStrip: 'bg-slate-100 border-slate-200 border-l-slate-500 text-slate-700',
};

interface PekerjaanViewProps {
  paketList: PaketPekerjaan[];
  rekeningList: RekeningAnggaran[];
  subKegiatanList?: SubKegiatanMaster[];
  personelList: Personel[];
  pejabatConfig?: PejabatConfig;
  currentUser: Personel;
  currentRole: Role;
  activeTahunAnggaran?: TahunAnggaranFilter;
  canCreate?: boolean;
  onOpenCreate: () => void;
  onOpenEdit: (paket: PaketPekerjaan) => void;
  onOpenWorkflow: (paket: PaketPekerjaan) => void;
  onOpenKelolaRekening: () => void;
  onOpenKelolaSubKegiatan: (target?: SubKegiatanEditTarget) => void;
  onOpenPrint?: (opts: {
    selectedPaketId?: string;
    subKegiatan?: string | 'all';
    kodeRekening?: string | 'all';
    tahunAnggaran: number | 'all';
    jenisPelaksanaan: JenisPelaksanaan | 'all';
    skemaPembayaran?: SkemaPembayaran | 'all';
    statusPencairan: StatusPencairan | 'all';
    status: PaketOverallStatus | 'all';
    picNama?: string | 'all';
    searchQuery: string;
  }) => void;
  onDeletePaket: (paketId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const PekerjaanView: React.FC<PekerjaanViewProps> = ({
  paketList,
  rekeningList,
  subKegiatanList = [],
  pejabatConfig = INITIAL_PEJABAT,
  activeTahunAnggaran = 'all',
  canCreate = true,
  onOpenCreate,
  onOpenEdit,
  onOpenWorkflow,
  onOpenKelolaRekening,
  onOpenKelolaSubKegiatan,
  onOpenPrint,
  onDeletePaket,
  onNotify,
}) => {
  const todayIso = useMemo(() => getTodayLocalIso(), []);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubKegiatan, setSelectedSubKegiatan] = useState<string | 'all'>('all');
  const [selectedKodeRekening, setSelectedKodeRekening] = useState<string | 'all'>('all');
  const [selectedTahun, setSelectedTahun] = useState<number | 'all'>(activeTahunAnggaran);
  const [selectedJenis, setSelectedJenis] = useState<JenisPelaksanaan | 'all'>('all');
  const [selectedSkemaPembayaran, setSelectedSkemaPembayaran] = useState<SkemaPembayaran | 'all'>('all');
  const [selectedPencairan, setSelectedPencairan] = useState<StatusPencairan | 'all'>('all');
  const [selectedPic, setSelectedPic] = useState<string | 'all'>('all');
  const [selectedStatus, setSelectedStatus] = useState<PaketOverallStatus | 'all'>('all');
  const [selectedKategori, setSelectedKategori] = useState<KategoriBelanjaKhusus | 'all'>('all');

  useEffect(() => {
    setSelectedTahun(activeTahunAnggaran);
    setSelectedKodeRekening('all');
  }, [activeTahunAnggaran]);
  const [showRekeningStrip, setShowRekeningStrip] = useState(true);
  const [collapsedSubKegiatans, setCollapsedSubKegiatans] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);

  const toggleSubKegiatanGroup = (groupKey: string) => {
    setCollapsedSubKegiatans((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  };

  const availableYears = useMemo(
    () => getAvailableTahunAnggaran(paketList, rekeningList),
    [paketList, rekeningList]
  );

  const availablePics = useMemo(() => getAvailablePicNames(paketList), [paketList]);

  const subKegiatanFilterOptions = useMemo(
    () => getAvailableSubKegiatanOptions(paketList, rekeningList, subKegiatanList, selectedTahun),
    [paketList, rekeningList, subKegiatanList, selectedTahun]
  );

  const rekeningFilterOptions = useMemo(
    () =>
      getAvailableKodeRekeningOptions(
        paketList,
        rekeningList,
        selectedTahun,
        selectedSubKegiatan,
        subKegiatanList
      ),
    [paketList, rekeningList, selectedTahun, selectedSubKegiatan, subKegiatanList]
  );

  const allRekeningSummaries = useMemo(
    () => summarizeRekeningAnggaran(rekeningList, paketList, todayIso, subKegiatanList),
    [rekeningList, paketList, todayIso, subKegiatanList]
  );

  const allSubKegiatanGroupCount = useMemo(
    () => groupRekeningSummariesBySubKegiatan(allRekeningSummaries).length,
    [allRekeningSummaries]
  );

  const yearAndSubScopedRekeningSummaries = useMemo(
    () =>
      allRekeningSummaries.filter(
        (s) =>
          (selectedTahun === 'all' || s.rekening.tahunAnggaran === selectedTahun) &&
          (selectedSubKegiatan === 'all' ||
            matchesSubKegiatanFilter(
              {
                key: s.subKegiatanGroupKey,
                label: s.subKegiatanLabel,
                prefix: s.subKegiatanPrefix,
              },
              selectedSubKegiatan
            ))
      ),
    [allRekeningSummaries, selectedTahun, selectedSubKegiatan]
  );

  const kategoriRekeningTotals = useMemo(() => {
    let maminCount = 0;
    let maminPagu = 0;
    let souvenirCount = 0;
    let souvenirPagu = 0;
    let regulerCount = 0;
    let regulerPagu = 0;
    for (const s of yearAndSubScopedRekeningSummaries) {
      if (s.kategoriBelanja === 'mamin') {
        maminCount += 1;
        maminPagu += s.rekening.paguAnggaran || 0;
      } else if (s.kategoriBelanja === 'souvenir') {
        souvenirCount += 1;
        souvenirPagu += s.rekening.paguAnggaran || 0;
      } else {
        regulerCount += 1;
        regulerPagu += s.rekening.paguAnggaran || 0;
      }
    }
    return { maminCount, maminPagu, souvenirCount, souvenirPagu, regulerCount, regulerPagu };
  }, [yearAndSubScopedRekeningSummaries]);

  const rekeningSummaries = useMemo(
    () =>
      selectedKategori === 'all'
        ? yearAndSubScopedRekeningSummaries
        : yearAndSubScopedRekeningSummaries.filter(
            (s) => s.kategoriBelanja === selectedKategori
          ),
    [yearAndSubScopedRekeningSummaries, selectedKategori]
  );

  const groupedRekeningSummaries = useMemo(
    () => groupRekeningSummariesBySubKegiatan(rekeningSummaries),
    [rekeningSummaries]
  );

  const subKegiatanCount = useMemo(
    () =>
      summarizeSubKegiatanMaster(subKegiatanList, rekeningList, paketList, todayIso).length,
    [subKegiatanList, rekeningList, paketList, todayIso]
  );

  const sharedCountByDedupeKey = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of paketList) {
      const info = resolvePaketPaguInfo(p, rekeningList);
      counts.set(info.dedupeKey, (counts.get(info.dedupeKey) || 0) + 1);
    }
    return counts;
  }, [paketList, rekeningList]);

  const stats = useMemo(
    () =>
      calculatePekerjaanStats(paketList, todayIso, rekeningList, {
        includeAllMasterRekening: true,
      }),
    [paketList, todayIso, rekeningList]
  );

  const filteredList = useMemo(() => {
    const baseFiltered = filterPaketPekerjaan(
      paketList,
      {
        searchQuery,
        subKegiatan: selectedSubKegiatan,
        subKegiatanList,
        kodeRekening: selectedKodeRekening,
        tahunAnggaran: selectedTahun,
        jenisPelaksanaan: selectedJenis,
        skemaPembayaran: selectedSkemaPembayaran,
        statusPencairan: selectedPencairan,
        picNama: selectedPic,
        status: selectedStatus,
      },
      todayIso,
      rekeningList
    );
    if (selectedKategori === 'all') return baseFiltered;
    return baseFiltered.filter((p) => {
      const paguInfo = resolvePaketPaguInfo(p, rekeningList);
      return getPaketKategoriBelanja(p, paguInfo.rekening) === selectedKategori;
    });
  }, [
    paketList,
    rekeningList,
    subKegiatanList,
    searchQuery,
    selectedSubKegiatan,
    selectedKodeRekening,
    selectedTahun,
    selectedJenis,
    selectedSkemaPembayaran,
    selectedPencairan,
    selectedPic,
    selectedStatus,
    selectedKategori,
    todayIso,
  ]);

  const handleExportXlsx = async () => {
    try {
      const hasNonYearNonSubFilters =
        selectedKodeRekening !== 'all' ||
        selectedJenis !== 'all' ||
        selectedSkemaPembayaran !== 'all' ||
        selectedPencairan !== 'all' ||
        selectedPic !== 'all' ||
        selectedStatus !== 'all' ||
        selectedKategori !== 'all' ||
        searchQuery.trim() !== '';

      const subScopedRekening =
        selectedSubKegiatan === 'all'
          ? rekeningList
          : allRekeningSummaries
              .filter((s) =>
                matchesSubKegiatanFilter(
                  {
                    key: s.subKegiatanGroupKey,
                    label: s.subKegiatanLabel,
                    prefix: s.subKegiatanPrefix,
                  },
                  selectedSubKegiatan
                )
              )
              .map((s) => s.rekening);

      const scopedRekeningForStats =
        selectedTahun === 'all'
          ? subScopedRekening
          : subScopedRekening.filter((r) => r.tahunAnggaran === selectedTahun);

      const includeAllScopedMasterRekening = !hasNonYearNonSubFilters;
      const statsForExport = calculatePekerjaanStats(
        filteredList,
        todayIso,
        includeAllScopedMasterRekening ? scopedRekeningForStats : rekeningList,
        { includeAllMasterRekening: includeAllScopedMasterRekening }
      );

      const subScopedPaket =
        selectedSubKegiatan === 'all'
          ? paketList
          : filterPaketPekerjaan(
              paketList,
              { subKegiatan: selectedSubKegiatan, subKegiatanList },
              todayIso,
              rekeningList
            );

      const tahunSummaries = summarizePaketByTahunAnggaran(
        subScopedPaket,
        todayIso,
        subScopedRekening
      );
      const jenisSummaries = summarizePaketByJenis(
        filteredList,
        todayIso,
        rekeningList
      );
      const rekeningPrintSummaries = summarizeRekeningAnggaran(
        rekeningList,
        filteredList,
        todayIso,
        subKegiatanList
      ).filter(
        (s) =>
          (includeAllScopedMasterRekening || s.jumlahPaket > 0) &&
          (selectedTahun === 'all' || s.rekening.tahunAnggaran === selectedTahun) &&
          (selectedSubKegiatan === 'all' ||
            matchesSubKegiatanFilter(
              {
                key: s.subKegiatanGroupKey,
                label: s.subKegiatanLabel,
                prefix: s.subKegiatanPrefix,
              },
              selectedSubKegiatan
            )) &&
          (selectedKodeRekening === 'all' ||
            normalizeKodeRekening(s.rekening.kodeRekening) ===
              normalizeKodeRekening(selectedKodeRekening)) &&
          (selectedKategori === 'all' || s.kategoriBelanja === selectedKategori)
      );

      const activeFilterLabels: string[] = [];
      if (selectedSubKegiatan !== 'all') {
        const matchedSub = subKegiatanFilterOptions.find(
          (o) => o.key === selectedSubKegiatan
        );
        activeFilterLabels.push(
          `Sub Kegiatan: ${matchedSub?.label || selectedSubKegiatan}`
        );
      }
      if (selectedKodeRekening !== 'all') {
        const matchedOpt = rekeningFilterOptions.find(
          (o) => o.key === selectedKodeRekening
        );
        activeFilterLabels.push(
          `Kode Rekening: ${matchedOpt?.kodeRekening || selectedKodeRekening}`
        );
      }
      if (selectedKategori !== 'all') {
        activeFilterLabels.push(
          `Kategori: ${
            selectedKategori === 'souvenir'
              ? 'Souvenir/Cendera Mata'
              : selectedKategori === 'mamin'
              ? 'Mamin'
              : 'Reguler'
          }`
        );
      }
      if (selectedTahun !== 'all') activeFilterLabels.push(`TA ${selectedTahun}`);
      if (selectedJenis !== 'all') {
        activeFilterLabels.push(`Pelaksanaan: ${selectedJenis}`);
      }
      if (selectedSkemaPembayaran !== 'all') {
        activeFilterLabels.push(`Pembayaran: ${selectedSkemaPembayaran}`);
      }
      if (selectedPencairan !== 'all') {
        activeFilterLabels.push(`Pencairan: ${selectedPencairan}`);
      }
      if (selectedStatus !== 'all') {
        const statusLabelMap: Record<PaketOverallStatus, string> = {
          belum_mulai: 'Belum Mulai',
          sedang_berjalan: 'Sedang Berjalan',
          terlambat: 'Terlambat',
          selesai: 'Selesai',
        };
        activeFilterLabels.push(`Progres: ${statusLabelMap[selectedStatus]}`);
      }
      if (selectedPic !== 'all') activeFilterLabels.push(`PIC: ${selectedPic}`);
      if (searchQuery.trim()) {
        activeFilterLabels.push(`Kata Kunci: "${searchQuery.trim()}"`);
      }

      await exportPekerjaanRekapXlsx(
        {
          items: filteredList,
          rekeningList,
          pejabatConfig,
          todayIso,
          stats: statsForExport,
          tahunSummaries,
          rekeningSummaries: rekeningPrintSummaries,
          jenisSummaries,
          activeFilterLabels,
          showTahunSummary: selectedTahun === 'all',
          includeRingkasan: true,
          includeTahapan: true,
          includeTtd: true,
        },
        `Pemantauan_Kegiatan_Pekerjaan_${todayIso}.xlsx`
      );
      onNotify(
        `Rekap XLSX (${filteredList.length} paket pekerjaan, F4 margin 1 cm) berhasil diunduh.`
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal mengekspor rekap ke XLSX.'
      );
    }
  };

  const handleConfirmDelete = async (paket: PaketPekerjaan) => {
    setIsDeletingId(paket.id);
    try {
      await onDeletePaket(paket.id);
      setConfirmDeleteId(null);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal menghapus paket pekerjaan.'
      );
    } finally {
      setIsDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-base sm:text-lg font-bold text-slate-900">
            Kegiatan &amp; Pekerjaan
          </h1>
          <p className="text-xs text-slate-500">
            Pantau paket kegiatan, pagu anggaran, durasi hari kalender, dan progres alur tahapan pelaksanaan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            data-testid="btn-kelola-subkegiatan"
            onClick={() => onOpenKelolaSubKegiatan()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Layers className="w-4 h-4 text-sky-700" />
            <span>Kelola Sub Kegiatan ({subKegiatanCount})</span>
          </button>
          <button
            type="button"
            onClick={onOpenKelolaRekening}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Landmark className="w-4 h-4 text-emerald-700" />
            <span>Kelola Kode Rekening ({rekeningList.length})</span>
          </button>
          {onOpenPrint && (
            <button
              type="button"
              onClick={() =>
                onOpenPrint({
                  subKegiatan: selectedSubKegiatan,
                  kodeRekening: selectedKodeRekening,
                  tahunAnggaran: selectedTahun,
                  jenisPelaksanaan: selectedJenis,
                  skemaPembayaran: selectedSkemaPembayaran,
                  statusPencairan: selectedPencairan,
                  picNama: selectedPic,
                  status: selectedStatus,
                  searchQuery,
                })
              }
              disabled={paketList.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4 text-blue-600" />
              <span>Cetak Pekerjaan</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportXlsx}
            disabled={filteredList.length === 0}
            title="Unduh rekap pekerjaan format XLSX (F4, margin 1 cm)"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Ekspor XLSX</span>
          </button>
          <button
            type="button"
            onClick={onOpenCreate}
            disabled={!canCreate}
            title={
              canCreate
                ? 'Tambah paket kegiatan & pekerjaan baru'
                : 'Mode arsip baca-saja aktif — beralih ke tahun berjalan atau buka kunci arsip untuk input baru'
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-sm transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Paket Pekerjaan</span>
          </button>
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          data-testid="kpi-total-pagu"
          className="p-4 rounded-xl border border-slate-200 bg-white"
        >
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-xs font-medium">Pagu Anggaran (Unik)</span>
            <Wallet className="w-4 h-4 text-slate-600" />
          </div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums">
            {formatRupiah(stats.totalAnggaran)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums space-y-0.5">
            <div>
              {allSubKegiatanGroupCount > 0 && stats.jumlahRekeningUnik > 0
                ? `${allSubKegiatanGroupCount} sub kegiatan · ${stats.jumlahRekeningUnik} kode rekening · ${stats.totalPaket} kegiatan · Progres ${stats.rataRataProgres}%`
                : stats.jumlahRekeningUnik > 0
                ? `${stats.jumlahRekeningUnik} kode rekening · ${stats.totalPaket} kegiatan · Progres ${stats.rataRataProgres}%`
                : `${stats.totalPaket} paket terdaftar · Rata-rata progres ${stats.rataRataProgres}%`}
            </div>
            {stats.totalNilaiKontrak > 0 && (
              <div className="font-mono text-[10px] text-emerald-700">
                Total Kontrak: {formatRupiah(stats.totalNilaiKontrak)} · Sisa:{' '}
                <span className={stats.sisaPaguTotal < 0 ? 'text-rose-700 font-semibold' : ''}>
                  {stats.sisaPaguTotal < 0 ? '-' : ''}
                  {formatRupiah(Math.abs(stats.sisaPaguTotal))}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between text-blue-600 mb-1.5">
            <span className="text-xs font-medium">Sedang Berjalan</span>
            <Clock className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-blue-900 font-mono tabular-nums">
            {stats.sedangBerjalan}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {stats.belumMulai} belum mulai · Dalam proses tahapan
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between text-amber-600 mb-1.5">
            <span className="text-xs font-medium">Perhatian Jadwal Selesai</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-900 font-mono tabular-nums">
            {stats.terlambat + stats.mendekatiTenggat}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {stats.terlambat} lewat jadwal · {stats.mendekatiTenggat} mendekati (≤ 7 hari)
          </div>
        </div>

        <div
          data-testid="kpi-pekerjaan-selesai"
          className="p-4 rounded-xl border border-slate-200 bg-white"
        >
          <div className="flex items-center justify-between text-emerald-600 mb-1.5">
            <span className="text-xs font-medium">Pekerjaan Selesai</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-900 font-mono tabular-nums">
            {stats.selesai}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
            {stats.kontrakSelesai > 0
              ? `Kontrak: ${formatRupiah(stats.kontrakSelesai)} · Sudah Cair: ${formatRupiah(stats.realisasiSelesai)}`
              : `Sudah Cair: ${formatRupiah(stats.realisasiSelesai)}`}
          </div>
        </div>
      </div>

      {/* Ringkasan Pagu Per Kode Rekening (Dikelompokkan per Sub Kegiatan) */}
      {yearAndSubScopedRekeningSummaries.length > 0 && (
        <div
          data-testid="rekening-summary-panel"
          className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Landmark className="w-4 h-4 text-emerald-700" />
              <span className="text-xs font-bold text-slate-900">
                Rekap Pagu Per Kode Rekening ({rekeningSummaries.length})
              </span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {groupedRekeningSummaries.length} Sub Kegiatan · 1 Kode Rekening = 1 Pagu Anggaran (Pagu Mamin &amp; Souvenir terpisah)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <button
                type="button"
                onClick={() => onOpenKelolaSubKegiatan()}
                className="font-semibold text-sky-700 hover:text-sky-900 underline cursor-pointer"
              >
                Kelola Sub Kegiatan
              </button>
              <button
                type="button"
                onClick={onOpenKelolaRekening}
                className="font-semibold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
              >
                Kelola Rekening
              </button>
              <button
                type="button"
                onClick={() => setShowRekeningStrip((v) => !v)}
                className="font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {showRekeningStrip ? 'Sembunyikan' : 'Tampilkan'}
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `Semua (${yearAndSubScopedRekeningSummaries.length})` },
                  { id: 'mamin', label: `Mamin (${kategoriRekeningTotals.maminCount})` },
                  {
                    id: 'souvenir',
                    label: `Souvenir/Cendera Mata (${kategoriRekeningTotals.souvenirCount})`,
                  },
                  { id: 'reguler', label: `Reguler (${kategoriRekeningTotals.regulerCount})` },
                ] as const
              ).map((tab) => {
                const isActiveTab = selectedKategori === tab.id;
                const activeClasses =
                  tab.id === 'mamin'
                    ? 'bg-amber-600 border-amber-600 text-white'
                    : tab.id === 'souvenir'
                    ? 'bg-fuchsia-600 border-fuchsia-600 text-white'
                    : 'bg-slate-900 border-slate-900 text-white';
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`filter-kategori-${tab.id}`}
                    onClick={() => setSelectedKategori(tab.id)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                      isActiveTab
                        ? activeClasses
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[10px] tabular-nums">
              {kategoriRekeningTotals.maminCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
                  <UtensilsCrossed className="w-3 h-3 text-amber-700 shrink-0" />
                  Pagu Mamin: {formatRupiah(kategoriRekeningTotals.maminPagu)}
                </span>
              )}
              {kategoriRekeningTotals.souvenirCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-fuchsia-50 border border-fuchsia-200 text-fuchsia-900 font-semibold">
                  <Gift className="w-3 h-3 text-fuchsia-700 shrink-0" />
                  Pagu Souvenir/Cendera Mata: {formatRupiah(kategoriRekeningTotals.souvenirPagu)}
                </span>
              )}
            </div>
          </div>

          {showRekeningStrip && (
            <div className="space-y-3">
              {groupedRekeningSummaries.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-slate-300 text-center text-[11px] text-slate-500">
                  Tidak ada Kode Rekening pada kategori belanja yang dipilih.
                </div>
              ) : (
                groupedRekeningSummaries.map((group, groupIdx) => {
                const theme =
                  group.groupKey === '__unassigned__'
                    ? UNASSIGNED_SUBKEGIATAN_THEME
                    : SUBKEGIATAN_COLOR_THEMES[
                        group.colorIndex % SUBKEGIATAN_COLOR_THEMES.length
                      ];
                const isGroupCollapsed = Boolean(collapsedSubKegiatans[group.groupKey]);
                return (
                  <div
                    key={group.groupKey}
                    data-testid={`subkegiatan-group-${groupIdx}`}
                    className={`rounded-xl border ${theme.groupBorder} ${theme.groupBg} overflow-hidden`}
                  >
                    {/* Header Kelompok Sub Kegiatan */}
                    <div
                      className={`px-3 py-2 ${isGroupCollapsed ? '' : `border-b ${theme.headerBorder}`} ${theme.headerBg} flex flex-wrap items-center justify-between gap-2`}
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          className={`w-2.5 h-2.5 rounded-xs shrink-0 ${theme.dotBg}`}
                          aria-hidden="true"
                        />
                        {group.subKegiatanPrefix && (
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-bold tabular-nums shrink-0 ${theme.prefixBadge}`}
                          >
                            {group.subKegiatanPrefix}
                          </span>
                        )}
                        <span className={`text-[11px] font-bold ${theme.titleText} truncate`}>
                          {group.subKegiatan}
                        </span>
                        <span className={`text-[10px] font-semibold tabular-nums ${theme.metaText} shrink-0`}>
                          ({group.items.length} rekening · {group.totalKegiatan} keg)
                        </span>
                      </div>
                      <div
                        className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold tabular-nums ${theme.metaText}`}
                      >
                        <span>
                          Total Pagu:{' '}
                          <strong className={theme.titleText}>
                            {formatRupiah(group.totalPagu)}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            group.totalSisaPagu < 0 ? 'text-rose-700 font-bold' : ''
                          }
                        >
                          Sisa: {group.totalSisaPagu < 0 ? '-' : ''}
                          {formatRupiah(Math.abs(group.totalSisaPagu))}
                        </span>
                        {group.groupKey !== '__unassigned__' && (
                          <button
                            type="button"
                            data-testid={`edit-group-subkegiatan-${groupIdx}`}
                            aria-label={`Edit Sub Kegiatan ${group.subKegiatan}`}
                            onClick={() => {
                              const matchedMaster = subKegiatanList.find(
                                (m) =>
                                  m.nama.trim().toLowerCase() ===
                                    group.subKegiatan.trim().toLowerCase() ||
                                  (group.subKegiatanPrefix &&
                                    m.kodeSubKegiatan?.trim() === group.subKegiatanPrefix)
                              );
                              onOpenKelolaSubKegiatan({
                                id: matchedMaster?.id,
                                kodeSubKegiatan:
                                  matchedMaster?.kodeSubKegiatan || group.subKegiatanPrefix,
                                nama: matchedMaster?.nama || group.subKegiatan,
                                catatan: matchedMaster?.catatan,
                              });
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold transition-colors cursor-pointer shrink-0 ${theme.prefixBadge} hover:opacity-85`}
                          >
                            <Pencil className="w-2.5 h-2.5" />
                            <span>Edit</span>
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid={`toggle-subkegiatan-${groupIdx}`}
                          aria-expanded={!isGroupCollapsed}
                          aria-label={`${isGroupCollapsed ? 'Tampilkan' : 'Sembunyikan'} rekap ${group.subKegiatan}`}
                          onClick={() => toggleSubKegiatanGroup(group.groupKey)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold transition-colors cursor-pointer shrink-0 ${theme.prefixBadge} hover:opacity-85`}
                        >
                          <span>{isGroupCollapsed ? 'Tampilkan' : 'Sembunyikan'}</span>
                          {isGroupCollapsed ? (
                            <ChevronDown className="w-3 h-3" />
                          ) : (
                            <ChevronUp className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Grid Kartu Kode Rekening dalam Sub Kegiatan */}
                    {!isGroupCollapsed && (
                      <div className="p-2.5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                      {group.items.map((item) => {
                        const normKey = normalizeKodeRekening(item.rekening.kodeRekening);
                        const isSelected =
                          selectedKodeRekening === normKey &&
                          selectedTahun === item.rekening.tahunAnggaran;
                        return (
                          <button
                            key={item.rekening.id}
                            type="button"
                            data-testid={`rekening-summary-card-${item.rekening.id}`}
                            onClick={() => {
                              if (isSelected) {
                                setSelectedKodeRekening('all');
                              } else {
                                setSelectedTahun(item.rekening.tahunAnggaran);
                                setSelectedKodeRekening(normKey);
                              }
                            }}
                            className={`flex flex-col justify-start items-stretch text-left p-3 rounded-xl border transition-all gap-1.5 ${
                              isSelected ? theme.cardSelected : theme.cardBorder
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[11px] text-slate-900 truncate tabular-nums">
                                {item.rekening.kodeRekening}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                {item.kategoriBelanja === 'souvenir' && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-fuchsia-100 border border-fuchsia-300 text-fuchsia-900 text-[9px] font-bold">
                                    <Gift className="w-2.5 h-2.5 shrink-0" />
                                    <span>Souvenir/Cendera Mata</span>
                                  </span>
                                )}
                                {item.kategoriBelanja === 'mamin' && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[9px] font-bold">
                                    <UtensilsCrossed className="w-2.5 h-2.5 shrink-0" />
                                    <span>Mamin</span>
                                  </span>
                                )}
                                <span className="text-[10px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 px-1.5 py-0.5 rounded tabular-nums">
                                  TA {item.rekening.tahunAnggaran} · {item.jumlahPaket} keg
                                </span>
                              </div>
                            </div>

                            {/* Sub Kegiatan tepat di bawah Kode Rekening */}
                            <div
                              data-testid="rekening-card-subkegiatan"
                              className={`px-2 py-1 rounded-md border border-l-3 text-[10px] font-semibold leading-snug line-clamp-2 ${theme.subStrip}`}
                              title={item.subKegiatanLabel}
                            >
                              <span className="inline-flex items-center gap-1 mr-1 opacity-75 font-bold text-[9px]">
                                <Layers className="w-2.5 h-2.5 inline shrink-0" />
                                Sub Kegiatan:
                              </span>
                              <span>{item.subKegiatanLabel}</span>
                            </div>

                            <div className="text-[11px] text-slate-700 font-medium line-clamp-1">
                              {item.rekening.uraian}
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums pt-0.5">
                              <span className="font-bold text-slate-900">
                                Pagu: {formatRupiah(item.rekening.paguAnggaran)}
                              </span>
                              <span
                                className={`font-semibold ${
                                  item.isOverBudget ? 'text-rose-700' : 'text-emerald-700'
                                }`}
                              >
                                Sisa: {item.isOverBudget ? '-' : ''}
                                {formatRupiah(Math.abs(item.sisaPagu))}
                              </span>
                            </div>
                            {item.isMakananMinuman &&
                              (() => {
                                const isSuvenirCard = item.kategoriBelanja === 'souvenir';
                                const cardUnitLower = isSuvenirCard ? 'unit' : 'pax';
                                if (item.rincianUsage.length > 0) {
                                  return (
                                    <div
                                      className={`space-y-1 text-[10px] tabular-nums rounded-md px-2 py-1.5 border ${
                                        isSuvenirCard
                                          ? 'bg-fuchsia-50/80 border-fuchsia-200 text-fuchsia-950'
                                          : 'bg-amber-50/80 border-amber-200 text-amber-950'
                                      }`}
                                    >
                                      <div
                                        className={`flex items-center gap-1 font-bold ${
                                          isSuvenirCard ? 'text-fuchsia-900' : 'text-amber-900'
                                        }`}
                                      >
                                        {isSuvenirCard ? (
                                          <Gift className="w-3 h-3 text-fuchsia-700 shrink-0" />
                                        ) : (
                                          <UtensilsCrossed className="w-3 h-3 text-amber-700 shrink-0" />
                                        )}
                                        <span>
                                          {isSuvenirCard
                                            ? 'Rincian Kuota Souvenir/Cendera Mata'
                                            : 'Rincian Kuota Mamin'}{' '}
                                          ({item.rincianUsage.length} item)
                                        </span>
                                      </div>
                                      <div className="space-y-0.5">
                                        {item.rincianUsage.map((u) => (
                                          <div
                                            key={u.item.id}
                                            className={`flex items-center justify-between gap-1.5 text-[10px] border-t pt-0.5 first:border-t-0 first:pt-0 ${
                                              isSuvenirCard
                                                ? 'border-fuchsia-200/60'
                                                : 'border-amber-200/60'
                                            }`}
                                          >
                                            <span className="truncate font-medium text-slate-800">
                                              {u.item.uraian}
                                              {typeof u.item.hargaSatuan === 'number'
                                                ? ` (@ ${formatRupiah(u.item.hargaSatuan)}${
                                                    u.item.ppnPersen
                                                      ? ` + PPN ${u.item.ppnPersen}%`
                                                      : ''
                                                  })`
                                                : ''}
                                            </span>
                                            <span
                                              className={`font-semibold shrink-0 ${
                                                u.isOverQuota
                                                  ? 'text-rose-700'
                                                  : isSuvenirCard
                                                  ? 'text-fuchsia-900'
                                                  : 'text-amber-900'
                                              }`}
                                            >
                                              {u.terpakai.toLocaleString('id-ID')}/
                                              {u.item.volume.toLocaleString('id-ID')}{' '}
                                              {u.item.satuan} · Sisa {u.isOverQuota ? '-' : ''}
                                              {Math.abs(u.sisa).toLocaleString('id-ID')}{' '}
                                              {u.item.satuan}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                      {item.unmatchedPaxTerpakai > 0 && (
                                        <div
                                          className={`text-[9px] italic ${
                                            isSuvenirCard ? 'text-fuchsia-800' : 'text-amber-800'
                                          }`}
                                        >
                                          Pemakaian paket lain (belum terpetakan):{' '}
                                          {item.unmatchedPaxTerpakai.toLocaleString('id-ID')} vol
                                        </div>
                                      )}
                                    </div>
                                  );
                                }
                                if (item.kuotaPax !== undefined || item.totalPaxTerpakai > 0) {
                                  return (
                                    <div
                                      className={`flex items-center justify-between gap-2 text-[10px] tabular-nums border rounded-md px-2 py-1 ${
                                        isSuvenirCard
                                          ? 'bg-fuchsia-50/80 border-fuchsia-200 text-fuchsia-950'
                                          : 'bg-amber-50/80 border-amber-200 text-amber-950'
                                      }`}
                                    >
                                      <span className="inline-flex items-center gap-1 font-semibold">
                                        {isSuvenirCard ? (
                                          <Gift className="w-3 h-3 text-fuchsia-700 shrink-0" />
                                        ) : (
                                          <UtensilsCrossed className="w-3 h-3 text-amber-700 shrink-0" />
                                        )}
                                        {item.kuotaPax !== undefined
                                          ? `Kuota: ${item.totalPaxTerpakai.toLocaleString('id-ID')}/${item.kuotaPax.toLocaleString('id-ID')} ${cardUnitLower}`
                                          : `Terpakai: ${item.totalPaxTerpakai.toLocaleString('id-ID')} ${cardUnitLower}`}
                                      </span>
                                      {item.sisaPax !== undefined && (
                                        <span
                                          className={`font-bold ${
                                            item.isOverPax
                                              ? 'text-rose-700'
                                              : isSuvenirCard
                                              ? 'text-fuchsia-900'
                                              : 'text-amber-900'
                                          }`}
                                        >
                                          Sisa: {item.isOverPax ? '-' : ''}
                                          {Math.abs(item.sisaPax).toLocaleString('id-ID')} {cardUnitLower}
                                        </span>
                                      )}
                                    </div>
                                  );
                                }
                                return (
                                  <div
                                    className={`space-y-0.5 text-[10px] border rounded-md px-2 py-1.5 ${
                                      isSuvenirCard
                                        ? 'bg-fuchsia-50/80 border-fuchsia-200 text-fuchsia-950'
                                        : 'bg-amber-50/80 border-amber-200 text-amber-950'
                                    }`}
                                  >
                                    <div
                                      className={`flex items-center gap-1 font-bold ${
                                        isSuvenirCard ? 'text-fuchsia-900' : 'text-amber-900'
                                      }`}
                                    >
                                      {isSuvenirCard ? (
                                        <Gift className="w-3 h-3 text-fuchsia-700 shrink-0" />
                                      ) : (
                                        <UtensilsCrossed className="w-3 h-3 text-amber-700 shrink-0" />
                                      )}
                                      <span>
                                        {isSuvenirCard
                                          ? 'Rincian Kuota Souvenir/Cendera Mata (Belum Diisi)'
                                          : 'Rincian Kuota Mamin (Belum Diisi)'}
                                      </span>
                                    </div>
                                    <div
                                      className={`text-[10px] leading-snug ${
                                        isSuvenirCard ? 'text-fuchsia-800' : 'text-amber-800'
                                      }`}
                                    >
                                      Lengkapi komponen DPA (volume, satuan, harga SHS &amp; PPN) di{' '}
                                      <span className="font-semibold">Kelola Kode Rekening</span>.
                                    </div>
                                  </div>
                                );
                              })()}
                            <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className={`h-full transition-all ${
                                  item.isOverBudget ? 'bg-rose-600' : 'bg-emerald-600'
                                }`}
                                style={{
                                  width: `${Math.min(100, Math.max(0, item.serapanPersen))}%`,
                                }}
                              />
                            </div>
                            <div className="text-[10px] text-slate-500 tabular-nums">
                              Terpakai Kontrak: {formatRupiah(item.totalNilaiKontrak)} (
                              {item.serapanPersen}%)
                              {item.rincianUsage.length === 0 && item.hargaPerPax !== undefined
                                ? ` · SHS ${formatRupiah(item.hargaPerPax)}/${
                                    item.kategoriBelanja === 'souvenir' ? 'unit' : 'pax'
                                  }`
                                : ''}
                            </div>
                          </button>
                        );
                      })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
            </div>
          )}
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode rekening, kegiatan, sub kegiatan, pekerjaan, RUP, PIC..."
              aria-label="Cari paket pekerjaan"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {subKegiatanFilterOptions.length > 0 && (
            <select
              aria-label="Filter sub kegiatan"
              data-testid="filter-pekerjaan-subkegiatan"
              value={selectedSubKegiatan}
              onChange={(e) => {
                const nextSub = e.target.value;
                setSelectedSubKegiatan(nextSub);
                if (nextSub !== 'all' && selectedKodeRekening !== 'all') {
                  const stillValid = getAvailableKodeRekeningOptions(
                    paketList,
                    rekeningList,
                    selectedTahun,
                    nextSub,
                    subKegiatanList
                  ).some((o) => o.key === selectedKodeRekening);
                  if (!stillValid) {
                    setSelectedKodeRekening('all');
                  }
                }
              }}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 max-w-[260px] focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">Semua Sub Kegiatan</option>
              {subKegiatanFilterOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label} ({opt.paketCount} keg)
                </option>
              ))}
            </select>
          )}

          {rekeningFilterOptions.length > 0 && (
            <select
              aria-label="Filter kode rekening"
              value={selectedKodeRekening}
              onChange={(e) => setSelectedKodeRekening(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 max-w-[230px] focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">Semua Kode Rekening</option>
              {rekeningFilterOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.kodeRekening}
                  {opt.uraian ? ` — ${opt.uraian}` : ''}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter tahun anggaran"
            disabled={activeTahunAnggaran !== 'all'}
            title={
              activeTahunAnggaran !== 'all'
                ? `Terkunci pada TA ${activeTahunAnggaran} sesuai pemilih Tahun Anggaran di bilah atas`
                : 'Filter berdasarkan Tahun Anggaran'
            }
            value={selectedTahun === 'all' ? 'all' : String(selectedTahun)}
            onChange={(e) => {
              const nextTa = e.target.value === 'all' ? 'all' : Number(e.target.value);
              setSelectedTahun(nextTa);
              if (nextTa !== 'all' && selectedKodeRekening !== 'all') {
                const stillValid = getAvailableKodeRekeningOptions(
                  paketList,
                  rekeningList,
                  nextTa
                ).some((o) => o.key === selectedKodeRekening);
                if (!stillValid) {
                  setSelectedKodeRekening('all');
                }
              }
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-600 text-xs font-medium text-slate-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {activeTahunAnggaran !== 'all' ? (
              <option value={String(activeTahunAnggaran)}>
                TA {activeTahunAnggaran} (Aktif)
              </option>
            ) : (
              <>
                <option value="all">Semua Tahun Anggaran</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    TA {yr}
                  </option>
                ))}
              </>
            )}
          </select>

          <select
            aria-label="Filter jenis pelaksanaan"
            value={selectedJenis}
            onChange={(e) => setSelectedJenis(e.target.value as JenisPelaksanaan | 'all')}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Semua Jenis Pelaksanaan</option>
            {JENIS_PELAKSANAAN_LIST.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter skema pembayaran"
            value={selectedSkemaPembayaran}
            onChange={(e) => setSelectedSkemaPembayaran(e.target.value as SkemaPembayaran | 'all')}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Semua Skema Bayar</option>
            {SKEMA_PEMBAYARAN_LIST.map((sk) => (
              <option key={sk} value={sk}>
                {sk === 'Sekaligus' ? 'Sekaligus' : 'Termin'}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter tahapan pencairan"
            value={selectedPencairan}
            onChange={(e) => setSelectedPencairan(e.target.value as StatusPencairan | 'all')}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Semua Status Pencairan</option>
            {STATUS_PENCAIRAN_LIST.map((st) => (
              <option key={st} value={st}>
                Pencairan: {st}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter PIC"
            data-testid="filter-pekerjaan-pic"
            value={selectedPic}
            onChange={(e) => setSelectedPic(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 max-w-[200px] focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Semua PIC</option>
            {availablePics.map((pic) => (
              <option key={pic} value={pic}>
                PIC: {pic}
              </option>
            ))}
          </select>
        </div>

        {/* Status Segmented Filter */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto text-xs">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'belum_mulai', label: 'Belum Mulai' },
              { id: 'sedang_berjalan', label: 'Berjalan' },
              { id: 'terlambat', label: 'Terlambat' },
              { id: 'selesai', label: 'Selesai' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedStatus(tab.id)}
              className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedStatus === tab.id
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Empty State */}
      {paketList.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center mx-auto">
            <BriefcaseBusiness className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-sm font-bold text-slate-900">
              Belum Ada Paket Kegiatan &amp; Pekerjaan
            </h2>
            <p className="text-xs text-slate-500">
              Tambahkan paket pekerjaan baru (Perorangan atau Badan Usaha) untuk memuat template
              alur tahapan otomatis dan memantau progresnya.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Paket Pertama</span>
          </button>
        </div>
      ) : filteredList.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
          <p className="text-xs font-semibold text-slate-700">
            Tidak ada paket pekerjaan yang sesuai dengan filter saat ini.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedSubKegiatan('all');
              setSelectedKodeRekening('all');
              setSelectedTahun('all');
              setSelectedJenis('all');
              setSelectedSkemaPembayaran('all');
              setSelectedPencairan('all');
              setSelectedPic('all');
              setSelectedStatus('all');
              setSelectedKategori('all');
            }}
            className="text-xs font-semibold text-blue-600 hover:text-blue-800 underline"
          >
            Reset Filter Pencarian
          </button>
        </div>
      ) : (
        /* Populated List: Desktop Table + Mobile Cards */
        <>
          {/* Desktop Table */}
          <div className="hidden lg:block bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 pl-3 pr-1.5 min-w-[160px] max-w-[185px]">
                      Kegiatan, Sub Kegiatan &amp; Pekerjaan
                    </th>
                    <th className="py-2.5 px-1.5">Pelaksanaan &amp; Kontrak</th>
                    <th className="py-2.5 px-1.5 text-right whitespace-nowrap">Pagu Anggaran</th>
                    <th className="py-2.5 px-1.5 text-right whitespace-nowrap">Nilai HPS</th>
                    <th className="py-2.5 px-1.5 text-right whitespace-nowrap">Nilai Kontrak</th>
                    <th className="py-2.5 px-1.5 whitespace-nowrap">Pencairan &amp; Termin</th>
                    <th className="py-2.5 px-1.5 whitespace-nowrap">Jadwal &amp; Durasi</th>
                    <th className="py-2.5 px-1.5 w-[135px]">Progres &amp; Alur Tahapan</th>
                    <th className="py-2.5 pl-1.5 pr-3 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredList.map((paket) => {
                    const progress = computePaketProgress(paket, todayIso);
                    const terminSummary = summarizeTerminPencairan(paket);
                    const paguInfo = resolvePaketPaguInfo(paket, rekeningList);
                    const maminSummary = summarizeMakananMinuman({
                      ...paket,
                      kodeRekening: paguInfo.kodeRekening || paket.kodeRekening,
                      namaRekening: paguInfo.namaRekening || paket.namaRekening,
                      kategoriBelanja: paket.kategoriBelanja ?? paguInfo.rekening?.kategoriBelanja,
                    });
                    const isSuvenirPaket = maminSummary.kategoriBelanja === 'souvenir';
                    const paketUnitLower = isSuvenirPaket ? 'unit' : 'pax';
                    const hasMaminDetails =
                      maminSummary.rincianItems.length > 0 ||
                      maminSummary.jumlahPax !== undefined ||
                      maminSummary.hargaPerPax !== undefined ||
                      maminSummary.hargaRealisasi !== undefined;
                    const sharedCount = sharedCountByDedupeKey.get(paguInfo.dedupeKey) || 1;
                    const statusColor =
                      progress.overallStatus === 'selesai'
                        ? 'text-emerald-700'
                        : progress.overallStatus === 'terlambat'
                        ? 'text-rose-700'
                        : progress.overallStatus === 'sedang_berjalan'
                        ? 'text-blue-700'
                        : 'text-slate-600';

                    return (
                      <tr
                        key={paket.id}
                        data-testid={`paket-row-${paket.id}`}
                        className="hover:bg-slate-50/80 transition-colors align-top"
                      >
                        <td className="py-3 pl-3 pr-1.5 min-w-[160px] max-w-[185px] break-words">
                          {paguInfo.hasRekening && paguInfo.kodeRekening && (
                            <div className="mb-1 flex flex-wrap items-center gap-1">
                              <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 font-mono text-[10px] font-semibold text-emerald-800">
                                {paguInfo.kodeRekening}
                              </span>
                            </div>
                          )}
                          <div className="text-xs font-bold text-slate-900 leading-snug">
                            {paket.namaKegiatan}
                          </div>
                          <div className="text-slate-600 mt-0.5 leading-snug">
                            {paket.subKegiatan}
                          </div>
                          {paket.pekerjaan && (
                            <div className="text-slate-800 font-medium mt-0.5 leading-snug">
                              {paket.pekerjaan}
                            </div>
                          )}
                          {maminSummary.isActive && (
                            <div
                              className={`mt-1.5 p-1.5 rounded-lg border text-[10px] space-y-0.5 tabular-nums ${
                                isSuvenirPaket
                                  ? 'bg-fuchsia-50/70 border-fuchsia-200 text-fuchsia-950'
                                  : 'bg-amber-50/70 border-amber-200 text-amber-950'
                              }`}
                            >
                              <div
                                className={`font-bold flex items-center gap-1 ${
                                  isSuvenirPaket ? 'text-fuchsia-800' : 'text-amber-800'
                                }`}
                              >
                                {isSuvenirPaket ? (
                                  <Gift className="w-3 h-3 shrink-0" />
                                ) : (
                                  <UtensilsCrossed className="w-3 h-3 shrink-0" />
                                )}
                                <span>
                                  {isSuvenirPaket
                                    ? 'Souvenir/Cendera Mata (At Cost)'
                                    : 'Makanan & Minuman (At Cost)'}
                                </span>
                              </div>
                              {maminSummary.rincianItems.length > 0 ? (
                                <>
                                  <div className="space-y-0.5">
                                    {maminSummary.rincianItems
                                      .filter((ri) => ri.volume > 0 || ri.uraian)
                                      .map((ri) => (
                                        <div key={ri.id} className="leading-tight text-slate-800">
                                          <span className="font-semibold">{ri.uraian}</span>
                                          {ri.spesifikasi ? (
                                            <span className="text-slate-500"> ({ri.spesifikasi})</span>
                                          ) : null}
                                          :{' '}
                                          <span
                                            className={`font-semibold ${
                                              isSuvenirPaket ? 'text-fuchsia-950' : 'text-amber-950'
                                            }`}
                                          >
                                            {ri.volume.toLocaleString('id-ID')} {ri.satuan}
                                          </span>
                                          {typeof ri.hargaSatuan === 'number'
                                            ? ` × ${formatRupiah(ri.hargaSatuan)}${
                                                ri.ppnPersen ? ` + PPN ${ri.ppnPersen}%` : ''
                                              }`
                                            : ''}
                                          {typeof ri.hargaRealisasi === 'number'
                                            ? ` · Real: ${formatRupiah(Math.round(ri.volume * ri.hargaRealisasi))} (@ ${formatRupiah(ri.hargaRealisasi)})`
                                            : ''}
                                        </div>
                                      ))}
                                  </div>
                                  {(maminSummary.estimasiTotal !== undefined ||
                                    maminSummary.hargaRealisasi !== undefined) && (
                                    <div
                                      className={`pt-0.5 border-t flex flex-wrap items-center gap-x-2 gap-y-0.5 ${
                                        isSuvenirPaket
                                          ? 'border-fuchsia-200/70'
                                          : 'border-amber-200/70'
                                      }`}
                                    >
                                      {maminSummary.estimasiTotal !== undefined && (
                                        <span className="text-slate-700 font-medium">
                                          Est. {formatRupiah(maminSummary.estimasiTotal)}
                                        </span>
                                      )}
                                      {maminSummary.hargaRealisasi !== undefined && (
                                        <span
                                          className={`font-bold ${
                                            maminSummary.melebihiEstimasi ||
                                            maminSummary.melebihiHargaPerPax
                                              ? 'text-rose-700'
                                              : 'text-emerald-700'
                                          }`}
                                        >
                                          Realisasi: {formatRupiah(maminSummary.hargaRealisasi)}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </>
                              ) : hasMaminDetails ? (
                                <>
                                  {maminSummary.jumlahPax !== undefined &&
                                    maminSummary.hargaPerPax !== undefined && (
                                      <div className="font-medium text-slate-800">
                                        {maminSummary.jumlahPax.toLocaleString('id-ID')} {paketUnitLower} ×{' '}
                                        {formatRupiah(maminSummary.hargaPerPax)}/{paketUnitLower}
                                        {maminSummary.estimasiTotal !== undefined
                                          ? ` (Est. ${formatRupiah(maminSummary.estimasiTotal)})`
                                          : ''}
                                      </div>
                                    )}
                                  {maminSummary.hargaRealisasi !== undefined && (
                                    <div
                                      className={`font-bold ${
                                        maminSummary.melebihiEstimasi
                                          ? 'text-rose-700'
                                          : 'text-emerald-700'
                                      }`}
                                    >
                                      Realisasi: {formatRupiah(maminSummary.hargaRealisasi)}
                                      {maminSummary.realisasiPerPax !== undefined
                                        ? ` (${formatRupiah(maminSummary.realisasiPerPax)}/${paketUnitLower})`
                                        : ''}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <div
                                  className={`leading-snug ${
                                    isSuvenirPaket ? 'text-fuchsia-800' : 'text-amber-800'
                                  }`}
                                >
                                  Belum ada rincian volume &amp; realisasi At Cost · Klik{' '}
                                  <span className="font-semibold">Edit</span> untuk mengisi.
                                </div>
                              )}
                            </div>
                          )}
                          {(paket.kodeRup || paket.nomorKontrak || paket.penyedia || paket.picNama) && (
                            <div className="text-[10px] text-slate-500 mt-1 flex flex-wrap items-center gap-x-1 gap-y-0.5">
                              {paket.kodeRup && (
                                <span className="font-mono text-slate-700 font-medium">
                                  RUP: {paket.kodeRup}
                                </span>
                              )}
                              {paket.kodeRup && (paket.nomorKontrak || paket.penyedia || paket.picNama) && (
                                <span aria-hidden="true">·</span>
                              )}
                              {paket.nomorKontrak && (
                                <span className="font-mono break-all">No. {paket.nomorKontrak}</span>
                              )}
                              {paket.nomorKontrak && (paket.penyedia || paket.picNama) && (
                                <span aria-hidden="true">·</span>
                              )}
                              {paket.penyedia && <span>{paket.penyedia}</span>}
                              {paket.penyedia && paket.picNama && (
                                <span aria-hidden="true">·</span>
                              )}
                              {paket.picNama && <span>PIC: {paket.picNama}</span>}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-1.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-800">
                            {paket.jenisPelaksanaan}
                          </div>
                          {paket.skemaKontrak && (
                            <div className="text-[10px] font-medium text-indigo-700 mt-0.5">
                              {paket.skemaKontrak}
                            </div>
                          )}
                          <div className="text-[10px] font-mono text-slate-500 tabular-nums mt-0.5">
                            TA {getPaketTahunAnggaran(paket)}
                          </div>
                          <div className={`text-[10px] font-semibold mt-0.5 ${statusColor}`}>
                            {progress.overallStatusLabel}
                          </div>
                        </td>

                        <td className="py-3 px-1.5 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          <div>{formatRupiah(paguInfo.paguAnggaran)}</div>
                          {paguInfo.hasRekening && sharedCount > 1 && (
                            <div className="font-sans text-[10px] font-medium text-emerald-700 mt-0.5">
                              Pagu Bersama ({sharedCount} keg.)
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                          {typeof paket.hps === 'number' ? (
                            <span className="font-semibold text-slate-800">
                              {formatRupiah(paket.hps)}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>

                        <td className="py-3 px-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                          {typeof paket.nilaiKontrak === 'number' ? (
                            <span className="font-semibold text-emerald-700">
                              {formatRupiah(paket.nilaiKontrak)}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>

                        <td className="py-3 px-1.5 min-w-[125px] max-w-[170px]">
                          <div
                            className={`text-[11px] font-semibold ${
                              terminSummary.isAllSudah
                                ? 'text-emerald-700'
                                : terminSummary.isPartial
                                ? 'text-blue-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {terminSummary.skemaPembayaran === 'Termin'
                              ? terminSummary.summaryLabel
                              : terminSummary.compactLabel}
                          </div>
                          {terminSummary.skemaPembayaran === 'Sekaligus' &&
                            paket.tanggalPencairan && (
                              <div className="text-[10px] text-slate-600 mt-0.5 tabular-nums">
                                Tgl Cair: {formatTanggalDisplay(paket.tanggalPencairan)}
                              </div>
                            )}
                          {terminSummary.sudahCount > 0 && terminSummary.hasNominalCair && (
                            <div className="font-mono text-[11px] font-bold text-emerald-700 mt-0.5 tabular-nums">
                              Sudah Dibayar: {formatRupiah(terminSummary.totalNilaiCair)}
                              {terminSummary.skemaPembayaran === 'Termin' &&
                              terminSummary.totalPersenCair > 0
                                ? ` (${terminSummary.totalPersenCair}%)`
                                : ''}
                            </div>
                          )}
                          {terminSummary.skemaPembayaran === 'Termin' &&
                            terminSummary.sudahCount > 0 &&
                            !terminSummary.hasNominalCair && (
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                Sudah Dibayar: Nilai termin belum diisi
                              </div>
                            )}
                          {terminSummary.skemaPembayaran === 'Termin' &&
                            paket.terminPencairan &&
                            paket.terminPencairan.length > 0 && (
                              <div className="mt-1 space-y-0.5">
                                {paket.terminPencairan.map((tr) => {
                                  const trNominal = resolveTerminNominal(tr, paket.nilaiKontrak);
                                  return (
                                    <div key={tr.id} className="text-[10px] text-slate-600">
                                      <div className="flex items-center justify-between gap-1.5">
                                        <span className="truncate">{tr.nama}</span>
                                        <span
                                          className={`font-semibold shrink-0 tabular-nums ${
                                            tr.status === 'Sudah'
                                              ? 'text-emerald-700'
                                              : 'text-slate-500'
                                          }`}
                                        >
                                          {tr.status === 'Sudah' && trNominal !== undefined
                                            ? `Sudah · ${formatRupiah(trNominal)}`
                                            : tr.status}
                                        </span>
                                      </div>
                                      {tr.tanggalCair && (
                                        <div className="text-[9px] text-slate-500 font-mono tabular-nums text-right leading-tight">
                                          Cair {formatTanggalDdMmYyyy(tr.tanggalCair)}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          {paket.mekanismePencairan && (
                            <div className="text-[10px] text-slate-500 mt-0.5 leading-tight">
                              {paket.mekanismePencairan}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-1.5 whitespace-nowrap tabular-nums text-[11px] space-y-0.5">
                          <div className="text-slate-700">
                            Mulai: {formatTanggalDisplay(paket.tanggalMulai)}
                          </div>
                          <div className="text-slate-600 font-mono">
                            Durasi: {progress.durasiHariKerja} hari kalender
                          </div>
                          <div className="text-slate-900 font-semibold">
                            Selesai: {formatTanggalDisplay(paket.tenggatWaktu)}
                          </div>
                          {paket.tanggalSelesai && (
                            <div className="text-emerald-700 font-semibold">
                              Tuntas Aktual: {formatTanggalDisplay(paket.tanggalSelesai)}
                            </div>
                          )}
                          <div
                            className={`mt-0.5 font-sans font-semibold ${
                              progress.isOverdue
                                ? 'text-rose-700'
                                : progress.isNearDeadline
                                ? 'text-amber-700'
                                : progress.overallStatus === 'selesai'
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {progress.deadlineLabel}
                          </div>
                        </td>

                        <td className="py-3 px-1.5 w-[135px] max-w-[145px]">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-1.5 text-[10px]">
                              <span className="font-medium text-slate-700 truncate">
                                {progress.activeStage
                                  ? `Tahap ${progress.activeStage.urutan}: ${progress.activeStage.nama}`
                                  : '-'}
                              </span>
                              <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                                {progress.persentase}% ({progress.selesaiCount}/
                                {progress.totalTahapan})
                              </span>
                            </div>

                            <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className={`h-full transition-all ${
                                  progress.overallStatus === 'selesai'
                                    ? 'bg-emerald-600'
                                    : progress.overallStatus === 'terlambat'
                                    ? 'bg-rose-600'
                                    : 'bg-blue-600'
                                }`}
                                style={{ width: `${progress.persentase}%` }}
                              />
                            </div>

                            {/* Compact stage trail */}
                            <div className="flex items-center gap-1 pt-0.5">
                              {paket.tahapan.map((t) => (
                                <span
                                  key={t.id}
                                  title={`${t.urutan}. ${t.nama} (${
                                    t.status === 'selesai'
                                      ? 'Selesai'
                                      : t.status === 'sedang_berjalan'
                                      ? 'Sedang Berjalan'
                                      : 'Belum Mulai'
                                  })`}
                                  className={`h-1.5 flex-1 rounded-sm ${
                                    t.status === 'selesai'
                                      ? 'bg-emerald-500'
                                      : t.status === 'sedang_berjalan'
                                      ? 'bg-blue-500'
                                      : 'bg-slate-200'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        </td>

                        <td className="py-3 pl-1.5 pr-2.5 text-right whitespace-nowrap">
                          {confirmDeleteId === paket.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleConfirmDelete(paket)}
                                disabled={isDeletingId === paket.id}
                                className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-semibold"
                              >
                                {isDeletingId === paket.id ? 'Menghapus...' : 'Ya, Hapus'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-[10px] font-semibold"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onOpenWorkflow(paket)}
                                aria-label={`Edit per tahap ${paket.subKegiatan}`}
                                title="Edit per tahap pekerjaan"
                                className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-semibold transition-colors"
                              >
                                <Layers className="w-3 h-3" />
                                <span>Tahap</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenEdit(paket)}
                                aria-label={`Edit keseluruhan ${paket.subKegiatan}`}
                                title="Edit keseluruhan paket & tahapan"
                                className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-semibold transition-colors"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              {onOpenPrint && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenPrint({
                                      selectedPaketId: paket.id,
                                      kodeRekening: selectedKodeRekening,
                                      tahunAnggaran: selectedTahun,
                                      jenisPelaksanaan: selectedJenis,
                                      skemaPembayaran: selectedSkemaPembayaran,
                                      statusPencairan: selectedPencairan,
                                      status: selectedStatus,
                                      searchQuery,
                                    })
                                  }
                                  aria-label={`Cetak kartu kendali ${paket.subKegiatan}`}
                                  title="Cetak Kartu Kendali Pekerjaan"
                                  className="inline-flex items-center justify-center p-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-blue-700 transition-colors"
                                >
                                  <Printer className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(paket.id)}
                                aria-label={`Hapus paket ${paket.subKegiatan}`}
                                title="Hapus Paket"
                                className="inline-flex items-center justify-center p-1 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 transition-colors"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="lg:hidden space-y-3">
            {filteredList.map((paket) => {
              const progress = computePaketProgress(paket, todayIso);
              const terminSummary = summarizeTerminPencairan(paket);
              const paguInfo = resolvePaketPaguInfo(paket, rekeningList);
              const maminSummary = summarizeMakananMinuman({
                ...paket,
                kodeRekening: paguInfo.kodeRekening || paket.kodeRekening,
                namaRekening: paguInfo.namaRekening || paket.namaRekening,
                kategoriBelanja: paket.kategoriBelanja ?? paguInfo.rekening?.kategoriBelanja,
              });
              const isSuvenirPaket = maminSummary.kategoriBelanja === 'souvenir';
              const paketUnitLower = isSuvenirPaket ? 'unit' : 'pax';
              const hasMaminDetails =
                maminSummary.rincianItems.length > 0 ||
                maminSummary.jumlahPax !== undefined ||
                maminSummary.hargaPerPax !== undefined ||
                maminSummary.hargaRealisasi !== undefined;
              const sharedCount = sharedCountByDedupeKey.get(paguInfo.dedupeKey) || 1;
              return (
                <div
                  key={paket.id}
                  className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      {paguInfo.hasRekening && paguInfo.kodeRekening && (
                        <div className="mb-1">
                          <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 font-mono text-[10px] font-semibold text-emerald-800">
                            {paguInfo.kodeRekening}
                          </span>
                        </div>
                      )}
                      <div className="font-bold text-slate-900">{paket.namaKegiatan}</div>
                      <div className="text-slate-600 mt-0.5">{paket.subKegiatan}</div>
                      {paket.pekerjaan && (
                        <div className="text-slate-800 font-medium mt-0.5">{paket.pekerjaan}</div>
                      )}
                      {maminSummary.isActive && (
                        <div
                          className={`mt-1.5 p-2 rounded-lg border text-[11px] space-y-0.5 tabular-nums ${
                            isSuvenirPaket
                              ? 'bg-fuchsia-50/70 border-fuchsia-200 text-fuchsia-950'
                              : 'bg-amber-50/70 border-amber-200 text-amber-950'
                          }`}
                        >
                          <div
                            className={`font-bold flex items-center gap-1 ${
                              isSuvenirPaket ? 'text-fuchsia-800' : 'text-amber-800'
                            }`}
                          >
                            {isSuvenirPaket ? (
                              <Gift className="w-3 h-3 shrink-0" />
                            ) : (
                              <UtensilsCrossed className="w-3 h-3 shrink-0" />
                            )}
                            <span>
                              {isSuvenirPaket
                                ? 'Souvenir/Cendera Mata (At Cost)'
                                : 'Makanan & Minuman (At Cost)'}
                            </span>
                          </div>
                          {maminSummary.rincianItems.length > 0 ? (
                            <>
                              <div className="space-y-0.5">
                                {maminSummary.rincianItems
                                  .filter((ri) => ri.volume > 0 || ri.uraian)
                                  .map((ri) => (
                                    <div key={ri.id} className="text-slate-800">
                                      <span className="font-semibold">{ri.uraian}</span>
                                      {ri.spesifikasi ? (
                                        <span className="text-slate-500"> ({ri.spesifikasi})</span>
                                      ) : null}
                                      :{' '}
                                      <span
                                        className={`font-semibold ${
                                          isSuvenirPaket ? 'text-fuchsia-950' : 'text-amber-950'
                                        }`}
                                      >
                                        {ri.volume.toLocaleString('id-ID')} {ri.satuan}
                                      </span>
                                      {typeof ri.hargaSatuan === 'number'
                                        ? ` × ${formatRupiah(ri.hargaSatuan)}${
                                            ri.ppnPersen ? ` + PPN ${ri.ppnPersen}%` : ''
                                          }`
                                        : ''}
                                      {typeof ri.hargaRealisasi === 'number'
                                        ? ` · Real: ${formatRupiah(Math.round(ri.volume * ri.hargaRealisasi))} (@ ${formatRupiah(ri.hargaRealisasi)})`
                                        : ''}
                                    </div>
                                  ))}
                              </div>
                              {(maminSummary.estimasiTotal !== undefined ||
                                maminSummary.hargaRealisasi !== undefined) && (
                                <div
                                  className={`pt-0.5 border-t flex flex-wrap items-center gap-x-2 gap-y-0.5 ${
                                    isSuvenirPaket
                                      ? 'border-fuchsia-200/70'
                                      : 'border-amber-200/70'
                                  }`}
                                >
                                  {maminSummary.estimasiTotal !== undefined && (
                                    <span className="text-slate-700 font-medium">
                                      Est. {formatRupiah(maminSummary.estimasiTotal)}
                                    </span>
                                  )}
                                  {maminSummary.hargaRealisasi !== undefined && (
                                    <span
                                      className={`font-bold ${
                                        maminSummary.melebihiEstimasi ||
                                        maminSummary.melebihiHargaPerPax
                                          ? 'text-rose-700'
                                          : 'text-emerald-700'
                                      }`}
                                    >
                                      Realisasi: {formatRupiah(maminSummary.hargaRealisasi)}
                                    </span>
                                  )}
                                </div>
                              )}
                            </>
                          ) : hasMaminDetails ? (
                            <>
                              {maminSummary.jumlahPax !== undefined &&
                                maminSummary.hargaPerPax !== undefined && (
                                  <div className="text-slate-800">
                                    {maminSummary.jumlahPax.toLocaleString('id-ID')} {paketUnitLower} ×{' '}
                                    {formatRupiah(maminSummary.hargaPerPax)}/{paketUnitLower}
                                    {maminSummary.estimasiTotal !== undefined
                                      ? ` · Est. ${formatRupiah(maminSummary.estimasiTotal)}`
                                      : ''}
                                  </div>
                                )}
                              {maminSummary.hargaRealisasi !== undefined && (
                                <div
                                  className={`font-bold ${
                                    maminSummary.melebihiEstimasi
                                      ? 'text-rose-700'
                                      : 'text-emerald-700'
                                  }`}
                                >
                                  Realisasi: {formatRupiah(maminSummary.hargaRealisasi)}
                                  {maminSummary.realisasiPerPax !== undefined
                                    ? ` (${formatRupiah(maminSummary.realisasiPerPax)}/${paketUnitLower})`
                                    : ''}
                                </div>
                              )}
                            </>
                          ) : (
                            <div
                              className={`leading-snug ${
                                isSuvenirPaket ? 'text-fuchsia-800' : 'text-amber-800'
                              }`}
                            >
                              Belum ada rincian volume &amp; realisasi At Cost · Klik{' '}
                              <span className="font-semibold">Edit</span> untuk mengisi.
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    <span
                      className={`text-[11px] font-bold shrink-0 ${
                        progress.overallStatus === 'selesai'
                          ? 'text-emerald-700'
                          : progress.overallStatus === 'terlambat'
                          ? 'text-rose-700'
                          : 'text-blue-700'
                      }`}
                    >
                      {progress.overallStatusLabel}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-800">{paket.jenisPelaksanaan}</span>
                    {paket.skemaKontrak && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-indigo-700">{paket.skemaKontrak}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-semibold text-slate-700 tabular-nums">
                      TA {getPaketTahunAnggaran(paket)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      Pagu: {formatRupiah(paguInfo.paguAnggaran)}
                      {paguInfo.hasRekening && sharedCount > 1
                        ? ` (Bersama ${sharedCount} keg.)`
                        : ''}
                    </span>
                    {typeof paket.hps === 'number' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">
                          HPS: {formatRupiah(paket.hps)}
                        </span>
                      </>
                    )}
                    {typeof paket.nilaiKontrak === 'number' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                          Kontrak: {formatRupiah(paket.nilaiKontrak)}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatTanggalDisplay(paket.tanggalMulai)} ({progress.durasiHariKerja} hari) →{' '}
                      {formatTanggalDisplay(paket.tenggatWaktu)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        terminSummary.isAllSudah
                          ? 'text-emerald-700'
                          : terminSummary.isPartial
                          ? 'text-blue-700'
                          : 'text-amber-700'
                      }`}
                    >
                      Pencairan: {terminSummary.summaryLabel}
                      {terminSummary.skemaPembayaran === 'Sekaligus' && paket.tanggalPencairan
                        ? ` · Tgl Cair ${formatTanggalDisplay(paket.tanggalPencairan)}`
                        : ''}
                      {terminSummary.sudahCount > 0 && terminSummary.hasNominalCair
                        ? ` · Sudah Dibayar ${formatRupiah(terminSummary.totalNilaiCair)}`
                        : ''}
                      {paket.mekanismePencairan ? ` (${paket.mekanismePencairan})` : ''}
                    </span>
                    {terminSummary.skemaPembayaran === 'Termin' &&
                      paket.terminPencairan &&
                      paket.terminPencairan.some((tr) => Boolean(tr.tanggalCair)) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-600 font-mono tabular-nums">
                            {paket.terminPencairan
                              .filter((tr) => Boolean(tr.tanggalCair))
                              .map(
                                (tr) =>
                                  `${tr.nama}: Cair ${formatTanggalDdMmYyyy(tr.tanggalCair)}`
                              )
                              .join(' · ')}
                          </span>
                        </>
                      )}
                    {paket.kodeRup && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-700">RUP: {paket.kodeRup}</span>
                      </>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-700 truncate">
                        {progress.activeStage
                          ? `Tahap ${progress.activeStage.urutan}: ${progress.activeStage.nama}`
                          : '-'}
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                        {progress.persentase}% ({progress.selesaiCount}/{progress.totalTahapan})
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full ${
                          progress.overallStatus === 'selesai'
                            ? 'bg-emerald-600'
                            : progress.overallStatus === 'terlambat'
                            ? 'bg-rose-600'
                            : 'bg-blue-600'
                        }`}
                        style={{ width: `${progress.persentase}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
                    {confirmDeleteId === paket.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(paket)}
                          disabled={isDeletingId === paket.id}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                        >
                          {isDeletingId === paket.id ? 'Menghapus...' : 'Ya, Hapus'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
                        >
                          Batal
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenWorkflow(paket)}
                          aria-label={`Edit per tahap ${paket.subKegiatan}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span>Edit Tahap</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenEdit(paket)}
                          aria-label={`Edit keseluruhan ${paket.subKegiatan}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit Keseluruhan</span>
                        </button>
                        {onOpenPrint && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenPrint({
                                selectedPaketId: paket.id,
                                kodeRekening: selectedKodeRekening,
                                tahunAnggaran: selectedTahun,
                                jenisPelaksanaan: selectedJenis,
                                skemaPembayaran: selectedSkemaPembayaran,
                                statusPencairan: selectedPencairan,
                                status: selectedStatus,
                                searchQuery,
                              })
                            }
                            aria-label={`Cetak kartu kendali ${paket.subKegiatan}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-blue-700 font-semibold"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Cetak</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(paket.id)}
                          aria-label={`Hapus paket ${paket.subKegiatan}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
