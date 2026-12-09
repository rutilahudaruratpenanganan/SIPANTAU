import type {
  AgendaEvent,
  PaketPekerjaan,
  PejabatConfig,
  RekeningAnggaran,
  SuratMasuk,
} from '../types/index.ts';
import {
  DEFAULT_MARGIN_CM,
  F4_HEIGHT_MM,
  F4_PAPER_SIZE_CODE,
  F4_WIDTH_MM,
  XlsxCellInput,
  XlsxMergeInput,
  XlsxRowInput,
  XlsxSheetInput,
  XlsxStyleKey,
  buildXlsxBlob,
  triggerBlobDownload,
} from './xlsxBuilder.ts';
import {
  calculatePekerjaanStats,
  computeItemSubtotalWithPpn,
  computePaketProgress,
  formatRupiah,
  formatTanggalDdMmYyyy,
  formatTanggalDisplay,
  getPaketTahunAnggaran,
  resolvePaketPaguInfo,
  resolveTerminNominal,
  summarizeMakananMinuman,
  summarizePaketByJenis,
  summarizePaketByTahunAnggaran,
  summarizeRekeningAnggaran,
  summarizeTerminPencairan,
} from './pekerjaanLogic.ts';
import { TAHAP_TINDAK_LANJUT, normalizeRiwayatCatatan } from './disposisiLogic.ts';
import {
  NAMA_BULAN,
  NAMA_HARI_FULL,
  formatAgendaTimeRange,
  formatIndonesianDateFull,
  getAgendaStatusLabel,
  getDayOfWeekMonFirst,
  normalizeAgendaStatus,
  parseIsoDateParts,
} from './agendaLogic.ts';

export const F4_1CM_PAGE_SETTINGS = {
  marginCm: {
    top: DEFAULT_MARGIN_CM,
    bottom: DEFAULT_MARGIN_CM,
    left: DEFAULT_MARGIN_CM,
    right: DEFAULT_MARGIN_CM,
    header: 0.5,
    footer: 0.5,
  },
  paperSize: {
    code: F4_PAPER_SIZE_CODE,
    widthMm: F4_WIDTH_MM,
    heightMm: F4_HEIGHT_MM,
  },
  fitToWidth: 1,
  fitToHeight: 0,
} as const;

type TahunSummaryItem = ReturnType<typeof summarizePaketByTahunAnggaran>[number];
type RekeningSummaryItem = ReturnType<typeof summarizeRekeningAnggaran>[number];
type JenisSummaryItem = ReturnType<typeof summarizePaketByJenis>[number];
type PekerjaanStatsSummary = ReturnType<typeof calculatePekerjaanStats>;

