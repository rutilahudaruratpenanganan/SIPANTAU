import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDonutArcs,
  computeDailyActivityForMonth,
  computeExecutiveSummary,
  formatPersenId,
  formatRupiahCompact,
  getSelectableMonthOptions,
} from './executiveSummaryLogic.ts';
import type {
  AgendaEvent,
  PaketPekerjaan,
  Personel,
  RekeningAnggaran,
  SubKegiatanMaster,
  SuratMasuk,
} from '../types/index.ts';

const SAMPLE_PERSONEL: Personel[] = [
  { id: 'p1', nama: 'Budi Santoso, ST', jabatan: 'Staf', peran: 'staf' },
  { id: 'p2', nama: 'Siti Aminah, SH', jabatan: 'Staf', peran: 'staf' },
];

const SAMPLE_SURAT: SuratMasuk[] = [
  {
    id: 's1',
    nomorSurat: '001/A/2026',
    tanggalSurat: '2026-03-10',
    tanggalDiterima: '2026-03-11',
    asalSurat: 'Pengembang A',
    perihal: 'Permohonan Rekomendasi',
    sifat: 'Penting',
    penerimaDisposisiIds: ['p1'],
    penerimaDisposisiNama: ['Budi Santoso, ST'],
    tenggatWaktu: '2026-03-20',
    tahapSaatIni: 7,
    statusSelesai: true,
    riwayatTindakLanjut: [],
    fileSuratKeluar: {
      nama: 'sk1.pdf',
      ukuran: '100 KB',
      tipe: 'application/pdf',
      tanggalUnggah: '2026-03-19',
      pengunggah: 'Budi Santoso, ST',
    },
    createdAt: '2026-03-11T08:00:00Z',
    updatedAt: '2026-03-19T08:00:00Z',
  },
  {
    id: 's2',
    nomorSurat: '002/B/2026',
    tanggalSurat: '2026-11-15',
    tanggalDiterima: '2026-11-16',
    asalSurat: 'Dinas X',
    perihal: 'Undangan Rakor',
    sifat: 'Segera',
    penerimaDisposisiIds: [],
    penerimaDisposisiNama: [],
    tenggatWaktu: '2026-11-25', // overdue relative to 2026-12-01
    tahapSaatIni: 2,
    statusSelesai: false,
    riwayatTindakLanjut: [],
    createdAt: '2026-11-16T08:00:00Z',
    updatedAt: '2026-11-16T08:00:00Z',
  },
  {
    id: 's3',
    nomorSurat: '003/C/2026',
    tanggalSurat: '2026-11-28',
    tanggalDiterima: '2026-11-29',
    asalSurat: 'Warga Y',
    perihal: 'Klarifikasi PSU',
    sifat: 'Biasa',
    penerimaDisposisiIds: ['p1', 'p2'],
    penerimaDisposisiNama: ['Budi Santoso, ST', 'Siti Aminah, SH'],
    tenggatWaktu: '2026-12-03', // within 3 days of 2026-12-01
    tahapSaatIni: 4,
    statusSelesai: false,
    riwayatTindakLanjut: [],
    createdAt: '2026-11-29T08:00:00Z',
    updatedAt: '2026-11-29T08:00:00Z',
  },
];

const SAMPLE_AGENDA: AgendaEvent[] = [
  {
    id: 'a1',
    judul: 'Rapat Progres',
    kategori: 'Rapat Koordinasi',
    tanggal: '2026-12-01',
    sepanjangHari: false,
    jamMulai: '13:00',
    jamSelesai: '15:00',
    lokasi: 'Ruang Rapat',
    pesertaIds: ['p1'],
    pesertaNama: ['Budi Santoso, ST'],
    status: 'terjadwal',
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Budi Santoso, ST',
    createdAt: '2026-11-30',
    updatedAt: '2026-11-30',
  },
  {
    id: 'a2',
    judul: 'Tinjauan Lapangan A',
    kategori: 'Tinjauan Lapangan',
    tanggal: '2026-12-05',
    sepanjangHari: false,
    jamMulai: '09:00',
    jamSelesai: '12:00',
    lokasi: 'Lokasi A',
    pesertaIds: ['p2'],
    pesertaNama: ['Siti Aminah, SH'],
    status: 'dijadwalkan_ulang',
    dibuatOlehId: 'p2',
    dibuatOlehNama: 'Siti Aminah, SH',
    createdAt: '2026-11-30',
    updatedAt: '2026-11-30',
  },
  {
    id: 'a3',
    judul: 'Audiensi Dibatalkan',
    kategori: 'Audiensi',
    tanggal: '2026-11-20',
    sepanjangHari: true,
    jamMulai: '08:00',
    jamSelesai: '16:00',
    lokasi: 'Aula',
    pesertaIds: ['p1'],
    pesertaNama: ['Budi Santoso, ST'],
    status: 'dibatalkan',
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Budi Santoso, ST',
    createdAt: '2026-11-18',
    updatedAt: '2026-11-19',
  },
];

