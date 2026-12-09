import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarPlus,
  Check,
  Copy,
  Gift,
  Landmark,
  Pencil,
  Plus,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  KategoriBelanjaKhusus,
  KategoriBelanjaStored,
  PaketPekerjaan,
  RekeningAnggaran,
  RekeningMaminItem,
  SubKegiatanMaster,
} from '../types';
import { RekeningAnggaranMutationPayload } from '../services/firestoreService';
import {
  MAX_HARGA_PER_PAX,
  MAX_JUMLAH_PAX,
  MAX_MAMIN_RINCIAN,
  MAX_PPN_PERSEN,
  MAX_TAHUN_ANGGARAN,
  MIN_TAHUN_ANGGARAN,
  RolloverRekeningCandidate,
  SATUAN_MAMIN_ONLY_PRESETS,
  SATUAN_SUVENIR_PRESETS,
  buildRolloverRekeningPreview,
  computeItemSubtotalWithPpn,
  computeRekeningMaminTotals,
  createMaminRincianId,
  extractSubKegiatanPrefix,
  formatRupiah,
  getKodeRekeningKategoriAuto,
  getRekeningKategoriBelanja,
  getTodayLocalIso,
  groupRekeningSummariesBySubKegiatan,
  isSuvenirRekeningOrText,
  normalizeMaminRincian,
  parseRupiahInput,
  summarizeRekeningAnggaran,
  validateRekeningAnggaranInput,
} from '../utils/pekerjaanLogic';

type KategoriOverrideMode = 'auto' | 'mamin' | 'souvenir' | 'off';

const MODAL_SUBKEGIATAN_BADGES = [
  { dot: 'bg-blue-600', box: 'bg-blue-50 border-blue-200 border-l-blue-600 text-blue-950' },
  { dot: 'bg-emerald-600', box: 'bg-emerald-50 border-emerald-200 border-l-emerald-600 text-emerald-950' },
  { dot: 'bg-violet-600', box: 'bg-violet-50 border-violet-200 border-l-violet-600 text-violet-950' },
  { dot: 'bg-amber-600', box: 'bg-amber-50 border-amber-200 border-l-amber-600 text-amber-950' },
  { dot: 'bg-cyan-600', box: 'bg-cyan-50 border-cyan-200 border-l-cyan-600 text-cyan-950' },
  { dot: 'bg-rose-600', box: 'bg-rose-50 border-rose-200 border-l-rose-600 text-rose-950' },
];

import { TahunAnggaranFilter } from '../utils/tahunAnggaranLogic';

interface ModalKodeRekeningProps {
  isOpen: boolean;
  onClose: () => void;
  rekeningList: RekeningAnggaran[];
  paketList: PaketPekerjaan[];
  subKegiatanList?: SubKegiatanMaster[];
  defaultTahunAnggaran?: TahunAnggaranFilter;
  onSaveRekening: (
    payload: RekeningAnggaranMutationPayload,
    editingId?: string
  ) => Promise<void>;
  onRolloverRekening?: (
    items: RekeningAnggaranMutationPayload[]
  ) => Promise<RekeningAnggaran[]>;
  onDeleteRekening: (rekeningId: string) => Promise<void>;
}

