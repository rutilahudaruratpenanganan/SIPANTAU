import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import type {
  AgendaEvent,
  PaketPekerjaan,
  PejabatConfig,
  RekeningAnggaran,
  SuratMasuk,
} from '../types/index.ts';
import { buildXlsxUint8Array } from './xlsxBuilder.ts';
import {
  buildAgendaRekapXlsxSheets,
  buildPekerjaanKartuXlsxSheets,
  buildPekerjaanRekapXlsxSheets,
  buildPersuratanRekapXlsxSheets,
} from './xlsxReports.ts';
import {
  calculatePekerjaanStats,
  summarizePaketByJenis,
  summarizePaketByTahunAnggaran,
  summarizeRekeningAnggaran,
} from './pekerjaanLogic.ts';

const SAMPLE_PEJABAT: PejabatConfig = {
  kepalaDinas: {
    nama: 'Luthfi Firdaus, ST., M.Si.',
    nip: '19781001 200312 1 005',
    jabatan: 'Kepala Dinas',
    instansi: 'Dinas Perumahan dan Kawasan Permukiman',
  },
  kepalaBidang: {
    nama: 'Rino Novian Subhan, ST',
    nip: '19771107 200902 1 001',
    jabatan: 'Kepala Bidang Perumahan',
  },
  ketuaTim: {
    nama: 'Yuliani, ST',
    nip: '19840226 201101 2 003',
    jabatan: 'Ketua Tim Pengawasan dan Pengendalian Perumahan',
  },
};

