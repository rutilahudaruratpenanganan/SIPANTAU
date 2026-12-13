import type {
  JenisPelaksanaan,
  KategoriBelanjaKhusus,
  KategoriBelanjaStored,
  MekanismePencairan,
  PaketMaminPemakaianItem,
  PaketPekerjaan,
  RekeningAnggaran,
  RekeningMaminItem,
  SkemaKontrak,
  SkemaPembayaran,
  StatusPencairan,
  StatusTahapPekerjaan,
  SubKegiatanMaster,
  TahapPekerjaan,
  TerminPekerjaan,
} from '../types/index.ts';
import { formatEscapedCsvCell } from './pdfValidation.ts';

export const JENIS_PELAKSANAAN_LIST: JenisPelaksanaan[] = [
  'Perorangan',
  'Badan Usaha',
];

export const SKEMA_KONTRAK_LIST: SkemaKontrak[] = [
  'Lump Sum',
  'Waktu Penugasan',
  'Pengadaan Langsung',
  'Katalog',
];

export const SKEMA_PEMBAYARAN_LIST: SkemaPembayaran[] = [
  'Sekaligus',
  'Termin',
];

export const MAX_TERMIN_PEKERJAAN = 20;

export const MAX_JUMLAH_PAX = 1_000_000;
export const MAX_HARGA_PER_PAX = 1_000_000_000;
export const MAX_HARGA_REALISASI = 1_000_000_000_000;
export const MAX_MAMIN_RINCIAN = 30;
export const MAX_PPN_PERSEN = 100;
export const SATUAN_MAMIN_ONLY_PRESETS = ['Orang', 'Dus', 'Kotak', 'Pax', 'Porsi', 'Box', 'Paket'];
export const SATUAN_SUVENIR_PRESETS = ['Buah', 'Unit', 'Paket', 'Set', 'Exemplar', 'Kotak'];
export const SATUAN_MAMIN_PRESETS = ['Orang', 'Dus', 'Pax', 'Kotak', 'Porsi', 'Paket', 'Buah', 'Unit'];
export const MAX_KODE_SUBKEGIATAN = 100;
export const MAX_NAMA_SUBKEGIATAN = 300;
export const MAX_CATATAN_SUBKEGIATAN = 500;

export function createMaminRincianId(index: number): string {
  return `mamin-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;
}

export function normalizePpnPersen(val: unknown): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  const clamped = Math.max(0, Math.min(MAX_PPN_PERSEN, Math.round(val * 100) / 100));
  return clamped > 0 ? clamped : undefined;
}

export function computeItemSubtotalWithPpn(
  volume: number,
  hargaSatuan: number,
  ppnPersen?: number
): number {
  const safeVol = Number.isFinite(volume) && volume > 0 ? volume : 0;
  const safeHarga = Number.isFinite(hargaSatuan) && hargaSatuan >= 0 ? hargaSatuan : 0;
  const safePpn =
    typeof ppnPersen === 'number' && Number.isFinite(ppnPersen) && ppnPersen > 0
      ? Math.min(MAX_PPN_PERSEN, ppnPersen)
      : 0;
  return Math.round(safeVol * safeHarga * (1 + safePpn / 100));
}

export function normalizeMaminRincian(
  items?: RekeningMaminItem[]
): RekeningMaminItem[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, MAX_MAMIN_RINCIAN).map((item, idx) => {
    const cleanUraian = (item.uraian || '').trim().slice(0, 200);
    const cleanSpek = (item.spesifikasi || '').trim().slice(0, 300);
    const cleanSatuan = (item.satuan || '').trim().slice(0, 40) || 'Pax';
    const cleanVol =
      typeof item.volume === 'number' && Number.isFinite(item.volume)
        ? Math.max(0, Math.min(MAX_JUMLAH_PAX, Math.round(item.volume)))
        : 0;
    const cleanHarga =
      typeof item.hargaSatuan === 'number' && Number.isFinite(item.hargaSatuan)
        ? Math.max(0, Math.min(MAX_HARGA_PER_PAX, Math.round(item.hargaSatuan)))
        : undefined;
    const cleanPpn = normalizePpnPersen(item.ppnPersen);
    return {
      id: (item.id || '').trim() || createMaminRincianId(idx + 1),
      uraian: cleanUraian,
      ...(cleanSpek ? { spesifikasi: cleanSpek } : {}),
      volume: cleanVol,
      satuan: cleanSatuan,
      ...(cleanHarga !== undefined ? { hargaSatuan: cleanHarga } : {}),
      ...(cleanPpn !== undefined ? { ppnPersen: cleanPpn } : {}),
    };
  });
}

export function normalizeMaminPemakaian(
  items?: PaketMaminPemakaianItem[]
): PaketMaminPemakaianItem[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, MAX_MAMIN_RINCIAN).map((item, idx) => {
    const cleanRekItemId = (item.rekeningRincianId || '').trim();
    const cleanUraian = (item.uraian || '').trim().slice(0, 200);
    const cleanSpek = (item.spesifikasi || '').trim().slice(0, 300);
    const cleanSatuan = (item.satuan || '').trim().slice(0, 40) || 'Pax';
    const cleanVol =
      typeof item.volume === 'number' && Number.isFinite(item.volume)
        ? Math.max(0, Math.min(MAX_JUMLAH_PAX, Math.round(item.volume)))
        : 0;
    const cleanHarga =
      typeof item.hargaSatuan === 'number' && Number.isFinite(item.hargaSatuan)
        ? Math.max(0, Math.min(MAX_HARGA_PER_PAX, Math.round(item.hargaSatuan)))
        : undefined;
    const cleanPpn = normalizePpnPersen(item.ppnPersen);
    const cleanRealisasi =
      typeof item.hargaRealisasi === 'number' && Number.isFinite(item.hargaRealisasi)
        ? Math.max(0, Math.min(MAX_HARGA_REALISASI, Math.round(item.hargaRealisasi)))
        : undefined;
    return {
      id: (item.id || '').trim() || `pktmamin-${Date.now()}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
      ...(cleanRekItemId ? { rekeningRincianId: cleanRekItemId } : {}),
      uraian: cleanUraian,
      ...(cleanSpek ? { spesifikasi: cleanSpek } : {}),
      volume: cleanVol,
      satuan: cleanSatuan,
      ...(cleanHarga !== undefined ? { hargaSatuan: cleanHarga } : {}),
      ...(cleanPpn !== undefined ? { ppnPersen: cleanPpn } : {}),
      ...(cleanRealisasi !== undefined ? { hargaRealisasi: cleanRealisasi } : {}),
    };
  });
}

export interface MaminSatuanBreakdown {
  satuan: string;
  volume: number;
  hargaSatuan?: number;
  ppnPersen?: number;
  uraian?: string;
}

export interface RekeningMaminTotals {
  itemCount: number;
  totalVolume: number;
  estimasiPagu: number;
  hasPricedItem: boolean;
  bySatuan: MaminSatuanBreakdown[];
  summaryLabel: string;
  singleSatuan?: string;
}

export function computeRekeningMaminTotals(
  items: Array<
    Pick<RekeningMaminItem, 'volume' | 'satuan' | 'hargaSatuan' | 'ppnPersen'> & { uraian?: string }
  > = []
): RekeningMaminTotals {
  const bucketMap = new Map<
    string,
    { label: string; normSatuan: string; volume: number; hargaSatuan?: number; ppnPersen?: number; uraian?: string }
  >();
  let totalVolume = 0;
  let estimasiPagu = 0;
  let hasPricedItem = false;

  for (const item of items) {
    const vol =
      typeof item.volume === 'number' && Number.isFinite(item.volume) && item.volume > 0
        ? Math.round(item.volume)
        : 0;
    const cleanSatuan = (item.satuan || '').trim() || 'Pax';
    const normSatuan = cleanSatuan.toLowerCase();
    const cleanUraian = (item.uraian || '').trim();
    const hasHarga =
      typeof item.hargaSatuan === 'number' &&
      Number.isFinite(item.hargaSatuan) &&
      item.hargaSatuan >= 0;
    const roundedHarga = hasHarga ? Math.round(item.hargaSatuan!) : undefined;
    const cleanPpn = normalizePpnPersen(item.ppnPersen);

    // Jangan gabungkan item dengan satuan sama (mis. Dus) jika harga satuannya atau PPN-nya berbeda
    const groupKey = hasHarga
      ? `${normSatuan}::harga:${roundedHarga}::ppn:${cleanPpn ?? 0}`
      : cleanUraian
      ? `${normSatuan}::uraian:${cleanUraian.toLowerCase()}`
      : `${normSatuan}::plain`;

    if (vol > 0) {
      totalVolume += vol;
      const prev = bucketMap.get(groupKey);
      if (prev) {
        prev.volume += vol;
      } else {
        bucketMap.set(groupKey, {
          label: cleanSatuan,
          normSatuan,
          volume: vol,
          ...(roundedHarga !== undefined ? { hargaSatuan: roundedHarga } : {}),
          ...(cleanPpn !== undefined ? { ppnPersen: cleanPpn } : {}),
          ...(cleanUraian ? { uraian: cleanUraian } : {}),
        });
      }
    }
    if (hasHarga) {
      hasPricedItem = true;
      if (vol > 0) {
        estimasiPagu += computeItemSubtotalWithPpn(vol, item.hargaSatuan!, cleanPpn);
      }
    }
  }

  const buckets = Array.from(bucketMap.values());
  const satuanCount = new Map<string, number>();
  for (const b of buckets) {
    satuanCount.set(b.normSatuan, (satuanCount.get(b.normSatuan) || 0) + 1);
  }

  const bySatuan: MaminSatuanBreakdown[] = buckets.map((v) => ({
    satuan: v.label,
    volume: v.volume,
    ...(v.hargaSatuan !== undefined ? { hargaSatuan: v.hargaSatuan } : {}),
    ...(v.ppnPersen !== undefined ? { ppnPersen: v.ppnPersen } : {}),
    ...(v.uraian !== undefined ? { uraian: v.uraian } : {}),
  }));
  const summaryLabel =
    buckets.length > 0
      ? buckets
          .map((b) => {
            const base = `${b.volume.toLocaleString('id-ID')} ${b.label}`;
            if ((satuanCount.get(b.normSatuan) || 0) > 1) {
              if (b.hargaSatuan !== undefined) {
                return `${base} (@ ${formatRupiah(b.hargaSatuan)}${b.ppnPersen ? ` +PPN ${b.ppnPersen}%` : ''})`;
              }
              if (b.uraian) {
                return `${base} (${b.uraian})`;
              }
            }
            return base;
          })
          .join(' · ')
      : '';
  const uniqueSatuan = new Set(buckets.map((b) => b.normSatuan));
  const singleSatuan = uniqueSatuan.size === 1 ? buckets[0].label : undefined;

  return {
    itemCount: items.length,
    totalVolume,
    estimasiPagu: Math.min(1_000_000_000_000, estimasiPagu),
    hasPricedItem,
    bySatuan,
    summaryLabel,
    singleSatuan,
  };
}

export function matchPaketItemToRekeningItem(
  rekItem: Pick<RekeningMaminItem, 'id' | 'uraian' | 'satuan'>,
  pktItem: Pick<PaketMaminPemakaianItem, 'rekeningRincianId' | 'uraian' | 'satuan'>
): boolean {
  if (pktItem.rekeningRincianId && pktItem.rekeningRincianId === rekItem.id) {
    return true;
  }
  const aUraian = (rekItem.uraian || '').trim().toLowerCase();
  const bUraian = (pktItem.uraian || '').trim().toLowerCase();
  const aSatuan = (rekItem.satuan || '').trim().toLowerCase();
  const bSatuan = (pktItem.satuan || '').trim().toLowerCase();
  return Boolean(aUraian && aUraian === bUraian && aSatuan === bSatuan);
}

const MAKANAN_MINUMAN_TEXT_REGEX =
  /makanan\s*(?:dan|&)?\s*minuman|makan\s*(?:dan|&)?\s*minum|\bmamin\b|kudapan|snack\s*(?:rapat|kegiatan|tamu|peserta)?|jamuan\s*(?:tamu|rapat)?|konsumsi\s*(?:rapat|kegiatan|lapangan|peserta)|suvenir|souvenir|cendera\s*mata|cinderamata/i;

const MAMIN_ONLY_TEXT_REGEX =
  /makanan\s*(?:dan|&)?\s*minuman|makan\s*(?:dan|&)?\s*minum|\bmamin\b|kudapan|snack\s*(?:rapat|kegiatan|tamu|peserta)?|jamuan\s*(?:tamu|rapat)?|konsumsi\s*(?:rapat|kegiatan|lapangan|peserta)/i;

// SIPD Kode Rekening Belanja Makanan dan Minuman (0052..0058) & Souvenir/Cendera Mata (0035):
// 5.1.02.01.01.0052..0058 / 5.1.02.01.01.0035 (baku SIPD) atau format Pemda 3-5 digit seperti 5.1.02.01.001.00052..00058 / 5.1.02.01.001.00035
// Mendukung baik kode rekening tunggal maupun gabungan "1.04.02.2.05.0001 5.1.02.01.001.00035".
const MAKANAN_MINUMAN_REKENING_CODE_REGEX =
  /(?:^|[\s.])5\.1\.02\.01\.0*1\.0*(?:35|5[2-8])(?:$|\.)/;
const MAMIN_ONLY_REKENING_CODE_REGEX =
  /(?:^|[\s.])5\.1\.02\.01\.0*1\.0*5[2-8](?:$|\.)/;
const SUVENIR_REKENING_CODE_REGEX = /(?:^|[\s.])5\.1\.02\.01\.0*1\.0*35(?:$|\.)/;
const SUVENIR_TEXT_REGEX = /suvenir|souvenir|cendera\s*mata|cinderamata|goodie\s*bag/i;

export function isSuvenirRekeningOrText(
  kodeRekening?: string,
  ...texts: Array<string | undefined>
): boolean {
  const rawKode = (kodeRekening || '').trim();
  if (rawKode && SUVENIR_REKENING_CODE_REGEX.test(rawKode)) {
    return true;
  }
  const strippedKode = rawKode.replace(/\s+/g, '');
  if (strippedKode && /^5\.1\.02\.01\.0*1\.0*35(?:$|\.)/.test(strippedKode)) {
    return true;
  }
  return texts.some((txt) => Boolean(txt && SUVENIR_TEXT_REGEX.test(txt)));
}

export function isKodeRekeningMaminOnly(
  kodeRekening?: string,
  uraian?: string
): boolean {
  const rawKode = (kodeRekening || '').trim();
  if (rawKode && MAMIN_ONLY_REKENING_CODE_REGEX.test(rawKode)) {
    return true;
  }
  const cleanKode = rawKode.replace(/\s+/g, '');
  if (cleanKode && /^5\.1\.02\.01\.0*1\.0*5[2-8](?:$|\.)/.test(cleanKode)) {
    return true;
  }
  return Boolean(uraian && MAMIN_ONLY_TEXT_REGEX.test(uraian));
}

export function isTextMaminOnly(...texts: Array<string | undefined>): boolean {
  return texts.some((txt) => Boolean(txt && MAMIN_ONLY_TEXT_REGEX.test(txt)));
}

export function getKodeRekeningKategoriAuto(
  kodeRekening?: string,
  ...texts: Array<string | undefined>
): KategoriBelanjaKhusus {
  if (isSuvenirRekeningOrText(kodeRekening, ...texts)) {
    return 'souvenir';
  }
  if (isKodeRekeningMaminOnly(kodeRekening, ...texts) || isTextMaminOnly(...texts)) {
    return 'mamin';
  }
  return 'reguler';
}

export function isKodeRekeningMakananMinuman(
  kodeRekening?: string,
  uraian?: string
): boolean {
  const rawKode = (kodeRekening || '').trim();
  if (rawKode && MAKANAN_MINUMAN_REKENING_CODE_REGEX.test(rawKode)) {
    return true;
  }
  const cleanKode = rawKode.replace(/\s+/g, '');
  if (cleanKode && /^5\.1\.02\.01\.0*1\.0*(?:35|5[2-8])(?:$|\.)/.test(cleanKode)) {
    return true;
  }
  return Boolean(uraian && MAKANAN_MINUMAN_TEXT_REGEX.test(uraian));
}

