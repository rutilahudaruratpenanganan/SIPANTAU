import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JENIS_PELAKSANAAN_LIST,
  MEKANISME_PENCAIRAN_LIST,
  SKEMA_KONTRAK_LIST,
  SKEMA_PEMBAYARAN_LIST,
  STATUS_PENCAIRAN_LIST,
  TEMPLATE_TAHAPAN_PEKERJAAN,
  MAX_MAMIN_RINCIAN,
  SATUAN_MAMIN_PRESETS,
  SATUAN_MAMIN_ONLY_PRESETS,
  SATUAN_SUVENIR_PRESETS,
  addCalendarDaysIso,
  buildDefaultTerminPencairan,
  buildPekerjaanCsvContent,
  buildRolloverRekeningPreview,
  buildTemplateTahapan,
  calculatePekerjaanStats,
  computeItemSubtotalWithPpn,
  computePaketProgress,
  computeRekeningMaminTotals,
  countCalendarDaysBetweenIso,
  createMaminRincianId,
  extractSubKegiatanPrefix,
  filterPaketPekerjaan,
  filterRekeningByTahun,
  formatRupiah,
  formatTanggalDdMmYyyy,
  formatTanggalDisplay,
  getAvailableKodeRekeningOptions,
  getAvailablePicNames,
  getAvailableSubKegiatanOptions,
  getAvailableTahunAnggaran,
  getKodeRekeningKategoriAuto,
  getPaketDurasiHariKerja,
  getPaketKategoriBelanja,
  getPaketTahunAnggaran,
  getRekeningKategoriBelanja,
  groupRekeningSummariesBySubKegiatan,
  isKodeRekeningMakananMinuman,
  isPaketMakananMinuman,
  isRekeningMakananMinuman,
  isSuvenirRekeningOrText,
  isTextMakananMinuman,
  normalizeKodeRekening,
  normalizeMaminPemakaian,
  normalizeMaminRincian,
  normalizeTahapanOrder,
  normalizeTerminOrder,
  parseRupiahInput,
  resolvePaketPaguInfo,
  resolvePaketTanggalPencairan,
  resolvePaketTanggalSelesai,
  resolveStatusPencairanFromTermin,
  resolveTerminNominal,
  summarizeMakananMinuman,
  summarizePaketByTahunAnggaran,
  summarizeRekeningAnggaran,
  summarizeSubKegiatanMaster,
  summarizeTerminPencairan,
  validatePaketPekerjaanInput,
  validateRekeningAnggaranInput,
  validateSubKegiatanInput,
} from './pekerjaanLogic.ts';
import {
  filterPaketByTahunAnggaran,
  filterRekeningByTahunAnggaran,
} from './tahunAnggaranLogic.ts';
import type {
  JenisPelaksanaan,
  MekanismePencairan,
  PaketPekerjaan,
  RekeningAnggaran,
  SkemaKontrak,
  SkemaPembayaran,
  StatusPencairan,
  SubKegiatanMaster,
} from '../types/index.ts';

test('Auto-templates match exact requested workflow stages per Jenis Pelaksanaan', () => {
  assert.deepEqual(JENIS_PELAKSANAAN_LIST, ['Perorangan', 'Badan Usaha']);

  assert.deepEqual(TEMPLATE_TAHAPAN_PEKERJAAN.Perorangan, [
    'Persiapan & SPK',
    'Laporan Pendahuluan',
    'Laporan Antara (Jika Ada)',
    'Laporan Akhir & BAST',
    'Laporan Pertanggungjawaban (Dokumen Pencairan)',
  ]);

  assert.deepEqual(TEMPLATE_TAHAPAN_PEKERJAAN['Badan Usaha'], [
    'Rapat Persiapan/PCM',
    'Laporan Pendahuluan',
    'Laporan Antara (Jika Ada)',
    'Draf Laporan Akhir',
    'Laporan Akhir & BAST',
  ]);

  const built = buildTemplateTahapan('Badan Usaha');
  assert.equal(built.length, 5);
  assert.equal(built[0].urutan, 1);
  assert.equal(built[0].status, 'belum_mulai');
  assert.equal(built[4].nama, 'Laporan Akhir & BAST');
});

test('Manual stage customization & re-indexing preserves clean urutan', () => {
  const template = buildTemplateTahapan('Perorangan');
  const customized = normalizeTahapanOrder([
    template[0],
    {
      id: 'custom-1',
      urutan: 99,
      nama: '  Verifikasi Lapangan Tambahan  ',
      status: 'belum_mulai',
    },
    template[3],
  ]);

  assert.deepEqual(
    customized.map((t) => [t.urutan, t.nama]),
    [
      [1, 'Persiapan & SPK'],
      [2, 'Verifikasi Lapangan Tambahan'],
      [3, 'Laporan Akhir & BAST'],
    ]
  );
});

test('resolvePaketTanggalSelesai syncs completion date when all stages finish or reopen', () => {
  const doneStages = [
    { id: '1', urutan: 1, nama: 'Tahap 1', status: 'selesai' as const, tanggalSelesai: '2026-11-10' },
    { id: '2', urutan: 2, nama: 'Tahap 2', status: 'selesai' as const, tanggalSelesai: '2026-11-15' },
  ];
  assert.equal(resolvePaketTanggalSelesai(doneStages, undefined, '2026-11-24'), '2026-11-15');
  assert.equal(resolvePaketTanggalSelesai(doneStages, '2026-11-20', '2026-11-24'), '2026-11-20');

  const reopenedStages = [
    doneStages[0],
    { id: '2', urutan: 2, nama: 'Tahap 2', status: 'sedang_berjalan' as const },
  ];
  assert.equal(resolvePaketTanggalSelesai(reopenedStages, '2026-11-20', '2026-11-24'), undefined);
});

test('Rupiah formatting and parsing handle Indonesian currency safely', () => {
  assert.equal(parseRupiahInput('Rp 125.000.000'), 125000000);
  assert.equal(parseRupiahInput(''), 0);
  const formatted = formatRupiah(125000000);
  assert.equal(formatted.includes('125.000.000'), true);
});

test('Calendar-days calculation counts tanggalMulai as Day 1 and formats Indonesian display dates accurately', () => {
  // User example: start 19-08-2026 + 93 calendar days (Day 1 = 19 Aug) => 19-11-2026
  assert.equal(addCalendarDaysIso('2026-08-19', 93), '2026-11-19');
  assert.equal(countCalendarDaysBetweenIso('2026-08-19', '2026-11-19'), 93);

  // 2026-11-01 + 30 calendar days (Day 1 = 01 Nov) => 2026-11-30
  assert.equal(addCalendarDaysIso('2026-11-01', 30), '2026-11-30');
  // 2026-11-06 + 1 calendar day (same day) => 2026-11-06
  assert.equal(addCalendarDaysIso('2026-11-06', 1), '2026-11-06');
  // Month rollover: 2026-11-28 + 5 calendar days => 2026-12-02 (Nov 28,29,30, Dec 1,2)
  assert.equal(addCalendarDaysIso('2026-11-28', 5), '2026-12-02');
  // Leap year check: 2024-02-28 + 3 calendar days => 2024-03-01 (Feb 28, Feb 29, Mar 1)
  assert.equal(addCalendarDaysIso('2024-02-28', 3), '2024-03-01');
  // Invalid inputs return empty string
  assert.equal(addCalendarDaysIso('2026-11-02', 0), '');
  assert.equal(addCalendarDaysIso('', 5), '');

  assert.equal(countCalendarDaysBetweenIso('2026-11-02', '2026-11-09'), 8);
  assert.equal(countCalendarDaysBetweenIso('2026-11-02', '2026-11-02'), 1);
  assert.equal(
    getPaketDurasiHariKerja({
      tanggalMulai: '2026-11-02',
      tenggatWaktu: '2026-11-09',
      durasiHariKerja: undefined,
    }),
    8
  );
  assert.equal(
    getPaketDurasiHariKerja({
      tanggalMulai: '2026-11-02',
      tenggatWaktu: '2026-11-09',
      durasiHariKerja: 12,
    }),
    12
  );

  assert.equal(formatTanggalDisplay('2000-01-01'), '1 Januari 2000');
  assert.equal(formatTanggalDisplay('2026-08-19'), '19 Agustus 2026');
  assert.equal(formatTanggalDisplay('2026-11-19'), '19 November 2026');
  assert.equal(formatTanggalDdMmYyyy('2026-08-19'), '19-08-2026');
  assert.equal(formatTanggalDdMmYyyy('2026-11-19'), '19-11-2026');

  assert.deepEqual(SKEMA_KONTRAK_LIST, [
    'Lump Sum',
    'Waktu Penugasan',
    'Pengadaan Langsung',
    'Katalog',
  ]);
  assert.deepEqual(SKEMA_PEMBAYARAN_LIST, ['Sekaligus', 'Termin']);
  assert.deepEqual(STATUS_PENCAIRAN_LIST, ['Belum', 'Sudah']);
  assert.deepEqual(MEKANISME_PENCAIRAN_LIST, [
    'Langsung (LS)',
    'Ganti Uang Persediaan (GU)',
    'Tambahan Uang Persediaan (TU)',
  ]);
});

test('validatePaketPekerjaanInput rejects invalid dates, durasiHariKerja, budgets, and empty stages', () => {
  const validStages = buildTemplateTahapan('Perorangan');

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: '',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      nilaiAnggaran: 10000000,
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 10,
      tenggatWaktu: '2026-11-11',
      tahapan: validStages,
    }),
    'Nama Kegiatan wajib diisi.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      nilaiAnggaran: 10000000,
      tanggalMulai: '2026-11-02',
      durasiHariKerja: 0,
      tenggatWaktu: '',
      tahapan: validStages,
    }),
    'Durasi pelaksanaan wajib diisi minimal 1 hari kalender.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      nilaiAnggaran: 10000000,
      tanggalMulai: '2026-11-02',
      durasiHariKerja: 2000,
      tenggatWaktu: '2032-04-21',
      tahapan: validStages,
    }),
    'Durasi pelaksanaan maksimal 1.825 hari kalender.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      nilaiAnggaran: 10000000,
      tanggalMulai: '2026-11-15',
      durasiHariKerja: 5,
      tenggatWaktu: '2026-11-01',
      tahapan: validStages,
    }),
    'Tanggal Selesai tidak boleh lebih awal daripada Tanggal Mulai.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      nilaiAnggaran: 10000000,
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 22,
      tenggatWaktu: '2026-12-01',
      tahapan: [],
    }),
    'Minimal harus terdapat 1 tahapan dalam alur kerja paket pekerjaan.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 1995,
      nilaiAnggaran: 10000000,
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 22,
      tenggatWaktu: '2026-12-01',
      tahapan: validStages,
    }),
    'Tahun Anggaran harus berupa tahun valid (2000–2100).'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Swakelola/Rutin' as JenisPelaksanaan,
      tahunAnggaran: 2026,
      nilaiAnggaran: 10000000,
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 22,
      tenggatWaktu: '2026-12-01',
      tahapan: validStages,
    }),
    'Jenis Pelaksanaan tidak valid.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      skemaKontrak: 'Turnkey' as SkemaKontrak,
      tahunAnggaran: 2026,
      nilaiAnggaran: 10000000,
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 22,
      tenggatWaktu: '2026-11-22',
      tahapan: validStages,
    }),
    'Skema Kontrak tidak valid.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 10000000,
      hps: -500,
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 22,
      tenggatWaktu: '2026-11-22',
      tahapan: validStages,
    }),
    'Nilai HPS harus berupa angka bernilai 0 atau lebih.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 10000000,
      nilaiKontrak: -1,
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 22,
      tenggatWaktu: '2026-11-22',
      tahapan: validStages,
    }),
    'Nilai Kontrak / Realisasi harus berupa angka bernilai 0 atau lebih.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 10000000,
      skemaPembayaran: 'Cicilan' as SkemaPembayaran,
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 22,
      tenggatWaktu: '2026-11-22',
      tahapan: validStages,
    }),
    'Skema Pembayaran Pencairan tidak valid.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 10000000,
      skemaPembayaran: 'Termin',
      terminPencairan: [],
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 22,
      tenggatWaktu: '2026-11-22',
      tahapan: validStages,
    }),
    'Minimal harus terdapat 1 termin pencairan untuk skema pembayaran Termin.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 10000000,
      skemaPembayaran: 'Termin',
      terminPencairan: [{ id: 't1', urutan: 1, nama: 'Termin 1', persentase: 150, status: 'Belum' }],
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 22,
      tenggatWaktu: '2026-11-22',
      tahapan: validStages,
    }),
    'Persentase termin harus bernilai antara 0% sampai 100%.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 10000000,
      statusPencairan: 'Proses' as StatusPencairan,
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 22,
      tenggatWaktu: '2026-11-22',
      tahapan: validStages,
    }),
    'Status Tahapan Pencairan tidak valid.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 10000000,
      mekanismePencairan: 'UP' as MekanismePencairan,
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 22,
      tenggatWaktu: '2026-11-22',
      tahapan: validStages,
    }),
    'Mekanisme Pencairan tidak valid.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg A',
      subKegiatan: 'Sub A',
      jenisPelaksanaan: 'Perorangan',
      skemaKontrak: 'Pengadaan Langsung',
      tahunAnggaran: 2026,
      nilaiAnggaran: 10000000,
      nilaiKontrak: 9200000,
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 22,
      tenggatWaktu: '2026-11-22',
      skemaPembayaran: 'Termin',
      terminPencairan: buildDefaultTerminPencairan(),
      statusPencairan: 'Belum',
      mekanismePencairan: 'Langsung (LS)',
      tahapan: validStages,
    }),
    null
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg B',
      subKegiatan: 'Sub B',
      jenisPelaksanaan: 'Badan Usaha',
      skemaKontrak: 'Katalog',
      tahunAnggaran: 2026,
      nilaiAnggaran: 10000000,
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 10,
      tenggatWaktu: '2026-11-10',
      skemaPembayaran: 'Sekaligus',
      statusPencairan: 'Sudah',
      tanggalPencairan: '2026-11-12',
      tahapan: validStages,
    }),
    null
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg B',
      subKegiatan: 'Sub B',
      jenisPelaksanaan: 'Badan Usaha',
      tahunAnggaran: 2026,
      nilaiAnggaran: 10000000,
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 10,
      tenggatWaktu: '2026-11-10',
      skemaPembayaran: 'Sekaligus',
      statusPencairan: 'Sudah',
      tanggalPencairan: '12-11-2026',
      tahapan: validStages,
    }),
    'Format Tanggal Pencairan tidak valid.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Keg C',
      subKegiatan: 'Sub C',
      jenisPelaksanaan: 'Badan Usaha',
      tahunAnggaran: 2026,
      nilaiAnggaran: 10000000,
      tanggalMulai: '2026-11-01',
      durasiHariKerja: 10,
      tenggatWaktu: '2026-11-10',
      skemaPembayaran: 'Termin',
      terminPencairan: [
        { id: 't1', urutan: 1, nama: 'Termin 1', persentase: 50, status: 'Sudah', tanggalCair: 'bad-date' },
      ],
      tahapan: validStages,
    }),
    'Format Tanggal Pencairan pada "Termin 1" tidak valid.'
  );
});