const SAMPLE_REKENING: RekeningAnggaran[] = [
  {
    id: 'rek1',
    kodeRekening: '5.1.02.02.01.0001',
    uraian: 'Belanja Jasa Konsultansi',
    subKegiatan: 'Pengawasan Perumahan',
    tahunAnggaran: 2026,
    paguAnggaran: 100_000_000,
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Budi',
    createdAt: '2026-01-10',
    updatedAt: '2026-01-10',
  },
];

const SAMPLE_PAKET: PaketPekerjaan[] = [
  {
    id: 'pkt1',
    rekeningId: 'rek1',
    kodeRekening: '5.1.02.02.01.0001',
    namaRekening: 'Belanja Jasa Konsultansi',
    namaKegiatan: 'Pengawasan 1',
    subKegiatan: 'Pengawasan Perumahan',
    pekerjaan: 'Paket Konsultan A',
    jenisPelaksanaan: 'Badan Usaha',
    tahunAnggaran: 2026,
    nilaiAnggaran: 100_000_000,
    nilaiKontrak: 60_000_000,
    tanggalMulai: '2026-03-01',
    tenggatWaktu: '2026-06-01',
    tanggalSelesai: '2026-05-25',
    skemaPembayaran: 'Sekaligus',
    statusPencairan: 'Sudah',
    tahapan: [
      { id: 't1', urutan: 1, nama: 'Tahap 1', status: 'selesai' },
      { id: 't2', urutan: 2, nama: 'Tahap 2', status: 'selesai' },
    ],
    dibuatOlehId: 'p1',
    dibuatOlehNama: 'Budi',
    createdAt: '2026-03-01',
    updatedAt: '2026-05-25',
  },
  {
    id: 'pkt2',
    rekeningId: 'rek1',
    kodeRekening: '5.1.02.02.01.0001',
    namaRekening: 'Belanja Jasa Konsultansi',
    namaKegiatan: 'Pengawasan 2',
    subKegiatan: 'Pengawasan Perumahan',
    pekerjaan: 'Paket Konsultan B',
    jenisPelaksanaan: 'Perorangan',
    tahunAnggaran: 2026,
    nilaiAnggaran: 100_000_000,
    nilaiKontrak: 30_000_000,
    tanggalMulai: '2026-10-01',
    tenggatWaktu: '2026-12-20',
    skemaPembayaran: 'Termin',
    terminPencairan: [
      { id: 'tm1', urutan: 1, nama: 'T1', persentase: 50, status: 'Sudah' },
      { id: 'tm2', urutan: 2, nama: 'T2', persentase: 50, status: 'Belum' },
    ],
    tahapan: [
      { id: 't1', urutan: 1, nama: 'Tahap 1', status: 'selesai' },
      { id: 't2', urutan: 2, nama: 'Tahap 2', status: 'sedang_berjalan' },
    ],
    dibuatOlehId: 'p2',
    dibuatOlehNama: 'Siti',
    createdAt: '2026-10-01',
    updatedAt: '2026-11-15',
  },
];

test('buildDonutArcs computes contiguous SVG offsets and handles empty totals safely', () => {
  const emptyArcs = buildDonutArcs([
    { key: 'a', label: 'A', count: 0, color: '#000' },
    { key: 'b', label: 'B', count: 0, color: '#111' },
  ]);
  assert.equal(emptyArcs[0].pct, 0);
  assert.equal(emptyArcs[0].dashLength, 0);

  const arcs = buildDonutArcs(
    [
      { key: 'a', label: 'A', count: 1, color: '#000' },
      { key: 'b', label: 'B', count: 3, color: '#111' },
    ],
    50
  );
  const circumference = 2 * Math.PI * 50;
  assert.equal(arcs[0].pct, 25);
  assert.equal(arcs[1].pct, 75);
  assert.ok(Math.abs(arcs[0].dashLength - circumference * 0.25) < 1e-6);
  assert.ok(Math.abs(arcs[1].dashOffset - -arcs[0].dashLength) < 1e-6);
});

