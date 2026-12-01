import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  AgendaEvent,
  PaketPekerjaan,
  RekeningAnggaran,
  SuratMasuk,
} from '../types/index.ts';
import {
  extractYearFromDateStr,
  filterAgendaByTahunAnggaran,
  filterPaketByTahunAnggaran,
  filterRekeningByTahunAnggaran,
  filterSuratByTahunAnggaran,
  formatTahunAnggaranLabel,
  getAgendaTahunAnggaran,
  getArchiveYearStatus,
  getCarryOverSuratList,
  getDefaultAnchorDateForTahun,
  getSelectableTahunAnggaranOptions,
  getSuratTahunAnggaran,
  isSuratCarryOver,
  parseStoredTahunSelection,
  serializeTahunSelection,
} from './tahunAnggaranLogic.ts';

function makeSurat(overrides: Partial<SuratMasuk> = {}): SuratMasuk {
  return {
    id: overrides.id || 's-1',
    nomorSurat: overrides.nomorSurat || '001/DPKP/2026',
    tanggalSurat: overrides.tanggalSurat ?? '2026-05-10',
    tanggalDiterima: overrides.tanggalDiterima ?? '2026-05-11',
    asalSurat: overrides.asalSurat || 'Dinas PU',
    perihal: overrides.perihal || 'Koordinasi Perumahan',
    sifat: overrides.sifat || 'Biasa',
    penerimaDisposisiIds: overrides.penerimaDisposisiIds || [],
    penerimaDisposisiNama: overrides.penerimaDisposisiNama || [],
    tahapSaatIni: overrides.tahapSaatIni || 1,
    statusSelesai: overrides.statusSelesai ?? false,
    riwayatTindakLanjut: overrides.riwayatTindakLanjut || [],
    createdAt: overrides.createdAt || '2026-05-11T08:00:00.000Z',
    updatedAt: overrides.updatedAt || '2026-05-11T08:00:00.000Z',
    ...overrides,
  };
}

function makeAgenda(overrides: Partial<AgendaEvent> = {}): AgendaEvent {
  return {
    id: overrides.id || 'a-1',
    judul: overrides.judul || 'Rapat Koordinasi',
    kategori: overrides.kategori || 'Rapat Koordinasi',
    tanggal: overrides.tanggal ?? '2026-06-15',
    sepanjangHari: false,
    jamMulai: '09:00',
    jamSelesai: '10:00',
    lokasi: 'Ruang Rapat',
    pesertaIds: [],
    pesertaNama: [],
    dibuatOlehId: 'u-1',
    dibuatOlehNama: 'Admin',
    createdAt: overrides.createdAt || '2026-06-01T08:00:00.000Z',
    updatedAt: overrides.updatedAt || '2026-06-01T08:00:00.000Z',
    ...overrides,
  };
}

function makeRekening(overrides: Partial<RekeningAnggaran> = {}): RekeningAnggaran {
  return {
    id: overrides.id || 'rek-1',
    kodeRekening: overrides.kodeRekening || '5.1.02.01.001',
    uraian: overrides.uraian || 'Belanja Jasa',
    tahunAnggaran: overrides.tahunAnggaran ?? 2026,
    paguAnggaran: overrides.paguAnggaran ?? 100_000_000,
    dibuatOlehId: 'u-1',
    dibuatOlehNama: 'Admin',
    createdAt: '2026-01-10T00:00:00Z',
    updatedAt: '2026-01-10T00:00:00Z',
    ...overrides,
  };
}

function makePaket(overrides: Partial<PaketPekerjaan> = {}): PaketPekerjaan {
  return {
    id: overrides.id || 'pkt-1',
    namaKegiatan: 'Kegiatan A',
    subKegiatan: 'Sub Kegiatan A',
    jenisPelaksanaan: 'Perorangan',
    nilaiAnggaran: 50_000_000,
    tanggalMulai: overrides.tanggalMulai || '2026-03-01',
    tenggatWaktu: overrides.tenggatWaktu || '2026-03-31',
    tahapan: [],
    dibuatOlehId: 'u-1',
    dibuatOlehNama: 'Admin',
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-01T00:00:00Z',
    ...overrides,
  };
}

test('extractYearFromDateStr handles ISO, DMY, and Indonesian strings', () => {
  assert.equal(extractYearFromDateStr('2026-11-30'), 2026);
  assert.equal(extractYearFromDateStr('2027-01-05T09:00:00Z'), 2027);
  assert.equal(extractYearFromDateStr('15/08/2025'), 2025);
  assert.equal(extractYearFromDateStr('15 Januari 2026'), 2026);
  assert.equal(extractYearFromDateStr(''), null);
  assert.equal(extractYearFromDateStr('tidak valid'), null);
});

test('getSuratTahunAnggaran & getAgendaTahunAnggaran extract year with fallbacks', () => {
  const s1 = makeSurat({ tanggalSurat: '2026-12-28', tanggalDiterima: '2027-01-02' });
  assert.equal(getSuratTahunAnggaran(s1), 2026);

  const sFallback = makeSurat({
    tanggalSurat: '',
    tanggalDiterima: '2027-01-03',
  });
  assert.equal(getSuratTahunAnggaran(sFallback), 2027);

  const a1 = makeAgenda({ tanggal: '2027-02-10' });
  assert.equal(getAgendaTahunAnggaran(a1), 2027);
});