test('computePaketProgress derives percentage, overdue detection, and completed state accurately', () => {
  const base: PaketPekerjaan = {
    id: 'pkt-1',
    namaKegiatan: 'Kegiatan Pengawasan',
    subKegiatan: 'Jasa Konsultansi Perorangan',
    jenisPelaksanaan: 'Perorangan',
    nilaiAnggaran: 50000000,
    tanggalMulai: '2026-11-01',
    tenggatWaktu: '2026-11-30',
    tahapan: [
      { id: 't1', urutan: 1, nama: 'Persiapan & SPK', status: 'selesai' },
      { id: 't2', urutan: 2, nama: 'Laporan Pendahuluan', status: 'sedang_berjalan' },
      { id: 't3', urutan: 3, nama: 'Laporan Akhir & BAST', status: 'belum_mulai' },
    ],
    dibuatOlehId: 'p-ketua',
    dibuatOlehNama: 'Yuliani, ST',
    createdAt: '2026-11-01',
    updatedAt: '2026-11-01',
  };

  // 1 selesai (1.0) + 1 sedang_berjalan (0.5) / 3 = 50%
  const active = computePaketProgress(base, '2026-11-24');
  assert.equal(active.persentase, 50);
  assert.equal(active.overallStatus, 'sedang_berjalan');
  assert.equal(active.isNearDeadline, true);
  assert.equal(active.isOverdue, false);
  assert.equal(active.daysRemaining, 6);
  assert.equal(active.activeStage?.nama, 'Laporan Pendahuluan');

  // Overdue when today > tenggatWaktu
  const overdue = computePaketProgress(base, '2026-12-03');
  assert.equal(overdue.overallStatus, 'terlambat');
  assert.equal(overdue.isOverdue, true);
  assert.equal(overdue.deadlineLabel, 'Lewat 3 hari');

  // Completed when all stages are selesai
  const completed = computePaketProgress(
    {
      ...base,
      tanggalSelesai: '2026-11-28',
      tahapan: base.tahapan.map((t) => ({ ...t, status: 'selesai' })),
    },
    '2026-12-03'
  );
  assert.equal(completed.persentase, 100);
  assert.equal(completed.overallStatus, 'selesai');
  assert.equal(completed.isOverdue, false);
});

test('filterPaketPekerjaan, termin summaries, calculatePekerjaanStats, Tahun Anggaran summaries, and CSV export behave consistently', () => {
  const list: PaketPekerjaan[] = [
    {
      id: 'pkt-1',
      namaKegiatan: 'Kajian Teknis A',
      subKegiatan: 'Penyusunan Dokumen',
      pekerjaan: 'Pengawasan Pembangunan Perumahan Wilayah Barat',
      jenisPelaksanaan: 'Perorangan',
      skemaKontrak: 'Lump Sum',
      tahunAnggaran: 2025,
      nilaiAnggaran: 45000000,
      hps: 44000000,
      nilaiKontrak: 43500000,
      tanggalMulai: '2025-11-01',
      tenggatWaktu: '2025-12-10',
      skemaPembayaran: 'Sekaligus',
      statusPencairan: 'Sudah',
      tanggalPencairan: '2025-12-12',
      mekanismePencairan: 'Langsung (LS)',
      kodeRup: '51234567',
      penyedia: 'Tenaga Ahli Sipil',
      tahapan: [
        { id: '1', urutan: 1, nama: 'Persiapan & SPK', status: 'selesai' },
        { id: '2', urutan: 2, nama: 'Laporan Akhir & BAST', status: 'selesai' },
      ],
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2025-11-01',
      updatedAt: '2025-11-01',
    },
    {
      id: 'pkt-2',
      namaKegiatan: 'Perbaikan Drainase B',
      subKegiatan: 'Konsultansi Badan Usaha',
      jenisPelaksanaan: 'Badan Usaha',
      skemaKontrak: 'Pengadaan Langsung',
      tahunAnggaran: 2026,
      nilaiAnggaran: 155000000,
      nilaiKontrak: 148000000,
      tanggalMulai: '2026-11-05',
      tenggatWaktu: '2026-11-20',
      skemaPembayaran: 'Termin',
      terminPencairan: [
        { id: 'tr1', urutan: 1, nama: 'Termin 1', persentase: 40, nilaiRupiah: 59200000, status: 'Sudah', tanggalCair: '2026-11-10' },
        { id: 'tr2', urutan: 2, nama: 'Termin 2', persentase: 60, nilaiRupiah: 88800000, status: 'Belum' },
      ],
      statusPencairan: 'Belum',
      mekanismePencairan: 'Ganti Uang Persediaan (GU)',
      tahapan: [
        { id: '1', urutan: 1, nama: 'Rapat Persiapan/PCM', status: 'sedang_berjalan' },
        { id: '2', urutan: 2, nama: 'Laporan Pendahuluan', status: 'belum_mulai' },
      ],
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-11-05',
      updatedAt: '2026-11-05',
    },
  ];

  assert.deepEqual(getAvailableTahunAnggaran(list), [2026, 2025]);
  assert.equal(getPaketTahunAnggaran({ tahunAnggaran: undefined, tanggalMulai: '2024-03-15' }), 2024);

  const terminSum1 = summarizeTerminPencairan(list[0]);
  assert.equal(terminSum1.skemaPembayaran, 'Sekaligus');
  assert.equal(terminSum1.summaryLabel, 'Sudah (Sekaligus)');
  assert.equal(terminSum1.totalNilaiCair, 43500000);
  assert.equal(terminSum1.hasNominalCair, true);

  const terminSum2 = summarizeTerminPencairan(list[1]);
  assert.equal(terminSum2.skemaPembayaran, 'Termin');
  assert.equal(terminSum2.sudahCount, 1);
  assert.equal(terminSum2.totalTermin, 2);
  assert.equal(terminSum2.isPartial, true);
  assert.equal(terminSum2.totalPersenCair, 40);
  assert.equal(terminSum2.totalNilaiCair, 59200000);
  assert.equal(terminSum2.hasNominalCair, true);
  assert.equal(terminSum2.summaryLabel, 'Sebagian (1/2 Termin)');

  // Fallback calculation when termin only has persentase + paket.nilaiKontrak (no manual nilaiRupiah)
  assert.equal(resolveTerminNominal({ persentase: 25 }, 651414600), 162853650);
  const terminFallbackSum = summarizeTerminPencairan({
    skemaPembayaran: 'Termin',
    nilaiKontrak: 100000000,
    terminPencairan: [
      { id: 'a', urutan: 1, nama: 'Termin 1', persentase: 25, status: 'Sudah' },
      { id: 'b', urutan: 2, nama: 'Termin 2', persentase: 25, status: 'Sudah' },
      { id: 'c', urutan: 3, nama: 'Termin 3', persentase: 50, status: 'Belum' },
    ],
  });
  assert.equal(terminFallbackSum.sudahCount, 2);
  assert.equal(terminFallbackSum.totalPersenCair, 50);
  assert.equal(terminFallbackSum.totalNilaiCair, 50000000);
  assert.equal(terminFallbackSum.hasNominalCair, true);

  assert.equal(
    resolveStatusPencairanFromTermin('Termin', 'Sudah', list[1].terminPencairan),
    'Belum'
  );
  assert.equal(
    resolveStatusPencairanFromTermin(
      'Termin',
      'Belum',
      normalizeTerminOrder(
        (list[1].terminPencairan || []).map((t) => ({ ...t, status: 'Sudah' as const }))
      )
    ),
    'Sudah'
  );

  const ta2025 = filterPaketPekerjaan(list, { tahunAnggaran: 2025 }, '2026-11-24');
  assert.equal(ta2025.length, 1);
  assert.equal(ta2025[0].id, 'pkt-1');

  const summaries = summarizePaketByTahunAnggaran(list, '2026-11-24');
  assert.equal(summaries.length, 2);
  assert.equal(summaries[0].tahunAnggaran, 2026);
  assert.equal(summaries[0].totalAnggaran, 155000000);
  assert.equal(summaries[1].tahunAnggaran, 2025);
  assert.equal(summaries[1].persentaseRealisasiAnggaran, 97);

  const stats = calculatePekerjaanStats(list, '2026-11-24');
  assert.equal(stats.totalPaket, 2);
  assert.equal(stats.totalAnggaran, 200000000);
  assert.equal(stats.totalNilaiKontrak, 191500000);
  assert.equal(stats.anggaranSelesai, 45000000);
  assert.equal(stats.kontrakSelesai, 43500000);
  assert.equal(stats.realisasiSelesai, 43500000);
  assert.equal(stats.selesai, 1);
  assert.equal(stats.terlambat, 1);

  const filtered = filterPaketPekerjaan(
    list,
    { searchQuery: 'Drainase', status: 'terlambat' },
    '2026-11-24'
  );
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'pkt-2');

  const byPencairan = filterPaketPekerjaan(list, { statusPencairan: 'Sudah' }, '2026-11-24');
  assert.equal(byPencairan.length, 1);
  assert.equal(byPencairan[0].id, 'pkt-1');

  const bySkemaBayar = filterPaketPekerjaan(list, { skemaPembayaran: 'Termin' }, '2026-11-24');
  assert.equal(bySkemaBayar.length, 1);
  assert.equal(bySkemaBayar[0].id, 'pkt-2');

  const byRup = filterPaketPekerjaan(list, { searchQuery: '51234567' }, '2026-11-24');
  assert.equal(byRup.length, 1);
  assert.equal(byRup[0].id, 'pkt-1');

  const byPekerjaan = filterPaketPekerjaan(list, { searchQuery: 'Wilayah Barat' }, '2026-11-24');
  assert.equal(byPekerjaan.length, 1);
  assert.equal(byPekerjaan[0].id, 'pkt-1');

  const csv = buildPekerjaanCsvContent(list, '2026-11-24');
  assert.equal(csv.includes('Tahun Anggaran'), true);
  assert.equal(csv.includes('Pekerjaan'), true);
  assert.equal(csv.includes('Skema Kontrak'), true);
  assert.equal(csv.includes('Lump Sum'), true);
  assert.equal(csv.includes('Pengadaan Langsung'), true);
  assert.equal(csv.includes('Pengawasan Pembangunan Perumahan Wilayah Barat'), true);
  assert.equal(csv.includes('Kode Rekening'), true);
  assert.equal(csv.includes('Uraian Rekening'), true);
  assert.equal(csv.includes('Pagu Anggaran Rekening (Rp)'), true);
  assert.equal(csv.includes('Nilai HPS (Rp)'), true);
  assert.equal(csv.includes('44000000'), true);
  assert.equal(csv.includes('Nilai Kontrak / Realisasi (Rp)'), true);
  assert.equal(csv.includes('Skema Pembayaran'), true);
  assert.equal(csv.includes('Rincian Termin Pencairan'), true);
  assert.equal(csv.includes('Sebagian (1/2 Termin)'), true);
  assert.equal(csv.includes('Tahapan Pencairan'), true);
  assert.equal(csv.includes('Tanggal Pencairan'), true);
  assert.equal(csv.includes('12 Desember 2025'), true);
  assert.equal(csv.includes('Cair 10-11-2026'), true);
  assert.equal(resolvePaketTanggalPencairan(list[0]), '2025-12-12');
  assert.equal(resolvePaketTanggalPencairan(list[1]), '2026-11-10');
  assert.equal(csv.includes('Mekanisme Pencairan'), true);
  assert.equal(csv.includes('Langsung (LS)'), true);
  assert.equal(csv.includes('1 November 2025'), true);
  assert.equal(csv.includes('Kode RUP'), true);
  assert.equal(csv.includes('51234567'), true);
  assert.equal(csv.includes('2025'), true);
  assert.equal(csv.includes('Durasi (Hari Kalender)'), true);
  assert.equal(csv.includes('Tanggal Selesai'), true);
  assert.equal(csv.includes('Kajian Teknis A'), true);
  assert.equal(csv.includes('Badan Usaha'), true);

  assert.equal(csv.includes('Total Sudah Dibayar (Rp)'), true);
  assert.equal(csv.includes('59200000'), true);
  assert.equal(stats.totalNilaiSudahCair, 43500000 + 59200000);
  assert.equal(stats.sudahCairCount, 1);
  assert.equal(stats.belumCairCount, 1);

  const bySkema = filterPaketPekerjaan(list, { skemaKontrak: 'Pengadaan Langsung' }, '2026-11-24');
  assert.equal(bySkema.length, 1);
  assert.equal(bySkema[0].id, 'pkt-2');

  const byMekanisme = filterPaketPekerjaan(
    list,
    { mekanismePencairan: 'Ganti Uang Persediaan (GU)' },
    '2026-11-24'
  );
  assert.equal(byMekanisme.length, 1);
  assert.equal(byMekanisme[0].id, 'pkt-2');

  const listWithPic: PaketPekerjaan[] = [
    { ...list[0], picNama: 'Wahyudi, ST' },
    { ...list[1], picNama: 'Chafidz Ginanjar, ST' },
  ];
  assert.deepEqual(getAvailablePicNames(listWithPic), ['Chafidz Ginanjar, ST', 'Wahyudi, ST']);
  const byPic = filterPaketPekerjaan(listWithPic, { picNama: 'Wahyudi, ST' }, '2026-11-24');
  assert.equal(byPic.length, 1);
  assert.equal(byPic[0].id, 'pkt-1');
});