test('formatRupiahCompact formats Miliar, Juta, and Ribuan cleanly without truncation', () => {
  assert.equal(formatRupiahCompact(2_037_119_980), 'Rp 2,04 M');
  assert.equal(formatRupiahCompact(541_747_830), 'Rp 542 Jt');
  assert.equal(formatRupiahCompact(45_500_000), 'Rp 45,5 Jt');
  assert.equal(formatRupiahCompact(750_000), 'Rp 750.000');
  assert.equal(formatRupiahCompact(0), 'Rp 0');
});

test('computeExecutiveSummary aggregates Persuratan, Agenda, Pekerjaan, and Monthly Trend accurately', () => {
  const summary = computeExecutiveSummary({
    suratList: SAMPLE_SURAT,
    agendaList: SAMPLE_AGENDA,
    paketList: SAMPLE_PAKET,
    rekeningList: SAMPLE_REKENING,
    personelList: SAMPLE_PERSONEL,
    todayIso: '2026-12-01',
  });

  // Persuratan checks
  assert.equal(summary.persuratan.total, 3);
  assert.equal(summary.persuratan.selesai, 1);
  assert.equal(summary.persuratan.aktif, 2);
  assert.equal(summary.persuratan.perluDisposisi, 1);
  assert.equal(summary.persuratan.sedangDiproses, 1);
  assert.equal(summary.persuratan.denganSuratKeluar, 1);
  assert.equal(summary.persuratan.terlambatTenggat, 1);
  assert.equal(summary.persuratan.mendekatiTenggat, 1);
  assert.equal(summary.persuratan.persentaseSelesai, 33);
  assert.equal(summary.persuratan.tahapDistribution.find((t) => t.id === 7)?.selesaiCount, 1);
  assert.equal(summary.persuratan.tahapDistribution.find((t) => t.id === 4)?.aktifCount, 1);
  assert.equal(summary.persuratan.personelBreakdown[0].nama, 'Budi Santoso, ST');
  assert.equal(summary.persuratan.personelBreakdown[0].total, 2);
  assert.equal(summary.persuratan.personelBreakdown[0].aktif, 1);
  assert.equal(summary.persuratan.personelBreakdown[0].selesai, 1);

  // Agenda checks
  assert.equal(summary.agenda.total, 3);
  assert.equal(summary.agenda.aktifTotal, 2);
  assert.equal(summary.agenda.terjadwal, 1);
  assert.equal(summary.agenda.dijadwalkanUlang, 1);
  assert.equal(summary.agenda.dibatalkan, 1);
  assert.equal(summary.agenda.hariIni, 1);
  assert.equal(summary.agenda.hariIniAktif, 1);
  assert.equal(summary.agenda.tujuhHariKeDepan, 1);
  assert.equal(summary.agenda.upcomingEvents.length, 2);

  // Pekerjaan & shared Pagu checks (1 Kode Rekening = 1 Pagu = 100jt, never 200jt!)
  assert.equal(summary.pekerjaan.totalPaket, 2);
  assert.equal(summary.pekerjaan.jumlahRekeningUnik, 1);
  assert.equal(summary.pekerjaan.totalAnggaran, 100_000_000);
  assert.equal(summary.pekerjaan.totalNilaiKontrak, 90_000_000);
  assert.equal(summary.pekerjaan.totalNilaiSudahCair, 75_000_000); // 60jt + 50% of 30jt
  assert.equal(summary.pekerjaan.sisaPaguTotal, 10_000_000);
  assert.equal(summary.pekerjaan.persentaseKontrakDariPagu, 90);
  assert.equal(summary.pekerjaan.persentaseCairDariKontrak, 83);
  assert.equal(summary.pekerjaan.persentaseCairDariPagu, 75);
  assert.equal(summary.pekerjaan.selesai, 1);
  assert.equal(summary.pekerjaan.sedangBerjalan, 1);
  assert.equal(summary.pekerjaan.rataRataProgres, 88); // (100 + 75) / 2 rounded

  // Monthly activity checks (March index 2 = 1 surat, Nov index 10 = 2 surat + 1 agenda, Dec index 11 = 2 agenda)
  assert.equal(summary.monthlyActivity[2].suratCount, 1);
  assert.equal(summary.monthlyActivity[10].suratCount, 2);
  assert.equal(summary.monthlyActivity[10].agendaCount, 1);
  assert.equal(summary.monthlyActivity[11].agendaCount, 2);
});

