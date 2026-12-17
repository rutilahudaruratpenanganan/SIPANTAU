import type {
  AgendaEvent,
  AgendaKategori,
  PaketPekerjaan,
  Personel,
  RekeningAnggaran,
  SubKegiatanMaster,
  SuratMasuk,
  TahapTindakLanjutId,
} from '../types/index.ts';
import { calculateDashboardStats, TAHAP_TINDAK_LANJUT } from './disposisiLogic.ts';
import {
  AGENDA_KATEGORI_LIST,
  NAMA_BULAN,
  addDaysIso,
  getUpcomingAgendaEvents,
  normalizeAgendaStatus,
} from './agendaLogic.ts';
import type { TahunAnggaranFilter } from './tahunAnggaranLogic.ts';
import {
  buildPaketSubKegiatanLookup,
  calculatePekerjaanStats,
  computePaketProgress,
  extractSubKegiatanPrefix,
  PaketOverallStatus,
  resolvePaketPaguInfo,
  resolvePaketSubKegiatanMeta,
  summarizePaketByJenis,
  summarizeRekeningAnggaran,
  summarizeTerminPencairan,
  JenisPelaksanaanSummary,
} from './pekerjaanLogic.ts';

export interface DonutSegmentInput {
  key: string;
  label: string;
  count: number;
  color: string;
}

export interface DonutSegmentArc extends DonutSegmentInput {
  pct: number;
  dashLength: number;
  dashOffset: number;
}

export interface PersuratanStageSummary {
  id: TahapTindakLanjutId;
  shortLabel: string;
  nama: string;
  aktifCount: number;
  selesaiCount: number;
  totalCount: number;
}

export interface PersonelDisposisiBreakdown {
  nama: string;
  total: number;
  aktif: number;
  selesai: number;
}

export interface AgendaKategoriSummary {
  kategori: AgendaKategori;
  count: number;
  aktifCount: number;
  pct: number;
  color: string;
}

export interface PaketHighlightItem {
  id: string;
  judul: string;
  subKegiatan: string;
  jenisPelaksanaan: string;
  persentase: number;
  overallStatus: PaketOverallStatus;
  tenggatWaktu: string;
  nilaiKontrak: number;
  nilaiSudahCair: number;
}

export interface MonthlyActivityPoint {
  monthIndex: number; // 0..11
  shortLabel: string; // Jan..Des
  suratCount: number;
  suratSelesaiCount: number;
  agendaCount: number;
  agendaAktifCount: number;
}

export interface DailyActivityPoint {
  day: number; // 1..31
  isoDate: string; // YYYY-MM-DD
  suratCount: number;
  suratSelesaiCount: number;
  agendaCount: number;
  agendaAktifCount: number;
}

export interface MonthOptionSummary {
  monthKey: string; // YYYY-MM
  label: string; // e.g. "Desember 2026"
  shortLabel: string; // e.g. "Des 2026"
  suratCount: number;
  agendaCount: number;
}

export interface MonthlyDailyActivitySummary {
  monthKey: string;
  monthLabel: string;
  daysInMonth: number;
  days: DailyActivityPoint[];
  totalSurat: number;
  totalSuratSelesai: number;
  totalAgenda: number;
  totalAgendaAktif: number;
  maxDailyValue: number;
}

export interface SubKegiatanCapaianItem {
  groupKey: string;
  kodeSubKegiatan?: string;
  namaSubKegiatan: string;
  jumlahRekening: number;
  jumlahPaket: number;
  paketSelesai: number;
  paguTotal: number;
  totalNilaiKontrak: number;
  totalSudahCair: number;
  sisaPagu: number;
  sisaKontrak: number;
  persentaseCapaian: number;
  persentaseKontrak: number;
  rataRataProgresFisik: number;
}

export interface SubKegiatanRingkasanTotal {
  jumlahSubKegiatan: number;
  paguTotal: number;
  totalNilaiKontrak: number;
  totalSudahCair: number;
  sisaPagu: number;
  sisaKontrak: number;
  persentaseCapaianTotal: number;
  persentaseKontrakTotal: number;
  items: SubKegiatanCapaianItem[];
}