test('1 Kode Rekening = 1 Pagu Anggaran: shared across multiple activities without double-counting total Pagu', () => {
  const existingRek: RekeningAnggaran[] = [
    {
      id: 'rek-1',
      kodeRekening: '5.1.02.02.01.0029',
      uraian: 'Belanja Jasa Tenaga Ahli',
      tahunAnggaran: 2026,
      paguAnggaran: 141670000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-05',
      updatedAt: '2026-01-05',
    },
    {
      id: 'rek-2',
      kodeRekening: '5.1.02.02.01.0030',
      uraian: 'Belanja Jasa Konsultansi Pengawasan',
      tahunAnggaran: 2026,
      paguAnggaran: 80000000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-05',
      updatedAt: '2026-01-05',
    },
  ];

  // Uniqueness checks
  assert.equal(normalizeKodeRekening(' 5.1.02. 02.01.0029 '), '5.1.02.02.01.0029');
  assert.notEqual(
    validateRekeningAnggaranInput(
      {
        kodeRekening: '5.1.02.02.01.0029',
        uraian: 'Duplikat Rekening',
        tahunAnggaran: 2026,
        paguAnggaran: 50000000,
      },
      existingRek
    ),
    null
  );
  // Same Kode Rekening in DIFFERENT Tahun Anggaran IS allowed
  assert.equal(
    validateRekeningAnggaranInput(
      {
        kodeRekening: '5.1.02.02.01.0029',
        uraian: 'Belanja Jasa Tenaga Ahli',
        tahunAnggaran: 2027,
        paguAnggaran: 150000000,
      },
      existingRek
    ),
    null
  );
  // Editing the same Rekening record IS allowed
  assert.equal(
    validateRekeningAnggaranInput(
      {
        kodeRekening: '5.1.02.02.01.0029',
        uraian: 'Belanja Jasa Tenaga Ahli',
        tahunAnggaran: 2026,
        paguAnggaran: 145000000,
      },
      existingRek,
      'rek-1'
    ),
    null
  );

  // Two activities sharing rek-1 (1 Pagu = Rp 141.670.000) + 1 activity on rek-2 (Rp 80.000.000)
  const paketList: PaketPekerjaan[] = [
    {
      id: 'p-1',
      rekeningId: 'rek-1',
      kodeRekening: '5.1.02.02.01.0029',
      namaRekening: 'Belanja Jasa Tenaga Ahli',
      namaKegiatan: 'FASILITASI PENGELOLAAN KELEMBAGAAN',
      subKegiatan: 'Fasilitasi Kelembagaan Perumahan',
      pekerjaan: 'Konsultan Individual 01',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 141670000,
      nilaiKontrak: 28000000,
      tanggalMulai: '2026-08-01',
      tenggatWaktu: '2026-11-30',
      tahapan: [{ id: '1', urutan: 1, nama: 'SPK', status: 'selesai' }],
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-08-01',
      updatedAt: '2026-08-01',
    },
    {
      id: 'p-2',
      rekeningId: 'rek-1',
      kodeRekening: '5.1.02.02.01.0029',
      namaRekening: 'Belanja Jasa Tenaga Ahli',
      namaKegiatan: 'FASILITASI PENGELOLAAN KELEMBAGAAN',
      subKegiatan: 'Fasilitasi Kelembagaan Perumahan',
      pekerjaan: 'Konsultan Individual 02',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 141670000,
      nilaiKontrak: 32000000,
      tanggalMulai: '2026-08-01',
      tenggatWaktu: '2026-11-30',
      tahapan: [{ id: '1', urutan: 1, nama: 'SPK', status: 'sedang_berjalan' }],
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-08-01',
      updatedAt: '2026-08-01',
    },
    {
      id: 'p-3',
      rekeningId: 'rek-2',
      kodeRekening: '5.1.02.02.01.0030',
      namaRekening: 'Belanja Jasa Konsultansi Pengawasan',
      namaKegiatan: 'PENGAWASAN PERUMAHAN',
      subKegiatan: 'Pengawasan Teknis',
      pekerjaan: 'Supervisi Lapangan',
      jenisPelaksanaan: 'Badan Usaha',
      tahunAnggaran: 2026,
      nilaiAnggaran: 80000000,
      nilaiKontrak: 85000000, // Over budget example
      tanggalMulai: '2026-09-01',
      tenggatWaktu: '2026-12-15',
      tahapan: [{ id: '1', urutan: 1, nama: 'PCM', status: 'belum_mulai' }],
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-09-01',
      updatedAt: '2026-09-01',
    },
  ];

  // CRITICAL: Total Pagu = 141.670.000 + 80.000.000 = 221.670.000 (NOT 363.340.000!)
  const stats = calculatePekerjaanStats(paketList, '2026-10-01', existingRek);
  assert.equal(stats.totalPaket, 3);
  assert.equal(stats.jumlahRekeningUnik, 2);
  assert.equal(stats.totalAnggaran, 221670000);
  assert.equal(stats.totalNilaiKontrak, 145000000);
  assert.equal(stats.sisaPaguTotal, 221670000 - 145000000);

  // Also test Tahun Anggaran summary deduplication
  const taSummary = summarizePaketByTahunAnggaran(paketList, '2026-10-01', existingRek);
  assert.equal(taSummary.length, 1);
  assert.equal(taSummary[0].totalAnggaran, 221670000);
  assert.equal(taSummary[0].totalNilaiKontrak, 145000000);

  // Per-Kode-Rekening breakdown
  const rekSummary = summarizeRekeningAnggaran(existingRek, paketList, '2026-10-01');
  assert.equal(rekSummary.length, 2);
  assert.equal(rekSummary[0].rekening.kodeRekening, '5.1.02.02.01.0029');
  assert.equal(rekSummary[0].jumlahPaket, 2);
  assert.equal(rekSummary[0].paketSelesai, 1);
  assert.equal(rekSummary[0].totalNilaiKontrak, 60000000);
  assert.equal(rekSummary[0].sisaPagu, 141670000 - 60000000);
  assert.equal(rekSummary[0].isOverBudget, false);

  assert.equal(rekSummary[1].rekening.kodeRekening, '5.1.02.02.01.0030');
  assert.equal(rekSummary[1].jumlahPaket, 1);
  assert.equal(rekSummary[1].sisaPagu, -5000000);
  assert.equal(rekSummary[1].isOverBudget, true);

  // Resolve info & filter & CSV
  const resolved = resolvePaketPaguInfo(paketList[0], existingRek);
  assert.equal(resolved.paguAnggaran, 141670000);
  assert.equal(resolved.hasRekening, true);

  const onlyRek1 = filterPaketPekerjaan(
    paketList,
    { kodeRekening: '5.1.02.02.01.0029' },
    '2026-10-01',
    existingRek
  );
  assert.equal(onlyRek1.length, 2);

  const rekOpts = getAvailableKodeRekeningOptions(paketList, existingRek);
  assert.equal(rekOpts.length, 2);

  const csv = buildPekerjaanCsvContent(paketList, '2026-10-01', existingRek);
  assert.equal(csv.includes('5.1.02.02.01.0029'), true);
  assert.equal(csv.includes('Belanja Jasa Tenaga Ahli'), true);
});

test('Multi-year Kode Rekening governance, annual rollover preview, and strict Pagu validation', () => {
  const rekList: RekeningAnggaran[] = [
    {
      id: 'rek-2026-a',
      kodeRekening: '5.1.02.02.01.0029',
      uraian: 'Belanja Jasa Tenaga Ahli TA 2026',
      tahunAnggaran: 2026,
      paguAnggaran: 150000000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-05',
      updatedAt: '2026-01-05',
    },
    {
      id: 'rek-2026-b',
      kodeRekening: '5.1.02.02.01.0030',
      uraian: 'Belanja Konsultansi Pengawasan',
      tahunAnggaran: 2026,
      paguAnggaran: 80000000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-05',
      updatedAt: '2026-01-05',
    },
    {
      id: 'rek-2027-a',
      kodeRekening: '5.1.02.02.01.0029',
      uraian: 'Belanja Jasa Tenaga Ahli TA 2027',
      tahunAnggaran: 2027,
      paguAnggaran: 200000000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2027-01-05',
      updatedAt: '2027-01-05',
    },
  ];

  // Year list combines both paketList and rekeningList
  assert.deepEqual(getAvailableTahunAnggaran([], rekList), [2027, 2026]);
  assert.equal(filterRekeningByTahun(rekList, 2026).length, 2);
  assert.equal(filterRekeningByTahun(rekList, 2027).length, 1);

  // Scoped Kode Rekening options preserve year-specific uraian & pagu
  const opt2027 = getAvailableKodeRekeningOptions([], rekList, 2027);
  assert.equal(opt2027.length, 1);
  assert.equal(opt2027[0].uraian, 'Belanja Jasa Tenaga Ahli TA 2027');
  assert.equal(opt2027[0].paguAnggaran, 200000000);

  // Rollover 2026 -> 2027 skips 5.1.02.02.01.0029 (already exists in 2027) and prepares 0030
  const previewCopy = buildRolloverRekeningPreview(rekList, 2026, 2027, true);
  assert.equal(previewCopy.sourceCount, 2);
  assert.equal(previewCopy.skippedExistingCount, 1);
  assert.equal(previewCopy.candidates.length, 1);
  assert.equal(previewCopy.candidates[0].kodeRekening, '5.1.02.02.01.0030');
  assert.equal(previewCopy.candidates[0].tahunAnggaran, 2027);
  assert.equal(previewCopy.candidates[0].paguAnggaran, 80000000);

  // Rollover with reset Pagu = 0 to TA 2028
  const previewZero = buildRolloverRekeningPreview(rekList, 2026, 2028, false);
  assert.equal(previewZero.candidates.length, 2);
  assert.equal(previewZero.skippedExistingCount, 0);
  assert.equal(previewZero.candidates[0].paguAnggaran, 0);
  assert.equal(previewZero.candidates[0].sourcePaguAnggaran, 150000000);

  // Same year yields empty preview
  const sameYear = buildRolloverRekeningPreview(rekList, 2026, 2026, true);
  assert.equal(sameYear.candidates.length, 0);

  // Same kodeRekening across TA 2026 and TA 2027 counts as 2 distinct annual pagus (150jt + 200jt = 350jt)
  const crossYearPackets: PaketPekerjaan[] = [
    {
      id: 'pk-26',
      rekeningId: 'rek-2026-a',
      kodeRekening: '5.1.02.02.01.0029',
      namaRekening: 'Belanja Jasa Tenaga Ahli TA 2026',
      namaKegiatan: 'Keg 2026',
      subKegiatan: 'Sub 2026',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 150000000,
      nilaiKontrak: 50000000,
      tanggalMulai: '2026-03-01',
      tenggatWaktu: '2026-06-01',
      tahapan: [{ id: 't1', urutan: 1, nama: 'SPK', status: 'selesai' }],
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-03-01',
      updatedAt: '2026-03-01',
    },
    {
      id: 'pk-27',
      rekeningId: 'rek-2027-a',
      kodeRekening: '5.1.02.02.01.0029',
      namaRekening: 'Belanja Jasa Tenaga Ahli TA 2027',
      namaKegiatan: 'Keg 2027',
      subKegiatan: 'Sub 2027',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2027,
      nilaiAnggaran: 200000000,
      nilaiKontrak: 75000000,
      tanggalMulai: '2027-03-01',
      tenggatWaktu: '2027-06-01',
      tahapan: [{ id: 't1', urutan: 1, nama: 'SPK', status: 'sedang_berjalan' }],
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2027-03-01',
      updatedAt: '2027-03-01',
    },
  ];
  const combinedStats = calculatePekerjaanStats(crossYearPackets, '2026-10-01', rekList);
  assert.equal(combinedStats.totalAnggaran, 350000000);
  assert.equal(combinedStats.jumlahRekeningUnik, 2);

  // Strict Pagu-Kode Rekening validation invariants
  const baseValid = {
    namaKegiatan: 'Keg Uji',
    subKegiatan: 'Sub Uji',
    jenisPelaksanaan: 'Perorangan' as JenisPelaksanaan,
    tanggalMulai: '2026-05-01',
    durasiHariKerja: 30,
    tenggatWaktu: '2026-05-30',
    tahapan: buildTemplateTahapan('Perorangan'),
  };

  assert.equal(
    validatePaketPekerjaanInput({
      ...baseValid,
      requireRekening: true,
      rekeningId: '',
      tahunAnggaran: 2026,
      nilaiAnggaran: 0,
    }),
    'Kode Rekening wajib dipilih atau dibuat baru agar Pagu Anggaran sesuai dengan master Kode Rekening pada Tahun Anggaran tersebut.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      ...baseValid,
      requireRekening: true,
      rekeningId: rekList[0].id,
      matchedRekening: rekList[0],
      tahunAnggaran: 2026,
      nilaiAnggaran: 1000000, // Mismatch vs 150.000.000
    }),
    'Pagu Anggaran paket harus sesuai dengan Pagu Anggaran pada Kode Rekening terpilih.'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      ...baseValid,
      requireRekening: true,
      rekeningId: rekList[0].id,
      matchedRekening: rekList[0],
      tahunAnggaran: 2027, // Mismatch vs TA 2026
      nilaiAnggaran: 150000000,
    }),
    'Tahun Anggaran paket (2027) harus sama dengan Tahun Anggaran Kode Rekening (2026).'
  );

  assert.equal(
    validatePaketPekerjaanInput({
      ...baseValid,
      requireRekening: true,
      rekeningId: rekList[0].id,
      matchedRekening: rekList[0],
      tahunAnggaran: 2026,
      nilaiAnggaran: 150000000,
    }),
    null
  );
});