function formatPrintedDateText(): string {
  return new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function stageStatusLabel(st: 'belum_mulai' | 'sedang_berjalan' | 'selesai'): string {
  if (st === 'selesai') return 'Selesai';
  if (st === 'sedang_berjalan') return 'Sedang Berjalan';
  return 'Belum Mulai';
}

interface SheetBuilderContext {
  colCount: number;
  rows: XlsxRowInput[];
  merges: XlsxMergeInput[];
}

function createSheetBuilder(colCount: number): SheetBuilderContext {
  return { colCount, rows: [], merges: [] };
}

function pushEmptyRow(ctx: SheetBuilderContext, heightPt = 10): number {
  ctx.rows.push({
    cells: new Array(ctx.colCount).fill(''),
    heightPt,
  });
  return ctx.rows.length;
}

function pushFullMergedRow(
  ctx: SheetBuilderContext,
  value: string,
  style: XlsxStyleKey,
  options?: { heightPt?: number; breakAfter?: boolean }
): number {
  const cells: XlsxCellInput[] = Array.from({ length: ctx.colCount }, (_, idx) => ({
    value: idx === 0 ? value : '',
    style,
  }));
  ctx.rows.push({
    cells,
    heightPt: options?.heightPt,
    breakAfter: options?.breakAfter,
  });
  const rowNum = ctx.rows.length;
  if (ctx.colCount > 1) {
    ctx.merges.push({
      startRow: rowNum,
      startCol: 1,
      endRow: rowNum,
      endCol: ctx.colCount,
    });
  }
  return rowNum;
}

interface SpanCellSpec {
  startCol: number; // 1-indexed
  endCol: number; // 1-indexed
  value?: string | number | null;
  style: XlsxStyleKey;
  type?: 'string' | 'number';
}

function pushSpannedRow(
  ctx: SheetBuilderContext,
  spans: SpanCellSpec[],
  options?: { heightPt?: number; breakAfter?: boolean; defaultStyle?: XlsxStyleKey }
): number {
  const cells: XlsxCellInput[] = Array.from({ length: ctx.colCount }, () => ({
    value: '',
    style: options?.defaultStyle ?? 'plain',
  }));
  const rowNum = ctx.rows.length + 1;

  for (const sp of spans) {
    for (let col = sp.startCol; col <= sp.endCol; col++) {
      if (col < 1 || col > ctx.colCount) continue;
      const isStart = col === sp.startCol;
      cells[col - 1] = {
        value: isStart ? (sp.value ?? '') : '',
        style: sp.style,
        type: isStart ? sp.type : 'string',
      };
    }
    if (sp.endCol > sp.startCol) {
      ctx.merges.push({
        startRow: rowNum,
        startCol: sp.startCol,
        endRow: rowNum,
        endCol: sp.endCol,
      });
    }
  }

  ctx.rows.push({
    cells,
    heightPt: options?.heightPt,
    breakAfter: options?.breakAfter,
  });
  return rowNum;
}

function appendKopHeader(
  ctx: SheetBuilderContext,
  pejabatConfig: PejabatConfig,
  subUnitLine: string,
  addressLine?: string
): void {
  pushFullMergedRow(ctx, 'PEMERINTAH KOTA BANDUNG', 'kopSmall', { heightPt: 18 });
  pushFullMergedRow(
    ctx,
    (pejabatConfig.kepalaDinas.instansi || '').toUpperCase(),
    'kopMain',
    { heightPt: 22 }
  );
  if (addressLine) {
    pushFullMergedRow(ctx, subUnitLine, 'kopSub', { heightPt: 18 });
    pushFullMergedRow(ctx, addressLine, 'kopAddress', { heightPt: 18 });
  } else {
    pushFullMergedRow(ctx, subUnitLine, 'kopAddress', { heightPt: 20 });
  }
}

function appendTtdBlock(
  ctx: SheetBuilderContext,
  pejabatConfig: PejabatConfig,
  printedDateText: string,
  leftEndCol: number,
  options?: {
    useConfiguredJabatan?: boolean;
    gapRows?: number;
    breakAfterLast?: boolean;
  }
): void {
  const rightStartCol = leftEndCol + 1;
  const useConfiguredJabatan = options?.useConfiguredJabatan ?? true;
  const gapRows = options?.gapRows ?? 3;

  const leftJabatan = useConfiguredJabatan
    ? pejabatConfig.kepalaBidang.jabatan
    : 'Kepala Bidang Perumahan';
  const rightJabatan = useConfiguredJabatan
    ? pejabatConfig.ketuaTim.jabatan
    : 'Ketua Tim Pengawasan dan Pengendalian Perumahan';

  pushSpannedRow(
    ctx,
    [
      { startCol: 1, endCol: leftEndCol, value: 'Mengetahui,', style: 'ttdLabel' },
      {
        startCol: rightStartCol,
        endCol: ctx.colCount,
        value: `Bandung, ${printedDateText}`,
        style: 'ttdLabel',
      },
    ],
    { heightPt: 18 }
  );
  pushSpannedRow(
    ctx,
    [
      { startCol: 1, endCol: leftEndCol, value: leftJabatan, style: 'ttdJabatan' },
      { startCol: rightStartCol, endCol: ctx.colCount, value: rightJabatan, style: 'ttdJabatan' },
    ],
    { heightPt: 20 }
  );

  for (let i = 0; i < gapRows; i++) {
    pushEmptyRow(ctx, 18);
  }

  pushSpannedRow(
    ctx,
    [
      {
        startCol: 1,
        endCol: leftEndCol,
        value: pejabatConfig.kepalaBidang.nama,
        style: 'ttdNama',
      },
      {
        startCol: rightStartCol,
        endCol: ctx.colCount,
        value: pejabatConfig.ketuaTim.nama,
        style: 'ttdNama',
      },
    ],
    { heightPt: 18 }
  );
  pushSpannedRow(
    ctx,
    [
      {
        startCol: 1,
        endCol: leftEndCol,
        value: `NIP. ${pejabatConfig.kepalaBidang.nip}`,
        style: 'ttdNip',
      },
      {
        startCol: rightStartCol,
        endCol: ctx.colCount,
        value: `NIP. ${pejabatConfig.ketuaTim.nip}`,
        style: 'ttdNip',
      },
    ],
    { heightPt: 18, breakAfter: options?.breakAfterLast }
  );
}

// ============================================================================
// 1. PEKERJAAN REKAP XLSX (F4 Landscape, Margin 1 cm)
// ============================================================================

export interface BuildPekerjaanRekapXlsxOptions {
  items: PaketPekerjaan[];
  rekeningList: RekeningAnggaran[];
  pejabatConfig: PejabatConfig;
  todayIso: string;
  stats: PekerjaanStatsSummary;
  tahunSummaries?: TahunSummaryItem[];
  rekeningSummaries?: RekeningSummaryItem[];
  jenisSummaries?: JenisSummaryItem[];
  activeFilterLabels?: string[];
  showTahunSummary?: boolean;
  includeRingkasan?: boolean;
  includeTahapan?: boolean;
  includeTtd?: boolean;
  printedDateText?: string;
}

function buildMaminPaketLines(paket: PaketPekerjaan, paguInfo: ReturnType<typeof resolvePaketPaguInfo>): string[] {
  const maminInfo = summarizeMakananMinuman({
    ...paket,
    kodeRekening: paguInfo.kodeRekening || paket.kodeRekening,
    namaRekening: paguInfo.namaRekening || paket.namaRekening,
    kategoriBelanja: paket.kategoriBelanja ?? paguInfo.rekening?.kategoriBelanja,
  });

  if (!maminInfo.isActive) {
    return [];
  }

  const isSuvenir = maminInfo.kategoriBelanja === 'souvenir';
  const unitLabel = isSuvenir ? 'unit' : 'pax';
  const titleLine = isSuvenir ? 'Souvenir/Cendera Mata (At Cost):' : 'Mamin (At Cost):';
  const hasDetails =
    maminInfo.rincianItems.length > 0 ||
    maminInfo.jumlahPax !== undefined ||
    maminInfo.hargaPerPax !== undefined ||
    maminInfo.hargaRealisasi !== undefined;

  if (!hasDetails) {
    return [titleLine, '• Belum ada rincian volume & realisasi At Cost'];
  }

  const lines: string[] = [titleLine];
  if (maminInfo.rincianItems.length > 0) {
    for (const ri of maminInfo.rincianItems) {
      if (ri.volume <= 0 && !ri.uraian) continue;
      let line = `• ${ri.uraian}${ri.spesifikasi ? ` (${ri.spesifikasi})` : ''}: ${ri.volume.toLocaleString('id-ID')} ${ri.satuan}`;
      if (typeof ri.hargaSatuan === 'number') {
        line += ` × ${formatRupiah(ri.hargaSatuan)}${ri.ppnPersen ? ` + PPN ${ri.ppnPersen}%` : ''}`;
      }
      if (typeof ri.hargaRealisasi === 'number') {
        line += ` · Real: ${formatRupiah(ri.hargaRealisasi)}`;
      }
      lines.push(line);
    }
    if (maminInfo.estimasiTotal !== undefined || maminInfo.hargaRealisasi !== undefined) {
      const summaryParts: string[] = [];
      if (maminInfo.estimasiTotal !== undefined) {
        summaryParts.push(`Est. ${formatRupiah(maminInfo.estimasiTotal)}`);
      }
      if (maminInfo.hargaRealisasi !== undefined) {
        summaryParts.push(`Realisasi: ${formatRupiah(maminInfo.hargaRealisasi)}`);
      }
      lines.push(summaryParts.join(' · '));
    }
  } else {
    const parts: string[] = [];
    if (maminInfo.jumlahPax !== undefined && maminInfo.hargaPerPax !== undefined) {
      parts.push(
        `${maminInfo.jumlahPax.toLocaleString('id-ID')} ${unitLabel} × ${formatRupiah(maminInfo.hargaPerPax)}/${unitLabel}`
      );
    }
    if (maminInfo.estimasiTotal !== undefined) {
      parts.push(`Est. ${formatRupiah(maminInfo.estimasiTotal)}`);
    }
    if (maminInfo.hargaRealisasi !== undefined) {
      parts.push(
        `Realisasi: ${formatRupiah(maminInfo.hargaRealisasi)}${
          maminInfo.realisasiPerPax !== undefined
            ? ` (${formatRupiah(maminInfo.realisasiPerPax)}/${unitLabel})`
            : ''
        }`
      );
    }
    if (parts.length > 0) lines.push(parts.join(' · '));
  }

  return lines;
}

export function buildPekerjaanRekapXlsxSheets(
  opts: BuildPekerjaanRekapXlsxOptions
): XlsxSheetInput[] {
  const {
    items,
    rekeningList,
    pejabatConfig,
    todayIso,
    stats,
    tahunSummaries = [],
    rekeningSummaries = [],
    jenisSummaries = [],
    activeFilterLabels = [],
    showTahunSummary = true,
    includeRingkasan = true,
    includeTahapan = true,
    includeTtd = true,
    printedDateText = formatPrintedDateText(),
  } = opts;

  const ctx = createSheetBuilder(9);

  // KOP Resmi (matching ModalCetakPekerjaan)
  appendKopHeader(
    ctx,
    pejabatConfig,
    'BIDANG PERUMAHAN · TIM PENGAWASAN DAN PENGENDALIAN PERUMAHAN',
    'Jalan Caringin Nomor 103 Telp. (022) 5410403 · Email: dpkpkotabandung@gmail.com'
  );
  pushEmptyRow(ctx, 8);

  // Title & Filter Metadata
  pushFullMergedRow(ctx, 'LAPORAN PEMANTAUAN KEGIATAN & PEKERJAAN', 'docTitle', { heightPt: 22 });
  const kriteriaLabel =
    activeFilterLabels.length > 0
      ? activeFilterLabels.join(' · ')
      : 'Semua Tahun Anggaran & Seluruh Kategori';
  pushFullMergedRow(
    ctx,
    `Kriteria: ${kriteriaLabel} · Dicetak pada: ${printedDateText}`,
    'docMeta',
    { heightPt: 18 }
  );
  pushEmptyRow(ctx, 10);

  // Ringkasan Sections
  if (includeRingkasan) {
    if (showTahunSummary && tahunSummaries.length > 0) {
      pushFullMergedRow(ctx, 'RINGKASAN PER TAHUN ANGGARAN', 'sectionTitle', { heightPt: 19 });
      pushSpannedRow(ctx, [
        { startCol: 1, endCol: 2, value: 'Tahun Anggaran', style: 'thLeft' },
        { startCol: 3, endCol: 3, value: 'Paket', style: 'thRight' },
        { startCol: 4, endCol: 4, value: 'Tuntas', style: 'thRight' },
        { startCol: 5, endCol: 5, value: 'Pagu Anggaran', style: 'thRight' },
        { startCol: 6, endCol: 6, value: 'Nilai Kontrak', style: 'thRight' },
        { startCol: 7, endCol: 7, value: 'Serapan (%)', style: 'thRight' },
        { startCol: 8, endCol: 9, value: 'Rata-Rata Progres', style: 'thRight' },
      ]);
      for (const row of tahunSummaries) {
        pushSpannedRow(ctx, [
          { startCol: 1, endCol: 2, value: `TA ${row.tahunAnggaran}`, style: 'tdLeftBold' },
          { startCol: 3, endCol: 3, value: row.totalPaket, style: 'tdRight', type: 'number' },
          { startCol: 4, endCol: 4, value: row.selesai, style: 'tdRightBold', type: 'number' },
          {
            startCol: 5,
            endCol: 5,
            value: row.totalAnggaran,
            style: 'tdMoneyBold',
            type: 'number',
          },
          {
            startCol: 6,
            endCol: 6,
            value: row.totalNilaiKontrak,
            style: 'tdMoneyEmerald',
            type: 'number',
          },
          {
            startCol: 7,
            endCol: 7,
            value: row.persentaseRealisasiAnggaran,
            style: 'tdPercentBold',
            type: 'number',
          },
          {
            startCol: 8,
            endCol: 9,
            value: row.rataRataProgres,
            style: 'tdPercentBold',
            type: 'number',
          },
        ]);
      }
      pushEmptyRow(ctx, 10);
    }

    if (rekeningSummaries.length > 0) {
      pushSpannedRow(
        ctx,
        [
          {
            startCol: 1,
            endCol: 6,
            value: 'RINGKASAN PAGU PER KODE REKENING (1 REKENING = 1 PAGU ANGGARAN)',
            style: 'sectionTitle',
          },
          {
            startCol: 7,
            endCol: 9,
            value: 'Pagu dihitung 1x per kode rekening meskipun dipakai beberapa kegiatan',
            style: 'sectionNote',
          },
        ],
        { heightPt: 19 }
      );
      pushSpannedRow(ctx, [
        { startCol: 1, endCol: 3, value: 'Kode Rekening & Uraian', style: 'thLeft' },
        { startCol: 4, endCol: 4, value: 'TA', style: 'thCenter' },
        { startCol: 5, endCol: 5, value: 'Kegiatan', style: 'thRight' },
        { startCol: 6, endCol: 6, value: 'Pagu (1x)', style: 'thRight' },
        { startCol: 7, endCol: 7, value: 'Total Kontrak', style: 'thRight' },
        { startCol: 8, endCol: 8, value: 'Sisa Pagu', style: 'thRight' },
        { startCol: 9, endCol: 9, value: 'Serapan', style: 'thRight' },
      ]);

      for (const row of rekeningSummaries) {
        const uraianLines = [`${row.rekening.kodeRekening} — ${row.rekening.uraian}`];
        if (row.isMakananMinuman && row.rincianUsage.length > 0) {
          for (const u of row.rincianUsage) {
            let line = `• ${u.item.uraian}${u.item.spesifikasi ? ` (${u.item.spesifikasi})` : ''}: ${u.terpakai.toLocaleString('id-ID')}/${u.item.volume.toLocaleString('id-ID')} ${u.item.satuan}`;
            if (typeof u.item.hargaSatuan === 'number') {
              line += ` @ ${formatRupiah(u.item.hargaSatuan)}${
                u.item.ppnPersen ? ` + PPN ${u.item.ppnPersen}%` : ''
              }`;
            }
            line += ` · Sisa ${u.isOverQuota ? '-' : ''}${Math.abs(u.sisa).toLocaleString('id-ID')} ${u.item.satuan}`;
            uraianLines.push(line);
          }
        } else if (
          row.isMakananMinuman &&
          (row.kuotaPax !== undefined || row.totalPaxTerpakai > 0)
        ) {
          const isSuvenirRow = row.kategoriBelanja === 'souvenir';
          const prefixLabel = isSuvenirRow ? 'Souvenir/Cendera Mata' : 'Mamin';
          const unitFallback = isSuvenirRow ? 'unit' : 'pax';
          const mParts: string[] = [
            row.kuotaPax !== undefined
              ? `${prefixLabel}: Kuota ${row.kuotaPax.toLocaleString('id-ID')} ${unitFallback}`
              : `${prefixLabel}: Tanpa kuota batas`,
          ];
          if (row.hargaPerPax !== undefined) {
            mParts[0] += ` @ ${formatRupiah(row.hargaPerPax)}/${unitFallback}`;
          }
          mParts.push(`Terpakai ${row.totalPaxTerpakai.toLocaleString('id-ID')} ${unitFallback}`);
          if (row.sisaPax !== undefined) {
            mParts.push(
              `Sisa ${row.isOverPax ? '-' : ''}${Math.abs(row.sisaPax).toLocaleString('id-ID')} ${unitFallback}`
            );
          }
          uraianLines.push(mParts.join(' · '));
        } else if (row.isMakananMinuman) {
          const isSuvenirRow = row.kategoriBelanja === 'souvenir';
          uraianLines.push(
            isSuvenirRow
              ? 'Souvenir/Cendera Mata (At Cost): Rincian kuota DPA belum diisi'
              : 'Mamin (At Cost): Rincian kuota DPA belum diisi'
          );
        }

        pushSpannedRow(ctx, [
          { startCol: 1, endCol: 3, value: uraianLines.join('\n'), style: 'tdLeft' },
          {
            startCol: 4,
            endCol: 4,
            value: row.rekening.tahunAnggaran,
            style: 'tdCenter',
            type: 'number',
          },
          { startCol: 5, endCol: 5, value: row.jumlahPaket, style: 'tdRight', type: 'number' },
          {
            startCol: 6,
            endCol: 6,
            value: row.rekening.paguAnggaran,
            style: 'tdMoneyBold',
            type: 'number',
          },
          {
            startCol: 7,
            endCol: 7,
            value: row.totalNilaiKontrak,
            style: 'tdMoneyEmerald',
            type: 'number',
          },
          {
            startCol: 8,
            endCol: 8,
            value: row.sisaPagu,
            style: row.isOverBudget ? 'tdMoneyRoseBold' : 'tdMoneyBold',
            type: 'number',
          },
          {
            startCol: 9,
            endCol: 9,
            value: row.serapanPersen,
            style: 'tdPercentBold',
            type: 'number',
          },
        ]);
      }
      pushEmptyRow(ctx, 10);
    }

    if (items.length > 0 && jenisSummaries.length > 0) {
      pushFullMergedRow(ctx, 'RINGKASAN JENIS PELAKSANAAN', 'sectionTitle', { heightPt: 19 });
      pushSpannedRow(ctx, [
        { startCol: 1, endCol: 4, value: 'Jenis Pelaksanaan', style: 'thLeft' },
        { startCol: 5, endCol: 6, value: 'Jumlah Paket', style: 'thRight' },
        { startCol: 7, endCol: 7, value: 'Tuntas', style: 'thRight' },
        { startCol: 8, endCol: 9, value: 'Total Pagu Anggaran', style: 'thRight' },
      ]);
      for (const jItem of jenisSummaries) {
        pushSpannedRow(ctx, [
          {
            startCol: 1,
            endCol: 4,
            value: jItem.jenisPelaksanaan.toUpperCase(),
            style: 'tdLeftBold',
          },
          { startCol: 5, endCol: 6, value: jItem.totalPaket, style: 'tdRight', type: 'number' },
          { startCol: 7, endCol: 7, value: jItem.selesai, style: 'tdRightBold', type: 'number' },
          {
            startCol: 8,
            endCol: 9,
            value: jItem.totalAnggaran,
            style: 'tdMoneyBold',
            type: 'number',
          },
        ]);
      }
      pushEmptyRow(ctx, 10);
    }
  }

  // Main 9-column Table Header
  const sharedCountByDedupeKey = new Map<string, number>();
  for (const p of items) {
    const info = resolvePaketPaguInfo(p, rekeningList);
    sharedCountByDedupeKey.set(info.dedupeKey, (sharedCountByDedupeKey.get(info.dedupeKey) || 0) + 1);
  }

  ctx.rows.push({
    cells: [
      { value: 'NO.', style: 'thCenter' },
      { value: 'TA', style: 'thCenter' },
      { value: 'KEGIATAN, SUB KEGIATAN & PEKERJAAN', style: 'thLeft' },
      { value: 'PELAKSANAAN & KONTRAK', style: 'thLeft' },
      { value: 'PAGU ANGGARAN', style: 'thRight' },
      { value: 'NILAI KONTRAK', style: 'thRight' },
      { value: 'PENCAIRAN & TERMIN', style: 'thLeft' },
      { value: 'JADWAL & DURASI', style: 'thLeft' },
      { value: 'PROGRES', style: 'thLeft' },
    ],
    heightPt: 26,
  });

  // Main Table Body
  items.forEach((paket, idx) => {
    const progress = computePaketProgress(paket, todayIso);
    const terminInfo = summarizeTerminPencairan(paket);
    const paguInfo = resolvePaketPaguInfo(paket, rekeningList);
    const sharedCount = sharedCountByDedupeKey.get(paguInfo.dedupeKey) || 1;

    const col3Lines: string[] = [];
    if (paguInfo.hasRekening && paguInfo.kodeRekening) {
      let rekLine = `Rek: ${paguInfo.kodeRekening}`;
      if (paguInfo.namaRekening) rekLine += ` (${paguInfo.namaRekening})`;
      if (sharedCount > 1) rekLine += ` · Pagu Bersama ${sharedCount} keg.`;
      col3Lines.push(rekLine);
    }
    if (paket.namaKegiatan) col3Lines.push(paket.namaKegiatan);
    if (paket.subKegiatan) col3Lines.push(paket.subKegiatan);
    if (paket.pekerjaan) col3Lines.push(paket.pekerjaan);
    const maminLines = buildMaminPaketLines(paket, paguInfo);
    if (maminLines.length > 0) col3Lines.push(...maminLines);
    const metaParts = [
      paket.kodeRup ? `RUP: ${paket.kodeRup}` : '',
      paket.nomorKontrak ? `No. ${paket.nomorKontrak}` : '',
      paket.penyedia || '',
    ].filter(Boolean);
    if (metaParts.length > 0) col3Lines.push(metaParts.join(' · '));

    const col4Lines: string[] = [paket.jenisPelaksanaan];
    if (paket.skemaKontrak) col4Lines.push(paket.skemaKontrak);
    if (paket.picNama) col4Lines.push(`PIC: ${paket.picNama}`);

    const col7Lines: string[] = [terminInfo.summaryLabel];
    if (terminInfo.skemaPembayaran === 'Sekaligus' && paket.tanggalPencairan) {
      col7Lines.push(`Tgl Cair: ${formatTanggalDisplay(paket.tanggalPencairan)}`);
    }
    if (terminInfo.sudahCount > 0 && terminInfo.hasNominalCair) {
      col7Lines.push(`Sudah Dibayar: ${formatRupiah(terminInfo.totalNilaiCair)}`);
    }
    col7Lines.push(
      `${terminInfo.skemaPembayaran}${paket.mekanismePencairan ? ` · ${paket.mekanismePencairan}` : ''}`
    );
    if (
      terminInfo.skemaPembayaran === 'Termin' &&
      Array.isArray(paket.terminPencairan) &&
      paket.terminPencairan.length > 0
    ) {
      for (const tr of paket.terminPencairan) {
        const nom = resolveTerminNominal(tr, paket.nilaiKontrak);
        let tLine = `${tr.urutan}. ${tr.nama}: ${tr.status}`;
        if (typeof tr.persentase === 'number') tLine += ` (${tr.persentase}%)`;
        if (tr.status === 'Sudah' && nom !== undefined) tLine += ` · ${formatRupiah(nom)}`;
        if (tr.tanggalCair) tLine += ` · Cair ${formatTanggalDdMmYyyy(tr.tanggalCair)}`;
        col7Lines.push(tLine);
      }
    }

    const col8Lines = [
      `Mulai: ${formatTanggalDisplay(paket.tanggalMulai)}`,
      `Durasi: ${progress.durasiHariKerja} hari kalender`,
      `Selesai: ${formatTanggalDisplay(paket.tenggatWaktu)}`,
    ];

    const col9Lines = [
      `${progress.persentase}% (${progress.selesaiCount}/${progress.totalTahapan})`,
      progress.overallStatusLabel,
    ];

    ctx.rows.push({
      cells: [
        { value: idx + 1, style: 'tdCenter', type: 'number' },
        { value: getPaketTahunAnggaran(paket), style: 'tdCenterBold', type: 'number' },
        { value: col3Lines.join('\n'), style: 'tdLeft' },
        { value: col4Lines.join('\n'), style: 'tdLeft' },
        { value: paguInfo.paguAnggaran, style: 'tdMoneyBold', type: 'number' },
        typeof paket.nilaiKontrak === 'number'
          ? { value: paket.nilaiKontrak, style: 'tdMoney', type: 'number' }
          : { value: '-', style: 'tdRight' },
        { value: col7Lines.join('\n'), style: 'tdLeft' },
        { value: col8Lines.join('\n'), style: 'tdLeft' },
        { value: col9Lines.join('\n'), style: 'tdLeftBold' },
      ],
    });

    if (includeTahapan && paket.tahapan.length > 0) {
      const stagesText = paket.tahapan
        .map(
          (t) =>
            `${t.urutan}. ${t.nama} [${stageStatusLabel(t.status)}${
              t.tanggalSelesai ? ` · ${formatTanggalDdMmYyyy(t.tanggalSelesai)}` : ''
            }]`
        )
        .join(' | ');
      pushFullMergedRow(ctx, `Alur Tahapan: ${stagesText}`, 'tdSubRow');
    }
  });

  // Table Footer: Totals + Note
  const totalLabel = `JUMLAH TOTAL (${stats.totalPaket} Kegiatan${
    stats.jumlahRekeningUnik > 0 ? ` · ${stats.jumlahRekeningUnik} Rekening Unik` : ''
  })`;
  const cairFooterLines = [`Sudah Cair: ${stats.sudahCairCount} · Belum: ${stats.belumCairCount}`];
  if (stats.totalNilaiSudahCair > 0) {
    cairFooterLines.push(`Total Sudah Dibayar: ${formatRupiah(stats.totalNilaiSudahCair)}`);
  }

  pushSpannedRow(ctx, [
    { startCol: 1, endCol: 4, value: totalLabel, style: 'totalLeft' },
    { startCol: 5, endCol: 5, value: stats.totalAnggaran, style: 'totalMoney', type: 'number' },
    stats.totalNilaiKontrak > 0
      ? { startCol: 6, endCol: 6, value: stats.totalNilaiKontrak, style: 'totalMoney', type: 'number' }
      : { startCol: 6, endCol: 6, value: '-', style: 'totalLeft' },
    { startCol: 7, endCol: 9, value: cairFooterLines.join('\n'), style: 'totalRight' },
  ]);

  if (stats.jumlahRekeningUnik > 0) {
    const sisaStr = `${stats.sisaPaguTotal < 0 ? '-' : ''}${formatRupiah(
      Math.abs(stats.sisaPaguTotal)
    )}`;
    pushFullMergedRow(
      ctx,
      `Catatan Perhitungan Pagu: Total Pagu Anggaran (${formatRupiah(
        stats.totalAnggaran
      )}) dihitung 1x per Kode Rekening dan tidak digandakan untuk kegiatan yang berbagi rekening yang sama. Sisa Pagu Total: ${sisaStr}.`,
      'totalNote'
    );
  }

  if (includeTtd) {
    pushEmptyRow(ctx, 14);
    appendTtdBlock(ctx, pejabatConfig, printedDateText, 4, {
      useConfiguredJabatan: true,
      gapRows: 3,
    });
  }

  return [
    {
      name: 'Rekap Pekerjaan',
      colWidths: [5, 8, 42, 22, 18, 18, 28, 22, 18],
      rows: ctx.rows,
      merges: ctx.merges,
      orientation: 'landscape',
      ...F4_1CM_PAGE_SETTINGS,
    },
  ];
}

export async function exportPekerjaanRekapXlsx(
  opts: BuildPekerjaanRekapXlsxOptions,
  filename?: string
): Promise<void> {
  const sheets = buildPekerjaanRekapXlsxSheets(opts);
  const blob = await buildXlsxBlob(sheets);
  triggerBlobDownload(
    blob,
    filename || `Laporan_Rekap_Pekerjaan_${opts.todayIso}.xlsx`
  );
}

// ============================================================================
// 2. PEKERJAAN KARTU KENDALI XLSX (F4 Portrait, Margin 1 cm, 1 Kartu / Halaman)
// ============================================================================

export interface BuildPekerjaanKartuXlsxOptions {
  items: PaketPekerjaan[];
  rekeningList: RekeningAnggaran[];
  pejabatConfig: PejabatConfig;
  todayIso: string;
  includeTahapan?: boolean;
  includeTtd?: boolean;
  printedDateText?: string;
}

export function buildPekerjaanKartuXlsxSheets(
  opts: BuildPekerjaanKartuXlsxOptions
): XlsxSheetInput[] {
  const {
    items,
    rekeningList,
    pejabatConfig,
    todayIso,
    includeTahapan = true,
    includeTtd = true,
    printedDateText = formatPrintedDateText(),
  } = opts;

  const ctx = createSheetBuilder(7);

  items.forEach((paket, cardIdx) => {
    const isLastCard = cardIdx === items.length - 1;
    const progress = computePaketProgress(paket, todayIso);
    const terminInfo = summarizeTerminPencairan(paket);
    const paguInfo = resolvePaketPaguInfo(paket, rekeningList);
    const maminInfo = summarizeMakananMinuman({
      ...paket,
      kodeRekening: paguInfo.kodeRekening || paket.kodeRekening,
      namaRekening: paguInfo.namaRekening || paket.namaRekening,
      kategoriBelanja: paket.kategoriBelanja ?? paguInfo.rekening?.kategoriBelanja,
    });

    appendKopHeader(
      ctx,
      pejabatConfig,
      'KARTU KENDALI PELAKSANAAN KEGIATAN & PEKERJAAN'
    );
    pushEmptyRow(ctx, 8);

    // Status & Metadata Bar
    pushSpannedRow(ctx, [
      {
        startCol: 1,
        endCol: 2,
        value: `TAHUN ANGGARAN: ${getPaketTahunAnggaran(paket)}`,
        style: 'kartuBar',
      },
      {
        startCol: 3,
        endCol: 5,
        value: `STATUS PAKET: ${progress.overallStatusLabel} (${progress.persentase}%)`,
        style: 'kartuBar',
      },
      {
        startCol: 6,
        endCol: 7,
        value: `TANGGAL CETAK: ${printedDateText}`,
        style: 'kartuBar',
      },
    ]);

    // Spec Table (4 logical columns mapped across 7 grid columns)
    pushSpannedRow(ctx, [
      { startCol: 1, endCol: 2, value: 'Kode Rekening', style: 'kartuSpecLabel' },
      {
        startCol: 3,
        endCol: 7,
        value:
          paguInfo.hasRekening && paguInfo.kodeRekening
            ? `${paguInfo.kodeRekening}${
                paguInfo.namaRekening ? ` — ${paguInfo.namaRekening}` : ''
              }`
            : '-',
        style: 'kartuSpecValue',
      },
    ]);

    pushSpannedRow(ctx, [
      { startCol: 1, endCol: 2, value: 'Nama Kegiatan', style: 'kartuSpecLabel' },
      { startCol: 3, endCol: 4, value: paket.namaKegiatan, style: 'kartuSpecValueBold' },
      { startCol: 5, endCol: 5, value: 'Pagu Anggaran Rekening', style: 'kartuSpecLabel' },
      {
        startCol: 6,
        endCol: 7,
        value: paguInfo.paguAnggaran,
        style: 'kartuSpecMoney',
        type: 'number',
      },
    ]);

    pushSpannedRow(ctx, [
      { startCol: 1, endCol: 2, value: 'Sub Kegiatan', style: 'kartuSpecLabel' },
      { startCol: 3, endCol: 4, value: paket.subKegiatan, style: 'kartuSpecValue' },
      { startCol: 5, endCol: 5, value: 'Nilai Kontrak / Realisasi', style: 'kartuSpecLabel' },
      typeof paket.nilaiKontrak === 'number'
        ? {
            startCol: 6,
            endCol: 7,
            value: paket.nilaiKontrak,
            style: 'tdMoneyEmeraldBold',
            type: 'number',
          }
        : { startCol: 6, endCol: 7, value: '-', style: 'kartuSpecValueBold' },
    ]);

    pushSpannedRow(ctx, [
      { startCol: 1, endCol: 2, value: 'Pekerjaan', style: 'kartuSpecLabel' },
      { startCol: 3, endCol: 4, value: paket.pekerjaan || '-', style: 'kartuSpecValueBold' },
      { startCol: 5, endCol: 5, value: 'Skema Pembayaran', style: 'kartuSpecLabel' },
      {
        startCol: 6,
        endCol: 7,
        value:
          terminInfo.skemaPembayaran === 'Termin'
            ? `Bertahap (${terminInfo.totalTermin} Termin)`
            : 'Sekaligus (Tanpa Termin)',
        style: 'kartuSpecValueBold',
      },
    ]);

    const isSuvenirKartu = maminInfo.kategoriBelanja === 'souvenir';
    const maminStyle: XlsxStyleKey = isSuvenirKartu ? 'tdFuchsia' : 'tdAmber';
    const unitKartu = isSuvenirKartu ? 'unit' : 'pax';
    if (maminInfo.isActive && maminInfo.rincianItems.length > 0) {
      const mLines = maminInfo.rincianItems
        .filter((ri) => ri.volume > 0 || ri.uraian)
        .map((ri) => {
          let line = `• ${ri.uraian}${ri.spesifikasi ? ` (${ri.spesifikasi})` : ''}: ${ri.volume.toLocaleString('id-ID')} ${ri.satuan}`;
          if (typeof ri.hargaSatuan === 'number') {
            line += ` × ${formatRupiah(ri.hargaSatuan)}${
              ri.ppnPersen ? ` + PPN ${ri.ppnPersen}%` : ''
            }`;
            if (ri.volume > 0) {
              line += ` (Est. ${formatRupiah(
                computeItemSubtotalWithPpn(ri.volume, ri.hargaSatuan, ri.ppnPersen)
              )})`;
            }
          }
          if (typeof ri.hargaRealisasi === 'number') {
            line += ` · Real: ${formatRupiah(ri.hargaRealisasi)}`;
            if (ri.volume > 0) {
              line += ` (Sub: ${formatRupiah(Math.round(ri.volume * ri.hargaRealisasi))})`;
            }
          }
          return line;
        });
      if (maminInfo.estimasiTotal !== undefined || maminInfo.hargaRealisasi !== undefined) {
        const totals: string[] = [];
        if (maminInfo.estimasiTotal !== undefined) {
          totals.push(`Total Est. ${formatRupiah(maminInfo.estimasiTotal)}`);
        }
        if (maminInfo.hargaRealisasi !== undefined) {
          totals.push(`Total Realisasi ${formatRupiah(maminInfo.hargaRealisasi)}`);
        }
        mLines.push(totals.join(' · '));
      }
      pushSpannedRow(ctx, [
        {
          startCol: 1,
          endCol: 2,
          value: isSuvenirKartu
            ? 'Rincian Souvenir/Cendera Mata (At Cost / SHS)'
            : 'Rincian Makanan & Minuman (At Cost / SHS)',
          style: maminStyle,
        },
        {
          startCol: 3,
          endCol: 7,
          value: mLines.join('\n') || '-',
          style: 'kartuSpecValue',
        },
      ]);
    } else if (
      maminInfo.isActive &&
      (maminInfo.jumlahPax !== undefined ||
        maminInfo.hargaPerPax !== undefined ||
        maminInfo.hargaRealisasi !== undefined)
    ) {
      const leftMamin =
        maminInfo.jumlahPax !== undefined && maminInfo.hargaPerPax !== undefined
          ? `${maminInfo.jumlahPax.toLocaleString('id-ID')} ${unitKartu} × ${formatRupiah(
              maminInfo.hargaPerPax
            )}/${unitKartu}${
              maminInfo.estimasiTotal !== undefined
                ? ` = ${formatRupiah(maminInfo.estimasiTotal)}`
                : ''
            }`
          : '-';
      const rightMamin =
        maminInfo.hargaRealisasi !== undefined
          ? `${formatRupiah(maminInfo.hargaRealisasi)}${
              maminInfo.realisasiPerPax !== undefined
                ? ` (${formatRupiah(maminInfo.realisasiPerPax)}/${unitKartu})`
                : ''
            }`
          : '-';
      pushSpannedRow(ctx, [
        {
          startCol: 1,
          endCol: 2,
          value: isSuvenirKartu
            ? 'Rincian Souvenir/Cendera Mata (SHS)'
            : 'Rincian Makanan & Minuman (SHS)',
          style: maminStyle,
        },
        { startCol: 3, endCol: 4, value: leftMamin, style: 'kartuSpecValue' },
        { startCol: 5, endCol: 5, value: 'Harga Realisasi (At Cost)', style: maminStyle },
        { startCol: 6, endCol: 7, value: rightMamin, style: 'tdEmerald' },
      ]);
    } else if (maminInfo.isActive) {
      pushSpannedRow(ctx, [
        {
          startCol: 1,
          endCol: 2,
          value: isSuvenirKartu
            ? 'Rincian Souvenir/Cendera Mata (At Cost)'
            : 'Rincian Makanan & Minuman (At Cost)',
          style: maminStyle,
        },
        {
          startCol: 3,
          endCol: 7,
          value: 'Belum ada rincian volume & realisasi At Cost (lengkapi melalui Edit Kegiatan).',
          style: 'kartuSpecValue',
        },
      ]);
    }

    const pencairanText = [
      terminInfo.summaryLabel,
      terminInfo.skemaPembayaran === 'Sekaligus' && paket.tanggalPencairan
        ? `Tgl Cair: ${formatTanggalDisplay(paket.tanggalPencairan)}`
        : '',
      terminInfo.sudahCount > 0 && terminInfo.hasNominalCair
        ? `Dibayar ${formatRupiah(terminInfo.totalNilaiCair)}`
        : '',
      paket.mekanismePencairan || '',
    ]
      .filter(Boolean)
      .join(' · ');

    pushSpannedRow(ctx, [
      { startCol: 1, endCol: 2, value: 'Pelaksanaan & Skema', style: 'kartuSpecLabel' },
      {
        startCol: 3,
        endCol: 4,
        value: `${paket.jenisPelaksanaan}${paket.skemaKontrak ? ` · ${paket.skemaKontrak}` : ''}`,
        style: 'kartuSpecValue',
      },
      {
        startCol: 5,
        endCol: 5,
        value: 'Tahapan & Mekanisme Pencairan',
        style: 'kartuSpecLabel',
      },
      { startCol: 6, endCol: 7, value: pencairanText, style: 'kartuSpecValueBold' },
    ]);

    pushSpannedRow(ctx, [
      { startCol: 1, endCol: 2, value: 'Kode RUP & No. Kontrak', style: 'kartuSpecLabel' },
      {
        startCol: 3,
        endCol: 4,
        value: `RUP: ${paket.kodeRup || '-'} · Kontrak: ${paket.nomorKontrak || '-'}`,
        style: 'kartuSpecValue',
      },
      { startCol: 5, endCol: 5, value: 'Jadwal Pelaksanaan', style: 'kartuSpecLabel' },
      {
        startCol: 6,
        endCol: 7,
        value: `Mulai ${formatTanggalDisplay(paket.tanggalMulai)} (${progress.durasiHariKerja} hari kalender) → Selesai ${formatTanggalDisplay(paket.tenggatWaktu)}`,
        style: 'kartuSpecValue',
      },
    ]);

    pushSpannedRow(ctx, [
      { startCol: 1, endCol: 2, value: 'Penyedia / Pelaksana', style: 'kartuSpecLabel' },
      { startCol: 3, endCol: 4, value: paket.penyedia || '-', style: 'kartuSpecValue' },
      { startCol: 5, endCol: 5, value: 'Penanggung Jawab (PIC)', style: 'kartuSpecLabel' },
      { startCol: 6, endCol: 7, value: paket.picNama || '-', style: 'kartuSpecValue' },
    ]);

    // Termin Breakdown Table
    if (
      terminInfo.skemaPembayaran === 'Termin' &&
      Array.isArray(paket.terminPencairan) &&
      paket.terminPencairan.length > 0
    ) {
      pushEmptyRow(ctx, 8);
      pushSpannedRow(
        ctx,
        [
          {
            startCol: 1,
            endCol: 4,
            value: `RINCIAN TERMIN PEMBAYARAN (${terminInfo.sudahCount}/${terminInfo.totalTermin} Termin Cair)`,
            style: 'sectionTitle',
          },
          {
            startCol: 5,
            endCol: 7,
            value:
              terminInfo.sudahCount > 0 && terminInfo.hasNominalCair
                ? `Total Sudah Dibayar: ${formatRupiah(terminInfo.totalNilaiCair)}`
                : '',
            style: 'sectionNote',
          },
        ],
        { heightPt: 18 }
      );
      ctx.rows.push({
        cells: [
          { value: 'NO.', style: 'thCenter' },
          { value: 'NAMA TERMIN', style: 'thLeft' },
          { value: 'PERSENTASE', style: 'thRight' },
          { value: 'NILAI (RP)', style: 'thRight' },
          { value: 'TANGGAL CAIR', style: 'thCenter' },
          { value: 'STATUS', style: 'thCenter' },
          { value: 'KETERANGAN', style: 'thLeft' },
        ],
        heightPt: 22,
      });

      for (const tr of paket.terminPencairan) {
        const trNominal = resolveTerminNominal(tr, paket.nilaiKontrak);
        ctx.rows.push({
          cells: [
            { value: tr.urutan, style: 'tdCenter', type: 'number' },
            { value: tr.nama, style: 'tdLeftBold' },
            typeof tr.persentase === 'number'
              ? { value: tr.persentase, style: 'tdPercent', type: 'number' }
              : { value: '-', style: 'tdRight' },
            trNominal !== undefined
              ? { value: trNominal, style: 'tdMoney', type: 'number' }
              : { value: '-', style: 'tdRight' },
            {
              value: tr.tanggalCair ? formatTanggalDdMmYyyy(tr.tanggalCair) : '-',
              style: 'tdCenter',
            },
            { value: tr.status, style: 'tdCenterBold' },
            { value: tr.catatan || '-', style: 'tdLeft' },
          ],
        });
      }

      pushSpannedRow(ctx, [
        {
          startCol: 1,
          endCol: 2,
          value: `TOTAL SUDAH DIBAYAR (${terminInfo.sudahCount}/${terminInfo.totalTermin} TERMIN)`,
          style: 'totalLeft',
        },
        terminInfo.totalPersenCair > 0
          ? {
              startCol: 3,
              endCol: 3,
              value: terminInfo.totalPersenCair,
              style: 'tdPercentBold',
              type: 'number',
            }
          : { startCol: 3, endCol: 3, value: '-', style: 'totalLeft' },
        terminInfo.hasNominalCair
          ? {
              startCol: 4,
              endCol: 4,
              value: terminInfo.totalNilaiCair,
              style: 'totalEmerald',
              type: 'number',
            }
          : { startCol: 4, endCol: 4, value: '-', style: 'totalLeft' },
        { startCol: 5, endCol: 7, value: '', style: 'totalRight' },
      ]);
    }

    // Tahapan Table
    if (includeTahapan) {
      pushEmptyRow(ctx, 8);
      pushFullMergedRow(
        ctx,
        `RINCIAN ALUR TAHAPAN PEKERJAAN (${progress.selesaiCount}/${progress.totalTahapan} Selesai)`,
        'sectionTitle',
        { heightPt: 18 }
      );
      pushSpannedRow(
        ctx,
        [
          { startCol: 1, endCol: 1, value: 'NO.', style: 'thCenter' },
          { startCol: 2, endCol: 3, value: 'NAMA TAHAPAN', style: 'thLeft' },
          { startCol: 4, endCol: 4, value: 'STATUS', style: 'thCenter' },
          { startCol: 5, endCol: 5, value: 'TARGET', style: 'thCenter' },
          { startCol: 6, endCol: 6, value: 'SELESAI AKTUAL', style: 'thCenter' },
          { startCol: 7, endCol: 7, value: 'CATATAN / DOKUMEN OUTPUT', style: 'thLeft' },
        ],
        { heightPt: 22 }
      );

      for (const t of paket.tahapan) {
        pushSpannedRow(ctx, [
          { startCol: 1, endCol: 1, value: t.urutan, style: 'tdCenter', type: 'number' },
          { startCol: 2, endCol: 3, value: t.nama, style: 'tdLeftBold' },
          { startCol: 4, endCol: 4, value: stageStatusLabel(t.status), style: 'tdCenterBold' },
          {
            startCol: 5,
            endCol: 5,
            value: t.tanggalTarget ? formatTanggalDdMmYyyy(t.tanggalTarget) : '-',
            style: 'tdCenter',
          },
          {
            startCol: 6,
            endCol: 6,
            value: t.tanggalSelesai ? formatTanggalDdMmYyyy(t.tanggalSelesai) : '-',
            style: 'tdCenter',
          },
          { startCol: 7, endCol: 7, value: t.catatan || '-', style: 'tdLeft' },
        ]);
      }
    }

    if (paket.catatan) {
      pushEmptyRow(ctx, 6);
      pushFullMergedRow(ctx, `Catatan Paket: ${paket.catatan}`, 'totalNote');
    }

    if (includeTtd) {
      pushEmptyRow(ctx, 10);
      appendTtdBlock(ctx, pejabatConfig, printedDateText, 3, {
        useConfiguredJabatan: true,
        gapRows: 3,
        breakAfterLast: !isLastCard,
      });
    } else if (!isLastCard) {
      pushEmptyRow(ctx, 8);
      ctx.rows[ctx.rows.length - 1].breakAfter = true;
    }
  });

  return [
    {
      name: 'Kartu Kendali',
      colWidths: [6, 22, 14, 24, 15, 15, 22],
      rows: ctx.rows,
      merges: ctx.merges,
      orientation: 'portrait',
      ...F4_1CM_PAGE_SETTINGS,
    },
  ];
}

export async function exportPekerjaanKartuXlsx(
  opts: BuildPekerjaanKartuXlsxOptions,
  filename?: string
): Promise<void> {
  const sheets = buildPekerjaanKartuXlsxSheets(opts);
  const blob = await buildXlsxBlob(sheets);
  triggerBlobDownload(
    blob,
    filename || `Kartu_Kendali_Pekerjaan_${opts.todayIso}.xlsx`
  );
}

// ============================================================================
// 3. PERSURATAN & DISPOSISI REKAP XLSX (F4 Landscape, Margin 1 cm)
// ============================================================================

export interface BuildPersuratanRekapXlsxOptions {
  suratList: SuratMasuk[];
  pejabatConfig: PejabatConfig;
  includeHistory?: boolean;
  statusLabel?: string;
  tahunLabel?: string | number;
  dateBasisLabel?: string;
  periodeLabel?: string;
  printedDateText?: string;
}

export function buildPersuratanRekapXlsxSheets(
  opts: BuildPersuratanRekapXlsxOptions
): XlsxSheetInput[] {
  const {
    suratList,
    pejabatConfig,
    includeHistory = true,
    statusLabel = 'Semua Status (Selesai & Dalam Proses)',
    tahunLabel = 'Semua Tahun',
    dateBasisLabel = 'Tanggal Surat',
    periodeLabel = 'Semua Periode Tanggal',
    printedDateText = formatPrintedDateText(),
  } = opts;

  const ctx = createSheetBuilder(7);

  appendKopHeader(
    ctx,
    pejabatConfig,
    'BIDANG PERUMAHAN · TIM PENGAWASAN DAN PENGENDALIAN PERUMAHAN'
  );
  pushEmptyRow(ctx, 8);

  const aktifCount = suratList.filter((s) => !s.statusSelesai).length;
  const selesaiCount = suratList.filter((s) => s.statusSelesai).length;

  pushFullMergedRow(
    ctx,
    'DAFTAR SURAT MASUK, DISPOSISI, DAN PEMANTAUAN TINDAK LANJUT',
    'docTitle',
    { heightPt: 22 }
  );
  pushFullMergedRow(
    ctx,
    `Status: ${statusLabel} · Tahun: ${tahunLabel} · Periode (${dateBasisLabel}): ${periodeLabel}`,
    'docMeta',
    { heightPt: 18 }
  );
  pushFullMergedRow(
    ctx,
    `Dicetak Per: ${printedDateText} · Menampilkan: ${suratList.length} Surat (${aktifCount} Dalam Proses, ${selesaiCount} Selesai Tindak Lanjut)`,
    'docMeta',
    { heightPt: 18 }
  );
  pushEmptyRow(ctx, 10);

  ctx.rows.push({
    cells: [
      { value: 'NO.', style: 'thCenter' },
      { value: 'TANGGAL', style: 'thLeft' },
      { value: 'ASAL & NOMOR SURAT', style: 'thLeft' },
      { value: 'PERIHAL', style: 'thLeft' },
      { value: 'DISPOSISI', style: 'thLeft' },
      {
        value: includeHistory
          ? 'STATUS & RIWAYAT TINDAK LANJUT LENGKAP'
          : 'STATUS TINDAK LANJUT',
        style: 'thLeft',
      },
      { value: 'BERKAS', style: 'thCenter' },
    ],
    heightPt: 26,
  });

  suratList.forEach((item, idx) => {
    const tahap = TAHAP_TINDAK_LANJUT[item.tahapSaatIni];
    const riwayat = item.riwayatTindakLanjut || [];
    const lastHistory = riwayat.length > 0 ? riwayat[riwayat.length - 1] : null;

    const tanggalLines = [item.tanggalSurat || '-'];
    if (item.tanggalDiterima && item.tanggalDiterima !== item.tanggalSurat) {
      tanggalLines.push(`Diterima: ${item.tanggalDiterima}`);
    }

    const asalLines = [
      item.asalSurat || '-',
      item.nomorSurat || '-',
      `Sifat: ${item.sifat || '-'}`,
    ];

    const disposisiLines = [item.tanggalDisposisi || '-'];
    if (item.tenggatWaktu) disposisiLines.push(`Tenggat: ${item.tenggatWaktu}`);
    disposisiLines.push(
      item.penerimaDisposisiNama.join(', ') || 'Belum didisposisikan'
    );
    if (item.instruksiDisposisi) {
      disposisiLines.push(`"${item.instruksiDisposisi}"`);
    }

    const statusLines: string[] = [];
    if (item.statusSelesai) {
      statusLines.push(
        `✓ Selesai Tindak Lanjut${item.tanggalSelesai ? ` (${item.tanggalSelesai})` : ''}`
      );
    } else {
      statusLines.push(`Tahap ${item.tahapSaatIni}: ${tahap?.nama || '-'}`);
    }

    if (includeHistory) {
      if (riwayat.length > 0) {
        riwayat.forEach((h, hIdx) => {
          statusLines.push(`${hIdx + 1}. Tahap ${h.tahapId}: ${h.tahapNama}`);
          statusLines.push(`   ${h.tanggal || '-'} · ${h.aktor}`);
          statusLines.push(`   ${normalizeRiwayatCatatan(h.catatan)}`);
          if (h.fileLampiran?.nama) {
            statusLines.push(`   Lampiran: ${h.fileLampiran.nama}`);
          }
        });
      } else {
        statusLines.push('Belum ada catatan riwayat proses.');
      }
    } else if (lastHistory) {
      statusLines.push(`• ${normalizeRiwayatCatatan(lastHistory.catatan)}`);
    }

    const berkasLines: string[] = [
      item.statusSelesai
        ? item.fileSuratKeluar
          ? 'Selesai (Surat Keluar Terbit)'
          : 'Selesai'
        : 'Dalam Proses',
    ];
    if (item.nomorSuratKeluar) {
      berkasLines.push(`No. Keluar: ${item.nomorSuratKeluar}`);
    }
    berkasLines.push(
      `${item.fileSuratMasuk ? 'PDF Masuk: Ada' : 'PDF Masuk: -'}${
        item.fileSuratKeluar ? ' · PDF Keluar: Ada' : ''
      }`
    );

    ctx.rows.push({
      cells: [
        { value: idx + 1, style: 'tdCenter', type: 'number' },
        { value: tanggalLines.join('\n'), style: 'tdLeft' },
        { value: asalLines.join('\n'), style: 'tdLeft' },
        { value: item.perihal || '-', style: 'tdLeft' },
        { value: disposisiLines.join('\n'), style: 'tdLeft' },
        { value: statusLines.join('\n'), style: 'tdLeft' },
        { value: berkasLines.join('\n'), style: 'tdCenter' },
      ],
    });
  });

  pushEmptyRow(ctx, 14);
  appendTtdBlock(ctx, pejabatConfig, printedDateText, 3, {
    useConfiguredJabatan: false,
    gapRows: 3,
  });

  return [
    {
      name: 'Rekap Persuratan',
      colWidths: [5, 16, 26, 30, 26, 48, 18],
      rows: ctx.rows,
      merges: ctx.merges,
      orientation: 'landscape',
      ...F4_1CM_PAGE_SETTINGS,
    },
  ];
}

export async function exportPersuratanRekapXlsx(
  opts: BuildPersuratanRekapXlsxOptions,
  filename?: string
): Promise<void> {
  const sheets = buildPersuratanRekapXlsxSheets(opts);
  const blob = await buildXlsxBlob(sheets);
  const isoToday = new Date().toISOString().split('T')[0];
  triggerBlobDownload(
    blob,
    filename || `Rekap_Persuratan_WASDAL_${isoToday}.xlsx`
  );
}

// ============================================================================
// 4. AGENDA KEGIATAN REKAP XLSX (F4 Landscape, Margin 1 cm)
// ============================================================================

export interface BuildAgendaRekapXlsxOptions {
  events: AgendaEvent[];
  pejabatConfig: PejabatConfig;
  periodeLabel: string;
  kategoriLabel?: string;
  personelLabel?: string;
  hariAktif?: number;
  printedDateText?: string;
}

export function buildAgendaRekapXlsxSheets(
  opts: BuildAgendaRekapXlsxOptions
): XlsxSheetInput[] {
  const {
    events,
    pejabatConfig,
    periodeLabel,
    kategoriLabel = 'Semua Kategori',
    personelLabel = 'Semua Personel',
    hariAktif,
    printedDateText = formatPrintedDateText(),
  } = opts;

  const computedHariAktif =
    typeof hariAktif === 'number'
      ? hariAktif
      : new Set(events.map((ev) => ev.tanggal).filter(Boolean)).size;

  const ctx = createSheetBuilder(8);

  appendKopHeader(
    ctx,
    pejabatConfig,
    'BIDANG PERUMAHAN · TIM PENGAWASAN DAN PENGENDALIAN PERUMAHAN'
  );
  pushEmptyRow(ctx, 8);

  pushFullMergedRow(ctx, 'REKAPITULASI AGENDA KEGIATAN TIM WASDAL', 'docTitle', {
    heightPt: 22,
  });
  pushFullMergedRow(
    ctx,
    `Periode: ${periodeLabel} · Kategori: ${kategoriLabel} · Personel: ${personelLabel}`,
    'docMeta',
    { heightPt: 18 }
  );
  pushFullMergedRow(
    ctx,
    `Dicetak Per: ${printedDateText} · Total: ${events.length} Agenda (${computedHariAktif} Hari Aktif)`,
    'docMeta',
    { heightPt: 18 }
  );
  pushEmptyRow(ctx, 10);

  ctx.rows.push({
    cells: [
      { value: 'NO.', style: 'thCenter' },
      { value: 'HARI & TANGGAL', style: 'thLeft' },
      { value: 'WAKTU', style: 'thLeft' },
      { value: 'STATUS', style: 'thLeft' },
      { value: 'KATEGORI', style: 'thLeft' },
      { value: 'AGENDA KEGIATAN & CATATAN', style: 'thLeft' },
      { value: 'LOKASI', style: 'thLeft' },
      { value: 'PERSONEL & PESERTA', style: 'thLeft' },
    ],
    heightPt: 26,
  });

  events.forEach((ev, idx) => {
    const parts = parseIsoDateParts(ev.tanggal);
    const dow = getDayOfWeekMonFirst(ev.tanggal);
    const evStatus = normalizeAgendaStatus(ev.status);

    const hariTanggalText = `${NAMA_HARI_FULL[dow]}\n${parts.day} ${NAMA_BULAN[parts.monthIndex]} ${parts.year}`;

    const statusLines = [getAgendaStatusLabel(ev.status)];
    if (evStatus === 'dijadwalkan_ulang' && ev.tanggalSebelumnya) {
      statusLines.push(`Dari: ${formatIndonesianDateFull(ev.tanggalSebelumnya)}`);
    }
    const statusStyle: XlsxStyleKey =
      evStatus === 'dibatalkan'
        ? 'tdRose'
        : evStatus === 'dijadwalkan_ulang'
        ? 'tdAmber'
        : 'tdEmerald';

    const judulLines = [ev.judul];
    if (ev.alasanStatus) judulLines.push(`Keterangan status: ${ev.alasanStatus}`);
    if (ev.catatan) judulLines.push(ev.catatan);

    const pesertaLines = [
      ev.pesertaNama.length > 0
        ? ev.pesertaNama.join(', ')
        : 'Tidak ada personel internal',
    ];
    if (ev.pesertaTambahan) {
      pesertaLines.push(`Tambahan: ${ev.pesertaTambahan}`);
    }

    ctx.rows.push({
      cells: [
        { value: idx + 1, style: 'tdCenter', type: 'number' },
        { value: hariTanggalText, style: 'tdLeft' },
        { value: formatAgendaTimeRange(ev), style: 'tdLeftBold' },
        { value: statusLines.join('\n'), style: statusStyle },
        { value: ev.kategori, style: 'tdLeft' },
        { value: judulLines.join('\n'), style: 'tdLeft' },
        { value: ev.lokasi || '-', style: 'tdLeft' },
        { value: pesertaLines.join('\n'), style: 'tdLeft' },
      ],
    });
  });

  pushEmptyRow(ctx, 14);
  appendTtdBlock(ctx, pejabatConfig, printedDateText, 4, {
    useConfiguredJabatan: false,
    gapRows: 3,
  });

  return [
    {
      name: 'Rekap Agenda',
      colWidths: [5, 18, 14, 16, 18, 40, 24, 28],
      rows: ctx.rows,
      merges: ctx.merges,
      orientation: 'landscape',
      ...F4_1CM_PAGE_SETTINGS,
    },
  ];
}

export async function exportAgendaRekapXlsx(
  opts: BuildAgendaRekapXlsxOptions,
  filename?: string
): Promise<void> {
  const sheets = buildAgendaRekapXlsxSheets(opts);
  const blob = await buildXlsxBlob(sheets);
  const isoToday = new Date().toISOString().split('T')[0];
  triggerBlobDownload(blob, filename || `Rekap_Agenda_WASDAL_${isoToday}.xlsx`);
}