export const ModalKodeRekening: React.FC<ModalKodeRekeningProps> = ({
  isOpen,
  onClose,
  rekeningList,
  paketList,
  subKegiatanList = [],
  defaultTahunAnggaran = 'all',
  onSaveRekening,
  onRolloverRekening,
  onDeleteRekening,
}) => {
  const todayIso = useMemo(() => getTodayLocalIso(), []);
  const currentYear = new Date().getFullYear();
  const preferredYear =
    typeof defaultTahunAnggaran === 'number' ? defaultTahunAnggaran : currentYear;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [kodeRekening, setKodeRekening] = useState('');
  const [uraian, setUraian] = useState('');
  const [subKegiatan, setSubKegiatan] = useState('');
  const [tahunText, setTahunText] = useState(String(currentYear));
  const [paguAnggaran, setPaguAnggaran] = useState<number>(0);
  const [paguText, setPaguText] = useState('');
  const [hasManualPaguEdit, setHasManualPaguEdit] = useState(false);
  const [maminOverride, setMaminOverride] = useState<KategoriOverrideMode>('auto');
  const [maminRincian, setMaminRincian] = useState<RekeningMaminItem[]>([]);
  const [jumlahPax, setJumlahPax] = useState<number | undefined>(undefined);
  const [jumlahPaxText, setJumlahPaxText] = useState('');
  const [hargaPerPax, setHargaPerPax] = useState<number | undefined>(undefined);
  const [hargaPerPaxText, setHargaPerPaxText] = useState('');
  const [filterTahun, setFilterTahun] = useState<number | 'all'>(defaultTahunAnggaran);
  const [filterKategori, setFilterKategori] = useState<KategoriBelanjaKhusus | 'all'>('all');

  const [showRolloverPanel, setShowRolloverPanel] = useState(false);
  const [rolloverSourceYear, setRolloverSourceYear] = useState<number>(currentYear);
  const [rolloverTargetYearText, setRolloverTargetYearText] = useState<string>(
    String(currentYear + 1)
  );
  const [rolloverCopyPagu, setRolloverCopyPagu] = useState(false);
  const [rolloverCandidates, setRolloverCandidates] = useState<RolloverRekeningCandidate[]>([]);
  const [rolloverSkippedCount, setRolloverSkippedCount] = useState(0);
  const [rolloverSourceCount, setRolloverSourceCount] = useState(0);
  const [isRollingOver, setIsRollingOver] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    for (const r of rekeningList) {
      years.add(r.tahunAnggaran);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [rekeningList]);

  const filterYearOptions = useMemo(() => {
    const years = new Set<number>(availableYears);
    if (typeof defaultTahunAnggaran === 'number' && Number.isInteger(defaultTahunAnggaran)) {
      years.add(defaultTahunAnggaran);
    }
    if (typeof filterTahun === 'number' && Number.isInteger(filterTahun)) {
      years.add(filterTahun);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [availableYears, defaultTahunAnggaran, filterTahun]);

  const autoKategori = useMemo(
    () => getKodeRekeningKategoriAuto(kodeRekening, uraian),
    [kodeRekening, uraian]
  );

  const effectiveKategori: KategoriBelanjaKhusus =
    maminOverride === 'mamin'
      ? 'mamin'
      : maminOverride === 'souvenir'
      ? 'souvenir'
      : maminOverride === 'off'
      ? 'reguler'
      : autoKategori;

  const effectiveIsMamin = effectiveKategori !== 'reguler';
  const isMaminActive = effectiveKategori === 'mamin';
  const isSuvenirContext = effectiveKategori === 'souvenir';
  const storedKategoriBelanja: KategoriBelanjaStored | undefined =
    effectiveKategori === 'reguler' ? undefined : effectiveKategori;

  const hasRincianTable = maminRincian.length > 0;
  const maminTotals = useMemo(
    () => computeRekeningMaminTotals(maminRincian),
    [maminRincian]
  );

  const estimasiPaguMamin = useMemo(() => {
    if (!effectiveIsMamin) return undefined;
    if (hasRincianTable) {
      return maminTotals.hasPricedItem ? maminTotals.estimasiPagu : undefined;
    }
    if (
      typeof jumlahPax !== 'number' ||
      jumlahPax < 1 ||
      typeof hargaPerPax !== 'number' ||
      hargaPerPax < 0
    ) {
      return undefined;
    }
    return Math.min(1_000_000_000_000, Math.round(jumlahPax * hargaPerPax));
  }, [effectiveIsMamin, hasRincianTable, maminTotals, jumlahPax, hargaPerPax]);

  const createEmptyMaminRow = (idx: number): RekeningMaminItem => ({
    id: createMaminRincianId(idx),
    uraian: '',
    spesifikasi: '',
    volume: 0,
    satuan: isSuvenirContext ? 'Buah' : 'Pax',
  });

  const resetForm = () => {
    setEditingId(null);
    setKodeRekening('');
    setUraian('');
    setSubKegiatan('');
    setTahunText(String(preferredYear));
    setPaguAnggaran(0);
    setPaguText('');
    setHasManualPaguEdit(false);
    setMaminOverride('auto');
    setMaminRincian([]);
    setJumlahPax(undefined);
    setJumlahPaxText('');
    setHargaPerPax(undefined);
    setHargaPerPaxText('');
    setErrorMessage('');
  };

  useEffect(() => {
    if (!isOpen) return;
    resetForm();
    setFilterTahun(defaultTahunAnggaran);
    setFilterKategori('all');
    setShowRolloverPanel(false);
    setIsRollingOver(false);
    setConfirmDeleteId(null);
    setIsDeletingId(null);
  }, [isOpen, preferredYear, defaultTahunAnggaran]);

  // Initialize first row automatically when Mamin or Souvenir turns ON without legacy fields (even during edit)
  useEffect(() => {
    if (!isOpen || !effectiveIsMamin) return;
    if (
      maminRincian.length === 0 &&
      jumlahPax === undefined &&
      hargaPerPax === undefined
    ) {
      setMaminRincian([createEmptyMaminRow(1)]);
      return;
    }
    if (
      maminRincian.length === 1 &&
      !maminRincian[0].uraian.trim() &&
      maminRincian[0].volume === 0 &&
      maminRincian[0].hargaSatuan === undefined
    ) {
      if (isSuvenirContext && maminRincian[0].satuan === 'Pax') {
        setMaminRincian([{ ...maminRincian[0], satuan: 'Buah' }]);
      } else if (isMaminActive && maminRincian[0].satuan === 'Buah') {
        setMaminRincian([{ ...maminRincian[0], satuan: 'Pax' }]);
      }
    }
  }, [
    isOpen,
    effectiveIsMamin,
    isSuvenirContext,
    isMaminActive,
    maminRincian,
    jumlahPax,
    hargaPerPax,
  ]);

  // Auto-sync Pagu Anggaran when user has not overridden Pagu manually
  useEffect(() => {
    if (!isOpen || !effectiveIsMamin || hasManualPaguEdit) return;
    if (estimasiPaguMamin !== undefined && estimasiPaguMamin > 0) {
      setPaguAnggaran(estimasiPaguMamin);
      setPaguText(estimasiPaguMamin.toLocaleString('id-ID'));
    }
  }, [isOpen, effectiveIsMamin, hasManualPaguEdit, estimasiPaguMamin]);

  // Rebuild rollover draft candidates whenever panel params change
  useEffect(() => {
    if (!showRolloverPanel) return;
    const parsedTarget = Number(rolloverTargetYearText.trim());
    const preview = buildRolloverRekeningPreview(
      rekeningList,
      rolloverSourceYear,
      Number.isInteger(parsedTarget) ? parsedTarget : NaN,
      rolloverCopyPagu
    );
    setRolloverCandidates(preview.candidates);
    setRolloverSkippedCount(preview.skippedExistingCount);
    setRolloverSourceCount(preview.sourceCount);
  }, [showRolloverPanel, rekeningList, rolloverSourceYear, rolloverTargetYearText, rolloverCopyPagu]);

  const summaries = useMemo(
    () => summarizeRekeningAnggaran(rekeningList, paketList, todayIso, subKegiatanList),
    [rekeningList, paketList, todayIso, subKegiatanList]
  );

  const subKegiatanSuggestions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const s of subKegiatanList) {
      const clean = (s.nama || '').trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.set(clean.toLowerCase(), clean);
      }
    }
    for (const r of rekeningList) {
      const clean = (r.subKegiatan || '').trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.set(clean.toLowerCase(), clean);
      }
    }
    for (const p of paketList) {
      const clean = (p.subKegiatan || '').trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.set(clean.toLowerCase(), clean);
      }
    }
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'id-ID'));
  }, [subKegiatanList, rekeningList, paketList]);

  const detectedSubKegiatanFromPrefix = useMemo(() => {
    const prefix = extractSubKegiatanPrefix(kodeRekening);
    if (!prefix) return '';
    const matchFromMaster = subKegiatanList.find(
      (m) => (m.kodeSubKegiatan || '').trim() === prefix
    );
    if (matchFromMaster?.nama) return matchFromMaster.nama.trim();
    const matchFromSummary = summaries.find(
      (s) => s.subKegiatanPrefix === prefix && s.subKegiatan
    );
    return matchFromSummary?.subKegiatan || '';
  }, [kodeRekening, subKegiatanList, summaries]);

  const yearScopedSummaries = useMemo(
    () =>
      filterTahun === 'all'
        ? summaries
        : summaries.filter((s) => s.rekening.tahunAnggaran === filterTahun),
    [summaries, filterTahun]
  );

  const kategoriPaguSummary = useMemo(() => {
    let maminCount = 0;
    let maminPagu = 0;
    let souvenirCount = 0;
    let souvenirPagu = 0;
    let regulerCount = 0;
    let regulerPagu = 0;
    for (const s of yearScopedSummaries) {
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
  }, [yearScopedSummaries]);

  const filteredSummaries = useMemo(
    () =>
      filterKategori === 'all'
        ? yearScopedSummaries
        : yearScopedSummaries.filter((s) => s.kategoriBelanja === filterKategori),
    [yearScopedSummaries, filterKategori]
  );

  const groupColorIndexByKey = useMemo(() => {
    const groups = groupRekeningSummariesBySubKegiatan(filteredSummaries);
    const map = new Map<string, number>();
    for (const g of groups) {
      map.set(g.groupKey, g.colorIndex);
    }
    return map;
  }, [filteredSummaries]);

  if (!isOpen) return null;

  const handleOpenRollover = () => {
    const defaultSource =
      typeof filterTahun === 'number' && availableYears.includes(filterTahun)
        ? filterTahun
        : availableYears[0] ?? currentYear;
    const defaultTarget =
      typeof defaultTahunAnggaran === 'number' && defaultTahunAnggaran !== defaultSource
        ? defaultTahunAnggaran
        : Math.min(MAX_TAHUN_ANGGARAN, defaultSource + 1);
    setRolloverSourceYear(defaultSource);
    setRolloverTargetYearText(String(defaultTarget));
    setRolloverCopyPagu(false);
    setErrorMessage('');
    setShowRolloverPanel((v) => !v);
  };

  const handleRolloverToggleCandidate = (sourceId: string) => {
    setRolloverCandidates((prev) =>
      prev.map((c) => (c.sourceRekeningId === sourceId ? { ...c, selected: !c.selected } : c))
    );
  };

  const handleRolloverPaguChange = (sourceId: string, raw: string) => {
    const parsed = raw.trim() === '' ? 0 : parseRupiahInput(raw);
    setRolloverCandidates((prev) =>
      prev.map((c) => (c.sourceRekeningId === sourceId ? { ...c, paguAnggaran: parsed } : c))
    );
  };

  const handleRolloverPaxChange = (sourceId: string, raw: string) => {
    const digits = raw.replace(/[^\d]/g, '');
    const parsed = digits ? Math.min(MAX_JUMLAH_PAX, Math.max(0, Number(digits))) : undefined;
    setRolloverCandidates((prev) =>
      prev.map((c) => {
        if (c.sourceRekeningId !== sourceId) return c;
        const nextPagu =
          parsed !== undefined &&
          parsed > 0 &&
          typeof c.hargaPerPax === 'number' &&
          c.hargaPerPax > 0 &&
          (c.paguAnggaran === 0 ||
            c.paguAnggaran ===
              Math.round((c.jumlahPax || 0) * c.hargaPerPax))
            ? Math.min(1_000_000_000_000, Math.round(parsed * c.hargaPerPax))
            : c.paguAnggaran;
        return {
          ...c,
          jumlahPax: parsed,
          paguAnggaran: nextPagu,
        };
      })
    );
  };

  const handleRolloverHargaPerPaxChange = (sourceId: string, raw: string) => {
    const parsed =
      raw.trim() === '' ? undefined : Math.min(MAX_HARGA_PER_PAX, parseRupiahInput(raw));
    setRolloverCandidates((prev) =>
      prev.map((c) => {
        if (c.sourceRekeningId !== sourceId) return c;
        const nextPagu =
          parsed !== undefined &&
          typeof c.jumlahPax === 'number' &&
          c.jumlahPax > 0 &&
          (c.paguAnggaran === 0 ||
            c.paguAnggaran ===
              Math.round(c.jumlahPax * (c.hargaPerPax ?? 0)))
            ? Math.min(1_000_000_000_000, Math.round(c.jumlahPax * parsed))
            : c.paguAnggaran;
        return {
          ...c,
          hargaPerPax: parsed,
          paguAnggaran: nextPagu,
        };
      })
    );
  };

  const handleRolloverRincianItemChange = (
    sourceId: string,
    itemId: string,
    patch: Partial<RekeningMaminItem>
  ) => {
    setRolloverCandidates((prev) =>
      prev.map((c) => {
        if (c.sourceRekeningId !== sourceId || !c.maminRincian) return c;
        const prevTotals = computeRekeningMaminTotals(c.maminRincian);
        const nextRincian = c.maminRincian.map((row) =>
          row.id === itemId ? { ...row, ...patch } : row
        );
        const nextTotals = computeRekeningMaminTotals(nextRincian);
        const wasMatchingPrevEstimasi =
          prevTotals.hasPricedItem && c.paguAnggaran === prevTotals.estimasiPagu;
        const nextPagu =
          nextTotals.hasPricedItem && (c.paguAnggaran === 0 || wasMatchingPrevEstimasi)
            ? nextTotals.estimasiPagu
            : c.paguAnggaran;
        return {
          ...c,
          maminRincian: nextRincian,
          jumlahPax: nextTotals.totalVolume > 0 ? nextTotals.totalVolume : undefined,
          paguAnggaran: nextPagu,
        };
      })
    );
  };

  const handleCommitRollover = async () => {
    if (!onRolloverRekening) return;
    const parsedTarget = Number(rolloverTargetYearText.trim());
    if (
      !Number.isInteger(parsedTarget) ||
      parsedTarget < MIN_TAHUN_ANGGARAN ||
      parsedTarget > MAX_TAHUN_ANGGARAN
    ) {
      setErrorMessage(
        `Tahun Anggaran tujuan harus berupa tahun valid (${MIN_TAHUN_ANGGARAN}–${MAX_TAHUN_ANGGARAN}).`
      );
      return;
    }
    if (parsedTarget === rolloverSourceYear) {
      setErrorMessage('TA Tujuan harus berbeda dengan TA Sumber.');
      return;
    }

    const chosen = rolloverCandidates.filter((c) => c.selected);
    if (chosen.length === 0) {
      setErrorMessage('Pilih minimal 1 Kode Rekening untuk disalin ke Tahun Anggaran tujuan.');
      return;
    }

    for (const item of chosen) {
      const cleanedRincian =
        item.isMakananMinuman && item.maminRincian && item.maminRincian.length > 0
          ? normalizeMaminRincian(item.maminRincian)
          : undefined;
      const itemKategori: KategoriBelanjaStored | undefined = item.isMakananMinuman
        ? item.kategoriBelanja === 'souvenir'
          ? 'souvenir'
          : 'mamin'
        : undefined;
      const err = validateRekeningAnggaranInput(
        {
          kodeRekening: item.kodeRekening,
          uraian: item.uraian,
          subKegiatan: item.subKegiatan,
          tahunAnggaran: parsedTarget,
          paguAnggaran: item.paguAnggaran,
          isMakananMinuman: item.isMakananMinuman,
          kategoriBelanja: itemKategori,
          jumlahPax: item.isMakananMinuman
            ? cleanedRincian
              ? computeRekeningMaminTotals(cleanedRincian).totalVolume
              : item.jumlahPax
            : undefined,
          hargaPerPax: item.isMakananMinuman ? item.hargaPerPax : undefined,
          maminRincian: cleanedRincian,
        },
        rekeningList
      );
      if (err) {
        setErrorMessage(err);
        return;
      }
    }

    setErrorMessage('');
    setIsRollingOver(true);
    try {
      await onRolloverRekening(
        chosen.map((item) => {
          const cleanedRincian =
            item.isMakananMinuman && item.maminRincian && item.maminRincian.length > 0
              ? normalizeMaminRincian(item.maminRincian)
              : undefined;
          const totalPax = cleanedRincian
            ? computeRekeningMaminTotals(cleanedRincian).totalVolume
            : item.jumlahPax;
          const itemKategori: KategoriBelanjaStored | undefined = item.isMakananMinuman
            ? item.kategoriBelanja === 'souvenir'
              ? 'souvenir'
              : 'mamin'
            : undefined;
          return {
            kodeRekening: item.kodeRekening.trim(),
            uraian: item.uraian.trim(),
            ...(item.subKegiatan?.trim() ? { subKegiatan: item.subKegiatan.trim() } : {}),
            tahunAnggaran: parsedTarget,
            paguAnggaran: item.paguAnggaran,
            isMakananMinuman: item.isMakananMinuman ? true : undefined,
            kategoriBelanja: itemKategori,
            jumlahPax: item.isMakananMinuman ? totalPax : undefined,
            hargaPerPax: item.isMakananMinuman ? item.hargaPerPax : undefined,
            maminRincian: cleanedRincian,
            catatan: item.catatan,
          };
        })
      );
      setShowRolloverPanel(false);
      setFilterTahun(parsedTarget);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menyalin Kode Rekening ke Tahun Anggaran tujuan.'
      );
    } finally {
      setIsRollingOver(false);
    }
  };

  const handlePaguChange = (raw: string) => {
    setHasManualPaguEdit(true);
    if (raw.trim() === '') {
      setPaguAnggaran(0);
      setPaguText('');
      return;
    }
    const parsed = parseRupiahInput(raw);
    setPaguAnggaran(parsed);
    setPaguText(parsed.toLocaleString('id-ID'));
  };

  const handleJumlahPaxChange = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '');
    if (!digits) {
      setJumlahPax(undefined);
      setJumlahPaxText('');
      return;
    }
    const parsed = Math.min(MAX_JUMLAH_PAX, Math.max(0, Number(digits)));
    setJumlahPax(parsed);
    setJumlahPaxText(parsed.toLocaleString('id-ID'));
  };

  const handleHargaPerPaxChange = (raw: string) => {
    if (raw.trim() === '') {
      setHargaPerPax(undefined);
      setHargaPerPaxText('');
      return;
    }
    const parsed = Math.min(MAX_HARGA_PER_PAX, parseRupiahInput(raw));
    setHargaPerPax(parsed);
    setHargaPerPaxText(parsed.toLocaleString('id-ID'));
  };

  const handleAddMaminRow = () => {
    if (maminRincian.length >= MAX_MAMIN_RINCIAN) return;
    setMaminRincian((prev) => [...prev, createEmptyMaminRow(prev.length + 1)]);
  };

  const handleLoadDpaSampleRows = () => {
    if (isSuvenirContext) {
      setMaminOverride('souvenir');
      setMaminRincian([
        {
          id: createMaminRincianId(1),
          uraian: 'Goodie Bag',
          spesifikasi: 'Souvenir berlogo',
          volume: 359,
          satuan: 'Buah',
          hargaSatuan: 100000,
          ppnPersen: 11,
        },
        {
          id: createMaminRincianId(2),
          uraian: 'Tumbler / Plakat Cendera Mata',
          spesifikasi: 'Keperluan Souvenir/Cendera Mata kegiatan',
          volume: 100,
          satuan: 'Unit',
        },
      ]);
      return;
    }
    setMaminOverride('mamin');
    setMaminRincian([
      {
        id: createMaminRincianId(1),
        uraian: 'Full Day Golongan F',
        spesifikasi: 'Biaya Full Day Golongan F',
        volume: 150,
        satuan: 'Orang',
      },
      {
        id: createMaminRincianId(2),
        uraian: 'Nasi Dus',
        spesifikasi: 'Keperluan Makanan dan Minuman',
        volume: 350,
        satuan: 'Dus',
      },
      {
        id: createMaminRincianId(3),
        uraian: 'SNACK',
        spesifikasi: 'Keperluan Makanan dan Minuman',
        volume: 500,
        satuan: 'Dus',
      },
    ]);
  };

  const handleUpdateMaminRow = (id: string, patch: Partial<RekeningMaminItem>) => {
    setMaminRincian((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const handleDeleteMaminRow = (id: string) => {
    setMaminRincian((prev) => prev.filter((row) => row.id !== id));
  };

  const handleConvertLegacyToTable = () => {
    setMaminRincian([
      {
        id: createMaminRincianId(1),
        uraian:
          uraian.trim() ||
          (isSuvenirContext ? 'Souvenir/Cendera Mata' : 'Makanan dan Minuman'),
        spesifikasi: '',
        volume: jumlahPax ?? 0,
        satuan: isSuvenirContext ? 'Buah' : 'Pax',
        ...(hargaPerPax !== undefined ? { hargaSatuan: hargaPerPax } : {}),
      },
    ]);
  };

  const handleApplyEstimasiToPagu = (value: number) => {
    setPaguAnggaran(value);
    setPaguText(value.toLocaleString('id-ID'));
    setHasManualPaguEdit(false);
  };

  const handleStartEdit = (rek: RekeningAnggaran) => {
    setEditingId(rek.id);
    setKodeRekening(rek.kodeRekening);
    setUraian(rek.uraian);
    setSubKegiatan(rek.subKegiatan || '');
    setTahunText(String(rek.tahunAnggaran));
    setPaguAnggaran(rek.paguAnggaran);
    setPaguText(rek.paguAnggaran.toLocaleString('id-ID'));
    setHasManualPaguEdit(rek.paguAnggaran > 0);

    const existingRincian = normalizeMaminRincian(rek.maminRincian).filter(
      (r) => r.uraian !== '' || r.volume > 0
    );
    const hasMaminNumeric =
      typeof rek.jumlahPax === 'number' ||
      typeof rek.hargaPerPax === 'number' ||
      existingRincian.length > 0;
    if (rek.isMakananMinuman === false) {
      setMaminOverride('off');
    } else if (rek.kategoriBelanja === 'souvenir' || rek.kategoriBelanja === 'mamin') {
      setMaminOverride(rek.kategoriBelanja);
    } else if (rek.isMakananMinuman === true || hasMaminNumeric) {
      const resolved = getRekeningKategoriBelanja(rek);
      setMaminOverride(resolved === 'souvenir' ? 'souvenir' : 'mamin');
    } else {
      setMaminOverride('auto');
    }

    setMaminRincian(existingRincian);
    setJumlahPax(rek.jumlahPax);
    setJumlahPaxText(
      typeof rek.jumlahPax === 'number' ? rek.jumlahPax.toLocaleString('id-ID') : ''
    );
    setHargaPerPax(rek.hargaPerPax);
    setHargaPerPaxText(
      typeof rek.hargaPerPax === 'number' ? rek.hargaPerPax.toLocaleString('id-ID') : ''
    );
    setErrorMessage('');
    setConfirmDeleteId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTahun = Number(tahunText.trim());
    const effectiveMaminFlag: boolean | undefined = effectiveIsMamin
      ? true
      : autoKategori !== 'reguler'
      ? false
      : undefined;

    const preparedRincian =
      effectiveIsMamin && hasRincianTable
        ? maminRincian.map((row, idx) => ({
            id: row.id || createMaminRincianId(idx + 1),
            uraian: row.uraian.trim(),
            ...(row.spesifikasi?.trim() ? { spesifikasi: row.spesifikasi.trim() } : {}),
            volume: Math.max(0, Math.round(row.volume || 0)),
            satuan: row.satuan.trim(),
            ...(row.hargaSatuan !== undefined ? { hargaSatuan: row.hargaSatuan } : {}),
            ...(row.ppnPersen !== undefined ? { ppnPersen: row.ppnPersen } : {}),
          }))
        : undefined;

    const derivedTotalPax =
      effectiveIsMamin && preparedRincian && preparedRincian.length > 0
        ? computeRekeningMaminTotals(preparedRincian).totalVolume
        : effectiveIsMamin
        ? jumlahPax
        : undefined;

    const validationErr = validateRekeningAnggaranInput(
      {
        kodeRekening,
        uraian,
        subKegiatan: subKegiatan.trim() || undefined,
        tahunAnggaran: Number.isInteger(parsedTahun) ? parsedTahun : NaN,
        paguAnggaran,
        isMakananMinuman: effectiveIsMamin,
        kategoriBelanja: storedKategoriBelanja,
        jumlahPax: derivedTotalPax,
        hargaPerPax: effectiveIsMamin ? hargaPerPax : undefined,
        maminRincian: preparedRincian,
      },
      rekeningList,
      editingId || undefined
    );

    if (validationErr) {
      setErrorMessage(validationErr);
      return;
    }

    setErrorMessage('');
    setIsSaving(true);
    try {
      await onSaveRekening(
        {
          kodeRekening: kodeRekening.trim(),
          uraian: uraian.trim(),
          subKegiatan: subKegiatan.trim() || undefined,
          tahunAnggaran: parsedTahun,
          paguAnggaran,
          isMakananMinuman: effectiveMaminFlag,
          kategoriBelanja: storedKategoriBelanja,
          jumlahPax: derivedTotalPax,
          hargaPerPax: effectiveIsMamin ? hargaPerPax : undefined,
          maminRincian: preparedRincian,
        },
        editingId || undefined
      );
      resetForm();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan data Kode Rekening.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async (rekeningId: string) => {
    setErrorMessage('');
    setIsDeletingId(rekeningId);
    try {
      await onDeleteRekening(rekeningId);
      setConfirmDeleteId(null);
      if (editingId === rekeningId) {
        resetForm();
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghapus Kode Rekening.'
      );
    } finally {
      setIsDeletingId(null);
    }
  };

  const selectedRolloverCount = rolloverCandidates.filter((c) => c.selected).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-kode-rekening-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <Landmark className="w-4 h-4 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h2
                id="modal-kode-rekening-title"
                className="text-sm sm:text-base font-bold truncate"
              >
                Master Kode Rekening &amp; Pagu Anggaran Per Tahun
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Berlaku per Tahun Anggaran (DPA-SKPD / SIPD Permendagri 90/2019): 1 Kode Rekening per TA = 1 Pagu Anggaran (Pagu Mamin &amp; Souvenir/Cendera Mata terpisah)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kelola kode rekening"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="font-medium">{errorMessage}</span>
            </div>
          )}

          {/* Add / Edit Form */}
          <form
            onSubmit={handleSubmit}
            className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900">
                {editingId ? 'Edit Kode Rekening & Pagu Anggaran' : 'Tambah Kode Rekening Baru'}
              </h3>
              <div className="flex items-center gap-2">
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline"
                  >
                    Batal Edit
                  </button>
                )}
                {!editingId && onRolloverRekening && availableYears.length > 0 && (
                  <button
                    type="button"
                    onClick={handleOpenRollover}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                      showRolloverPanel
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-white border-indigo-300 text-indigo-800 hover:bg-indigo-50'
                    }`}
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>
                      {showRolloverPanel
                        ? 'Tutup Salin Tahun Berikutnya'
                        : 'Salin ke Tahun Berikutnya'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4">
                <label
                  htmlFor="rekening-kode-input"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Kode Rekening <span className="text-rose-600">*</span>
                </label>
                <input
                  id="rekening-kode-input"
                  type="text"
                  required
                  maxLength={100}
                  value={kodeRekening}
                  onChange={(e) => setKodeRekening(e.target.value)}
                  placeholder="Contoh: 5.1.02.02.01.0029"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="sm:col-span-5">
                <label
                  htmlFor="rekening-uraian-input"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Uraian Belanja <span className="text-rose-600">*</span>
                </label>
                <input
                  id="rekening-uraian-input"
                  type="text"
                  required
                  maxLength={300}
                  value={uraian}
                  onChange={(e) => setUraian(e.target.value)}
                  placeholder="Contoh: Belanja Jasa Konsultansi Pengawasan"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="rekening-tahun-input"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Tahun Anggaran <span className="text-rose-600">*</span>
                </label>
                <input
                  id="rekening-tahun-input"
                  type="number"
                  required
                  min={MIN_TAHUN_ANGGARAN}
                  max={MAX_TAHUN_ANGGARAN}
                  step={1}
                  value={tahunText}
                  onChange={(e) => setTahunText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-sans tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="sm:col-span-12">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="rekening-subkegiatan-input"
                    className="block font-semibold text-slate-700"
                  >
                    Sub Kegiatan (Untuk Pengelompokan Warna Rekap)
                  </label>
                  {detectedSubKegiatanFromPrefix &&
                    subKegiatan.trim().toLowerCase() !==
                      detectedSubKegiatanFromPrefix.toLowerCase() && (
                      <button
                        type="button"
                        onClick={() => setSubKegiatan(detectedSubKegiatanFromPrefix)}
                        className="text-[10px] font-semibold text-blue-700 hover:text-blue-900 underline"
                      >
                        Terdeteksi dari kode awalan: gunakan &ldquo;{detectedSubKegiatanFromPrefix}&rdquo;
                      </button>
                    )}
                </div>
                <input
                  id="rekening-subkegiatan-input"
                  type="text"
                  maxLength={300}
                  list="subkegiatan-rekening-presets"
                  value={subKegiatan}
                  onChange={(e) => setSubKegiatan(e.target.value)}
                  placeholder={
                    detectedSubKegiatanFromPrefix
                      ? `Otomatis terkelompok ke: ${detectedSubKegiatanFromPrefix}`
                      : 'Contoh: Pengumpulan Data Kepemilikan dan Pemanfaatan Bangunan Gedung...'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <datalist id="subkegiatan-rekening-presets">
                  {subKegiatanSuggestions.map((sk) => (
                    <option key={sk} value={sk} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Pemisahan Khusus Belanja Mamin vs Belanja Souvenir/Cendera Mata */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label
                  className={`p-3 rounded-xl border flex items-start justify-between gap-2 cursor-pointer select-none transition-colors ${
                    isMaminActive
                      ? 'border-amber-300 bg-amber-50/70'
                      : 'border-slate-200 bg-white hover:border-amber-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <input
                      id="rekening-is-makanan-minuman"
                      type="checkbox"
                      checked={isMaminActive}
                      onChange={(e) =>
                        setMaminOverride(e.target.checked ? 'mamin' : 'off')
                      }
                      className="mt-0.5 w-4 h-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                    />
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <UtensilsCrossed className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span>Belanja Makanan &amp; Minuman (Mamin)</span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Rekening 5.1.02.01.01.0052–0058. Rincian komponen DPA (Orang / Dus / Pax) &amp; kuota tahunan tersendiri.
                      </p>
                    </div>
                  </div>
                  {autoKategori === 'mamin' && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-bold shrink-0">
                      Otomatis
                    </span>
                  )}
                </label>

                <label
                  className={`p-3 rounded-xl border flex items-start justify-between gap-2 cursor-pointer select-none transition-colors ${
                    isSuvenirContext
                      ? 'border-fuchsia-300 bg-fuchsia-50/70'
                      : 'border-slate-200 bg-white hover:border-fuchsia-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <input
                      id="rekening-is-souvenir"
                      type="checkbox"
                      checked={isSuvenirContext}
                      onChange={(e) =>
                        setMaminOverride(e.target.checked ? 'souvenir' : 'off')
                      }
                      className="mt-0.5 w-4 h-4 rounded border-fuchsia-400 text-fuchsia-600 focus:ring-fuchsia-500"
                    />
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Gift className="w-3.5 h-3.5 text-fuchsia-700 shrink-0" />
                        <span>Belanja Souvenir/Cendera Mata</span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Rekening 5.1.02.01.01.0035. Rincian komponen DPA (Buah / Unit / Paket) &amp; kuota tahunan terpisah dari Mamin.
                      </p>
                    </div>
                  </div>
                  {autoKategori === 'souvenir' && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-fuchsia-100 border border-fuchsia-300 text-fuchsia-900 text-[10px] font-bold shrink-0">
                      Otomatis
                    </span>
                  )}
                </label>
              </div>

              {effectiveIsMamin && (
                <div
                  data-testid="rekening-mamin-panel"
                  className={`p-3 rounded-xl border bg-white space-y-3 ${
                    isSuvenirContext ? 'border-fuchsia-300' : 'border-amber-200'
                  }`}
                >
                  <datalist id="satuan-mamin-presets">
                    {(isSuvenirContext ? SATUAN_SUVENIR_PRESETS : SATUAN_MAMIN_ONLY_PRESETS).map(
                      (sat) => (
                        <option key={sat} value={sat} />
                      )
                    )}
                  </datalist>

                  {hasRincianTable ? (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900 text-[11px] flex items-center gap-1.5">
                            {isSuvenirContext ? (
                              <Gift className="w-3.5 h-3.5 text-fuchsia-700 shrink-0" />
                            ) : (
                              <UtensilsCrossed className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            )}
                            <span>
                              {isSuvenirContext
                                ? `Rincian Komponen & Kuota DPA Souvenir/Cendera Mata (${maminRincian.length} Item)`
                                : `Rincian Komponen & Kuota DPA Mamin (${maminRincian.length} Item)`}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500">
                            {isSuvenirContext
                              ? 'Pisahkan item Souvenir/Cendera Mata seperti Goodie Bag (Buah), Tumbler (Unit), atau Plakat beserta spesifikasinya.'
                              : 'Pisahkan komponen seperti Full Day Golongan F (Orang), Nasi Dus (Dus), atau SNACK (Dus) beserta spesifikasinya.'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleLoadDpaSampleRows}
                            className={`px-2 py-1 rounded-md border text-[10px] font-semibold transition-colors ${
                              isSuvenirContext
                                ? 'border-fuchsia-300 bg-fuchsia-50 hover:bg-fuchsia-100 text-fuchsia-900'
                                : 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900'
                            }`}
                          >
                            {isSuvenirContext
                              ? 'Muat Contoh DPA Souvenir'
                              : 'Muat Contoh DPA (3 Item)'}
                          </button>
                          <button
                            type="button"
                            onClick={handleAddMaminRow}
                            disabled={maminRincian.length >= MAX_MAMIN_RINCIAN}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md disabled:opacity-50 text-white text-[10px] font-semibold transition-colors ${
                              isSuvenirContext
                                ? 'bg-fuchsia-600 hover:bg-fuchsia-700'
                                : 'bg-amber-600 hover:bg-amber-700'
                            }`}
                          >
                            <Plus className="w-3 h-3" />
                            <span>Tambah Baris</span>
                          </button>
                        </div>
                      </div>

                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                                <th className="py-1.5 px-2 w-7 text-center">#</th>
                                <th className="py-1.5 px-2 min-w-[165px]">
                                  Uraian &amp; Spesifikasi <span className="text-rose-600">*</span>
                                </th>
                                <th className="py-1.5 px-2 w-24 text-right">
                                  Volume <span className="text-rose-600">*</span>
                                </th>
                                <th className="py-1.5 px-2 w-24">
                                  Satuan <span className="text-rose-600">*</span>
                                </th>
                                <th className="py-1.5 px-2 min-w-[168px] text-right">Harga Satuan (Opsional)</th>
                                <th className="py-1.5 px-2 w-20 text-right whitespace-nowrap">PPN (%)</th>
                                <th className="py-1.5 px-2 w-9 text-center">Hapus</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {maminRincian.map((row, idx) => {
                                const rowSub =
                                  row.volume > 0 && row.hargaSatuan !== undefined
                                    ? computeItemSubtotalWithPpn(
                                        row.volume,
                                        row.hargaSatuan,
                                        row.ppnPersen
                                      )
                                    : undefined;
                                const ringClass = isSuvenirContext
                                  ? 'focus:ring-fuchsia-500'
                                  : 'focus:ring-amber-500';
                                return (
                                  <tr key={row.id} className="align-top hover:bg-slate-50/50">
                                    <td className="py-2 px-2 text-center font-semibold text-slate-500 tabular-nums">
                                      {idx + 1}
                                    </td>
                                    <td className="py-2 px-2 space-y-1">
                                      <input
                                        type="text"
                                        maxLength={200}
                                        aria-label={`Uraian item ${
                                          isSuvenirContext ? 'souvenir' : 'mamin'
                                        } #${idx + 1}`}
                                        value={row.uraian}
                                        onChange={(e) =>
                                          handleUpdateMaminRow(row.id, { uraian: e.target.value })
                                        }
                                        placeholder={
                                          isSuvenirContext
                                            ? 'Contoh: Goodie Bag / Tumbler / Plakat'
                                            : 'Contoh: Full Day Golongan F / Nasi Dus / SNACK'
                                        }
                                        className={`w-full px-2 py-1 rounded-md border border-slate-300 bg-white text-slate-900 font-medium focus:outline-none focus:ring-2 ${ringClass}`}
                                      />
                                      <input
                                        type="text"
                                        maxLength={300}
                                        aria-label={`Spesifikasi item ${
                                          isSuvenirContext ? 'souvenir' : 'mamin'
                                        } #${idx + 1}`}
                                        value={row.spesifikasi || ''}
                                        onChange={(e) =>
                                          handleUpdateMaminRow(row.id, {
                                            spesifikasi: e.target.value,
                                          })
                                        }
                                        placeholder={
                                          isSuvenirContext
                                            ? 'Spesifikasi (mis. Souvenir berlogo / Bahan kanvas)'
                                            : 'Spesifikasi (mis. Biaya Full Day Golongan F / Keperluan Makanan dan Minuman)'
                                        }
                                        className={`w-full px-2 py-1 rounded-md border border-slate-200 bg-slate-50/70 text-[10px] text-slate-700 focus:outline-none focus:ring-2 ${ringClass}`}
                                      />
                                    </td>
                                    <td className="py-2 px-2">
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        aria-label={`Volume kuota item ${
                                          isSuvenirContext ? 'souvenir' : 'mamin'
                                        } #${idx + 1}`}
                                        value={row.volume > 0 ? row.volume.toLocaleString('id-ID') : ''}
                                        onChange={(e) => {
                                          const digits = e.target.value.replace(/[^\d]/g, '');
                                          const parsed = digits
                                            ? Math.min(MAX_JUMLAH_PAX, Math.max(0, Number(digits)))
                                            : 0;
                                          handleUpdateMaminRow(row.id, { volume: parsed });
                                        }}
                                        placeholder="0"
                                        className={`w-full px-2 py-1 rounded-md border border-slate-300 bg-white text-right font-semibold tabular-nums text-slate-900 focus:outline-none focus:ring-2 ${ringClass}`}
                                      />
                                    </td>
                                    <td className="py-2 px-2">
                                      <input
                                        type="text"
                                        maxLength={40}
                                        list="satuan-mamin-presets"
                                        aria-label={`Satuan item ${
                                          isSuvenirContext ? 'souvenir' : 'mamin'
                                        } #${idx + 1}`}
                                        value={row.satuan}
                                        onChange={(e) =>
                                          handleUpdateMaminRow(row.id, { satuan: e.target.value })
                                        }
                                        placeholder={isSuvenirContext ? 'Buah / Unit' : 'Orang / Dus'}
                                        className={`w-full px-2 py-1 rounded-md border border-slate-300 bg-white font-medium text-slate-900 focus:outline-none focus:ring-2 ${ringClass}`}
                                      />
                                    </td>
                                    <td className="py-2 px-2 space-y-1">
                                      <div className="relative">
                                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-semibold">
                                          Rp
                                        </span>
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          aria-label={`Harga satuan item ${
                                            isSuvenirContext ? 'souvenir' : 'mamin'
                                          } #${idx + 1}`}
                                          value={
                                            row.hargaSatuan !== undefined
                                              ? row.hargaSatuan.toLocaleString('id-ID')
                                              : ''
                                          }
                                          onChange={(e) => {
                                            const raw = e.target.value;
                                            if (raw.trim() === '') {
                                              handleUpdateMaminRow(row.id, {
                                                hargaSatuan: undefined,
                                              });
                                              return;
                                            }
                                            const parsed = Math.min(
                                              MAX_HARGA_PER_PAX,
                                              parseRupiahInput(raw)
                                            );
                                            handleUpdateMaminRow(row.id, { hargaSatuan: parsed });
                                          }}
                                          placeholder="Opsional"
                                          className={`w-full pl-6 pr-2 py-1 rounded-md border border-slate-300 bg-white text-right tabular-nums text-slate-900 focus:outline-none focus:ring-2 ${ringClass}`}
                                        />
                                      </div>
                                      {rowSub !== undefined && (
                                        <div className="text-[10px] text-right text-slate-500 tabular-nums whitespace-nowrap">
                                          Sub: {formatRupiah(rowSub)}
                                          {row.ppnPersen ? ` (+PPN ${row.ppnPersen}%)` : ''}
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-2 px-2">
                                      <div className="relative">
                                        <input
                                          type="text"
                                          inputMode="decimal"
                                          aria-label={`PPN persen item ${
                                            isSuvenirContext ? 'souvenir' : 'mamin'
                                          } #${idx + 1}`}
                                          value={row.ppnPersen !== undefined ? String(row.ppnPersen) : ''}
                                          onChange={(e) => {
                                            const cleaned = e.target.value.replace(',', '.').replace(/[^\d.]/g, '');
                                            if (cleaned === '') {
                                              handleUpdateMaminRow(row.id, {
                                                ppnPersen: undefined,
                                              });
                                              return;
                                            }
                                            const num = Number(cleaned);
                                            if (!Number.isFinite(num)) return;
                                            const clamped = Math.max(
                                              0,
                                              Math.min(MAX_PPN_PERSEN, Math.round(num * 100) / 100)
                                            );
                                            handleUpdateMaminRow(row.id, {
                                              ppnPersen: clamped > 0 ? clamped : undefined,
                                            });
                                          }}
                                          placeholder="0"
                                          className={`w-full pl-2 pr-5 py-1 rounded-md border border-slate-300 bg-white text-right tabular-nums text-slate-900 focus:outline-none focus:ring-2 ${ringClass}`}
                                        />
                                        <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-semibold pointer-events-none">
                                          %
                                        </span>
                                      </div>
                                    </td>
                                    <td className="py-2 px-2 text-center">
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteMaminRow(row.id)}
                                        aria-label={`Hapus item ${
                                          isSuvenirContext ? 'souvenir' : 'mamin'
                                        } #${idx + 1}`}
                                        className="p-1 rounded-md border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>
                            Total Kuota Tahunan:{' '}
                            <strong className="text-slate-900">
                              {maminTotals.summaryLabel || '0'}
                            </strong>
                          </span>
                          {maminTotals.hasPricedItem && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                Akumulasi Nilai Item:{' '}
                                <strong className="text-slate-900">
                                  {formatRupiah(maminTotals.estimasiPagu)}
                                </strong>
                              </span>
                            </>
                          )}
                        </div>
                        {estimasiPaguMamin !== undefined &&
                          estimasiPaguMamin > 0 &&
                          estimasiPaguMamin !== paguAnggaran && (
                            <button
                              type="button"
                              onClick={() => handleApplyEstimasiToPagu(estimasiPaguMamin)}
                              className={`px-2 py-1 rounded-md border text-[10px] font-semibold ${
                                isSuvenirContext
                                  ? 'border-fuchsia-300 bg-fuchsia-50 hover:bg-fuchsia-100 text-fuchsia-900'
                                  : 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900'
                              }`}
                            >
                              Terapkan ke Pagu Anggaran
                            </button>
                          )}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-700">
                          {isSuvenirContext
                            ? 'Mode Kuota Unit Tunggal (Souvenir/Cendera Mata)'
                            : 'Mode Kuota Pax Tunggal'}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleLoadDpaSampleRows}
                            className={`px-2 py-1 rounded-md border text-[10px] font-semibold ${
                              isSuvenirContext
                                ? 'border-fuchsia-300 bg-fuchsia-50 hover:bg-fuchsia-100 text-fuchsia-900'
                                : 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900'
                            }`}
                          >
                            {isSuvenirContext
                              ? 'Muat Contoh DPA Souvenir'
                              : 'Muat Contoh DPA (3 Item)'}
                          </button>
                          <button
                            type="button"
                            onClick={handleConvertLegacyToTable}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[10px] font-semibold"
                          >
                            <Plus className="w-3 h-3" />
                            <span>
                              {isSuvenirContext
                                ? 'Pecah ke Rincian Item (Buah / Unit)'
                                : 'Pecah ke Rincian Item (Orang / Dus)'}
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="rekening-jumlah-pax"
                            className="block font-semibold text-slate-700 mb-1"
                          >
                            {isSuvenirContext
                              ? 'Kuota Jumlah Unit (1 Tahun Anggaran)'
                              : 'Kuota Jumlah Pax (1 Tahun Anggaran)'}{' '}
                            <span className="text-rose-600">*</span>
                          </label>
                          <div className="relative">
                            <input
                              id="rekening-jumlah-pax"
                              type="text"
                              inputMode="numeric"
                              value={jumlahPaxText}
                              onChange={(e) => handleJumlahPaxChange(e.target.value)}
                              placeholder="0"
                              className={`w-full pl-3 pr-12 py-2 rounded-lg border border-slate-300 bg-white font-sans tabular-nums text-slate-900 focus:outline-none focus:ring-2 ${
                                isSuvenirContext ? 'focus:ring-fuchsia-500' : 'focus:ring-amber-500'
                              }`}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-500 pointer-events-none">
                              {isSuvenirContext ? 'unit' : 'pax'}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 mt-1">
                            {isSuvenirContext
                              ? 'Total kuota unit Souvenir/Cendera Mata dalam 1 TA untuk rekening ini'
                              : 'Total kuota pax dalam 1 TA yang dipakai bersama seluruh kegiatan pada rekening ini'}
                          </p>
                        </div>

                        <div>
                          <label
                            htmlFor="rekening-harga-per-pax"
                            className="block font-semibold text-slate-700 mb-1"
                          >
                            {isSuvenirContext
                              ? 'Harga / Unit (SHS / DPA)'
                              : 'Harga / Pax (SHS Perpres 33/2020)'}
                          </label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 font-semibold">
                              Rp
                            </span>
                            <input
                              id="rekening-harga-per-pax"
                              type="text"
                              inputMode="numeric"
                              value={hargaPerPaxText}
                              onChange={(e) => handleHargaPerPaxChange(e.target.value)}
                              placeholder="0"
                              className={`w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white font-sans tabular-nums text-slate-900 focus:outline-none focus:ring-2 ${
                                isSuvenirContext ? 'focus:ring-fuchsia-500' : 'focus:ring-amber-500'
                              }`}
                            />
                          </div>
                          <p className="text-[10px] text-slate-500 mt-1 tabular-nums">
                            {hargaPerPax !== undefined
                              ? `Batas tertinggi SHS acuan kegiatan: ${formatRupiah(hargaPerPax)}/${
                                  isSuvenirContext ? 'unit' : 'pax'
                                }`
                              : `Opsional sebagai acuan standar harga satuan per ${
                                  isSuvenirContext ? 'unit' : 'pax'
                                }`}
                          </p>
                        </div>
                      </div>

                      {estimasiPaguMamin !== undefined && (
                        <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
                          <span>
                            {isSuvenirContext
                              ? 'Hasil Hitung Kuota (Unit × Harga/Unit):'
                              : 'Hasil Hitung Kuota (Pax × Harga/Pax):'}{' '}
                            <strong className="text-slate-900">
                              {formatRupiah(estimasiPaguMamin)}
                            </strong>
                          </span>
                          {estimasiPaguMamin !== paguAnggaran && (
                            <button
                              type="button"
                              onClick={() => handleApplyEstimasiToPagu(estimasiPaguMamin)}
                              className={`px-2 py-1 rounded-md border text-[10px] font-semibold ${
                                isSuvenirContext
                                  ? 'border-fuchsia-300 bg-fuchsia-50 hover:bg-fuchsia-100 text-fuchsia-900'
                                  : 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900'
                              }`}
                            >
                              Terapkan ke Pagu Anggaran
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="w-full sm:max-w-md">
                <label
                  htmlFor="rekening-pagu-input"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Pagu Anggaran Rekening (Rp) <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 font-semibold">
                    Rp
                  </span>
                  <input
                    id="rekening-pagu-input"
                    type="text"
                    inputMode="numeric"
                    required
                    value={paguText}
                    onChange={(e) => handlePaguChange(e.target.value)}
                    placeholder="0"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white font-sans tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1 font-sans tabular-nums">
                  Terbaca: {formatRupiah(paguAnggaran)} (berlaku 1x untuk seluruh kegiatan pada TA ini)
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 sm:pb-5 shrink-0">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold shadow-xs transition-colors"
                >
                  {editingId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>
                    {isSaving
                      ? 'Menyimpan...'
                      : editingId
                      ? 'Simpan Perubahan Rekening'
                      : 'Simpan Kode Rekening'}
                  </span>
                </button>
              </div>
            </div>
          </form>

          {/* Annual Rollover / Carry-Forward DPA Panel */}
          {showRolloverPanel && onRolloverRekening && availableYears.length > 0 && (
            <div
              data-testid="rollover-rekening-panel"
              className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/50 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start gap-2">
                  <Copy className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">
                      Salin Struktur Kode Rekening ke Tahun Anggaran Baru (Penyusunan DPA Tahunan)
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      Struktur Kode Rekening (termasuk kuota pax &amp; SHS Mamin) dari TA sebelumnya dapat diteruskan ke TA baru tanpa mengetik ulang, lalu disesuaikan mengikuti DPA tahun berjalan.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-3">
                  <label
                    htmlFor="rollover-source-year"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    TA Sumber
                  </label>
                  <select
                    id="rollover-source-year"
                    value={String(rolloverSourceYear)}
                    onChange={(e) => {
                      const nextSrc = Number(e.target.value);
                      setRolloverSourceYear(nextSrc);
                      setRolloverTargetYearText(String(Math.min(MAX_TAHUN_ANGGARAN, nextSrc + 1)));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono font-semibold text-slate-900"
                  >
                    {availableYears.map((yr) => (
                      <option key={yr} value={String(yr)}>
                        TA {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-1 hidden sm:flex items-center justify-center pb-2 text-slate-400">
                  <ArrowRight className="w-4 h-4" />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor="rollover-target-year"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    TA Tujuan <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="rollover-target-year"
                    type="number"
                    min={MIN_TAHUN_ANGGARAN}
                    max={MAX_TAHUN_ANGGARAN}
                    step={1}
                    value={rolloverTargetYearText}
                    onChange={(e) => setRolloverTargetYearText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono font-semibold tabular-nums text-slate-900"
                  />
                </div>

                <div className="sm:col-span-5 pb-1">
                  <label className="inline-flex items-start gap-2 text-[11px] font-medium text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rolloverCopyPagu}
                      onChange={(e) => setRolloverCopyPagu(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600 mt-0.5"
                    />
                    <span>
                      Bawa pagu &amp; kuota TA {rolloverSourceYear} (kosongkan agar seluruh nilai direset ke 0 untuk diedit di TA {rolloverTargetYearText})
                    </span>
                  </label>
                </div>
              </div>

              {rolloverSkippedCount > 0 && (
                <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {rolloverSkippedCount} kode rekening dari TA {rolloverSourceYear} sudah terdaftar di TA{' '}
                  {rolloverTargetYearText} dan dilewati otomatis agar tidak duplikat.
                </div>
              )}

              {rolloverCandidates.length === 0 ? (
                <div className="p-4 rounded-lg border border-dashed border-indigo-200 bg-white text-center text-slate-500 text-[11px]">
                  {rolloverSourceCount === 0
                    ? `Belum ada Kode Rekening di TA ${rolloverSourceYear}.`
                    : Number(rolloverTargetYearText) === rolloverSourceYear
                    ? 'Pilih TA Tujuan yang berbeda dengan TA Sumber.'
                    : `Seluruh Kode Rekening TA ${rolloverSourceYear} sudah tersedia di TA ${rolloverTargetYearText}.`}
                </div>
              ) : (
                <>
                  <div className="border border-indigo-200 rounded-xl bg-white overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-2 px-2.5 w-8 text-center">Pilih</th>
                            <th className="py-2 px-2.5">Kode Rekening &amp; Uraian Belanja</th>
                            <th className="py-2 px-2.5 text-right">Pagu TA {rolloverSourceYear}</th>
                            <th className="py-2 px-2.5 text-right w-56">
                              Pagu &amp; Kuota TA {rolloverTargetYearText}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {rolloverCandidates.map((cand) => {
                            const isCandSuvenir =
                              cand.kategoriBelanja === 'souvenir' ||
                              (cand.isMakananMinuman &&
                                isSuvenirRekeningOrText(cand.kodeRekening, cand.uraian));
                            const candUnit = isCandSuvenir ? 'unit' : 'pax';
                            return (
                            <tr key={cand.sourceRekeningId} className="hover:bg-slate-50/70 align-top">
                              <td className="py-2 px-2.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={cand.selected}
                                  aria-label={`Pilih salin ${cand.kodeRekening}`}
                                  onChange={() => handleRolloverToggleCandidate(cand.sourceRekeningId)}
                                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                                />
                              </td>
                              <td className="py-2 px-2.5">
                                <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-1.5 tabular-nums">
                                  <span>{cand.kodeRekening}</span>
                                  {cand.isMakananMinuman && (
                                    <span
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-sans text-[9px] font-bold ${
                                        isCandSuvenir
                                          ? 'bg-fuchsia-100 text-fuchsia-900'
                                          : 'bg-amber-100 text-amber-900'
                                      }`}
                                    >
                                      {isCandSuvenir ? (
                                        <Gift className="w-2.5 h-2.5" />
                                      ) : (
                                        <UtensilsCrossed className="w-2.5 h-2.5" />
                                      )}
                                      {isCandSuvenir ? 'Souvenir/Cendera Mata' : 'Mamin'}
                                    </span>
                                  )}
                                </div>
                                {cand.subKegiatan && (
                                  <div className="text-[10px] font-semibold text-indigo-800 mt-0.5">
                                    Sub Kegiatan: {cand.subKegiatan}
                                  </div>
                                )}
                                <div className="text-slate-600">{cand.uraian}</div>
                                {cand.isMakananMinuman &&
                                  cand.sourceMaminRincian &&
                                  cand.sourceMaminRincian.length > 0 && (
                                    <div
                                      className={`text-[10px] mt-1 space-y-0.5 tabular-nums ${
                                        isCandSuvenir ? 'text-fuchsia-800' : 'text-amber-800'
                                      }`}
                                    >
                                      {cand.sourceMaminRincian.map((sr) => (
                                        <div key={sr.id}>
                                          • {sr.uraian}: {sr.volume.toLocaleString('id-ID')}{' '}
                                          {sr.satuan}
                                          {sr.hargaSatuan !== undefined
                                            ? ` @ ${formatRupiah(sr.hargaSatuan)}${
                                                sr.ppnPersen ? ` + PPN ${sr.ppnPersen}%` : ''
                                              }`
                                            : ''}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                {cand.isMakananMinuman &&
                                  (!cand.sourceMaminRincian ||
                                    cand.sourceMaminRincian.length === 0) &&
                                  cand.sourceJumlahPax !== undefined && (
                                    <div
                                      className={`text-[10px] mt-0.5 tabular-nums ${
                                        isCandSuvenir ? 'text-fuchsia-800' : 'text-amber-800'
                                      }`}
                                    >
                                      TA {rolloverSourceYear}: {cand.sourceJumlahPax.toLocaleString('id-ID')} {candUnit}
                                      {cand.sourceHargaPerPax !== undefined
                                        ? ` @ ${formatRupiah(cand.sourceHargaPerPax)}/${candUnit}`
                                        : ''}
                                    </div>
                                  )}
                              </td>
                              <td className="py-2 px-2.5 text-right text-slate-500 tabular-nums whitespace-nowrap">
                                {formatRupiah(cand.sourcePaguAnggaran)}
                              </td>
                              <td className="py-2 px-2.5 space-y-1.5">
                                <div className="relative">
                                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[10px]">
                                    Rp
                                  </span>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    aria-label={`Pagu TA ${rolloverTargetYearText} untuk ${cand.kodeRekening}`}
                                    disabled={!cand.selected}
                                    value={
                                      cand.paguAnggaran > 0
                                        ? cand.paguAnggaran.toLocaleString('id-ID')
                                        : '0'
                                    }
                                    onChange={(e) =>
                                      handleRolloverPaguChange(
                                        cand.sourceRekeningId,
                                        e.target.value
                                      )
                                    }
                                    className="w-full pl-7 pr-2 py-1 rounded-md border border-slate-300 bg-white disabled:bg-slate-100 text-right tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                                  />
                                </div>
                                {cand.isMakananMinuman &&
                                  cand.maminRincian &&
                                  cand.maminRincian.length > 0 && (
                                    <div className="space-y-1 pt-0.5">
                                      {cand.maminRincian.map((item) => (
                                        <div
                                          key={item.id}
                                          className={`p-1.5 rounded-md border space-y-1 ${
                                            isCandSuvenir
                                              ? 'border-fuchsia-200 bg-fuchsia-50/40'
                                              : 'border-amber-200 bg-amber-50/40'
                                          }`}
                                        >
                                          <div className="text-[10px] font-semibold text-slate-800 truncate">
                                            {item.uraian} ({item.satuan})
                                          </div>
                                          <div className="grid grid-cols-3 gap-1">
                                            <div className="relative">
                                              <input
                                                type="text"
                                                inputMode="numeric"
                                                aria-label={`Volume ${item.uraian} TA ${rolloverTargetYearText}`}
                                                disabled={!cand.selected}
                                                value={
                                                  item.volume > 0
                                                    ? item.volume.toLocaleString('id-ID')
                                                    : ''
                                                }
                                                placeholder="Vol"
                                                onChange={(e) => {
                                                  const digits = e.target.value.replace(/[^\d]/g, '');
                                                  const parsed = digits
                                                    ? Math.min(MAX_JUMLAH_PAX, Number(digits))
                                                    : 0;
                                                  handleRolloverRincianItemChange(
                                                    cand.sourceRekeningId,
                                                    item.id,
                                                    { volume: parsed }
                                                  );
                                                }}
                                                className={`w-full px-1.5 py-0.5 rounded border bg-white disabled:bg-slate-100 text-right tabular-nums text-[10px] text-slate-900 ${
                                                  isCandSuvenir ? 'border-fuchsia-300' : 'border-amber-300'
                                                }`}
                                              />
                                            </div>
                                            <div className="relative">
                                              <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[9px] text-slate-400">
                                                Rp
                                              </span>
                                              <input
                                                type="text"
                                                inputMode="numeric"
                                                aria-label={`SHS ${item.uraian} TA ${rolloverTargetYearText}`}
                                                disabled={!cand.selected}
                                                value={
                                                  item.hargaSatuan !== undefined
                                                    ? item.hargaSatuan.toLocaleString('id-ID')
                                                    : ''
                                                }
                                                placeholder="SHS"
                                                onChange={(e) => {
                                                  const raw = e.target.value;
                                                  const parsed =
                                                    raw.trim() === ''
                                                      ? undefined
                                                      : Math.min(
                                                          MAX_HARGA_PER_PAX,
                                                          parseRupiahInput(raw)
                                                        );
                                                  handleRolloverRincianItemChange(
                                                    cand.sourceRekeningId,
                                                    item.id,
                                                    { hargaSatuan: parsed }
                                                  );
                                                }}
                                                className={`w-full pl-5 pr-1 py-0.5 rounded border bg-white disabled:bg-slate-100 text-right tabular-nums text-[10px] text-slate-900 ${
                                                  isCandSuvenir ? 'border-fuchsia-300' : 'border-amber-300'
                                                }`}
                                              />
                                            </div>
                                            <div className="relative">
                                              <input
                                                type="text"
                                                inputMode="decimal"
                                                aria-label={`PPN persen ${item.uraian} TA ${rolloverTargetYearText}`}
                                                disabled={!cand.selected}
                                                value={
                                                  item.ppnPersen !== undefined && item.ppnPersen > 0
                                                    ? String(item.ppnPersen)
                                                    : ''
                                                }
                                                placeholder="PPN"
                                                onChange={(e) => {
                                                  const raw = e.target.value.replace(',', '.').replace(/[^\d.]/g, '');
                                                  if (!raw) {
                                                    handleRolloverRincianItemChange(
                                                      cand.sourceRekeningId,
                                                      item.id,
                                                      { ppnPersen: undefined }
                                                    );
                                                    return;
                                                  }
                                                  const num = Number(raw);
                                                  if (!Number.isFinite(num)) return;
                                                  const clamped = Math.min(MAX_PPN_PERSEN, Math.max(0, Math.round(num * 100) / 100));
                                                  handleRolloverRincianItemChange(
                                                    cand.sourceRekeningId,
                                                    item.id,
                                                    { ppnPersen: clamped > 0 ? clamped : undefined }
                                                  );
                                                }}
                                                className={`w-full pl-1 pr-4 py-0.5 rounded border bg-white disabled:bg-slate-100 text-right tabular-nums text-[10px] text-slate-900 ${
                                                  isCandSuvenir ? 'border-fuchsia-300' : 'border-amber-300'
                                                }`}
                                              />
                                              <span className="absolute right-1 top-1/2 -translate-y-1/2 text-[9px] text-slate-400">
                                                %
                                              </span>
                                            </div>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                {cand.isMakananMinuman &&
                                  (!cand.maminRincian || cand.maminRincian.length === 0) && (
                                    <div className="grid grid-cols-2 gap-1">
                                      <div className="relative">
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          aria-label={`Kuota ${candUnit} TA ${rolloverTargetYearText} untuk ${cand.kodeRekening}`}
                                          disabled={!cand.selected}
                                          value={
                                            cand.jumlahPax !== undefined
                                              ? cand.jumlahPax.toLocaleString('id-ID')
                                              : ''
                                          }
                                          placeholder={isCandSuvenir ? 'Unit' : 'Pax'}
                                          onChange={(e) =>
                                            handleRolloverPaxChange(
                                              cand.sourceRekeningId,
                                              e.target.value
                                            )
                                          }
                                          className={`w-full pl-1.5 pr-8 py-1 rounded-md border disabled:bg-slate-100 text-right tabular-nums text-[10px] text-slate-900 ${
                                            isCandSuvenir
                                              ? 'border-fuchsia-300 bg-fuchsia-50/40'
                                              : 'border-amber-300 bg-amber-50/40'
                                          }`}
                                        />
                                        <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] text-slate-500">
                                          {candUnit}
                                        </span>
                                      </div>
                                      <div className="relative">
                                        <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[9px] text-slate-400">
                                          Rp
                                        </span>
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          aria-label={`Harga per ${candUnit} TA ${rolloverTargetYearText} untuk ${cand.kodeRekening}`}
                                          disabled={!cand.selected}
                                          value={
                                            cand.hargaPerPax !== undefined
                                              ? cand.hargaPerPax.toLocaleString('id-ID')
                                              : ''
                                          }
                                          placeholder={`/${candUnit}`}
                                          onChange={(e) =>
                                            handleRolloverHargaPerPaxChange(
                                              cand.sourceRekeningId,
                                              e.target.value
                                            )
                                          }
                                          className={`w-full pl-5 pr-1.5 py-1 rounded-md border disabled:bg-slate-100 text-right tabular-nums text-[10px] text-slate-900 ${
                                            isCandSuvenir
                                              ? 'border-fuchsia-300 bg-fuchsia-50/40'
                                              : 'border-amber-300 bg-amber-50/40'
                                          }`}
                                        />
                                      </div>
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

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRolloverPanel(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleCommitRollover}
                      disabled={isRollingOver || selectedRolloverCount === 0}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold shadow-xs transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {isRollingOver
                          ? 'Menyimpan...'
                          : `Simpan ${selectedRolloverCount} Rekening ke TA ${rolloverTargetYearText}`}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* List of Master Kode Rekening */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  Daftar Kode Rekening Terdaftar ({filteredSummaries.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Total Pagu dan Kuota dihitung 1x per Kode Rekening dalam TA tersebut; Pagu Mamin dan Souvenir/Cendera Mata dipisahkan.
                </p>
              </div>

              {filterYearOptions.length > 0 && (
                <select
                  aria-label="Filter tahun kode rekening"
                  data-testid="rekening-tahun-filter"
                  value={filterTahun === 'all' ? 'all' : String(filterTahun)}
                  onChange={(e) =>
                    setFilterTahun(e.target.value === 'all' ? 'all' : Number(e.target.value))
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-mono font-semibold text-slate-800 self-start sm:self-auto"
                >
                  <option value="all">Semua TA ({summaries.length})</option>
                  {filterYearOptions.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      TA {yr}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {yearScopedSummaries.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `Semua (${yearScopedSummaries.length})` },
                      { id: 'mamin', label: `Mamin (${kategoriPaguSummary.maminCount})` },
                      {
                        id: 'souvenir',
                        label: `Souvenir/Cendera Mata (${kategoriPaguSummary.souvenirCount})`,
                      },
                      { id: 'reguler', label: `Reguler (${kategoriPaguSummary.regulerCount})` },
                    ] as const
                  ).map((tab) => {
                    const active = filterKategori === tab.id;
                    const activeClass =
                      tab.id === 'mamin'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : tab.id === 'souvenir'
                        ? 'bg-fuchsia-600 text-white border-fuchsia-600'
                        : 'bg-slate-900 text-white border-slate-900';
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        data-testid={`rekening-kategori-filter-${tab.id}`}
                        onClick={() => setFilterKategori(tab.id)}
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                          active
                            ? activeClass
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[10px] tabular-nums">
                  {kategoriPaguSummary.maminCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
                      <UtensilsCrossed className="w-3 h-3 text-amber-700 shrink-0" />
                      Pagu Mamin: {formatRupiah(kategoriPaguSummary.maminPagu)}
                    </span>
                  )}
                  {kategoriPaguSummary.souvenirCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-fuchsia-50 border border-fuchsia-200 text-fuchsia-900 font-semibold">
                      <Gift className="w-3 h-3 text-fuchsia-700 shrink-0" />
                      Pagu Souvenir/Cendera Mata: {formatRupiah(kategoriPaguSummary.souvenirPagu)}
                    </span>
                  )}
                </div>
              </div>
            )}

            {filteredSummaries.length === 0 ? (
              <div className="p-8 rounded-xl border border-dashed border-slate-300 text-center text-slate-500 space-y-1">
                <p>
                  {filterKategori !== 'all'
                    ? 'Tidak ada Kode Rekening pada kategori belanja ini.'
                    : filterTahun === 'all'
                    ? 'Belum ada Kode Rekening yang terdaftar.'
                    : `Belum ada Kode Rekening yang terdaftar pada TA ${filterTahun}.`}
                </p>
                <p className="text-[11px] text-slate-400">
                  {filterKategori !== 'all'
                    ? 'Pilih kategori "Semua" untuk melihat seluruh Kode Rekening.'
                    : summaries.length > 0 && filterTahun !== 'all'
                    ? 'Tambahkan Kode Rekening baru atau klik "Salin ke Tahun Berikutnya" untuk menyalin struktur dari TA sebelumnya dengan pagu & kuota awal Rp 0.'
                    : 'Gunakan formulir di atas untuk menambahkan Kode Rekening & Pagu Anggaran.'}
                </p>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="py-2.5 px-3 min-w-[230px]">Kode Rekening &amp; Uraian Belanja</th>
                        <th className="py-2.5 px-2 text-center w-14">TA</th>
                        <th className="py-2.5 px-2 text-right whitespace-nowrap">Pagu &amp; Kuota (1x)</th>
                        <th className="py-2.5 px-2 text-center whitespace-nowrap">Pemakaian</th>
                        <th className="py-2.5 px-2 text-right whitespace-nowrap">Total Kontrak</th>
                        <th className="py-2.5 px-2 text-right whitespace-nowrap">Sisa Pagu &amp; Kuota</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredSummaries.map((item) => {
                        const { rekening } = item;
                        const inUse = item.jumlahPaket > 0;
                        const isItemSuvenir = item.kategoriBelanja === 'souvenir';
                        const itemUnitLower = isItemSuvenir ? 'unit' : 'pax';
                        const colorIdx = groupColorIndexByKey.get(item.subKegiatanGroupKey) ?? 0;
                        const badgeTheme =
                          item.subKegiatanGroupKey === '__unassigned__'
                            ? {
                                dot: 'bg-slate-400',
                                box: 'bg-slate-50 border-slate-200 border-l-slate-400 text-slate-600',
                              }
                            : MODAL_SUBKEGIATAN_BADGES[colorIdx % MODAL_SUBKEGIATAN_BADGES.length];
                        return (
                          <tr
                            key={rekening.id}
                            data-testid={`rekening-row-${rekening.id}`}
                            className="hover:bg-slate-50/70 align-top"
                          >
                            <td className="py-2.5 px-3 min-w-[230px]">
                              <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-1.5 tabular-nums">
                                <span>{rekening.kodeRekening}</span>
                                {item.isMakananMinuman && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-sans text-[9px] font-bold ${
                                      isItemSuvenir
                                        ? 'bg-fuchsia-100 border-fuchsia-300 text-fuchsia-900'
                                        : 'bg-amber-100 border-amber-300 text-amber-900'
                                    }`}
                                  >
                                    {isItemSuvenir ? (
                                      <Gift className="w-2.5 h-2.5" />
                                    ) : (
                                      <UtensilsCrossed className="w-2.5 h-2.5" />
                                    )}
                                    {isItemSuvenir ? 'Souvenir/Cendera Mata' : 'Mamin'}
                                  </span>
                                )}
                              </div>
                              <div
                                className={`mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-l-3 text-[10px] font-semibold ${badgeTheme.box}`}
                              >
                                <span
                                  className={`w-2 h-2 rounded-xs shrink-0 ${badgeTheme.dot}`}
                                  aria-hidden="true"
                                />
                                <span>{item.subKegiatanLabel}</span>
                              </div>
                              <div className="text-slate-700 mt-1">{rekening.uraian}</div>
                              {item.rincianUsage.length > 0 && (
                                <div className="mt-1 space-y-1">
                                  {item.rincianUsage.map((ru) => (
                                    <div
                                      key={ru.item.id}
                                      className={`px-2 py-1 rounded-md border text-[10px] tabular-nums ${
                                        ru.isOverQuota
                                          ? 'bg-rose-50 border-rose-200 text-rose-900'
                                          : isItemSuvenir
                                          ? 'bg-fuchsia-50/60 border-fuchsia-200 text-slate-800'
                                          : 'bg-amber-50/60 border-amber-200 text-slate-800'
                                      }`}
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-1">
                                        <span className="font-semibold text-slate-900">
                                          {ru.item.uraian}
                                        </span>
                                        <span className="font-semibold">
                                          {ru.terpakai.toLocaleString('id-ID')}/
                                          {ru.item.volume.toLocaleString('id-ID')} {ru.item.satuan} · Sisa{' '}
                                          <span
                                            className={
                                              ru.isOverQuota ? 'text-rose-700' : 'text-emerald-700'
                                            }
                                          >
                                            {ru.isOverQuota ? '-' : ''}
                                            {Math.abs(ru.sisa).toLocaleString('id-ID')} {ru.item.satuan}
                                          </span>
                                        </span>
                                      </div>
                                      {(ru.item.spesifikasi || ru.item.hargaSatuan !== undefined) && (
                                        <div className="text-[9px] text-slate-500">
                                          {[
                                            ru.item.spesifikasi ? `Spek: ${ru.item.spesifikasi}` : '',
                                            ru.item.hargaSatuan !== undefined
                                              ? `SHS: ${formatRupiah(ru.item.hargaSatuan)}/${ru.item.satuan}${
                                                  ru.item.ppnPersen ? ` (+PPN ${ru.item.ppnPersen}%)` : ''
                                                }`
                                              : '',
                                          ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                              {item.rincianUsage.length === 0 &&
                                item.isMakananMinuman &&
                                item.hargaPerPax !== undefined && (
                                  <div
                                    className={`text-[10px] mt-0.5 tabular-nums ${
                                      isItemSuvenir ? 'text-fuchsia-800' : 'text-amber-800'
                                    }`}
                                  >
                                    SHS: {formatRupiah(item.hargaPerPax)}/{itemUnitLower}
                                  </div>
                                )}
                            </td>
                            <td className="py-2.5 px-2 text-center font-semibold text-slate-700 tabular-nums">
                              {rekening.tahunAnggaran}
                            </td>
                            <td className="py-2.5 px-2 text-right tabular-nums">
                              <div className="font-bold text-slate-900 whitespace-nowrap">
                                {formatRupiah(rekening.paguAnggaran)}
                              </div>
                              {item.rincianUsage.length > 0 ? (
                                <div
                                  className={`text-[10px] font-semibold mt-0.5 whitespace-normal max-w-[175px] ml-auto leading-snug ${
                                    isItemSuvenir ? 'text-fuchsia-800' : 'text-amber-800'
                                  }`}
                                >
                                  Kuota:{' '}
                                  {item.maminTotals.summaryLabel ||
                                    `0 (${item.rincianUsage.length} komponen — siap diisi)`}
                                </div>
                              ) : (
                                item.kuotaPax !== undefined && (
                                  <div
                                    className={`text-[10px] font-semibold mt-0.5 whitespace-nowrap ${
                                      isItemSuvenir ? 'text-fuchsia-800' : 'text-amber-800'
                                    }`}
                                  >
                                    Kuota: {item.kuotaPax.toLocaleString('id-ID')} {itemUnitLower}
                                  </div>
                                )
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-center tabular-nums whitespace-nowrap space-y-1">
                              <div>
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-md font-semibold ${
                                    inUse
                                      ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {item.jumlahPaket} kegiatan
                                </span>
                              </div>
                              {item.rincianUsage.length > 0 ? (
                                <div className="text-[10px] text-slate-700">
                                  {item.totalPaxTerpakai.toLocaleString('id-ID')} item terpakai
                                </div>
                              ) : (
                                item.isMakananMinuman &&
                                (item.kuotaPax !== undefined || item.totalPaxTerpakai > 0) && (
                                  <div className="text-[10px] text-slate-700">
                                    {item.totalPaxTerpakai.toLocaleString('id-ID')} {itemUnitLower} dipakai
                                  </div>
                                )
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-right tabular-nums whitespace-nowrap">
                              <div className="font-semibold text-emerald-700">
                                {formatRupiah(item.totalNilaiKontrak)}
                              </div>
                              {item.totalHargaRealisasiMamin > 0 && (
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  SPJ At Cost: {formatRupiah(item.totalHargaRealisasiMamin)}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-right tabular-nums">
                              <div className="font-bold whitespace-nowrap">
                                <span
                                  className={
                                    item.isOverBudget ? 'text-rose-700' : 'text-slate-800'
                                  }
                                >
                                  {item.isOverBudget ? '-' : ''}
                                  {formatRupiah(Math.abs(item.sisaPagu))}
                                </span>
                              </div>
                              {item.isOverBudget && (
                                <div className="inline-flex items-center gap-0.5 text-[10px] text-rose-700 font-sans">
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>Melebihi Pagu</span>
                                </div>
                              )}
                              {item.rincianUsage.length > 0 ? (
                                <div
                                  className={`text-[10px] font-semibold mt-0.5 ${
                                    item.isOverPax
                                      ? 'text-rose-700'
                                      : isItemSuvenir
                                      ? 'text-fuchsia-800'
                                      : 'text-amber-800'
                                  }`}
                                >
                                  {item.isOverPax
                                    ? 'Ada kuota item berlebih'
                                    : `${item.rincianUsage.length} komponen tersedia`}
                                </div>
                              ) : (
                                item.sisaPax !== undefined && (
                                  <div
                                    className={`text-[10px] font-semibold mt-0.5 ${
                                      item.isOverPax
                                        ? 'text-rose-700'
                                        : isItemSuvenir
                                        ? 'text-fuchsia-800'
                                        : 'text-amber-800'
                                    }`}
                                  >
                                    Sisa: {item.isOverPax ? '-' : ''}
                                    {Math.abs(item.sisaPax).toLocaleString('id-ID')} {itemUnitLower}
                                  </div>
                                )
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              {confirmDeleteId === rekening.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmDelete(rekening.id)}
                                    disabled={isDeletingId === rekening.id}
                                    className="px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                                  >
                                    {isDeletingId === rekening.id ? 'Menghapus...' : 'Ya, Hapus'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 rounded-md border border-slate-300 bg-white text-slate-700 font-semibold"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleStartEdit(rekening)}
                                    aria-label={`Edit kode rekening ${rekening.kodeRekening}`}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={inUse}
                                    onClick={() => setConfirmDeleteId(rekening.id)}
                                    aria-label={`Hapus kode rekening ${rekening.kodeRekening}`}
                                    title={
                                      inUse
                                        ? `Tidak dapat dihapus karena masih digunakan oleh ${item.jumlahPaket} kegiatan`
                                        : 'Hapus Kode Rekening'
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed text-rose-600 font-semibold"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Hapus</span>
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
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