test('Belanja Makanan dan Minuman: SIPD detection, Perpres 33/2020 SHS & At Cost calculations, validation, search, and CSV', () => {
  // 1. Kode Rekening detection (standard SIPD 2-digit and Pemda 3-5 digit variants)
  assert.equal(isKodeRekeningMakananMinuman('5.1.02.01.01.0052', 'Belanja Makanan dan Minuman Rapat'), true);
  assert.equal(isKodeRekeningMakananMinuman('5.1.02.01.001.00052', 'Belanja Makanan dan Minuman Rapat Full Day'), true);
  assert.equal(isKodeRekeningMakananMinuman('5.1.02.01.01.0058', 'Belanja Makanan dan Minuman Aktivitas Lapangan'), true);
  assert.equal(isKodeRekeningMakananMinuman('5.1.02.02.001.00029', 'Belanja Jasa Tenaga Ahli'), false);
  assert.equal(isKodeRekeningMakananMinuman('5.1.02.01.01.0024', 'Belanja Alat Tulis Kantor'), false);

  // 2. Text keyword detection
  assert.equal(isTextMakananMinuman('Konsumsi Rapat Koordinasi Perumahan'), true);
  assert.equal(isTextMakananMinuman('Pengadaan Makanan dan Minuman Sosialisasi'), true);
  assert.equal(isTextMakananMinuman('Pengadaan Konsultan Pengawas'), false);

  // Explicit opt-out overrides automatic keyword match
  assert.equal(
    isPaketMakananMinuman({
      isMakananMinuman: false,
      kodeRekening: '5.1.02.01.001.00052',
      namaRekening: 'Belanja Makanan dan Minuman Rapat',
      namaKegiatan: 'Rapat Koordinasi',
      subKegiatan: 'Makan Minum',
    }),
    false
  );

  // 3. Perpres 33/2020 & At Cost calculations (compliant vs exceeding SHS)
  const hemat = summarizeMakananMinuman({
    isMakananMinuman: true,
    jumlahPax: 100,
    hargaPerPax: 45000,
    hargaRealisasi: 4250000,
    kodeRekening: '5.1.02.01.001.00052',
    namaRekening: 'Belanja Makanan dan Minuman Rapat',
    namaKegiatan: 'Rapat Koordinasi',
    subKegiatan: 'Rapat Bidang',
  });
  assert.equal(hemat.isActive, true);
  assert.equal(hemat.estimasiTotal, 4500000);
  assert.equal(hemat.realisasiPerPax, 42500);
  assert.equal(hemat.selisihEstimasi, 250000);
  assert.equal(hemat.melebihiEstimasi, false);
  assert.equal(hemat.melebihiHargaPerPax, false);
  assert.equal(hemat.efisiensiPersen, 6);

  const overShs = summarizeMakananMinuman({
    isMakananMinuman: true,
    jumlahPax: 50,
    hargaPerPax: 40000,
    hargaRealisasi: 2250000,
    kodeRekening: '5.1.02.01.01.0052',
    namaRekening: 'Belanja Makanan dan Minuman Rapat',
    namaKegiatan: 'Rapat Teknis',
    subKegiatan: 'Rapat Internal',
  });
  assert.equal(overShs.estimasiTotal, 2000000);
  assert.equal(overShs.realisasiPerPax, 45000);
  assert.equal(overShs.selisihEstimasi, -250000);
  assert.equal(overShs.melebihiEstimasi, true);
  assert.equal(overShs.melebihiHargaPerPax, true);

  // 4. Validation when Mamin is active
  const validStages = buildTemplateTahapan('Badan Usaha');
  const maminBase = {
    namaKegiatan: 'Rapat Koordinasi',
    subKegiatan: 'Belanja Makanan & Minuman',
    jenisPelaksanaan: 'Badan Usaha' as JenisPelaksanaan,
    nilaiAnggaran: 25000000,
    tanggalMulai: '2026-11-01',
    durasiHariKerja: 5,
    tenggatWaktu: '2026-11-05',
    tahapan: validStages,
    isMakananMinuman: true,
  };

  assert.equal(
    validatePaketPekerjaanInput({ ...maminBase, jumlahPax: 0, hargaPerPax: 45000 }),
    'Jumlah Pax untuk belanja makanan dan minuman wajib diisi minimal 1 pax.'
  );
  assert.equal(
    validatePaketPekerjaanInput({ ...maminBase, jumlahPax: 100, hargaPerPax: undefined }),
    'Harga / Pax (SHS) untuk belanja makanan dan minuman wajib diisi (minimal Rp 0).'
  );
  assert.equal(
    validatePaketPekerjaanInput({ ...maminBase, jumlahPax: 100, hargaPerPax: 45000, hargaRealisasi: -10 }),
    'Harga Realisasi (At Cost) harus bernilai Rp 0 atau lebih.'
  );
  assert.equal(
    validatePaketPekerjaanInput({ ...maminBase, jumlahPax: 100, hargaPerPax: 45000, hargaRealisasi: 4250000 }),
    null
  );

  // 5. Filter & CSV output include Mamin breakdown
  const maminPaket: PaketPekerjaan = {
    id: 'pkt-mamin-1',
    rekeningId: 'rek-mamin',
    kodeRekening: '5.1.02.01.001.00052',
    namaRekening: 'Belanja Makanan dan Minuman Rapat Full Day',
    namaKegiatan: 'Sosialisasi Program Wasdal',
    subKegiatan: 'Pelaksanaan Rapat & Koordinasi',
    pekerjaan: 'Pengadaan Konsumsi Peserta Rapat',
    jenisPelaksanaan: 'Badan Usaha',
    skemaKontrak: 'Pengadaan Langsung',
    tahunAnggaran: 2026,
    nilaiAnggaran: 245000000,
    nilaiKontrak: 4250000,
    isMakananMinuman: true,
    jumlahPax: 100,
    hargaPerPax: 45000,
    hargaRealisasi: 4250000,
    tanggalMulai: '2026-11-10',
    tenggatWaktu: '2026-11-12',
    tahapan: validStages,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-11-10',
    updatedAt: '2026-11-10',
  };

  assert.equal(
    filterPaketPekerjaan([maminPaket], { searchQuery: '100 pax' }, '2026-11-10').length,
    1
  );
  assert.equal(
    filterPaketPekerjaan([maminPaket], { searchQuery: 'mamin' }, '2026-11-10').length,
    1
  );

  const csv = buildPekerjaanCsvContent([maminPaket], '2026-11-10');
  assert.equal(csv.includes('Kategori Makanan & Minuman'), true);
  assert.equal(csv.includes('Jumlah Pax'), true);
  assert.equal(csv.includes('Harga / Pax SHS (Rp)'), true);
  assert.equal(csv.includes('Estimasi Mamin (Rp)'), true);
  assert.equal(csv.includes('Harga Realisasi Mamin At Cost (Rp)'), true);
  assert.equal(csv.includes('4500000'), true);
  assert.equal(csv.includes('4250000'), true);
});

test('Kelola Kode Rekening Makanan dan Minuman: 1 Rekening = 1 Pagu & 1 Kuota Pax per Tahun Anggaran + Rollover', () => {
  const maminRek2026: RekeningAnggaran = {
    id: 'rek-mamin-2026',
    kodeRekening: '5.1.02.01.001.00052',
    uraian: 'Belanja Makanan dan Minuman Rapat Full Day',
    tahunAnggaran: 2026,
    paguAnggaran: 245000000,
    isMakananMinuman: true,
    jumlahPax: 4900,
    hargaPerPax: 50000,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-01-10',
    updatedAt: '2026-01-10',
  };

  assert.equal(isRekeningMakananMinuman(maminRek2026), true);
  assert.equal(
    isRekeningMakananMinuman({
      kodeRekening: '5.1.02.02.01.0029',
      uraian: 'Belanja Jasa Konsultansi',
      isMakananMinuman: undefined,
    }),
    false
  );

  // Validation enforces >= 1 pax when Mamin rekening flag is active
  assert.equal(
    validateRekeningAnggaranInput(
      {
        kodeRekening: '5.1.02.01.01.0053',
        uraian: 'Belanja Makanan dan Minuman Jamuan Tamu',
        tahunAnggaran: 2026,
        paguAnggaran: 50000000,
        isMakananMinuman: true,
        jumlahPax: 0,
        hargaPerPax: 50000,
      },
      [maminRek2026]
    ),
    'Kuota Jumlah Pax untuk rekening makanan dan minuman wajib diisi minimal 1 pax.'
  );
  assert.equal(
    validateRekeningAnggaranInput(
      {
        kodeRekening: '5.1.02.01.01.0053',
        uraian: 'Belanja Makanan dan Minuman Jamuan Tamu',
        tahunAnggaran: 2026,
        paguAnggaran: 50000000,
        isMakananMinuman: true,
        jumlahPax: 1000,
        hargaPerPax: 50000,
      },
      [maminRek2026]
    ),
    null
  );

  const stages = buildTemplateTahapan('Badan Usaha');
  const kegiatan1: PaketPekerjaan = {
    id: 'pkt-m1',
    rekeningId: maminRek2026.id,
    kodeRekening: maminRek2026.kodeRekening,
    namaRekening: maminRek2026.uraian,
    namaKegiatan: 'Fasilitasi Perumahan',
    subKegiatan: 'Rapat Koordinasi Triwulan I',
    jenisPelaksanaan: 'Badan Usaha',
    tahunAnggaran: 2026,
    nilaiAnggaran: 245000000,
    nilaiKontrak: 4800000,
    isMakananMinuman: true,
    jumlahPax: 100,
    hargaPerPax: 50000,
    hargaRealisasi: 4800000,
    tanggalMulai: '2026-03-01',
    tenggatWaktu: '2026-03-05',
    tahapan: stages,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-03-01',
    updatedAt: '2026-03-01',
  };
  const kegiatan2: PaketPekerjaan = {
    ...kegiatan1,
    id: 'pkt-m2',
    subKegiatan: 'Rapat Koordinasi Triwulan II',
    jumlahPax: 150,
    nilaiKontrak: 7200000,
    hargaRealisasi: 7200000,
  };

  // Multi-kegiatan share the exact same 1x Pagu & 1x Kuota Pax without double-counting
  const [summary] = summarizeRekeningAnggaran([maminRek2026], [kegiatan1, kegiatan2], '2026-04-01');
  assert.equal(summary.isMakananMinuman, true);
  assert.equal(summary.jumlahPaket, 2);
  assert.equal(summary.kuotaPax, 4900);
  assert.equal(summary.totalPaxTerpakai, 250);
  assert.equal(summary.sisaPax, 4650);
  assert.equal(summary.isOverPax, false);
  assert.equal(summary.totalNilaiKontrak, 12000000);
  assert.equal(summary.sisaPagu, 233000000);
  assert.equal(summary.totalHargaRealisasiMamin, 12000000);

  const overallStats = calculatePekerjaanStats([kegiatan1, kegiatan2], '2026-04-01', [maminRek2026]);
  assert.equal(overallStats.totalAnggaran, 245000000);
  assert.equal(overallStats.jumlahRekeningUnik, 1);

  // Over-pax detection when total pax exceeds Kuota Pax
  const kegiatan3: PaketPekerjaan = {
    ...kegiatan1,
    id: 'pkt-m3',
    jumlahPax: 4700,
    nilaiKontrak: 235000000,
  };
  const [overSummary] = summarizeRekeningAnggaran(
    [maminRek2026],
    [kegiatan1, kegiatan2, kegiatan3],
    '2026-04-01'
  );
  assert.equal(overSummary.totalPaxTerpakai, 4950);
  assert.equal(overSummary.sisaPax, -50);
  assert.equal(overSummary.isOverPax, true);

  // Rollover TA 2026 -> TA 2027 carries Mamin kuota pax & harga/pax SHS
  const rollover = buildRolloverRekeningPreview([maminRek2026], 2026, 2027, true);
  assert.equal(rollover.candidates.length, 1);
  assert.equal(rollover.candidates[0].isMakananMinuman, true);
  assert.equal(rollover.candidates[0].jumlahPax, 4900);
  assert.equal(rollover.candidates[0].hargaPerPax, 50000);
  assert.equal(rollover.candidates[0].paguAnggaran, 245000000);
});