export function getRekeningKategoriBelanja(
  rekening: Pick<
    RekeningAnggaran,
    | 'kodeRekening'
    | 'uraian'
    | 'isMakananMinuman'
    | 'kategoriBelanja'
    | 'jumlahPax'
    | 'hargaPerPax'
    | 'maminRincian'
  >
): KategoriBelanjaKhusus {
  if (rekening.isMakananMinuman === false) return 'reguler';
  if (rekening.kategoriBelanja === 'souvenir' || rekening.kategoriBelanja === 'mamin') {
    return rekening.kategoriBelanja;
  }
  if (isSuvenirRekeningOrText(rekening.kodeRekening, rekening.uraian)) {
    return 'souvenir';
  }
  if (
    isKodeRekeningMaminOnly(rekening.kodeRekening, rekening.uraian) ||
    isTextMaminOnly(rekening.uraian)
  ) {
    return 'mamin';
  }
  if (
    Array.isArray(rekening.maminRincian) &&
    rekening.maminRincian.some((r) => isSuvenirRekeningOrText('', r.uraian, r.spesifikasi))
  ) {
    return 'souvenir';
  }
  if (
    rekening.isMakananMinuman === true ||
    typeof rekening.jumlahPax === 'number' ||
    typeof rekening.hargaPerPax === 'number' ||
    (Array.isArray(rekening.maminRincian) && rekening.maminRincian.length > 0)
  ) {
    return 'mamin';
  }
  return 'reguler';
}

export function isRekeningMakananMinuman(
  rekening: Pick<
    RekeningAnggaran,
    | 'kodeRekening'
    | 'uraian'
    | 'isMakananMinuman'
    | 'kategoriBelanja'
    | 'jumlahPax'
    | 'hargaPerPax'
    | 'maminRincian'
  >
): boolean {
  return getRekeningKategoriBelanja(rekening) !== 'reguler';
}

export function isTextMakananMinuman(...texts: Array<string | undefined>): boolean {
  return texts.some((txt) => Boolean(txt && MAKANAN_MINUMAN_TEXT_REGEX.test(txt)));
}

export function getPaketKategoriBelanja(
  paket: Pick<
    PaketPekerjaan,
    | 'isMakananMinuman'
    | 'kategoriBelanja'
    | 'jumlahPax'
    | 'hargaPerPax'
    | 'hargaRealisasi'
    | 'maminPemakaian'
    | 'kodeRekening'
    | 'namaRekening'
    | 'namaKegiatan'
    | 'subKegiatan'
    | 'pekerjaan'
  >,
  linkedRekening?: Pick<
    RekeningAnggaran,
    | 'kodeRekening'
    | 'uraian'
    | 'isMakananMinuman'
    | 'kategoriBelanja'
    | 'jumlahPax'
    | 'hargaPerPax'
    | 'maminRincian'
  > | null
): KategoriBelanjaKhusus {
  if (paket.isMakananMinuman === false) return 'reguler';
  if (paket.kategoriBelanja === 'souvenir' || paket.kategoriBelanja === 'mamin') {
    return paket.kategoriBelanja;
  }
  if (linkedRekening) {
    const rekKat = getRekeningKategoriBelanja(linkedRekening);
    if (rekKat !== 'reguler') {
      return rekKat;
    }
  }
  if (
    isSuvenirRekeningOrText(
      paket.kodeRekening,
      paket.namaRekening,
      paket.namaKegiatan,
      paket.subKegiatan,
      paket.pekerjaan
    )
  ) {
    return 'souvenir';
  }
  if (
    isKodeRekeningMaminOnly(paket.kodeRekening, paket.namaRekening) ||
    isTextMaminOnly(paket.namaRekening, paket.namaKegiatan, paket.subKegiatan, paket.pekerjaan)
  ) {
    return 'mamin';
  }
  if (
    Array.isArray(paket.maminPemakaian) &&
    paket.maminPemakaian.some((mi) => isSuvenirRekeningOrText('', mi.uraian, mi.spesifikasi))
  ) {
    return 'souvenir';
  }
  if (
    paket.isMakananMinuman === true ||
    typeof paket.jumlahPax === 'number' ||
    typeof paket.hargaPerPax === 'number' ||
    typeof paket.hargaRealisasi === 'number' ||
    (Array.isArray(paket.maminPemakaian) && paket.maminPemakaian.length > 0)
  ) {
    return 'mamin';
  }
  return 'reguler';
}

export function isPaketMakananMinuman(
  paket: Pick<
    PaketPekerjaan,
    | 'isMakananMinuman'
    | 'kategoriBelanja'
    | 'jumlahPax'
    | 'hargaPerPax'
    | 'hargaRealisasi'
    | 'maminPemakaian'
    | 'kodeRekening'
    | 'namaRekening'
    | 'namaKegiatan'
    | 'subKegiatan'
    | 'pekerjaan'
  >
): boolean {
  return getPaketKategoriBelanja(paket) !== 'reguler';
}

export interface MakananMinumanSummary {
  isActive: boolean;
  kategoriBelanja: KategoriBelanjaKhusus;
  jumlahPax?: number;
  hargaPerPax?: number;
  hargaRealisasi?: number;
  estimasiTotal?: number;
  realisasiPerPax?: number;
  selisihEstimasi?: number;
  melebihiEstimasi: boolean;
  melebihiHargaPerPax: boolean;
  hasExceedingItemShs: boolean;
  efisiensiPersen?: number;
  rincianItems: PaketMaminPemakaianItem[];
  satuanSummary: string;
}

/**
 * Menghitung ringkasan rincian Belanja Makanan & Minuman serta Souvenir/Cendera Mata berdasarkan ketentuan:
 * - Perpres No. 33 Tahun 2020 (SHS sebagai batas tertinggi Harga Satuan)
 * - Prinsip At Cost (Harga Realisasi sesuai bukti kuitansi/nota & daftar hadir/penerima riil)
 */
export function summarizeMakananMinuman(
  paket: Pick<
    PaketPekerjaan,
    | 'isMakananMinuman'
    | 'kategoriBelanja'
    | 'jumlahPax'
    | 'hargaPerPax'
    | 'hargaRealisasi'
    | 'maminPemakaian'
    | 'kodeRekening'
    | 'namaRekening'
    | 'namaKegiatan'
    | 'subKegiatan'
    | 'pekerjaan'
  >
): MakananMinumanSummary {
  const kategoriBelanja = getPaketKategoriBelanja(paket);
  const isActive = kategoriBelanja !== 'reguler';
  const rincianItems = normalizeMaminPemakaian(paket.maminPemakaian).filter(
    (item) => item.volume > 0 || item.uraian !== ''
  );
  const activeRincian = rincianItems.filter((item) => item.volume > 0);
  const rincianTotals = computeRekeningMaminTotals(activeRincian);

  const legacyJumlahPax =
    typeof paket.jumlahPax === 'number' && Number.isFinite(paket.jumlahPax) && paket.jumlahPax > 0
      ? Math.round(paket.jumlahPax)
      : undefined;
  const jumlahPax =
    rincianTotals.totalVolume > 0 ? rincianTotals.totalVolume : legacyJumlahPax;

  const hargaPerPax =
    typeof paket.hargaPerPax === 'number' &&
    Number.isFinite(paket.hargaPerPax) &&
    paket.hargaPerPax >= 0
      ? Math.round(paket.hargaPerPax)
      : activeRincian.length === 1 && activeRincian[0].hargaSatuan !== undefined
      ? computeItemSubtotalWithPpn(1, activeRincian[0].hargaSatuan, activeRincian[0].ppnPersen)
      : undefined;

  let itemRealisasiSum = 0;
  let hasItemRealisasi = false;
  let hasExceedingItemShs = false;
  for (const item of activeRincian) {
    if (typeof item.hargaRealisasi === 'number' && Number.isFinite(item.hargaRealisasi)) {
      hasItemRealisasi = true;
      itemRealisasiSum += Math.round(item.volume * item.hargaRealisasi);
      if (typeof item.hargaSatuan === 'number' && item.hargaSatuan > 0) {
        const shsUnitMax = computeItemSubtotalWithPpn(1, item.hargaSatuan, item.ppnPersen);
        if (item.hargaRealisasi > shsUnitMax) {
          hasExceedingItemShs = true;
        }
      }
    }
  }

  const legacyHargaRealisasi =
    typeof paket.hargaRealisasi === 'number' &&
    Number.isFinite(paket.hargaRealisasi) &&
    paket.hargaRealisasi >= 0
      ? Math.round(paket.hargaRealisasi)
      : undefined;
  const hargaRealisasi = hasItemRealisasi
    ? Math.min(MAX_HARGA_REALISASI, itemRealisasiSum)
    : legacyHargaRealisasi;

  const estimasiTotal =
    activeRincian.length > 0 && rincianTotals.hasPricedItem
      ? rincianTotals.estimasiPagu
      : jumlahPax !== undefined && hargaPerPax !== undefined
      ? Math.round(jumlahPax * hargaPerPax)
      : undefined;

  const realisasiPerPax =
    jumlahPax !== undefined && jumlahPax > 0 && hargaRealisasi !== undefined
      ? Math.round(hargaRealisasi / jumlahPax)
      : undefined;

  const selisihEstimasi =
    estimasiTotal !== undefined && hargaRealisasi !== undefined
      ? estimasiTotal - hargaRealisasi
      : undefined;

  const melebihiEstimasi = selisihEstimasi !== undefined && selisihEstimasi < 0;
  const melebihiHargaPerPax =
    hasExceedingItemShs ||
    (activeRincian.length <= 1 &&
      realisasiPerPax !== undefined &&
      hargaPerPax !== undefined &&
      hargaPerPax > 0 &&
      realisasiPerPax > hargaPerPax);

  const efisiensiPersen =
    estimasiTotal !== undefined && estimasiTotal > 0 && selisihEstimasi !== undefined
      ? Math.round((selisihEstimasi / estimasiTotal) * 100)
      : undefined;

  const satuanSummary =
    rincianTotals.summaryLabel ||
    (jumlahPax !== undefined
      ? `${jumlahPax.toLocaleString('id-ID')} ${kategoriBelanja === 'souvenir' ? 'Unit' : 'pax'}`
      : '');

  return {
    isActive,
    kategoriBelanja,
    jumlahPax,
    hargaPerPax,
    hargaRealisasi,
    estimasiTotal,
    realisasiPerPax,
    selisihEstimasi,
    melebihiEstimasi,
    melebihiHargaPerPax,
    hasExceedingItemShs,
    efisiensiPersen,
    rincianItems,
    satuanSummary,
  };
}

export const STATUS_PENCAIRAN_LIST: StatusPencairan[] = [
  'Belum',
  'Sudah',
];

export const MEKANISME_PENCAIRAN_LIST: MekanismePencairan[] = [
  'Langsung (LS)',
  'Ganti Uang Persediaan (GU)',
  'Tambahan Uang Persediaan (TU)',
];

export const TEMPLATE_TAHAPAN_PEKERJAAN: Record<JenisPelaksanaan, string[]> = {
  Perorangan: [
    'Persiapan & SPK',
    'Laporan Pendahuluan',
    'Laporan Antara (Jika Ada)',
    'Laporan Akhir & BAST',
    'Laporan Pertanggungjawaban (Dokumen Pencairan)',
  ],
  'Badan Usaha': [
    'Rapat Persiapan/PCM',
    'Laporan Pendahuluan',
    'Laporan Antara (Jika Ada)',
    'Draf Laporan Akhir',
    'Laporan Akhir & BAST',
  ],
};

export function createTahapId(index: number): string {
  return `tahap-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;
}

export function buildTemplateTahapan(jenis: JenisPelaksanaan): TahapPekerjaan[] {
  const names = TEMPLATE_TAHAPAN_PEKERJAAN[jenis] || TEMPLATE_TAHAPAN_PEKERJAAN.Perorangan;
  return names.map((nama, idx) => ({
    id: `tpl-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
    urutan: idx + 1,
    nama,
    status: 'belum_mulai' as StatusTahapPekerjaan,
  }));
}