test('computeExecutiveSummary handles empty fiscal year gracefully with zero division errors', () => {
  const empty = computeExecutiveSummary({
    suratList: [],
    agendaList: [],
    paketList: [],
    rekeningList: [],
    personelList: SAMPLE_PERSONEL,
    todayIso: '2027-01-05',
  });

  assert.equal(empty.persuratan.total, 0);
  assert.equal(empty.persuratan.persentaseSelesai, 0);
  assert.equal(empty.agenda.total, 0);
  assert.equal(empty.agenda.persentaseAktif, 0);
  assert.equal(empty.pekerjaan.totalPaket, 0);
  assert.equal(empty.pekerjaan.totalAnggaran, 0);
  assert.equal(empty.pekerjaan.persentaseKontrakDariPagu, 0);
  assert.equal(empty.maxMonthlyValue, 1);
});

test('getSelectableMonthOptions and computeDailyActivityForMonth compute accurate daily bars per selected month', () => {
  const { options, defaultMonthKey } = getSelectableMonthOptions({
    suratList: SAMPLE_SURAT,
    agendaList: SAMPLE_AGENDA,
    activeTahun: 2026,
    todayIso: '2026-12-01',
  });

  assert.equal(options.length, 12);
  assert.equal(options[10].monthKey, '2026-11');
  assert.equal(options[10].suratCount, 2);
  assert.equal(options[10].agendaCount, 1);
  assert.equal(options[11].monthKey, '2026-12');
  assert.equal(options[11].agendaCount, 2);
  assert.equal(defaultMonthKey, '2026-12');

  const novDaily = computeDailyActivityForMonth({
    suratList: SAMPLE_SURAT,
    agendaList: SAMPLE_AGENDA,
    monthKey: '2026-11',
  });
  assert.equal(novDaily.monthLabel, 'November 2026');
  assert.equal(novDaily.daysInMonth, 30);
  assert.equal(novDaily.totalSurat, 2);
  assert.equal(novDaily.totalAgenda, 1);
  assert.equal(novDaily.days[15].suratCount, 1); // 2026-11-16
  assert.equal(novDaily.days[19].agendaCount, 1); // 2026-11-20
  assert.equal(novDaily.days[28].suratCount, 1); // 2026-11-29
});