test('Multi-row DPA Makanan & Minuman (Full Day Golongan F / Nasi Dus / SNACK): validation, shared per-item quota, SHS check, search/CSV, and rollover', () => {
  assert.equal(MAX_MAMIN_RINCIAN, 30);
  assert.equal(SATUAN_MAMIN_PRESETS.includes('Orang'), true);
  assert.equal(SATUAN_MAMIN_PRESETS.includes('Dus'), true);

  const dpaItems = normalizeMaminRincian([
    {
      id: 'item-fullday',
      uraian: 'Full Day Golongan F',
      spesifikasi: 'Biaya Full Day Golongan F',
      volume: 150,
      satuan: 'Orang',
      hargaSatuan: 120000,
    },
    {
      id: 'item-nasidus',
      uraian: 'Nasi Dus',
      spesifikasi: 'Keperluan Makanan dan Minuman',
      volume: 350,
      satuan: 'Dus',
      hargaSatuan: 45000,
    },
    {
      id: 'item-snack',
      uraian: 'SNACK',
      spesifikasi: 'Keperluan Makanan dan Minuman',
      volume: 500,
      satuan: 'Dus',
      hargaSatuan: 20000,
    },
  ]);

  const totals = computeRekeningMaminTotals(dpaItems);
  assert.equal(totals.itemCount, 3);
  assert.equal(totals.totalVolume, 1000);
  assert.equal(
    totals.summaryLabel,
    '150 Orang · 350 Dus (@ Rp\u00a045.000) · 500 Dus (@ Rp\u00a020.000)'
  );
  assert.equal(totals.bySatuan.length, 3);
  assert.equal(totals.hasPricedItem, true);
  // 150*120000 + 350*45000 + 500*20000 = 18.000.000 + 15.750.000 + 10.000.000 = 43.750.000
  assert.equal(totals.estimasiPagu, 43750000);

  // Item dengan satuan sama (Dus) dan harga berbeda tidak boleh dijumlahkan, sedangkan harga sama boleh digabung
  const samePriceDus = computeRekeningMaminTotals([
    { uraian: 'Nasi Dus A', volume: 100, satuan: 'Dus', hargaSatuan: 45000 },
    { uraian: 'Nasi Dus B', volume: 50, satuan: 'Dus', hargaSatuan: 45000 },
    { uraian: 'SNACK', volume: 200, satuan: 'Dus', hargaSatuan: 21000 },
  ]);
  assert.equal(samePriceDus.bySatuan.length, 2);
  assert.equal(
    samePriceDus.summaryLabel,
    '150 Dus (@ Rp\u00a045.000) · 200 Dus (@ Rp\u00a021.000)'
  );

  // Validation rejects blank uraian / volume < 1 / blank satuan in Rekening rows
  assert.equal(
    validateRekeningAnggaranInput(
      {
        kodeRekening: '5.1.02.01.01.0052',
        uraian: 'Belanja Makanan dan Minuman Rapat',
        tahunAnggaran: 2026,
        paguAnggaran: 43750000,
        isMakananMinuman: true,
        maminRincian: [{ id: 'x1', uraian: '   ', volume: 10, satuan: 'Orang' }],
      },
      []
    ),
    'Baris Mamin #1: Uraian komponen makanan & minuman wajib diisi.'
  );
  assert.equal(
    validateRekeningAnggaranInput(
      {
        kodeRekening: '5.1.02.01.01.0052',
        uraian: 'Belanja Makanan dan Minuman Rapat',
        tahunAnggaran: 2026,
        paguAnggaran: 43750000,
        isMakananMinuman: true,
        maminRincian: [{ id: 'x1', uraian: 'Nasi Dus', volume: 0, satuan: 'Dus' }],
      },
      []
    ),
    'Baris Mamin #1 (Nasi Dus): Volume kuota wajib diisi minimal 1 Dus.'
  );
  assert.equal(
    validateRekeningAnggaranInput(
      {
        kodeRekening: '5.1.02.01.01.0052',
        uraian: 'Belanja Makanan dan Minuman Rapat',
        tahunAnggaran: 2026,
        paguAnggaran: 43750000,
        isMakananMinuman: true,
        maminRincian: dpaItems,
      },
      []
    ),
    null
  );

  const rekMaminDpa: RekeningAnggaran = {
    id: 'rek-dpa-mamin',
    kodeRekening: '5.1.02.01.01.0052',
    uraian: 'Belanja Makanan dan Minuman Rapat',
    tahunAnggaran: 2026,
    paguAnggaran: 43750000,
    isMakananMinuman: true,
    jumlahPax: 1000,
    maminRincian: dpaItems,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-01-10',
    updatedAt: '2026-01-10',
  };

  // Validate per-item paket usage
  const stages = buildTemplateTahapan('Badan Usaha');
  assert.equal(
    validatePaketPekerjaanInput({
      namaKegiatan: 'Rapat Koordinasi',
      subKegiatan: 'Makan Minum',
      jenisPelaksanaan: 'Badan Usaha',
      tahunAnggaran: 2026,
      nilaiAnggaran: 43750000,
      tanggalMulai: '2026-03-01',
      durasiHariKerja: 2,
      tenggatWaktu: '2026-03-02',
      tahapan: stages,
      isMakananMinuman: true,
      maminPemakaian: [
        {
          id: 'pm-err',
          rekeningRincianId: 'item-nasidus',
          uraian: 'Nasi Dus',
          volume: 0,
          satuan: 'Dus',
        },
      ],
    }),
    'Item Mamin #1 (Nasi Dus): Volume pemakaian wajib diisi minimal 1 Dus.'
  );

  const keg1: PaketPekerjaan = {
    id: 'pkt-dpa-1',
    rekeningId: rekMaminDpa.id,
    kodeRekening: rekMaminDpa.kodeRekening,
    namaRekening: rekMaminDpa.uraian,
    namaKegiatan: 'Fasilitasi Perumahan',
    subKegiatan: 'Rapat Full Day Pertelaan',
    jenisPelaksanaan: 'Badan Usaha',
    tahunAnggaran: 2026,
    nilaiAnggaran: 43750000,
    nilaiKontrak: 10900000,
    isMakananMinuman: true,
    maminPemakaian: normalizeMaminPemakaian([
      {
        id: 'pm-1a',
        rekeningRincianId: 'item-fullday',
        uraian: 'Full Day Golongan F',
        spesifikasi: 'Biaya Full Day Golongan F',
        volume: 50,
        satuan: 'Orang',
        hargaSatuan: 120000,
        hargaRealisasi: 116000, // 50 * 116.000 = 5.800.000
      },
      {
        id: 'pm-1b',
        rekeningRincianId: 'item-nasidus',
        uraian: 'Nasi Dus',
        spesifikasi: 'Keperluan Makanan dan Minuman',
        volume: 80,
        satuan: 'Dus',
        hargaSatuan: 45000,
        hargaRealisasi: 42500, // 80 * 42.500 = 3.400.000
      },
      {
        id: 'pm-1c',
        rekeningRincianId: 'item-snack',
        uraian: 'SNACK',
        spesifikasi: 'Keperluan Makanan dan Minuman',
        volume: 100,
        satuan: 'Dus',
        hargaSatuan: 20000,
        hargaRealisasi: 17000, // 100 * 17.000 = 1.700.000
      },
    ]),
    tanggalMulai: '2026-03-01',
    tenggatWaktu: '2026-03-02',
    tahapan: stages,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-03-01',
    updatedAt: '2026-03-01',
  };

  const keg2: PaketPekerjaan = {
    ...keg1,
    id: 'pkt-dpa-2',
    subKegiatan: 'Rapat Teknis Rusunawa',
    nilaiKontrak: 4950000,
    maminPemakaian: normalizeMaminPemakaian([
      {
        id: 'pm-2a',
        rekeningRincianId: 'item-nasidus',
        uraian: 'Nasi Dus',
        spesifikasi: 'Keperluan Makanan dan Minuman',
        volume: 60,
        satuan: 'Dus',
        hargaSatuan: 45000,
        hargaRealisasi: 47500, // Exceeds 45.000 SHS! 60 * 47.500 = 2.850.000
      },
      {
        id: 'pm-2b',
        rekeningRincianId: 'item-snack',
        uraian: 'SNACK',
        spesifikasi: 'Keperluan Makanan dan Minuman',
        volume: 120,
        satuan: 'Dus',
        hargaSatuan: 20000,
        hargaRealisasi: 17500, // 120 * 17.500 = 2.100.000
      },
    ]),
  };

  // Multi-row Mamin summary per activity
  const sumKeg1 = summarizeMakananMinuman(keg1);
  assert.equal(sumKeg1.isActive, true);
  assert.equal(sumKeg1.rincianItems.length, 3);
  assert.equal(
    sumKeg1.satuanSummary,
    '50 Orang · 80 Dus (@ Rp\u00a045.000) · 100 Dus (@ Rp\u00a020.000)'
  );
  // 50*120k + 80*45k + 100*20k = 6.000.000 + 3.600.000 + 2.000.000 = 11.600.000
  assert.equal(sumKeg1.estimasiTotal, 11600000);
  // 5.800.000 + 3.400.000 + 1.700.000 = 10.900.000
  assert.equal(sumKeg1.hargaRealisasi, 10900000);
  assert.equal(sumKeg1.melebihiEstimasi, false);
  assert.equal(sumKeg1.hasExceedingItemShs, false);

  const sumKeg2 = summarizeMakananMinuman(keg2);
  assert.equal(sumKeg2.hasExceedingItemShs, true);
  assert.equal(sumKeg2.melebihiHargaPerPax, true);

  // Shared per-item quota accounting across keg1 & keg2 without double-counting Pagu
  const [rekSum] = summarizeRekeningAnggaran([rekMaminDpa], [keg1, keg2], '2026-04-01');
  assert.equal(rekSum.jumlahPaket, 2);
  assert.equal(rekSum.totalPaxTerpakai, 410);
  assert.equal(rekSum.sisaPax, 590);
  assert.equal(rekSum.isOverPax, false);
  assert.equal(rekSum.rincianUsage.length, 3);
  assert.equal(rekSum.rincianUsage[0].item.uraian, 'Full Day Golongan F');
  assert.equal(rekSum.rincianUsage[0].terpakai, 50);
  assert.equal(rekSum.rincianUsage[0].sisa, 100);
  assert.equal(rekSum.rincianUsage[1].item.uraian, 'Nasi Dus');
  assert.equal(rekSum.rincianUsage[1].terpakai, 140);
  assert.equal(rekSum.rincianUsage[1].sisa, 210);
  assert.equal(rekSum.rincianUsage[2].item.uraian, 'SNACK');
  assert.equal(rekSum.rincianUsage[2].terpakai, 220);
  assert.equal(rekSum.rincianUsage[2].sisa, 280);
  assert.equal(rekSum.totalHargaRealisasiMamin, 10900000 + 4950000);

  const stats = calculatePekerjaanStats([keg1, keg2], '2026-04-01', [rekMaminDpa]);
  assert.equal(stats.totalAnggaran, 43750000);
  assert.equal(stats.jumlahRekeningUnik, 1);

  // Over-quota on ONE specific component triggers isOverPax even if aggregate volume < 1000!
  const kegOverFullDay: PaketPekerjaan = {
    ...keg1,
    id: 'pkt-dpa-over',
    maminPemakaian: [
      {
        id: 'pm-over',
        rekeningRincianId: 'item-fullday',
        uraian: 'Full Day Golongan F',
        volume: 110, // 50 + 110 = 160 > 150 Orang quota! (total overall volume 520 < 1000)
        satuan: 'Orang',
      },
    ],
  };
  const [rekOverItem] = summarizeRekeningAnggaran(
    [rekMaminDpa],
    [keg1, keg2, kegOverFullDay],
    '2026-04-01'
  );
  assert.equal(rekOverItem.totalPaxTerpakai, 520);
  assert.equal(rekOverItem.rincianUsage[0].terpakai, 160);
  assert.equal(rekOverItem.rincianUsage[0].sisa, -10);
  assert.equal(rekOverItem.rincianUsage[0].isOverQuota, true);
  assert.equal(rekOverItem.isOverPax, true);

  // Filter search matches item uraian, spesifikasi, and "50 orang", and CSV exports 'Rincian Item Mamin'
  assert.equal(
    filterPaketPekerjaan([keg1, keg2], { searchQuery: 'Full Day Golongan F' }, '2026-04-01', [rekMaminDpa]).length,
    1
  );
  assert.equal(
    filterPaketPekerjaan([keg1, keg2], { searchQuery: '50 orang' }, '2026-04-01', [rekMaminDpa]).length,
    1
  );
  const csv = buildPekerjaanCsvContent([keg1], '2026-04-01', [rekMaminDpa]);
  assert.equal(csv.includes('Rincian Item Mamin'), true);
  assert.equal(csv.includes('Full Day Golongan F: 50 Orang'), true);
  assert.equal(csv.includes('Nasi Dus: 80 Dus'), true);
  assert.equal(csv.includes('SNACK: 100 Dus'), true);

  // Rollover TA 2026 -> TA 2027 clones maminRincian with fresh IDs
  const rolloverDpa = buildRolloverRekeningPreview([rekMaminDpa], 2026, 2027, true);
  assert.equal(rolloverDpa.candidates.length, 1);
  assert.equal(rolloverDpa.candidates[0].maminRincian?.length, 3);
  assert.notEqual(rolloverDpa.candidates[0].maminRincian?.[0].id, 'item-fullday');
  assert.equal(rolloverDpa.candidates[0].maminRincian?.[0].uraian, 'Full Day Golongan F');
  assert.equal(rolloverDpa.candidates[0].maminRincian?.[1].volume, 350);
  assert.equal(rolloverDpa.candidates[0].maminRincian?.[2].satuan, 'Dus');

  assert.equal(typeof createMaminRincianId(1), 'string');
});

test('Pengelompokan Rekap Kode Rekening per Sub Kegiatan, resolusi otomatis 0-keg via prefix, dan rollover subKegiatan', () => {
  assert.equal(extractSubKegiatanPrefix('1.04.02.2.05.0001 5.1.02.02.001.00029'), '1.04.02.2.05.0001');
  assert.equal(extractSubKegiatanPrefix('1.04.02.2.06.0003 5.2.02.01.001.00024'), '1.04.02.2.06.0003');
  assert.equal(extractSubKegiatanPrefix('5.1.02.02.01.0029'), '');

  const rekList: RekeningAnggaran[] = [
    {
      id: 'rk-05-ahli',
      kodeRekening: '1.04.02.2.05.0001 5.1.02.02.001.00029',
      uraian: 'Belanja Jasa Tenaga Ahli',
      tahunAnggaran: 2026,
      paguAnggaran: 883910625,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-05',
      updatedAt: '2026-01-05',
    },
    {
      id: 'rk-05-mamin',
      kodeRekening: '1.04.02.2.05.0001 5.1.02.01.001.00052',
      uraian: 'Belanja Makanan dan Minuman Rapat Full Day',
      subKegiatan: 'Fasilitasi Pengelolaan Kelembagaan Rumah Susun',
      tahunAnggaran: 2026,
      paguAnggaran: 93600000,
      isMakananMinuman: true,
      jumlahPax: 360,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-05',
      updatedAt: '2026-01-05',
    },
    {
      id: 'rk-06-pengawasan',
      kodeRekening: '1.04.02.2.06.0003 5.1.02.02.008.00019',
      uraian: 'Belanja Jasa Konsultansi Pengawasan Rekayasa',
      tahunAnggaran: 2026,
      paguAnggaran: 369188320,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-05',
      updatedAt: '2026-01-05',
    },
    {
      id: 'rk-06-atk-0keg',
      kodeRekening: '1.04.02.2.06.0003 5.2.02.01.001.00024',
      uraian: 'Belanja Alat/Bahan untuk Kegiatan Kantor',
      tahunAnggaran: 2026,
      paguAnggaran: 23310000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-05',
      updatedAt: '2026-01-05',
    },
    {
      id: 'rk-unassigned',
      kodeRekening: '5.1.02.02.01.0099',
      uraian: 'Belanja Lainnya Tanpa Sub Kegiatan',
      tahunAnggaran: 2026,
      paguAnggaran: 15000000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-05',
      updatedAt: '2026-01-05',
    },
  ];

  const stages = buildTemplateTahapan('Badan Usaha');
  const packets: PaketPekerjaan[] = [
    {
      id: 'pk-1',
      rekeningId: 'rk-05-ahli',
      kodeRekening: '1.04.02.2.05.0001 5.1.02.02.001.00029',
      namaRekening: 'Belanja Jasa Tenaga Ahli',
      namaKegiatan: 'Keg A',
      subKegiatan: 'Fasilitasi Pengelolaan Kelembagaan Rumah Susun',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 883910625,
      nilaiKontrak: 100000000,
      tanggalMulai: '2026-02-01',
      tenggatWaktu: '2026-04-01',
      tahapan: stages,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-02-01',
      updatedAt: '2026-02-01',
    },
    {
      id: 'pk-2',
      rekeningId: 'rk-06-pengawasan',
      kodeRekening: '1.04.02.2.06.0003 5.1.02.02.008.00019',
      namaRekening: 'Belanja Jasa Konsultansi Pengawasan Rekayasa',
      namaKegiatan: 'Keg B',
      subKegiatan: 'Pengumpulan Data Kepemilikan Bangunan Gedung',
      jenisPelaksanaan: 'Badan Usaha',
      tahunAnggaran: 2026,
      nilaiAnggaran: 369188320,
      nilaiKontrak: 200000000,
      tanggalMulai: '2026-02-01',
      tenggatWaktu: '2026-04-01',
      tahapan: stages,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-02-01',
      updatedAt: '2026-02-01',
    },
  ];

  const summaries = summarizeRekeningAnggaran(rekList, packets, '2026-03-01');
  const atk0Keg = summaries.find((s) => s.rekening.id === 'rk-06-atk-0keg')!;
  assert.equal(atk0Keg.jumlahPaket, 0);
  assert.equal(atk0Keg.subKegiatanPrefix, '1.04.02.2.06.0003');
  // 0 keg rekening automatically resolves Sub Kegiatan from sibling packet sharing prefix 1.04.02.2.06.0003!
  assert.equal(atk0Keg.subKegiatanLabel, 'Pengumpulan Data Kepemilikan Bangunan Gedung');

  const groups = groupRekeningSummariesBySubKegiatan(summaries);
  assert.equal(groups.length, 3);
  assert.equal(groups[0].colorIndex, 0);
  assert.equal(groups[1].colorIndex, 1);
  assert.equal(groups[2].colorIndex, 2);

  // Sorted by prefix: 1.04.02.2.05.0001 -> 1.04.02.2.06.0003 -> __unassigned__ last
  assert.equal(groups[0].subKegiatan, 'Fasilitasi Pengelolaan Kelembagaan Rumah Susun');
  assert.equal(groups[0].items.length, 2);
  assert.equal(groups[0].totalPagu, 883910625 + 93600000);
  assert.equal(groups[0].totalKontrak, 100000000);
  assert.equal(groups[0].totalKegiatan, 1);

  assert.equal(groups[1].subKegiatan, 'Pengumpulan Data Kepemilikan Bangunan Gedung');
  assert.equal(groups[1].items.length, 2); // Both pengawasan and 0-keg ATK are grouped together!
  assert.equal(groups[1].totalPagu, 369188320 + 23310000);

  assert.equal(groups[2].groupKey, '__unassigned__');
  assert.equal(groups[2].subKegiatan, 'Belum Ada Sub Kegiatan');

  // Validation maxLength on subKegiatan
  assert.notEqual(
    validateRekeningAnggaranInput(
      {
        kodeRekening: '5.1.02.02.01.0099',
        uraian: 'Uji Panjang',
        subKegiatan: 'A'.repeat(301),
        tahunAnggaran: 2026,
        paguAnggaran: 1000000,
      },
      []
    ),
    null
  );

  // Rollover preserves subKegiatan
  const rollover = buildRolloverRekeningPreview(rekList, 2026, 2027, true);
  const rolledMamin = rollover.candidates.find((c) => c.sourceRekeningId === 'rk-05-mamin')!;
  assert.equal(rolledMamin.subKegiatan, 'Fasilitasi Pengelolaan Kelembagaan Rumah Susun');
});