export interface ExecutiveSummaryData {
  persuratan: {
    total: number;
    selesai: number;
    aktif: number;
    perluDisposisi: number;
    sedangDiproses: number;
    denganSuratKeluar: number;
    dalamPesona: number;
    terlambatTenggat: number;
    mendekatiTenggat: number;
    persentaseSelesai: number;
    persentaseSuratKeluar: number;
    tahapDistribution: PersuratanStageSummary[];
    personelBreakdown: PersonelDisposisiBreakdown[];
    donutSegments: DonutSegmentArc[];
  };
  agenda: {
    total: number;
    aktifTotal: number;
    terjadwal: number;
    dijadwalkanUlang: number;
    dibatalkan: number;
    hariIni: number;
    hariIniAktif: number;
    tujuhHariKeDepan: number;
    hariAktif: number;
    persentaseAktif: number;
    kategoriDistribution: AgendaKategoriSummary[];
    statusDonutSegments: DonutSegmentArc[];
    upcomingEvents: AgendaEvent[];
  };
  pekerjaan: {
    totalPaket: number;
    jumlahRekeningUnik: number;
    selesai: number;
    sedangBerjalan: number;
    terlambat: number;
    belumMulai: number;
    mendekatiTenggat: number;
    rataRataProgres: number;
    persentasePaketSelesai: number;
    totalAnggaran: number;
    totalNilaiKontrak: number;
    totalNilaiSudahCair: number;
    sisaPaguTotal: number;
    sudahCairCount: number;
    belumCairCount: number;
    persentaseKontrakDariPagu: number;
    persentaseCairDariKontrak: number;
    persentaseCairDariPagu: number;
    byJenis: JenisPelaksanaanSummary[];
    statusDonutSegments: DonutSegmentArc[];
    paketHighlights: PaketHighlightItem[];
    subKegiatanRingkasan: SubKegiatanRingkasanTotal;
  };
  monthlyActivity: MonthlyActivityPoint[];
  maxMonthlyValue: number;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agt',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const SHORT_TAHAP_LABELS: Record<TahapTindakLanjutId, string> = {
  1: 'T1 · Disposisi Kabid',
  2: 'T2 · Diterima Katim',
  3: 'T3 · Disposisi Tim',
  4: 'T4 · Draft Tanggapan',
  5: 'T5 · Asistensi Katim',
  6: 'T6 · Asistensi Kabid',
  7: 'T7 · Proses PESONA',
};

const AGENDA_KATEGORI_COLORS: Record<AgendaKategori, string> = {
  'Rapat Koordinasi': '#2563EB',
  'Tinjauan Lapangan': '#059669',
  Asistensi: '#D97706',
  Audiensi: '#7C3AED',
  Konsultasi: '#0891B2',
  Lainnya: '#475569',
};

function parseIsoDateOnly(value?: string): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }
  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  return null;
}