test('computeSubKegiatanRingkasan calculates pagu total, pagu per sub kegiatan, and 2-decimal capaian percentages accurately', () => {
  const subMaster: SubKegiatanMaster[] = [
    {
      id: 'sub1',
      kodeSubKegiatan: '1.04.02.2.05.01',
      nama: 'Fasilitasi Pengelolaan Kelembagaan dan Pemilik/Penghuni Rumah Susun',
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Budi',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'sub2',
      kodeSubKegiatan: '1.04.02.2.05.02',
      nama: 'Pengawasan dan Pengendalian Pembangunan Perumahan',
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Budi',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];

  const rekList: RekeningAnggaran[] = [
    {
      id: 'r1',
      kodeRekening: '1.04.02.2.05.01.5.1.2.01.01.0052',
      uraian: 'Belanja Makanan dan Minuman Rapat',
      subKegiatan: 'Fasilitasi Pengelolaan Kelembagaan dan Pemilik/Penghuni Rumah Susun',
      tahunAnggaran: 2026,
      paguAnggaran: 200_000_000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Budi',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'r2',
      kodeRekening: '1.04.02.2.05.01.5.1.2.02.01.0029',
      uraian: 'Belanja Jasa Tenaga Ahli',
      subKegiatan: 'Fasilitasi Pengelolaan Kelembagaan dan Pemilik/Penghuni Rumah Susun',
      tahunAnggaran: 2026,
      paguAnggaran: 1_000_000_000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Budi',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'r3',
      kodeRekening: '1.04.02.2.05.02.5.1.2.02.01.0001',
      uraian: 'Belanja Jasa Konsultansi Pengawasan',
      subKegiatan: 'Pengawasan dan Pengendalian Pembangunan Perumahan',
      tahunAnggaran: 2026,
      paguAnggaran: 800_000_000,
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Budi',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];

  const pkts: PaketPekerjaan[] = [
    {
      id: 'pk1',
      rekeningId: 'r1',
      kodeRekening: '1.04.02.2.05.01.5.1.2.01.01.0052',
      namaKegiatan: 'Rakor PPPSRS',
      subKegiatan: 'Fasilitasi Pengelolaan Kelembagaan dan Pemilik/Penghuni Rumah Susun',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 200_000_000,
      nilaiKontrak: 150_000_000,
      tanggalMulai: '2026-02-01',
      tenggatWaktu: '2026-10-01',
      skemaPembayaran: 'Sekaligus',
      statusPencairan: 'Sudah',
      tahapan: [{ id: 't1', urutan: 1, nama: 'T1', status: 'selesai' }],
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Budi',
      createdAt: '2026-02-01',
      updatedAt: '2026-02-01',
    },
    {
      id: 'pk2',
      rekeningId: 'r2',
      kodeRekening: '1.04.02.2.05.01.5.1.2.02.01.0029',
      namaKegiatan: 'Tenaga Ahli Rusun',
      subKegiatan: 'Fasilitasi Pengelolaan Kelembagaan dan Pemilik/Penghuni Rumah Susun',
      jenisPelaksanaan: 'Perorangan',
      tahunAnggaran: 2026,
      nilaiAnggaran: 1_000_000_000,
      nilaiKontrak: 883_910_625,
      tanggalMulai: '2026-01-05',
      tenggatWaktu: '2026-12-31',
      skemaPembayaran: 'Termin',
      terminPencairan: [
        { id: 'tm1', urutan: 1, nama: 'Termin 1', nilaiRupiah: 501_732_330, status: 'Sudah' },
        { id: 'tm2', urutan: 2, nama: 'Termin 2', nilaiRupiah: 382_178_295, status: 'Belum' },
      ],
      tahapan: [{ id: 't1', urutan: 1, nama: 'T1', status: 'sedang_berjalan' }],
      dibuatOlehId: 'p1',
      dibuatOlehNama: 'Budi',
      createdAt: '2026-01-05',
      updatedAt: '2026-07-01',
    },
    {
      id: 'pk3',
      rekeningId: 'r3',
      kodeRekening: '1.04.02.2.05.02.5.1.2.02.01.0001',
      namaKegiatan: 'Pengawasan Proyek',
      subKegiatan: 'Pengawasan dan Pengendalian Pembangunan Perumahan',
      jenisPelaksanaan: 'Badan Usaha',
      tahunAnggaran: 2026,
      nilaiAnggaran: 800_000_000,
      nilaiKontrak: 400_000_000,
      tanggalMulai: '2026-03-01',
      tenggatWaktu: '2026-11-30',
      skemaPembayaran: 'Sekaligus',
      statusPencairan: 'Sudah',
      tahapan: [{ id: 't1', urutan: 1, nama: 'T1', status: 'selesai' }],
      dibuatOlehId: 'p2',
      dibuatOlehNama: 'Siti',
      createdAt: '2026-03-01',
      updatedAt: '2026-08-01',
    },
  ];

  const summary = computeExecutiveSummary({
    suratList: [],
    agendaList: [],
    paketList: pkts,
    rekeningList: rekList,
    subKegiatanList: subMaster,
    personelList: SAMPLE_PERSONEL,
    todayIso: '2026-12-01',
  });

  const sk = summary.pekerjaan.subKegiatanRingkasan;
  assert.equal(sk.jumlahSubKegiatan, 2);
  assert.equal(sk.paguTotal, 2_000_000_000);
  assert.equal(sk.totalSudahCair, 1_051_732_330);
  assert.equal(sk.sisaPagu, 948_267_670);
  assert.equal(sk.persentaseCapaianTotal, 52.59);
  assert.equal(formatPersenId(sk.persentaseCapaianTotal), '52,59%');

  const item1 = sk.items[0];
  assert.equal(item1.kodeSubKegiatan, '1.04.02.2.05.01');
  assert.equal(item1.paguTotal, 1_200_000_000);
  assert.equal(item1.totalSudahCair, 651_732_330);
  assert.equal(item1.sisaPagu, 548_267_670);
  assert.equal(item1.persentaseCapaian, 54.31);
  assert.equal(formatPersenId(item1.persentaseCapaian), '54,31%');

  const item2 = sk.items[1];
  assert.equal(item2.kodeSubKegiatan, '1.04.02.2.05.02');
  assert.equal(item2.paguTotal, 800_000_000);
  assert.equal(item2.totalSudahCair, 400_000_000);
  assert.equal(item2.persentaseCapaian, 50);
  assert.equal(formatPersenId(item2.persentaseCapaian), '50,00%');
});