test('Master Sub Kegiatan: validasi tambah/edit, resolusi prefix otomatis, dan ringkasan pemakaian lintas rekening & kegiatan', () => {
  const masterList: SubKegiatanMaster[] = [
    {
      id: 'subkeg-1',
      kodeSubKegiatan: '1.04.02.2.05.0001',
      nama: 'FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN',
      catatan: 'Master sub kegiatan kelembagaan rusun',
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'subkeg-unused',
      kodeSubKegiatan: '1.04.02.2.07.0009',
      nama: 'Sub Kegiatan Baru Belum Dipakai',
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];

  const rek: RekeningAnggaran = {
    id: 'rk-master-prefix',
    kodeRekening: '1.04.02.2.05.0001 5.1.02.02.001.00029',
    uraian: 'Belanja Jasa Tenaga Ahli',
    tahunAnggaran: 2026,
    paguAnggaran: 500000000,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-01-05',
    updatedAt: '2026-01-05',
  };

  const rekInferred: RekeningAnggaran = {
    id: 'rk-inferred-sub',
    kodeRekening: '1.04.02.2.06.0003 5.1.02.02.008.00019',
    uraian: 'Belanja Pengawasan',
    subKegiatan: 'Koordinasi Pengendalian Perumahan',
    tahunAnggaran: 2026,
    paguAnggaran: 200000000,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-01-05',
    updatedAt: '2026-01-05',
  };

  const stages = buildTemplateTahapan('Badan Usaha');
  const pkt: PaketPekerjaan = {
    id: 'pk-master-1',
    rekeningId: 'rk-master-prefix',
    kodeRekening: '1.04.02.2.05.0001 5.1.02.02.001.00029',
    namaRekening: 'Belanja Jasa Tenaga Ahli',
    namaKegiatan: 'Keg Rusun',
    subKegiatan: 'FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN',
    jenisPelaksanaan: 'Perorangan',
    tahunAnggaran: 2026,
    nilaiAnggaran: 500000000,
    tanggalMulai: '2026-02-01',
    tenggatWaktu: '2026-04-01',
    tahapan: stages,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-02-01',
    updatedAt: '2026-02-01',
  };

  // Master prefix resolves rekening without explicit subKegiatan string
  const [sumMaster] = summarizeRekeningAnggaran(
    [rek],
    [],
    '2026-03-01',
    masterList
  );
  assert.equal(
    sumMaster.subKegiatanLabel,
    'FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN'
  );

  // Merge persisted masters + inferred Rekening/Paket sub kegiatan
  const summaryItems = summarizeSubKegiatanMaster(
    masterList,
    [rek, rekInferred],
    [pkt],
    '2026-03-01'
  );
  assert.equal(summaryItems.length, 3);

  const rusunItem = summaryItems.find((s) => s.id === 'subkeg-1')!;
  assert.equal(rusunItem.isMasterPersisted, true);
  assert.equal(rusunItem.rekeningCount, 1);
  assert.equal(rusunItem.paketCount, 1);
  assert.equal(rusunItem.totalPagu, 500000000);

  const inferredItem = summaryItems.find(
    (s) => s.nama === 'Koordinasi Pengendalian Perumahan'
  )!;
  assert.equal(inferredItem.isMasterPersisted, false);
  assert.equal(inferredItem.kodeSubKegiatan, '1.04.02.2.06.0003');
  assert.equal(inferredItem.rekeningCount, 1);
  assert.equal(inferredItem.paketCount, 0);

  const unusedItem = summaryItems.find((s) => s.id === 'subkeg-unused')!;
  assert.equal(unusedItem.rekeningCount, 0);
  assert.equal(unusedItem.paketCount, 0);

  // Validation checks
  assert.equal(validateSubKegiatanInput({ nama: '   ' }, summaryItems), 'Nama Sub Kegiatan wajib diisi.');
  assert.notEqual(
    validateSubKegiatanInput({ nama: 'x'.repeat(301) }, summaryItems),
    null
  );
  assert.notEqual(
    validateSubKegiatanInput({ kodeSubKegiatan: '1'.repeat(101), nama: 'Valid' }, summaryItems),
    null
  );
  assert.notEqual(
    validateSubKegiatanInput({ nama: 'koordinasi pengendalian perumahan' }, summaryItems),
    null
  );
  assert.notEqual(
    validateSubKegiatanInput(
      { kodeSubKegiatan: '1.04.02.2.05.0001', nama: 'Nama Berbeda' },
      summaryItems
    ),
    null
  );
  // Editing own record is allowed
  assert.equal(
    validateSubKegiatanInput(
      {
        kodeSubKegiatan: '1.04.02.2.05.0001',
        nama: 'FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN REVISI',
      },
      summaryItems,
      {
        id: 'subkeg-1',
        previousNama: 'FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN',
      }
    ),
    null
  );
  // Creating a brand new valid Sub Kegiatan passes
  assert.equal(
    validateSubKegiatanInput(
      {
        kodeSubKegiatan: '1.04.02.2.08.0001',
        nama: 'Penataan Kawasan Permukiman Kumuh',
        catatan: 'Catatan opsional',
      },
      summaryItems
    ),
    null
  );
});

test('Pagu Anggaran (Unik) menjumlahkan total seluruh pagu Sub Kegiatan termasuk rekening tanpa kegiatan (0 keg)', () => {
  const rekList: RekeningAnggaran[] = [
    {
      id: 'rk-sub1-used',
      kodeRekening: '1.04.02.2.05.0001 5.1.02.02.001.00029',
      uraian: 'Belanja Jasa Tenaga Ahli',
      subKegiatan: 'FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN',
      tahunAnggaran: 2026,
      paguAnggaran: 900000000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'rk-sub1-unused',
      kodeRekening: '1.04.02.2.05.0001 5.1.02.01.001.00024',
      uraian: 'Belanja ATK (0 keg)',
      subKegiatan: 'FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN',
      tahunAnggaran: 2026,
      paguAnggaran: 300000000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'rk-sub2-used',
      kodeRekening: '1.04.02.2.06.0003 5.1.02.02.008.00019',
      uraian: 'Belanja Konsultansi Pengawasan',
      subKegiatan: 'KOORDINASI DAN SINKRONISASI PENGENDALIAN PEMBANGUNAN DAN PENGEMBANGAN PERUMAHAN',
      tahunAnggaran: 2026,
      paguAnggaran: 800000000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'rk-sub2-unused',
      kodeRekening: '1.04.02.2.06.0003 5.2.02.01.001.00024',
      uraian: 'Belanja Modal Kantor (0 keg)',
      subKegiatan: 'KOORDINASI DAN SINKRONISASI PENGENDALIAN PEMBANGUNAN DAN PENGEMBANGAN PERUMAHAN',
      tahunAnggaran: 2026,
      paguAnggaran: 37119980,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];

  const stages = buildTemplateTahapan('Badan Usaha');
  const packets: PaketPekerjaan[] = [
    {
      id: 'pk-1',
      rekeningId: 'rk-sub1-used',
      kodeRekening: rekList[0].kodeRekening,
      namaRekening: rekList[0].uraian,
      namaKegiatan: 'Keg A',
      subKegiatan: rekList[0].subKegiatan!,
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 900000000,
      nilaiKontrak: 500000000,
      tanggalMulai: '2026-02-01',
      tenggatWaktu: '2026-04-01',
      tahapan: stages,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-02-01',
      updatedAt: '2026-02-01',
    },
    {
      id: 'pk-2',
      rekeningId: 'rk-sub2-used',
      kodeRekening: rekList[2].kodeRekening,
      namaRekening: rekList[2].uraian,
      namaKegiatan: 'Keg B',
      subKegiatan: rekList[2].subKegiatan!,
      jenisPelaksanaan: 'Badan Usaha',
      tahunAnggaran: 2026,
      nilaiAnggaran: 800000000,
      nilaiKontrak: 400000000,
      tanggalMulai: '2026-02-01',
      tenggatWaktu: '2026-04-01',
      tahapan: stages,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-02-01',
      updatedAt: '2026-02-01',
    },
  ];

  const groups = groupRekeningSummariesBySubKegiatan(
    summarizeRekeningAnggaran(rekList, packets, '2026-03-01')
  );
  const sumGroupPagu = groups.reduce((s, g) => s + g.totalPagu, 0);
  const sumGroupSisa = groups.reduce((s, g) => s + g.totalSisaPagu, 0);
  assert.equal(sumGroupPagu, 1200000000 + 837119980);

  const stats = calculatePekerjaanStats(packets, '2026-03-01', rekList, {
    includeAllMasterRekening: true,
  });
  assert.equal(stats.totalAnggaran, sumGroupPagu);
  assert.equal(stats.jumlahRekeningUnik, 4);
  assert.equal(stats.totalNilaiKontrak, 900000000);
  assert.equal(stats.sisaPaguTotal, sumGroupSisa);

  // Also works when paketList is empty (0 kegiatan yet, master Sub Kegiatan pagu still totals cleanly)
  const emptyPacketsStats = calculatePekerjaanStats([], '2026-03-01', rekList, {
    includeAllMasterRekening: true,
  });
  assert.equal(emptyPacketsStats.totalAnggaran, sumGroupPagu);
  assert.equal(emptyPacketsStats.jumlahRekeningUnik, 4);
  assert.equal(emptyPacketsStats.sisaPaguTotal, sumGroupPagu);
});

test('Filter per Sub Kegiatan: getAvailableSubKegiatanOptions, narrowing kode rekening, dan filterPaketPekerjaan', () => {
  const rekList: RekeningAnggaran[] = [
    {
      id: 'rek-sub1',
      kodeRekening: '1.04.02.2.05.0001 5.1.02.02.001.00029',
      uraian: 'Belanja Jasa Tenaga Ahli',
      subKegiatan: 'FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN',
      tahunAnggaran: 2026,
      paguAnggaran: 883910625,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'rek-sub2',
      kodeRekening: '1.04.02.2.06.0003 5.1.02.01.001.00052',
      uraian: 'Belanja Makanan dan Minuman Rapat',
      subKegiatan: 'KOORDINASI DAN SINKRONISASI PENGENDALIAN PEMBANGUNAN DAN PENGEMBANGAN PERUMAHAN',
      tahunAnggaran: 2026,
      paguAnggaran: 93600000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];
  const masterSub = [
    {
      id: 'sub-1',
      kodeSubKegiatan: '1.04.02.2.05.0001',
      nama: 'FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN',
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'sub-2',
      kodeSubKegiatan: '1.04.02.2.06.0003',
      nama: 'KOORDINASI DAN SINKRONISASI PENGENDALIAN PEMBANGUNAN DAN PENGEMBANGAN PERUMAHAN',
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];
  const stages = buildTemplateTahapan('Perorangan');
  const packets: PaketPekerjaan[] = [
    {
      id: 'p-a',
      rekeningId: 'rek-sub1',
      kodeRekening: rekList[0].kodeRekening,
      namaRekening: rekList[0].uraian,
      namaKegiatan: 'Keg Rusun',
      subKegiatan: 'Tenaga Ahli Pengelolaan Rusun', // legacy sub-name inside packet, should still match via linked rekening!
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 883910625,
      nilaiKontrak: 100000000,
      tanggalMulai: '2026-02-01',
      tenggatWaktu: '2026-04-01',
      tahapan: stages,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-02-01',
      updatedAt: '2026-02-01',
    },
    {
      id: 'p-b',
      rekeningId: 'rek-sub2',
      kodeRekening: rekList[1].kodeRekening,
      namaRekening: rekList[1].uraian,
      namaKegiatan: 'Keg Pengawasan',
      subKegiatan: 'Mamin Rapat Koordinasi',
      jenisPelaksanaan: 'Badan Usaha',
      tahunAnggaran: 2026,
      nilaiAnggaran: 93600000,
      nilaiKontrak: 25000000,
      tanggalMulai: '2026-02-01',
      tenggatWaktu: '2026-04-01',
      tahapan: stages,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-02-01',
      updatedAt: '2026-02-01',
    },
  ];

  const subOpts = getAvailableSubKegiatanOptions(packets, rekList, masterSub, 2026);
  assert.equal(subOpts.length, 2);
  assert.equal(subOpts[0].kodeSubKegiatan, '1.04.02.2.05.0001');
  assert.equal(subOpts[0].paketCount, 1);
  assert.equal(subOpts[1].kodeSubKegiatan, '1.04.02.2.06.0003');
  assert.equal(subOpts[1].paketCount, 1);

  const onlySub1 = filterPaketPekerjaan(
    packets,
    { subKegiatan: subOpts[0].key, subKegiatanList: masterSub },
    '2026-03-01',
    rekList
  );
  assert.deepEqual(
    onlySub1.map((p) => p.id),
    ['p-a']
  );

  // Also works when filtering by Sub Kegiatan kode prefix directly
  const onlySub2ByCode = filterPaketPekerjaan(
    packets,
    { subKegiatan: '1.04.02.2.06.0003', subKegiatanList: masterSub },
    '2026-03-01',
    rekList
  );
  assert.deepEqual(
    onlySub2ByCode.map((p) => p.id),
    ['p-b']
  );

  // Narrowing Kode Rekening options by Sub Kegiatan
  const rekOptsSub1 = getAvailableKodeRekeningOptions(
    packets,
    rekList,
    2026,
    subOpts[0].key,
    masterSub
  );
  assert.equal(rekOptsSub1.length, 1);
  assert.equal(rekOptsSub1[0].kodeRekening, rekList[0].kodeRekening);
});

test('calculatePekerjaanStats realisasiSelesai & Serapan (%) do not inflate using full shared Kode Rekening Pagu', () => {
  const sharedRek: RekeningAnggaran = {
    id: 'rek-shared',
    tahunAnggaran: 2026,
    kodeRekening: '1.04.02.2.05.0001 5.1.02.02.001.00029',
    uraian: 'Belanja Jasa Tenaga Ahli',
    paguAnggaran: 800000000,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };

  const selesaiStages: PaketPekerjaan['tahapan'] = [
    { id: '1', urutan: 1, nama: 'Persiapan & SPK', status: 'selesai' },
    { id: '2', urutan: 2, nama: 'Laporan Akhir & BAST', status: 'selesai' },
  ];
  const runningStages: PaketPekerjaan['tahapan'] = [
    { id: '1', urutan: 1, nama: 'Persiapan & SPK', status: 'sedang_berjalan' },
    { id: '2', urutan: 2, nama: 'Laporan Akhir & BAST', status: 'belum_mulai' },
  ];

  const packets: PaketPekerjaan[] = [
    {
      id: 'k1',
      rekeningId: 'rek-shared',
      kodeRekening: sharedRek.kodeRekening,
      namaRekening: sharedRek.uraian,
      namaKegiatan: 'TA 1',
      subKegiatan: 'Sub 1',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 800000000,
      nilaiKontrak: 50000000,
      skemaPembayaran: 'Sekaligus',
      statusPencairan: 'Sudah',
      tanggalMulai: '2026-02-01',
      tenggatWaktu: '2026-04-01',
      tahapan: selesaiStages,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-02-01',
      updatedAt: '2026-02-01',
    },
    {
      id: 'k2',
      rekeningId: 'rek-shared',
      kodeRekening: sharedRek.kodeRekening,
      namaRekening: sharedRek.uraian,
      namaKegiatan: 'TA 2',
      subKegiatan: 'Sub 1',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 800000000,
      nilaiKontrak: 30000000,
      skemaPembayaran: 'Sekaligus',
      statusPencairan: 'Belum',
      tanggalMulai: '2026-02-01',
      tenggatWaktu: '2026-04-01',
      tahapan: selesaiStages,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-02-01',
      updatedAt: '2026-02-01',
    },
    {
      id: 'k3',
      rekeningId: 'rek-shared',
      kodeRekening: sharedRek.kodeRekening,
      namaRekening: sharedRek.uraian,
      namaKegiatan: 'TA 3',
      subKegiatan: 'Sub 1',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 800000000,
      nilaiKontrak: 100000000,
      skemaPembayaran: 'Termin',
      terminPencairan: [
        { id: 't1', urutan: 1, nama: 'Termin 1', persentase: 50, nilaiRupiah: 50000000, status: 'Sudah' },
        { id: 't2', urutan: 2, nama: 'Termin 2', persentase: 50, nilaiRupiah: 50000000, status: 'Belum' },
      ],
      statusPencairan: 'Belum',
      tanggalMulai: '2026-02-01',
      tenggatWaktu: '2026-05-01',
      tahapan: runningStages,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-02-01',
      updatedAt: '2026-02-01',
    },
  ];

  const stats = calculatePekerjaanStats(packets, '2026-03-01', [sharedRek], {
    includeAllMasterRekening: true,
  });
  assert.equal(stats.totalAnggaran, 800000000);
  assert.equal(stats.totalNilaiKontrak, 180000000);
  assert.equal(stats.totalNilaiSudahCair, 100000000);
  assert.equal(stats.selesai, 2);
  assert.equal(stats.kontrakSelesai, 80000000);
  assert.equal(stats.realisasiSelesai, 50000000);
  assert.ok(stats.realisasiSelesai <= stats.kontrakSelesai);

  const tahunSum = summarizePaketByTahunAnggaran(packets, '2026-03-01', [sharedRek]);
  assert.equal(tahunSum.length, 1);
  // Serapan (%) = totalNilaiKontrak (180jt) / totalAnggaran (800jt) = 23%, NOT 100% from shared rekening pagu
  assert.equal(tahunSum[0].persentaseRealisasiAnggaran, 23);
});

test('Rollover tahun berikutnya mereset seluruh nominal (pagu, kuota pax, volume rincian Mamin, dan SHS) menjadi 0 serta Sub Kegiatan di TA tujuan ikut 0', () => {
  const masterList: SubKegiatanMaster[] = [
    {
      id: 'subkeg-rusun',
      kodeSubKegiatan: '1.04.02.2.05.0001',
      nama: 'FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN',
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];

  const rek2026List: RekeningAnggaran[] = [
    {
      id: 'rk-2026-nonmamin',
      kodeRekening: '1.04.02.2.05.0001 5.1.02.02.001.00029',
      uraian: 'Belanja Jasa Tenaga Ahli',
      subKegiatan: 'FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN',
      tahunAnggaran: 2026,
      paguAnggaran: 900000000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-05',
      updatedAt: '2026-01-05',
    },
    {
      id: 'rk-2026-mamin-rincian',
      kodeRekening: '1.04.02.2.05.0001 5.1.02.01.001.00052',
      uraian: 'Belanja Makanan dan Minuman Rapat',
      subKegiatan: 'FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN',
      tahunAnggaran: 2026,
      paguAnggaran: 43750000,
      isMakananMinuman: true,
      jumlahPax: 1000,
      hargaPerPax: 45000,
      maminRincian: [
        {
          id: 'mr-1',
          uraian: 'Full Day Golongan F',
          spesifikasi: 'Biaya Full Day Golongan F',
          volume: 150,
          satuan: 'Orang',
          hargaSatuan: 120000,
        },
        {
          id: 'mr-2',
          uraian: 'Nasi Dus',
          spesifikasi: 'Keperluan Makanan dan Minuman',
          volume: 350,
          satuan: 'Dus',
          hargaSatuan: 45000,
        },
      ],
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-05',
      updatedAt: '2026-01-05',
    },
    {
      id: 'rk-2026-mamin-legacy',
      kodeRekening: '1.04.02.2.05.0001 5.1.02.01.001.00053',
      uraian: 'Belanja Makanan dan Minuman Jamuan Tamu',
      subKegiatan: 'FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN',
      tahunAnggaran: 2026,
      paguAnggaran: 50000000,
      isMakananMinuman: true,
      jumlahPax: 1000,
      hargaPerPax: 50000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Yuliani',
      createdAt: '2026-01-05',
      updatedAt: '2026-01-05',
    },
  ];

  const stages = buildTemplateTahapan('Badan Usaha');
  const paket2026: PaketPekerjaan = {
    id: 'pk-2026-1',
    rekeningId: 'rk-2026-nonmamin',
    kodeRekening: rek2026List[0].kodeRekening,
    namaRekening: rek2026List[0].uraian,
    namaKegiatan: 'Keg Rusun 2026',
    subKegiatan: 'FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN',
    jenisPelaksanaan: 'Perorangan',
    tahunAnggaran: 2026,
    nilaiAnggaran: 900000000,
    nilaiKontrak: 450000000,
    tanggalMulai: '2026-02-01',
    tenggatWaktu: '2026-05-01',
    tahapan: stages,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-02-01',
    updatedAt: '2026-02-01',
  };

  // 1. Sub Kegiatan master scoped to TA 2027 (before any TA 2027 data) shows 0 rekening, 0 kegiatan, Pagu Rp 0
  const scopedRek2027Empty = filterRekeningByTahunAnggaran(rek2026List, 2027);
  const scopedPaket2027Empty = filterPaketByTahunAnggaran([paket2026], 2027, rek2026List);
  const sub2027Empty = summarizeSubKegiatanMaster(
    masterList,
    scopedRek2027Empty,
    scopedPaket2027Empty,
    '2027-01-05'
  );
  assert.equal(sub2027Empty.length, 1);
  assert.equal(sub2027Empty[0].rekeningCount, 0);
  assert.equal(sub2027Empty[0].paketCount, 0);
  assert.equal(sub2027Empty[0].totalPagu, 0);

  // 2. Default buildRolloverRekeningPreview (copyPaguNominal omitted / false) resets everything to 0 / undefined
  const defaultPreview = buildRolloverRekeningPreview(rek2026List, 2026, 2027);
  assert.equal(defaultPreview.candidates.length, 3);

  const nonMaminCand = defaultPreview.candidates.find(
    (c) => c.sourceRekeningId === 'rk-2026-nonmamin'
  )!;
  assert.equal(nonMaminCand.paguAnggaran, 0);
  assert.equal(nonMaminCand.sourcePaguAnggaran, 900000000);
  assert.equal(nonMaminCand.jumlahPax, undefined);
  assert.equal(nonMaminCand.hargaPerPax, undefined);

  const maminRincianCand = defaultPreview.candidates.find(
    (c) => c.sourceRekeningId === 'rk-2026-mamin-rincian'
  )!;
  assert.equal(maminRincianCand.paguAnggaran, 0);
  assert.equal(maminRincianCand.jumlahPax, 0);
  assert.equal(maminRincianCand.hargaPerPax, undefined);
  assert.equal(maminRincianCand.maminRincian?.length, 2);
  assert.equal(maminRincianCand.maminRincian?.[0].uraian, 'Full Day Golongan F');
  assert.equal(maminRincianCand.maminRincian?.[0].volume, 0);
  assert.equal(maminRincianCand.maminRincian?.[0].hargaSatuan, undefined);
  assert.equal(maminRincianCand.maminRincian?.[1].volume, 0);
  assert.equal(maminRincianCand.maminRincian?.[1].hargaSatuan, undefined);

  const maminLegacyCand = defaultPreview.candidates.find(
    (c) => c.sourceRekeningId === 'rk-2026-mamin-legacy'
  )!;
  assert.equal(maminLegacyCand.paguAnggaran, 0);
  assert.equal(maminLegacyCand.jumlahPax, 0);
  assert.equal(maminLegacyCand.hargaPerPax, undefined);

  // 3. Validating rolled-over 0-pagu, 0-volume, 0-pax drafts for TA 2027 succeeds so user can edit later
  for (const cand of defaultPreview.candidates) {
    assert.equal(
      validateRekeningAnggaranInput(
        {
          kodeRekening: cand.kodeRekening,
          uraian: cand.uraian,
          subKegiatan: cand.subKegiatan,
          tahunAnggaran: 2027,
          paguAnggaran: cand.paguAnggaran,
          isMakananMinuman: cand.isMakananMinuman,
          jumlahPax: cand.jumlahPax,
          hargaPerPax: cand.hargaPerPax,
          maminRincian: cand.maminRincian,
        },
        rek2026List
      ),
      null
    );
  }

  // 4. Persisting zeroed TA 2027 rekening keeps Pagu Rp 0 and 0-volume Mamin rows visible to edit in TA 2027
  const persisted2027: RekeningAnggaran[] = defaultPreview.candidates.map((cand, idx) => ({
    id: `rk-2027-${idx + 1}`,
    kodeRekening: cand.kodeRekening,
    uraian: cand.uraian,
    subKegiatan: cand.subKegiatan,
    tahunAnggaran: 2027,
    paguAnggaran: cand.paguAnggaran,
    isMakananMinuman: cand.isMakananMinuman,
    jumlahPax: cand.jumlahPax,
    hargaPerPax: cand.hargaPerPax,
    maminRincian: cand.maminRincian,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2027-01-05',
    updatedAt: '2027-01-05',
  }));
  const allRek = [...rek2026List, ...persisted2027];
  const scopedRek2027AfterRollover = filterRekeningByTahunAnggaran(allRek, 2027);
  const sub2027AfterRollover = summarizeSubKegiatanMaster(
    masterList,
    scopedRek2027AfterRollover,
    scopedPaket2027Empty,
    '2027-01-05'
  );
  assert.equal(sub2027AfterRollover[0].rekeningCount, 3);
  assert.equal(sub2027AfterRollover[0].paketCount, 0);
  assert.equal(sub2027AfterRollover[0].totalPagu, 0);

  const rek2027Summaries = summarizeRekeningAnggaran(
    scopedRek2027AfterRollover,
    scopedPaket2027Empty,
    '2027-01-05',
    masterList
  );
  const rolledMaminSummary = rek2027Summaries.find(
    (s) => s.rekening.kodeRekening === '1.04.02.2.05.0001 5.1.02.01.001.00052'
  )!;
  assert.equal(rolledMaminSummary.rekening.paguAnggaran, 0);
  assert.equal(rolledMaminSummary.kuotaPax, 0);
  assert.equal(rolledMaminSummary.rincianUsage.length, 2);
  assert.equal(rolledMaminSummary.rincianUsage[0].item.volume, 0);
});

test('Suvenir/Cendera Mata (5.1.02.01.001.00035) mengikuti aturan Belanja Makanan & Minuman lengkap dengan satuan Buah dan PPN 11%', () => {
  // 1. Deteksi kode rekening SIPD (2 digit & 3-5 digit Pemda) serta teks Suvenir / Cendera Mata
  assert.equal(
    isKodeRekeningMakananMinuman(
      '5.1.02.01.001.00035',
      'Belanja Alat/Bahan untuk Kegiatan Kantor- Suvenir/Cendera Mata'
    ),
    true
  );
  assert.equal(
    isKodeRekeningMakananMinuman(
      '1.04.02.2.05.0001 5.1.02.01.01.0035',
      'Belanja Alat/Bahan untuk Kegiatan Kantor-Suvenir/Cendera Mata'
    ),
    true
  );
  assert.equal(
    isKodeRekeningMakananMinuman('1.04.02.2.05.0001 5.1.02.01.001.00035', 'Belanja Barang'),
    true
  );
  assert.equal(isSuvenirRekeningOrText('1.04.02.2.05.0001 5.1.02.01.001.00035', 'Belanja Barang'), true);
  assert.equal(isSuvenirRekeningOrText('5.1.02.01.001.00052', 'Belanja Makanan dan Minuman Rapat'), false);
  assert.equal(isSuvenirRekeningOrText('', 'Pengadaan Cendera Mata Seminar'), true);
  assert.equal(
    isTextMakananMinuman('Pengadaan Goodie Bag', 'Suvenir berlogo', 'Cendera Mata Peserta'),
    true
  );
  assert.equal(SATUAN_MAMIN_PRESETS.includes('Buah'), true);
  assert.equal(SATUAN_MAMIN_PRESETS.includes('Unit'), true);

  // 2. Perhitungan DPA sebelum & sesudah PPN 11% persis angka SIPD
  assert.equal(computeItemSubtotalWithPpn(200, 100000, 11), 22200000);
  assert.equal(computeItemSubtotalWithPpn(359, 100000, 11), 39849000);
  assert.equal(computeItemSubtotalWithPpn(1, 100000, 11), 111000);

  const dpaSuvenirItems = normalizeMaminRincian([
    {
      id: 'item-goodiebag',
      uraian: 'Goodie Bag',
      spesifikasi: 'Souvenir berlogo',
      volume: 359,
      satuan: 'Buah',
      hargaSatuan: 100000,
      ppnPersen: 11,
    },
  ]);
  const suvenirTotals = computeRekeningMaminTotals(dpaSuvenirItems);
  assert.equal(suvenirTotals.totalVolume, 359);
  assert.equal(suvenirTotals.estimasiPagu, 39849000);
  assert.equal(suvenirTotals.summaryLabel, '359 Buah');

  // Dua baris satuan sama (Buah) dengan PPN berbeda tetap dipisah dalam summaryLabel
  const mixedPpnBuah = computeRekeningMaminTotals([
    { uraian: 'Goodie Bag PPN', volume: 200, satuan: 'Buah', hargaSatuan: 100000, ppnPersen: 11 },
    { uraian: 'Goodie Bag Non-PPN', volume: 100, satuan: 'Buah', hargaSatuan: 100000 },
  ]);
  assert.equal(
    mixedPpnBuah.summaryLabel,
    '200 Buah (@ Rp\u00a0100.000 +PPN 11%) · 100 Buah (@ Rp\u00a0100.000)'
  );

  // Validasi PPN persen di luar 0..100 ditolak
  assert.equal(
    validateRekeningAnggaranInput(
      {
        kodeRekening: '5.1.02.01.001.00035',
        uraian: 'Belanja Alat/Bahan untuk Kegiatan Kantor- Suvenir/Cendera Mata',
        tahunAnggaran: 2026,
        paguAnggaran: 39849000,
        isMakananMinuman: true,
        maminRincian: [
          {
            id: 'bad-ppn',
            uraian: 'Goodie Bag',
            volume: 359,
            satuan: 'Buah',
            hargaSatuan: 100000,
            ppnPersen: 150,
          },
        ],
      },
      []
    ),
    'Baris Souvenir/Cendera Mata #1 (Goodie Bag): PPN (%) harus bernilai antara 0% hingga 100%.'
  );

  const rekSuvenir: RekeningAnggaran = {
    id: 'rek-suvenir-2026',
    kodeRekening: '5.1.02.01.001.00035',
    uraian: 'Belanja Alat/Bahan untuk Kegiatan Kantor- Suvenir/Cendera Mata',
    subKegiatan: 'Koordinasi dan Sinkronisasi Pengendalian',
    tahunAnggaran: 2026,
    paguAnggaran: 39849000,
    isMakananMinuman: true,
    jumlahPax: 359,
    maminRincian: dpaSuvenirItems,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-01-10',
    updatedAt: '2026-01-10',
  };
  assert.equal(isRekeningMakananMinuman(rekSuvenir), true);

  // 3. Pemakaian di Kegiatan: realisasi Rp 111.000/Buah (termasuk PPN 11%) sesuai batas SHS; Rp 112.000/Buah melebihi SHS
  const stages = buildTemplateTahapan('Badan Usaha');
  const pktSesuaiShs: PaketPekerjaan = {
    id: 'pkt-suv-ok',
    rekeningId: rekSuvenir.id,
    kodeRekening: rekSuvenir.kodeRekening,
    namaRekening: rekSuvenir.uraian,
    namaKegiatan: 'Sosialisasi Pengendalian Perumahan',
    subKegiatan: 'Koordinasi dan Sinkronisasi Pengendalian',
    pekerjaan: 'Pengadaan Goodie Bag Peserta',
    jenisPelaksanaan: 'Badan Usaha',
    tahunAnggaran: 2026,
    nilaiAnggaran: 39849000,
    nilaiKontrak: 21000000,
    isMakananMinuman: true,
    maminPemakaian: normalizeMaminPemakaian([
      {
        id: 'pm-suv-1',
        rekeningRincianId: 'item-goodiebag',
        uraian: 'Goodie Bag',
        spesifikasi: 'Souvenir berlogo',
        volume: 200,
        satuan: 'Buah',
        hargaSatuan: 100000,
        ppnPersen: 11,
        hargaRealisasi: 105000, // 200 * 105.000 = 21.000.000 <= 22.200.000 (111.000 termasuk PPN 11%)
      },
    ]),
    tanggalMulai: '2026-04-01',
    tenggatWaktu: '2026-04-10',
    tahapan: stages,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-04-01',
    updatedAt: '2026-04-01',
  };

  const sumOk = summarizeMakananMinuman(pktSesuaiShs);
  assert.equal(sumOk.isActive, true);
  assert.equal(sumOk.estimasiTotal, 22200000);
  assert.equal(sumOk.hargaPerPax, 111000);
  assert.equal(sumOk.hargaRealisasi, 21000000);
  assert.equal(sumOk.melebihiEstimasi, false);
  assert.equal(sumOk.hasExceedingItemShs, false);
  assert.equal(sumOk.melebihiHargaPerPax, false);

  const pktOverShs: PaketPekerjaan = {
    ...pktSesuaiShs,
    id: 'pkt-suv-over',
    maminPemakaian: normalizeMaminPemakaian([
      {
        id: 'pm-suv-2',
        rekeningRincianId: 'item-goodiebag',
        uraian: 'Goodie Bag',
        spesifikasi: 'Souvenir berlogo',
        volume: 100,
        satuan: 'Buah',
        hargaSatuan: 100000,
        ppnPersen: 11,
        hargaRealisasi: 112000, // > 111.000 batas SHS termasuk PPN 11%
      },
    ]),
  };
  const sumOver = summarizeMakananMinuman(pktOverShs);
  assert.equal(sumOver.estimasiTotal, 11100000);
  assert.equal(sumOver.hargaRealisasi, 11200000);
  assert.equal(sumOver.hasExceedingItemShs, true);
  assert.equal(sumOver.melebihiHargaPerPax, true);

  // Sisa kuota Goodie Bag (359 - 200 - 100 = 59 Buah)
  const [rekSum] = summarizeRekeningAnggaran(
    [rekSuvenir],
    [pktSesuaiShs, pktOverShs],
    '2026-04-05'
  );
  assert.equal(rekSum.isMakananMinuman, true);
  assert.equal(rekSum.kuotaPax, 359);
  assert.equal(rekSum.totalPaxTerpakai, 300);
  assert.equal(rekSum.sisaPax, 59);
  assert.equal(rekSum.hargaPerPax, 111000);
  assert.equal(rekSum.rincianUsage[0].sisa, 59);

  // CSV menampilkan detail + PPN 11%
  const csv = buildPekerjaanCsvContent([pktSesuaiShs], '2026-04-05', [rekSuvenir]);
  assert.equal(csv.includes('Goodie Bag: 200 Buah'), true);
  assert.equal(csv.includes('+ PPN 11%'), true);

  // Rollover reset-to-0 menghapus PPN, SHS, volume, dan pagu untuk diedit ulang di TA 2027
  const rolloverReset = buildRolloverRekeningPreview([rekSuvenir], 2026, 2027, false);
  assert.equal(rolloverReset.candidates[0].paguAnggaran, 0);
  assert.equal(rolloverReset.candidates[0].maminRincian?.[0].volume, 0);
  assert.equal(rolloverReset.candidates[0].maminRincian?.[0].hargaSatuan, undefined);
  assert.equal(rolloverReset.candidates[0].maminRincian?.[0].ppnPersen, undefined);

  // Rollover copy membawa PPN 11%
  const rolloverCopy = buildRolloverRekeningPreview([rekSuvenir], 2026, 2027, true);
  assert.equal(rolloverCopy.candidates[0].paguAnggaran, 39849000);
  assert.equal(rolloverCopy.candidates[0].maminRincian?.[0].ppnPersen, 11);
});

test('Pemisahan penuh Mamin vs Souvenir/Cendera Mata: deteksi kode rekening, pagu terpisah, filter pencarian, dan label CSV', () => {
  assert.equal(getKodeRekeningKategoriAuto('1.04.02.2.05.0001 5.1.02.01.001.00052'), 'mamin');
  assert.equal(getKodeRekeningKategoriAuto('1.04.02.2.05.0001 5.1.02.01.001.00035'), 'souvenir');
  assert.equal(getKodeRekeningKategoriAuto('1.04.02.2.05.0001 5.1.02.02.001.00001'), 'reguler');
  assert.equal(SATUAN_MAMIN_ONLY_PRESETS.includes('Dus'), true);
  assert.equal(SATUAN_MAMIN_ONLY_PRESETS.includes('Buah'), false);
  assert.equal(SATUAN_SUVENIR_PRESETS.includes('Buah'), true);
  assert.equal(SATUAN_SUVENIR_PRESETS.includes('Dus'), false);

  const rekMamin: RekeningAnggaran = {
    id: 'rek-sep-mamin',
    kodeRekening: '1.04.02.2.05.0001 5.1.02.01.001.00052',
    uraian: 'Belanja Makanan dan Minuman Rapat',
    subKegiatan: 'Fasilitasi Pengelolaan Kelembagaan',
    tahunAnggaran: 2026,
    paguAnggaran: 100_230_000,
    isMakananMinuman: true,
    kategoriBelanja: 'mamin',
    maminRincian: [
      { id: 'rm-1', uraian: 'Nasi Dus', volume: 300, satuan: 'Dus', hargaSatuan: 45_000 },
    ],
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };

  const rekSouvenir: RekeningAnggaran = {
    id: 'rek-sep-souvenir',
    kodeRekening: '1.04.02.2.05.0001 5.1.02.01.001.00035',
    uraian: 'Belanja Alat/Bahan untuk Kegiatan Kantor- Souvenir/Cendera Mata',
    subKegiatan: 'Fasilitasi Pengelolaan Kelembagaan',
    tahunAnggaran: 2026,
    paguAnggaran: 39_849_000,
    isMakananMinuman: true,
    kategoriBelanja: 'souvenir',
    maminRincian: [
      {
        id: 'rs-1',
        uraian: 'Goodie Bag',
        volume: 359,
        satuan: 'Buah',
        hargaSatuan: 100_000,
        ppnPersen: 11,
      },
    ],
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };

  assert.equal(getRekeningKategoriBelanja(rekMamin), 'mamin');
  assert.equal(getRekeningKategoriBelanja(rekSouvenir), 'souvenir');

  const stages = buildTemplateTahapan('Badan Usaha');
  const pktMamin: PaketPekerjaan = {
    id: 'pkt-sep-mamin',
    rekeningId: rekMamin.id,
    kodeRekening: rekMamin.kodeRekening,
    namaRekening: rekMamin.uraian,
    namaKegiatan: 'Rapat Pengendalian',
    subKegiatan: rekMamin.subKegiatan!,
    pekerjaan: 'Konsumsi Rapat Triwulan',
    jenisPelaksanaan: 'Badan Usaha',
    tahunAnggaran: 2026,
    nilaiAnggaran: rekMamin.paguAnggaran,
    nilaiKontrak: 13_500_000,
    isMakananMinuman: true,
    kategoriBelanja: 'mamin',
    maminPemakaian: [
      {
        id: 'pm-m1',
        rekeningRincianId: 'rm-1',
        uraian: 'Nasi Dus',
        volume: 300,
        satuan: 'Dus',
        hargaSatuan: 45_000,
        hargaRealisasi: 45_000,
      },
    ],
    tanggalMulai: '2026-02-01',
    tenggatWaktu: '2026-02-10',
    tahapan: stages,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-02-01',
    updatedAt: '2026-02-01',
  };

  const pktSouvenir: PaketPekerjaan = {
    id: 'pkt-sep-souvenir',
    rekeningId: rekSouvenir.id,
    kodeRekening: rekSouvenir.kodeRekening,
    namaRekening: rekSouvenir.uraian,
    namaKegiatan: 'FGD Rumah Susun',
    subKegiatan: rekSouvenir.subKegiatan!,
    pekerjaan: 'Pengadaan Cendera Mata FGD',
    jenisPelaksanaan: 'Badan Usaha',
    tahunAnggaran: 2026,
    nilaiAnggaran: rekSouvenir.paguAnggaran,
    nilaiKontrak: 22_200_000,
    isMakananMinuman: true,
    kategoriBelanja: 'souvenir',
    maminPemakaian: [
      {
        id: 'pm-s1',
        rekeningRincianId: 'rs-1',
        uraian: 'Goodie Bag',
        volume: 200,
        satuan: 'Buah',
        hargaSatuan: 100_000,
        ppnPersen: 11,
        hargaRealisasi: 111_000,
      },
    ],
    tanggalMulai: '2026-03-01',
    tenggatWaktu: '2026-03-10',
    tahapan: stages,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Yuliani',
    createdAt: '2026-03-01',
    updatedAt: '2026-03-01',
  };

  assert.equal(getPaketKategoriBelanja(pktMamin), 'mamin');
  assert.equal(getPaketKategoriBelanja(pktSouvenir), 'souvenir');

  // Rekening summary keeps Mamin & Souvenir quotas and pagu strictly separate
  const summaries = summarizeRekeningAnggaran(
    [rekMamin, rekSouvenir],
    [pktMamin, pktSouvenir],
    '2026-04-01'
  );
  const sMamin = summaries.find((s) => s.rekening.id === rekMamin.id)!;
  const sSouvenir = summaries.find((s) => s.rekening.id === rekSouvenir.id)!;
  assert.equal(sMamin.kategoriBelanja, 'mamin');
  assert.equal(sMamin.rekening.paguAnggaran, 100_230_000);
  assert.equal(sSouvenir.kategoriBelanja, 'souvenir');
  assert.equal(sSouvenir.rekening.paguAnggaran, 39_849_000);
  assert.equal(sSouvenir.kuotaPax, 359);
  assert.equal(sSouvenir.totalPaxTerpakai, 200);
  assert.equal(sSouvenir.sisaPax, 159);

  // Filter isolation: 'mamin' does not match Souvenir, 'souvenir' does not match Mamin
  const filteredMaminOnly = filterPaketPekerjaan(
    [pktMamin, pktSouvenir],
    { searchQuery: 'mamin' },
    '2026-04-01',
    [rekMamin, rekSouvenir]
  );
  assert.deepEqual(
    filteredMaminOnly.map((p) => p.id),
    [pktMamin.id]
  );

  const filteredSouvenirOnly = filterPaketPekerjaan(
    [pktMamin, pktSouvenir],
    { searchQuery: 'souvenir' },
    '2026-04-01',
    [rekMamin, rekSouvenir]
  );
  assert.deepEqual(
    filteredSouvenirOnly.map((p) => p.id),
    [pktSouvenir.id]
  );

  // CSV uses 'Souvenir/Cendera Mata' instead of 'Mamin'
  const csv = buildPekerjaanCsvContent([pktSouvenir], '2026-04-01', [rekMamin, rekSouvenir]);
  assert.equal(csv.includes('Souvenir/Cendera Mata'), true);
  assert.equal(csv.includes('"Mamin"'), false);
});







