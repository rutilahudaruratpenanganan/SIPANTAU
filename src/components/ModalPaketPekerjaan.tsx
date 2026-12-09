import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BriefcaseBusiness,
  Check,
  Gift,
  Landmark,
  Plus,
  RotateCcw,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  JenisPelaksanaan,
  KategoriBelanjaKhusus,
  KategoriBelanjaStored,
  MekanismePencairan,
  PaketMaminPemakaianItem,
  PaketPekerjaan,
  Personel,
  RekeningAnggaran,
  RekeningMaminItem,
  SkemaKontrak,
  SkemaPembayaran,
  StatusPencairan,
  StatusTahapPekerjaan,
  SubKegiatanMaster,
  TahapPekerjaan,
  TerminPekerjaan,
} from '../types';
import {
  PaketPekerjaanMutationPayload,
  RekeningAnggaranMutationPayload,
} from '../services/firestoreService';
import {
  JENIS_PELAKSANAAN_LIST,
  MAX_DURASI_HARI_KERJA,
  MAX_HARGA_PER_PAX,
  MAX_JUMLAH_PAX,
  MAX_MAMIN_RINCIAN,
  MAX_PPN_PERSEN,
  MAX_TAHUN_ANGGARAN,
  MAX_TERMIN_PEKERJAAN,
  MEKANISME_PENCAIRAN_LIST,
  MIN_TAHUN_ANGGARAN,
  SATUAN_MAMIN_ONLY_PRESETS,
  SATUAN_SUVENIR_PRESETS,
  SKEMA_KONTRAK_LIST,
  SKEMA_PEMBAYARAN_LIST,
  STATUS_PENCAIRAN_LIST,
  addCalendarDaysIso,
  buildDefaultTerminPencairan,
  buildRekeningUniqueKey,
  buildTemplateTahapan,
  computeItemSubtotalWithPpn,
  computeRekeningMaminTotals,
  createMaminRincianId,
  createTahapId,
  createTerminId,
  filterRekeningByTahun,
  formatRupiah,
  formatTanggalDdMmYyyy,
  formatTanggalDisplay,
  getKodeRekeningKategoriAuto,
  getPaketDurasiHariKerja,
  getPaketKategoriBelanja,
  getPaketTahunAnggaran,
  getRekeningKategoriBelanja,
  getTodayLocalIso,
  groupRekeningSummariesBySubKegiatan,
  matchPaketItemToRekeningItem,
  normalizeMaminPemakaian,
  normalizeMaminRincian,
  normalizeTahapanOrder,
  normalizeTerminOrder,
  parseRupiahInput,
  resolvePaketPaguInfo,
  resolvePaketTanggalSelesai,
  resolveStatusPencairanFromTermin,
  summarizeMakananMinuman,
  summarizeRekeningAnggaran,
  summarizeTerminPencairan,
  validatePaketPekerjaanInput,
  validateRekeningAnggaranInput,
} from '../utils/pekerjaanLogic';

type KategoriOverrideMode = 'auto' | 'mamin' | 'souvenir' | 'off';

import {
  TahunAnggaranFilter,
  getDefaultInputDateForTahun,
} from '../utils/tahunAnggaranLogic';

interface ModalPaketPekerjaanProps {
  isOpen: boolean;
  onClose: () => void;
  initialPaket: PaketPekerjaan | null;
  defaultTahunAnggaran?: TahunAnggaranFilter;
  personelList: Personel[];
  rekeningList: RekeningAnggaran[];
  paketList?: PaketPekerjaan[];
  subKegiatanList?: SubKegiatanMaster[];
  onCreateRekening?: (
    payload: RekeningAnggaranMutationPayload
  ) => Promise<RekeningAnggaran>;
  onSave: (payload: PaketPekerjaanMutationPayload, editingId?: string) => Promise<void>;
  onDeletePaket?: (paketId: string) => Promise<void>;
}