export function createTerminId(index: number): string {
  return `termin-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;
}

export function buildDefaultTerminPencairan(): TerminPekerjaan[] {
  return [
    {
      id: createTerminId(1),
      urutan: 1,
      nama: 'Termin 1',
      persentase: 50,
      status: 'Belum',
    },
    {
      id: createTerminId(2),
      urutan: 2,
      nama: 'Termin 2 (Pelunasan)',
      persentase: 50,
      status: 'Belum',
    },
  ];
}

export function normalizeTerminOrder(termins: TerminPekerjaan[]): TerminPekerjaan[] {
  return termins.slice(0, MAX_TERMIN_PEKERJAAN).map((t, idx) => ({
    ...t,
    id: (t.id || '').trim() || createTerminId(idx + 1),
    urutan: idx + 1,
    nama: (t.nama || '').trim() || `Termin ${idx + 1}`,
    status: t.status === 'Sudah' ? 'Sudah' : 'Belum',
  }));
}

export function resolveStatusPencairanFromTermin(
  skemaPembayaran?: SkemaPembayaran,
  currentStatus?: StatusPencairan,
  termins?: TerminPekerjaan[]
): StatusPencairan {
  if (skemaPembayaran === 'Termin' && Array.isArray(termins) && termins.length > 0) {
    return termins.every((t) => t.status === 'Sudah') ? 'Sudah' : 'Belum';
  }
  return currentStatus === 'Sudah' ? 'Sudah' : 'Belum';
}

export interface TerminPencairanSummary {
  skemaPembayaran: SkemaPembayaran;
  totalTermin: number;
  sudahCount: number;
  belumCount: number;
  isAllSudah: boolean;
  isPartial: boolean;
  totalPersenCair: number;
  totalNilaiCair: number;
  hasNominalCair: boolean;
  summaryLabel: string;
  compactLabel: string;
}

export function resolveTerminNominal(
  termin: Pick<TerminPekerjaan, 'nilaiRupiah' | 'persentase'>,
  nilaiKontrak?: number
): number | undefined {
  if (typeof termin.nilaiRupiah === 'number' && Number.isFinite(termin.nilaiRupiah)) {
    return Math.max(0, Math.round(termin.nilaiRupiah));
  }
  if (
    typeof termin.persentase === 'number' &&
    Number.isFinite(termin.persentase) &&
    typeof nilaiKontrak === 'number' &&
    Number.isFinite(nilaiKontrak) &&
    nilaiKontrak >= 0
  ) {
    return Math.round((termin.persentase / 100) * nilaiKontrak);
  }
  return undefined;
}

export function summarizeTerminPencairan(
  paket: Pick<
    PaketPekerjaan,
    'skemaPembayaran' | 'statusPencairan' | 'terminPencairan' | 'nilaiKontrak'
  >
): TerminPencairanSummary {
  const termins = Array.isArray(paket.terminPencairan) ? paket.terminPencairan : [];
  const skema: SkemaPembayaran =
    paket.skemaPembayaran === 'Termin' || (paket.skemaPembayaran === undefined && termins.length > 0)
      ? 'Termin'
      : 'Sekaligus';

  if (skema === 'Sekaligus' || termins.length === 0) {
    const isSudah = paket.statusPencairan === 'Sudah';
    const hasKontrak =
      typeof paket.nilaiKontrak === 'number' && Number.isFinite(paket.nilaiKontrak);
    const totalNilaiCair = isSudah && hasKontrak ? Math.max(0, Math.round(paket.nilaiKontrak!)) : 0;
    return {
      skemaPembayaran: 'Sekaligus',
      totalTermin: 0,
      sudahCount: isSudah ? 1 : 0,
      belumCount: isSudah ? 0 : 1,
      isAllSudah: isSudah,
      isPartial: false,
      totalPersenCair: isSudah ? 100 : 0,
      totalNilaiCair,
      hasNominalCair: isSudah && hasKontrak,
      summaryLabel: isSudah ? 'Sudah (Sekaligus)' : 'Belum (Sekaligus)',
      compactLabel: isSudah ? 'Sudah' : 'Belum',
    };
  }

  let sudahCount = 0;
  let totalPersenCair = 0;
  let totalNilaiCair = 0;
  let hasNominalCair = false;
  for (const t of termins) {
    if (t.status === 'Sudah') {
      sudahCount += 1;
      if (typeof t.persentase === 'number' && Number.isFinite(t.persentase)) {
        totalPersenCair += t.persentase;
      }
      const nominal = resolveTerminNominal(t, paket.nilaiKontrak);
      if (nominal !== undefined) {
        totalNilaiCair += nominal;
        hasNominalCair = true;
      }
    }
  }
  const totalTermin = termins.length;
  const belumCount = totalTermin - sudahCount;
  const isAllSudah = sudahCount === totalTermin;
  const isPartial = sudahCount > 0 && sudahCount < totalTermin;

  const summaryLabel = isAllSudah
    ? `Sudah (${sudahCount}/${totalTermin} Termin)`
    : isPartial
    ? `Sebagian (${sudahCount}/${totalTermin} Termin)`
    : `Belum (0/${totalTermin} Termin)`;

  return {
    skemaPembayaran: 'Termin',
    totalTermin,
    sudahCount,
    belumCount,
    isAllSudah,
    isPartial,
    totalPersenCair: Math.min(100, Math.round(totalPersenCair)),
    totalNilaiCair,
    hasNominalCair,
    summaryLabel,
    compactLabel: `${sudahCount}/${totalTermin} Termin Cair`,
  };
}

export function resolvePaketTanggalPencairan(
  paket: Pick<
    PaketPekerjaan,
    'skemaPembayaran' | 'statusPencairan' | 'tanggalPencairan' | 'terminPencairan'
  >
): string | undefined {
  const termins = Array.isArray(paket.terminPencairan) ? paket.terminPencairan : [];
  const skema: SkemaPembayaran =
    paket.skemaPembayaran === 'Termin' || (paket.skemaPembayaran === undefined && termins.length > 0)
      ? 'Termin'
      : 'Sekaligus';

  if (skema === 'Termin' && termins.length > 0) {
    const dates = termins
      .filter((tr) => tr.status === 'Sudah' && (tr.tanggalCair || '').trim() !== '')
      .map((tr) => (tr.tanggalCair || '').trim())
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .sort();
    return dates.length > 0 ? dates[dates.length - 1] : undefined;
  }

  const raw = (paket.tanggalPencairan || '').trim();
  return raw || undefined;
}

export function normalizeTahapanOrder(tahapan: TahapPekerjaan[]): TahapPekerjaan[] {
  return tahapan.map((t, idx) => ({
    ...t,
    urutan: idx + 1,
    nama: t.nama.trim(),
  }));
}

export function resolvePaketTanggalSelesai(
  tahapan: TahapPekerjaan[],
  currentTanggalSelesai?: string,
  todayIso: string = getTodayLocalIso()
): string | undefined {
  const allDone = tahapan.length > 0 && tahapan.every((t) => t.status === 'selesai');
  if (!allDone) {
    return undefined;
  }
  const existing = (currentTanggalSelesai || '').trim();
  if (existing) {
    return existing;
  }
  const stageDates = tahapan
    .map((t) => (t.tanggalSelesai || '').trim())
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  return stageDates[stageDates.length - 1] || todayIso;
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) && amount >= 0 ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function parseRupiahInput(raw: string): number {
  const digits = (raw || '').replace(/[^\d]/g, '');
  if (!digits) return 0;
  const parsed = Number(digits);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(1_000_000_000_000, parsed);
}

export function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isoToUtcDays(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || '').trim());
  if (!m) return null;
  const dt = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.floor(dt / 86_400_000);
}

function utcDaysToIso(days: number): string {
  const d = new Date(days * 86_400_000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const BULAN_INDONESIA = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

/**
 * Formats YYYY-MM-DD into readable Indonesian date format (e.g., "1 Januari 2000").
 */
export function formatTanggalDisplay(iso?: string): string {
  const raw = (iso || '').trim();
  if (!raw) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return raw;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return raw;
  return `${day} ${BULAN_INDONESIA[monthIdx]} ${year}`;
}

/**
 * Formats YYYY-MM-DD into numeric DD-MM-YYYY format (e.g., "01-01-2000").
 */
export function formatTanggalDdMmYyyy(iso?: string): string {
  const raw = (iso || '').trim();
  if (!raw) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return raw;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export const MAX_DURASI_HARI_KERJA = 1825;

/**
 * Calculates end date with Tanggal Mulai counted as Day 1 (Hari ke-1):
 * e.g. 2026-08-19 + 93 calendar days = 2026-11-19 (startDays + steps - 1).
 * Returns '' if startIso is invalid or calendarDays < 1.
 */
export function addCalendarDaysIso(startIso: string, calendarDays: number): string {
  const startDays = isoToUtcDays(startIso);
  if (startDays === null || !Number.isFinite(calendarDays)) return '';
  const steps = Math.floor(calendarDays);
  if (steps < 1) return '';
  const clampedSteps = Math.min(MAX_DURASI_HARI_KERJA, steps);
  return utcDaysToIso(startDays + clampedSteps - 1);
}

/**
 * Counts inclusive calendar days from startIso (Day 1) up to and including endIso.
 */
export function countCalendarDaysBetweenIso(startIso: string, endIso: string): number {
  const startDays = isoToUtcDays(startIso);
  const endDays = isoToUtcDays(endIso);
  if (startDays === null || endDays === null || endDays < startDays) {
    return 0;
  }
  return Math.min(MAX_DURASI_HARI_KERJA, endDays - startDays + 1);
}

export const MIN_TAHUN_ANGGARAN = 2000;
export const MAX_TAHUN_ANGGARAN = 2100;

export function getPaketTahunAnggaran(
  paket: Pick<PaketPekerjaan, 'tahunAnggaran' | 'tanggalMulai'>
): number {
  if (
    typeof paket.tahunAnggaran === 'number' &&
    Number.isInteger(paket.tahunAnggaran) &&
    paket.tahunAnggaran >= MIN_TAHUN_ANGGARAN &&
    paket.tahunAnggaran <= MAX_TAHUN_ANGGARAN
  ) {
    return paket.tahunAnggaran;
  }
  const match = /^(\d{4})-/.exec((paket.tanggalMulai || '').trim());
  if (match) {
    const yr = Number(match[1]);
    if (yr >= MIN_TAHUN_ANGGARAN && yr <= MAX_TAHUN_ANGGARAN) {
      return yr;
    }
  }
  return new Date().getFullYear();
}

export function getAvailableTahunAnggaran(
  list: PaketPekerjaan[],
  rekeningList: RekeningAnggaran[] = []
): number[] {
  const years = new Set<number>();
  for (const item of list) {
    years.add(getPaketTahunAnggaran(item));
  }
  for (const rek of rekeningList) {
    if (
      typeof rek.tahunAnggaran === 'number' &&
      Number.isInteger(rek.tahunAnggaran) &&
      rek.tahunAnggaran >= MIN_TAHUN_ANGGARAN &&
      rek.tahunAnggaran <= MAX_TAHUN_ANGGARAN
    ) {
      years.add(rek.tahunAnggaran);
    }
  }
  return Array.from(years).sort((a, b) => b - a);
}

export function getAvailablePicNames(list: PaketPekerjaan[]): string[] {
  const names = new Set<string>();
  for (const item of list) {
    const pic = (item.picNama || '').trim();
    if (pic) names.add(pic);
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b, 'id-ID'));
}

export function extractSubKegiatanPrefix(kodeRekening?: string): string {
  const parts = (kodeRekening || '').trim().split(/\s+/);
  if (parts.length >= 2) {
    const first = parts[0].trim();
    if (first.includes('.') && !/^5\./.test(first)) {
      return first.toUpperCase();
    }
  }
  return '';
}

export function normalizeKodeRekening(raw?: string): string {
  return (raw || '').trim().replace(/\s+/g, '').toUpperCase();
}

export function buildRekeningUniqueKey(tahunAnggaran: number, kodeRekening: string): string {
  return `${tahunAnggaran}::${normalizeKodeRekening(kodeRekening)}`;
}

export interface RekeningValidationInput {
  kodeRekening: string;
  uraian: string;
  subKegiatan?: string;
  tahunAnggaran: number;
  paguAnggaran: number;
  isMakananMinuman?: boolean;
  kategoriBelanja?: KategoriBelanjaStored;
  jumlahPax?: number;
  hargaPerPax?: number;
  maminRincian?: RekeningMaminItem[];
}

export function validateRekeningAnggaranInput(
  input: RekeningValidationInput,
  existingList: RekeningAnggaran[],
  editingId?: string
): string | null {
  const cleanedKode = (input.kodeRekening || '').trim();
  if (!cleanedKode) {
    return 'Kode Rekening wajib diisi (contoh: 5.1.02.02.01.0029).';
  }
  if (cleanedKode.length > 100) {
    return 'Kode Rekening maksimal 100 karakter.';
  }
  if (!/^[a-zA-Z0-9._\-\/\s]+$/.test(cleanedKode)) {
    return 'Kode Rekening hanya boleh berisi angka, huruf, titik, garis miring, atau tanda hubung.';
  }
  if (!(input.uraian || '').trim()) {
    return 'Uraian Belanja wajib diisi.';
  }
  if (input.uraian.trim().length > 300) {
    return 'Uraian Belanja maksimal 300 karakter.';
  }
  if ((input.subKegiatan || '').trim().length > 300) {
    return 'Nama Sub Kegiatan maksimal 300 karakter.';
  }
  if (
    !Number.isFinite(input.tahunAnggaran) ||
    !Number.isInteger(input.tahunAnggaran) ||
    input.tahunAnggaran < MIN_TAHUN_ANGGARAN ||
    input.tahunAnggaran > MAX_TAHUN_ANGGARAN
  ) {
    return `Tahun Anggaran harus berupa tahun valid (${MIN_TAHUN_ANGGARAN}–${MAX_TAHUN_ANGGARAN}).`;
  }
  if (!Number.isFinite(input.paguAnggaran) || input.paguAnggaran < 0 || input.paguAnggaran > 1_000_000_000_000) {
    return 'Pagu Anggaran Rekening harus berupa angka bernilai 0 atau lebih.';
  }

  const allowZeroQuota = input.paguAnggaran === 0;
  const hasRincianArray =
    Array.isArray(input.maminRincian) && input.maminRincian.length > 0;
  const isSouvenirInput =
    input.kategoriBelanja === 'souvenir' ||
    (input.kategoriBelanja !== 'mamin' && isSuvenirRekeningOrText(cleanedKode, input.uraian));
  if (input.isMakananMinuman) {
    if (hasRincianArray) {
      if (input.maminRincian!.length > MAX_MAMIN_RINCIAN) {
        return isSouvenirInput
          ? `Rincian Souvenir/Cendera Mata maksimal ${MAX_MAMIN_RINCIAN} baris item.`
          : `Rincian Makanan & Minuman maksimal ${MAX_MAMIN_RINCIAN} baris item.`;
      }
      let sumVol = 0;
      for (let idx = 0; idx < input.maminRincian!.length; idx++) {
        const row = input.maminRincian![idx];
        const rowLabel = isSouvenirInput
          ? `Baris Souvenir/Cendera Mata #${idx + 1}`
          : `Baris Mamin #${idx + 1}`;
        const rowUraian = (row.uraian || '').trim();
        if (!rowUraian) {
          return isSouvenirInput
            ? `${rowLabel}: Uraian item souvenir/cendera mata wajib diisi.`
            : `${rowLabel}: Uraian komponen makanan & minuman wajib diisi.`;
        }
        if (rowUraian.length > 200) {
          return `${rowLabel}: Uraian maksimal 200 karakter.`;
        }
        if ((row.spesifikasi || '').trim().length > 300) {
          return `${rowLabel}: Spesifikasi maksimal 300 karakter.`;
        }
        const rowSatuan = (row.satuan || '').trim();
        if (!rowSatuan) {
          return isSouvenirInput
            ? `${rowLabel}: Satuan (mis. Buah, Unit, Paket) wajib diisi.`
            : `${rowLabel}: Satuan (mis. Orang, Dus, Pax) wajib diisi.`;
        }
        if (rowSatuan.length > 40) {
          return `${rowLabel}: Satuan maksimal 40 karakter.`;
        }
        if (
          !Number.isFinite(row.volume) ||
          !Number.isInteger(row.volume) ||
          row.volume < (allowZeroQuota ? 0 : 1)
        ) {
          return allowZeroQuota
            ? `${rowLabel} (${rowUraian}): Volume kuota tidak boleh bernilai negatif.`
            : `${rowLabel} (${rowUraian}): Volume kuota wajib diisi minimal 1 ${rowSatuan}.`;
        }
        if (row.volume > MAX_JUMLAH_PAX) {
          return `${rowLabel} (${rowUraian}): Volume maksimal ${MAX_JUMLAH_PAX.toLocaleString('id-ID')} ${rowSatuan}.`;
        }
        if (
          row.hargaSatuan !== undefined &&
          (!Number.isFinite(row.hargaSatuan) ||
            row.hargaSatuan < 0 ||
            row.hargaSatuan > MAX_HARGA_PER_PAX)
        ) {
          return `${rowLabel} (${rowUraian}): Harga Satuan (SHS) harus bernilai Rp 0 hingga ${formatRupiah(MAX_HARGA_PER_PAX)}.`;
        }
        if (
          row.ppnPersen !== undefined &&
          (!Number.isFinite(row.ppnPersen) ||
            row.ppnPersen < 0 ||
            row.ppnPersen > MAX_PPN_PERSEN)
        ) {
          return `${rowLabel} (${rowUraian}): PPN (%) harus bernilai antara 0% hingga ${MAX_PPN_PERSEN}%.`;
        }
        sumVol += row.volume;
      }
      if (sumVol > MAX_JUMLAH_PAX) {
        return isSouvenirInput
          ? `Akumulasi volume seluruh rincian Souvenir/Cendera Mata maksimal ${MAX_JUMLAH_PAX.toLocaleString('id-ID')}.`
          : `Akumulasi volume seluruh rincian Mamin maksimal ${MAX_JUMLAH_PAX.toLocaleString('id-ID')}.`;
      }
    } else {
      if (allowZeroQuota) {
        if (
          input.jumlahPax !== undefined &&
          (!Number.isFinite(input.jumlahPax) ||
            !Number.isInteger(input.jumlahPax) ||
            input.jumlahPax < 0 ||
            input.jumlahPax > MAX_JUMLAH_PAX)
        ) {
          return `Kuota Jumlah Pax harus berupa bilangan bulat antara 0 sampai ${MAX_JUMLAH_PAX.toLocaleString('id-ID')} pax.`;
        }
      } else {
        if (
          input.jumlahPax === undefined ||
          !Number.isFinite(input.jumlahPax) ||
          !Number.isInteger(input.jumlahPax) ||
          input.jumlahPax < 1
        ) {
          return isSouvenirInput
            ? 'Kuota Jumlah Unit/Buah untuk rekening Souvenir/Cendera Mata wajib diisi minimal 1 unit.'
            : 'Kuota Jumlah Pax untuk rekening makanan dan minuman wajib diisi minimal 1 pax.';
        }
        if (input.jumlahPax > MAX_JUMLAH_PAX) {
          return `Kuota Jumlah Pax maksimal ${MAX_JUMLAH_PAX.toLocaleString('id-ID')} pax.`;
        }
      }
    }
    if (
      input.hargaPerPax !== undefined &&
      (!Number.isFinite(input.hargaPerPax) ||
        input.hargaPerPax < 0 ||
        input.hargaPerPax > MAX_HARGA_PER_PAX)
    ) {
      return `Harga / Pax (SHS) maksimal ${formatRupiah(MAX_HARGA_PER_PAX)}.`;
    }
  } else {
    if (
      input.jumlahPax !== undefined &&
      (!Number.isFinite(input.jumlahPax) ||
        !Number.isInteger(input.jumlahPax) ||
        input.jumlahPax < (allowZeroQuota ? 0 : 1) ||
        input.jumlahPax > MAX_JUMLAH_PAX)
    ) {
      return `Kuota Jumlah Pax harus berupa bilangan bulat antara ${allowZeroQuota ? 0 : 1} sampai ${MAX_JUMLAH_PAX.toLocaleString('id-ID')} pax.`;
    }
    if (
      input.hargaPerPax !== undefined &&
      (!Number.isFinite(input.hargaPerPax) ||
        input.hargaPerPax < 0 ||
        input.hargaPerPax > MAX_HARGA_PER_PAX)
    ) {
      return `Harga / Pax harus bernilai antara Rp 0 hingga ${formatRupiah(MAX_HARGA_PER_PAX)}.`;
    }
  }

  const targetKey = buildRekeningUniqueKey(input.tahunAnggaran, cleanedKode);
  const duplicate = existingList.find(
    (r) => r.id !== editingId && buildRekeningUniqueKey(r.tahunAnggaran, r.kodeRekening) === targetKey
  );
  if (duplicate) {
    return `Kode Rekening "${cleanedKode}" untuk TA ${input.tahunAnggaran} sudah terdaftar (${duplicate.uraian}). 1 Kode Rekening hanya memiliki 1 Pagu Anggaran.`;
  }

  return null;
}