function extractMonthIndexFromDate(value?: string): number | null {
  const iso = parseIsoDateOnly(value);
  if (!iso) return null;
  const m = Number(iso.slice(5, 7));
  if (Number.isInteger(m) && m >= 1 && m <= 12) {
    return m - 1;
  }
  return null;
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function formatRupiahCompact(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';
  if (abs >= 1_000_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000_000).toFixed(2).replace('.', ',')} T`;
  }
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    const jt = abs / 1_000_000;
    const formatted = jt >= 100 ? jt.toFixed(0) : jt.toFixed(1).replace('.', ',');
    return `${sign}Rp ${formatted} Jt`;
  }
  return `${sign}Rp ${abs.toLocaleString('id-ID')}`;
}

export function formatPersenId(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

function roundPersen2(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  return Math.round((numerator / denominator) * 10_000) / 100;
}

export function computeSubKegiatanRingkasan(params: {
  paketList: PaketPekerjaan[];
  rekeningList: RekeningAnggaran[];
  subKegiatanList?: SubKegiatanMaster[];
  todayIso: string;
}): SubKegiatanRingkasanTotal {
  const { paketList, rekeningList, subKegiatanList = [], todayIso } = params;

  const rekSummaries = summarizeRekeningAnggaran(
    rekeningList,
    paketList,
    todayIso,
    subKegiatanList
  );
  const subLookup = buildPaketSubKegiatanLookup(
    paketList,
    rekeningList,
    subKegiatanList,
    todayIso
  );

  interface Bucket {
    groupKey: string;
    kodeSubKegiatan?: string;
    namaSubKegiatan: string;
    jumlahRekening: number;
    jumlahPaket: number;
    paketSelesai: number;
    paguTotal: number;
    totalNilaiKontrak: number;
    totalSudahCair: number;
    sumFisikPct: number;
  }

  const bucketMap = new Map<string, Bucket>();
  const rekIdToGroupKey = new Map<string, string>();
  const seenUnlinkedPaguKeys = new Set<string>();
  const masterKodeByGroupKey = new Map<string, string>();

  for (const m of subKegiatanList) {
    const cleanNama = (m.nama || '').trim();
    const cleanKode = (m.kodeSubKegiatan || '').trim();
    if (cleanNama && cleanKode) {
      masterKodeByGroupKey.set(`name:${cleanNama.toLowerCase()}`, cleanKode);
    }
  }

  const ensureBucket = (
    groupKey: string,
    namaSubKegiatan: string,
    kodeSubKegiatan?: string
  ): Bucket => {
    const resolvedKode = kodeSubKegiatan || masterKodeByGroupKey.get(groupKey);
    const existing = bucketMap.get(groupKey);
    if (existing) {
      if (!existing.kodeSubKegiatan && resolvedKode) {
        existing.kodeSubKegiatan = resolvedKode;
      }
      return existing;
    }
    const created: Bucket = {
      groupKey,
      kodeSubKegiatan: resolvedKode,
      namaSubKegiatan,
      jumlahRekening: 0,
      jumlahPaket: 0,
      paketSelesai: 0,
      paguTotal: 0,
      totalNilaiKontrak: 0,
      totalSudahCair: 0,
      sumFisikPct: 0,
    };
    bucketMap.set(groupKey, created);
    return created;
  };

  for (const rs of rekSummaries) {
    const bucket = ensureBucket(
      rs.subKegiatanGroupKey,
      rs.subKegiatanLabel,
      rs.subKegiatanPrefix
    );
    bucket.jumlahRekening += 1;
    bucket.paguTotal += Number.isFinite(rs.rekening.paguAnggaran) ? rs.rekening.paguAnggaran : 0;
    bucket.totalNilaiKontrak += rs.totalNilaiKontrak;
    bucket.totalSudahCair += rs.totalSudahCair;
    rekIdToGroupKey.set(rs.rekening.id, rs.subKegiatanGroupKey);
  }

  for (const pkt of paketList) {
    const paguInfo = resolvePaketPaguInfo(pkt, rekeningList);
    const progress = computePaketProgress(pkt, todayIso);

    if (paguInfo.rekening && rekIdToGroupKey.has(paguInfo.rekening.id)) {
      const groupKey = rekIdToGroupKey.get(paguInfo.rekening.id)!;
      const bucket = bucketMap.get(groupKey)!;
      bucket.jumlahPaket += 1;
      bucket.sumFisikPct += progress.persentase;
      if (progress.overallStatus === 'selesai') {
        bucket.paketSelesai += 1;
      }
      continue;
    }

    // Fallback for packets without a matching master RekeningAnggaran
    const meta = resolvePaketSubKegiatanMeta(pkt, rekeningList, subLookup);
    const cleanKode =
      meta.prefix || extractSubKegiatanPrefix(paguInfo.kodeRekening || pkt.kodeRekening) || undefined;
    const bucket = ensureBucket(meta.key, meta.label, cleanKode);

    if (!seenUnlinkedPaguKeys.has(paguInfo.dedupeKey)) {
      seenUnlinkedPaguKeys.add(paguInfo.dedupeKey);
      bucket.paguTotal += Number.isFinite(paguInfo.paguAnggaran) ? paguInfo.paguAnggaran : 0;
    }

    const kontrakVal =
      typeof pkt.nilaiKontrak === 'number' && Number.isFinite(pkt.nilaiKontrak)
        ? pkt.nilaiKontrak
        : 0;
    bucket.totalNilaiKontrak += kontrakVal;
    bucket.totalSudahCair += summarizeTerminPencairan(pkt).totalNilaiCair;
    bucket.jumlahPaket += 1;
    bucket.sumFisikPct += progress.persentase;
    if (progress.overallStatus === 'selesai') {
      bucket.paketSelesai += 1;
    }
  }

  const items: SubKegiatanCapaianItem[] = Array.from(bucketMap.values())
    .sort((a, b) => {
      if (a.groupKey === '__unassigned__' && b.groupKey !== '__unassigned__') return 1;
      if (b.groupKey === '__unassigned__' && a.groupKey !== '__unassigned__') return -1;
      const keyA = a.kodeSubKegiatan || a.namaSubKegiatan;
      const keyB = b.kodeSubKegiatan || b.namaSubKegiatan;
      const cmp = keyA.localeCompare(keyB, 'id-ID');
      if (cmp !== 0) return cmp;
      return a.namaSubKegiatan.localeCompare(b.namaSubKegiatan, 'id-ID');
    })
    .map((b) => ({
      groupKey: b.groupKey,
      kodeSubKegiatan: b.kodeSubKegiatan,
      namaSubKegiatan: b.namaSubKegiatan,
      jumlahRekening: b.jumlahRekening,
      jumlahPaket: b.jumlahPaket,
      paketSelesai: b.paketSelesai,
      paguTotal: b.paguTotal,
      totalNilaiKontrak: b.totalNilaiKontrak,
      totalSudahCair: b.totalSudahCair,
      sisaPagu: b.paguTotal - b.totalSudahCair,
      sisaKontrak: b.paguTotal - b.totalNilaiKontrak,
      persentaseCapaian: roundPersen2(b.totalSudahCair, b.paguTotal),
      persentaseKontrak: roundPersen2(b.totalNilaiKontrak, b.paguTotal),
      rataRataProgresFisik: b.jumlahPaket > 0 ? Math.round(b.sumFisikPct / b.jumlahPaket) : 0,
    }));

  const paguTotal = items.reduce((acc, it) => acc + it.paguTotal, 0);
  const totalNilaiKontrak = items.reduce((acc, it) => acc + it.totalNilaiKontrak, 0);
  const totalSudahCair = items.reduce((acc, it) => acc + it.totalSudahCair, 0);

  return {
    jumlahSubKegiatan: items.length,
    paguTotal,
    totalNilaiKontrak,
    totalSudahCair,
    sisaPagu: paguTotal - totalSudahCair,
    sisaKontrak: paguTotal - totalNilaiKontrak,
    persentaseCapaianTotal: roundPersen2(totalSudahCair, paguTotal),
    persentaseKontrakTotal: roundPersen2(totalNilaiKontrak, paguTotal),
    items,
  };
}

export function buildDonutArcs(
  segments: DonutSegmentInput[],
  radius = 44
): DonutSegmentArc[] {
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.count), 0);

  if (total <= 0) {
    return segments.map((s) => ({
      ...s,
      count: Math.max(0, s.count),
      pct: 0,
      dashLength: 0,
      dashOffset: 0,
    }));
  }

  let accumulated = 0;
  return segments.map((s) => {
    const safeCount = Math.max(0, s.count);
    const fraction = safeCount / total;
    const dashLength = fraction * circumference;
    const dashOffset = -accumulated;
    accumulated += dashLength;
    return {
      ...s,
      count: safeCount,
      pct: Math.round(fraction * 100),
      dashLength,
      dashOffset,
    };
  });
}

export function computeExecutiveSummary(params: {
  suratList: SuratMasuk[];
  agendaList: AgendaEvent[];
  paketList: PaketPekerjaan[];
  rekeningList: RekeningAnggaran[];
  subKegiatanList?: SubKegiatanMaster[];
  personelList: Personel[];
  todayIso: string;
}): ExecutiveSummaryData {
  const {
    suratList,
    agendaList,
    paketList,
    rekeningList,
    subKegiatanList = [],
    personelList,
    todayIso,
  } = params;

  // 1. PERSURATAN & DISPOSISI
  const suratStats = calculateDashboardStats(suratList, personelList);
  const stageAktifCounts: Record<TahapTindakLanjutId, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
    7: 0,
  };
  const stageSelesaiCounts: Record<TahapTindakLanjutId, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
    7: 0,
  };

  let terlambatTenggat = 0;
  let mendekatiTenggat = 0;
  const personelAktifMap = new Map<string, number>();
  const personelSelesaiMap = new Map<string, number>();

  for (const p of personelList) {
    personelAktifMap.set(p.nama, 0);
    personelSelesaiMap.set(p.nama, 0);
  }

  for (const s of suratList) {
    if (s.tahapSaatIni in stageAktifCounts) {
      if (s.statusSelesai) {
        stageSelesaiCounts[s.tahapSaatIni] += 1;
      } else {
        stageAktifCounts[s.tahapSaatIni] += 1;
      }
    }

    if (!s.statusSelesai && s.tenggatWaktu) {
      const tenggatIso = parseIsoDateOnly(s.tenggatWaktu);
      if (tenggatIso) {
        const delta = diffDaysIso(todayIso, tenggatIso);
        if (delta < 0) {
          terlambatTenggat += 1;
        } else if (delta <= 3) {
          mendekatiTenggat += 1;
        }
      }
    }

    for (const nama of s.penerimaDisposisiNama || []) {
      const clean = nama.trim();
      if (!clean) continue;
      if (s.statusSelesai) {
        personelSelesaiMap.set(clean, (personelSelesaiMap.get(clean) || 0) + 1);
      } else {
        personelAktifMap.set(clean, (personelAktifMap.get(clean) || 0) + 1);
      }
    }
  }

  const tahapIds: TahapTindakLanjutId[] = [1, 2, 3, 4, 5, 6, 7];
  const tahapDistribution: PersuratanStageSummary[] = tahapIds.map((id) => {
    const aktifCount = stageAktifCounts[id];
    const selesaiCount = stageSelesaiCounts[id];
    return {
      id,
      shortLabel: SHORT_TAHAP_LABELS[id],
      nama: TAHAP_TINDAK_LANJUT[id].nama,
      aktifCount,
      selesaiCount,
      totalCount: aktifCount + selesaiCount,
    };
  });

  const personelNames = new Set<string>([
    ...personelAktifMap.keys(),
    ...personelSelesaiMap.keys(),
  ]);
  const personelBreakdown: PersonelDisposisiBreakdown[] = Array.from(personelNames)
    .map((nama) => {
      const aktif = personelAktifMap.get(nama) || 0;
      const selesai = personelSelesaiMap.get(nama) || 0;
      return {
        nama,
        aktif,
        selesai,
        total: aktif + selesai,
      };
    })
    .sort((a, b) => b.total - a.total || b.aktif - a.aktif || a.nama.localeCompare(b.nama));

  const sedangDiproses = Math.max(0, suratStats.totalAktif - suratStats.totalPerluDisposisi);
  const persuratanDonut = buildDonutArcs([
    { key: 'selesai', label: 'Selesai Tindak Lanjut', count: suratStats.totalSelesai, color: '#059669' },
    { key: 'diproses', label: 'Sedang Diproses', count: sedangDiproses, color: '#2563EB' },
    { key: 'perlu_disposisi', label: 'Perlu Disposisi', count: suratStats.totalPerluDisposisi, color: '#D97706' },
  ]);

  // 2. AGENDA KEGIATAN
  const next7DaysIso = addDaysIso(todayIso, 7);
  const uniqueDates = new Set<string>();
  const kategoriTotalMap = new Map<AgendaKategori, number>();
  const kategoriAktifMap = new Map<AgendaKategori, number>();
  for (const kat of AGENDA_KATEGORI_LIST) {
    kategoriTotalMap.set(kat, 0);
    kategoriAktifMap.set(kat, 0);
  }

  let terjadwal = 0;
  let dijadwalkanUlang = 0;
  let dibatalkan = 0;
  let hariIni = 0;
  let hariIniAktif = 0;
  let tujuhHariKeDepan = 0;

  for (const ev of agendaList) {
    const st = normalizeAgendaStatus(ev.status);
    if (st === 'dibatalkan') dibatalkan += 1;
    else if (st === 'dijadwalkan_ulang') dijadwalkanUlang += 1;
    else terjadwal += 1;

    const kat: AgendaKategori =
      ev.kategori in AGENDA_KATEGORI_COLORS ? ev.kategori : 'Lainnya';
    kategoriTotalMap.set(kat, (kategoriTotalMap.get(kat) || 0) + 1);
    if (st !== 'dibatalkan') {
      kategoriAktifMap.set(kat, (kategoriAktifMap.get(kat) || 0) + 1);
    }

    const tgl = parseIsoDateOnly(ev.tanggal);
    if (tgl) {
      uniqueDates.add(tgl);
      if (tgl === todayIso) {
        hariIni += 1;
        if (st !== 'dibatalkan') hariIniAktif += 1;
      } else if (tgl > todayIso && tgl <= next7DaysIso && st !== 'dibatalkan') {
        tujuhHariKeDepan += 1;
      }
    }
  }

  const agendaAktifTotal = terjadwal + dijadwalkanUlang;
  const kategoriDistribution: AgendaKategoriSummary[] = AGENDA_KATEGORI_LIST.map((kat) => {
    const count = kategoriTotalMap.get(kat) || 0;
    const aktifCount = kategoriAktifMap.get(kat) || 0;
    return {
      kategori: kat,
      count,
      aktifCount,
      pct: agendaList.length > 0 ? Math.round((count / agendaList.length) * 100) : 0,
      color: AGENDA_KATEGORI_COLORS[kat],
    };
  });

  const agendaStatusDonut = buildDonutArcs([
    { key: 'terjadwal', label: 'Terjadwal', count: terjadwal, color: '#0284C7' },
    { key: 'dijadwalkan_ulang', label: 'Dijadwalkan Ulang', count: dijadwalkanUlang, color: '#D97706' },
    { key: 'dibatalkan', label: 'Dibatalkan', count: dibatalkan, color: '#E11D48' },
  ]);

  const upcomingEvents = getUpcomingAgendaEvents(agendaList, todayIso, 5);

  // 3. KEGIATAN & PEKERJAAN
  const pekerjaanStats = calculatePekerjaanStats(paketList, todayIso, rekeningList, {
    includeAllMasterRekening: rekeningList.length > 0,
  });
  const byJenis = summarizePaketByJenis(paketList, todayIso, rekeningList);
  const subKegiatanRingkasan = computeSubKegiatanRingkasan({
    paketList,
    rekeningList,
    subKegiatanList,
    todayIso,
  });

  const persentasePaketSelesai =
    pekerjaanStats.totalPaket > 0
      ? Math.round((pekerjaanStats.selesai / pekerjaanStats.totalPaket) * 100)
      : 0;
  const persentaseKontrakDariPagu =
    pekerjaanStats.totalAnggaran > 0
      ? Math.min(999, Math.round((pekerjaanStats.totalNilaiKontrak / pekerjaanStats.totalAnggaran) * 100))
      : 0;
  const persentaseCairDariKontrak =
    pekerjaanStats.totalNilaiKontrak > 0
      ? Math.min(999, Math.round((pekerjaanStats.totalNilaiSudahCair / pekerjaanStats.totalNilaiKontrak) * 100))
      : 0;
  const persentaseCairDariPagu =
    pekerjaanStats.totalAnggaran > 0
      ? Math.min(999, Math.round((pekerjaanStats.totalNilaiSudahCair / pekerjaanStats.totalAnggaran) * 100))
      : 0;

  const pekerjaanStatusDonut = buildDonutArcs([
    { key: 'selesai', label: 'Selesai', count: pekerjaanStats.selesai, color: '#059669' },
    { key: 'sedang_berjalan', label: 'Sedang Berjalan', count: pekerjaanStats.sedangBerjalan, color: '#2563EB' },
    { key: 'terlambat', label: 'Terlambat', count: pekerjaanStats.terlambat, color: '#DC2626' },
    { key: 'belum_mulai', label: 'Belum Mulai', count: pekerjaanStats.belumMulai, color: '#94A3B8' },
  ]);

  const statusPriority: Record<PaketOverallStatus, number> = {
    terlambat: 0,
    sedang_berjalan: 1,
    belum_mulai: 2,
    selesai: 3,
  };

  const paketHighlights: PaketHighlightItem[] = paketList
    .map((p) => {
      const prog = computePaketProgress(p, todayIso);
      const terminSum = summarizeTerminPencairan(p);
      return {
        id: p.id,
        judul: p.pekerjaan?.trim() || p.subKegiatan || p.namaKegiatan,
        subKegiatan: p.subKegiatan,
        jenisPelaksanaan: p.jenisPelaksanaan,
        persentase: prog.persentase,
        overallStatus: prog.overallStatus,
        tenggatWaktu: p.tenggatWaktu,
        nilaiKontrak: typeof p.nilaiKontrak === 'number' ? p.nilaiKontrak : 0,
        nilaiSudahCair: terminSum.totalNilaiCair,
      };
    })
    .sort((a, b) => {
      const rankDiff = statusPriority[a.overallStatus] - statusPriority[b.overallStatus];
      if (rankDiff !== 0) return rankDiff;
      return (a.tenggatWaktu || '').localeCompare(b.tenggatWaktu || '');
    })
    .slice(0, 5);

  // 4. TREN AKTIVITAS BULANAN (JAN-DES)
  const monthlyActivity: MonthlyActivityPoint[] = SHORT_MONTHS.map((shortLabel, idx) => ({
    monthIndex: idx,
    shortLabel,
    suratCount: 0,
    suratSelesaiCount: 0,
    agendaCount: 0,
    agendaAktifCount: 0,
  }));

  for (const s of suratList) {
    const mIdx =
      extractMonthIndexFromDate(s.tanggalDiterima) ??
      extractMonthIndexFromDate(s.tanggalSurat) ??
      extractMonthIndexFromDate(s.createdAt);
    if (mIdx !== null) {
      monthlyActivity[mIdx].suratCount += 1;
      if (s.statusSelesai) {
        monthlyActivity[mIdx].suratSelesaiCount += 1;
      }
    }
  }

  for (const ev of agendaList) {
    const mIdx =
      extractMonthIndexFromDate(ev.tanggal) ??
      extractMonthIndexFromDate(ev.createdAt);
    if (mIdx !== null) {
      monthlyActivity[mIdx].agendaCount += 1;
      if (normalizeAgendaStatus(ev.status) !== 'dibatalkan') {
        monthlyActivity[mIdx].agendaAktifCount += 1;
      }
    }
  }

  const maxMonthlyValue = Math.max(
    1,
    ...monthlyActivity.map((m) => Math.max(m.suratCount, m.agendaCount))
  );

  return {
    persuratan: {
      total: suratStats.totalSurat,
      selesai: suratStats.totalSelesai,
      aktif: suratStats.totalAktif,
      perluDisposisi: suratStats.totalPerluDisposisi,
      sedangDiproses,
      denganSuratKeluar: suratStats.totalDenganSuratKeluar,
      dalamPesona: suratStats.totalDalamPesona,
      terlambatTenggat,
      mendekatiTenggat,
      persentaseSelesai:
        suratStats.totalSurat > 0
          ? Math.round((suratStats.totalSelesai / suratStats.totalSurat) * 100)
          : 0,
      persentaseSuratKeluar:
        suratStats.totalSurat > 0
          ? Math.round((suratStats.totalDenganSuratKeluar / suratStats.totalSurat) * 100)
          : 0,
      tahapDistribution,
      personelBreakdown,
      donutSegments: persuratanDonut,
    },
    agenda: {
      total: agendaList.length,
      aktifTotal: agendaAktifTotal,
      terjadwal,
      dijadwalkanUlang,
      dibatalkan,
      hariIni,
      hariIniAktif,
      tujuhHariKeDepan,
      hariAktif: uniqueDates.size,
      persentaseAktif:
        agendaList.length > 0
          ? Math.round((agendaAktifTotal / agendaList.length) * 100)
          : 0,
      kategoriDistribution,
      statusDonutSegments: agendaStatusDonut,
      upcomingEvents,
    },
    pekerjaan: {
      totalPaket: pekerjaanStats.totalPaket,
      jumlahRekeningUnik: pekerjaanStats.jumlahRekeningUnik,
      selesai: pekerjaanStats.selesai,
      sedangBerjalan: pekerjaanStats.sedangBerjalan,
      terlambat: pekerjaanStats.terlambat,
      belumMulai: pekerjaanStats.belumMulai,
      mendekatiTenggat: pekerjaanStats.mendekatiTenggat,
      rataRataProgres: pekerjaanStats.rataRataProgres,
      persentasePaketSelesai,
      totalAnggaran: pekerjaanStats.totalAnggaran,
      totalNilaiKontrak: pekerjaanStats.totalNilaiKontrak,
      totalNilaiSudahCair: pekerjaanStats.totalNilaiSudahCair,
      sisaPaguTotal: pekerjaanStats.sisaPaguTotal,
      sudahCairCount: pekerjaanStats.sudahCairCount,
      belumCairCount: pekerjaanStats.belumCairCount,
      persentaseKontrakDariPagu,
      persentaseCairDariKontrak,
      persentaseCairDariPagu,
      byJenis,
      statusDonutSegments: pekerjaanStatusDonut,
      paketHighlights,
      subKegiatanRingkasan,
    },
    monthlyActivity,
    maxMonthlyValue,
  };
}

function getSuratPrimaryIso(s: SuratMasuk): string | null {
  return (
    parseIsoDateOnly(s.tanggalDiterima) ??
    parseIsoDateOnly(s.tanggalSurat) ??
    parseIsoDateOnly(s.createdAt)
  );
}

function getAgendaPrimaryIso(ev: AgendaEvent): string | null {
  return parseIsoDateOnly(ev.tanggal) ?? parseIsoDateOnly(ev.createdAt);
}

export function formatMonthKeyLabel(monthKey: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec((monthKey || '').trim());
  if (!m) return monthKey;
  const yr = m[1];
  const idx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  return `${NAMA_BULAN[idx]} ${yr}`;
}

export function getSelectableMonthOptions(params: {
  suratList: SuratMasuk[];
  agendaList: AgendaEvent[];
  activeTahun: TahunAnggaranFilter;
  todayIso: string;
}): { options: MonthOptionSummary[]; defaultMonthKey: string } {
  const { suratList, agendaList, activeTahun, todayIso } = params;
  const countsMap = new Map<string, { suratCount: number; agendaCount: number }>();

  const bumpSurat = (mk: string) => {
    const prev = countsMap.get(mk) || { suratCount: 0, agendaCount: 0 };
    prev.suratCount += 1;
    countsMap.set(mk, prev);
  };
  const bumpAgenda = (mk: string) => {
    const prev = countsMap.get(mk) || { suratCount: 0, agendaCount: 0 };
    prev.agendaCount += 1;
    countsMap.set(mk, prev);
  };

  for (const s of suratList) {
    const iso = getSuratPrimaryIso(s);
    if (iso) bumpSurat(iso.slice(0, 7));
  }
  for (const ev of agendaList) {
    const iso = getAgendaPrimaryIso(ev);
    if (iso) bumpAgenda(iso.slice(0, 7));
  }

  let keys: string[];
  const todayMonthKey = (parseIsoDateOnly(todayIso) || '2026-01-01').slice(0, 7);

  if (typeof activeTahun === 'number') {
    keys = Array.from({ length: 12 }, (_, idx) => {
      const mm = String(idx + 1).padStart(2, '0');
      return `${activeTahun}-${mm}`;
    });
  } else {
    const keySet = new Set<string>(countsMap.keys());
    keySet.add(todayMonthKey);
    keys = Array.from(keySet).sort();
  }

  const options: MonthOptionSummary[] = keys.map((mk) => {
    const mIdx = Math.max(0, Math.min(11, Number(mk.slice(5, 7)) - 1));
    const yr = mk.slice(0, 4);
    const c = countsMap.get(mk) || { suratCount: 0, agendaCount: 0 };
    return {
      monthKey: mk,
      label: `${NAMA_BULAN[mIdx]} ${yr}`,
      shortLabel: `${SHORT_MONTHS[mIdx]} ${yr}`,
      suratCount: c.suratCount,
      agendaCount: c.agendaCount,
    };
  });

  const todayOption = options.find((o) => o.monthKey === todayMonthKey);
  const latestActiveOption = [...options]
    .reverse()
    .find((o) => o.suratCount + o.agendaCount > 0);

  let defaultMonthKey = options[0]?.monthKey || todayMonthKey;
  if (todayOption && (todayOption.suratCount + todayOption.agendaCount > 0 || !latestActiveOption)) {
    defaultMonthKey = todayOption.monthKey;
  } else if (latestActiveOption) {
    defaultMonthKey = latestActiveOption.monthKey;
  } else if (todayOption) {
    defaultMonthKey = todayOption.monthKey;
  }

  return { options, defaultMonthKey };
}

export function computeDailyActivityForMonth(params: {
  suratList: SuratMasuk[];
  agendaList: AgendaEvent[];
  monthKey: string;
}): MonthlyDailyActivitySummary {
  const { suratList, agendaList, monthKey } = params;
  const match = /^(\d{4})-(\d{2})$/.exec((monthKey || '').trim());
  const year = match ? Number(match[1]) : new Date().getFullYear();
  const monthNum = match ? Math.max(1, Math.min(12, Number(match[2]))) : 1;
  const normalizedKey = `${year}-${String(monthNum).padStart(2, '0')}`;
  const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();

  const days: DailyActivityPoint[] = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const isoDate = `${normalizedKey}-${String(day).padStart(2, '0')}`;
    return {
      day,
      isoDate,
      suratCount: 0,
      suratSelesaiCount: 0,
      agendaCount: 0,
      agendaAktifCount: 0,
    };
  });

  let totalSurat = 0;
  let totalSuratSelesai = 0;
  let totalAgenda = 0;
  let totalAgendaAktif = 0;

  for (const s of suratList) {
    const iso = getSuratPrimaryIso(s);
    if (!iso || !iso.startsWith(normalizedKey)) continue;
    const dayIdx = Number(iso.slice(8, 10)) - 1;
    if (dayIdx >= 0 && dayIdx < daysInMonth) {
      days[dayIdx].suratCount += 1;
      totalSurat += 1;
      if (s.statusSelesai) {
        days[dayIdx].suratSelesaiCount += 1;
        totalSuratSelesai += 1;
      }
    }
  }

  for (const ev of agendaList) {
    const iso = getAgendaPrimaryIso(ev);
    if (!iso || !iso.startsWith(normalizedKey)) continue;
    const dayIdx = Number(iso.slice(8, 10)) - 1;
    if (dayIdx >= 0 && dayIdx < daysInMonth) {
      days[dayIdx].agendaCount += 1;
      totalAgenda += 1;
      if (normalizeAgendaStatus(ev.status) !== 'dibatalkan') {
        days[dayIdx].agendaAktifCount += 1;
        totalAgendaAktif += 1;
      }
    }
  }

  const maxDailyValue = Math.max(
    1,
    ...days.map((d) => Math.max(d.suratCount, d.agendaCount))
  );

  return {
    monthKey: normalizedKey,
    monthLabel: formatMonthKeyLabel(normalizedKey),
    daysInMonth,
    days,
    totalSurat,
    totalSuratSelesai,
    totalAgenda,
    totalAgendaAktif,
    maxDailyValue,
  };
}
