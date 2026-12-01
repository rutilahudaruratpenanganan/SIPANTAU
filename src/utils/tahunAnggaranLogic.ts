import type {
  AgendaEvent,
  PaketPekerjaan,
  RekeningAnggaran,
  SuratMasuk,
} from '../types/index.ts';
import { getPaketTahunAnggaran } from './pekerjaanLogic.ts';

export type TahunAnggaranFilter = number | 'all';

export const MIN_SELECTABLE_TAHUN = 2020;
export const MAX_SELECTABLE_TAHUN = 2100;

export const ACTIVE_TAHUN_STORAGE_KEY = 'sipantau_active_tahun_anggaran_v1';

export interface ArchiveYearStatus {
  isArchive: boolean;
  isFuture: boolean;
  isCurrent: boolean;
  isAll: boolean;
}

export function extractYearFromDateStr(value?: string): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  // ISO format: YYYY-MM-DD or YYYY-MM-DDTHH:mm... or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/]/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    if (
      Number.isInteger(year) &&
      year >= MIN_SELECTABLE_TAHUN &&
      year <= MAX_SELECTABLE_TAHUN
    ) {
      return year;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^\d{1,2}[-/]\d{1,2}[-/](\d{4})\b/.exec(trimmed);
  if (dmyMatch) {
    const year = Number(dmyMatch[1]);
    if (
      Number.isInteger(year) &&
      year >= MIN_SELECTABLE_TAHUN &&
      year <= MAX_SELECTABLE_TAHUN
    ) {
      return year;
    }
  }

  // Fallback: Indonesian formatted date containing a 4-digit year (e.g. "15 Januari 2026")
  const fallbackMatch = /\b(20\d{2})\b/.exec(trimmed);
  if (fallbackMatch) {
    const year = Number(fallbackMatch[1]);
    if (
      Number.isInteger(year) &&
      year >= MIN_SELECTABLE_TAHUN &&
      year <= MAX_SELECTABLE_TAHUN
    ) {
      return year;
    }
  }

  return null;
}

export function getSuratTahunAnggaran(surat: SuratMasuk): number | null {
  return (
    extractYearFromDateStr(surat.tanggalSurat) ??
    extractYearFromDateStr(surat.tanggalDiterima) ??
    extractYearFromDateStr(surat.tanggalDisposisi) ??
    extractYearFromDateStr(surat.createdAt)
  );
}

export function getAgendaTahunAnggaran(event: AgendaEvent): number | null {
  return (
    extractYearFromDateStr(event.tanggal) ??
    extractYearFromDateStr(event.createdAt)
  );
}

export function isSuratCarryOver(
  surat: SuratMasuk,
  activeTahun: TahunAnggaranFilter
): boolean {
  if (activeTahun === 'all') return false;
  if (surat.statusSelesai) return false;
  const suratYear = getSuratTahunAnggaran(surat);
  return suratYear !== null && suratYear < activeTahun;
}

export function getCarryOverSuratList(
  list: SuratMasuk[],
  activeTahun: TahunAnggaranFilter
): SuratMasuk[] {
  if (activeTahun === 'all') return [];
  return list.filter((s) => isSuratCarryOver(s, activeTahun));
}

export function filterSuratByTahunAnggaran(
  list: SuratMasuk[],
  activeTahun: TahunAnggaranFilter,
  options?: { includeCarryOver?: boolean }
): SuratMasuk[] {
  if (activeTahun === 'all') return list;
  const includeCarryOver = Boolean(options?.includeCarryOver);
  return list.filter((s) => {
    const year = getSuratTahunAnggaran(s);
    if (year === activeTahun) return true;
    if (includeCarryOver && isSuratCarryOver(s, activeTahun)) return true;
    return false;
  });
}

export function filterAgendaByTahunAnggaran(
  list: AgendaEvent[],
  activeTahun: TahunAnggaranFilter
): AgendaEvent[] {
  if (activeTahun === 'all') return list;
  return list.filter((ev) => getAgendaTahunAnggaran(ev) === activeTahun);
}

export function filterRekeningByTahunAnggaran(
  list: RekeningAnggaran[],
  activeTahun: TahunAnggaranFilter
): RekeningAnggaran[] {
  if (activeTahun === 'all') return list;
  return list.filter((r) => r.tahunAnggaran === activeTahun);
}

function resolvePaketTahun(
  paket: PaketPekerjaan,
  rekeningList: RekeningAnggaran[] = []
): number {
  if (
    typeof paket.tahunAnggaran === 'number' &&
    Number.isInteger(paket.tahunAnggaran) &&
    paket.tahunAnggaran >= MIN_SELECTABLE_TAHUN &&
    paket.tahunAnggaran <= MAX_SELECTABLE_TAHUN
  ) {
    return paket.tahunAnggaran;
  }
  if (paket.rekeningId) {
    const linked = rekeningList.find((r) => r.id === paket.rekeningId);
    if (
      linked &&
      Number.isInteger(linked.tahunAnggaran) &&
      linked.tahunAnggaran >= MIN_SELECTABLE_TAHUN &&
      linked.tahunAnggaran <= MAX_SELECTABLE_TAHUN
    ) {
      return linked.tahunAnggaran;
    }
  }
  return getPaketTahunAnggaran(paket);
}