export interface ResolvedPaketPaguInfo {
  rekening: RekeningAnggaran | null;
  dedupeKey: string;
  kodeRekening: string;
  namaRekening: string;
  paguAnggaran: number;
  hasRekening: boolean;
}

export function resolvePaketPaguInfo(
  paket: Pick<
    PaketPekerjaan,
    'id' | 'rekeningId' | 'kodeRekening' | 'namaRekening' | 'nilaiAnggaran' | 'tahunAnggaran' | 'tanggalMulai'
  >,
  rekeningList: RekeningAnggaran[] = []
): ResolvedPaketPaguInfo {
  const byId = paket.rekeningId
    ? rekeningList.find((r) => r.id === paket.rekeningId) || null
    : null;
  const tahun = getPaketTahunAnggaran(paket);
  const normalizedKode = normalizeKodeRekening(paket.kodeRekening);
  const byKode =
    !byId && normalizedKode
      ? rekeningList.find(
          (r) => buildRekeningUniqueKey(r.tahunAnggaran, r.kodeRekening) === `${tahun}::${normalizedKode}`
        ) || null
      : null;

  const matched = byId || byKode;
  if (matched) {
    return {
      rekening: matched,
      dedupeKey: `rek:${matched.id}`,
      kodeRekening: matched.kodeRekening,
      namaRekening: matched.uraian,
      paguAnggaran: Number.isFinite(matched.paguAnggaran) ? matched.paguAnggaran : 0,
      hasRekening: true,
    };
  }

  if (paket.rekeningId) {
    return {
      rekening: null,
      dedupeKey: `rek:${paket.rekeningId}`,
      kodeRekening: (paket.kodeRekening || '').trim(),
      namaRekening: (paket.namaRekening || '').trim(),
      paguAnggaran: Number.isFinite(paket.nilaiAnggaran) ? paket.nilaiAnggaran : 0,
      hasRekening: true,
    };
  }

  if (normalizedKode) {
    return {
      rekening: null,
      dedupeKey: `kode:${tahun}::${normalizedKode}`,
      kodeRekening: (paket.kodeRekening || '').trim(),
      namaRekening: (paket.namaRekening || '').trim(),
      paguAnggaran: Number.isFinite(paket.nilaiAnggaran) ? paket.nilaiAnggaran : 0,
      hasRekening: true,
    };
  }

  return {
    rekening: null,
    dedupeKey: `paket:${paket.id}`,
    kodeRekening: '',
    namaRekening: '',
    paguAnggaran: Number.isFinite(paket.nilaiAnggaran) ? paket.nilaiAnggaran : 0,
    hasRekening: false,
  };
}

export interface RekeningMaminItemUsage {
  item: RekeningMaminItem;
  terpakai: number;
  sisa: number;
  isOverQuota: boolean;
  realisasiTotal: number;
}

export interface RekeningAnggaranSummary {
  rekening: RekeningAnggaran;
  subKegiatan?: string;
  subKegiatanPrefix?: string;
  subKegiatanLabel: string;
  subKegiatanGroupKey: string;
  jumlahPaket: number;
  paketSelesai: number;
  totalNilaiKontrak: number;
  totalSudahCair: number;
  sisaPagu: number;
  serapanPersen: number;
  isOverBudget: boolean;
  isMakananMinuman: boolean;
  kategoriBelanja: KategoriBelanjaKhusus;
  kuotaPax?: number;
  hargaPerPax?: number;
  totalPaxTerpakai: number;
  sisaPax?: number;
  serapanPaxPersen?: number;
  isOverPax: boolean;
  totalHargaRealisasiMamin: number;
  maminRincian: RekeningMaminItem[];
  maminTotals: RekeningMaminTotals;
  rincianUsage: RekeningMaminItemUsage[];
  unmatchedPaxTerpakai: number;
}

function pickMostFrequentLabel(counts: Map<string, { label: string; count: number }> | undefined): string {
  if (!counts || counts.size === 0) return '';
  let bestLabel = '';
  let bestCount = -1;
  for (const entry of counts.values()) {
    if (entry.count > bestCount) {
      bestCount = entry.count;
      bestLabel = entry.label;
    }
  }
  return bestLabel;
}

function recordLabelCount(
  map: Map<string, Map<string, { label: string; count: number }>>,
  bucketKey: string,
  rawLabel?: string
) {
  const clean = (rawLabel || '').trim();
  if (!bucketKey || !clean) return;
  let inner = map.get(bucketKey);
  if (!inner) {
    inner = new Map();
    map.set(bucketKey, inner);
  }
  const norm = clean.toLowerCase();
  const prev = inner.get(norm);
  if (prev) {
    prev.count += 1;
  } else {
    inner.set(norm, { label: clean, count: 1 });
  }
}

export function summarizeRekeningAnggaran(
  rekeningList: RekeningAnggaran[],
  paketList: PaketPekerjaan[],
  todayIso: string = getTodayLocalIso(),
  subKegiatanList: SubKegiatanMaster[] = []
): RekeningAnggaranSummary[] {
  const grouped = new Map<string, PaketPekerjaan[]>();
  const prefixSubYearMap = new Map<string, Map<string, { label: string; count: number }>>();
  const prefixSubGlobalMap = new Map<string, Map<string, { label: string; count: number }>>();
  const masterPrefixMap = new Map<string, string>();

  for (const master of subKegiatanList) {
    const cleanKode = (master.kodeSubKegiatan || '').trim();
    const cleanNama = (master.nama || '').trim();
    if (cleanKode && cleanNama && !masterPrefixMap.has(cleanKode)) {
      masterPrefixMap.set(cleanKode, cleanNama);
    }
  }

  for (const rek of rekeningList) {
    const prefix = extractSubKegiatanPrefix(rek.kodeRekening);
    if (prefix && rek.subKegiatan?.trim()) {
      recordLabelCount(prefixSubYearMap, `${rek.tahunAnggaran}::${prefix}`, rek.subKegiatan);
      recordLabelCount(prefixSubGlobalMap, prefix, rek.subKegiatan);
    }
  }

  for (const paket of paketList) {
    const info = resolvePaketPaguInfo(paket, rekeningList);
    const prefix = extractSubKegiatanPrefix(info.kodeRekening || paket.kodeRekening);
    const ta = info.rekening?.tahunAnggaran ?? getPaketTahunAnggaran(paket);
    if (prefix && paket.subKegiatan?.trim()) {
      recordLabelCount(prefixSubYearMap, `${ta}::${prefix}`, paket.subKegiatan);
      recordLabelCount(prefixSubGlobalMap, prefix, paket.subKegiatan);
    }
    if (info.rekening) {
      const bucket = grouped.get(info.rekening.id) || [];
      bucket.push(paket);
      grouped.set(info.rekening.id, bucket);
    }
  }

  return [...rekeningList]
    .sort((a, b) => {
      if (b.tahunAnggaran !== a.tahunAnggaran) return b.tahunAnggaran - a.tahunAnggaran;
      return a.kodeRekening.localeCompare(b.kodeRekening, 'id-ID');
    })
    .map((rekening) => {
      const linked = grouped.get(rekening.id) || [];
      const linkedSubCounts = new Map<string, { label: string; count: number }>();
      for (const lp of linked) {
        const cleanSub = (lp.subKegiatan || '').trim();
        if (cleanSub) {
          const norm = cleanSub.toLowerCase();
          const prev = linkedSubCounts.get(norm);
          if (prev) prev.count += 1;
          else linkedSubCounts.set(norm, { label: cleanSub, count: 1 });
        }
      }
      const subKegiatanPrefix = extractSubKegiatanPrefix(rekening.kodeRekening) || undefined;
      const explicitSub = (rekening.subKegiatan || '').trim();
      const fromLinkedPackets = pickMostFrequentLabel(linkedSubCounts);
      const fromPrefix = subKegiatanPrefix
        ? masterPrefixMap.get(subKegiatanPrefix) ||
          pickMostFrequentLabel(prefixSubYearMap.get(`${rekening.tahunAnggaran}::${subKegiatanPrefix}`)) ||
          pickMostFrequentLabel(prefixSubGlobalMap.get(subKegiatanPrefix))
        : '';
      const resolvedSub = explicitSub || fromLinkedPackets || fromPrefix || undefined;
      const subKegiatanLabel =
        resolvedSub ||
        (subKegiatanPrefix ? `Sub Kegiatan ${subKegiatanPrefix}` : 'Belum Ada Sub Kegiatan');
      const subKegiatanGroupKey = resolvedSub
        ? `name:${resolvedSub.toLowerCase()}`
        : subKegiatanPrefix
        ? `prefix:${subKegiatanPrefix}`
        : '__unassigned__';
      const maminRincian = normalizeMaminRincian(rekening.maminRincian).filter(
        (r) => r.uraian !== ''
      );
      const maminTotals = computeRekeningMaminTotals(maminRincian);
      const itemAccum = new Map<string, { terpakai: number; realisasiTotal: number }>();
      for (const mr of maminRincian) {
        itemAccum.set(mr.id, { terpakai: 0, realisasiTotal: 0 });
      }

      let totalNilaiKontrak = 0;
      let totalSudahCair = 0;
      let paketSelesai = 0;
      let totalPaxTerpakai = 0;
      let totalHargaRealisasiMamin = 0;
      let unmatchedPaxTerpakai = 0;

      for (const p of linked) {
        if (typeof p.nilaiKontrak === 'number' && Number.isFinite(p.nilaiKontrak)) {
          totalNilaiKontrak += p.nilaiKontrak;
        }
        totalSudahCair += summarizeTerminPencairan(p).totalNilaiCair;
        const pktMaminItems = normalizeMaminPemakaian(p.maminPemakaian).filter(
          (mi) => mi.volume > 0
        );
        if (pktMaminItems.length > 0) {
          let pktVol = 0;
          let pktRealisasiFromItems = 0;
          let hasItemRealisasi = false;
          for (const mi of pktMaminItems) {
            pktVol += mi.volume;
            const itemRealisasiSub =
              typeof mi.hargaRealisasi === 'number'
                ? Math.round(mi.volume * mi.hargaRealisasi)
                : undefined;
            if (itemRealisasiSub !== undefined) {
              hasItemRealisasi = true;
              pktRealisasiFromItems += itemRealisasiSub;
            }
            const matchedMaster = maminRincian.find((mr) =>
              matchPaketItemToRekeningItem(mr, mi)
            );
            if (matchedMaster) {
              const bucket = itemAccum.get(matchedMaster.id)!;
              bucket.terpakai += mi.volume;
              if (itemRealisasiSub !== undefined) {
                bucket.realisasiTotal += itemRealisasiSub;
              }
            } else if (maminRincian.length > 0) {
              unmatchedPaxTerpakai += mi.volume;
            }
          }
          totalPaxTerpakai += pktVol;
          if (hasItemRealisasi) {
            totalHargaRealisasiMamin += pktRealisasiFromItems;
          } else if (
            typeof p.hargaRealisasi === 'number' &&
            Number.isFinite(p.hargaRealisasi) &&
            p.hargaRealisasi >= 0
          ) {
            totalHargaRealisasiMamin += p.hargaRealisasi;
          }
        } else {
          if (typeof p.jumlahPax === 'number' && Number.isFinite(p.jumlahPax) && p.jumlahPax > 0) {
            const roundedPax = Math.round(p.jumlahPax);
            totalPaxTerpakai += roundedPax;
            if (maminRincian.length === 1) {
              const bucket = itemAccum.get(maminRincian[0].id)!;
              bucket.terpakai += roundedPax;
              if (typeof p.hargaRealisasi === 'number' && p.hargaRealisasi >= 0) {
                bucket.realisasiTotal += p.hargaRealisasi;
              }
            } else if (maminRincian.length > 1) {
              unmatchedPaxTerpakai += roundedPax;
            }
          }
          if (
            typeof p.hargaRealisasi === 'number' &&
            Number.isFinite(p.hargaRealisasi) &&
            p.hargaRealisasi >= 0
          ) {
            totalHargaRealisasiMamin += p.hargaRealisasi;
          }
        }
        if (computePaketProgress(p, todayIso).overallStatus === 'selesai') {
          paketSelesai += 1;
        }
      }

      const rincianUsage: RekeningMaminItemUsage[] = maminRincian.map((mr) => {
        const acc = itemAccum.get(mr.id) || { terpakai: 0, realisasiTotal: 0 };
        const sisa = mr.volume - acc.terpakai;
        return {
          item: mr,
          terpakai: acc.terpakai,
          sisa,
          isOverQuota: acc.terpakai > mr.volume,
          realisasiTotal: acc.realisasiTotal,
        };
      });

      const pagu = Number.isFinite(rekening.paguAnggaran) ? rekening.paguAnggaran : 0;
      const sisaPagu = pagu - totalNilaiKontrak;
      const serapanPersen = pagu > 0 ? Math.round((totalNilaiKontrak / pagu) * 100) : 0;
      const kategoriBelanja = getRekeningKategoriBelanja(rekening);
      const isMamin = kategoriBelanja !== 'reguler';
      const legacyKuotaPax =
        typeof rekening.jumlahPax === 'number' &&
        Number.isFinite(rekening.jumlahPax) &&
        rekening.jumlahPax >= 0
          ? Math.round(rekening.jumlahPax)
          : undefined;
      const kuotaPax =
        maminRincian.length > 0 ? maminTotals.totalVolume : legacyKuotaPax;
      const hargaPerPax =
        typeof rekening.hargaPerPax === 'number' &&
        Number.isFinite(rekening.hargaPerPax) &&
        rekening.hargaPerPax >= 0
          ? Math.round(rekening.hargaPerPax)
          : maminRincian.length === 1 && maminRincian[0].hargaSatuan !== undefined
          ? computeItemSubtotalWithPpn(1, maminRincian[0].hargaSatuan, maminRincian[0].ppnPersen)
          : undefined;
      const sisaPax = kuotaPax !== undefined ? kuotaPax - totalPaxTerpakai : undefined;
      const serapanPaxPersen =
        kuotaPax !== undefined && kuotaPax > 0
          ? Math.round((totalPaxTerpakai / kuotaPax) * 100)
          : undefined;
      const hasAnyOverItemQuota = rincianUsage.some((u) => u.isOverQuota);

      return {
        rekening,
        subKegiatan: resolvedSub,
        subKegiatanPrefix,
        subKegiatanLabel,
        subKegiatanGroupKey,
        jumlahPaket: linked.length,
        paketSelesai,
        totalNilaiKontrak,
        totalSudahCair,
        sisaPagu,
        serapanPersen,
        isOverBudget: totalNilaiKontrak > pagu,
        isMakananMinuman: isMamin,
        kategoriBelanja,
        kuotaPax,
        hargaPerPax,
        totalPaxTerpakai,
        sisaPax,
        serapanPaxPersen,
        isOverPax:
          (kuotaPax !== undefined && totalPaxTerpakai > kuotaPax) || hasAnyOverItemQuota,
        totalHargaRealisasiMamin,
        maminRincian,
        maminTotals,
        rincianUsage,
        unmatchedPaxTerpakai,
      };
    });
}

export interface SubKegiatanRekeningGroup {
  groupKey: string;
  subKegiatan: string;
  subKegiatanPrefix?: string;
  colorIndex: number;
  items: RekeningAnggaranSummary[];
  totalPagu: number;
  totalKontrak: number;
  totalSudahCair: number;
  totalSisaPagu: number;
  totalKegiatan: number;
}