test('filterSuratByTahunAnggaran isolates years strictly and surfaces carry-over unfinished letters', () => {
  const surat2026Selesai = makeSurat({
    id: 's-26-done',
    tanggalSurat: '2026-10-10',
    statusSelesai: true,
  });
  const surat2026Aktif = makeSurat({
    id: 's-26-pending',
    tanggalSurat: '2026-12-29',
    statusSelesai: false,
  });
  const surat2027 = makeSurat({
    id: 's-27-new',
    tanggalSurat: '2027-01-05',
    statusSelesai: false,
  });

  const all = [surat2026Selesai, surat2026Aktif, surat2027];

  assert.deepEqual(
    filterSuratByTahunAnggaran(all, 2026).map((s) => s.id),
    ['s-26-done', 's-26-pending']
  );

  // Strict 2027 without carry-over shows ONLY 2027
  assert.deepEqual(
    filterSuratByTahunAnggaran(all, 2027).map((s) => s.id),
    ['s-27-new']
  );

  // Carry-over detection finds only unfinished letters from years < 2027
  assert.equal(isSuratCarryOver(surat2026Aktif, 2027), true);
  assert.equal(isSuratCarryOver(surat2026Selesai, 2027), false);
  assert.equal(isSuratCarryOver(surat2027, 2027), false);
  assert.deepEqual(
    getCarryOverSuratList(all, 2027).map((s) => s.id),
    ['s-26-pending']
  );

  // With includeCarryOver: true, unfinished 2026 letter appears alongside 2027 letters
  assert.deepEqual(
    filterSuratByTahunAnggaran(all, 2027, { includeCarryOver: true }).map((s) => s.id),
    ['s-26-pending', 's-27-new']
  );

  // 'all' mode shows all
  assert.equal(filterSuratByTahunAnggaran(all, 'all').length, 3);
});

test('filterAgenda, filterRekening, and filterPaket isolate by activeTahun', () => {
  const agendas = [
    makeAgenda({ id: 'a-26', tanggal: '2026-08-01' }),
    makeAgenda({ id: 'a-27', tanggal: '2027-01-12' }),
  ];
  assert.deepEqual(
    filterAgendaByTahunAnggaran(agendas, 2027).map((a) => a.id),
    ['a-27']
  );

  const rek2026 = makeRekening({ id: 'r-26', tahunAnggaran: 2026 });
  const rek2027 = makeRekening({ id: 'r-27', tahunAnggaran: 2027 });
  assert.deepEqual(
    filterRekeningByTahunAnggaran([rek2026, rek2027], 2027).map((r) => r.id),
    ['r-27']
  );

  const pkt2026 = makePaket({ id: 'p-26', rekeningId: 'r-26', tahunAnggaran: 2026 });
  const pkt2027 = makePaket({ id: 'p-27', rekeningId: 'r-27', tahunAnggaran: 2027 });
  assert.deepEqual(
    filterPaketByTahunAnggaran([pkt2026, pkt2027], 2027, [rek2026, rek2027]).map((p) => p.id),
    ['p-27']
  );
});

test('getSelectableTahunAnggaranOptions includes data years, currentYear, and planning year descending', () => {
  const opts = getSelectableTahunAnggaranOptions({
    suratList: [makeSurat({ tanggalSurat: '2025-11-01' })],
    agendaList: [makeAgenda({ tanggal: '2026-05-01' })],
    paketList: [],
    rekeningList: [makeRekening({ tahunAnggaran: 2026 })],
    currentYear: 2026,
  });
  assert.deepEqual(opts, [2027, 2026, 2025]);
});

test('getArchiveYearStatus and calendar rollover persistence work accurately', () => {
  assert.deepEqual(getArchiveYearStatus(2025, 2026), {
    isArchive: true,
    isFuture: false,
    isCurrent: false,
    isAll: false,
  });
  assert.deepEqual(getArchiveYearStatus(2026, 2026), {
    isArchive: false,
    isFuture: false,
    isCurrent: true,
    isAll: false,
  });
  assert.deepEqual(getArchiveYearStatus(2027, 2026), {
    isArchive: false,
    isFuture: true,
    isCurrent: false,
    isAll: false,
  });

  // Saved in 2026 as '2025' -> restored in 2026 as 2025
  const raw2026 = serializeTahunSelection(2025, 2026);
  assert.equal(parseStoredTahunSelection(raw2026, 2026), 2025);

  // Calendar rolls over to 2027 -> automatically defaults to 2027 instead of trapping user in 2026!
  const rawSavedIn2026 = serializeTahunSelection(2026, 2026);
  assert.equal(parseStoredTahunSelection(rawSavedIn2026, 2027), 2027);

  assert.equal(getDefaultAnchorDateForTahun(2026, '2026-11-30'), '2026-11-30');
  assert.equal(getDefaultAnchorDateForTahun(2027, '2026-11-30'), '2027-01-01');
  assert.equal(formatTahunAnggaranLabel(2026, 2026), 'TA 2026 (Berjalan)');
  assert.equal(formatTahunAnggaranLabel(2025, 2026), 'TA 2025 (Arsip)');
  assert.equal(formatTahunAnggaranLabel(2027, 2026), 'TA 2027 (Perencanaan)');
});