export const ModalPaketPekerjaan: React.FC<ModalPaketPekerjaanProps> = ({
  isOpen,
  onClose,
  initialPaket,
  defaultTahunAnggaran = 'all',
  personelList,
  rekeningList,
  paketList = [],
  subKegiatanList = [],
  onCreateRekening,
  onSave,
  onDeletePaket,
}) => {
  const isEditing = Boolean(initialPaket);

  const [namaKegiatan, setNamaKegiatan] = useState('');
  const [subKegiatan, setSubKegiatan] = useState('');
  const [pekerjaan, setPekerjaan] = useState('');
  const [jenisPelaksanaan, setJenisPelaksanaan] = useState<JenisPelaksanaan>('Perorangan');
  const [skemaKontrak, setSkemaKontrak] = useState<SkemaKontrak | ''>('');
  const [tahunAnggaranText, setTahunAnggaranText] = useState<string>(() =>
    String(new Date().getFullYear())
  );
  const [nilaiAnggaran, setNilaiAnggaran] = useState<number>(0);
  const [nilaiAnggaranText, setNilaiAnggaranText] = useState<string>('');
  const [hps, setHps] = useState<number | undefined>(undefined);
  const [hpsText, setHpsText] = useState<string>('');
  const [nilaiKontrak, setNilaiKontrak] = useState<number | undefined>(undefined);
  const [nilaiKontrakText, setNilaiKontrakText] = useState<string>('');
  const [hasManualKontrakEdit, setHasManualKontrakEdit] = useState<boolean>(false);
  const [maminOverride, setMaminOverride] = useState<KategoriOverrideMode>('auto');
  const [maminPemakaian, setMaminPemakaian] = useState<PaketMaminPemakaianItem[]>([]);
  const [jumlahPax, setJumlahPax] = useState<number | undefined>(undefined);
  const [jumlahPaxText, setJumlahPaxText] = useState<string>('');
  const [hargaPerPax, setHargaPerPax] = useState<number | undefined>(undefined);
  const [hargaPerPaxText, setHargaPerPaxText] = useState<string>('');
  const [hargaRealisasi, setHargaRealisasi] = useState<number | undefined>(undefined);
  const [hargaRealisasiText, setHargaRealisasiText] = useState<string>('');
  const [tanggalMulai, setTanggalMulai] = useState(getTodayLocalIso());
  const [durasiHariText, setDurasiHariText] = useState('30');
  const [skemaPembayaran, setSkemaPembayaran] = useState<SkemaPembayaran>('Sekaligus');
  const [terminPencairan, setTerminPencairan] = useState<TerminPekerjaan[]>([]);
  const [statusPencairan, setStatusPencairan] = useState<StatusPencairan>('Belum');
  const [tanggalPencairan, setTanggalPencairan] = useState<string>('');
  const [mekanismePencairan, setMekanismePencairan] = useState<MekanismePencairan | ''>('');
  const [kodeRup, setKodeRup] = useState('');
  const [nomorKontrak, setNomorKontrak] = useState('');
  const [penyedia, setPenyedia] = useState('');
  const [picNama, setPicNama] = useState('');
  const [catatan, setCatatan] = useState('');
  const [tahapan, setTahapan] = useState<TahapPekerjaan[]>(() =>
    buildTemplateTahapan('Perorangan')
  );
  const [hasCustomWorkflowEdit, setHasCustomWorkflowEdit] = useState(false);

  const [selectedRekeningId, setSelectedRekeningId] = useState<string>('');
  const [showInlineNewRekening, setShowInlineNewRekening] = useState(false);
  const [newRekKode, setNewRekKode] = useState('');
  const [newRekUraian, setNewRekUraian] = useState('');
  const [newRekSubKegiatan, setNewRekSubKegiatan] = useState('');
  const [newRekTahunText, setNewRekTahunText] = useState<string>(() =>
    String(new Date().getFullYear())
  );
  const [newRekPagu, setNewRekPagu] = useState<number>(0);
  const [newRekPaguText, setNewRekPaguText] = useState('');
  const [newRekHasManualPaguEdit, setNewRekHasManualPaguEdit] = useState(false);
  const [newRekMaminOverride, setNewRekMaminOverride] = useState<KategoriOverrideMode>('auto');
  const [newRekMaminRincian, setNewRekMaminRincian] = useState<RekeningMaminItem[]>([]);
  const [newRekJumlahPax, setNewRekJumlahPax] = useState<number | undefined>(undefined);
  const [newRekJumlahPaxText, setNewRekJumlahPaxText] = useState('');
  const [newRekHargaPerPax, setNewRekHargaPerPax] = useState<number | undefined>(undefined);
  const [newRekHargaPerPaxText, setNewRekHargaPerPaxText] = useState('');
  const [inlineRekError, setInlineRekError] = useState('');
  const [isCreatingRek, setIsCreatingRek] = useState(false);
  const [justCreatedRekening, setJustCreatedRekening] = useState<RekeningAnggaran | null>(null);

  const [errorMessage, setErrorMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const mergeRekeningRincianIntoPemakaian = (
    masterItems: RekeningMaminItem[] = [],
    currentItems: PaketMaminPemakaianItem[] = []
  ): PaketMaminPemakaianItem[] => {
    const cleanMaster = normalizeMaminRincian(masterItems).filter(
      (r) => r.uraian !== ''
    );
    const cleanCurrent = normalizeMaminPemakaian(currentItems);
    if (cleanMaster.length === 0) {
      return cleanCurrent;
    }
    const usedCurrentIds = new Set<string>();
    const mergedFromMaster: PaketMaminPemakaianItem[] = cleanMaster.map((m, idx) => {
      const matched = cleanCurrent.find(
        (cur) => !usedCurrentIds.has(cur.id) && matchPaketItemToRekeningItem(m, cur)
      );
      if (matched) {
        usedCurrentIds.add(matched.id);
        return {
          ...matched,
          rekeningRincianId: m.id,
          uraian: m.uraian,
          ...(m.spesifikasi ? { spesifikasi: m.spesifikasi } : {}),
          satuan: m.satuan,
          ...(matched.hargaSatuan !== undefined
            ? { hargaSatuan: matched.hargaSatuan }
            : m.hargaSatuan !== undefined
            ? { hargaSatuan: m.hargaSatuan }
            : {}),
          ...(matched.ppnPersen !== undefined
            ? { ppnPersen: matched.ppnPersen }
            : m.ppnPersen !== undefined
            ? { ppnPersen: m.ppnPersen }
            : {}),
        };
      }
      return {
        id: `pktmamin-${Date.now()}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
        rekeningRincianId: m.id,
        uraian: m.uraian,
        ...(m.spesifikasi ? { spesifikasi: m.spesifikasi } : {}),
        volume: 0,
        satuan: m.satuan,
        ...(m.hargaSatuan !== undefined ? { hargaSatuan: m.hargaSatuan } : {}),
        ...(m.ppnPersen !== undefined ? { ppnPersen: m.ppnPersen } : {}),
      };
    });
    const extraCustom = cleanCurrent.filter(
      (cur) => !usedCurrentIds.has(cur.id) && (cur.volume > 0 || !cur.rekeningRincianId)
    );
    return [...mergedFromMaster, ...extraCustom];
  };

  useEffect(() => {
    if (!isOpen) return;

    if (initialPaket) {
      const initSkemaBayar: SkemaPembayaran =
        initialPaket.skemaPembayaran === 'Termin' ||
        (Array.isArray(initialPaket.terminPencairan) && initialPaket.terminPencairan.length > 0)
          ? 'Termin'
          : 'Sekaligus';
      setNamaKegiatan(initialPaket.namaKegiatan);
      setSubKegiatan(initialPaket.subKegiatan);
      setPekerjaan(initialPaket.pekerjaan || '');
      setJenisPelaksanaan(initialPaket.jenisPelaksanaan);
      setSkemaKontrak(initialPaket.skemaKontrak || '');
      const matchedRek = resolvePaketPaguInfo(initialPaket, rekeningList).rekening;
      setSelectedRekeningId(matchedRek ? matchedRek.id : '');
      const effectiveTa = matchedRek
        ? matchedRek.tahunAnggaran
        : getPaketTahunAnggaran(initialPaket);
      const effectivePagu = matchedRek
        ? matchedRek.paguAnggaran
        : initialPaket.nilaiAnggaran || 0;
      setTahunAnggaranText(String(effectiveTa));
      setNilaiAnggaran(effectivePagu);
      setNilaiAnggaranText(
        effectivePagu > 0 ? effectivePagu.toLocaleString('id-ID') : '0'
      );
      setHps(initialPaket.hps);
      setHpsText(
        typeof initialPaket.hps === 'number'
          ? initialPaket.hps.toLocaleString('id-ID')
          : ''
      );
      setNilaiKontrak(initialPaket.nilaiKontrak);
      setNilaiKontrakText(
        typeof initialPaket.nilaiKontrak === 'number'
          ? initialPaket.nilaiKontrak.toLocaleString('id-ID')
          : ''
      );
      setHasManualKontrakEdit(typeof initialPaket.nilaiKontrak === 'number');
      const existingPemakaian = normalizeMaminPemakaian(initialPaket.maminPemakaian);
      const hasMaminNumeric =
        typeof initialPaket.jumlahPax === 'number' ||
        typeof initialPaket.hargaPerPax === 'number' ||
        typeof initialPaket.hargaRealisasi === 'number' ||
        existingPemakaian.length > 0;
      if (initialPaket.isMakananMinuman === false) {
        setMaminOverride('off');
      } else if (
        initialPaket.kategoriBelanja === 'souvenir' ||
        initialPaket.kategoriBelanja === 'mamin'
      ) {
        setMaminOverride(initialPaket.kategoriBelanja);
      } else if (initialPaket.isMakananMinuman === true || hasMaminNumeric) {
        const resolvedKat = getPaketKategoriBelanja(initialPaket, matchedRek);
        setMaminOverride(resolvedKat === 'souvenir' ? 'souvenir' : 'mamin');
      } else {
        setMaminOverride('auto');
      }
      setMaminPemakaian(
        matchedRek?.maminRincian && matchedRek.maminRincian.length > 0
          ? mergeRekeningRincianIntoPemakaian(matchedRek.maminRincian, existingPemakaian)
          : existingPemakaian
      );
      setJumlahPax(initialPaket.jumlahPax);
      setJumlahPaxText(
        typeof initialPaket.jumlahPax === 'number'
          ? initialPaket.jumlahPax.toLocaleString('id-ID')
          : ''
      );
      setHargaPerPax(initialPaket.hargaPerPax);
      setHargaPerPaxText(
        typeof initialPaket.hargaPerPax === 'number'
          ? initialPaket.hargaPerPax.toLocaleString('id-ID')
          : ''
      );
      setHargaRealisasi(initialPaket.hargaRealisasi);
      setHargaRealisasiText(
        typeof initialPaket.hargaRealisasi === 'number'
          ? initialPaket.hargaRealisasi.toLocaleString('id-ID')
          : ''
      );
      setTanggalMulai(initialPaket.tanggalMulai || getTodayLocalIso());
      setDurasiHariText(String(getPaketDurasiHariKerja(initialPaket)));
      setSkemaPembayaran(initSkemaBayar);
      setTerminPencairan(
        initSkemaBayar === 'Termin'
          ? normalizeTerminOrder(
              initialPaket.terminPencairan && initialPaket.terminPencairan.length > 0
                ? initialPaket.terminPencairan
                : buildDefaultTerminPencairan()
            )
          : []
      );
      setStatusPencairan(initialPaket.statusPencairan || 'Belum');
      setTanggalPencairan(initialPaket.tanggalPencairan || '');
      setMekanismePencairan(initialPaket.mekanismePencairan || '');
      setKodeRup(initialPaket.kodeRup || '');
      setNomorKontrak(initialPaket.nomorKontrak || '');
      setPenyedia(initialPaket.penyedia || '');
      setPicNama(initialPaket.picNama || '');
      setCatatan(initialPaket.catatan || '');
      setTahapan(
        initialPaket.tahapan.length > 0
          ? initialPaket.tahapan.map((t, i) => ({ ...t, urutan: i + 1 }))
          : buildTemplateTahapan(initialPaket.jenisPelaksanaan)
      );
      setHasCustomWorkflowEdit(true);
    } else {
      const today = getTodayLocalIso();
      const targetTaStr =
        typeof defaultTahunAnggaran === 'number'
          ? String(defaultTahunAnggaran)
          : today.slice(0, 4);
      const defStartDate = getDefaultInputDateForTahun(defaultTahunAnggaran, today);
      setSelectedRekeningId('');
      setNamaKegiatan('');
      setSubKegiatan('');
      setPekerjaan('');
      setJenisPelaksanaan('Perorangan');
      setSkemaKontrak('');
      setTahunAnggaranText(targetTaStr);
      setNilaiAnggaran(0);
      setNilaiAnggaranText('');
      setHps(undefined);
      setHpsText('');
      setNilaiKontrak(undefined);
      setNilaiKontrakText('');
      setHasManualKontrakEdit(false);
      setMaminOverride('auto');
      setMaminPemakaian([]);
      setJumlahPax(undefined);
      setJumlahPaxText('');
      setHargaPerPax(undefined);
      setHargaPerPaxText('');
      setHargaRealisasi(undefined);
      setHargaRealisasiText('');
      setTanggalMulai(defStartDate);
      setDurasiHariText('30');
      setSkemaPembayaran('Sekaligus');
      setTerminPencairan([]);
      setStatusPencairan('Belum');
      setTanggalPencairan('');
      setMekanismePencairan('');
      setKodeRup('');
      setNomorKontrak('');
      setPenyedia('');
      setPicNama('');
      setCatatan('');
      setTahapan(buildTemplateTahapan('Perorangan'));
      setHasCustomWorkflowEdit(false);
    }
    setShowInlineNewRekening(false);
    setNewRekKode('');
    setNewRekUraian('');
    setNewRekTahunText(
      typeof defaultTahunAnggaran === 'number'
        ? String(defaultTahunAnggaran)
        : String(new Date().getFullYear())
    );
    setNewRekPagu(0);
    setNewRekPaguText('');
    setNewRekHasManualPaguEdit(false);
    setNewRekMaminOverride('auto');
    setNewRekMaminRincian([]);
    setNewRekJumlahPax(undefined);
    setNewRekJumlahPaxText('');
    setNewRekHargaPerPax(undefined);
    setNewRekHargaPerPaxText('');
    setInlineRekError('');
    setIsCreatingRek(false);
    setJustCreatedRekening(null);
    setErrorMessage('');
    setIsSaving(false);
    setConfirmDelete(false);
    setIsDeleting(false);
  }, [isOpen, initialPaket, defaultTahunAnggaran]);

  const effectiveRekeningList = useMemo(
    () =>
      justCreatedRekening && !rekeningList.some((r) => r.id === justCreatedRekening.id)
        ? [justCreatedRekening, ...rekeningList]
        : rekeningList,
    [rekeningList, justCreatedRekening]
  );

  const selectedRekening = useMemo(
    () => effectiveRekeningList.find((r) => r.id === selectedRekeningId) || null,
    [effectiveRekeningList, selectedRekeningId]
  );

  const trimmedTahunState = tahunAnggaranText.trim();
  const parsedTahunState = trimmedTahunState === '' ? NaN : Number(trimmedTahunState);
  const activeTahunFilter =
    Number.isInteger(parsedTahunState) &&
    parsedTahunState >= MIN_TAHUN_ANGGARAN &&
    parsedTahunState <= MAX_TAHUN_ANGGARAN
      ? parsedTahunState
      : undefined;

  const rekeningForActiveTa = useMemo(() => {
    const scoped = activeTahunFilter
      ? filterRekeningByTahun(effectiveRekeningList, activeTahunFilter)
      : effectiveRekeningList;
    if (
      selectedRekening &&
      !scoped.some((r) => r.id === selectedRekening.id)
    ) {
      return [selectedRekening, ...scoped];
    }
    return scoped;
  }, [effectiveRekeningList, activeTahunFilter, selectedRekening]);

  const copySourceRekeningOptions = useMemo(() => {
    const targetYr = Number(newRekTahunText.trim());
    const targetKeys = new Set(
      Number.isInteger(targetYr)
        ? effectiveRekeningList
            .filter((r) => r.tahunAnggaran === targetYr)
            .map((r) => buildRekeningUniqueKey(targetYr, r.kodeRekening))
        : []
    );
    return [...effectiveRekeningList]
      .filter(
        (r) =>
          !Number.isInteger(targetYr) ||
          !targetKeys.has(buildRekeningUniqueKey(targetYr, r.kodeRekening))
      )
      .sort((a, b) => {
        if (b.tahunAnggaran !== a.tahunAnggaran) return b.tahunAnggaran - a.tahunAnggaran;
        return a.kodeRekening.localeCompare(b.kodeRekening, 'id-ID');
      });
  }, [effectiveRekeningList, newRekTahunText]);

  const rekeningSummariesMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof summarizeRekeningAnggaran>[number]>();
    for (const s of summarizeRekeningAnggaran(
      effectiveRekeningList,
      paketList,
      getTodayLocalIso(),
      subKegiatanList
    )) {
      map.set(s.rekening.id, s);
    }
    return map;
  }, [effectiveRekeningList, paketList, subKegiatanList]);

  const groupedRekeningForActiveTa = useMemo(() => {
    const summaries = rekeningForActiveTa
      .map((rek) => rekeningSummariesMap.get(rek.id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
    return groupRekeningSummariesBySubKegiatan(summaries);
  }, [rekeningForActiveTa, rekeningSummariesMap]);

  const groupedCopySourceRekening = useMemo(() => {
    const summaries = copySourceRekeningOptions
      .map((rek) => rekeningSummariesMap.get(rek.id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
    return groupRekeningSummariesBySubKegiatan(summaries);
  }, [copySourceRekeningOptions, rekeningSummariesMap]);

  const subKegiatanSuggestions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const s of subKegiatanList) {
      const clean = (s.nama || '').trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.set(clean.toLowerCase(), clean);
      }
    }
    for (const r of effectiveRekeningList) {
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
  }, [subKegiatanList, effectiveRekeningList, paketList]);

  const sharedRekeningUsage = useMemo(() => {
    if (!selectedRekening) return null;
    const otherPackets = paketList.filter(
      (p) =>
        p.id !== initialPaket?.id &&
        resolvePaketPaguInfo(p, effectiveRekeningList).rekening?.id === selectedRekening.id
    );
    const otherKontrakTotal = otherPackets.reduce(
      (sum, p) => sum + (typeof p.nilaiKontrak === 'number' ? p.nilaiKontrak : 0),
      0
    );
    const currentKontrak = typeof nilaiKontrak === 'number' ? nilaiKontrak : 0;
    const totalKontrak = otherKontrakTotal + currentKontrak;
    const sisaPagu = selectedRekening.paguAnggaran - totalKontrak;

    const masterItems = normalizeMaminRincian(selectedRekening.maminRincian).filter(
      (r) => r.uraian !== '' && r.volume > 0
    );
    const otherItemVolMap = new Map<string, number>();
    for (const m of masterItems) {
      otherItemVolMap.set(m.id, 0);
    }

    let otherPaxTotal = 0;
    for (const p of otherPackets) {
      const pktItems = normalizeMaminPemakaian(p.maminPemakaian).filter((mi) => mi.volume > 0);
      if (pktItems.length > 0) {
        for (const mi of pktItems) {
          otherPaxTotal += mi.volume;
          const matchedMaster = masterItems.find((m) => matchPaketItemToRekeningItem(m, mi));
          if (matchedMaster) {
            otherItemVolMap.set(
              matchedMaster.id,
              (otherItemVolMap.get(matchedMaster.id) || 0) + mi.volume
            );
          }
        }
      } else if (
        typeof p.jumlahPax === 'number' &&
        Number.isFinite(p.jumlahPax) &&
        p.jumlahPax > 0
      ) {
        const rounded = Math.round(p.jumlahPax);
        otherPaxTotal += rounded;
        if (masterItems.length === 1) {
          otherItemVolMap.set(
            masterItems[0].id,
            (otherItemVolMap.get(masterItems[0].id) || 0) + rounded
          );
        }
      }
    }

    const activeFormItems = maminPemakaian.filter((mi) => mi.volume > 0);
    const rincianItemUsage = masterItems.map((m) => {
      const dipakaiLain = otherItemVolMap.get(m.id) || 0;
      const matchedCurrent = activeFormItems.find((ci) => matchPaketItemToRekeningItem(m, ci));
      const dipakaiSekarang = matchedCurrent ? matchedCurrent.volume : 0;
      const totalDipakai = dipakaiLain + dipakaiSekarang;
      const sisaSebelumIni = m.volume - dipakaiLain;
      const sisaSetelahIni = m.volume - totalDipakai;
      return {
        item: m,
        kuotaAwal: m.volume,
        dipakaiLain,
        sisaSebelumIni,
        dipakaiSekarang,
        totalDipakai,
        sisaSetelahIni,
        isOverQuota: totalDipakai > m.volume,
      };
    });
    const hasOverItemQuota = rincianItemUsage.some((u) => u.isOverQuota);

    const masterTotals = computeRekeningMaminTotals(masterItems);
    const kuotaPaxRekening =
      masterTotals.totalVolume > 0
        ? masterTotals.totalVolume
        : typeof selectedRekening.jumlahPax === 'number' &&
          Number.isFinite(selectedRekening.jumlahPax) &&
          selectedRekening.jumlahPax > 0
        ? Math.round(selectedRekening.jumlahPax)
        : undefined;
    const currentPax =
      activeFormItems.length > 0
        ? computeRekeningMaminTotals(activeFormItems).totalVolume
        : typeof jumlahPax === 'number' && Number.isFinite(jumlahPax) && jumlahPax > 0
        ? Math.round(jumlahPax)
        : 0;
    const totalPaxUsed = otherPaxTotal + currentPax;
    const sisaPaxSebelumIni =
      kuotaPaxRekening !== undefined ? kuotaPaxRekening - otherPaxTotal : undefined;
    const sisaPaxRekening =
      kuotaPaxRekening !== undefined ? kuotaPaxRekening - totalPaxUsed : undefined;

    return {
      otherCount: otherPackets.length,
      otherKontrakTotal,
      totalKontrak,
      sisaPagu,
      isOverBudget: totalKontrak > selectedRekening.paguAnggaran,
      otherPaxTotal,
      totalPaxUsed,
      kuotaPaxRekening,
      sisaPaxSebelumIni,
      sisaPaxRekening,
      rincianItemUsage,
      hasOverItemQuota,
      isOverPax:
        (kuotaPaxRekening !== undefined && totalPaxUsed > kuotaPaxRekening) ||
        hasOverItemQuota,
    };
  }, [
    selectedRekening,
    paketList,
    effectiveRekeningList,
    initialPaket?.id,
    nilaiKontrak,
    jumlahPax,
    maminPemakaian,
  ]);

  const autoKategori = useMemo<KategoriBelanjaKhusus>(() => {
    if (selectedRekening) {
      const rekKat = getRekeningKategoriBelanja(selectedRekening);
      if (rekKat !== 'reguler') return rekKat;
    }
    return getKodeRekeningKategoriAuto(undefined, namaKegiatan, subKegiatan, pekerjaan);
  }, [selectedRekening, namaKegiatan, subKegiatan, pekerjaan]);

  const effectiveKategori: KategoriBelanjaKhusus =
    maminOverride === 'mamin'
      ? 'mamin'
      : maminOverride === 'souvenir'
      ? 'souvenir'
      : maminOverride === 'off'
      ? 'reguler'
      : autoKategori;

  const effectiveIsMamin = effectiveKategori !== 'reguler';
  const isPaketMamin = effectiveKategori === 'mamin';
  const isPaketSuvenir = effectiveKategori === 'souvenir';
  const storedPaketKategoriBelanja: KategoriBelanjaStored | undefined =
    effectiveKategori === 'reguler' ? undefined : effectiveKategori;

  const autoNewRekKategori = useMemo(
    () => getKodeRekeningKategoriAuto(newRekKode, newRekUraian),
    [newRekKode, newRekUraian]
  );

  const effectiveNewRekKategori: KategoriBelanjaKhusus =
    newRekMaminOverride === 'mamin'
      ? 'mamin'
      : newRekMaminOverride === 'souvenir'
      ? 'souvenir'
      : newRekMaminOverride === 'off'
      ? 'reguler'
      : autoNewRekKategori;

  const effectiveNewRekIsMamin = effectiveNewRekKategori !== 'reguler';
  const isNewRekMamin = effectiveNewRekKategori === 'mamin';
  const isNewRekSuvenir = effectiveNewRekKategori === 'souvenir';
  const storedNewRekKategoriBelanja: KategoriBelanjaStored | undefined =
    effectiveNewRekKategori === 'reguler' ? undefined : effectiveNewRekKategori;

  const newRekMaminTotals = useMemo(
    () => computeRekeningMaminTotals(newRekMaminRincian),
    [newRekMaminRincian]
  );

  const newRekEstimasiPaguMamin = useMemo(() => {
    if (!effectiveNewRekIsMamin) return undefined;
    if (newRekMaminRincian.length > 0) {
      return newRekMaminTotals.hasPricedItem ? newRekMaminTotals.estimasiPagu : undefined;
    }
    if (
      typeof newRekJumlahPax !== 'number' ||
      newRekJumlahPax < 1 ||
      typeof newRekHargaPerPax !== 'number' ||
      newRekHargaPerPax < 0
    ) {
      return undefined;
    }
    return Math.min(1_000_000_000_000, Math.round(newRekJumlahPax * newRekHargaPerPax));
  }, [
    effectiveNewRekIsMamin,
    newRekMaminRincian.length,
    newRekMaminTotals,
    newRekJumlahPax,
    newRekHargaPerPax,
  ]);

  useEffect(() => {
    if (!isOpen || !showInlineNewRekening || !effectiveNewRekIsMamin) return;
    if (
      newRekMaminRincian.length === 0 &&
      newRekJumlahPax === undefined &&
      newRekHargaPerPax === undefined
    ) {
      setNewRekMaminRincian([
        {
          id: createMaminRincianId(1),
          uraian: '',
          spesifikasi: '',
          volume: 0,
          satuan: isNewRekSuvenir ? 'Buah' : 'Pax',
        },
      ]);
      return;
    }
    if (
      newRekMaminRincian.length === 1 &&
      !newRekMaminRincian[0].uraian.trim() &&
      newRekMaminRincian[0].volume === 0 &&
      newRekMaminRincian[0].hargaSatuan === undefined
    ) {
      if (isNewRekSuvenir && newRekMaminRincian[0].satuan === 'Pax') {
        setNewRekMaminRincian([{ ...newRekMaminRincian[0], satuan: 'Buah' }]);
      } else if (isNewRekMamin && newRekMaminRincian[0].satuan === 'Buah') {
        setNewRekMaminRincian([{ ...newRekMaminRincian[0], satuan: 'Pax' }]);
      }
    }
  }, [
    isOpen,
    showInlineNewRekening,
    effectiveNewRekIsMamin,
    isNewRekSuvenir,
    isNewRekMamin,
    newRekMaminRincian,
    newRekJumlahPax,
    newRekHargaPerPax,
  ]);

  useEffect(() => {
    if (!isOpen || !showInlineNewRekening || !effectiveNewRekIsMamin || newRekHasManualPaguEdit) {
      return;
    }
    if (newRekEstimasiPaguMamin !== undefined && newRekEstimasiPaguMamin > 0) {
      setNewRekPagu(newRekEstimasiPaguMamin);
      setNewRekPaguText(newRekEstimasiPaguMamin.toLocaleString('id-ID'));
    }
  }, [
    isOpen,
    showInlineNewRekening,
    effectiveNewRekIsMamin,
    newRekHasManualPaguEdit,
    newRekEstimasiPaguMamin,
  ]);

  const hasMasterRincian = Boolean(
    selectedRekening?.maminRincian && selectedRekening.maminRincian.length > 0
  );
  const showMultiRowMaminTable = effectiveIsMamin && (hasMasterRincian || maminPemakaian.length > 0);
  const activeMaminRowsForSummary = useMemo(
    () =>
      maminPemakaian.filter((row) => row.volume > 0),
    [maminPemakaian]
  );

  const maminSummary = useMemo(
    () =>
      summarizeMakananMinuman({
        isMakananMinuman: effectiveIsMamin,
        kategoriBelanja: storedPaketKategoriBelanja,
        jumlahPax: showMultiRowMaminTable ? undefined : jumlahPax,
        hargaPerPax: showMultiRowMaminTable ? undefined : hargaPerPax,
        hargaRealisasi: showMultiRowMaminTable ? undefined : hargaRealisasi,
        maminPemakaian: showMultiRowMaminTable ? activeMaminRowsForSummary : undefined,
        kodeRekening: selectedRekening?.kodeRekening,
        namaRekening: selectedRekening?.uraian,
        namaKegiatan,
        subKegiatan,
        pekerjaan,
      }),
    [
      effectiveIsMamin,
      storedPaketKategoriBelanja,
      showMultiRowMaminTable,
      activeMaminRowsForSummary,
      jumlahPax,
      hargaPerPax,
      hargaRealisasi,
      selectedRekening,
      namaKegiatan,
      subKegiatan,
      pekerjaan,
    ]
  );

  // Auto-open multi-row Mamin/Souvenir table when active without legacy pax values (including Edit on legacy Souvenir)
  useEffect(() => {
    if (
      !isOpen ||
      !effectiveIsMamin ||
      hasMasterRincian ||
      jumlahPax !== undefined ||
      hargaPerPax !== undefined ||
      hargaRealisasi !== undefined
    ) {
      return;
    }
    if (maminPemakaian.length === 0) {
      setMaminPemakaian([
        {
          id: `pktmamin-${Date.now()}-1`,
          uraian: '',
          spesifikasi: '',
          volume: 0,
          satuan: isPaketSuvenir ? 'Buah' : 'Pax',
        },
      ]);
      return;
    }
    if (
      maminPemakaian.length === 1 &&
      !maminPemakaian[0].rekeningRincianId &&
      !maminPemakaian[0].uraian.trim() &&
      maminPemakaian[0].volume === 0 &&
      maminPemakaian[0].hargaSatuan === undefined
    ) {
      if (isPaketSuvenir && maminPemakaian[0].satuan === 'Pax') {
        setMaminPemakaian([{ ...maminPemakaian[0], satuan: 'Buah' }]);
      } else if (isPaketMamin && maminPemakaian[0].satuan === 'Buah') {
        setMaminPemakaian([{ ...maminPemakaian[0], satuan: 'Pax' }]);
      }
    }
  }, [
    isOpen,
    effectiveIsMamin,
    hasMasterRincian,
    isPaketSuvenir,
    isPaketMamin,
    maminPemakaian,
    jumlahPax,
    hargaPerPax,
    hargaRealisasi,
  ]);

  useEffect(() => {
    if (!isOpen || !effectiveIsMamin || hasManualKontrakEdit) return;
    const syncedValue =
      typeof maminSummary.hargaRealisasi === 'number'
        ? maminSummary.hargaRealisasi
        : typeof maminSummary.estimasiTotal === 'number' && maminSummary.estimasiTotal > 0
        ? maminSummary.estimasiTotal
        : undefined;
    if (syncedValue !== undefined) {
      setNilaiKontrak(syncedValue);
      setNilaiKontrakText(syncedValue.toLocaleString('id-ID'));
    } else {
      setNilaiKontrak(undefined);
      setNilaiKontrakText('');
    }
  }, [
    isOpen,
    effectiveIsMamin,
    hasManualKontrakEdit,
    maminSummary.hargaRealisasi,
    maminSummary.estimasiTotal,
  ]);

  if (!isOpen) return null;

  const isLegacyUnlinkedEdit = Boolean(
    isEditing && initialPaket && !initialPaket.rekeningId && !selectedRekening
  );

  const handleTahunAnggaranChange = (nextRaw: string) => {
    setTahunAnggaranText(nextRaw);
    const parsed = Number(nextRaw.trim());
    if (
      selectedRekening &&
      Number.isInteger(parsed) &&
      parsed !== selectedRekening.tahunAnggaran
    ) {
      setSelectedRekeningId('');
      if (isEditing && initialPaket && !initialPaket.rekeningId) {
        const legacyPagu = initialPaket.nilaiAnggaran || 0;
        setNilaiAnggaran(legacyPagu);
        setNilaiAnggaranText(legacyPagu > 0 ? legacyPagu.toLocaleString('id-ID') : '0');
      } else {
        setNilaiAnggaran(0);
        setNilaiAnggaranText('');
      }
    }
    if (showInlineNewRekening && nextRaw.trim()) {
      setNewRekTahunText(nextRaw.trim());
    }
  };

  const handleSelectRekening = (nextId: string) => {
    if (nextId === selectedRekeningId) return;
    setSelectedRekeningId(nextId);
    setMaminOverride('auto');
    setHasManualKontrakEdit(false);

    if (!nextId) {
      if (isEditing && initialPaket && !initialPaket.rekeningId) {
        const legacyPagu = initialPaket.nilaiAnggaran || 0;
        setNilaiAnggaran(legacyPagu);
        setNilaiAnggaranText(legacyPagu > 0 ? legacyPagu.toLocaleString('id-ID') : '0');
      } else {
        setNilaiAnggaran(0);
        setNilaiAnggaranText('');
      }
      setMaminPemakaian([]);
      setJumlahPax(undefined);
      setJumlahPaxText('');
      setHargaPerPax(undefined);
      setHargaPerPaxText('');
      setHargaRealisasi(undefined);
      setHargaRealisasiText('');
      return;
    }

    const found = effectiveRekeningList.find((r) => r.id === nextId);
    if (found) {
      setNilaiAnggaran(found.paguAnggaran);
      setNilaiAnggaranText(found.paguAnggaran.toLocaleString('id-ID'));
      setTahunAnggaranText(String(found.tahunAnggaran));
      const resolvedSub =
        found.subKegiatan?.trim() || rekeningSummariesMap.get(found.id)?.subKegiatan || '';
      if (resolvedSub && !subKegiatan.trim()) {
        setSubKegiatan(resolvedSub);
      }

      const isReturningToInitialRek = Boolean(
        isEditing && initialPaket && initialPaket.rekeningId === found.id
      );
      if (isReturningToInitialRek && initialPaket) {
        const savedPemakaian = normalizeMaminPemakaian(initialPaket.maminPemakaian);
        setMaminPemakaian(
          found.maminRincian && found.maminRincian.length > 0
            ? mergeRekeningRincianIntoPemakaian(found.maminRincian, savedPemakaian)
            : savedPemakaian
        );
        setJumlahPax(initialPaket.jumlahPax);
        setJumlahPaxText(
          typeof initialPaket.jumlahPax === 'number'
            ? initialPaket.jumlahPax.toLocaleString('id-ID')
            : ''
        );
        setHargaPerPax(initialPaket.hargaPerPax ?? found.hargaPerPax);
        setHargaPerPaxText(
          typeof (initialPaket.hargaPerPax ?? found.hargaPerPax) === 'number'
            ? (initialPaket.hargaPerPax ?? found.hargaPerPax)!.toLocaleString('id-ID')
            : ''
        );
        setHargaRealisasi(initialPaket.hargaRealisasi);
        setHargaRealisasiText(
          typeof initialPaket.hargaRealisasi === 'number'
            ? initialPaket.hargaRealisasi.toLocaleString('id-ID')
            : ''
        );
        return;
      }

      if (found.maminRincian && found.maminRincian.length > 0) {
        setMaminPemakaian(mergeRekeningRincianIntoPemakaian(found.maminRincian, []));
      } else {
        setMaminPemakaian([]);
      }
      setJumlahPax(undefined);
      setJumlahPaxText('');
      setHargaRealisasi(undefined);
      setHargaRealisasiText('');
      if (getRekeningKategoriBelanja(found) !== 'reguler' && found.hargaPerPax !== undefined) {
        setHargaPerPax(found.hargaPerPax);
        setHargaPerPaxText(found.hargaPerPax.toLocaleString('id-ID'));
      } else {
        setHargaPerPax(undefined);
        setHargaPerPaxText('');
      }
    }
  };

  const handleInlineCreateRekening = async () => {
    if (!onCreateRekening) return;
    const parsedTa = Number(newRekTahunText.trim());
    const effectiveNewMaminFlag: boolean | undefined = effectiveNewRekIsMamin
      ? true
      : autoNewRekKategori !== 'reguler'
      ? false
      : undefined;
    const preparedNewRincian =
      effectiveNewRekIsMamin && newRekMaminRincian.length > 0
        ? newRekMaminRincian.map((row, idx) => ({
            id: row.id || createMaminRincianId(idx + 1),
            uraian: row.uraian.trim(),
            ...(row.spesifikasi?.trim() ? { spesifikasi: row.spesifikasi.trim() } : {}),
            volume: Math.max(0, Math.round(row.volume || 0)),
            satuan: row.satuan.trim(),
            ...(row.hargaSatuan !== undefined ? { hargaSatuan: row.hargaSatuan } : {}),
            ...(row.ppnPersen !== undefined ? { ppnPersen: row.ppnPersen } : {}),
          }))
        : undefined;
    const derivedNewPax =
      effectiveNewRekIsMamin && preparedNewRincian && preparedNewRincian.length > 0
        ? computeRekeningMaminTotals(preparedNewRincian).totalVolume
        : effectiveNewRekIsMamin
        ? newRekJumlahPax
        : undefined;
    const validationErr = validateRekeningAnggaranInput(
      {
        kodeRekening: newRekKode,
        uraian: newRekUraian,
        subKegiatan: newRekSubKegiatan.trim() || undefined,
        tahunAnggaran: Number.isInteger(parsedTa) ? parsedTa : NaN,
        paguAnggaran: newRekPagu,
        isMakananMinuman: effectiveNewRekIsMamin,
        kategoriBelanja: storedNewRekKategoriBelanja,
        jumlahPax: derivedNewPax,
        hargaPerPax: effectiveNewRekIsMamin ? newRekHargaPerPax : undefined,
        maminRincian: preparedNewRincian,
      },
      effectiveRekeningList
    );
    if (validationErr) {
      setInlineRekError(validationErr);
      return;
    }

    setInlineRekError('');
    setIsCreatingRek(true);
    try {
      const created = await onCreateRekening({
        kodeRekening: newRekKode.trim(),
        uraian: newRekUraian.trim(),
        subKegiatan: newRekSubKegiatan.trim() || undefined,
        tahunAnggaran: parsedTa,
        paguAnggaran: newRekPagu,
        isMakananMinuman: effectiveNewMaminFlag,
        kategoriBelanja: storedNewRekKategoriBelanja,
        jumlahPax: derivedNewPax,
        hargaPerPax: effectiveNewRekIsMamin ? newRekHargaPerPax : undefined,
        maminRincian: preparedNewRincian,
      });
      setJustCreatedRekening(created);
      setSelectedRekeningId(created.id);
      setMaminOverride('auto');
      setHasManualKontrakEdit(false);
      setNilaiAnggaran(created.paguAnggaran);
      setNilaiAnggaranText(created.paguAnggaran.toLocaleString('id-ID'));
      setTahunAnggaranText(String(created.tahunAnggaran));
      if (created.subKegiatan && !subKegiatan.trim()) {
        setSubKegiatan(created.subKegiatan);
      }
      if (created.maminRincian && created.maminRincian.length > 0) {
        setMaminPemakaian(mergeRekeningRincianIntoPemakaian(created.maminRincian, []));
      } else {
        setMaminPemakaian([]);
      }
      setJumlahPax(undefined);
      setJumlahPaxText('');
      setHargaRealisasi(undefined);
      setHargaRealisasiText('');
      if (getRekeningKategoriBelanja(created) !== 'reguler' && created.hargaPerPax !== undefined) {
        setHargaPerPax(created.hargaPerPax);
        setHargaPerPaxText(created.hargaPerPax.toLocaleString('id-ID'));
      } else {
        setHargaPerPax(undefined);
        setHargaPerPaxText('');
      }
      setShowInlineNewRekening(false);
      setNewRekKode('');
      setNewRekUraian('');
      setNewRekSubKegiatan('');
      setNewRekPagu(0);
      setNewRekPaguText('');
      setNewRekHasManualPaguEdit(false);
      setNewRekMaminOverride('auto');
      setNewRekMaminRincian([]);
      setNewRekJumlahPax(undefined);
      setNewRekJumlahPaxText('');
      setNewRekHargaPerPax(undefined);
      setNewRekHargaPerPaxText('');
    } catch (err) {
      setInlineRekError(
        err instanceof Error ? err.message : 'Gagal membuat Kode Rekening baru.'
      );
    } finally {
      setIsCreatingRek(false);
    }
  };

  const handleChangeJenisPelaksanaan = (nextJenis: JenisPelaksanaan) => {
    setJenisPelaksanaan(nextJenis);
    // Automatically load the workflow template when selecting Jenis Pelaksanaan.
    // During editing, preserve existing stages only if the user already customized progress, unless they click reset or haven't edited yet.
    if (!isEditing || !hasCustomWorkflowEdit) {
      setTahapan(buildTemplateTahapan(nextJenis));
      setHasCustomWorkflowEdit(false);
    }
  };

  const handleResetTemplate = () => {
    setTahapan(buildTemplateTahapan(jenisPelaksanaan));
    setHasCustomWorkflowEdit(false);
  };

  const handleHpsInputChange = (raw: string) => {
    if (raw.trim() === '') {
      setHps(undefined);
      setHpsText('');
      return;
    }
    const parsed = parseRupiahInput(raw);
    setHps(parsed);
    setHpsText(parsed.toLocaleString('id-ID'));
  };

  const handleNilaiKontrakInputChange = (raw: string) => {
    setHasManualKontrakEdit(true);
    if (raw.trim() === '') {
      setNilaiKontrak(undefined);
      setNilaiKontrakText('');
      return;
    }
    const parsed = parseRupiahInput(raw);
    setNilaiKontrak(parsed);
    setNilaiKontrakText(parsed.toLocaleString('id-ID'));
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

  const handleHargaRealisasiChange = (raw: string) => {
    if (raw.trim() === '') {
      setHargaRealisasi(undefined);
      setHargaRealisasiText('');
      return;
    }
    const parsed = parseRupiahInput(raw);
    setHargaRealisasi(parsed);
    setHargaRealisasiText(parsed.toLocaleString('id-ID'));
  };

  const handleApplyMaminValueToKontrak = (value: number) => {
    setNilaiKontrak(value);
    setNilaiKontrakText(value.toLocaleString('id-ID'));
    setHasManualKontrakEdit(false);
  };

  const handleUpdatePaketMaminRow = (
    id: string,
    patch: Partial<PaketMaminPemakaianItem>
  ) => {
    setMaminPemakaian((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const handleAddPaketMaminRow = () => {
    if (maminPemakaian.length >= MAX_MAMIN_RINCIAN) return;
    setMaminPemakaian((prev) => [
      ...prev,
      {
        id: `pktmamin-${Date.now()}-${prev.length + 1}-${Math.random().toString(36).slice(2, 6)}`,
        uraian: '',
        spesifikasi: '',
        volume: 0,
        satuan: isPaketSuvenir ? 'Buah' : 'Pax',
      },
    ]);
  };

  const handleDeletePaketMaminRow = (id: string) => {
    setMaminPemakaian((prev) => prev.filter((row) => row.id !== id));
  };

  const handleEnableMultiRowMaminForPaket = () => {
    if (hasMasterRincian && selectedRekening?.maminRincian) {
      setMaminPemakaian(mergeRekeningRincianIntoPemakaian(selectedRekening.maminRincian, []));
      return;
    }
    setMaminPemakaian([
      {
        id: `pktmamin-${Date.now()}-1`,
        uraian:
          subKegiatan.trim() ||
          pekerjaan.trim() ||
          (isPaketSuvenir ? 'Goodie Bag / Souvenir' : 'Konsumsi Rapat'),
        spesifikasi: '',
        volume: jumlahPax ?? 0,
        satuan: isPaketSuvenir ? 'Buah' : 'Pax',
        ...(hargaPerPax !== undefined ? { hargaSatuan: hargaPerPax } : {}),
        ...(hargaRealisasi !== undefined
          ? {
              hargaRealisasi:
                jumlahPax && jumlahPax > 0
                  ? Math.round(hargaRealisasi / jumlahPax)
                  : hargaRealisasi,
            }
          : {}),
      },
    ]);
  };

  const handleLoadInlineDpaSample = () => {
    if (isNewRekSuvenir) {
      setNewRekMaminOverride('souvenir');
      setNewRekMaminRincian([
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
    setNewRekMaminOverride('mamin');
    setNewRekMaminRincian([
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

  const handleChangeSkemaPembayaran = (next: SkemaPembayaran) => {
    setSkemaPembayaran(next);
    if (next === 'Termin' && terminPencairan.length === 0) {
      setTerminPencairan(buildDefaultTerminPencairan());
    }
  };

  const handleStatusPencairanSekaligusChange = (next: StatusPencairan) => {
    setStatusPencairan(next);
    if (next === 'Sudah') {
      setTanggalPencairan((prev) => prev || getTodayLocalIso());
    } else {
      setTanggalPencairan('');
    }
  };

  const handleTerminFieldChange = (
    id: string,
    patch: Partial<TerminPekerjaan>
  ) => {
    const today = getTodayLocalIso();
    setTerminPencairan((prev) =>
      prev.map((tr) => {
        if (tr.id !== id) return tr;
        const updated: TerminPekerjaan = { ...tr, ...patch };
        if (patch.status === 'Sudah' && !updated.tanggalCair) {
          updated.tanggalCair = today;
        } else if (patch.status === 'Belum') {
          updated.tanggalCair = undefined;
        }
        return updated;
      })
    );
  };

  const handleAddTermin = () => {
    if (terminPencairan.length >= MAX_TERMIN_PEKERJAAN) return;
    setTerminPencairan((prev) =>
      normalizeTerminOrder([
        ...prev,
        {
          id: createTerminId(prev.length + 1),
          urutan: prev.length + 1,
          nama: `Termin ${prev.length + 1}`,
          status: 'Belum',
        },
      ])
    );
  };

  const handleDeleteTermin = (id: string) => {
    if (terminPencairan.length <= 1) return;
    setTerminPencairan((prev) => normalizeTerminOrder(prev.filter((tr) => tr.id !== id)));
  };

  const handleStageNameChange = (id: string, nextName: string) => {
    setHasCustomWorkflowEdit(true);
    setTahapan((prev) => prev.map((t) => (t.id === id ? { ...t, nama: nextName } : t)));
  };

  const handleStageStatusChange = (id: string, nextStatus: StatusTahapPekerjaan) => {
    setHasCustomWorkflowEdit(true);
    const today = getTodayLocalIso();
    setTahapan((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        return {
          ...t,
          status: nextStatus,
          tanggalSelesai: nextStatus === 'selesai' ? t.tanggalSelesai || today : undefined,
        };
      })
    );
  };

  const handleStageTargetChange = (id: string, nextTarget: string) => {
    setHasCustomWorkflowEdit(true);
    setTahapan((prev) =>
      prev.map((t) => (t.id === id ? { ...t, tanggalTarget: nextTarget || undefined } : t))
    );
  };

  const handleMoveStage = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= tahapan.length) return;
    setHasCustomWorkflowEdit(true);
    setTahapan((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIdx];
      next[targetIdx] = temp;
      return normalizeTahapanOrder(next);
    });
  };

  const handleDeleteStage = (id: string) => {
    if (tahapan.length <= 1) return;
    setHasCustomWorkflowEdit(true);
    setTahapan((prev) => normalizeTahapanOrder(prev.filter((t) => t.id !== id)));
  };

  const handleAddStage = () => {
    if (tahapan.length >= 30) return;
    setHasCustomWorkflowEdit(true);
    setTahapan((prev) =>
      normalizeTahapanOrder([
        ...prev,
        {
          id: createTahapId(prev.length + 1),
          urutan: prev.length + 1,
          nama: `Tahapan Tambahan ${prev.length + 1}`,
          status: 'belum_mulai',
        },
      ])
    );
  };

  const trimmedTahun = tahunAnggaranText.trim();
  const parsedTahunNumber = trimmedTahun === '' ? NaN : Number(trimmedTahun);
  const tahunAnggaran =
    Number.isInteger(parsedTahunNumber) ? parsedTahunNumber : NaN;

  const trimmedDurasi = durasiHariText.trim();
  const parsedDurasiNumber = trimmedDurasi === '' ? NaN : Number(trimmedDurasi);
  const durasiHariKerja =
    Number.isInteger(parsedDurasiNumber) && parsedDurasiNumber >= 1
      ? parsedDurasiNumber
      : NaN;
  const computedTanggalSelesai = Number.isInteger(durasiHariKerja)
    ? addCalendarDaysIso(tanggalMulai, durasiHariKerja)
    : '';

  const currentYear = new Date().getFullYear();
  const presetYears = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1, currentYear + 2];

  const handleDeleteCurrent = async () => {
    if (!initialPaket || !onDeletePaket) return;
    setErrorMessage('');
    setIsDeleting(true);
    try {
      await onDeletePaket(initialPaket.id);
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghapus paket pekerjaan.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const terminSummary = summarizeTerminPencairan({
    skemaPembayaran,
    statusPencairan,
    terminPencairan,
    nilaiKontrak,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTahapan = normalizeTahapanOrder(tahapan);
    const cleanedTermins =
      skemaPembayaran === 'Termin' ? normalizeTerminOrder(terminPencairan) : undefined;
    const resolvedStatusPencairan = resolveStatusPencairanFromTermin(
      skemaPembayaran,
      statusPencairan,
      cleanedTermins
    );
    const resolvedTanggalSelesai = resolvePaketTanggalSelesai(
      cleanedTahapan,
      initialPaket?.tanggalSelesai,
      getTodayLocalIso()
    );
    const legacyAllowedWithoutRekening = Boolean(
      isEditing && initialPaket && !initialPaket.rekeningId
    );
    const effectiveTahunAnggaran = selectedRekening
      ? selectedRekening.tahunAnggaran
      : tahunAnggaran;
    const effectiveNilaiAnggaran = selectedRekening
      ? selectedRekening.paguAnggaran
      : nilaiAnggaran;

    const effectiveMaminFlag: boolean | undefined = effectiveIsMamin
      ? true
      : autoKategori !== 'reguler'
      ? false
      : undefined;

    const preparedMaminPemakaian =
      effectiveIsMamin && showMultiRowMaminTable
        ? maminPemakaian
            .filter((row) => row.volume > 0 || !row.rekeningRincianId)
            .filter((row) => !(row.rekeningRincianId && row.volume === 0))
            .map((row, idx) => ({
              id: row.id || `pktmamin-${Date.now()}-${idx + 1}`,
              ...(row.rekeningRincianId ? { rekeningRincianId: row.rekeningRincianId } : {}),
              uraian: row.uraian.trim(),
              ...(row.spesifikasi?.trim() ? { spesifikasi: row.spesifikasi.trim() } : {}),
              volume: Math.max(0, Math.round(row.volume || 0)),
              satuan: row.satuan.trim(),
              ...(row.hargaSatuan !== undefined ? { hargaSatuan: row.hargaSatuan } : {}),
              ...(row.ppnPersen !== undefined ? { ppnPersen: row.ppnPersen } : {}),
              ...(row.hargaRealisasi !== undefined ? { hargaRealisasi: row.hargaRealisasi } : {}),
            }))
        : undefined;

    if (
      effectiveIsMamin &&
      hasMasterRincian &&
      (!preparedMaminPemakaian ||
        preparedMaminPemakaian.filter((r) => r.volume > 0).length === 0)
    ) {
      setErrorMessage(
        isPaketSuvenir
          ? 'Isi minimal 1 item Souvenir/Cendera Mata (volume minimal 1) untuk kegiatan ini.'
          : 'Isi minimal 1 komponen makanan & minuman (volume minimal 1) untuk kegiatan ini.'
      );
      return;
    }

    const activeTotals =
      preparedMaminPemakaian && preparedMaminPemakaian.length > 0
        ? computeRekeningMaminTotals(preparedMaminPemakaian)
        : null;
    const effectiveJumlahPax =
      effectiveIsMamin && activeTotals
        ? activeTotals.totalVolume
        : effectiveIsMamin
        ? jumlahPax
        : undefined;
    const effectiveHargaPerPax =
      effectiveIsMamin && preparedMaminPemakaian && preparedMaminPemakaian.length > 0
        ? preparedMaminPemakaian.length === 1
          ? preparedMaminPemakaian[0].hargaSatuan
          : undefined
        : effectiveIsMamin
        ? hargaPerPax
        : undefined;
    const effectiveHargaRealisasi =
      effectiveIsMamin && preparedMaminPemakaian && preparedMaminPemakaian.length > 0
        ? maminSummary.hargaRealisasi
        : effectiveIsMamin
        ? hargaRealisasi
        : undefined;

    const validationErr = validatePaketPekerjaanInput({
      rekeningId: selectedRekening ? selectedRekening.id : undefined,
      matchedRekening: selectedRekening,
      requireRekening: !legacyAllowedWithoutRekening,
      namaKegiatan,
      subKegiatan,
      jenisPelaksanaan,
      skemaKontrak: skemaKontrak || undefined,
      tahunAnggaran: effectiveTahunAnggaran,
      nilaiAnggaran: effectiveNilaiAnggaran,
      hps,
      nilaiKontrak,
      isMakananMinuman: effectiveIsMamin,
      kategoriBelanja: storedPaketKategoriBelanja,
      jumlahPax: effectiveJumlahPax,
      hargaPerPax: effectiveHargaPerPax,
      hargaRealisasi: effectiveHargaRealisasi,
      maminPemakaian:
        preparedMaminPemakaian && preparedMaminPemakaian.length > 0
          ? preparedMaminPemakaian
          : undefined,
      tanggalMulai,
      durasiHariKerja,
      tenggatWaktu: computedTanggalSelesai,
      tanggalSelesai: resolvedTanggalSelesai,
      skemaPembayaran,
      terminPencairan: cleanedTermins,
      statusPencairan: resolvedStatusPencairan,
      tanggalPencairan:
        skemaPembayaran === 'Sekaligus' ? tanggalPencairan.trim() || undefined : undefined,
      mekanismePencairan: mekanismePencairan || undefined,
      tahapan: cleanedTahapan,
    });

    if (validationErr) {
      setErrorMessage(validationErr);
      return;
    }

    setErrorMessage('');
    setIsSaving(true);
    try {
      await onSave(
        {
          rekeningId: selectedRekening ? selectedRekening.id : undefined,
          kodeRekening: selectedRekening ? selectedRekening.kodeRekening : undefined,
          namaRekening: selectedRekening ? selectedRekening.uraian : undefined,
          namaKegiatan: namaKegiatan.trim(),
          subKegiatan: subKegiatan.trim(),
          pekerjaan: pekerjaan.trim() || undefined,
          jenisPelaksanaan,
          skemaKontrak: skemaKontrak || undefined,
          tahunAnggaran: effectiveTahunAnggaran,
          nilaiAnggaran: effectiveNilaiAnggaran,
          hps,
          nilaiKontrak,
          isMakananMinuman: effectiveMaminFlag,
          kategoriBelanja: storedPaketKategoriBelanja,
          jumlahPax: effectiveJumlahPax,
          hargaPerPax: effectiveHargaPerPax,
          hargaRealisasi: effectiveHargaRealisasi,
          maminPemakaian:
            preparedMaminPemakaian && preparedMaminPemakaian.length > 0
              ? normalizeMaminPemakaian(preparedMaminPemakaian)
              : undefined,
          tanggalMulai: tanggalMulai.trim(),
          durasiHariKerja,
          tenggatWaktu: computedTanggalSelesai,
          tanggalSelesai: resolvedTanggalSelesai,
          skemaPembayaran,
          terminPencairan: cleanedTermins,
          statusPencairan: resolvedStatusPencairan,
          tanggalPencairan:
            skemaPembayaran === 'Sekaligus' ? tanggalPencairan.trim() || undefined : undefined,
          mekanismePencairan: mekanismePencairan || undefined,
          kodeRup: kodeRup.trim() || undefined,
          nomorKontrak: nomorKontrak.trim() || undefined,
          penyedia: penyedia.trim() || undefined,
          picNama: picNama.trim() || undefined,
          catatan: catatan.trim() || undefined,
          tahapan: cleanedTahapan,
        },
        initialPaket?.id
      );
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan paket pekerjaan ke database.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-paket-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
              <BriefcaseBusiness className="w-4 h-4 text-indigo-300" />
            </div>
            <div className="min-w-0">
              <h2 id="modal-paket-title" className="text-sm sm:text-base font-bold truncate">
                {isEditing ? 'Edit Keseluruhan Paket Pekerjaan' : 'Tambah Paket Pekerjaan Baru'}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Atur identitas kegiatan, anggaran, jadwal pelaksanaan, dan tahapan kerja
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form paket pekerjaan"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="font-medium">{errorMessage}</span>
            </div>
          )}

          {/* Section 1: Identitas Paket Pekerjaan */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-slate-900 border-b border-slate-200 pb-2">
              1. Informasi Paket Pekerjaan
            </h3>

            {/* Pemilih Tahun Anggaran, Kode Rekening & 1 Pagu Anggaran */}
            <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900">
                      Tahun Anggaran, Kode Rekening &amp; Pagu Anggaran (1 Rekening per TA = 1 Pagu)
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Kode Rekening &amp; Pagu berlaku per Tahun Anggaran DPA. Pagu kegiatan otomatis terkunci sesuai Kode Rekening TA terpilih.
                    </p>
                  </div>
                </div>
                {onCreateRekening && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowInlineNewRekening((v) => !v);
                      setInlineRekError('');
                      setNewRekSubKegiatan((prev) => prev || subKegiatan.trim());
                      setNewRekTahunText(
                        tahunAnggaranText || String(new Date().getFullYear())
                      );
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 text-[11px] font-semibold transition-colors whitespace-nowrap self-start sm:self-auto"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {showInlineNewRekening
                        ? 'Tutup Form Rekening'
                        : 'Input Kode Rekening Baru'}
                    </span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-3">
                  <label
                    htmlFor="paket-tahun-anggaran"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Tahun Anggaran <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 font-mono font-semibold text-[11px]">
                      TA
                    </span>
                    <input
                      id="paket-tahun-anggaran"
                      type="number"
                      min={MIN_TAHUN_ANGGARAN}
                      max={MAX_TAHUN_ANGGARAN}
                      step={1}
                      list="tahun-anggaran-presets"
                      required
                      value={tahunAnggaranText}
                      onChange={(e) => handleTahunAnggaranChange(e.target.value)}
                      placeholder={String(currentYear)}
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white font-mono font-semibold tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                    <datalist id="tahun-anggaran-presets">
                      {Array.from(
                        new Set([
                          ...presetYears,
                          ...effectiveRekeningList.map((r) => r.tahunAnggaran),
                        ])
                      )
                        .sort((a, b) => b - a)
                        .map((yr) => (
                          <option key={yr} value={yr} />
                        ))}
                    </datalist>
                  </div>
                </div>

                <div className="sm:col-span-9">
                  <label
                    htmlFor="paket-kode-rekening"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Kode Rekening (TA {activeTahunFilter ?? (tahunAnggaranText || currentYear)}){' '}
                    {!isLegacyUnlinkedEdit && <span className="text-rose-600">*</span>}
                  </label>
                  <select
                    id="paket-kode-rekening"
                    data-testid="select-paket-kode-rekening"
                    value={selectedRekeningId}
                    onChange={(e) => handleSelectRekening(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">
                      {rekeningForActiveTa.length > 0
                        ? `-- Pilih Kode Rekening TA ${activeTahunFilter ?? tahunAnggaranText} (${rekeningForActiveTa.length} tersedia) --`
                        : `-- Belum ada Kode Rekening untuk TA ${activeTahunFilter ?? tahunAnggaranText} --`}
                    </option>
                    {groupedRekeningForActiveTa.map((group) => {
                      const groupLabel = group.subKegiatanPrefix
                        ? `${group.subKegiatanPrefix} — ${group.subKegiatan} (${group.items.length} rek · Pagu ${formatRupiah(group.totalPagu)})`
                        : `${group.subKegiatan} (${group.items.length} rek · Pagu ${formatRupiah(group.totalPagu)})`;
                      return (
                        <optgroup key={group.groupKey} label={groupLabel}>
                          {group.items.map((sum) => {
                            const rek = sum.rekening;
                            const isRekSuvenir = sum.kategoriBelanja === 'souvenir';
                            const optUnitLower = isRekSuvenir ? 'unit' : 'pax';
                            const katTag =
                              sum.kategoriBelanja === 'souvenir'
                                ? '[Souvenir/Cendera Mata] '
                                : sum.kategoriBelanja === 'mamin'
                                ? '[Mamin] '
                                : '';
                            const sisaLabel = `Sisa ${sum.isOverBudget ? '-' : ''}${formatRupiah(Math.abs(sum.sisaPagu))}`;
                            const paxLabel =
                              sum.kuotaPax !== undefined
                                ? ` · Sisa ${(sum.sisaPax ?? sum.kuotaPax).toLocaleString('id-ID')}/${sum.kuotaPax.toLocaleString('id-ID')} ${optUnitLower}`
                                : '';
                            return (
                              <option key={rek.id} value={rek.id}>
                                {katTag}
                                {rek.kodeRekening} — {rek.uraian} (TA {rek.tahunAnggaran} · Pagu{' '}
                                {formatRupiah(rek.paguAnggaran)}
                                {paxLabel} · {sum.jumlahPaket} keg · {sisaLabel})
                              </option>
                            );
                          })}
                        </optgroup>
                      );
                    })}
                  </select>
                </div>
              </div>

              {rekeningForActiveTa.length === 0 && !showInlineNewRekening && (
                <div className="p-2.5 rounded-lg border border-amber-200 bg-amber-50/90 text-amber-900 text-[11px] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Belum ada master Kode Rekening untuk{' '}
                    <strong>TA {activeTahunFilter ?? tahunAnggaranText}</strong>.{' '}
                    {effectiveRekeningList.length > 0
                      ? 'Tambahkan kode rekening TA ini (bisa menyalin kode & uraian dari TA sebelumnya).'
                      : 'Tambahkan Kode Rekening terlebih dahulu agar Pagu Anggaran terisi otomatis.'}
                  </span>
                  {onCreateRekening && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowInlineNewRekening(true);
                        setInlineRekError('');
                        setNewRekSubKegiatan((prev) => prev || subKegiatan.trim());
                        setNewRekTahunText(
                          tahunAnggaranText || String(new Date().getFullYear())
                        );
                      }}
                      className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shrink-0"
                    >
                      + Buat Rekening TA {activeTahunFilter ?? tahunAnggaranText}
                    </button>
                  )}
                </div>
              )}

              {isLegacyUnlinkedEdit && (
                <div className="p-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-[11px]">
                  Data kegiatan ini belum tertaut ke Master Kode Rekening. Pilih atau buat Kode Rekening di atas untuk menyinkronkan Pagu Anggaran tahunan.
                </div>
              )}

              {selectedRekening && sharedRekeningUsage && (
                <div
                  className={`p-2.5 rounded-lg border text-[11px] space-y-1 ${
                    sharedRekeningUsage.isOverBudget || sharedRekeningUsage.isOverPax
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : 'bg-white border-emerald-200 text-slate-700'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      <span className="font-mono">{selectedRekening.kodeRekening}</span> ·{' '}
                      {selectedRekening.uraian} (TA {selectedRekening.tahunAnggaran})
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      Pagu Rekening (1x): {formatRupiah(selectedRekening.paguAnggaran)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums">
                    <span>
                      Kegiatan lain pada rekening ini:{' '}
                      <strong>{sharedRekeningUsage.otherCount}</strong> (Kontrak{' '}
                      {formatRupiah(sharedRekeningUsage.otherKontrakTotal)})
                    </span>
                    <span>·</span>
                    <span
                      className={`font-semibold ${
                        sharedRekeningUsage.isOverBudget ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      Sisa Pagu setelah kegiatan ini:{' '}
                      {sharedRekeningUsage.isOverBudget ? '-' : ''}
                      {formatRupiah(Math.abs(sharedRekeningUsage.sisaPagu))}
                    </span>
                  </div>
                  {(sharedRekeningUsage.rincianItemUsage.length > 0 ||
                    sharedRekeningUsage.kuotaPaxRekening !== undefined ||
                    selectedRekening.hargaPerPax !== undefined) &&
                    (() => {
                      const isRekSuvenir = getRekeningKategoriBelanja(selectedRekening) === 'souvenir';
                      const rekUnitLower = isRekSuvenir ? 'unit' : 'pax';
                      return (
                    <div
                      className={`pt-1 border-t border-slate-200/70 tabular-nums space-y-1 ${
                        isRekSuvenir ? 'text-fuchsia-950' : 'text-amber-950'
                      }`}
                    >
                      {sharedRekeningUsage.rincianItemUsage.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                          {sharedRekeningUsage.rincianItemUsage.map((ru) => (
                            <div
                              key={ru.item.id}
                              className={`px-2 py-1 rounded border text-[10px] ${
                                ru.isOverQuota
                                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                                  : isRekSuvenir
                                  ? 'bg-fuchsia-50/60 border-fuchsia-200 text-slate-800'
                                  : 'bg-amber-50/60 border-amber-200 text-slate-800'
                              }`}
                            >
                              <div className="font-semibold text-slate-900 truncate">
                                {ru.item.uraian}
                              </div>
                              <div>
                                Kuota: <strong>{ru.kuotaAwal.toLocaleString('id-ID')}</strong> ·
                                Lain: <strong>{ru.dipakaiLain.toLocaleString('id-ID')}</strong> ·{' '}
                                <span
                                  className={`font-bold ${
                                    ru.isOverQuota ? 'text-rose-700' : 'text-emerald-700'
                                  }`}
                                >
                                  Sisa: {ru.isOverQuota ? '-' : ''}
                                  {Math.abs(ru.sisaSetelahIni).toLocaleString('id-ID')} {ru.item.satuan}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          {sharedRekeningUsage.kuotaPaxRekening !== undefined && (
                            <>
                              <span>
                                {isRekSuvenir ? 'Kuota Unit (1x):' : 'Kuota Pax (1x):'}{' '}
                                <strong className="font-semibold">
                                  {sharedRekeningUsage.kuotaPaxRekening.toLocaleString('id-ID')} {rekUnitLower}
                                </strong>
                              </span>
                              <span>·</span>
                              <span>
                                {isRekSuvenir ? 'Unit kegiatan lain:' : 'Pax kegiatan lain:'}{' '}
                                <strong className="font-semibold">
                                  {sharedRekeningUsage.otherPaxTotal.toLocaleString('id-ID')} {rekUnitLower}
                                </strong>
                              </span>
                              <span>·</span>
                              <span
                                className={`font-semibold ${
                                  sharedRekeningUsage.isOverPax
                                    ? 'text-rose-700'
                                    : isRekSuvenir
                                    ? 'text-fuchsia-900'
                                    : 'text-amber-900'
                                }`}
                              >
                                {isRekSuvenir
                                  ? 'Sisa Unit setelah kegiatan ini:'
                                  : 'Sisa Pax setelah kegiatan ini:'}{' '}
                                {sharedRekeningUsage.isOverPax ? '-' : ''}
                                {Math.abs(sharedRekeningUsage.sisaPaxRekening ?? 0).toLocaleString(
                                  'id-ID'
                                )}{' '}
                                {rekUnitLower}
                              </span>
                            </>
                          )}
                          {selectedRekening.hargaPerPax !== undefined && (
                            <>
                              {sharedRekeningUsage.kuotaPaxRekening !== undefined && <span>·</span>}
                              <span>
                                SHS Master:{' '}
                                <strong className="font-semibold">
                                  {formatRupiah(selectedRekening.hargaPerPax)}/{rekUnitLower}
                                </strong>
                              </span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                      );
                    })()}
                  {(sharedRekeningUsage.isOverBudget || sharedRekeningUsage.isOverPax) && (
                    <div className="flex items-center gap-1.5 text-rose-700 font-semibold pt-0.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {sharedRekeningUsage.isOverBudget && sharedRekeningUsage.isOverPax
                          ? 'Perhatian: Akumulasi nilai kontrak dan volume kuota melebihi pagu/kuota kode rekening ini.'
                          : sharedRekeningUsage.isOverBudget
                          ? 'Perhatian: Akumulasi nilai kontrak melebihi pagu anggaran kode rekening ini.'
                          : sharedRekeningUsage.hasOverItemQuota
                          ? 'Perhatian: Akumulasi volume pemakaian pada salah satu komponen melebihi kuota tahunan kode rekening ini.'
                          : 'Perhatian: Akumulasi jumlah kuota seluruh kegiatan melebihi kuota tahunan pada kode rekening ini.'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {showInlineNewRekening && onCreateRekening && (
                <div
                  data-testid="inline-rekening-form"
                  className="p-3 rounded-xl border border-emerald-300 bg-white space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="font-bold text-slate-900 text-[11px]">
                      Tambah Master Kode Rekening Baru (Berlaku TA {newRekTahunText || currentYear})
                    </div>
                    {copySourceRekeningOptions.length > 0 && (
                      <select
                        id="inline-rek-copy-source"
                        aria-label="Salin kode dan uraian dari tahun sebelumnya"
                        defaultValue=""
                        onChange={(e) => {
                          const src = effectiveRekeningList.find(
                            (r) => r.id === e.target.value
                          );
                          if (src) {
                            setNewRekKode(src.kodeRekening);
                            setNewRekUraian(src.uraian);
                            if (src.subKegiatan) {
                              setNewRekSubKegiatan(src.subKegiatan);
                            }
                            setNewRekPagu(0);
                            setNewRekPaguText('0');
                            setNewRekHasManualPaguEdit(true);
                            const srcKategori = getRekeningKategoriBelanja(src);
                            if (srcKategori !== 'reguler') {
                              setNewRekMaminOverride(srcKategori);
                              setNewRekJumlahPax(undefined);
                              setNewRekJumlahPaxText('');
                              setNewRekHargaPerPax(undefined);
                              setNewRekHargaPerPaxText('');
                              if (src.maminRincian && src.maminRincian.length > 0) {
                                setNewRekMaminRincian(
                                  normalizeMaminRincian(src.maminRincian).map((it, idx) => ({
                                    id: createMaminRincianId(idx + 1),
                                    uraian: it.uraian,
                                    ...(it.spesifikasi ? { spesifikasi: it.spesifikasi } : {}),
                                    volume: 0,
                                    satuan: it.satuan,
                                  }))
                                );
                              } else {
                                setNewRekMaminRincian([]);
                                setNewRekJumlahPax(0);
                                setNewRekJumlahPaxText('0');
                              }
                            } else {
                              setNewRekMaminOverride('auto');
                              setNewRekMaminRincian([]);
                              setNewRekJumlahPax(undefined);
                              setNewRekJumlahPaxText('');
                              setNewRekHargaPerPax(undefined);
                              setNewRekHargaPerPaxText('');
                            }
                          }
                        }}
                        className="px-2 py-1 rounded-md border border-indigo-200 bg-indigo-50/70 text-[11px] font-medium text-indigo-900"
                      >
                        <option value="">
                          Salin kode &amp; uraian dari TA lain (Opsional)...
                        </option>
                        {groupedCopySourceRekening.map((group) => (
                          <optgroup
                            key={group.groupKey}
                            label={
                              group.subKegiatanPrefix
                                ? `${group.subKegiatanPrefix} — ${group.subKegiatan}`
                                : group.subKegiatan
                            }
                          >
                            {group.items.map((sum) => (
                              <option key={sum.rekening.id} value={sum.rekening.id}>
                                [TA {sum.rekening.tahunAnggaran}] {sum.rekening.kodeRekening} —{' '}
                                {sum.rekening.uraian}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    )}
                  </div>
                  {inlineRekError && (
                    <div
                      role="alert"
                      className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium"
                    >
                      {inlineRekError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-4">
                      <label
                        htmlFor="inline-rek-kode"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        Kode Rekening *
                      </label>
                      <input
                        id="inline-rek-kode"
                        type="text"
                        maxLength={100}
                        value={newRekKode}
                        onChange={(e) => setNewRekKode(e.target.value)}
                        placeholder="5.1.02.02.01.0029"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label
                        htmlFor="inline-rek-uraian"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        Uraian Rekening *
                      </label>
                      <input
                        id="inline-rek-uraian"
                        type="text"
                        maxLength={300}
                        value={newRekUraian}
                        onChange={(e) => setNewRekUraian(e.target.value)}
                        placeholder="Belanja Jasa Konsultansi..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label
                        htmlFor="inline-rek-tahun"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        Tahun *
                      </label>
                      <input
                        id="inline-rek-tahun"
                        type="number"
                        min={MIN_TAHUN_ANGGARAN}
                        max={MAX_TAHUN_ANGGARAN}
                        value={newRekTahunText}
                        onChange={(e) => setNewRekTahunText(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 tabular-nums text-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-12">
                      <label
                        htmlFor="inline-rek-subkegiatan"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        Sub Kegiatan (Opsional — untuk pengelompokan Kode Rekening)
                      </label>
                      <input
                        id="inline-rek-subkegiatan"
                        type="text"
                        maxLength={300}
                        value={newRekSubKegiatan}
                        onChange={(e) => setNewRekSubKegiatan(e.target.value)}
                        placeholder="Contoh: Fasilitasi Pengelolaan Kelembagaan dan Pemilik/Penghuni Rumah Susun"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900"
                      />
                    </div>

                    <div className="sm:col-span-12 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label
                          className={`p-2 rounded-lg border flex items-center gap-2 text-[11px] font-semibold text-slate-800 cursor-pointer select-none ${
                            isNewRekMamin
                              ? 'border-amber-300 bg-amber-50/70'
                              : 'border-slate-200 bg-white hover:border-amber-200'
                          }`}
                        >
                          <input
                            id="inline-rek-is-mamin"
                            type="checkbox"
                            checked={isNewRekMamin}
                            onChange={(e) =>
                              setNewRekMaminOverride(e.target.checked ? 'mamin' : 'off')
                            }
                            className="rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                          />
                          <UtensilsCrossed className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                          <span>Belanja Makanan &amp; Minuman (Mamin)</span>
                        </label>

                        <label
                          className={`p-2 rounded-lg border flex items-center gap-2 text-[11px] font-semibold text-slate-800 cursor-pointer select-none ${
                            isNewRekSuvenir
                              ? 'border-fuchsia-300 bg-fuchsia-50/70'
                              : 'border-slate-200 bg-white hover:border-fuchsia-200'
                          }`}
                        >
                          <input
                            id="inline-rek-is-souvenir"
                            type="checkbox"
                            checked={isNewRekSuvenir}
                            onChange={(e) =>
                              setNewRekMaminOverride(e.target.checked ? 'souvenir' : 'off')
                            }
                            className="rounded border-fuchsia-400 text-fuchsia-600 focus:ring-fuchsia-500"
                          />
                          <Gift className="w-3.5 h-3.5 text-fuchsia-700 shrink-0" />
                          <span>Belanja Souvenir/Cendera Mata</span>
                        </label>
                      </div>

                      {effectiveNewRekIsMamin && (
                        <div
                          className={`p-2.5 rounded-lg border space-y-2 ${
                            isNewRekSuvenir
                              ? 'border-fuchsia-200 bg-fuchsia-50/35'
                              : 'border-amber-200 bg-amber-50/35'
                          }`}
                        >
                          <datalist id="inline-satuan-mamin-presets">
                            {(isNewRekSuvenir
                              ? SATUAN_SUVENIR_PRESETS
                              : SATUAN_MAMIN_ONLY_PRESETS
                            ).map((sat) => (
                              <option key={sat} value={sat} />
                            ))}
                          </datalist>
                          {newRekMaminRincian.length > 0 ? (
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <span className="text-[10px] font-semibold text-slate-700">
                                  {isNewRekSuvenir
                                    ? `Komponen Kuota DPA Souvenir/Cendera Mata (${newRekMaminRincian.length} baris)`
                                    : `Komponen Kuota DPA Mamin (${newRekMaminRincian.length} baris)`}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={handleLoadInlineDpaSample}
                                    className={`px-2 py-0.5 rounded border bg-white text-[10px] font-semibold ${
                                      isNewRekSuvenir
                                        ? 'border-fuchsia-300 hover:bg-fuchsia-50 text-fuchsia-900'
                                        : 'border-amber-300 hover:bg-amber-50 text-amber-900'
                                    }`}
                                  >
                                    {isNewRekSuvenir
                                      ? 'Muat Contoh DPA Souvenir'
                                      : 'Muat Contoh DPA (3 Item)'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      newRekMaminRincian.length < MAX_MAMIN_RINCIAN &&
                                      setNewRekMaminRincian((prev) => [
                                        ...prev,
                                        {
                                          id: createMaminRincianId(prev.length + 1),
                                          uraian: '',
                                          spesifikasi: '',
                                          volume: 0,
                                          satuan: isNewRekSuvenir ? 'Buah' : 'Pax',
                                        },
                                      ])
                                    }
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-white text-[10px] font-semibold ${
                                      isNewRekSuvenir
                                        ? 'bg-fuchsia-600 hover:bg-fuchsia-700'
                                        : 'bg-amber-600 hover:bg-amber-700'
                                    }`}
                                  >
                                    <Plus className="w-2.5 h-2.5" />
                                    <span>Tambah Baris</span>
                                  </button>
                                </div>
                              </div>
                              <div className="space-y-1.5">
                                {newRekMaminRincian.map((row, idx) => (
                                  <div
                                    key={row.id}
                                    className="p-2 rounded-lg border border-slate-200 bg-white grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-start"
                                  >
                                    <div className="sm:col-span-4 space-y-1">
                                      <input
                                        type="text"
                                        maxLength={200}
                                        aria-label={`Uraian inline ${
                                          isNewRekSuvenir ? 'souvenir' : 'mamin'
                                        } #${idx + 1}`}
                                        value={row.uraian}
                                        onChange={(e) =>
                                          setNewRekMaminRincian((prev) =>
                                            prev.map((r) =>
                                              r.id === row.id ? { ...r, uraian: e.target.value } : r
                                            )
                                          )
                                        }
                                        placeholder={
                                          isNewRekSuvenir
                                            ? 'Uraian (mis. Goodie Bag / Tumbler)'
                                            : 'Uraian (mis. Full Day Golongan F / Nasi Dus)'
                                        }
                                        className="w-full px-2 py-1 rounded border border-slate-300 text-[11px] text-slate-900"
                                      />
                                      <input
                                        type="text"
                                        maxLength={300}
                                        aria-label={`Spesifikasi inline ${
                                          isNewRekSuvenir ? 'souvenir' : 'mamin'
                                        } #${idx + 1}`}
                                        value={row.spesifikasi || ''}
                                        onChange={(e) =>
                                          setNewRekMaminRincian((prev) =>
                                            prev.map((r) =>
                                              r.id === row.id
                                                ? { ...r, spesifikasi: e.target.value }
                                                : r
                                            )
                                          )
                                        }
                                        placeholder="Spesifikasi (opsional)"
                                        className="w-full px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-[10px] text-slate-700"
                                      />
                                    </div>
                                    <div className="sm:col-span-2">
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        aria-label={`Volume inline ${
                                          isNewRekSuvenir ? 'souvenir' : 'mamin'
                                        } #${idx + 1}`}
                                        value={row.volume > 0 ? row.volume.toLocaleString('id-ID') : ''}
                                        onChange={(e) => {
                                          const digits = e.target.value.replace(/[^\d]/g, '');
                                          const parsed = digits
                                            ? Math.min(MAX_JUMLAH_PAX, Number(digits))
                                            : 0;
                                          setNewRekMaminRincian((prev) =>
                                            prev.map((r) =>
                                              r.id === row.id ? { ...r, volume: parsed } : r
                                            )
                                          );
                                        }}
                                        placeholder="Vol"
                                        className="w-full px-2 py-1 rounded border border-slate-300 text-right tabular-nums text-[11px] text-slate-900"
                                      />
                                    </div>
                                    <div className="sm:col-span-2">
                                      <input
                                        type="text"
                                        maxLength={40}
                                        list="inline-satuan-mamin-presets"
                                        aria-label={`Satuan inline ${
                                          isNewRekSuvenir ? 'souvenir' : 'mamin'
                                        } #${idx + 1}`}
                                        value={row.satuan}
                                        onChange={(e) =>
                                          setNewRekMaminRincian((prev) =>
                                            prev.map((r) =>
                                              r.id === row.id ? { ...r, satuan: e.target.value } : r
                                            )
                                          )
                                        }
                                        placeholder={isNewRekSuvenir ? 'Buah / Unit' : 'Orang / Dus'}
                                        className="w-full px-2 py-1 rounded border border-slate-300 text-[11px] text-slate-900"
                                      />
                                    </div>
                                    <div className="sm:col-span-2 relative">
                                      <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[9px] text-slate-400">
                                        Rp
                                      </span>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        aria-label={`Harga satuan inline ${
                                          isNewRekSuvenir ? 'souvenir' : 'mamin'
                                        } #${idx + 1}`}
                                        value={
                                          row.hargaSatuan !== undefined
                                            ? row.hargaSatuan.toLocaleString('id-ID')
                                            : ''
                                        }
                                        onChange={(e) => {
                                          const raw = e.target.value;
                                          const parsed =
                                            raw.trim() === ''
                                              ? undefined
                                              : Math.min(MAX_HARGA_PER_PAX, parseRupiahInput(raw));
                                          setNewRekMaminRincian((prev) =>
                                            prev.map((r) =>
                                              r.id === row.id ? { ...r, hargaSatuan: parsed } : r
                                            )
                                          );
                                        }}
                                        placeholder="SHS"
                                        className="w-full pl-5 pr-1.5 py-1 rounded border border-slate-300 text-right tabular-nums text-[11px] text-slate-900"
                                      />
                                    </div>
                                    <div className="sm:col-span-1 relative">
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        aria-label={`PPN persen inline ${
                                          isNewRekSuvenir ? 'souvenir' : 'mamin'
                                        } #${idx + 1}`}
                                        value={row.ppnPersen !== undefined ? String(row.ppnPersen) : ''}
                                        onChange={(e) => {
                                          const cleaned = e.target.value.replace(',', '.').replace(/[^\d.]/g, '');
                                          if (cleaned === '') {
                                            setNewRekMaminRincian((prev) =>
                                              prev.map((r) =>
                                                r.id === row.id ? { ...r, ppnPersen: undefined } : r
                                              )
                                            );
                                            return;
                                          }
                                          const num = Number(cleaned);
                                          if (!Number.isFinite(num)) return;
                                          const clamped = Math.max(
                                            0,
                                            Math.min(MAX_PPN_PERSEN, Math.round(num * 100) / 100)
                                          );
                                          setNewRekMaminRincian((prev) =>
                                            prev.map((r) =>
                                              r.id === row.id
                                                ? {
                                                    ...r,
                                                    ppnPersen: clamped > 0 ? clamped : undefined,
                                                  }
                                                : r
                                            )
                                          );
                                        }}
                                        placeholder="PPN"
                                        className="w-full pl-1 pr-3.5 py-1 rounded border border-slate-300 text-right tabular-nums text-[11px] text-slate-900"
                                      />
                                      <span className="absolute right-1 top-1/2 -translate-y-1/2 text-[9px] text-slate-400 pointer-events-none">
                                        %
                                      </span>
                                    </div>
                                    <div className="sm:col-span-1 flex justify-end">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setNewRekMaminRincian((prev) =>
                                            prev.filter((r) => r.id !== row.id)
                                          )
                                        }
                                        className="p-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div>
                                <label
                                  htmlFor="inline-rek-jumlah-pax"
                                  className="block text-[11px] font-semibold text-slate-700 mb-1"
                                >
                                  {isNewRekSuvenir
                                    ? 'Kuota Jumlah Unit (1 TA) *'
                                    : 'Kuota Jumlah Pax (1 TA) *'}
                                </label>
                                <div className="relative">
                                  <input
                                    id="inline-rek-jumlah-pax"
                                    type="text"
                                    inputMode="numeric"
                                    value={newRekJumlahPaxText}
                                    onChange={(e) => {
                                      const digits = e.target.value.replace(/[^\d]/g, '');
                                      if (!digits) {
                                        setNewRekJumlahPax(undefined);
                                        setNewRekJumlahPaxText('');
                                        return;
                                      }
                                      const parsed = Math.min(
                                        MAX_JUMLAH_PAX,
                                        Math.max(0, Number(digits))
                                      );
                                      setNewRekJumlahPax(parsed);
                                      setNewRekJumlahPaxText(parsed.toLocaleString('id-ID'));
                                    }}
                                    placeholder="0"
                                    className="w-full pl-2.5 pr-11 py-1.5 rounded-lg border border-slate-300 bg-white tabular-nums text-slate-900"
                                  />
                                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-slate-500">
                                    {isNewRekSuvenir ? 'unit' : 'pax'}
                                  </span>
                                </div>
                              </div>
                              <div>
                                <label
                                  htmlFor="inline-rek-harga-pax"
                                  className="block text-[11px] font-semibold text-slate-700 mb-1"
                                >
                                  {isNewRekSuvenir ? 'Harga / Unit (SHS)' : 'Harga / Pax (SHS)'}
                                </label>
                                <div className="relative">
                                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 font-semibold text-[11px]">
                                    Rp
                                  </span>
                                  <input
                                    id="inline-rek-harga-pax"
                                    type="text"
                                    inputMode="numeric"
                                    value={newRekHargaPerPaxText}
                                    onChange={(e) => {
                                      const raw = e.target.value;
                                      if (raw.trim() === '') {
                                        setNewRekHargaPerPax(undefined);
                                        setNewRekHargaPerPaxText('');
                                        return;
                                      }
                                      const parsed = Math.min(
                                        MAX_HARGA_PER_PAX,
                                        parseRupiahInput(raw)
                                      );
                                      setNewRekHargaPerPax(parsed);
                                      setNewRekHargaPerPaxText(parsed.toLocaleString('id-ID'));
                                    }}
                                    placeholder="0"
                                    className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 bg-white tabular-nums text-slate-900"
                                  />
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="sm:col-span-7">
                      <label
                        htmlFor="inline-rek-pagu"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        Pagu Anggaran (Rp) *
                      </label>
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 font-mono font-semibold text-[11px]">
                          Rp
                        </span>
                        <input
                          id="inline-rek-pagu"
                          type="text"
                          inputMode="numeric"
                          value={newRekPaguText}
                          onChange={(e) => {
                            setNewRekHasManualPaguEdit(true);
                            const raw = e.target.value;
                            if (raw.trim() === '') {
                              setNewRekPagu(0);
                              setNewRekPaguText('');
                              return;
                            }
                            const parsed = parseRupiahInput(raw);
                            setNewRekPagu(parsed);
                            setNewRekPaguText(parsed.toLocaleString('id-ID'));
                          }}
                          placeholder="0"
                          className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 font-mono tabular-nums text-slate-900"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-5 flex items-end justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowInlineNewRekening(false)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={handleInlineCreateRekening}
                        disabled={isCreatingRek}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {isCreatingRek ? 'Menyimpan...' : 'Simpan & Pilih Rekening'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="paket-nama-kegiatan"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Nama Kegiatan <span className="text-rose-600">*</span>
                </label>
                <input
                  id="paket-nama-kegiatan"
                  type="text"
                  required
                  value={namaKegiatan}
                  onChange={(e) => setNamaKegiatan(e.target.value)}
                  placeholder="Contoh: Pengawasan & Pengendalian Perumahan"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="paket-sub-kegiatan"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Sub Kegiatan <span className="text-rose-600">*</span>
                </label>
                <input
                  id="paket-sub-kegiatan"
                  type="text"
                  required
                  maxLength={300}
                  list="paket-subkegiatan-presets"
                  value={subKegiatan}
                  onChange={(e) => setSubKegiatan(e.target.value)}
                  placeholder="Contoh: Kajian Teknis Kelaikan Bangunan"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 text-slate-900"
                />
                <datalist id="paket-subkegiatan-presets">
                  {subKegiatanSuggestions.map((sk) => (
                    <option key={sk} value={sk} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="paket-pekerjaan"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Pekerjaan
                </label>
                <input
                  id="paket-pekerjaan"
                  type="text"
                  maxLength={300}
                  value={pekerjaan}
                  onChange={(e) => setPekerjaan(e.target.value)}
                  placeholder="Contoh: Pengawasan Teknis Pembangunan Perumahan Wilayah Timur"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="paket-jenis-pelaksanaan"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Jenis Pelaksanaan <span className="text-rose-600">*</span>
                </label>
                <select
                  id="paket-jenis-pelaksanaan"
                  value={jenisPelaksanaan}
                  onChange={(e) =>
                    handleChangeJenisPelaksanaan(e.target.value as JenisPelaksanaan)
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 text-slate-900 font-medium"
                >
                  {JENIS_PELAKSANAAN_LIST.map((jenis) => (
                    <option key={jenis} value={jenis}>
                      {jenis}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Otomatis memuat template tahapan.
                </p>
              </div>

              <div>
                <label
                  htmlFor="paket-skema-kontrak"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Skema Kontrak
                </label>
                <select
                  id="paket-skema-kontrak"
                  value={skemaKontrak}
                  onChange={(e) => setSkemaKontrak(e.target.value as SkemaKontrak | '')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 text-slate-900 font-medium"
                >
                  <option value="">-- Pilih Skema Kontrak --</option>
                  {SKEMA_KONTRAK_LIST.map((skema) => (
                    <option key={skema} value={skema}>
                      {skema}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Lump Sum, Waktu Penugasan, Pengadaan Langsung, atau Katalog.
                </p>
              </div>

              <div>
                <label
                  htmlFor="paket-mekanisme-pencairan"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Mekanisme Pencairan
                </label>
                <select
                  id="paket-mekanisme-pencairan"
                  value={mekanismePencairan}
                  onChange={(e) =>
                    setMekanismePencairan(e.target.value as MekanismePencairan | '')
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 text-slate-900 font-medium"
                >
                  <option value="">-- Pilih Mekanisme --</option>
                  {MEKANISME_PENCAIRAN_LIST.map((mek) => (
                    <option key={mek} value={mek}>
                      {mek}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  LS, GU, atau TU.
                </p>
              </div>
            </div>

            {/* Pilihan di awal input: Pembayaran Sekaligus vs Termin */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="font-semibold text-slate-800">
                  Skema Pembayaran Pencairan <span className="text-rose-600">*</span>
                </span>
                <span className="text-[11px] text-slate-500">
                  Tentukan apakah pekerjaan dibayar sekaligus atau dalam beberapa termin
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="Skema Pembayaran Pencairan"
                className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
              >
                {SKEMA_PEMBAYARAN_LIST.map((mode) => {
                  const selected = skemaPembayaran === mode;
                  const title =
                    mode === 'Sekaligus'
                      ? 'Pembayaran Sekaligus (Tanpa Termin)'
                      : 'Pembayaran Bertahap (Beberapa Termin)';
                  const desc =
                    mode === 'Sekaligus'
                      ? 'Satu status pencairan penuh (Belum / Sudah Cair).'
                      : 'Atur beberapa termin pembayaran beserta progres cair per termin.';
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => handleChangeSkemaPembayaran(mode)}
                      className={`text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 ${
                        selected
                          ? 'bg-blue-50/70 border-blue-600 ring-1 ring-blue-600 text-slate-900'
                          : 'bg-white border-slate-300 hover:border-slate-400 text-slate-700'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          selected ? 'border-blue-600 bg-blue-600' : 'border-slate-400 bg-white'
                        }`}
                      >
                        {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-slate-900">{title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pemisahan Khusus Belanja Mamin vs Souvenir/Cendera Mata (Perpres 33/2020 & At Cost) */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label
                  className={`p-3.5 rounded-xl border flex items-start justify-between gap-2 cursor-pointer select-none transition-colors ${
                    isPaketMamin
                      ? 'border-amber-300 bg-amber-50/70'
                      : 'border-slate-200 bg-white hover:border-amber-200'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      id="paket-is-makanan-minuman"
                      type="checkbox"
                      checked={isPaketMamin}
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
                        Rekening 5.1.02.01.01.0052–0058 (Mamin Rapat / Lapangan / Jamuan). Acuan SHS &amp; realisasi At Cost.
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
                  className={`p-3.5 rounded-xl border flex items-start justify-between gap-2 cursor-pointer select-none transition-colors ${
                    isPaketSuvenir
                      ? 'border-fuchsia-300 bg-fuchsia-50/70'
                      : 'border-slate-200 bg-white hover:border-fuchsia-200'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      id="paket-is-souvenir"
                      type="checkbox"
                      checked={isPaketSuvenir}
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
                        Rekening 5.1.02.01.01.0035 (Suvenir/Cendera Mata). Pagu &amp; kuota terpisah, rincian At Cost per unit/buah.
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
                  data-testid="makanan-minuman-panel"
                  className={`p-3 rounded-xl border bg-white space-y-3 ${
                    isPaketSuvenir ? 'border-fuchsia-300' : 'border-amber-200'
                  }`}
                >
                  <datalist id="paket-satuan-mamin-presets">
                    {(isPaketSuvenir
                      ? SATUAN_SUVENIR_PRESETS
                      : SATUAN_MAMIN_ONLY_PRESETS
                    ).map((sat) => (
                      <option key={sat} value={sat} />
                    ))}
                  </datalist>

                  {showMultiRowMaminTable ? (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900 text-[11px] flex items-center gap-1.5">
                            {isPaketSuvenir ? (
                              <Gift className="w-3.5 h-3.5 text-fuchsia-700 shrink-0" />
                            ) : (
                              <UtensilsCrossed className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            )}
                            <span>
                              {isPaketSuvenir
                                ? 'Rincian Pemakaian Komponen Souvenir/Cendera Mata Kegiatan Ini'
                                : 'Rincian Pemakaian Komponen Makanan & Minuman Kegiatan Ini'}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500">
                            Isi volume yang dipakai kegiatan ini (biarkan 0 jika komponen tersebut tidak digunakan pada kegiatan ini).
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {!hasMasterRincian && (
                            <button
                              type="button"
                              onClick={() => setMaminPemakaian([])}
                              className="px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[10px] font-semibold"
                            >
                              {isPaketSuvenir
                                ? 'Kembali ke Mode Unit Tunggal'
                                : 'Kembali ke Mode Pax Tunggal'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleAddPaketMaminRow}
                            disabled={maminPemakaian.length >= MAX_MAMIN_RINCIAN}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md disabled:opacity-50 text-white text-[10px] font-semibold ${
                              isPaketSuvenir
                                ? 'bg-fuchsia-600 hover:bg-fuchsia-700'
                                : 'bg-amber-600 hover:bg-amber-700'
                            }`}
                          >
                            <Plus className="w-3 h-3" />
                            <span>Tambah Item Tambahan</span>
                          </button>
                        </div>
                      </div>

                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                                <th className="py-1.5 px-2 w-7 text-center">#</th>
                                <th className="py-1.5 px-2 min-w-[160px]">
                                  Komponen &amp; Spesifikasi
                                </th>
                                <th className="py-1.5 px-2 w-24 text-right">Volume Dipakai</th>
                                <th className="py-1.5 px-2 w-20">Satuan</th>
                                <th className="py-1.5 px-2 min-w-[140px] text-right">
                                  Harga Satuan (SHS)
                                </th>
                                <th className="py-1.5 px-2 w-20 text-right whitespace-nowrap">
                                  PPN (%)
                                </th>
                                <th className="py-1.5 px-2 w-36 text-right">
                                  Realisasi / Satuan (At Cost)
                                </th>
                                <th className="py-1.5 px-2 w-9 text-center">Hapus</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {maminPemakaian.map((row, idx) => {
                                const masterUsage = sharedRekeningUsage?.rincianItemUsage.find(
                                  (u) => u.item.id === row.rekeningRincianId
                                );
                                const isMasterRow = Boolean(masterUsage);
                                const rowEstimasi =
                                  row.volume > 0 && row.hargaSatuan !== undefined
                                    ? computeItemSubtotalWithPpn(
                                        row.volume,
                                        row.hargaSatuan,
                                        row.ppnPersen
                                      )
                                    : undefined;
                                const rowRealisasiTotal =
                                  row.volume > 0 && row.hargaRealisasi !== undefined
                                    ? Math.round(row.volume * row.hargaRealisasi)
                                    : undefined;
                                const rowShsUnitMax =
                                  row.hargaSatuan !== undefined && row.hargaSatuan > 0
                                    ? computeItemSubtotalWithPpn(1, row.hargaSatuan, row.ppnPersen)
                                    : 0;
                                const rowOverShs =
                                  row.hargaSatuan !== undefined &&
                                  row.hargaRealisasi !== undefined &&
                                  row.hargaSatuan > 0 &&
                                  row.hargaRealisasi > rowShsUnitMax;
                                const ringFocusClass = isPaketSuvenir
                                  ? 'focus:ring-fuchsia-500'
                                  : 'focus:ring-amber-500';

                                return (
                                  <tr
                                    key={row.id}
                                    data-testid={`paket-mamin-row-${idx}`}
                                    className="align-top hover:bg-slate-50/50"
                                  >
                                    <td className="py-2 px-2 text-center font-semibold text-slate-500 tabular-nums">
                                      {idx + 1}
                                    </td>
                                    <td className="py-2 px-2 space-y-1">
                                      {isMasterRow ? (
                                        <>
                                          <div className="font-semibold text-slate-900">
                                            {row.uraian}
                                          </div>
                                          {row.spesifikasi && (
                                            <div className="text-[10px] text-slate-500">
                                              Spesifikasi: {row.spesifikasi}
                                            </div>
                                          )}
                                          {masterUsage && (
                                            <div
                                              className={`text-[10px] tabular-nums ${
                                                masterUsage.isOverQuota
                                                  ? 'text-rose-700 font-semibold'
                                                  : 'text-slate-600'
                                              }`}
                                            >
                                              Kuota {masterUsage.kuotaAwal.toLocaleString('id-ID')}{' '}
                                              {masterUsage.item.satuan} · Sisa sebelum ini:{' '}
                                              <strong>
                                                {masterUsage.sisaSebelumIni.toLocaleString('id-ID')}{' '}
                                                {masterUsage.item.satuan}
                                              </strong>
                                            </div>
                                          )}
                                        </>
                                      ) : (
                                        <>
                                          <input
                                            type="text"
                                            maxLength={200}
                                            aria-label={`Uraian pemakaian ${
                                              isPaketSuvenir ? 'souvenir' : 'mamin'
                                            } #${idx + 1}`}
                                            value={row.uraian}
                                            onChange={(e) =>
                                              handleUpdatePaketMaminRow(row.id, {
                                                uraian: e.target.value,
                                              })
                                            }
                                            placeholder={
                                              isPaketSuvenir
                                                ? 'Uraian item souvenir...'
                                                : 'Uraian komponen...'
                                            }
                                            className="w-full px-2 py-1 rounded border border-slate-300 bg-white text-slate-900 font-medium"
                                          />
                                          <input
                                            type="text"
                                            maxLength={300}
                                            aria-label={`Spesifikasi pemakaian ${
                                              isPaketSuvenir ? 'souvenir' : 'mamin'
                                            } #${idx + 1}`}
                                            value={row.spesifikasi || ''}
                                            onChange={(e) =>
                                              handleUpdatePaketMaminRow(row.id, {
                                                spesifikasi: e.target.value,
                                              })
                                            }
                                            placeholder="Spesifikasi (opsional)"
                                            className="w-full px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-[10px] text-slate-700"
                                          />
                                        </>
                                      )}
                                    </td>
                                    <td className="py-2 px-2">
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        aria-label={`Volume dipakai ${row.uraian || `#${idx + 1}`}`}
                                        value={row.volume > 0 ? row.volume.toLocaleString('id-ID') : ''}
                                        onChange={(e) => {
                                          const digits = e.target.value.replace(/[^\d]/g, '');
                                          const parsed = digits
                                            ? Math.min(MAX_JUMLAH_PAX, Math.max(0, Number(digits)))
                                            : 0;
                                          handleUpdatePaketMaminRow(row.id, { volume: parsed });
                                        }}
                                        placeholder="0"
                                        className={`w-full px-2 py-1 rounded border text-right font-semibold tabular-nums text-slate-900 focus:outline-none focus:ring-2 ${
                                          masterUsage?.isOverQuota
                                            ? 'border-rose-400 bg-rose-50 focus:ring-rose-500'
                                            : `border-slate-300 bg-white ${ringFocusClass}`
                                        }`}
                                      />
                                    </td>
                                    <td className="py-2 px-2">
                                      {isMasterRow ? (
                                        <div className="py-1 font-medium text-slate-700">
                                          {row.satuan}
                                        </div>
                                      ) : (
                                        <input
                                          type="text"
                                          maxLength={40}
                                          list="paket-satuan-mamin-presets"
                                          aria-label={`Satuan pemakaian ${
                                            isPaketSuvenir ? 'souvenir' : 'mamin'
                                          } #${idx + 1}`}
                                          value={row.satuan}
                                          onChange={(e) =>
                                            handleUpdatePaketMaminRow(row.id, {
                                              satuan: e.target.value,
                                            })
                                          }
                                          placeholder={isPaketSuvenir ? 'Buah / Unit' : 'Pax'}
                                          className="w-full px-2 py-1 rounded border border-slate-300 bg-white text-slate-900"
                                        />
                                      )}
                                    </td>
                                    <td className="py-2 px-2 space-y-1">
                                      <div className="relative">
                                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-semibold">
                                          Rp
                                        </span>
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          aria-label={`Harga satuan ${row.uraian || `#${idx + 1}`}`}
                                          value={
                                            row.hargaSatuan !== undefined
                                              ? row.hargaSatuan.toLocaleString('id-ID')
                                              : ''
                                          }
                                          onChange={(e) => {
                                            const raw = e.target.value;
                                            const parsed =
                                              raw.trim() === ''
                                                ? undefined
                                                : Math.min(
                                                    MAX_HARGA_PER_PAX,
                                                    parseRupiahInput(raw)
                                                  );
                                            handleUpdatePaketMaminRow(row.id, {
                                              hargaSatuan: parsed,
                                            });
                                          }}
                                          placeholder="0"
                                          className={`w-full pl-6 pr-2 py-1 rounded border border-slate-300 bg-white text-right tabular-nums text-slate-900 focus:outline-none focus:ring-2 ${ringFocusClass}`}
                                        />
                                      </div>
                                      {rowEstimasi !== undefined && (
                                        <div className="text-[10px] text-right text-slate-500 tabular-nums whitespace-nowrap">
                                          Est: {formatRupiah(rowEstimasi)}
                                          {row.ppnPersen ? ` (+PPN ${row.ppnPersen}%)` : ''}
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-2 px-2">
                                      <div className="relative">
                                        <input
                                          type="text"
                                          inputMode="decimal"
                                          aria-label={`PPN persen ${row.uraian || `#${idx + 1}`}`}
                                          value={
                                            row.ppnPersen !== undefined ? String(row.ppnPersen) : ''
                                          }
                                          onChange={(e) => {
                                            const cleaned = e.target.value
                                              .replace(',', '.')
                                              .replace(/[^\d.]/g, '');
                                            if (cleaned === '') {
                                              handleUpdatePaketMaminRow(row.id, {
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
                                            handleUpdatePaketMaminRow(row.id, {
                                              ppnPersen: clamped > 0 ? clamped : undefined,
                                            });
                                          }}
                                          placeholder="0"
                                          className={`w-full pl-2 pr-5 py-1 rounded border border-slate-300 bg-white text-right tabular-nums text-slate-900 focus:outline-none focus:ring-2 ${ringFocusClass}`}
                                        />
                                        <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-semibold pointer-events-none">
                                          %
                                        </span>
                                      </div>
                                    </td>
                                    <td className="py-2 px-2 space-y-1">
                                      <div className="relative">
                                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-semibold">
                                          Rp
                                        </span>
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          aria-label={`Harga realisasi ${row.uraian || `#${idx + 1}`}`}
                                          value={
                                            row.hargaRealisasi !== undefined
                                              ? row.hargaRealisasi.toLocaleString('id-ID')
                                              : ''
                                          }
                                          onChange={(e) => {
                                            const raw = e.target.value;
                                            const parsed =
                                              raw.trim() === ''
                                                ? undefined
                                                : parseRupiahInput(raw);
                                            handleUpdatePaketMaminRow(row.id, {
                                              hargaRealisasi: parsed,
                                            });
                                          }}
                                          placeholder="0"
                                          className={`w-full pl-6 pr-2 py-1 rounded border text-right tabular-nums text-slate-900 focus:outline-none focus:ring-2 ${
                                            rowOverShs
                                              ? 'border-rose-400 bg-rose-50 focus:ring-rose-500'
                                              : 'border-slate-300 bg-white focus:ring-emerald-600'
                                          }`}
                                        />
                                      </div>
                                      {rowRealisasiTotal !== undefined && (
                                        <div
                                          className={`text-[10px] text-right tabular-nums font-medium ${
                                            rowOverShs ? 'text-rose-700' : 'text-emerald-700'
                                          }`}
                                        >
                                          Sub: {formatRupiah(rowRealisasiTotal)}
                                        </div>
                                      )}
                                      {rowOverShs && (
                                        <div className="text-[10px] text-right font-semibold text-rose-700">
                                          Melebihi SHS
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-2 px-2 text-center">
                                      {!isMasterRow ? (
                                        <button
                                          type="button"
                                          onClick={() => handleDeletePaketMaminRow(row.id)}
                                          aria-label={`Hapus item ${
                                            isPaketSuvenir ? 'souvenir' : 'mamin'
                                          } #${idx + 1}`}
                                          className="p-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      ) : (
                                        <span className="text-[10px] text-slate-400">-</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-700">
                          {isPaketSuvenir
                            ? 'Input Volume & Realisasi Souvenir/Cendera Mata'
                            : 'Input Volume & Realisasi Makanan & Minuman'}
                        </span>
                        <button
                          type="button"
                          onClick={handleEnableMultiRowMaminForPaket}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-semibold ${
                            isPaketSuvenir
                              ? 'border-fuchsia-300 bg-fuchsia-50 hover:bg-fuchsia-100 text-fuchsia-900'
                              : 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900'
                          }`}
                        >
                          <Plus className="w-3 h-3" />
                          <span>
                            {isPaketSuvenir
                              ? 'Rincian Multi-Item (Buah / Unit)'
                              : 'Rincian Multi-Item (Orang / Dus)'}
                          </span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label
                            htmlFor="paket-jumlah-pax"
                            className="block font-semibold text-slate-700 mb-1"
                          >
                            {isPaketSuvenir ? 'Jumlah Unit' : 'Jumlah Pax'}{' '}
                            <span className="text-rose-600">*</span>
                          </label>
                          <div className="relative">
                            <input
                              id="paket-jumlah-pax"
                              type="text"
                              inputMode="numeric"
                              value={jumlahPaxText}
                              onChange={(e) => handleJumlahPaxChange(e.target.value)}
                              placeholder="0"
                              className={`w-full pl-3 pr-12 py-2 rounded-lg border border-slate-300 tabular-nums focus:outline-none focus:ring-2 text-slate-900 ${
                                isPaketSuvenir
                                  ? 'focus:ring-fuchsia-500 focus:border-fuchsia-500'
                                  : 'focus:ring-amber-500 focus:border-amber-500'
                              }`}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-500 pointer-events-none">
                              {isPaketSuvenir ? 'unit' : 'pax'}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 mt-1 tabular-nums">
                            {sharedRekeningUsage?.kuotaPaxRekening !== undefined
                              ? `Sisa kuota sebelum kegiatan ini: ${(
                                  sharedRekeningUsage.sisaPaxSebelumIni ??
                                  sharedRekeningUsage.kuotaPaxRekening
                                ).toLocaleString('id-ID')} dari ${sharedRekeningUsage.kuotaPaxRekening.toLocaleString('id-ID')} ${
                                  isPaketSuvenir ? 'unit' : 'pax'
                                }`
                              : isPaketSuvenir
                              ? 'Volume item Souvenir/Cendera Mata sesuai tanda terima kegiatan'
                              : 'Volume peserta / porsi sesuai undangan & daftar hadir'}
                          </p>
                        </div>

                        <div>
                          <label
                            htmlFor="paket-harga-per-pax"
                            className="block font-semibold text-slate-700 mb-1"
                          >
                            {isPaketSuvenir ? 'Harga / Unit (SHS)' : 'Harga / Pax (SHS)'}{' '}
                            <span className="text-rose-600">*</span>
                          </label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 font-semibold">
                              Rp
                            </span>
                            <input
                              id="paket-harga-per-pax"
                              type="text"
                              inputMode="numeric"
                              value={hargaPerPaxText}
                              onChange={(e) => handleHargaPerPaxChange(e.target.value)}
                              placeholder="0"
                              className={`w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 tabular-nums focus:outline-none focus:ring-2 text-slate-900 ${
                                isPaketSuvenir
                                  ? 'focus:ring-fuchsia-500 focus:border-fuchsia-500'
                                  : 'focus:ring-amber-500 focus:border-amber-500'
                              }`}
                            />
                          </div>
                          <p className="text-[10px] text-slate-500 mt-1 tabular-nums">
                            {selectedRekening?.hargaPerPax !== undefined ? (
                              <span className="flex flex-wrap items-center gap-1.5">
                                <span>
                                  Acuan SHS Rekening:{' '}
                                  <strong className="font-semibold">
                                    {formatRupiah(selectedRekening.hargaPerPax)}/
                                    {isPaketSuvenir ? 'unit' : 'pax'}
                                  </strong>
                                </span>
                                {hargaPerPax !== selectedRekening.hargaPerPax && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setHargaPerPax(selectedRekening.hargaPerPax);
                                      setHargaPerPaxText(
                                        selectedRekening.hargaPerPax!.toLocaleString('id-ID')
                                      );
                                    }}
                                    className={`font-semibold underline ${
                                      isPaketSuvenir
                                        ? 'text-fuchsia-800 hover:text-fuchsia-950'
                                        : 'text-amber-800 hover:text-amber-950'
                                    }`}
                                  >
                                    Pakai SHS Rekening
                                  </button>
                                )}
                              </span>
                            ) : hargaPerPax !== undefined ? (
                              `Batas tertinggi SHS: ${formatRupiah(hargaPerPax)}/${
                                isPaketSuvenir ? 'unit' : 'pax'
                              }`
                            ) : (
                              'Batas tertinggi Perpres 33/2020'
                            )}
                          </p>
                        </div>

                        <div>
                          <label
                            htmlFor="paket-harga-realisasi"
                            className="block font-semibold text-slate-700 mb-1"
                          >
                            Harga Realisasi (At Cost)
                          </label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 font-semibold">
                              Rp
                            </span>
                            <input
                              id="paket-harga-realisasi"
                              type="text"
                              inputMode="numeric"
                              value={hargaRealisasiText}
                              onChange={(e) => handleHargaRealisasiChange(e.target.value)}
                              placeholder="0"
                              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 text-slate-900"
                            />
                          </div>
                          <p className="text-[10px] text-slate-500 mt-1 tabular-nums">
                            {hargaRealisasi !== undefined
                              ? `Bukti SPJ riil: ${formatRupiah(hargaRealisasi)}`
                              : 'Sesuai kuitansi/nota riil (opsional sebelum SPJ)'}
                          </p>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Live Perpres 33/2020 & At Cost Summary */}
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-[11px] tabular-nums">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {maminSummary.satuanSummary && (
                        <>
                          <span>
                            Total Pemakaian:{' '}
                            <strong className="text-slate-900">
                              {maminSummary.satuanSummary}
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>
                        Estimasi SHS:{' '}
                        <strong className="text-slate-900">
                          {maminSummary.estimasiTotal !== undefined
                            ? formatRupiah(maminSummary.estimasiTotal)
                            : '-'}
                        </strong>
                      </span>
                      {maminSummary.hargaRealisasi !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            Total Realisasi:{' '}
                            <strong
                              className={
                                maminSummary.melebihiEstimasi || maminSummary.hasExceedingItemShs
                                  ? 'text-rose-700'
                                  : 'text-emerald-700'
                              }
                            >
                              {formatRupiah(maminSummary.hargaRealisasi)}
                            </strong>
                          </span>
                        </>
                      )}
                      {!showMultiRowMaminTable && maminSummary.realisasiPerPax !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {isPaketSuvenir ? 'Realisasi / Unit:' : 'Realisasi / Pax:'}{' '}
                            <strong
                              className={
                                maminSummary.melebihiHargaPerPax
                                  ? 'text-rose-700'
                                  : 'text-emerald-700'
                              }
                            >
                              {formatRupiah(maminSummary.realisasiPerPax)}/
                              {isPaketSuvenir ? 'unit' : 'pax'}
                            </strong>
                          </span>
                        </>
                      )}
                      {maminSummary.selisihEstimasi !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              maminSummary.melebihiEstimasi
                                ? 'text-rose-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {maminSummary.melebihiEstimasi
                              ? `Melebihi SHS: +${formatRupiah(Math.abs(maminSummary.selisihEstimasi))}`
                              : `Hemat / Efisiensi: ${formatRupiah(maminSummary.selisihEstimasi)}`}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {maminSummary.hargaRealisasi !== undefined && (
                        <button
                          type="button"
                          onClick={() => handleApplyMaminValueToKontrak(maminSummary.hargaRealisasi!)}
                          className="px-2 py-1 rounded-md border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-semibold transition-colors"
                        >
                          Pakai Realisasi ke Nilai Kontrak
                        </button>
                      )}
                      {maminSummary.estimasiTotal !== undefined && maminSummary.estimasiTotal > 0 && (
                        <button
                          type="button"
                          onClick={() => handleApplyMaminValueToKontrak(maminSummary.estimasiTotal!)}
                          className="px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-semibold transition-colors"
                        >
                          Pakai Estimasi ke Nilai Kontrak
                        </button>
                      )}
                    </div>
                  </div>

                  {(maminSummary.melebihiEstimasi ||
                    maminSummary.hasExceedingItemShs ||
                    sharedRekeningUsage?.isOverPax ||
                    (!showMultiRowMaminTable &&
                      selectedRekening?.hargaPerPax !== undefined &&
                      hargaPerPax !== undefined &&
                      hargaPerPax > selectedRekening.hargaPerPax) ||
                    (selectedRekening &&
                      typeof (maminSummary.hargaRealisasi ?? maminSummary.estimasiTotal) ===
                        'number' &&
                      (maminSummary.hargaRealisasi ?? maminSummary.estimasiTotal)! >
                        selectedRekening.paguAnggaran)) && (
                    <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-start gap-1.5 font-medium">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                      <span>
                        {sharedRekeningUsage?.hasOverItemQuota
                          ? `Akumulasi volume pemakaian pada salah satu komponen ${
                              isPaketSuvenir ? 'Souvenir/Cendera Mata' : 'makanan & minuman'
                            } melebihi kuota tahunan pada Kode Rekening ini.`
                          : sharedRekeningUsage?.isOverPax
                          ? `Akumulasi jumlah ${isPaketSuvenir ? 'unit' : 'pax'} seluruh kegiatan (${sharedRekeningUsage.totalPaxUsed.toLocaleString('id-ID')} ${isPaketSuvenir ? 'unit' : 'pax'}) melebihi kuota tahunan Kode Rekening (${sharedRekeningUsage.kuotaPaxRekening?.toLocaleString('id-ID')} ${isPaketSuvenir ? 'unit' : 'pax'}).`
                          : !showMultiRowMaminTable &&
                            selectedRekening?.hargaPerPax !== undefined &&
                            hargaPerPax !== undefined &&
                            hargaPerPax > selectedRekening.hargaPerPax
                          ? `Harga / ${isPaketSuvenir ? 'Unit' : 'Pax'} kegiatan (${formatRupiah(hargaPerPax)}) melebihi batas SHS Master Rekening (${formatRupiah(selectedRekening.hargaPerPax)}/${isPaketSuvenir ? 'unit' : 'pax'}).`
                          : maminSummary.hasExceedingItemShs || maminSummary.melebihiEstimasi
                          ? 'Harga Realisasi melampaui batas tertinggi SHS (Volume × Harga Satuan). Pastikan sesuai Perkada SHS/SBU (Perpres 33/2020).'
                          : `Total belanja ${
                              isPaketSuvenir ? 'Souvenir/Cendera Mata' : 'konsumsi'
                            } melebihi sisa/pagu anggaran Kode Rekening terpilih.`}
                      </span>
                    </div>
                  )}

                  <p className="text-[10px] text-slate-500">
                    Kelengkapan SPJ wajib: Nota/Kuitansi penyedia, Undangan/Tanda Terima, Daftar Hadir sesuai volume riil, Notulen/Laporan, dan Dokumentasi foto kegiatan.
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="paket-nilai-anggaran"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Pagu Anggaran {selectedRekening ? 'Rekening (1x)' : '(Sesuai Kode Rekening)'}{' '}
                  <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 font-mono font-semibold">
                    Rp
                  </span>
                  <input
                    id="paket-nilai-anggaran"
                    type="text"
                    inputMode="numeric"
                    readOnly
                    aria-readonly="true"
                    value={
                      selectedRekening
                        ? selectedRekening.paguAnggaran.toLocaleString('id-ID')
                        : isLegacyUnlinkedEdit
                        ? nilaiAnggaranText
                        : ''
                    }
                    placeholder={
                      selectedRekening || isLegacyUnlinkedEdit
                        ? '0'
                        : 'Pilih Kode Rekening terlebih dahulu'
                    }
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-slate-100 text-slate-800 font-semibold font-mono tabular-nums cursor-not-allowed focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                  {selectedRekening
                    ? `Terkunci sesuai ${selectedRekening.kodeRekening} (TA ${selectedRekening.tahunAnggaran}): ${formatRupiah(selectedRekening.paguAnggaran)}`
                    : isLegacyUnlinkedEdit
                    ? `Pagu data lama: ${formatRupiah(nilaiAnggaran)} (pilih Kode Rekening untuk sinkronisasi TA)`
                    : 'Otomatis terisi & terkunci sesuai Kode Rekening TA terpilih'}
                </p>
              </div>

              <div>
                <label
                  htmlFor="paket-hps"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Harga Perkiraan Sendiri / HPS (Rp)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 font-mono font-semibold">
                    Rp
                  </span>
                  <input
                    id="paket-hps"
                    type="text"
                    inputMode="numeric"
                    value={hpsText}
                    onChange={(e) => handleHpsInputChange(e.target.value)}
                    placeholder="0"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 text-slate-900"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                  {hps !== undefined
                    ? `Terbaca: ${formatRupiah(hps)}`
                    : 'Opsional (Rp)'}
                </p>
              </div>

              <div>
                <label
                  htmlFor="paket-nilai-kontrak"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Nilai Kontrak / Realisasi (Rp)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 font-mono font-semibold">
                    Rp
                  </span>
                  <input
                    id="paket-nilai-kontrak"
                    type="text"
                    inputMode="numeric"
                    value={nilaiKontrakText}
                    onChange={(e) => handleNilaiKontrakInputChange(e.target.value)}
                    placeholder="0"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 text-slate-900"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                  {nilaiKontrak !== undefined
                    ? `Terbaca: ${formatRupiah(nilaiKontrak)}`
                    : 'Opsional (Rp)'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="paket-tanggal-mulai"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Tanggal Mulai <span className="text-rose-600">*</span>
                </label>
                <input
                  id="paket-tanggal-mulai"
                  type="date"
                  required
                  value={tanggalMulai}
                  onChange={(e) => setTanggalMulai(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900"
                />
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  {tanggalMulai
                    ? `${formatTanggalDisplay(tanggalMulai)} (${formatTanggalDdMmYyyy(tanggalMulai)})`
                    : 'Format DD-MM-YYYY'}
                </p>
              </div>

              <div>
                <label
                  htmlFor="paket-durasi-hari"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Durasi (Hari Kalender) <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <input
                    id="paket-durasi-hari"
                    type="number"
                    min={1}
                    max={MAX_DURASI_HARI_KERJA}
                    step={1}
                    required
                    value={durasiHariText}
                    onChange={(e) => setDurasiHariText(e.target.value)}
                    placeholder="30"
                    className="w-full pl-3 pr-24 py-2 rounded-lg border border-slate-300 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-500 pointer-events-none">
                    hari kalender
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Tanggal Mulai dihitung sebagai hari ke-1 (Senin–Minggu)
                </p>
              </div>

              <div>
                <label
                  htmlFor="paket-tanggal-selesai"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Tanggal Selesai <span className="text-slate-400 font-normal">(Otomatis)</span>
                </label>
                <input
                  id="paket-tanggal-selesai"
                  type="text"
                  readOnly
                  aria-readonly="true"
                  value={computedTanggalSelesai ? formatTanggalDisplay(computedTanggalSelesai) : '-'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-100 font-semibold tabular-nums text-slate-800 cursor-not-allowed focus:outline-none"
                />
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  {computedTanggalSelesai
                    ? `DD-MM-YYYY: ${formatTanggalDdMmYyyy(computedTanggalSelesai)}`
                    : 'Otomatis: Tanggal Mulai (hari ke-1) + Durasi'}
                </p>
              </div>
            </div>


            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label
                  htmlFor="paket-kode-rup"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Kode RUP
                </label>
                <input
                  id="paket-kode-rup"
                  type="text"
                  maxLength={100}
                  value={kodeRup}
                  onChange={(e) => setKodeRup(e.target.value)}
                  placeholder="Contoh: 51234567"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="paket-nomor-kontrak"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Nomor Kontrak / SPK
                </label>
                <input
                  id="paket-nomor-kontrak"
                  type="text"
                  value={nomorKontrak}
                  onChange={(e) => setNomorKontrak(e.target.value)}
                  placeholder="Opsional"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="paket-penyedia"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Penyedia / Pelaksana
                </label>
                <input
                  id="paket-penyedia"
                  type="text"
                  value={penyedia}
                  onChange={(e) => setPenyedia(e.target.value)}
                  placeholder="Nama konsultan / badan usaha / tim"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="paket-pic"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Penanggung Jawab (PIC)
                </label>
                <select
                  id="paket-pic"
                  value={picNama}
                  onChange={(e) => setPicNama(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900"
                >
                  <option value="">-- Pilih Personel PIC --</option>
                  {personelList.map((p) => (
                    <option key={p.id} value={p.nama}>
                      {p.nama}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Section 2: Template Tahapan Otomatis & Custom Workflow */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  2. Alur Tahapan Pekerjaan ({tahapan.length} Tahap)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Otomatis terisi sesuai jenis pelaksanaan{' '}
                  <span className="font-semibold text-slate-700">{jenisPelaksanaan}</span> · Tetap
                  dapat diubah, ditambah, diurutkan, atau dihapus secara manual.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleResetTemplate}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Muat Template {jenisPelaksanaan}</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddStage}
                  disabled={tahapan.length >= 30}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Tahapan</span>
                </button>
              </div>
            </div>

            {/* Tahapan Pencairan dalam Alur Tahapan Pekerjaan */}
            {skemaPembayaran === 'Sekaligus' ? (
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <label
                    htmlFor="paket-status-pencairan"
                    className="block font-semibold text-slate-800"
                  >
                    Tahapan Pencairan (Pembayaran Sekaligus)
                  </label>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Status dan tanggal pencairan anggaran penuh sebagai bagian dari alur tahapan pekerjaan.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full lg:w-auto shrink-0">
                  <div className="sm:w-36">
                    <label
                      htmlFor="paket-status-pencairan"
                      className="block text-[10px] font-semibold text-slate-600 mb-1"
                    >
                      Status Pencairan
                    </label>
                    <select
                      id="paket-status-pencairan"
                      value={statusPencairan}
                      onChange={(e) =>
                        handleStatusPencairanSekaligusChange(e.target.value as StatusPencairan)
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900 font-medium"
                    >
                      {STATUS_PENCAIRAN_LIST.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:w-44">
                    <label
                      htmlFor="paket-tanggal-pencairan"
                      className="block text-[10px] font-semibold text-slate-600 mb-1"
                    >
                      Tanggal Pencairan
                    </label>
                    <input
                      id="paket-tanggal-pencairan"
                      type="date"
                      value={tanggalPencairan}
                      onChange={(e) => setTanggalPencairan(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900"
                    />
                    {tanggalPencairan && (
                      <p className="text-[10px] text-emerald-700 mt-0.5 tabular-nums">
                        {formatTanggalDisplay(tanggalPencairan)}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-3"
                data-testid="termin-pencairan-editor"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">
                      Daftar Termin Pencairan ({terminPencairan.length} Termin)
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                      Status gabungan:{' '}
                      <span className="font-semibold text-indigo-800">
                        {terminSummary.summaryLabel}
                      </span>{' '}
                      · Akumulasi cair {terminSummary.totalPersenCair}%
                      {terminSummary.sudahCount > 0 && terminSummary.hasNominalCair && (
                        <>
                          {' '}
                          ·{' '}
                          <span className="font-mono font-bold text-emerald-700">
                            Sudah Dibayar: {formatRupiah(terminSummary.totalNilaiCair)}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddTermin}
                    disabled={terminPencairan.length >= MAX_TERMIN_PEKERJAAN}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-[11px] font-semibold transition-colors whitespace-nowrap self-start sm:self-auto"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Termin</span>
                  </button>
                </div>

                <div className="hidden lg:flex items-center gap-2 px-2.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  <div className="flex-1 min-w-0 pl-8">Nama Termin</div>
                  <div className="w-[68px] text-center">Persen</div>
                  <div className="w-[136px]">Nilai (Rp)</div>
                  <div className="w-[92px]">Status</div>
                  <div className="w-[142px]">Tanggal Pencairan</div>
                  <div className="w-[30px]" />
                </div>

                <div className="space-y-2">
                  {terminPencairan.map((tr, idx) => (
                    <div
                      key={tr.id}
                      data-testid={`termin-row-${idx}`}
                      className="p-2.5 rounded-xl border border-slate-200 bg-white grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-center gap-2"
                    >
                      <div className="sm:col-span-2 lg:flex-1 flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-md bg-indigo-700 text-white font-mono font-bold text-[11px] flex items-center justify-center shrink-0 tabular-nums">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          aria-label={`Nama Termin ${idx + 1}`}
                          value={tr.nama}
                          onChange={(e) =>
                            handleTerminFieldChange(tr.id, { nama: e.target.value })
                          }
                          placeholder={`Termin ${idx + 1}`}
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>

                      <div className="lg:w-[68px] shrink-0">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            aria-label={`Persentase Termin ${idx + 1}`}
                            value={tr.persentase ?? ''}
                            onChange={(e) => {
                              const val = e.target.value.trim();
                              handleTerminFieldChange(tr.id, {
                                persentase: val === '' ? undefined : Number(val),
                              });
                            }}
                            placeholder="%"
                            className="w-full pl-2 pr-5 py-1.5 rounded-lg border border-slate-300 font-mono tabular-nums text-[11px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                          <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 pointer-events-none">
                            %
                          </span>
                        </div>
                      </div>

                      <div className="lg:w-[136px] shrink-0">
                        <div className="relative">
                          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-400 pointer-events-none">
                            Rp
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`Nilai Rupiah Termin ${idx + 1}`}
                            value={
                              typeof tr.nilaiRupiah === 'number'
                                ? tr.nilaiRupiah.toLocaleString('id-ID')
                                : ''
                            }
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              handleTerminFieldChange(tr.id, {
                                nilaiRupiah: raw === '' ? undefined : parseRupiahInput(raw),
                              });
                            }}
                            placeholder="Nilai Rp"
                            className="w-full pl-7 pr-2 py-1.5 rounded-lg border border-slate-300 font-mono tabular-nums text-[11px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </div>
                      </div>

                      <div className="lg:w-[92px] shrink-0">
                        <select
                          aria-label={`Status Termin ${idx + 1}`}
                          value={tr.status}
                          onChange={(e) =>
                            handleTerminFieldChange(tr.id, {
                              status: e.target.value as StatusPencairan,
                            })
                          }
                          className={`w-full px-2 py-1.5 rounded-lg border text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                            tr.status === 'Sudah'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : 'border-slate-300 bg-white text-slate-800'
                          }`}
                        >
                          {STATUS_PENCAIRAN_LIST.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="lg:w-[142px] shrink-0">
                        <input
                          type="date"
                          aria-label={`Tanggal Pencairan Termin ${idx + 1}`}
                          title="Tanggal Pencairan Termin"
                          value={tr.tanggalCair || ''}
                          onChange={(e) =>
                            handleTerminFieldChange(tr.id, {
                              tanggalCair: e.target.value || undefined,
                            })
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-mono tabular-nums text-[11px] text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>

                      <div className="flex justify-end shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDeleteTermin(tr.id)}
                          disabled={terminPencairan.length <= 1}
                          aria-label={`Hapus termin ${idx + 1}`}
                          title="Hapus termin"
                          className="p-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-40 text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2" data-testid="workflow-stages-editor">
              {tahapan.map((stage, idx) => (
                <div
                  key={stage.id}
                  data-testid={`workflow-stage-row-${idx}`}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center gap-2"
                >
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="w-6 h-6 rounded-md bg-slate-900 text-white font-mono font-bold text-[11px] flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      aria-label={`Nama Tahap ${idx + 1}`}
                      value={stage.nama}
                      onChange={(e) => handleStageNameChange(stage.id, e.target.value)}
                      placeholder={`Nama tahap ke-${idx + 1}`}
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Status Tahap ${idx + 1}`}
                      value={stage.status}
                      onChange={(e) =>
                        handleStageStatusChange(stage.id, e.target.value as StatusTahapPekerjaan)
                      }
                      className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-[11px] font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="belum_mulai">Belum Mulai</option>
                      <option value="sedang_berjalan">Sedang Berjalan</option>
                      <option value="selesai">Selesai</option>
                    </select>

                    <input
                      type="date"
                      aria-label={`Target Tanggal Tahap ${idx + 1}`}
                      title="Target tanggal tahap (opsional)"
                      value={stage.tanggalTarget || ''}
                      onChange={(e) => handleStageTargetChange(stage.id, e.target.value)}
                      className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-mono tabular-nums text-[11px] focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMoveStage(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Naikkan urutan tahap ${idx + 1}`}
                        title="Naikkan urutan"
                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-600"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveStage(idx, 1)}
                        disabled={idx === tahapan.length - 1}
                        aria-label={`Turunkan urutan tahap ${idx + 1}`}
                        title="Turunkan urutan"
                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-600"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteStage(stage.id)}
                        disabled={tahapan.length <= 1}
                        aria-label={`Hapus tahap ${idx + 1}`}
                        title="Hapus tahapan"
                        className="p-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-40 text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Catatan Tambahan */}
          <div>
            <label htmlFor="paket-catatan" className="block font-semibold text-slate-700 mb-1">
              Catatan / Keterangan Tambahan
            </label>
            <textarea
              id="paket-catatan"
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Catatan kendala, lokasi pekerjaan, atau informasi tambahan (opsional)"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900"
            />
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2">
            <div>
              {isEditing && initialPaket && onDeletePaket && (
                confirmDelete ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleDeleteCurrent}
                      disabled={isDeleting || isSaving}
                      className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-semibold transition-colors"
                    >
                      {isDeleting ? 'Menghapus...' : 'Ya, Hapus Paket'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      disabled={isDeleting}
                      className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition-colors"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    disabled={isSaving}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 font-semibold transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Hapus Paket</span>
                  </button>
                )
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving || isDeleting}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSaving || isDeleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold shadow-sm transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>
                  {isSaving
                    ? 'Menyimpan...'
                    : isEditing
                    ? 'Simpan Perubahan Paket'
                    : 'Simpan Paket Pekerjaan'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