export function groupRekeningSummariesBySubKegiatan(
  summaries: RekeningAnggaranSummary[]
): SubKegiatanRekeningGroup[] {
  const groupMap = new Map<string, SubKegiatanRekeningGroup>();
  for (const item of summaries) {
    const existing = groupMap.get(item.subKegiatanGroupKey);
    if (existing) {
      existing.items.push(item);
      if (!existing.subKegiatanPrefix && item.subKegiatanPrefix) {
        existing.subKegiatanPrefix = item.subKegiatanPrefix;
      }
      existing.totalPagu += item.rekening.paguAnggaran;
      existing.totalKontrak += item.totalNilaiKontrak;
      existing.totalSudahCair += item.totalSudahCair;
      existing.totalSisaPagu = existing.totalPagu - existing.totalKontrak;
      existing.totalKegiatan += item.jumlahPaket;
    } else {
      groupMap.set(item.subKegiatanGroupKey, {
        groupKey: item.subKegiatanGroupKey,
        subKegiatan: item.subKegiatanLabel,
        subKegiatanPrefix: item.subKegiatanPrefix,
        colorIndex: 0,
        items: [item],
        totalPagu: item.rekening.paguAnggaran,
        totalKontrak: item.totalNilaiKontrak,
        totalSudahCair: item.totalSudahCair,
        totalSisaPagu: item.rekening.paguAnggaran - item.totalNilaiKontrak,
        totalKegiatan: item.jumlahPaket,
      });
    }
  }

  const groups = Array.from(groupMap.values()).sort((a, b) => {
    if (a.groupKey === '__unassigned__' && b.groupKey !== '__unassigned__') return 1;
    if (b.groupKey === '__unassigned__' && a.groupKey !== '__unassigned__') return -1;
    const keyA = a.subKegiatanPrefix || a.subKegiatan;
    const keyB = b.subKegiatanPrefix || b.subKegiatan;
    const cmp = keyA.localeCompare(keyB, 'id-ID');
    if (cmp !== 0) return cmp;
    return a.subKegiatan.localeCompare(b.subKegiatan, 'id-ID');
  });

  groups.forEach((group, idx) => {
    group.colorIndex = idx;
    group.items.sort((a, b) => {
      if (b.rekening.tahunAnggaran !== a.rekening.tahunAnggaran) {
        return b.rekening.tahunAnggaran - a.rekening.tahunAnggaran;
      }
      return a.rekening.kodeRekening.localeCompare(b.rekening.kodeRekening, 'id-ID');
    });
  });

  return groups;
}

export interface SubKegiatanSummaryItem {
  id?: string;
  isMasterPersisted: boolean;
  kodeSubKegiatan?: string;
  nama: string;
  catatan?: string;
  rekeningCount: number;
  paketCount: number;
  totalPagu: number;
  rekeningIds: string[];
  paketIds: string[];
  groupKey: string;
}

export interface SubKegiatanFormValidationInput {
  kodeSubKegiatan?: string;
  nama: string;
  catatan?: string;
}

export function validateSubKegiatanInput(
  input: SubKegiatanFormValidationInput,
  existingList: Array<Pick<SubKegiatanSummaryItem, 'id' | 'kodeSubKegiatan' | 'nama'>>,
  editingContext?: { id?: string; previousNama?: string }
): string | null {
  const cleanNama = (input.nama || '').trim();
  const cleanKode = (input.kodeSubKegiatan || '').trim();
  const cleanCatatan = (input.catatan || '').trim();

  if (!cleanNama) {
    return 'Nama Sub Kegiatan wajib diisi.';
  }
  if (cleanNama.length > MAX_NAMA_SUBKEGIATAN) {
    return `Nama Sub Kegiatan maksimal ${MAX_NAMA_SUBKEGIATAN} karakter.`;
  }
  if (cleanKode.length > MAX_KODE_SUBKEGIATAN) {
    return `Kode Sub Kegiatan maksimal ${MAX_KODE_SUBKEGIATAN} karakter.`;
  }
  if (cleanCatatan.length > MAX_CATATAN_SUBKEGIATAN) {
    return `Catatan Sub Kegiatan maksimal ${MAX_CATATAN_SUBKEGIATAN} karakter.`;
  }

  const normNama = cleanNama.toLowerCase();
  const prevNormNama = (editingContext?.previousNama || '').trim().toLowerCase();
  const dupNama = existingList.find((item) => {
    if (editingContext?.id && item.id === editingContext.id) return false;
    const itemNorm = item.nama.trim().toLowerCase();
    if (prevNormNama && itemNorm === prevNormNama) return false;
    return itemNorm === normNama;
  });
  if (dupNama) {
    return `Sub Kegiatan "${dupNama.nama}" sudah terdaftar.`;
  }

  if (cleanKode) {
    const normKode = cleanKode.toLowerCase();
    const dupKode = existingList.find((item) => {
      if (editingContext?.id && item.id === editingContext.id) return false;
      const itemNorm = item.nama.trim().toLowerCase();
      if (prevNormNama && itemNorm === prevNormNama) return false;
      return (item.kodeSubKegiatan || '').trim().toLowerCase() === normKode;
    });
    if (dupKode) {
      return `Kode Sub Kegiatan "${cleanKode}" sudah dipakai oleh "${dupKode.nama}".`;
    }
  }

  return null;
}