export function filterPaketByTahunAnggaran(
  list: PaketPekerjaan[],
  activeTahun: TahunAnggaranFilter,
  rekeningList: RekeningAnggaran[] = []
): PaketPekerjaan[] {
  if (activeTahun === 'all') return list;
  return list.filter(
    (p) => resolvePaketTahun(p, rekeningList) === activeTahun
  );
}

export function getSelectableTahunAnggaranOptions(params: {
  suratList: SuratMasuk[];
  agendaList: AgendaEvent[];
  paketList: PaketPekerjaan[];
  rekeningList: RekeningAnggaran[];
  currentYear: number;
}): number[] {
  const { suratList, agendaList, paketList, rekeningList, currentYear } = params;
  const years = new Set<number>();

  if (
    Number.isInteger(currentYear) &&
    currentYear >= MIN_SELECTABLE_TAHUN &&
    currentYear <= MAX_SELECTABLE_TAHUN
  ) {
    years.add(currentYear);
    years.add(currentYear + 1);
  }

  for (const s of suratList) {
    const y = getSuratTahunAnggaran(s);
    if (y !== null) years.add(y);
  }
  for (const a of agendaList) {
    const y = getAgendaTahunAnggaran(a);
    if (y !== null) years.add(y);
  }
  for (const r of rekeningList) {
    if (
      Number.isInteger(r.tahunAnggaran) &&
      r.tahunAnggaran >= MIN_SELECTABLE_TAHUN &&
      r.tahunAnggaran <= MAX_SELECTABLE_TAHUN
    ) {
      years.add(r.tahunAnggaran);
    }
  }
  for (const p of paketList) {
    const y = resolvePaketTahun(p, rekeningList);
    if (
      Number.isInteger(y) &&
      y >= MIN_SELECTABLE_TAHUN &&
      y <= MAX_SELECTABLE_TAHUN
    ) {
      years.add(y);
    }
  }

  return Array.from(years).sort((a, b) => b - a);
}

export function getArchiveYearStatus(
  activeTahun: TahunAnggaranFilter,
  currentCalendarYear: number
): ArchiveYearStatus {
  if (activeTahun === 'all') {
    return {
      isArchive: false,
      isFuture: false,
      isCurrent: false,
      isAll: true,
    };
  }
  return {
    isArchive: activeTahun < currentCalendarYear,
    isFuture: activeTahun > currentCalendarYear,
    isCurrent: activeTahun === currentCalendarYear,
    isAll: false,
  };
}

export function getDefaultAnchorDateForTahun(
  activeTahun: TahunAnggaranFilter,
  todayIso: string
): string {
  if (activeTahun === 'all') return todayIso;
  const todayYear = extractYearFromDateStr(todayIso);
  if (todayYear === activeTahun) return todayIso;
  return `${activeTahun}-01-01`;
}

export function getDefaultInputDateForTahun(
  activeTahun: TahunAnggaranFilter,
  todayIso: string
): string {
  return getDefaultAnchorDateForTahun(activeTahun, todayIso);
}

export function serializeTahunSelection(
  year: TahunAnggaranFilter,
  currentCalendarYear: number
): string {
  return JSON.stringify({
    year,
    savedCalendarYear: currentCalendarYear,
  });
}

export function parseStoredTahunSelection(
  raw: string | null,
  currentCalendarYear: number
): TahunAnggaranFilter {
  if (!raw) return currentCalendarYear;
  try {
    const parsed = JSON.parse(raw) as {
      year?: unknown;
      savedCalendarYear?: unknown;
    };
    // Saat tahun kalender berganti (mis. 2026 -> 2027), otomatis reset ke tahun berjalan baru
    if (parsed.savedCalendarYear !== currentCalendarYear) {
      return currentCalendarYear;
    }
    if (parsed.year === 'all') return 'all';
    if (
      typeof parsed.year === 'number' &&
      Number.isInteger(parsed.year) &&
      parsed.year >= MIN_SELECTABLE_TAHUN &&
      parsed.year <= MAX_SELECTABLE_TAHUN
    ) {
      return parsed.year;
    }
    return currentCalendarYear;
  } catch {
    return currentCalendarYear;
  }
}

export function formatTahunAnggaranLabel(
  tahun: TahunAnggaranFilter,
  currentCalendarYear: number
): string {
  if (tahun === 'all') return 'Semua Tahun (Lintas TA)';
  if (tahun === currentCalendarYear) return `TA ${tahun} (Berjalan)`;
  if (tahun < currentCalendarYear) return `TA ${tahun} (Arsip)`;
  return `TA ${tahun} (Perencanaan)`;
}