const SAMPLE_REKENING: RekeningAnggaran[] = [
  {
    id: 'rek-1',
    kodeRekening: '1.04.02.2.05.0001 5.1.02.01.001.00052',
    uraian: 'Belanja Makanan & Minuman Rapat',
    tahunAnggaran: 2026,
    paguAnggaran: 100_230_000,
    subKegiatan: 'Koordinasi & Sinkronisasi',
    isMakananMinuman: true,
    maminRincian: [
      {
        id: 'mr-1',
        uraian: 'Kudapan (Snack)',
        spesifikasi: 'Snack Box',
        volume: 1010,
        satuan: 'Dus',
        hargaSatuan: 21_000,
      },
      {
        id: 'mr-2',
        uraian: 'Makan Berat',
        spesifikasi: 'Nasi Box',
        volume: 1010,
        satuan: 'Dus',
        hargaSatuan: 45_000,
      },
    ],
    dibuatOlehId: 'u-1',
    dibuatOlehNama: 'Yuliani, ST',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const SAMPLE_PAKET: PaketPekerjaan[] = [
  {
    id: 'pkt-1',
    namaKegiatan: 'Rapat Koordinasi & Pengawasan',
    subKegiatan: 'Koordinasi & Sinkronisasi',
    pekerjaan: 'Pengadaan Konsumsi Rapat <Triwulan I & II>',
    rekeningId: 'rek-1',
    kodeRekening: '1.04.02.2.05.0001 5.1.02.01.001.00052',
    namaRekening: 'Belanja Makanan & Minuman Rapat',
    tahunAnggaran: 2026,
    nilaiAnggaran: 100_230_000,
    nilaiKontrak: 19_800_000,
    jenisPelaksanaan: 'Badan Usaha',
    skemaKontrak: 'Katalog',
    skemaPembayaran: 'Termin',
    terminPencairan: [
      {
        id: 'tr-1',
        urutan: 1,
        nama: 'Termin 1',
        persentase: 50,
        nilaiRupiah: 9_900_000,
        status: 'Sudah',
        tanggalCair: '2026-03-10',
      },
      {
        id: 'tr-2',
        urutan: 2,
        nama: 'Termin 2',
        persentase: 50,
        nilaiRupiah: 9_900_000,
        status: 'Belum',
      },
    ],
    mekanismePencairan: 'Langsung (LS)',
    picNama: 'Chafidz Ginanjar, ST',
    penyedia: 'CV Maju Jaya',
    kodeRup: 'RUP-2026-001',
    nomorKontrak: '027/SPK-01/DPKP/2026',
    tanggalMulai: '2026-02-01',
    tenggatWaktu: '2026-05-01',
    maminPemakaian: [
      {
        id: 'mp-1',
        rekeningRincianId: 'mr-1',
        uraian: 'Kudapan (Snack)',
        volume: 300,
        satuan: 'Dus',
        hargaSatuan: 21_000,
        hargaRealisasi: 21_000,
      },
    ],
    tahapan: [
      {
        id: 'th-1',
        urutan: 1,
        nama: 'Persiapan & KAK',
        status: 'selesai',
        tanggalTarget: '2026-02-05',
        tanggalSelesai: '2026-02-04',
        catatan: 'Dokumen lengkap',
      },
      {
        id: 'th-2',
        urutan: 2,
        nama: 'Pelaksanaan Pekerjaan',
        status: 'sedang_berjalan',
        tanggalTarget: '2026-04-20',
      },
    ],
    catatan: 'Pastikan BAST ditandatangani sebelum akhir bulan.',
    dibuatOlehId: 'u-1',
    dibuatOlehNama: 'Yuliani, ST',
    createdAt: '2026-02-01T00:00:00.000Z',
    updatedAt: '2026-03-10T00:00:00.000Z',
  },
  {
    id: 'pkt-2',
    namaKegiatan: 'Pendataan PSU Perumahan',
    subKegiatan: 'Koordinasi & Sinkronisasi',
    pekerjaan: 'Tenaga Ahli Pendataan',
    rekeningId: 'rek-1',
    kodeRekening: '1.04.02.2.05.0001 5.1.02.01.001.00052',
    namaRekening: 'Belanja Makanan & Minuman Rapat',
    tahunAnggaran: 2026,
    nilaiAnggaran: 100_230_000,
    nilaiKontrak: 15_000_000,
    jenisPelaksanaan: 'Perorangan',
    skemaKontrak: 'Pengadaan Langsung',
    skemaPembayaran: 'Sekaligus',
    statusPencairan: 'Sudah',
    tanggalPencairan: '2026-04-02',
    mekanismePencairan: 'Ganti Uang Persediaan (GU)',
    picNama: 'Eva Faoziah Alli, ST',
    tanggalMulai: '2026-03-01',
    tenggatWaktu: '2026-04-15',
    tahapan: [
      {
        id: 'th-3',
        urutan: 1,
        nama: 'Serah Terima Laporan',
        status: 'selesai',
        tanggalTarget: '2026-04-10',
        tanggalSelesai: '2026-04-10',
      },
    ],
    dibuatOlehId: 'u-1',
    dibuatOlehNama: 'Yuliani, ST',
    createdAt: '2026-03-01T00:00:00.000Z',
    updatedAt: '2026-04-10T00:00:00.000Z',
  },
];

async function unzipSheetXml(bytes: Uint8Array): Promise<{
  files: string[];
  sheet1: string;
  styles: string;
  workbook: string;
}> {
  const zip = await JSZip.loadAsync(bytes);
  const files = Object.keys(zip.files);
  const sheet1 = await zip.file('xl/worksheets/sheet1.xml')!.async('string');
  const styles = await zip.file('xl/styles.xml')!.async('string');
  const workbook = await zip.file('xl/workbook.xml')!.async('string');
  return { files, sheet1, styles, workbook };
}

function assertF4And1CmMargins(sheetXml: string, expectedOrientation: 'landscape' | 'portrait') {
  assert.match(sheetXml, /<sheetPr><pageSetUpPr fitToPage="1"\/><\/sheetPr>/);
  assert.match(
    sheetXml,
    /<pageMargins left="0\.393701" right="0\.393701" top="0\.393701" bottom="0\.393701"/
  );
  assert.match(sheetXml, /paperSize="14"/);
  assert.match(sheetXml, /paperWidth="215mm"/);
  assert.match(sheetXml, /paperHeight="330mm"/);
  assert.match(sheetXml, new RegExp(`orientation="${expectedOrientation}"`));
  assert.match(sheetXml, /fitToWidth="1" fitToHeight="0"/);
}

test('Pekerjaan Rekap XLSX produces valid OOXML with F4 landscape, 1 cm margins, KOP, summaries, and escaped text', async () => {
  const todayIso = '2026-04-20';
  const stats = calculatePekerjaanStats(SAMPLE_PAKET, todayIso, SAMPLE_REKENING, {
    includeAllMasterRekening: true,
  });
  const sheets = buildPekerjaanRekapXlsxSheets({
    items: SAMPLE_PAKET,
    rekeningList: SAMPLE_REKENING,
    pejabatConfig: SAMPLE_PEJABAT,
    todayIso,
    stats,
    tahunSummaries: summarizePaketByTahunAnggaran(SAMPLE_PAKET, todayIso, SAMPLE_REKENING),
    rekeningSummaries: summarizeRekeningAnggaran(SAMPLE_REKENING, SAMPLE_PAKET, todayIso),
    jenisSummaries: summarizePaketByJenis(SAMPLE_PAKET, todayIso, SAMPLE_REKENING),
    activeFilterLabels: ['TA 2026', 'Pelaksanaan: Badan Usaha'],
    printedDateText: '20 April 2026',
  });

  const bytes = await buildXlsxUint8Array(sheets);
  const { files, sheet1, styles } = await unzipSheetXml(bytes);

  assert.ok(files.includes('[Content_Types].xml'));
  assert.ok(files.includes('xl/workbook.xml'));
  assert.ok(files.includes('xl/styles.xml'));
  assert.ok(files.includes('xl/worksheets/sheet1.xml'));

  assertF4And1CmMargins(sheet1, 'landscape');
  assert.match(styles, /formatCode="&quot;Rp&quot; #,##0"/);
  assert.match(sheet1, /PEMERINTAH KOTA BANDUNG/);
  assert.match(sheet1, /DINAS PERUMAHAN DAN KAWASAN PERMUKIMAN/);
  assert.match(sheet1, /LAPORAN PEMANTAUAN KEGIATAN &amp; PEKERJAAN/);
  assert.match(sheet1, /RINGKASAN PER TAHUN ANGGARAN/);
  assert.match(sheet1, /RINGKASAN PAGU PER KODE REKENING/);
  assert.match(sheet1, /Pengadaan Konsumsi Rapat &lt;Triwulan I &amp; II&gt;/);
  assert.match(sheet1, /<v>100230000<\/v>/);
  assert.match(sheet1, /<v>19800000<\/v>/);
  assert.match(sheet1, /NIP\. 19771107 200902 1 001/);
  assert.match(sheet1, /NIP\. 19840226 201101 2 003/);
});

test('Kartu Kendali XLSX uses F4 portrait, 1 cm margins, and inserts manual page break between cards', async () => {
  const todayIso = '2026-04-20';
  const sheets = buildPekerjaanKartuXlsxSheets({
    items: SAMPLE_PAKET,
    rekeningList: SAMPLE_REKENING,
    pejabatConfig: SAMPLE_PEJABAT,
    todayIso,
    includeTahapan: true,
    includeTtd: true,
    printedDateText: '20 April 2026',
  });

  const bytes = await buildXlsxUint8Array(sheets);
  const { sheet1 } = await unzipSheetXml(bytes);

  assertF4And1CmMargins(sheet1, 'portrait');
  assert.match(sheet1, /KARTU KENDALI PELAKSANAAN KEGIATAN &amp; PEKERJAAN/);
  assert.match(sheet1, /RINCIAN TERMIN PEMBAYARAN/);
  assert.match(sheet1, /RINCIAN ALUR TAHAPAN PEKERJAAN/);
  assert.match(sheet1, /<rowBreaks count="1" manualBreakCount="1"><brk id="\d+" max="16383" man="1"\/><\/rowBreaks>/);
});

test('Persuratan Rekap XLSX produces F4 landscape, 1 cm margins, KOP, history, and TTD', async () => {
  const suratSample: SuratMasuk[] = [
    {
      id: 'srt-1',
      nomorSurat: '005/UND-WASDAL/2026',
      tanggalSurat: '2026-04-10',
      tanggalDiterima: '2026-04-11',
      asalSurat: 'Sekretariat Daerah',
      perihal: 'Undangan Rapat & Evaluasi',
      sifat: 'Penting',
      tanggalDisposisi: '2026-04-11',
      tenggatWaktu: '2026-04-15',
      penerimaDisposisiIds: ['p-1'],
      penerimaDisposisiNama: ['Chafidz Ginanjar, ST'],
      instruksiDisposisi: 'Hadiri dan laporkan hasilnya',
      tahapSaatIni: 4,
      statusSelesai: false,
      createdAt: '2026-04-11T09:00:00.000Z',
      updatedAt: '2026-04-11T09:00:00.000Z',
      riwayatTindakLanjut: [
        {
          id: 'r-1',
          tahapId: 3,
          tahapNama: 'Disposisi Ketua Tim',
          tanggal: '2026-04-11 09:00',
          aktor: 'Yuliani, ST',
          catatan: 'Diteruskan ke staf pelaksana.',
        },
      ],
    },
  ];

  const sheets = buildPersuratanRekapXlsxSheets({
    suratList: suratSample,
    pejabatConfig: SAMPLE_PEJABAT,
    includeHistory: true,
    printedDateText: '20 April 2026',
  });

  const bytes = await buildXlsxUint8Array(sheets);
  const { sheet1 } = await unzipSheetXml(bytes);

  assertF4And1CmMargins(sheet1, 'landscape');
  assert.match(sheet1, /DAFTAR SURAT MASUK, DISPOSISI, DAN PEMANTAUAN TINDAK LANJUT/);
  assert.match(sheet1, /005\/UND-WASDAL\/2026/);
  assert.match(sheet1, /Diteruskan ke staf pelaksana\./);
  assert.match(sheet1, /Rino Novian Subhan, ST/);
});

test('Agenda Rekap XLSX produces F4 landscape, 1 cm margins, KOP, events, and TTD', async () => {
  const agendaSample: AgendaEvent[] = [
    {
      id: 'ag-1',
      judul: 'Peninjauan Lapangan Perumahan A',
      tanggal: '2026-04-20',
      sepanjangHari: false,
      jamMulai: '09:00',
      jamSelesai: '12:00',
      lokasi: 'Kec. Bojongloa Kidul',
      kategori: 'Tinjauan Lapangan',
      status: 'terjadwal',
      pesertaIds: ['p-1'],
      pesertaNama: ['Chafidz Ginanjar, ST'],
      catatan: 'Bawa berita acara pemeriksaan',
      dibuatOlehId: 'u-1',
      dibuatOlehNama: 'Yuliani, ST',
      createdAt: '2026-04-18T00:00:00.000Z',
      updatedAt: '2026-04-18T00:00:00.000Z',
    },
  ];

  const sheets = buildAgendaRekapXlsxSheets({
    events: agendaSample,
    pejabatConfig: SAMPLE_PEJABAT,
    periodeLabel: 'April 2026',
    printedDateText: '20 April 2026',
  });

  const bytes = await buildXlsxUint8Array(sheets);
  const { sheet1 } = await unzipSheetXml(bytes);

  assertF4And1CmMargins(sheet1, 'landscape');
  assert.match(sheet1, /REKAPITULASI AGENDA KEGIATAN TIM WASDAL/);
  assert.match(sheet1, /Peninjauan Lapangan Perumahan A/);
  assert.match(sheet1, /Kec\. Bojongloa Kidul/);
  assert.match(sheet1, /Yuliani, ST/);
});

test('Pekerjaan Rekap & Kartu Kendali XLSX memisahkan Souvenir/Cendera Mata dengan label tepat dan style tdFuchsia (#FFFDF4FF)', async () => {
  const todayIso = '2026-04-20';
  const rekSouvenir: RekeningAnggaran = {
    id: 'rek-suv-xlsx',
    kodeRekening: '1.04.02.2.05.0001 5.1.02.01.001.00035',
    uraian: 'Belanja Alat/Bahan untuk Kegiatan Kantor- Souvenir/Cendera Mata',
    tahunAnggaran: 2026,
    paguAnggaran: 39_849_000,
    subKegiatan: 'Koordinasi & Sinkronisasi',
    isMakananMinuman: true,
    kategoriBelanja: 'souvenir',
    maminRincian: [
      {
        id: 'mrs-1',
        uraian: 'Goodie Bag',
        spesifikasi: 'Souvenir berlogo',
        volume: 359,
        satuan: 'Buah',
        hargaSatuan: 100_000,
        ppnPersen: 11,
      },
    ],
    dibuatOlehId: 'u-1',
    dibuatOlehNama: 'Yuliani, ST',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const pktSouvenir: PaketPekerjaan = {
    ...SAMPLE_PAKET[0],
    id: 'pkt-suv-xlsx',
    rekeningId: rekSouvenir.id,
    kodeRekening: rekSouvenir.kodeRekening,
    namaRekening: rekSouvenir.uraian,
    pekerjaan: 'Pengadaan Goodie Bag FGD',
    nilaiAnggaran: 39_849_000,
    nilaiKontrak: 22_200_000,
    isMakananMinuman: true,
    kategoriBelanja: 'souvenir',
    maminPemakaian: [
      {
        id: 'mps-1',
        rekeningRincianId: 'mrs-1',
        uraian: 'Goodie Bag',
        spesifikasi: 'Souvenir berlogo',
        volume: 200,
        satuan: 'Buah',
        hargaSatuan: 100_000,
        ppnPersen: 11,
        hargaRealisasi: 111_000,
      },
    ],
  };

  const stats = calculatePekerjaanStats([pktSouvenir], todayIso, [rekSouvenir], {
    includeAllMasterRekening: true,
  });
  const rekapSheets = buildPekerjaanRekapXlsxSheets({
    items: [pktSouvenir],
    rekeningList: [rekSouvenir],
    pejabatConfig: SAMPLE_PEJABAT,
    todayIso,
    stats,
    tahunSummaries: summarizePaketByTahunAnggaran([pktSouvenir], todayIso, [rekSouvenir]),
    rekeningSummaries: summarizeRekeningAnggaran([rekSouvenir], [pktSouvenir], todayIso),
    jenisSummaries: summarizePaketByJenis([pktSouvenir], todayIso, [rekSouvenir]),
    printedDateText: '20 April 2026',
  });
  const rekapBytes = await buildXlsxUint8Array(rekapSheets);
  const rekapUnzip = await unzipSheetXml(rekapBytes);
  assert.match(rekapUnzip.sheet1, /Souvenir\/Cendera Mata \(At Cost\):/);
  assert.doesNotMatch(rekapUnzip.sheet1, /Mamin \(At Cost\):/);

  const kartuSheets = buildPekerjaanKartuXlsxSheets({
    items: [pktSouvenir],
    rekeningList: [rekSouvenir],
    pejabatConfig: SAMPLE_PEJABAT,
    todayIso,
    includeTahapan: false,
    includeTtd: false,
    printedDateText: '20 April 2026',
  });
  const kartuBytes = await buildXlsxUint8Array(kartuSheets);
  const kartuUnzip = await unzipSheetXml(kartuBytes);
  assert.match(kartuUnzip.styles, /rgb="FFFDF4FF"/);
  assert.match(kartuUnzip.sheet1, /Rincian Souvenir\/Cendera Mata \(At Cost \/ SHS\)/);
  assert.match(kartuUnzip.sheet1, /s="45"/);
});