export function summarizeSubKegiatanMaster(
  masterList: SubKegiatanMaster[],
  rekeningList: RekeningAnggaran[],
  paketList: PaketPekerjaan[],
  todayIso: string = getTodayLocalIso()
): SubKegiatanSummaryItem[] {
  const map = new Map<string, SubKegiatanSummaryItem>();

  for (const m of masterList) {
    const cleanNama = (m.nama || '').trim();
    if (!cleanNama) continue;
    const key = `name:${cleanNama.toLowerCase()}`;
    const cleanKode = (m.kodeSubKegiatan || '').trim() || undefined;
    map.set(key, {
      id: m.id,
      isMasterPersisted: true,
      kodeSubKegiatan: cleanKode,
      nama: cleanNama,
      catatan: (m.catatan || '').trim() || undefined,
      rekeningCount: 0,
      paketCount: 0,
      totalPagu: 0,
      rekeningIds: [],
      paketIds: [],
      groupKey: key,
    });
  }

  const rekSummaries = summarizeRekeningAnggaran(
    rekeningList,
    paketList,
    todayIso,
    masterList
  );

  for (const rs of rekSummaries) {
    if (rs.subKegiatanGroupKey === '__unassigned__') continue;
    const key = rs.subKegiatanGroupKey;
    const existing = map.get(key);
    if (existing) {
      existing.rekeningCount += 1;
      existing.totalPagu += rs.rekening.paguAnggaran;
      existing.rekeningIds.push(rs.rekening.id);
      if (!existing.kodeSubKegiatan && rs.subKegiatanPrefix) {
        existing.kodeSubKegiatan = rs.subKegiatanPrefix;
      }
    } else {
      map.set(key, {
        isMasterPersisted: false,
        kodeSubKegiatan: rs.subKegiatanPrefix,
        nama: rs.subKegiatanLabel,
        rekeningCount: 1,
        paketCount: 0,
        totalPagu: rs.rekening.paguAnggaran,
        rekeningIds: [rs.rekening.id],
        paketIds: [],
        groupKey: key,
      });
    }
  }

  for (const pkt of paketList) {
    const cleanSub = (pkt.subKegiatan || '').trim();
    if (!cleanSub || cleanSub === '-') continue;
    const key = `name:${cleanSub.toLowerCase()}`;
    const existing = map.get(key);
    if (existing) {
      existing.paketCount += 1;
      existing.paketIds.push(pkt.id);
      if (!existing.kodeSubKegiatan) {
        const prefix = extractSubKegiatanPrefix(pkt.kodeRekening);
        if (prefix) existing.kodeSubKegiatan = prefix;
      }
    } else {
      const prefix = extractSubKegiatanPrefix(pkt.kodeRekening) || undefined;
      map.set(key, {
        isMasterPersisted: false,
        kodeSubKegiatan: prefix,
        nama: cleanSub,
        rekeningCount: 0,
        paketCount: 1,
        totalPagu: 0,
        rekeningIds: [],
        paketIds: [pkt.id],
        groupKey: key,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    const keyA = a.kodeSubKegiatan || a.nama;
    const keyB = b.kodeSubKegiatan || b.nama;
    const cmp = keyA.localeCompare(keyB, 'id-ID');
    if (cmp !== 0) return cmp;
    return a.nama.localeCompare(b.nama, 'id-ID');
  });
}

export function filterRekeningByTahun(
  rekeningList: RekeningAnggaran[],
  tahunAnggaran?: number | 'all'
): RekeningAnggaran[] {
  const filtered =
    typeof tahunAnggaran === 'number' && Number.isInteger(tahunAnggaran)
      ? rekeningList.filter((r) => r.tahunAnggaran === tahunAnggaran)
      : rekeningList;
  return [...filtered].sort((a, b) => {
    if (b.tahunAnggaran !== a.tahunAnggaran) return b.tahunAnggaran - a.tahunAnggaran;
    return a.kodeRekening.localeCompare(b.kodeRekening, 'id-ID');
  });
}

export interface RolloverRekeningCandidate {
  sourceRekeningId: string;
  kodeRekening: string;
  uraian: string;
  subKegiatan?: string;
  tahunAnggaran: number;
  paguAnggaran: number;
  sourcePaguAnggaran: number;
  isMakananMinuman: boolean;
  kategoriBelanja?: KategoriBelanjaStored;
  jumlahPax?: number;
  sourceJumlahPax?: number;
  hargaPerPax?: number;
  sourceHargaPerPax?: number;
  maminRincian?: RekeningMaminItem[];
  sourceMaminRincian?: RekeningMaminItem[];
  catatan?: string;
  selected: boolean;
}

export interface RolloverRekeningPreview {
  candidates: RolloverRekeningCandidate[];
  skippedExistingCount: number;
  sourceCount: number;
}

/**
 * Menyiapkan daftar salinan Kode Rekening dari Tahun Anggaran sumber ke Tahun Anggaran tujuan
 * sesuai prinsip penganggaran tahunan DPA-SKPD (Permendagri 90/2019 & Permendagri 77/2020):
 * 1 kode rekening + 1 pagu anggaran (+ 1 kuota pax & rincian komponen Mamin) bersifat unik per Tahun Anggaran.
 */
export function buildRolloverRekeningPreview(
  rekeningList: RekeningAnggaran[],
  sourceYear: number,
  targetYear: number,
  copyPaguNominal: boolean = false
): RolloverRekeningPreview {
  if (
    !Number.isInteger(sourceYear) ||
    !Number.isInteger(targetYear) ||
    sourceYear < MIN_TAHUN_ANGGARAN ||
    targetYear < MIN_TAHUN_ANGGARAN ||
    targetYear > MAX_TAHUN_ANGGARAN ||
    sourceYear === targetYear
  ) {
    return { candidates: [], skippedExistingCount: 0, sourceCount: 0 };
  }

  const sourceList = filterRekeningByTahun(rekeningList, sourceYear);
  const existingTargetKeys = new Set(
    filterRekeningByTahun(rekeningList, targetYear).map((r) =>
      buildRekeningUniqueKey(targetYear, r.kodeRekening)
    )
  );

  const candidates: RolloverRekeningCandidate[] = [];
  let skippedExistingCount = 0;

  for (const src of sourceList) {
    const targetKey = buildRekeningUniqueKey(targetYear, src.kodeRekening);
    if (existingTargetKeys.has(targetKey)) {
      skippedExistingCount += 1;
      continue;
    }
    existingTargetKeys.add(targetKey);
    const sourcePagu = Number.isFinite(src.paguAnggaran) ? src.paguAnggaran : 0;
    const sourceKategori = getRekeningKategoriBelanja(src);
    const isMamin = sourceKategori !== 'reguler';
    const normalizedSourceRincian = normalizeMaminRincian(src.maminRincian).filter(
      (r) => r.uraian !== ''
    );
    const clonedRincian =
      normalizedSourceRincian.length > 0
        ? normalizedSourceRincian.map((item, idx) => {
            if (copyPaguNominal) {
              return {
                ...item,
                id: createMaminRincianId(idx + 1),
              };
            }
            const resetItem: RekeningMaminItem = {
              id: createMaminRincianId(idx + 1),
              uraian: item.uraian,
              ...(item.spesifikasi ? { spesifikasi: item.spesifikasi } : {}),
              volume: 0,
              satuan: item.satuan,
            };
            return resetItem;
          })
        : undefined;
    const rincianTotals = computeRekeningMaminTotals(normalizedSourceRincian);
    const sourceJumlahPax =
      rincianTotals.totalVolume > 0
        ? rincianTotals.totalVolume
        : typeof src.jumlahPax === 'number' && Number.isFinite(src.jumlahPax) && src.jumlahPax > 0
        ? Math.round(src.jumlahPax)
        : undefined;
    const sourceHargaPerPax =
      typeof src.hargaPerPax === 'number' &&
      Number.isFinite(src.hargaPerPax) &&
      src.hargaPerPax >= 0
        ? Math.round(src.hargaPerPax)
        : undefined;
    const effectiveIsMamin = Boolean(
      src.isMakananMinuman ??
        (isMamin &&
          (sourceJumlahPax !== undefined ||
            sourceHargaPerPax !== undefined ||
            normalizedSourceRincian.length > 0))
    );
    const effectiveKategori: KategoriBelanjaStored | undefined = effectiveIsMamin
      ? sourceKategori === 'souvenir'
        ? 'souvenir'
        : 'mamin'
      : undefined;

    candidates.push({
      sourceRekeningId: src.id,
      kodeRekening: src.kodeRekening,
      uraian: src.uraian,
      subKegiatan: src.subKegiatan,
      tahunAnggaran: targetYear,
      paguAnggaran: copyPaguNominal ? sourcePagu : 0,
      sourcePaguAnggaran: sourcePagu,
      isMakananMinuman: effectiveIsMamin,
      kategoriBelanja: effectiveKategori,
      jumlahPax: copyPaguNominal
        ? sourceJumlahPax
        : effectiveIsMamin
        ? 0
        : undefined,
      sourceJumlahPax,
      hargaPerPax: copyPaguNominal ? sourceHargaPerPax : undefined,
      sourceHargaPerPax,
      maminRincian: clonedRincian,
      sourceMaminRincian:
        normalizedSourceRincian.length > 0 ? normalizedSourceRincian : undefined,
      catatan: src.catatan,
      selected: true,
    });
  }

  return {
    candidates,
    skippedExistingCount,
    sourceCount: sourceList.length,
  };
}

export interface SubKegiatanFilterOption {
  key: string;
  kodeSubKegiatan?: string;
  nama: string;
  label: string;
  rekeningCount: number;
  paketCount: number;
  totalPagu: number;
}

export interface PaketSubKegiatanLookup {
  rekIdToInfo: Map<string, { key: string; label: string; prefix?: string }>;
  prefixToInfo: Map<string, { key: string; label: string; prefix?: string }>;
  nameToInfo: Map<string, { key: string; label: string; prefix?: string }>;
}

export function buildPaketSubKegiatanLookup(
  paketList: PaketPekerjaan[],
  rekeningList: RekeningAnggaran[] = [],
  subKegiatanList: SubKegiatanMaster[] = [],
  todayIso: string = getTodayLocalIso()
): PaketSubKegiatanLookup {
  const rekIdToInfo = new Map<string, { key: string; label: string; prefix?: string }>();
  const prefixToInfo = new Map<string, { key: string; label: string; prefix?: string }>();
  const nameToInfo = new Map<string, { key: string; label: string; prefix?: string }>();

  for (const master of subKegiatanList) {
    const cleanNama = (master.nama || '').trim();
    const cleanKode = (master.kodeSubKegiatan || '').trim() || undefined;
    if (!cleanNama) continue;
    const key = `name:${cleanNama.toLowerCase()}`;
    const info = { key, label: cleanNama, prefix: cleanKode };
    nameToInfo.set(cleanNama.toLowerCase(), info);
    if (cleanKode && !prefixToInfo.has(cleanKode)) {
      prefixToInfo.set(cleanKode, info);
    }
  }

  const summaries = summarizeRekeningAnggaran(rekeningList, paketList, todayIso, subKegiatanList);
  for (const s of summaries) {
    if (s.subKegiatanGroupKey === '__unassigned__') continue;
    const info = {
      key: s.subKegiatanGroupKey,
      label: s.subKegiatanLabel,
      prefix: s.subKegiatanPrefix,
    };
    rekIdToInfo.set(s.rekening.id, info);
    if (s.subKegiatanPrefix && !prefixToInfo.has(s.subKegiatanPrefix)) {
      prefixToInfo.set(s.subKegiatanPrefix, info);
    }
    if (s.subKegiatan) {
      const norm = s.subKegiatan.trim().toLowerCase();
      if (norm && !nameToInfo.has(norm)) {
        nameToInfo.set(norm, info);
      }
    }
  }

  return { rekIdToInfo, prefixToInfo, nameToInfo };
}

export function resolvePaketSubKegiatanMeta(
  paket: Pick<
    PaketPekerjaan,
    'id' | 'rekeningId' | 'kodeRekening' | 'namaRekening' | 'nilaiAnggaran' | 'tahunAnggaran' | 'tanggalMulai' | 'subKegiatan'
  >,
  rekeningList: RekeningAnggaran[],
  lookup: PaketSubKegiatanLookup
): { key: string; label: string; prefix?: string } {
  const paguInfo = resolvePaketPaguInfo(paket, rekeningList);
  if (paguInfo.rekening) {
    const fromRek = lookup.rekIdToInfo.get(paguInfo.rekening.id);
    if (fromRek) return fromRek;
  }

  const prefix = extractSubKegiatanPrefix(paguInfo.kodeRekening || paket.kodeRekening) || undefined;
  if (prefix) {
    const fromPrefix = lookup.prefixToInfo.get(prefix);
    if (fromPrefix) return fromPrefix;
  }

  const cleanSub = (paket.subKegiatan || '').trim();
  if (cleanSub && cleanSub !== '-') {
    const norm = cleanSub.toLowerCase();
    const fromName = lookup.nameToInfo.get(norm);
    if (fromName) return fromName;
    return {
      key: `name:${norm}`,
      label: cleanSub,
      prefix,
    };
  }

  if (prefix) {
    return {
      key: `prefix:${prefix}`,
      label: `Sub Kegiatan ${prefix}`,
      prefix,
    };
  }

  return {
    key: '__unassigned__',
    label: 'Belum Ada Sub Kegiatan',
  };
}

export function matchesSubKegiatanFilter(
  meta: { key: string; label: string; prefix?: string },
  targetFilter: string
): boolean {
  const cleanTarget = (targetFilter || '').trim();
  if (!cleanTarget || cleanTarget === 'all') return true;
  if (meta.key === cleanTarget) return true;
  const normTarget = cleanTarget.toLowerCase();
  if (meta.label.trim().toLowerCase() === normTarget) return true;
  if (meta.prefix && meta.prefix.trim().toLowerCase() === normTarget) return true;
  if (`name:${normTarget}` === meta.key || `prefix:${normTarget}` === meta.key) return true;
  return false;
}

export function getAvailableSubKegiatanOptions(
  paketList: PaketPekerjaan[],
  rekeningList: RekeningAnggaran[] = [],
  subKegiatanList: SubKegiatanMaster[] = [],
  filterTahun?: number | 'all'
): SubKegiatanFilterOption[] {
  const hasYearFilter = filterTahun !== undefined && filterTahun !== 'all';
  const scopedRekening = hasYearFilter
    ? rekeningList.filter((r) => r.tahunAnggaran === filterTahun)
    : rekeningList;
  const scopedPaket = hasYearFilter
    ? paketList.filter((p) => getPaketTahunAnggaran(p) === filterTahun)
    : paketList;

  const lookup = buildPaketSubKegiatanLookup(scopedPaket, scopedRekening, subKegiatanList);
  const summaries = summarizeRekeningAnggaran(
    scopedRekening,
    scopedPaket,
    getTodayLocalIso(),
    subKegiatanList
  );
  const grouped = groupRekeningSummariesBySubKegiatan(summaries);
  const optionMap = new Map<string, SubKegiatanFilterOption>();

  for (const g of grouped) {
    if (g.groupKey === '__unassigned__') continue;
    optionMap.set(g.groupKey, {
      key: g.groupKey,
      kodeSubKegiatan: g.subKegiatanPrefix,
      nama: g.subKegiatan,
      label: g.subKegiatanPrefix ? `${g.subKegiatanPrefix} — ${g.subKegiatan}` : g.subKegiatan,
      rekeningCount: g.items.length,
      paketCount: 0,
      totalPagu: g.totalPagu,
    });
  }

  for (const master of subKegiatanList) {
    const cleanNama = (master.nama || '').trim();
    if (!cleanNama) continue;
    const key = `name:${cleanNama.toLowerCase()}`;
    const cleanKode = (master.kodeSubKegiatan || '').trim() || undefined;
    if (!optionMap.has(key) && !hasYearFilter) {
      optionMap.set(key, {
        key,
        kodeSubKegiatan: cleanKode,
        nama: cleanNama,
        label: cleanKode ? `${cleanKode} — ${cleanNama}` : cleanNama,
        rekeningCount: 0,
        paketCount: 0,
        totalPagu: 0,
      });
    } else if (optionMap.has(key) && cleanKode && !optionMap.get(key)!.kodeSubKegiatan) {
      const existing = optionMap.get(key)!;
      existing.kodeSubKegiatan = cleanKode;
      existing.label = `${cleanKode} — ${existing.nama}`;
    }
  }

  for (const p of scopedPaket) {
    const meta = resolvePaketSubKegiatanMeta(p, scopedRekening, lookup);
    if (meta.key === '__unassigned__') continue;
    const existing = optionMap.get(meta.key);
    if (existing) {
      existing.paketCount += 1;
      if (!existing.kodeSubKegiatan && meta.prefix) {
        existing.kodeSubKegiatan = meta.prefix;
        existing.label = `${meta.prefix} — ${existing.nama}`;
      }
    } else {
      optionMap.set(meta.key, {
        key: meta.key,
        kodeSubKegiatan: meta.prefix,
        nama: meta.label,
        label: meta.prefix ? `${meta.prefix} — ${meta.label}` : meta.label,
        rekeningCount: 0,
        paketCount: 1,
        totalPagu: 0,
      });
    }
  }

  return Array.from(optionMap.values()).sort((a, b) => {
    const keyA = a.kodeSubKegiatan || a.nama;
    const keyB = b.kodeSubKegiatan || b.nama;
    const cmp = keyA.localeCompare(keyB, 'id-ID');
    if (cmp !== 0) return cmp;
    return a.nama.localeCompare(b.nama, 'id-ID');
  });
}

export function getAvailableKodeRekeningOptions(
  paketList: PaketPekerjaan[],
  rekeningList: RekeningAnggaran[] = [],
  filterTahun?: number | 'all',
  filterSubKegiatan?: string | 'all',
  subKegiatanList: SubKegiatanMaster[] = []
): Array<{
  key: string;
  kodeRekening: string;
  uraian: string;
  tahunAnggaran?: number;
  paguAnggaran?: number;
}> {
  const map = new Map<
    string,
    {
      key: string;
      kodeRekening: string;
      uraian: string;
      tahunAnggaran?: number;
      paguAnggaran?: number;
    }
  >();
  const scopedRekening =
    filterTahun !== undefined && filterTahun !== 'all'
      ? rekeningList.filter((r) => r.tahunAnggaran === filterTahun)
      : rekeningList;
  const scopedPaket =
    filterTahun !== undefined && filterTahun !== 'all'
      ? paketList.filter((p) => getPaketTahunAnggaran(p) === filterTahun)
      : paketList;

  const hasSubFilter = Boolean(filterSubKegiatan && filterSubKegiatan !== 'all');
  const lookup = hasSubFilter
    ? buildPaketSubKegiatanLookup(scopedPaket, scopedRekening, subKegiatanList)
    : null;
  const summariesForSub = hasSubFilter
    ? summarizeRekeningAnggaran(scopedRekening, scopedPaket, getTodayLocalIso(), subKegiatanList)
    : [];
  const allowedRekIds = new Set<string>(
    summariesForSub
      .filter((s) =>
        matchesSubKegiatanFilter(
          {
            key: s.subKegiatanGroupKey,
            label: s.subKegiatanLabel,
            prefix: s.subKegiatanPrefix,
          },
          filterSubKegiatan!
        )
      )
      .map((s) => s.rekening.id)
  );

  for (const r of scopedRekening) {
    if (hasSubFilter && !allowedRekIds.has(r.id)) continue;
    const norm = normalizeKodeRekening(r.kodeRekening);
    if (norm && !map.has(norm)) {
      map.set(norm, {
        key: norm,
        kodeRekening: r.kodeRekening,
        uraian: r.uraian,
        tahunAnggaran: r.tahunAnggaran,
        paguAnggaran: r.paguAnggaran,
      });
    }
  }
  for (const p of scopedPaket) {
    if (hasSubFilter && lookup) {
      const meta = resolvePaketSubKegiatanMeta(p, scopedRekening, lookup);
      if (!matchesSubKegiatanFilter(meta, filterSubKegiatan!)) continue;
    }
    const norm = normalizeKodeRekening(p.kodeRekening);
    if (norm && !map.has(norm)) {
      map.set(norm, {
        key: norm,
        kodeRekening: (p.kodeRekening || '').trim(),
        uraian: (p.namaRekening || '').trim(),
        tahunAnggaran: getPaketTahunAnggaran(p),
      });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    a.kodeRekening.localeCompare(b.kodeRekening, 'id-ID')
  );
}

export function getPaketDurasiHariKerja(
  paket: Pick<PaketPekerjaan, 'tanggalMulai' | 'tenggatWaktu' | 'durasiHariKerja'>
): number {
  if (
    typeof paket.durasiHariKerja === 'number' &&
    Number.isFinite(paket.durasiHariKerja) &&
    paket.durasiHariKerja >= 1
  ) {
    return Math.min(MAX_DURASI_HARI_KERJA, Math.round(paket.durasiHariKerja));
  }
  const derived = countCalendarDaysBetweenIso(paket.tanggalMulai, paket.tenggatWaktu);
  return derived >= 1 ? derived : 1;
}

export type PaketOverallStatus =
  | 'belum_mulai'
  | 'sedang_berjalan'
  | 'terlambat'
  | 'selesai';

export interface PaketProgressSummary {
  totalTahapan: number;
  selesaiCount: number;
  sedangCount: number;
  persentase: number;
  activeStage: TahapPekerjaan | null;
  overallStatus: PaketOverallStatus;
  overallStatusLabel: string;
  isOverdue: boolean;
  isNearDeadline: boolean;
  daysRemaining: number | null;
  deadlineLabel: string;
  durasiHariKerja: number;
}

export function computePaketProgress(
  paket: Pick<
    PaketPekerjaan,
    'tahapan' | 'tanggalMulai' | 'tenggatWaktu' | 'tanggalSelesai' | 'durasiHariKerja'
  >,
  todayIso: string
): PaketProgressSummary {
  const tahapan = Array.isArray(paket.tahapan) ? paket.tahapan : [];
  const totalTahapan = tahapan.length;
  const selesaiCount = tahapan.filter((t) => t.status === 'selesai').length;
  const sedangCount = tahapan.filter((t) => t.status === 'sedang_berjalan').length;
  const allStagesDone = totalTahapan > 0 && selesaiCount === totalTahapan;
  const isCompleted = Boolean(paket.tanggalSelesai?.trim()) || allStagesDone;

  const persentase = isCompleted
    ? 100
    : totalTahapan > 0
    ? Math.round(((selesaiCount + sedangCount * 0.5) / totalTahapan) * 100)
    : 0;

  const activeStage =
    tahapan.find((t) => t.status === 'sedang_berjalan') ||
    tahapan.find((t) => t.status === 'belum_mulai') ||
    (tahapan.length > 0 ? tahapan[tahapan.length - 1] : null);

  const todayDays = isoToUtcDays(todayIso);
  const tenggatDays = isoToUtcDays(paket.tenggatWaktu);
  const daysRemaining =
    todayDays !== null && tenggatDays !== null ? tenggatDays - todayDays : null;

  const isOverdue = !isCompleted && daysRemaining !== null && daysRemaining < 0;
  const isNearDeadline =
    !isCompleted && daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= 7;

  let overallStatus: PaketOverallStatus = 'belum_mulai';
  if (isCompleted) {
    overallStatus = 'selesai';
  } else if (isOverdue) {
    overallStatus = 'terlambat';
  } else if (selesaiCount > 0 || sedangCount > 0) {
    overallStatus = 'sedang_berjalan';
  }

  const overallStatusLabel =
    overallStatus === 'selesai'
      ? 'Selesai'
      : overallStatus === 'terlambat'
      ? 'Terlambat'
      : overallStatus === 'sedang_berjalan'
      ? 'Sedang Berjalan'
      : 'Belum Mulai';

  let deadlineLabel = '-';
  if (isCompleted) {
    deadlineLabel = paket.tanggalSelesai
      ? `Selesai (${formatTanggalDisplay(paket.tanggalSelesai)})`
      : 'Seluruh Tahapan Selesai';
  } else if (daysRemaining !== null) {
    if (daysRemaining < 0) {
      deadlineLabel = `Lewat ${Math.abs(daysRemaining)} hari`;
    } else if (daysRemaining === 0) {
      deadlineLabel = 'Jatuh tempo hari ini';
    } else {
      deadlineLabel = `Sisa ${daysRemaining} hari`;
    }
  }

  const durasiHariKerja = getPaketDurasiHariKerja({
    tanggalMulai: paket.tanggalMulai,
    tenggatWaktu: paket.tenggatWaktu,
    durasiHariKerja: paket.durasiHariKerja,
  });

  return {
    totalTahapan,
    selesaiCount,
    sedangCount,
    persentase,
    activeStage,
    overallStatus,
    overallStatusLabel,
    isOverdue,
    isNearDeadline,
    daysRemaining,
    deadlineLabel,
    durasiHariKerja,
  };
}

export interface PaketValidationInput {
  rekeningId?: string;
  matchedRekening?: RekeningAnggaran | null;
  requireRekening?: boolean;
  namaKegiatan: string;
  subKegiatan: string;
  jenisPelaksanaan: JenisPelaksanaan;
  skemaKontrak?: SkemaKontrak;
  tahunAnggaran?: number;
  nilaiAnggaran: number;
  hps?: number;
  nilaiKontrak?: number;
  isMakananMinuman?: boolean;
  kategoriBelanja?: KategoriBelanjaStored;
  jumlahPax?: number;
  hargaPerPax?: number;
  hargaRealisasi?: number;
  maminPemakaian?: PaketMaminPemakaianItem[];
  tanggalMulai: string;
  durasiHariKerja?: number;
  tenggatWaktu: string;
  tanggalSelesai?: string;
  skemaPembayaran?: SkemaPembayaran;
  terminPencairan?: TerminPekerjaan[];
  statusPencairan?: StatusPencairan;
  tanggalPencairan?: string;
  mekanismePencairan?: MekanismePencairan;
  tahapan: TahapPekerjaan[];
}

export function validatePaketPekerjaanInput(input: PaketValidationInput): string | null {
  if (input.requireRekening && !(input.rekeningId || '').trim()) {
    return 'Kode Rekening wajib dipilih atau dibuat baru agar Pagu Anggaran sesuai dengan master Kode Rekening pada Tahun Anggaran tersebut.';
  }
  if (!input.namaKegiatan.trim()) {
    return 'Nama Kegiatan wajib diisi.';
  }
  if (!input.subKegiatan.trim()) {
    return 'Sub Kegiatan wajib diisi.';
  }
  if (!JENIS_PELAKSANAAN_LIST.includes(input.jenisPelaksanaan)) {
    return 'Jenis Pelaksanaan tidak valid.';
  }
  if (input.skemaKontrak !== undefined && !SKEMA_KONTRAK_LIST.includes(input.skemaKontrak)) {
    return 'Skema Kontrak tidak valid.';
  }
  if (input.tahunAnggaran !== undefined) {
    if (
      !Number.isFinite(input.tahunAnggaran) ||
      !Number.isInteger(input.tahunAnggaran) ||
      input.tahunAnggaran < MIN_TAHUN_ANGGARAN ||
      input.tahunAnggaran > MAX_TAHUN_ANGGARAN
    ) {
      return `Tahun Anggaran harus berupa tahun valid (${MIN_TAHUN_ANGGARAN}–${MAX_TAHUN_ANGGARAN}).`;
    }
  }
  if (!Number.isFinite(input.nilaiAnggaran) || input.nilaiAnggaran < 0) {
    return 'Pagu Anggaran harus berupa angka bernilai 0 atau lebih.';
  }
  if (input.matchedRekening) {
    if (
      input.tahunAnggaran !== undefined &&
      input.tahunAnggaran !== input.matchedRekening.tahunAnggaran
    ) {
      return `Tahun Anggaran paket (${input.tahunAnggaran}) harus sama dengan Tahun Anggaran Kode Rekening (${input.matchedRekening.tahunAnggaran}).`;
    }
    if (Math.round(input.nilaiAnggaran) !== Math.round(input.matchedRekening.paguAnggaran)) {
      return 'Pagu Anggaran paket harus sesuai dengan Pagu Anggaran pada Kode Rekening terpilih.';
    }
  }
  if (
    input.hps !== undefined &&
    (!Number.isFinite(input.hps) || input.hps < 0)
  ) {
    return 'Nilai HPS harus berupa angka bernilai 0 atau lebih.';
  }
  if (
    input.nilaiKontrak !== undefined &&
    (!Number.isFinite(input.nilaiKontrak) || input.nilaiKontrak < 0)
  ) {
    return 'Nilai Kontrak / Realisasi harus berupa angka bernilai 0 atau lebih.';
  }

  const hasMaminItems =
    Array.isArray(input.maminPemakaian) && input.maminPemakaian.length > 0;
  const isSouvenirPaket =
    input.kategoriBelanja === 'souvenir' ||
    (input.kategoriBelanja !== 'mamin' &&
      (input.matchedRekening
        ? getRekeningKategoriBelanja(input.matchedRekening) === 'souvenir'
        : isSuvenirRekeningOrText('', input.namaKegiatan, input.subKegiatan)));
  if (input.isMakananMinuman) {
    if (hasMaminItems) {
      if (input.maminPemakaian!.length > MAX_MAMIN_RINCIAN) {
        return isSouvenirPaket
          ? `Rincian pemakaian Souvenir/Cendera Mata maksimal ${MAX_MAMIN_RINCIAN} baris.`
          : `Rincian pemakaian Makanan & Minuman maksimal ${MAX_MAMIN_RINCIAN} baris.`;
      }
      let sumVol = 0;
      for (let idx = 0; idx < input.maminPemakaian!.length; idx++) {
        const row = input.maminPemakaian![idx];
        const rowLabel = isSouvenirPaket
          ? `Item Souvenir/Cendera Mata #${idx + 1}`
          : `Item Mamin #${idx + 1}`;
        const rowUraian = (row.uraian || '').trim();
        if (!rowUraian) {
          return isSouvenirPaket
            ? `${rowLabel}: Uraian item souvenir/cendera mata wajib diisi.`
            : `${rowLabel}: Uraian komponen makanan & minuman wajib diisi.`;
        }
        if (rowUraian.length > 200) {
          return `${rowLabel}: Uraian maksimal 200 karakter.`;
        }
        if ((row.spesifikasi || '').trim().length > 300) {
          return `${rowLabel}: Spesifikasi maksimal 300 karakter.`;
        }
        const rowSatuan = (row.satuan || '').trim();
        if (!rowSatuan) {
          return isSouvenirPaket
            ? `${rowLabel}: Satuan (Buah/Unit/Paket) wajib diisi.`
            : `${rowLabel}: Satuan (Orang/Dus/Pax) wajib diisi.`;
        }
        if (rowSatuan.length > 40) {
          return `${rowLabel}: Satuan maksimal 40 karakter.`;
        }
        if (
          !Number.isFinite(row.volume) ||
          !Number.isInteger(row.volume) ||
          row.volume < 1
        ) {
          return `${rowLabel} (${rowUraian}): Volume pemakaian wajib diisi minimal 1 ${rowSatuan}.`;
        }
        if (row.volume > MAX_JUMLAH_PAX) {
          return `${rowLabel} (${rowUraian}): Volume maksimal ${MAX_JUMLAH_PAX.toLocaleString('id-ID')} ${rowSatuan}.`;
        }
        if (
          row.hargaSatuan !== undefined &&
          (!Number.isFinite(row.hargaSatuan) ||
            row.hargaSatuan < 0 ||
            row.hargaSatuan > MAX_HARGA_PER_PAX)
        ) {
          return `${rowLabel} (${rowUraian}): Harga Satuan (SHS) maksimal ${formatRupiah(MAX_HARGA_PER_PAX)}.`;
        }
        if (
          row.ppnPersen !== undefined &&
          (!Number.isFinite(row.ppnPersen) ||
            row.ppnPersen < 0 ||
            row.ppnPersen > MAX_PPN_PERSEN)
        ) {
          return `${rowLabel} (${rowUraian}): PPN (%) harus bernilai antara 0% hingga ${MAX_PPN_PERSEN}%.`;
        }
        if (
          row.hargaRealisasi !== undefined &&
          (!Number.isFinite(row.hargaRealisasi) ||
            row.hargaRealisasi < 0 ||
            row.hargaRealisasi > MAX_HARGA_REALISASI)
        ) {
          return `${rowLabel} (${rowUraian}): Realisasi (At Cost) harus bernilai Rp 0 atau lebih.`;
        }
        sumVol += row.volume;
      }
      if (sumVol > MAX_JUMLAH_PAX) {
        return isSouvenirPaket
          ? `Total volume seluruh item Souvenir/Cendera Mata maksimal ${MAX_JUMLAH_PAX.toLocaleString('id-ID')}.`
          : `Total volume seluruh item Mamin maksimal ${MAX_JUMLAH_PAX.toLocaleString('id-ID')}.`;
      }
    } else {
      if (
        input.jumlahPax === undefined ||
        !Number.isFinite(input.jumlahPax) ||
        !Number.isInteger(input.jumlahPax) ||
        input.jumlahPax < 1
      ) {
        return isSouvenirPaket
          ? 'Jumlah Unit/Buah untuk belanja Souvenir/Cendera Mata wajib diisi minimal 1 unit.'
          : 'Jumlah Pax untuk belanja makanan dan minuman wajib diisi minimal 1 pax.';
      }
      if (input.jumlahPax > MAX_JUMLAH_PAX) {
        return `Jumlah Pax maksimal ${MAX_JUMLAH_PAX.toLocaleString('id-ID')} pax.`;
      }
      if (
        input.hargaPerPax === undefined ||
        !Number.isFinite(input.hargaPerPax) ||
        input.hargaPerPax < 0
      ) {
        return isSouvenirPaket
          ? 'Harga Satuan (SHS) untuk belanja Souvenir/Cendera Mata wajib diisi (minimal Rp 0).'
          : 'Harga / Pax (SHS) untuk belanja makanan dan minuman wajib diisi (minimal Rp 0).';
      }
      if (input.hargaPerPax > MAX_HARGA_PER_PAX) {
        return `Harga / Pax maksimal ${formatRupiah(MAX_HARGA_PER_PAX)}.`;
      }
    }
  } else {
    if (
      input.jumlahPax !== undefined &&
      (!Number.isFinite(input.jumlahPax) ||
        !Number.isInteger(input.jumlahPax) ||
        input.jumlahPax < 1 ||
        input.jumlahPax > MAX_JUMLAH_PAX)
    ) {
      return `Jumlah Pax harus berupa bilangan bulat antara 1 sampai ${MAX_JUMLAH_PAX.toLocaleString('id-ID')} pax.`;
    }
    if (
      input.hargaPerPax !== undefined &&
      (!Number.isFinite(input.hargaPerPax) ||
        input.hargaPerPax < 0 ||
        input.hargaPerPax > MAX_HARGA_PER_PAX)
    ) {
      return `Harga / Pax harus bernilai antara Rp 0 hingga ${formatRupiah(MAX_HARGA_PER_PAX)}.`;
    }
  }
  if (
    input.hargaRealisasi !== undefined &&
    (!Number.isFinite(input.hargaRealisasi) ||
      input.hargaRealisasi < 0 ||
      input.hargaRealisasi > MAX_HARGA_REALISASI)
  ) {
    return 'Harga Realisasi (At Cost) harus bernilai Rp 0 atau lebih.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test((input.tanggalMulai || '').trim())) {
    return 'Tanggal Mulai wajib diisi dengan format tanggal yang valid.';
  }
  if (input.durasiHariKerja !== undefined) {
    if (
      !Number.isFinite(input.durasiHariKerja) ||
      !Number.isInteger(input.durasiHariKerja) ||
      input.durasiHariKerja < 1
    ) {
      return 'Durasi pelaksanaan wajib diisi minimal 1 hari kalender.';
    }
    if (input.durasiHariKerja > MAX_DURASI_HARI_KERJA) {
      return `Durasi pelaksanaan maksimal ${MAX_DURASI_HARI_KERJA.toLocaleString('id-ID')} hari kalender.`;
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test((input.tenggatWaktu || '').trim())) {
    return 'Tanggal Selesai otomatis belum valid. Periksa Tanggal Mulai dan Durasi hari kalender.';
  }
  if (input.tenggatWaktu.trim() < input.tanggalMulai.trim()) {
    return 'Tanggal Selesai tidak boleh lebih awal daripada Tanggal Mulai.';
  }
  if (input.tanggalSelesai && input.tanggalSelesai.trim() !== '') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.tanggalSelesai.trim())) {
      return 'Format Tanggal Selesai tidak valid.';
    }
    if (input.tanggalSelesai.trim() < input.tanggalMulai.trim()) {
      return 'Tanggal Selesai tidak boleh lebih awal daripada Tanggal Mulai.';
    }
  }
  if (
    input.skemaPembayaran !== undefined &&
    !SKEMA_PEMBAYARAN_LIST.includes(input.skemaPembayaran)
  ) {
    return 'Skema Pembayaran Pencairan tidak valid.';
  }
  if (input.skemaPembayaran === 'Termin') {
    if (!Array.isArray(input.terminPencairan) || input.terminPencairan.length === 0) {
      return 'Minimal harus terdapat 1 termin pencairan untuk skema pembayaran Termin.';
    }
    if (input.terminPencairan.length > MAX_TERMIN_PEKERJAAN) {
      return `Maksimal jumlah termin pencairan adalah ${MAX_TERMIN_PEKERJAAN} termin.`;
    }
    for (const t of input.terminPencairan) {
      if (!t.nama || !t.nama.trim()) {
        return 'Setiap termin wajib memiliki nama termin (mis. Termin 1).';
      }
      if (!STATUS_PENCAIRAN_LIST.includes(t.status)) {
        return 'Status pencairan pada salah satu termin tidak valid.';
      }
      if (
        t.persentase !== undefined &&
        (!Number.isFinite(t.persentase) || t.persentase < 0 || t.persentase > 100)
      ) {
        return 'Persentase termin harus bernilai antara 0% sampai 100%.';
      }
      if (
        t.nilaiRupiah !== undefined &&
        (!Number.isFinite(t.nilaiRupiah) || t.nilaiRupiah < 0)
      ) {
        return 'Nilai Rupiah termin harus bernilai 0 atau lebih.';
      }
      if (
        t.tanggalCair &&
        t.tanggalCair.trim() !== '' &&
        !/^\d{4}-\d{2}-\d{2}$/.test(t.tanggalCair.trim())
      ) {
        return `Format Tanggal Pencairan pada "${t.nama}" tidak valid.`;
      }
    }
  }
  if (
    input.statusPencairan !== undefined &&
    !STATUS_PENCAIRAN_LIST.includes(input.statusPencairan)
  ) {
    return 'Status Tahapan Pencairan tidak valid.';
  }
  if (
    input.tanggalPencairan &&
    input.tanggalPencairan.trim() !== '' &&
    !/^\d{4}-\d{2}-\d{2}$/.test(input.tanggalPencairan.trim())
  ) {
    return 'Format Tanggal Pencairan tidak valid.';
  }
  if (
    input.mekanismePencairan !== undefined &&
    !MEKANISME_PENCAIRAN_LIST.includes(input.mekanismePencairan)
  ) {
    return 'Mekanisme Pencairan tidak valid.';
  }
  if (!Array.isArray(input.tahapan) || input.tahapan.length === 0) {
    return 'Minimal harus terdapat 1 tahapan dalam alur kerja paket pekerjaan.';
  }
  if (input.tahapan.length > 30) {
    return 'Maksimal jumlah tahapan adalah 30 tahap per paket pekerjaan.';
  }
  if (input.tahapan.some((t) => !t.nama || !t.nama.trim())) {
    return 'Setiap tahapan wajib memiliki nama tahapan yang tidak kosong.';
  }
  return null;
}

export interface PekerjaanFilterOptions {
  searchQuery?: string;
  subKegiatan?: string | 'all';
  subKegiatanList?: SubKegiatanMaster[];
  rekeningId?: string | 'all';
  kodeRekening?: string | 'all';
  jenisPelaksanaan?: JenisPelaksanaan | 'all';
  skemaKontrak?: SkemaKontrak | 'all';
  skemaPembayaran?: SkemaPembayaran | 'all';
  status?: PaketOverallStatus | 'all';
  tahunAnggaran?: number | 'all';
  statusPencairan?: StatusPencairan | 'all';
  mekanismePencairan?: MekanismePencairan | 'all';
  picNama?: string | 'all';
}

export function filterPaketPekerjaan(
  list: PaketPekerjaan[],
  filters: PekerjaanFilterOptions,
  todayIso: string,
  rekeningList: RekeningAnggaran[] = []
): PaketPekerjaan[] {
  const hasSubFilter = Boolean(filters.subKegiatan && filters.subKegiatan !== 'all');
  const subLookup = hasSubFilter
    ? buildPaketSubKegiatanLookup(list, rekeningList, filters.subKegiatanList || [], todayIso)
    : null;

  return list.filter((item) => {
    const paguInfo = resolvePaketPaguInfo(item, rekeningList);

    if (hasSubFilter && subLookup) {
      const subMeta = resolvePaketSubKegiatanMeta(item, rekeningList, subLookup);
      if (!matchesSubKegiatanFilter(subMeta, filters.subKegiatan!)) {
        return false;
      }
    }

    if (
      filters.rekeningId &&
      filters.rekeningId !== 'all' &&
      item.rekeningId !== filters.rekeningId &&
      paguInfo.rekening?.id !== filters.rekeningId
    ) {
      return false;
    }

    if (filters.kodeRekening && filters.kodeRekening !== 'all') {
      const targetNorm = normalizeKodeRekening(filters.kodeRekening);
      if (normalizeKodeRekening(paguInfo.kodeRekening) !== targetNorm) {
        return false;
      }
    }

    if (
      filters.tahunAnggaran !== undefined &&
      filters.tahunAnggaran !== 'all' &&
      getPaketTahunAnggaran(item) !== filters.tahunAnggaran
    ) {
      return false;
    }

    if (
      filters.jenisPelaksanaan &&
      filters.jenisPelaksanaan !== 'all' &&
      item.jenisPelaksanaan !== filters.jenisPelaksanaan
    ) {
      return false;
    }

    if (
      filters.skemaKontrak &&
      filters.skemaKontrak !== 'all' &&
      item.skemaKontrak !== filters.skemaKontrak
    ) {
      return false;
    }

    if (filters.skemaPembayaran && filters.skemaPembayaran !== 'all') {
      const effectiveSkema = summarizeTerminPencairan(item).skemaPembayaran;
      if (effectiveSkema !== filters.skemaPembayaran) {
        return false;
      }
    }

    if (filters.statusPencairan && filters.statusPencairan !== 'all') {
      const resolvedStatus = resolveStatusPencairanFromTermin(
        item.skemaPembayaran,
        item.statusPencairan,
        item.terminPencairan
      );
      if (resolvedStatus !== filters.statusPencairan) {
        return false;
      }
    }

    if (
      filters.mekanismePencairan &&
      filters.mekanismePencairan !== 'all' &&
      item.mekanismePencairan !== filters.mekanismePencairan
    ) {
      return false;
    }

    if (
      filters.picNama &&
      filters.picNama !== 'all' &&
      (item.picNama || '').trim() !== filters.picNama
    ) {
      return false;
    }

    if (filters.status && filters.status !== 'all') {
      const progress = computePaketProgress(item, todayIso);
      if (progress.overallStatus !== filters.status) {
        return false;
      }
    }

    if (filters.searchQuery && filters.searchQuery.trim() !== '') {
      const q = filters.searchQuery.toLowerCase().trim();
      const matchKodeRekening = paguInfo.kodeRekening.toLowerCase().includes(q);
      const matchNamaRekening = paguInfo.namaRekening.toLowerCase().includes(q);
      const matchKegiatan = item.namaKegiatan.toLowerCase().includes(q);
      const matchSub = item.subKegiatan.toLowerCase().includes(q);
      const matchPekerjaan = (item.pekerjaan || '').toLowerCase().includes(q);
      const matchSkema = (item.skemaKontrak || '').toLowerCase().includes(q);
      const matchSkemaBayar = (item.skemaPembayaran || '').toLowerCase().includes(q);
      const matchMekanisme = (item.mekanismePencairan || '').toLowerCase().includes(q);
      const matchPenyedia = (item.penyedia || '').toLowerCase().includes(q);
      const matchKodeRup = (item.kodeRup || '').toLowerCase().includes(q);
      const matchKontrak = (item.nomorKontrak || '').toLowerCase().includes(q);
      const matchPic = (item.picNama || '').toLowerCase().includes(q);
      const matchTahun = String(getPaketTahunAnggaran(item)).includes(q);
      const matchTahap = item.tahapan.some((t) => t.nama.toLowerCase().includes(q));
      const matchTermin = (item.terminPencairan || []).some((tr) =>
        tr.nama.toLowerCase().includes(q)
      );
      const maminSum = summarizeMakananMinuman({
        ...item,
        kodeRekening: paguInfo.kodeRekening || item.kodeRekening,
        namaRekening: paguInfo.namaRekening || item.namaRekening,
        kategoriBelanja:
          item.kategoriBelanja ?? paguInfo.rekening?.kategoriBelanja,
      });
      const matchMamin =
        maminSum.isActive &&
        ((maminSum.kategoriBelanja === 'mamin' &&
          ('makanan dan minuman'.includes(q) ||
            'makanan & minuman'.includes(q) ||
            'mamin'.includes(q) ||
            'pax'.includes(q) ||
            (typeof maminSum.jumlahPax === 'number' &&
              `${maminSum.jumlahPax} pax`.includes(q)))) ||
          (maminSum.kategoriBelanja === 'souvenir' &&
            ('souvenir/cendera mata'.includes(q) ||
              'souvenir'.includes(q) ||
              'suvenir'.includes(q) ||
              'cendera mata'.includes(q) ||
              'cinderamata'.includes(q))) ||
          maminSum.rincianItems.some(
            (mi) =>
              mi.uraian.toLowerCase().includes(q) ||
              (mi.spesifikasi || '').toLowerCase().includes(q) ||
              mi.satuan.toLowerCase().includes(q) ||
              `${mi.volume} ${mi.satuan}`.toLowerCase().includes(q)
          ));
      if (
        !matchKodeRekening &&
        !matchNamaRekening &&
        !matchKegiatan &&
        !matchSub &&
        !matchPekerjaan &&
        !matchSkema &&
        !matchSkemaBayar &&
        !matchMekanisme &&
        !matchPenyedia &&
        !matchKodeRup &&
        !matchKontrak &&
        !matchPic &&
        !matchTahun &&
        !matchTahap &&
        !matchTermin &&
        !matchMamin
      ) {
        return false;
      }
    }

    return true;
  });
}

export interface PekerjaanDashboardStats {
  totalPaket: number;
  jumlahRekeningUnik: number;
  totalAnggaran: number;
  totalNilaiKontrak: number;
  totalNilaiSudahCair: number;
  sisaPaguTotal: number;
  anggaranSelesai: number;
  kontrakSelesai: number;
  realisasiSelesai: number;
  sudahCairCount: number;
  belumCairCount: number;
  belumMulai: number;
  sedangBerjalan: number;
  terlambat: number;
  mendekatiTenggat: number;
  selesai: number;
  rataRataProgres: number;
}

export interface CalculatePekerjaanStatsOptions {
  includeAllMasterRekening?: boolean;
}

export function calculatePekerjaanStats(
  list: PaketPekerjaan[],
  todayIso: string,
  rekeningList: RekeningAnggaran[] = [],
  options: CalculatePekerjaanStatsOptions = {}
): PekerjaanDashboardStats {
  const includeAllMasterRekening = Boolean(options.includeAllMasterRekening);
  const stats: PekerjaanDashboardStats = {
    totalPaket: list.length,
    jumlahRekeningUnik: 0,
    totalAnggaran: 0,
    totalNilaiKontrak: 0,
    totalNilaiSudahCair: 0,
    sisaPaguTotal: 0,
    anggaranSelesai: 0,
    kontrakSelesai: 0,
    realisasiSelesai: 0,
    sudahCairCount: 0,
    belumCairCount: 0,
    belumMulai: 0,
    sedangBerjalan: 0,
    terlambat: 0,
    mendekatiTenggat: 0,
    selesai: 0,
    rataRataProgres: 0,
  };

  if (list.length === 0 && (!includeAllMasterRekening || rekeningList.length === 0)) {
    return stats;
  }

  const seenPaguKeys = new Set<string>();
  const seenRekeningKeys = new Set<string>();
  const seenCompletedPaguKeys = new Set<string>();
  let totalPct = 0;

  for (const item of list) {
    const paguInfo = resolvePaketPaguInfo(item, rekeningList);
    const val = Number.isFinite(paguInfo.paguAnggaran) ? paguInfo.paguAnggaran : 0;
    const kontrakVal =
      typeof item.nilaiKontrak === 'number' && Number.isFinite(item.nilaiKontrak)
        ? item.nilaiKontrak
        : 0;

    // 1 Kode Rekening = 1 Pagu Anggaran: jangan pernah menjumlahkan pagu yang sama berulang kali
    if (!seenPaguKeys.has(paguInfo.dedupeKey)) {
      seenPaguKeys.add(paguInfo.dedupeKey);
      stats.totalAnggaran += val;
    }
    if (paguInfo.hasRekening) {
      seenRekeningKeys.add(paguInfo.dedupeKey);
    }
    stats.totalNilaiKontrak += kontrakVal;

    const terminSum = summarizeTerminPencairan(item);
    stats.totalNilaiSudahCair += terminSum.totalNilaiCair;

    const resolvedStatus = resolveStatusPencairanFromTermin(
      item.skemaPembayaran,
      item.statusPencairan,
      item.terminPencairan
    );
    if (resolvedStatus === 'Sudah') {
      stats.sudahCairCount += 1;
    } else {
      stats.belumCairCount += 1;
    }

    const progress = computePaketProgress(item, todayIso);
    totalPct += progress.persentase;

    if (progress.overallStatus === 'selesai') {
      stats.selesai += 1;
      stats.kontrakSelesai += kontrakVal;
      stats.realisasiSelesai += terminSum.totalNilaiCair;
      if (!seenCompletedPaguKeys.has(paguInfo.dedupeKey)) {
        seenCompletedPaguKeys.add(paguInfo.dedupeKey);
        stats.anggaranSelesai += val;
      }
    } else if (progress.overallStatus === 'terlambat') {
      stats.terlambat += 1;
    } else if (progress.overallStatus === 'sedang_berjalan') {
      stats.sedangBerjalan += 1;
    } else {
      stats.belumMulai += 1;
    }

    if (progress.isNearDeadline) {
      stats.mendekatiTenggat += 1;
    }
  }

  if (includeAllMasterRekening) {
    for (const rek of rekeningList) {
      const dedupeKey = `rek:${rek.id}`;
      const codeFallbackKey = `kode:${buildRekeningUniqueKey(rek.tahunAnggaran, rek.kodeRekening)}`;
      const val = Number.isFinite(rek.paguAnggaran) ? rek.paguAnggaran : 0;
      if (!seenPaguKeys.has(dedupeKey) && !seenPaguKeys.has(codeFallbackKey)) {
        seenPaguKeys.add(dedupeKey);
        seenPaguKeys.add(codeFallbackKey);
        stats.totalAnggaran += val;
      }
      seenRekeningKeys.add(dedupeKey);
    }
  }

  stats.jumlahRekeningUnik = seenRekeningKeys.size;
  stats.sisaPaguTotal = stats.totalAnggaran - stats.totalNilaiKontrak;
  stats.rataRataProgres = list.length > 0 ? Math.round(totalPct / list.length) : 0;
  return stats;
}

export interface TahunAnggaranSummary extends PekerjaanDashboardStats {
  tahunAnggaran: number;
  persentaseRealisasiAnggaran: number;
}

export function summarizePaketByTahunAnggaran(
  list: PaketPekerjaan[],
  todayIso: string,
  rekeningList: RekeningAnggaran[] = []
): TahunAnggaranSummary[] {
  const byYear = new Map<number, PaketPekerjaan[]>();
  for (const item of list) {
    const year = getPaketTahunAnggaran(item);
    const bucket = byYear.get(year) || [];
    bucket.push(item);
    byYear.set(year, bucket);
  }

  return Array.from(byYear.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([tahunAnggaran, items]) => {
      const yearRekening = rekeningList.filter((r) => r.tahunAnggaran === tahunAnggaran);
      const st = calculatePekerjaanStats(items, todayIso, yearRekening, {
        includeAllMasterRekening: yearRekening.length > 0,
      });
      const persentaseRealisasiAnggaran =
        st.totalAnggaran > 0
          ? Math.round((st.totalNilaiKontrak / st.totalAnggaran) * 100)
          : 0;
      return {
        tahunAnggaran,
        ...st,
        persentaseRealisasiAnggaran,
      };
    });
}

export interface JenisPelaksanaanSummary {
  jenisPelaksanaan: JenisPelaksanaan;
  totalPaket: number;
  selesai: number;
  totalAnggaran: number;
  totalNilaiKontrak: number;
  anggaranSelesai: number;
}

export function summarizePaketByJenis(
  list: PaketPekerjaan[],
  todayIso: string,
  rekeningList: RekeningAnggaran[] = []
): JenisPelaksanaanSummary[] {
  return JENIS_PELAKSANAAN_LIST.map((jenis) => {
    const subset = list.filter((p) => p.jenisPelaksanaan === jenis);
    const st = calculatePekerjaanStats(subset, todayIso, rekeningList);
    return {
      jenisPelaksanaan: jenis,
      totalPaket: st.totalPaket,
      selesai: st.selesai,
      totalAnggaran: st.totalAnggaran,
      totalNilaiKontrak: st.totalNilaiKontrak,
      anggaranSelesai: st.anggaranSelesai,
    };
  });
}

export function buildPekerjaanCsvContent(
  list: PaketPekerjaan[],
  todayIso: string,
  rekeningList: RekeningAnggaran[] = []
): string {
  const escapeCsv = (val: string) => formatEscapedCsvCell(val);

  const headers = [
    'No',
    'Tahun Anggaran',
    'Kode Rekening',
    'Uraian Rekening',
    'Nama Kegiatan',
    'Sub Kegiatan',
    'Pekerjaan',
    'Jenis Pelaksanaan',
    'Skema Kontrak',
    'Kode RUP',
    'Nomor Kontrak / SPK',
    'Penyedia / Pelaksana',
    'PIC / Penanggung Jawab',
    'Pagu Anggaran Rekening (Rp)',
    'Nilai HPS (Rp)',
    'Nilai Kontrak / Realisasi (Rp)',
    'Kategori Makanan & Minuman',
    'Jumlah Pax',
    'Harga / Pax SHS (Rp)',
    'Estimasi Mamin (Rp)',
    'Harga Realisasi Mamin At Cost (Rp)',
    'Total Sudah Dibayar (Rp)',
    'Skema Pembayaran',
    'Tahapan Pencairan',
    'Tanggal Pencairan',
    'Mekanisme Pencairan',
    'Rincian Termin Pencairan',
    'Tanggal Mulai',
    'Durasi (Hari Kalender)',
    'Tanggal Selesai',
    'Tanggal Tuntas Aktual',
    'Status Paket',
    'Progres (%)',
    'Tahap Aktif Saat Ini',
    'Rincian Seluruh Tahapan',
    'Rincian Item Mamin',
  ];

  const rows = list.map((item, idx) => {
    const progress = computePaketProgress(item, todayIso);
    const tahunAnggaran = getPaketTahunAnggaran(item);
    const paguInfo = resolvePaketPaguInfo(item, rekeningList);
    const terminInfo = summarizeTerminPencairan(item);
    const maminInfo = summarizeMakananMinuman({
      ...item,
      kodeRekening: paguInfo.kodeRekening || item.kodeRekening,
      namaRekening: paguInfo.namaRekening || item.namaRekening,
      kategoriBelanja:
        item.kategoriBelanja ?? paguInfo.rekening?.kategoriBelanja,
    });
    const maminRincianDetail =
      maminInfo.rincianItems.length > 0
        ? maminInfo.rincianItems
            .map((mi) => {
              const parts: string[] = [];
              if (mi.spesifikasi) parts.push(`Spek: ${mi.spesifikasi}`);
              if (mi.hargaSatuan !== undefined) {
                parts.push(
                  `SHS ${formatRupiah(mi.hargaSatuan)}${
                    typeof mi.ppnPersen === 'number' && mi.ppnPersen > 0
                      ? ` + PPN ${mi.ppnPersen}%`
                      : ''
                  }`
                );
              }
              if (mi.hargaRealisasi !== undefined) {
                const subReal = Math.round(mi.volume * mi.hargaRealisasi);
                parts.push(`Realisasi ${formatRupiah(subReal)} (@ ${formatRupiah(mi.hargaRealisasi)})`);
              }
              const meta = parts.length > 0 ? ` (${parts.join(' · ')})` : '';
              return `${mi.uraian}: ${mi.volume} ${mi.satuan}${meta}`;
            })
            .join(' | ')
        : '';
    const terminDetail =
      terminInfo.skemaPembayaran === 'Termin' &&
      Array.isArray(item.terminPencairan) &&
      item.terminPencairan.length > 0
        ? item.terminPencairan
            .map((tr) => {
              const parts: string[] = [];
              if (typeof tr.persentase === 'number') parts.push(`${tr.persentase}%`);
              const nom = resolveTerminNominal(tr, item.nilaiKontrak);
              if (nom !== undefined) parts.push(formatRupiah(nom));
              if (tr.tanggalCair) parts.push(`Cair ${formatTanggalDdMmYyyy(tr.tanggalCair)}`);
              const meta = parts.length > 0 ? ` (${parts.join(' · ')})` : '';
              return `${tr.urutan}. ${tr.nama}: ${tr.status}${meta}`;
            })
            .join(' | ')
        : 'Sekaligus';
    const tahapanDetail = item.tahapan
      .map(
        (t) =>
          `${t.urutan}. ${t.nama} [${
            t.status === 'selesai'
              ? 'Selesai'
              : t.status === 'sedang_berjalan'
              ? 'Sedang Berjalan'
              : 'Belum Mulai'
          }${t.tanggalSelesai ? ` · ${formatTanggalDisplay(t.tanggalSelesai)}` : ''}]`
      )
      .join(' | ');

    return [
      String(idx + 1),
      String(tahunAnggaran),
      escapeCsv(paguInfo.kodeRekening),
      escapeCsv(paguInfo.namaRekening),
      escapeCsv(item.namaKegiatan),
      escapeCsv(item.subKegiatan),
      escapeCsv(item.pekerjaan || ''),
      escapeCsv(item.jenisPelaksanaan),
      escapeCsv(item.skemaKontrak || '-'),
      escapeCsv(item.kodeRup || ''),
      escapeCsv(item.nomorKontrak || ''),
      escapeCsv(item.penyedia || ''),
      escapeCsv(item.picNama || ''),
      String(paguInfo.paguAnggaran || 0),
      typeof item.hps === 'number' ? String(item.hps) : '',
      String(item.nilaiKontrak ?? 0),
      escapeCsv(
        maminInfo.kategoriBelanja === 'souvenir'
          ? 'Souvenir/Cendera Mata'
          : maminInfo.kategoriBelanja === 'mamin'
          ? 'Ya'
          : 'Tidak'
      ),
      maminInfo.jumlahPax !== undefined ? String(maminInfo.jumlahPax) : '',
      maminInfo.hargaPerPax !== undefined ? String(maminInfo.hargaPerPax) : '',
      maminInfo.estimasiTotal !== undefined ? String(maminInfo.estimasiTotal) : '',
      maminInfo.hargaRealisasi !== undefined ? String(maminInfo.hargaRealisasi) : '',
      String(terminInfo.totalNilaiCair || 0),
      escapeCsv(terminInfo.skemaPembayaran),
      escapeCsv(terminInfo.summaryLabel),
      escapeCsv(
        (() => {
          const tgl = resolvePaketTanggalPencairan(item);
          return tgl ? formatTanggalDisplay(tgl) : '-';
        })()
      ),
      escapeCsv(item.mekanismePencairan || '-'),
      escapeCsv(terminDetail),
      escapeCsv(item.tanggalMulai ? formatTanggalDisplay(item.tanggalMulai) : ''),
      String(progress.durasiHariKerja),
      escapeCsv(item.tenggatWaktu ? formatTanggalDisplay(item.tenggatWaktu) : ''),
      escapeCsv(item.tanggalSelesai ? formatTanggalDisplay(item.tanggalSelesai) : ''),
      escapeCsv(progress.overallStatusLabel),
      `${progress.persentase}%`,
      escapeCsv(progress.activeStage?.nama || '-'),
      escapeCsv(tahapanDetail),
      escapeCsv(maminRincianDetail),
    ].join(',');
  });

  return '\uFEFF' + [headers.join(','), ...rows].join('\n');
}

