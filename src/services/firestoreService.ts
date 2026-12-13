import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AgendaEvent,
  AgendaKategori,
  AgendaStatus,
  AkunKredensial,
  DokumenFile,
  JenisPelaksanaan,
  KategoriBelanjaStored,
  NotifikasiDisposisi,
  NotifikasiJenis,
  PaketMaminPemakaianItem,
  PaketPekerjaan,
  PejabatConfig,
  Personel,
  RekeningAnggaran,
  RekeningMaminItem,
  RiwayatTindakLanjut,
  Role,
  SkemaKontrak,
  SkemaPembayaran,
  StatusPencairan,
  StatusTahapPekerjaan,
  SubKegiatanMaster,
  SuratMasuk,
  TahapPekerjaan,
  TahapTindakLanjutId,
  TerminPekerjaan,
} from '../types';
import {
  INITIAL_PEJABAT,
  INITIAL_PERSONEL,
  INITIAL_SURAT_MASUK,
} from '../data/initialData';
import { normalizeRiwayatCatatan } from '../utils/disposisiLogic';
import { buildNotifikasiDocId } from '../utils/notifikasiLogic';
import { extractSubKegiatanPrefix } from '../utils/pekerjaanLogic';
import {
  ALLOWED_PDF_MIME,
  isValidPdfDataUrl,
  isValidPdfOrChunkPointer,
} from '../utils/pdfValidation';

export const INTERNAL_WORKSPACE_ID = 'internal_wasdal';

// Volumetric bounds synchronized verbatim with firebase-blueprint.json & firestore.rules
const LIMITS = {
  ID: 128,
  NAMA: 150,
  NIP: 60,
  JABATAN: 200,
  INSTANSI: 200,
  EMAIL: 150,
  NOMOR_AGENDA: 100,
  NOMOR_SURAT: 150,
  DATE_STR: 40,
  ASAL_SURAT: 250,
  PERIHAL: 1500,
  INSTRUKSI: 1500,
  PERIHAL_KELUAR: 1000,
  FILE_NAMA: 255,
  FILE_DATA_URL: 250000,
  PDF_CHUNK_CHARS: 600000,
  PDF_MAX_CHUNKS: 30,
  MAX_DISPOSISI_ARRAY: 30,
  MAX_RIWAYAT_ARRAY: 50,
  JUDUL_AGENDA: 200,
  LOKASI_AGENDA: 250,
  PESERTA_TAMBAHAN: 300,
  TIME_STR: 10,
  CATATAN_AGENDA: 1500,
  ALASAN_STATUS: 500,
  KEGIATAN_NAMA: 300,
  KODE_RUP: 100,
  PENYEDIA: 200,
  KODE_REKENING: 100,
  URAIAN_REKENING: 300,
  CATATAN_REKENING: 1000,
  MAMIN_URAIAN: 200,
  MAMIN_SPESIFIKASI: 300,
  MAMIN_SATUAN: 40,
  MAX_MAMIN_RINCIAN: 30,
  MAX_TAHAPAN_PEKERJAAN: 30,
  MAX_TERMIN_PEKERJAAN: 20,
  KODE_SUBKEGIATAN: 100,
  SUBKEGIATAN_CATATAN: 500,
};

const pdfMemoryCache = new Map<string, string>();

function clampStr(val: string | undefined, maxLen: number): string {
  if (!val) return '';
  return val.trim().slice(0, maxLen);
}

function formatTimestamp(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString().replace('T', ' ').substring(0, 16);
  }
  if (typeof ts === 'string') return ts;
  return new Date().toISOString().replace('T', ' ').substring(0, 16);
}

function cacheLargePdfLocally(cacheKey: string, dataUrl?: string) {
  if (!dataUrl || !isValidPdfDataUrl(dataUrl)) return;
  if (pdfMemoryCache.size >= 25) {
    const oldestKey = pdfMemoryCache.keys().next().value;
    if (oldestKey) pdfMemoryCache.delete(oldestKey);
  }
  pdfMemoryCache.set(cacheKey, dataUrl);
}

function getCachedPdfLocally(suratId: string, kind: 'masuk' | 'keluar'): string | undefined {
  const legacyKey = `sipantau_pdf_${kind}_${suratId}`;
  return pdfMemoryCache.get(legacyKey);
}

export function clearPdfMemoryCache(): void {
  pdfMemoryCache.clear();
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith('sipantau_pdf_') || k.startsWith('chunked://'))) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    // ignore storage access issues
  }
}

function buildChunkPointer(
  suratId: string,
  kind: 'masuk' | 'keluar',
  totalChunks: number,
  uploadToken: string
): string {
  return `chunked://${suratId}/${kind}/${totalChunks}/${uploadToken}`;
}

export function isChunkedPdfUrl(url?: string): boolean {
  return Boolean(url && url.startsWith('chunked://'));
}

async function persistLargePdfChunks(
  suratId: string,
  kind: 'masuk' | 'keluar',
  dataUrl: string,
  uploadToken: string
): Promise<string> {
  if (!isValidPdfDataUrl(dataUrl)) {
    throw new Error('Berkas PDF tidak valid atau bukan dokumen PDF asli (%PDF-).');
  }
  const totalChunks = Math.ceil(dataUrl.length / LIMITS.PDF_CHUNK_CHARS);
  if (totalChunks > LIMITS.PDF_MAX_CHUNKS) {
    throw new Error(
      'Ukuran berkas PDF terlalu besar untuk disimpan ke Cloud Firestore (maksimal 12 MB).'
    );
  }

  const pointer = buildChunkPointer(suratId, kind, totalChunks, uploadToken);
  const chunksCol = collection(db, 'suratMasuk', suratId, 'berkasChunks');
  const existingSnap = await getDocs(
    query(chunksCol, where('ownerId', '==', INTERNAL_WORKSPACE_ID))
  );

  const batch = writeBatch(db);
  for (const oldDoc of existingSnap.docs) {
    if (oldDoc.data().kind === kind) {
      batch.delete(oldDoc.ref);
    }
  }

  for (let idx = 0; idx < totalChunks; idx++) {
    const start = idx * LIMITS.PDF_CHUNK_CHARS;
    const content = dataUrl.slice(start, start + LIMITS.PDF_CHUNK_CHARS);
    const chunkId = `${kind}_${uploadToken}_${idx}`;
    batch.set(doc(db, 'suratMasuk', suratId, 'berkasChunks', chunkId), {
      ownerId: INTERNAL_WORKSPACE_ID,
      kind,
      chunkIndex: idx,
      totalChunks,
      content,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
  cacheLargePdfLocally(pointer, dataUrl);
  cacheLargePdfLocally(`sipantau_pdf_${kind}_${suratId}`, dataUrl);
  return pointer;
}

export async function loadPdfDataUrlFromFirestore(chunkPointer: string): Promise<string> {
  if (!isValidPdfOrChunkPointer(chunkPointer) || !isChunkedPdfUrl(chunkPointer)) {
    throw new Error('Referensi dokumen PDF tidak valid.');
  }

  const memHit = pdfMemoryCache.get(chunkPointer);
  if (memHit && isValidPdfDataUrl(memHit)) return memHit;

  // Parse chunked://<suratId>/<kind>/<totalChunks>/<token>
  const stripped = chunkPointer.replace('chunked://', '');
  const parts = stripped.split('/');
  const suratId = parts[0];
  const kind = parts[1] as 'masuk' | 'keluar';
  const expectedTotal = Number(parts[2] || '0');
  const token = parts[3] || '';

  if (!suratId || !kind) {
    throw new Error('Referensi dokumen PDF tidak valid.');
  }

  const chunksCol = collection(db, 'suratMasuk', suratId, 'berkasChunks');
  const snap = await getDocs(
    query(chunksCol, where('ownerId', '==', INTERNAL_WORKSPACE_ID))
  );

  const matchingDocs = snap.docs
    .filter((d) => {
      const data = d.data();
      if (data.kind !== kind) return false;
      if (token && snap.docs.some((x) => x.id.startsWith(`${kind}_${token}_`))) {
        return d.id.startsWith(`${kind}_${token}_`);
      }
      return true;
    })
    .sort((a, b) => Number(a.data().chunkIndex) - Number(b.data().chunkIndex));

  if (matchingDocs.length === 0 || (expectedTotal > 0 && matchingDocs.length < expectedTotal)) {
    throw new Error('Sebagian atau seluruh potongan berkas PDF tidak ditemukan di Cloud Firestore.');
  }

  const assembled = matchingDocs.map((d) => String(d.data().content || '')).join('');
  if (!assembled || !isValidPdfDataUrl(assembled)) {
    throw new Error('Isi berkas PDF tidak valid atau rusak.');
  }

  cacheLargePdfLocally(chunkPointer, assembled);
  return assembled;
}

function sanitizeDokumenFile(
  file: DokumenFile,
  suratId: string,
  kind: 'masuk' | 'keluar',
  overrideDataUrl?: string
): Record<string, string> {
  const clean: Record<string, string> = {
    nama: clampStr(file.nama || 'Dokumen.pdf', LIMITS.FILE_NAMA) || 'Dokumen.pdf',
    ukuran: clampStr(file.ukuran || '1.0 MB', LIMITS.DATE_STR) || '1.0 MB',
    tipe: ALLOWED_PDF_MIME,
    tanggalUnggah:
      clampStr(file.tanggalUnggah, LIMITS.DATE_STR) ||
      new Date().toISOString().replace('T', ' ').substring(0, 16),
    pengunggah: clampStr(file.pengunggah || 'Staf', LIMITS.NAMA) || 'Staf',
  };

  const finalUrl = overrideDataUrl !== undefined ? overrideDataUrl : file.dataUrl;
  if (finalUrl) {
    if (!isValidPdfOrChunkPointer(finalUrl)) {
      throw new Error('Format isi berkas harus berupa PDF yang valid (%PDF-).');
    }
    if (finalUrl.length <= LIMITS.FILE_DATA_URL) {
      clean.dataUrl = finalUrl;
    } else {
      cacheLargePdfLocally(`sipantau_pdf_${kind}_${suratId}`, finalUrl);
    }
  }

  return clean;
}

function sanitizePejabatConfig(cfg: PejabatConfig) {
  return {
    kepalaDinas: {
      nama: clampStr(cfg.kepalaDinas.nama, LIMITS.NAMA) || '-',
      nip: clampStr(cfg.kepalaDinas.nip, LIMITS.NIP),
      jabatan: clampStr(cfg.kepalaDinas.jabatan, LIMITS.JABATAN) || 'Kepala Dinas',
      instansi: clampStr(cfg.kepalaDinas.instansi, LIMITS.INSTANSI) || 'DPKP',
    },
    kepalaBidang: {
      nama: clampStr(cfg.kepalaBidang.nama, LIMITS.NAMA) || '-',
      nip: clampStr(cfg.kepalaBidang.nip, LIMITS.NIP),
      jabatan: clampStr(cfg.kepalaBidang.jabatan, LIMITS.JABATAN) || 'Kepala Bidang',
    },
    ketuaTim: {
      nama: clampStr(cfg.ketuaTim.nama, LIMITS.NAMA) || '-',
      nip: clampStr(cfg.ketuaTim.nip, LIMITS.NIP),
      jabatan: clampStr(cfg.ketuaTim.jabatan, LIMITS.JABATAN) || 'Ketua Tim',
    },
  };
}

function sanitizeRiwayat(riwayat: RiwayatTindakLanjut[]): RiwayatTindakLanjut[] {
  return riwayat.slice(-LIMITS.MAX_RIWAYAT_ARRAY).map((r) => {
    const entry: RiwayatTindakLanjut = {
      id: clampStr(r.id, LIMITS.ID) || `r-${Date.now()}`,
      tahapId: r.tahapId,
      tahapNama: clampStr(r.tahapNama, 200),
      tanggal: clampStr(r.tanggal, LIMITS.DATE_STR),
      aktor: clampStr(r.aktor, LIMITS.NAMA),
      catatan: normalizeRiwayatCatatan(clampStr(r.catatan, LIMITS.INSTRUKSI)),
    };
    if (r.fileLampiran) {
      entry.fileLampiran = {
        nama: clampStr(r.fileLampiran.nama, LIMITS.FILE_NAMA),
        ukuran: clampStr(r.fileLampiran.ukuran, LIMITS.DATE_STR),
      };
    }
    return entry;
  });
}

function docToSuratMasuk(id: string, data: Record<string, unknown>): SuratMasuk {
  const fileMasuk = data.fileSuratMasuk as DokumenFile | undefined;
  const fileKeluar = data.fileSuratKeluar as DokumenFile | undefined;

  return {
    id,
    nomorAgenda: (data.nomorAgenda as string) || '',
    nomorSurat: (data.nomorSurat as string) || '',
    tanggalSurat: (data.tanggalSurat as string) || '',
    tanggalDiterima: (data.tanggalDiterima as string) || (data.tanggalSurat as string) || '',
    asalSurat: (data.asalSurat as string) || '',
    perihal: (data.perihal as string) || '',
    sifat: (data.sifat as SuratMasuk['sifat']) || 'Biasa',
    tanggalDisposisi: data.tanggalDisposisi as string | undefined,
    penerimaDisposisiIds: Array.isArray(data.penerimaDisposisiIds)
      ? (data.penerimaDisposisiIds as string[])
      : [],
    penerimaDisposisiNama: Array.isArray(data.penerimaDisposisiNama)
      ? (data.penerimaDisposisiNama as string[])
      : [],
    instruksiDisposisi: data.instruksiDisposisi as string | undefined,
    catatanDisposisiKetuaTim: data.catatanDisposisiKetuaTim as string | undefined,
    tenggatWaktu: data.tenggatWaktu as string | undefined,
    tahapSaatIni: (data.tahapSaatIni as TahapTindakLanjutId) || 1,
    statusSelesai: Boolean(data.statusSelesai),
    tanggalSelesai: data.tanggalSelesai as string | undefined,
    riwayatTindakLanjut: Array.isArray(data.riwayatTindakLanjut)
      ? (data.riwayatTindakLanjut as RiwayatTindakLanjut[]).map((r) => ({
          ...r,
          catatan: normalizeRiwayatCatatan(r.catatan || ''),
        }))
      : [],
    fileSuratMasuk: fileMasuk
      ? {
          ...fileMasuk,
          dataUrl: fileMasuk.dataUrl || getCachedPdfLocally(id, 'masuk'),
        }
      : undefined,
    fileSuratKeluar: fileKeluar
      ? {
          ...fileKeluar,
          dataUrl: fileKeluar.dataUrl || getCachedPdfLocally(id, 'keluar'),
        }
      : undefined,
    nomorSuratKeluar: data.nomorSuratKeluar as string | undefined,
    tanggalSuratKeluar: data.tanggalSuratKeluar as string | undefined,
    perihalSuratKeluar: data.perihalSuratKeluar as string | undefined,
    createdAt: formatTimestamp(data.createdAt),
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

export async function ensureWorkspaceInitialized(): Promise<void> {
  const uid = INTERNAL_WORKSPACE_ID;
  const workspacePath = `workspaces/${uid}`;
  const workspaceRef = doc(db, 'workspaces', uid);

  try {
    const wsSnap = await getDoc(workspaceRef);
    if (!wsSnap.exists() || wsSnap.data()?.seeded !== true) {
      const batch = writeBatch(db);
      const idPrefix = uid;
      const cleanPejabat = sanitizePejabatConfig(INITIAL_PEJABAT);

      batch.set(workspaceRef, {
        ownerId: uid,
        seeded: true,
        ...cleanPejabat,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const idMap = new Map<string, string>();
      for (const p of INITIAL_PERSONEL) {
        const docId = `${idPrefix}_${p.id}`;
        idMap.set(p.id, docId);
        const pPayload: Record<string, unknown> = {
          ownerId: uid,
          nama: clampStr(p.nama, LIMITS.NAMA),
          jabatan: clampStr(p.jabatan, LIMITS.JABATAN),
          peran: p.peran,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (p.nip) pPayload.nip = clampStr(p.nip, LIMITS.NIP);
        if (p.email) pPayload.email = clampStr(p.email, LIMITS.EMAIL);
        if (typeof p.isKetuaTim === 'boolean') pPayload.isKetuaTim = p.isKetuaTim;
        batch.set(doc(db, 'personel', docId), pPayload);
      }

      for (const s of INITIAL_SURAT_MASUK) {
        const docId = `${idPrefix}_${s.id}`;
        const mappedIds = s.penerimaDisposisiIds
          .map((pid) => idMap.get(pid) || pid)
          .slice(0, LIMITS.MAX_DISPOSISI_ARRAY);

        const sPayload: Record<string, unknown> = {
          ownerId: uid,
          nomorSurat: clampStr(s.nomorSurat, LIMITS.NOMOR_SURAT) || 'SM/DPKP',
          tanggalSurat: clampStr(s.tanggalSurat, LIMITS.DATE_STR),
          tanggalDiterima: clampStr(s.tanggalDiterima || s.tanggalSurat, LIMITS.DATE_STR),
          asalSurat: clampStr(s.asalSurat, LIMITS.ASAL_SURAT),
          perihal: clampStr(s.perihal, LIMITS.PERIHAL),
          sifat: s.sifat,
          penerimaDisposisiIds: mappedIds,
          penerimaDisposisiNama: s.penerimaDisposisiNama.slice(0, LIMITS.MAX_DISPOSISI_ARRAY),
          tahapSaatIni: s.tahapSaatIni,
          statusSelesai: Boolean(s.statusSelesai),
          riwayatTindakLanjut: sanitizeRiwayat(s.riwayatTindakLanjut),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (s.nomorAgenda) sPayload.nomorAgenda = clampStr(s.nomorAgenda, LIMITS.NOMOR_AGENDA);
        if (s.tanggalDisposisi) sPayload.tanggalDisposisi = clampStr(s.tanggalDisposisi, LIMITS.DATE_STR);
        if (s.instruksiDisposisi) sPayload.instruksiDisposisi = clampStr(s.instruksiDisposisi, LIMITS.INSTRUKSI);
        if (s.catatanDisposisiKetuaTim) {
          sPayload.catatanDisposisiKetuaTim = clampStr(s.catatanDisposisiKetuaTim, LIMITS.INSTRUKSI);
        }
        if (s.tenggatWaktu) sPayload.tenggatWaktu = clampStr(s.tenggatWaktu, LIMITS.DATE_STR);
        if (s.tanggalSelesai) sPayload.tanggalSelesai = clampStr(s.tanggalSelesai, LIMITS.DATE_STR);
        if (s.fileSuratMasuk) {
          sPayload.fileSuratMasuk = sanitizeDokumenFile(s.fileSuratMasuk, docId, 'masuk');
        }
        if (s.fileSuratKeluar) {
          sPayload.fileSuratKeluar = sanitizeDokumenFile(s.fileSuratKeluar, docId, 'keluar');
        }

        batch.set(doc(db, 'suratMasuk', docId), sPayload);
      }

      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, workspacePath);
  }
}

export function subscribeWorkspace(
  onData: (config: PejabatConfig) => void,
  onError: (err: Error) => void
) {
  const path = `workspaces/${INTERNAL_WORKSPACE_ID}`;
  return onSnapshot(
    doc(db, 'workspaces', INTERNAL_WORKSPACE_ID),
    (snapshot) => {
      if (snapshot.exists()) {
        const d = snapshot.data();
        if (d.kepalaDinas && d.kepalaBidang && d.ketuaTim) {
          onData({
            kepalaDinas: d.kepalaDinas,
            kepalaBidang: d.kepalaBidang,
            ketuaTim: d.ketuaTim,
          });
        }
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribePersonel(
  onData: (list: Personel[]) => void,
  onError: (err: Error) => void
) {
  const path = 'personel';
  const q = query(collection(db, path), where('ownerId', '==', INTERNAL_WORKSPACE_ID));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Personel[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          nama: (d.nama as string) || '',
          nip: d.nip as string | undefined,
          jabatan: (d.jabatan as string) || '',
          peran: (d.peran as Role) || 'staf',
          email: d.email as string | undefined,
          isKetuaTim: typeof d.isKetuaTim === 'boolean' ? d.isKetuaTim : d.peran === 'ketua_tim',
        };
      });
      const roleOrder = (peran: Role): number => {
        if (peran === 'ketua_tim') return 0;
        if (peran === 'administrator') return 1;
        return 2;
      };
      list.sort((a, b) => {
        const cmpRole = roleOrder(a.peran) - roleOrder(b.peran);
        if (cmpRole !== 0) return cmpRole;
        return a.nama.localeCompare(b.nama);
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeSuratMasuk(
  onData: (list: SuratMasuk[]) => void,
  onError: (err: Error) => void
) {
  const path = 'suratMasuk';
  const q = query(collection(db, path), where('ownerId', '==', INTERNAL_WORKSPACE_ID));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((docSnap) =>
        docToSuratMasuk(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      list.sort((a, b) => {
        const cmpDate = (b.tanggalSurat || '').localeCompare(a.tanggalSurat || '');
        if (cmpDate !== 0) return cmpDate;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function createSuratMasukDb(
  suratData: Partial<SuratMasuk>,
  pejabatConfig: PejabatConfig
): Promise<string> {
  const id = `surat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `suratMasuk/${id}`;
  const tanggalSurat =
    clampStr(suratData.tanggalSurat, LIMITS.DATE_STR) ||
    new Date().toISOString().split('T')[0];

  const payload: Record<string, unknown> = {
    ownerId: INTERNAL_WORKSPACE_ID,
    nomorSurat: clampStr(suratData.nomorSurat, LIMITS.NOMOR_SURAT) || 'SM/DPKP',
    tanggalSurat,
    tanggalDiterima: clampStr(suratData.tanggalDiterima, LIMITS.DATE_STR) || tanggalSurat,
    asalSurat: clampStr(suratData.asalSurat, LIMITS.ASAL_SURAT) || '-',
    perihal: clampStr(suratData.perihal, LIMITS.PERIHAL) || '-',
    sifat: suratData.sifat || 'Biasa',
    penerimaDisposisiIds: [],
    penerimaDisposisiNama: [],
    tahapSaatIni: 1,
    statusSelesai: false,
    riwayatTindakLanjut: sanitizeRiwayat([
      {
        id: `r-${Date.now()}-1`,
        tahapId: 1,
        tahapNama: 'Disposisi Diterima Dari Kepala Bidang Perumahan',
        tanggal: new Date().toISOString().replace('T', ' ').substring(0, 16),
        aktor: pejabatConfig.kepalaBidang.nama,
        catatan: 'Disposisi surat masuk diterima dari Kepala Bidang Perumahan.',
      },
    ]),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const rawMasukDataUrl = suratData.fileSuratMasuk?.dataUrl;
  if (rawMasukDataUrl && !isValidPdfOrChunkPointer(rawMasukDataUrl)) {
    throw new Error('Berkas surat masuk harus berupa dokumen PDF yang valid (%PDF-).');
  }
  const needsMasukChunking = Boolean(
    rawMasukDataUrl &&
      rawMasukDataUrl.startsWith('data:') &&
      rawMasukDataUrl.length > LIMITS.FILE_DATA_URL
  );
  const uploadToken = Date.now().toString(36);
  const totalMasukChunks = needsMasukChunking && rawMasukDataUrl
    ? Math.ceil(rawMasukDataUrl.length / LIMITS.PDF_CHUNK_CHARS)
    : 0;

  if (needsMasukChunking && totalMasukChunks > LIMITS.PDF_MAX_CHUNKS) {
    throw new Error('Ukuran berkas PDF melebihi batas maksimal 12 MB.');
  }

  if (suratData.fileSuratMasuk) {
    const pointer = needsMasukChunking
      ? buildChunkPointer(id, 'masuk', totalMasukChunks, uploadToken)
      : undefined;
    payload.fileSuratMasuk = sanitizeDokumenFile(
      suratData.fileSuratMasuk,
      id,
      'masuk',
      pointer
    );
  }

  try {
    await setDoc(doc(db, 'suratMasuk', id), payload);
    if (needsMasukChunking && rawMasukDataUrl) {
      try {
        await persistLargePdfChunks(id, 'masuk', rawMasukDataUrl, uploadToken);
      } catch (chunkErr) {
        await deleteDoc(doc(db, 'suratMasuk', id)).catch(() => {});
        throw chunkErr;
      }
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSuratMasukDb(
  suratId: string,
  suratData: Partial<SuratMasuk>,
  riwayatTindakLanjut: RiwayatTindakLanjut[]
): Promise<void> {
  const path = `suratMasuk/${suratId}`;
  const tanggalSurat =
    clampStr(suratData.tanggalSurat, LIMITS.DATE_STR) ||
    new Date().toISOString().split('T')[0];

  const updatePayload: Record<string, unknown> = {
    nomorSurat: clampStr(suratData.nomorSurat, LIMITS.NOMOR_SURAT) || 'SM/DPKP',
    tanggalSurat,
    tanggalDiterima: clampStr(suratData.tanggalDiterima, LIMITS.DATE_STR) || tanggalSurat,
    asalSurat: clampStr(suratData.asalSurat, LIMITS.ASAL_SURAT) || '-',
    perihal: clampStr(suratData.perihal, LIMITS.PERIHAL) || '-',
    sifat: suratData.sifat || 'Biasa',
    riwayatTindakLanjut: sanitizeRiwayat(riwayatTindakLanjut),
    updatedAt: serverTimestamp(),
  };

  try {
    if (suratData.fileSuratMasuk) {
      const rawUrl = suratData.fileSuratMasuk.dataUrl;
      let overrideUrl: string | undefined;
      if (rawUrl && rawUrl.startsWith('data:') && rawUrl.length > LIMITS.FILE_DATA_URL) {
        overrideUrl = await persistLargePdfChunks(
          suratId,
          'masuk',
          rawUrl,
          Date.now().toString(36)
        );
      }
      updatePayload.fileSuratMasuk = sanitizeDokumenFile(
        suratData.fileSuratMasuk,
        suratId,
        'masuk',
        overrideUrl
      );
    }

    await updateDoc(doc(db, 'suratMasuk', suratId), updatePayload);

    // Sync updated surat metadata onto any existing disposition notifications
    const notifSnap = await getDocs(
      query(collection(db, 'notifikasi'), where('ownerId', '==', INTERNAL_WORKSPACE_ID))
    );
    const matchingNotifs = notifSnap.docs.filter((d) => d.data().suratId === suratId);
    if (matchingNotifs.length > 0) {
      const notifBatch = writeBatch(db);
      for (const nDoc of matchingNotifs) {
        notifBatch.update(nDoc.ref, {
          nomorSurat: updatePayload.nomorSurat,
          asalSurat: updatePayload.asalSurat,
          perihal: updatePayload.perihal,
          sifat: updatePayload.sifat,
          updatedAt: serverTimestamp(),
        });
      }
      await notifBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDisposisiDb(
  suratId: string,
  penerimaIds: string[],
  penerimaNama: string[],
  instruksi: string,
  catatan: string,
  tanggalDisposisi: string,
  tenggatWaktu: string,
  tahapSaatIni: TahapTindakLanjutId,
  riwayatTindakLanjut: RiwayatTindakLanjut[]
): Promise<void> {
  const path = `suratMasuk/${suratId}`;
  try {
    await updateDoc(doc(db, 'suratMasuk', suratId), {
      penerimaDisposisiIds: penerimaIds.slice(0, LIMITS.MAX_DISPOSISI_ARRAY),
      penerimaDisposisiNama: penerimaNama
        .slice(0, LIMITS.MAX_DISPOSISI_ARRAY)
        .map((n) => clampStr(n, LIMITS.NAMA)),
      instruksiDisposisi: clampStr(instruksi, LIMITS.INSTRUKSI),
      catatanDisposisiKetuaTim: clampStr(catatan, LIMITS.INSTRUKSI),
      tanggalDisposisi: clampStr(tanggalDisposisi, LIMITS.DATE_STR),
      tenggatWaktu: clampStr(tenggatWaktu, LIMITS.DATE_STR),
      tahapSaatIni,
      riwayatTindakLanjut: sanitizeRiwayat(riwayatTindakLanjut),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStageOrCatatanDb(
  suratId: string,
  tahapSaatIni: TahapTindakLanjutId,
  riwayatTindakLanjut: RiwayatTindakLanjut[]
): Promise<void> {
  const path = `suratMasuk/${suratId}`;
  try {
    await updateDoc(doc(db, 'suratMasuk', suratId), {
      tahapSaatIni,
      riwayatTindakLanjut: sanitizeRiwayat(riwayatTindakLanjut),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStatusSelesaiDb(
  suratId: string,
  statusSelesai: boolean,
  tanggalSelesai: string | undefined,
  riwayatTindakLanjut: RiwayatTindakLanjut[]
): Promise<void> {
  const path = `suratMasuk/${suratId}`;
  try {
    await updateDoc(doc(db, 'suratMasuk', suratId), {
      statusSelesai,
      tanggalSelesai: statusSelesai
        ? clampStr(tanggalSelesai || new Date().toISOString().split('T')[0], LIMITS.DATE_STR)
        : deleteField(),
      riwayatTindakLanjut: sanitizeRiwayat(riwayatTindakLanjut),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function uploadSuratKeluarDb(
  suratId: string,
  fileData: DokumenFile,
  nomorSuratKeluar: string,
  tanggalSuratKeluar: string,
  perihalSuratKeluar: string,
  statusSelesai: boolean,
  tanggalSelesai: string | undefined,
  riwayatTindakLanjut: RiwayatTindakLanjut[]
): Promise<void> {
  const path = `suratMasuk/${suratId}`;
  try {
    let overrideUrl: string | undefined;
    if (
      fileData.dataUrl &&
      fileData.dataUrl.startsWith('data:') &&
      fileData.dataUrl.length > LIMITS.FILE_DATA_URL
    ) {
      overrideUrl = await persistLargePdfChunks(
        suratId,
        'keluar',
        fileData.dataUrl,
        Date.now().toString(36)
      );
    }

    const updatePayload: Record<string, unknown> = {
      fileSuratKeluar: sanitizeDokumenFile(fileData, suratId, 'keluar', overrideUrl),
      nomorSuratKeluar: clampStr(nomorSuratKeluar, LIMITS.NOMOR_SURAT),
      tanggalSuratKeluar: clampStr(tanggalSuratKeluar, LIMITS.DATE_STR),
      perihalSuratKeluar: clampStr(perihalSuratKeluar, LIMITS.PERIHAL_KELUAR),
      statusSelesai,
      riwayatTindakLanjut: sanitizeRiwayat(riwayatTindakLanjut),
      updatedAt: serverTimestamp(),
    };
    if (statusSelesai && tanggalSelesai) {
      updatePayload.tanggalSelesai = clampStr(tanggalSelesai, LIMITS.DATE_STR);
    }
    await updateDoc(doc(db, 'suratMasuk', suratId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSuratDb(suratId: string): Promise<void> {
  const path = `suratMasuk/${suratId}`;
  try {
    const chunksCol = collection(db, 'suratMasuk', suratId, 'berkasChunks');
    const chunksSnap = await getDocs(
      query(chunksCol, where('ownerId', '==', INTERNAL_WORKSPACE_ID))
    );
    if (!chunksSnap.empty) {
      const batch = writeBatch(db);
      for (const c of chunksSnap.docs) {
        batch.delete(c.ref);
      }
      await batch.commit();
    }

    // Delete any disposition notifications linked to this surat
    const notifSnap = await getDocs(
      query(collection(db, 'notifikasi'), where('ownerId', '==', INTERNAL_WORKSPACE_ID))
    );
    const matchingNotifs = notifSnap.docs.filter((d) => d.data().suratId === suratId);
    if (matchingNotifs.length > 0) {
      const notifBatch = writeBatch(db);
      for (const nDoc of matchingNotifs) {
        notifBatch.delete(nDoc.ref);
      }
      await notifBatch.commit();
    }

    await deleteDoc(doc(db, 'suratMasuk', suratId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateWorkspacePejabatDb(
  newPejabat: PejabatConfig
): Promise<void> {
  const path = `workspaces/${INTERNAL_WORKSPACE_ID}`;
  try {
    await updateDoc(doc(db, 'workspaces', INTERNAL_WORKSPACE_ID), {
      ...sanitizePejabatConfig(newPejabat),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createPersonelDb(
  pData: Omit<Personel, 'id'>
): Promise<Personel> {
  const id = `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `personel/${id}`;
  const payload: Record<string, unknown> = {
    ownerId: INTERNAL_WORKSPACE_ID,
    nama: clampStr(pData.nama, LIMITS.NAMA) || '-',
    jabatan: clampStr(pData.jabatan, LIMITS.JABATAN) || 'Staf Tim',
    peran: pData.peran,
    isKetuaTim: pData.peran === 'ketua_tim' || Boolean(pData.isKetuaTim),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (pData.nip?.trim()) payload.nip = clampStr(pData.nip, LIMITS.NIP);
  if (pData.email?.trim()) payload.email = clampStr(pData.email, LIMITS.EMAIL);

  try {
    await setDoc(doc(db, 'personel', id), payload);
    return {
      ...pData,
      id,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePersonelDb(
  id: string,
  updated: Partial<Personel>
): Promise<void> {
  const path = `personel/${id}`;
  const updatePayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updated.nama !== undefined) updatePayload.nama = clampStr(updated.nama, LIMITS.NAMA) || '-';
  if (updated.nip !== undefined) {
    updatePayload.nip = updated.nip.trim() ? clampStr(updated.nip, LIMITS.NIP) : deleteField();
  }
  if (updated.jabatan !== undefined) {
    updatePayload.jabatan = clampStr(updated.jabatan, LIMITS.JABATAN) || 'Staf Tim';
  }
  if (updated.peran !== undefined) {
    updatePayload.peran = updated.peran;
    updatePayload.isKetuaTim = updated.peran === 'ketua_tim';
  }
  if (updated.email !== undefined) {
    updatePayload.email = updated.email.trim()
      ? clampStr(updated.email, LIMITS.EMAIL)
      : deleteField();
  }
  if (updated.isKetuaTim !== undefined) {
    updatePayload.isKetuaTim = Boolean(updated.isKetuaTim);
  }

  try {
    await updateDoc(doc(db, 'personel', id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePersonelDb(id: string): Promise<void> {
  const path = `personel/${id}`;
  try {
    await deleteDoc(doc(db, 'personel', id));
    await deleteDoc(doc(db, 'akunKredensial', id)).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeAkunKredensial(
  onData: (map: Record<string, AkunKredensial>) => void,
  onError: (err: Error) => void
) {
  const path = 'akunKredensial';
  const q = query(collection(db, path), where('ownerId', '==', INTERNAL_WORKSPACE_ID));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, AkunKredensial> = {};
      for (const docSnap of snapshot.docs) {
        const d = docSnap.data();
        const accountId = (d.accountId as string) || docSnap.id;
        map[accountId] = {
          accountId,
          passwordHash: (d.passwordHash as string) || '',
          isDefaultReset: Boolean(d.isDefaultReset),
          updatedAt: d.updatedAt ? formatTimestamp(d.updatedAt) : undefined,
        };
      }
      onData(map);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function saveAkunPasswordDb(
  accountId: string,
  passwordHash: string,
  isDefaultReset = false
): Promise<void> {
  const path = `akunKredensial/${accountId}`;
  const ref = doc(db, 'akunKredensial', accountId);
  const safeHash = clampStr(passwordHash, 200);
  if (safeHash.length < 16) {
    throw new Error('Hash password tidak valid.');
  }

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        passwordHash: safeHash,
        isDefaultReset,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: INTERNAL_WORKSPACE_ID,
        accountId: clampStr(accountId, LIMITS.ID),
        passwordHash: safeHash,
        isDefaultReset,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function docToAgendaEvent(id: string, data: Record<string, unknown>): AgendaEvent {
  const rawStatus = data.status as AgendaStatus | undefined;
  const status: AgendaStatus =
    rawStatus === 'dibatalkan' || rawStatus === 'dijadwalkan_ulang' ? rawStatus : 'terjadwal';

  return {
    id,
    judul: (data.judul as string) || '',
    kategori: (data.kategori as AgendaKategori) || 'Rapat Koordinasi',
    tanggal: (data.tanggal as string) || '',
    sepanjangHari: Boolean(data.sepanjangHari),
    jamMulai: (data.jamMulai as string) || '09:00',
    jamSelesai: (data.jamSelesai as string) || '10:00',
    lokasi: (data.lokasi as string) || '',
    pesertaIds: Array.isArray(data.pesertaIds) ? (data.pesertaIds as string[]) : [],
    pesertaNama: Array.isArray(data.pesertaNama) ? (data.pesertaNama as string[]) : [],
    pesertaTambahan: (data.pesertaTambahan as string | undefined) || undefined,
    catatan: (data.catatan as string | undefined) || undefined,
    status,
    tanggalSebelumnya: (data.tanggalSebelumnya as string | undefined) || undefined,
    alasanStatus: (data.alasanStatus as string | undefined) || undefined,
    statusDiubahOleh: (data.statusDiubahOleh as string | undefined) || undefined,
    statusDiubahPada: (data.statusDiubahPada as string | undefined) || undefined,
    dibuatOlehId: (data.dibuatOlehId as string) || '',
    dibuatOlehNama: (data.dibuatOlehNama as string) || '',
    createdAt: formatTimestamp(data.createdAt),
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

export function subscribeAgendaEvents(
  onData: (list: AgendaEvent[]) => void,
  onError: (err: Error) => void
) {
  const path = 'agenda';
  const q = query(collection(db, path), where('ownerId', '==', INTERNAL_WORKSPACE_ID));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((docSnap) =>
        docToAgendaEvent(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      list.sort((a, b) => {
        const cmpDate = (a.tanggal || '').localeCompare(b.tanggal || '');
        if (cmpDate !== 0) return cmpDate;
        if (a.sepanjangHari !== b.sepanjangHari) return a.sepanjangHari ? -1 : 1;
        return (a.jamMulai || '').localeCompare(b.jamMulai || '');
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export interface AgendaMutationPayload {
  judul: string;
  kategori: AgendaKategori;
  tanggal: string;
  sepanjangHari: boolean;
  jamMulai: string;
  jamSelesai: string;
  lokasi: string;
  pesertaIds: string[];
  pesertaNama: string[];
  pesertaTambahan?: string;
  catatan?: string;
}

export async function createAgendaEventDb(
  input: AgendaMutationPayload,
  creator: { id: string; nama: string }
): Promise<string> {
  const id = `agenda-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `agenda/${id}`;

  const payload: Record<string, unknown> = {
    ownerId: INTERNAL_WORKSPACE_ID,
    judul: clampStr(input.judul, LIMITS.JUDUL_AGENDA) || 'Agenda Kegiatan',
    kategori: input.kategori,
    tanggal: clampStr(input.tanggal, LIMITS.DATE_STR),
    sepanjangHari: Boolean(input.sepanjangHari),
    jamMulai: input.sepanjangHari
      ? '00:00'
      : clampStr(input.jamMulai, LIMITS.TIME_STR) || '09:00',
    jamSelesai: input.sepanjangHari
      ? '23:59'
      : clampStr(input.jamSelesai, LIMITS.TIME_STR) || '10:00',
    lokasi: clampStr(input.lokasi, LIMITS.LOKASI_AGENDA) || '-',
    pesertaIds: input.pesertaIds
      .slice(0, LIMITS.MAX_DISPOSISI_ARRAY)
      .map((p) => clampStr(p, LIMITS.ID))
      .filter(Boolean),
    pesertaNama: input.pesertaNama
      .slice(0, LIMITS.MAX_DISPOSISI_ARRAY)
      .map((n) => clampStr(n, LIMITS.NAMA))
      .filter(Boolean),
    status: 'terjadwal',
    dibuatOlehId: clampStr(creator.id, LIMITS.ID) || 'system',
    dibuatOlehNama: clampStr(creator.nama, LIMITS.NAMA) || 'Tim Wasdal',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.pesertaTambahan?.trim()) {
    payload.pesertaTambahan = clampStr(input.pesertaTambahan, LIMITS.PESERTA_TAMBAHAN);
  }
  if (input.catatan?.trim()) {
    payload.catatan = clampStr(input.catatan, LIMITS.CATATAN_AGENDA);
  }

  try {
    await setDoc(doc(db, 'agenda', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAgendaEventDb(
  agendaId: string,
  input: AgendaMutationPayload
): Promise<void> {
  const path = `agenda/${agendaId}`;
  const updatePayload: Record<string, unknown> = {
    judul: clampStr(input.judul, LIMITS.JUDUL_AGENDA) || 'Agenda Kegiatan',
    kategori: input.kategori,
    tanggal: clampStr(input.tanggal, LIMITS.DATE_STR),
    sepanjangHari: Boolean(input.sepanjangHari),
    jamMulai: input.sepanjangHari
      ? '00:00'
      : clampStr(input.jamMulai, LIMITS.TIME_STR) || '09:00',
    jamSelesai: input.sepanjangHari
      ? '23:59'
      : clampStr(input.jamSelesai, LIMITS.TIME_STR) || '10:00',
    lokasi: clampStr(input.lokasi, LIMITS.LOKASI_AGENDA) || '-',
    pesertaIds: input.pesertaIds
      .slice(0, LIMITS.MAX_DISPOSISI_ARRAY)
      .map((p) => clampStr(p, LIMITS.ID))
      .filter(Boolean),
    pesertaNama: input.pesertaNama
      .slice(0, LIMITS.MAX_DISPOSISI_ARRAY)
      .map((n) => clampStr(n, LIMITS.NAMA))
      .filter(Boolean),
    pesertaTambahan: input.pesertaTambahan?.trim()
      ? clampStr(input.pesertaTambahan, LIMITS.PESERTA_TAMBAHAN)
      : deleteField(),
    catatan: input.catatan?.trim()
      ? clampStr(input.catatan, LIMITS.CATATAN_AGENDA)
      : deleteField(),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'agenda', agendaId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelAgendaEventDb(
  agendaId: string,
  actorNama: string,
  alasan?: string
): Promise<void> {
  const path = `agenda/${agendaId}`;
  const nowStamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
  const updatePayload: Record<string, unknown> = {
    status: 'dibatalkan',
    alasanStatus: alasan?.trim()
      ? clampStr(alasan, LIMITS.ALASAN_STATUS)
      : deleteField(),
    statusDiubahOleh: clampStr(actorNama, LIMITS.NAMA) || 'Tim Wasdal',
    statusDiubahPada: clampStr(nowStamp, LIMITS.DATE_STR),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'agenda', agendaId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface AgendaReschedulePayload {
  previousTanggal: string;
  tanggal: string;
  sepanjangHari: boolean;
  jamMulai: string;
  jamSelesai: string;
  lokasi: string;
  alasan?: string;
  actorNama: string;
}

export async function rescheduleAgendaEventDb(
  agendaId: string,
  input: AgendaReschedulePayload
): Promise<void> {
  const path = `agenda/${agendaId}`;
  const nowStamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
  const updatePayload: Record<string, unknown> = {
    status: 'dijadwalkan_ulang',
    tanggal: clampStr(input.tanggal, LIMITS.DATE_STR),
    tanggalSebelumnya: clampStr(input.previousTanggal, LIMITS.DATE_STR),
    sepanjangHari: Boolean(input.sepanjangHari),
    jamMulai: input.sepanjangHari
      ? '00:00'
      : clampStr(input.jamMulai, LIMITS.TIME_STR) || '09:00',
    jamSelesai: input.sepanjangHari
      ? '23:59'
      : clampStr(input.jamSelesai, LIMITS.TIME_STR) || '10:00',
    lokasi: clampStr(input.lokasi, LIMITS.LOKASI_AGENDA) || '-',
    alasanStatus: input.alasan?.trim()
      ? clampStr(input.alasan, LIMITS.ALASAN_STATUS)
      : deleteField(),
    statusDiubahOleh: clampStr(input.actorNama, LIMITS.NAMA) || 'Tim Wasdal',
    statusDiubahPada: clampStr(nowStamp, LIMITS.DATE_STR),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'agenda', agendaId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reactivateAgendaEventDb(
  agendaId: string,
  actorNama: string
): Promise<void> {
  const path = `agenda/${agendaId}`;
  const nowStamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
  const updatePayload: Record<string, unknown> = {
    status: 'terjadwal',
    alasanStatus: deleteField(),
    statusDiubahOleh: clampStr(actorNama, LIMITS.NAMA) || 'Tim Wasdal',
    statusDiubahPada: clampStr(nowStamp, LIMITS.DATE_STR),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'agenda', agendaId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAgendaEventDb(agendaId: string): Promise<void> {
  const path = `agenda/${agendaId}`;
  try {
    await deleteDoc(doc(db, 'agenda', agendaId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function docToNotifikasiDisposisi(
  id: string,
  data: Record<string, unknown>
): NotifikasiDisposisi {
  const rawJenis = data.jenis as NotifikasiJenis | undefined;
  const jenis: NotifikasiJenis =
    rawJenis === 'disposisi_diperbarui' ? 'disposisi_diperbarui' : 'disposisi_baru';

  return {
    id,
    suratId: (data.suratId as string) || '',
    recipientId: (data.recipientId as string) || '',
    recipientNama: (data.recipientNama as string) || '',
    nomorSurat: (data.nomorSurat as string) || '',
    asalSurat: (data.asalSurat as string) || '',
    perihal: (data.perihal as string) || '',
    sifat: (data.sifat as SuratMasuk['sifat']) || 'Biasa',
    instruksiDisposisi: (data.instruksiDisposisi as string) || '',
    tenggatWaktu: (data.tenggatWaktu as string | undefined) || undefined,
    pengirimNama: (data.pengirimNama as string) || '',
    jenis,
    dibaca: Boolean(data.dibaca),
    dibacaPada: (data.dibacaPada as string | undefined) || undefined,
    createdAt: formatTimestamp(data.createdAt),
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

export function subscribeNotifikasiDisposisi(
  onData: (list: NotifikasiDisposisi[]) => void,
  onError: (err: Error) => void
) {
  const path = 'notifikasi';
  const q = query(collection(db, path), where('ownerId', '==', INTERNAL_WORKSPACE_ID));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((docSnap) =>
        docToNotifikasiDisposisi(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      list.sort((a, b) => {
        const cmpUpdated = (b.updatedAt || b.createdAt || '').localeCompare(
          a.updatedAt || a.createdAt || ''
        );
        if (cmpUpdated !== 0) return cmpUpdated;
        return b.id.localeCompare(a.id);
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export interface SyncDisposisiNotifikasiParams {
  suratId: string;
  recipients: Array<{ id: string; nama: string }>;
  nomorSurat: string;
  asalSurat: string;
  perihal: string;
  sifat: SuratMasuk['sifat'];
  instruksiDisposisi: string;
  tenggatWaktu?: string;
  pengirimNama: string;
}

export async function syncDisposisiNotificationsDb(
  params: SyncDisposisiNotifikasiParams
): Promise<void> {
  const path = `notifikasi`;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'notifikasi'), where('ownerId', '==', INTERNAL_WORKSPACE_ID))
    );

    const existingForSurat = existingSnap.docs.filter(
      (d) => d.data().suratId === params.suratId
    );
    const existingByDocId = new Map(existingForSurat.map((d) => [d.id, d]));

    const nextRecipientsMap = new Map<string, { id: string; nama: string }>();
    for (const r of params.recipients.slice(0, LIMITS.MAX_DISPOSISI_ARRAY)) {
      const cleanId = clampStr(r.id, LIMITS.ID);
      if (cleanId && !nextRecipientsMap.has(cleanId)) {
        nextRecipientsMap.set(cleanId, {
          id: cleanId,
          nama: clampStr(r.nama, LIMITS.NAMA) || 'Personel Tim',
        });
      }
    }

    const batch = writeBatch(db);
    let opCount = 0;

    // 1. Delete notifications for recipients who were removed from this surat's disposition
    for (const existingDoc of existingForSurat) {
      const existingRecipientId = String(existingDoc.data().recipientId || '');
      const expectedDocId = buildNotifikasiDocId(params.suratId, existingRecipientId);
      if (!nextRecipientsMap.has(existingRecipientId) || existingDoc.id !== expectedDocId) {
        batch.delete(existingDoc.ref);
        opCount++;
      }
    }

    const cleanNomorSurat = clampStr(params.nomorSurat, LIMITS.NOMOR_SURAT) || 'SM/DPKP';
    const cleanAsalSurat = clampStr(params.asalSurat, LIMITS.ASAL_SURAT) || '-';
    const cleanPerihal = clampStr(params.perihal, LIMITS.PERIHAL) || '-';
    const cleanInstruksi =
      clampStr(params.instruksiDisposisi, LIMITS.INSTRUKSI) ||
      'Disposisi surat masuk untuk segera ditindaklanjuti.';
    const cleanPengirim = clampStr(params.pengirimNama, LIMITS.NAMA) || 'Ketua Tim';
    const cleanTenggat = params.tenggatWaktu?.trim()
      ? clampStr(params.tenggatWaktu, LIMITS.DATE_STR)
      : '';

    // 2. Create or update notifications exclusively for the chosen recipients
    for (const recipient of nextRecipientsMap.values()) {
      const docId = buildNotifikasiDocId(params.suratId, recipient.id);
      const docRef = doc(db, 'notifikasi', docId);
      const alreadyExists = existingByDocId.has(docId);

      if (alreadyExists) {
        batch.update(docRef, {
          recipientNama: recipient.nama,
          nomorSurat: cleanNomorSurat,
          asalSurat: cleanAsalSurat,
          perihal: cleanPerihal,
          sifat: params.sifat || 'Biasa',
          instruksiDisposisi: cleanInstruksi,
          tenggatWaktu: cleanTenggat ? cleanTenggat : deleteField(),
          pengirimNama: cleanPengirim,
          jenis: 'disposisi_diperbarui',
          dibaca: false,
          dibacaPada: deleteField(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const createPayload: Record<string, unknown> = {
          ownerId: INTERNAL_WORKSPACE_ID,
          suratId: clampStr(params.suratId, LIMITS.ID),
          recipientId: recipient.id,
          recipientNama: recipient.nama,
          nomorSurat: cleanNomorSurat,
          asalSurat: cleanAsalSurat,
          perihal: cleanPerihal,
          sifat: params.sifat || 'Biasa',
          instruksiDisposisi: cleanInstruksi,
          pengirimNama: cleanPengirim,
          jenis: 'disposisi_baru',
          dibaca: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (cleanTenggat) {
          createPayload.tenggatWaktu = cleanTenggat;
        }
        batch.set(docRef, createPayload);
      }
      opCount++;
    }

    if (opCount > 0) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markNotifikasiReadDb(
  notifId: string,
  dibaca = true
): Promise<void> {
  const path = `notifikasi/${notifId}`;
  const nowStamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
  try {
    await updateDoc(doc(db, 'notifikasi', notifId), {
      dibaca,
      dibacaPada: dibaca ? clampStr(nowStamp, LIMITS.DATE_STR) : deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotifikasiReadDb(notifIds: string[]): Promise<void> {
  const cleanIds = Array.from(new Set(notifIds.map((id) => id.trim()).filter(Boolean)));
  if (cleanIds.length === 0) return;

  const nowStamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
  try {
    const batch = writeBatch(db);
    for (const id of cleanIds) {
      batch.update(doc(db, 'notifikasi', id), {
        dibaca: true,
        dibacaPada: clampStr(nowStamp, LIMITS.DATE_STR),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifikasi');
  }
}

function sanitizeTahapanPekerjaan(tahapan: TahapPekerjaan[]): Record<string, unknown>[] {
  return tahapan.slice(0, LIMITS.MAX_TAHAPAN_PEKERJAAN).map((t, idx) => {
    const cleanStatus: StatusTahapPekerjaan =
      t.status === 'selesai' || t.status === 'sedang_berjalan' ? t.status : 'belum_mulai';
    const entry: Record<string, unknown> = {
      id: clampStr(t.id, LIMITS.ID) || `tahap-${idx + 1}`,
      urutan: idx + 1,
      nama: clampStr(t.nama, 200) || `Tahap ${idx + 1}`,
      status: cleanStatus,
    };
    if (t.tanggalTarget?.trim()) entry.tanggalTarget = clampStr(t.tanggalTarget, LIMITS.DATE_STR);
    if (t.tanggalSelesai?.trim()) entry.tanggalSelesai = clampStr(t.tanggalSelesai, LIMITS.DATE_STR);
    if (t.catatan?.trim()) entry.catatan = clampStr(t.catatan, 500);
    if (t.diperbaruiOleh?.trim()) entry.diperbaruiOleh = clampStr(t.diperbaruiOleh, LIMITS.NAMA);
    if (t.diperbaruiPada?.trim()) entry.diperbaruiPada = clampStr(t.diperbaruiPada, LIMITS.DATE_STR);
    return entry;
  });
}

function sanitizeTerminPekerjaan(termins: TerminPekerjaan[]): Record<string, unknown>[] {
  return termins.slice(0, LIMITS.MAX_TERMIN_PEKERJAAN).map((t, idx) => {
    const cleanStatus: StatusPencairan = t.status === 'Sudah' ? 'Sudah' : 'Belum';
    const entry: Record<string, unknown> = {
      id: clampStr(t.id, LIMITS.ID) || `termin-${idx + 1}`,
      urutan: idx + 1,
      nama: clampStr(t.nama, 150) || `Termin ${idx + 1}`,
      status: cleanStatus,
    };
    if (typeof t.persentase === 'number' && Number.isFinite(t.persentase)) {
      entry.persentase = Math.max(0, Math.min(100, Math.round(t.persentase * 100) / 100));
    }
    if (typeof t.nilaiRupiah === 'number' && Number.isFinite(t.nilaiRupiah)) {
      entry.nilaiRupiah = Math.max(0, Math.min(1_000_000_000_000, Math.round(t.nilaiRupiah)));
    }
    if (t.tanggalTarget?.trim()) entry.tanggalTarget = clampStr(t.tanggalTarget, LIMITS.DATE_STR);
    if (t.tanggalCair?.trim()) entry.tanggalCair = clampStr(t.tanggalCair, LIMITS.DATE_STR);
    if (t.catatan?.trim()) entry.catatan = clampStr(t.catatan, 500);
    return entry;
  });
}

function docToPaketPekerjaan(id: string, data: Record<string, unknown>): PaketPekerjaan {
  const rawJenis = data.jenisPelaksanaan as JenisPelaksanaan | undefined;
  const jenisPelaksanaan: JenisPelaksanaan =
    rawJenis === 'Badan Usaha' ? 'Badan Usaha' : 'Perorangan';

  const rawSkema = data.skemaKontrak as SkemaKontrak | undefined;
  const skemaKontrak: SkemaKontrak | undefined =
    rawSkema === 'Lump Sum' ||
    rawSkema === 'Waktu Penugasan' ||
    rawSkema === 'Pengadaan Langsung' ||
    rawSkema === 'Katalog'
      ? rawSkema
      : undefined;

  const rawSkemaPembayaran = data.skemaPembayaran as SkemaPembayaran | undefined;
  const rawTermin = Array.isArray(data.terminPencairan)
    ? (data.terminPencairan as Record<string, unknown>[])
    : [];

  const terminPencairan: TerminPekerjaan[] | undefined =
    rawTermin.length > 0
      ? rawTermin.map((tr, idx) => ({
          id: String(tr.id || `termin-${idx + 1}`),
          urutan: typeof tr.urutan === 'number' ? tr.urutan : idx + 1,
          nama: String(tr.nama || `Termin ${idx + 1}`),
          persentase: typeof tr.persentase === 'number' ? tr.persentase : undefined,
          nilaiRupiah: typeof tr.nilaiRupiah === 'number' ? tr.nilaiRupiah : undefined,
          status: tr.status === 'Sudah' ? 'Sudah' : 'Belum',
          tanggalTarget: (tr.tanggalTarget as string | undefined) || undefined,
          tanggalCair: (tr.tanggalCair as string | undefined) || undefined,
          catatan: (tr.catatan as string | undefined) || undefined,
        }))
      : undefined;

  const skemaPembayaran: SkemaPembayaran | undefined =
    rawSkemaPembayaran === 'Termin' || rawSkemaPembayaran === 'Sekaligus'
      ? rawSkemaPembayaran
      : terminPencairan && terminPencairan.length > 0
      ? 'Termin'
      : undefined;

  const rawStatusPencairan = data.statusPencairan as PaketPekerjaan['statusPencairan'];
  const statusPencairan =
    rawStatusPencairan === 'Sudah' || rawStatusPencairan === 'Belum'
      ? rawStatusPencairan
      : undefined;

  const rawMekanisme = data.mekanismePencairan as PaketPekerjaan['mekanismePencairan'];
  const mekanismePencairan =
    rawMekanisme === 'Langsung (LS)' ||
    rawMekanisme === 'Ganti Uang Persediaan (GU)' ||
    rawMekanisme === 'Tambahan Uang Persediaan (TU)'
      ? rawMekanisme
      : undefined;

  const rawTahapan = Array.isArray(data.tahapan)
    ? (data.tahapan as Record<string, unknown>[])
    : [];

  const tahapan: TahapPekerjaan[] = rawTahapan.map((t, idx) => {
    const st = t.status as StatusTahapPekerjaan | undefined;
    const status: StatusTahapPekerjaan =
      st === 'selesai' || st === 'sedang_berjalan' ? st : 'belum_mulai';
    return {
      id: String(t.id || `tahap-${idx + 1}`),
      urutan: typeof t.urutan === 'number' ? t.urutan : idx + 1,
      nama: String(t.nama || `Tahap ${idx + 1}`),
      status,
      tanggalTarget: (t.tanggalTarget as string | undefined) || undefined,
      tanggalSelesai: (t.tanggalSelesai as string | undefined) || undefined,
      catatan: (t.catatan as string | undefined) || undefined,
      diperbaruiOleh: (t.diperbaruiOleh as string | undefined) || undefined,
      diperbaruiPada: (t.diperbaruiPada as string | undefined) || undefined,
    };
  });

  const rawMaminPemakaian = Array.isArray(data.maminPemakaian)
    ? (data.maminPemakaian as Record<string, unknown>[])
    : [];
  const parsedKategoriBelanja: KategoriBelanjaStored | undefined =
    data.isMakananMinuman === false
      ? undefined
      : data.kategoriBelanja === 'mamin' || data.kategoriBelanja === 'souvenir'
      ? data.kategoriBelanja
      : undefined;
  const parsedMaminPemakaian: PaketMaminPemakaianItem[] = rawMaminPemakaian
    .slice(0, LIMITS.MAX_MAMIN_RINCIAN)
    .map((mi, idx) => ({
      id: String(mi.id || `pktmamin-${idx + 1}`),
      rekeningRincianId: (mi.rekeningRincianId as string | undefined) || undefined,
      uraian: String(mi.uraian || ''),
      spesifikasi: (mi.spesifikasi as string | undefined) || undefined,
      volume: typeof mi.volume === 'number' ? mi.volume : 0,
      satuan: String(mi.satuan || (parsedKategoriBelanja === 'souvenir' ? 'Buah' : 'Pax')),
      hargaSatuan: typeof mi.hargaSatuan === 'number' ? mi.hargaSatuan : undefined,
      ppnPersen: typeof mi.ppnPersen === 'number' && mi.ppnPersen > 0 ? mi.ppnPersen : undefined,
      hargaRealisasi: typeof mi.hargaRealisasi === 'number' ? mi.hargaRealisasi : undefined,
    }))
    .filter((mi) => mi.uraian.trim() !== '' && mi.volume > 0);

  return {
    id,
    rekeningId: (data.rekeningId as string | undefined) || undefined,
    kodeRekening: (data.kodeRekening as string | undefined) || undefined,
    namaRekening: (data.namaRekening as string | undefined) || undefined,
    namaKegiatan: (data.namaKegiatan as string) || '',
    subKegiatan: (data.subKegiatan as string) || '',
    pekerjaan: (data.pekerjaan as string | undefined) || undefined,
    jenisPelaksanaan,
    skemaKontrak,
    tahunAnggaran:
      typeof data.tahunAnggaran === 'number' ? data.tahunAnggaran : undefined,
    nilaiAnggaran: typeof data.nilaiAnggaran === 'number' ? data.nilaiAnggaran : 0,
    hps: typeof data.hps === 'number' ? data.hps : undefined,
    nilaiKontrak: typeof data.nilaiKontrak === 'number' ? data.nilaiKontrak : undefined,
    isMakananMinuman:
      typeof data.isMakananMinuman === 'boolean' ? data.isMakananMinuman : undefined,
    kategoriBelanja: parsedKategoriBelanja,
    jumlahPax: typeof data.jumlahPax === 'number' ? data.jumlahPax : undefined,
    hargaPerPax: typeof data.hargaPerPax === 'number' ? data.hargaPerPax : undefined,
    hargaRealisasi:
      typeof data.hargaRealisasi === 'number' ? data.hargaRealisasi : undefined,
    maminPemakaian: parsedMaminPemakaian.length > 0 ? parsedMaminPemakaian : undefined,
    tanggalMulai: (data.tanggalMulai as string) || '',
    durasiHariKerja:
      typeof data.durasiHariKerja === 'number' ? data.durasiHariKerja : undefined,
    tenggatWaktu: (data.tenggatWaktu as string) || '',
    tanggalSelesai: (data.tanggalSelesai as string | undefined) || undefined,
    skemaPembayaran,
    terminPencairan,
    statusPencairan,
    tanggalPencairan: (data.tanggalPencairan as string | undefined) || undefined,
    mekanismePencairan,
    kodeRup: (data.kodeRup as string | undefined) || undefined,
    nomorKontrak: (data.nomorKontrak as string | undefined) || undefined,
    penyedia: (data.penyedia as string | undefined) || undefined,
    picNama: (data.picNama as string | undefined) || undefined,
    catatan: (data.catatan as string | undefined) || undefined,
    tahapan,
    dibuatOlehId: (data.dibuatOlehId as string) || '',
    dibuatOlehNama: (data.dibuatOlehNama as string) || '',
    createdAt: formatTimestamp(data.createdAt),
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

export function subscribePaketPekerjaan(
  onData: (list: PaketPekerjaan[]) => void,
  onError: (err: Error) => void
) {
  const path = 'paketPekerjaan';
  const q = query(collection(db, path), where('ownerId', '==', INTERNAL_WORKSPACE_ID));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((docSnap) =>
        docToPaketPekerjaan(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      list.sort((a, b) => {
        const cmpTenggat = (a.tenggatWaktu || '').localeCompare(b.tenggatWaktu || '');
        if (cmpTenggat !== 0) return cmpTenggat;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export interface RekeningAnggaranMutationPayload {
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
  catatan?: string;
}

function sanitizeKategoriBelanja(
  raw: unknown,
  isMakananMinuman?: boolean
): KategoriBelanjaStored | undefined {
  if (isMakananMinuman === false) return undefined;
  return raw === 'mamin' || raw === 'souvenir' ? raw : undefined;
}

function clampPpnPersen(val: unknown): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  const clamped = Math.max(0, Math.min(100, Math.round(val * 100) / 100));
  return clamped > 0 ? clamped : undefined;
}

function sanitizeRekeningMaminRincian(
  items?: RekeningMaminItem[],
  defaultSatuan: string = 'Pax'
): RekeningMaminItem[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const sanitized: RekeningMaminItem[] = [];
  for (let idx = 0; idx < Math.min(items.length, LIMITS.MAX_MAMIN_RINCIAN); idx++) {
    const raw = items[idx];
    const cleanUraian = clampStr(raw.uraian, LIMITS.MAMIN_URAIAN);
    const cleanVol =
      typeof raw.volume === 'number' && Number.isFinite(raw.volume)
        ? Math.max(0, Math.min(1_000_000, Math.round(raw.volume)))
        : 0;
    if (!cleanUraian || cleanVol < 0) continue;
    const cleanSatuan = clampStr(raw.satuan, LIMITS.MAMIN_SATUAN) || defaultSatuan;
    const cleanSpek = clampStr(raw.spesifikasi, LIMITS.MAMIN_SPESIFIKASI);
    const rawHarga = clampMoney(raw.hargaSatuan);
    const cleanHarga =
      rawHarga !== undefined ? Math.min(1_000_000_000, rawHarga) : undefined;
    const cleanPpn = clampPpnPersen(raw.ppnPersen);
    const item: RekeningMaminItem = {
      id: clampStr(raw.id, LIMITS.ID) || `mamin-${Date.now()}-${idx + 1}`,
      uraian: cleanUraian,
      volume: cleanVol,
      satuan: cleanSatuan,
    };
    if (cleanSpek) item.spesifikasi = cleanSpek;
    if (cleanHarga !== undefined) item.hargaSatuan = cleanHarga;
    if (cleanPpn !== undefined) item.ppnPersen = cleanPpn;
    sanitized.push(item);
  }
  return sanitized;
}

function sanitizePaketMaminPemakaian(
  items?: PaketMaminPemakaianItem[],
  defaultSatuan: string = 'Pax'
): PaketMaminPemakaianItem[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const sanitized: PaketMaminPemakaianItem[] = [];
  for (let idx = 0; idx < Math.min(items.length, LIMITS.MAX_MAMIN_RINCIAN); idx++) {
    const raw = items[idx];
    const cleanUraian = clampStr(raw.uraian, LIMITS.MAMIN_URAIAN);
    const cleanVol =
      typeof raw.volume === 'number' && Number.isFinite(raw.volume)
        ? Math.max(0, Math.min(1_000_000, Math.round(raw.volume)))
        : 0;
    if (!cleanUraian || cleanVol < 1) continue;
    const cleanSatuan = clampStr(raw.satuan, LIMITS.MAMIN_SATUAN) || defaultSatuan;
    const cleanSpek = clampStr(raw.spesifikasi, LIMITS.MAMIN_SPESIFIKASI);
    const cleanRekItemId = clampStr(raw.rekeningRincianId, LIMITS.ID);
    const rawHarga = clampMoney(raw.hargaSatuan);
    const cleanHarga =
      rawHarga !== undefined ? Math.min(1_000_000_000, rawHarga) : undefined;
    const cleanPpn = clampPpnPersen(raw.ppnPersen);
    const cleanRealisasi = clampMoney(raw.hargaRealisasi);
    const item: PaketMaminPemakaianItem = {
      id: clampStr(raw.id, LIMITS.ID) || `pktmamin-${Date.now()}-${idx + 1}`,
      uraian: cleanUraian,
      volume: cleanVol,
      satuan: cleanSatuan,
    };
    if (cleanRekItemId) item.rekeningRincianId = cleanRekItemId;
    if (cleanSpek) item.spesifikasi = cleanSpek;
    if (cleanHarga !== undefined) item.hargaSatuan = cleanHarga;
    if (cleanPpn !== undefined) item.ppnPersen = cleanPpn;
    if (cleanRealisasi !== undefined) item.hargaRealisasi = cleanRealisasi;
    sanitized.push(item);
  }
  return sanitized;
}

function sanitizeRekeningMaminFields(input: RekeningAnggaranMutationPayload): {
  isMakananMinuman?: boolean;
  kategoriBelanja?: KategoriBelanjaStored;
  jumlahPax?: number;
  hargaPerPax?: number;
  maminRincian?: RekeningMaminItem[];
} {
  const isMakananMinuman =
    typeof input.isMakananMinuman === 'boolean' ? input.isMakananMinuman : undefined;
  const kategoriBelanja = sanitizeKategoriBelanja(input.kategoriBelanja, isMakananMinuman);
  const defaultSatuan = kategoriBelanja === 'souvenir' ? 'Buah' : 'Pax';
  const cleanRincian =
    isMakananMinuman !== false
      ? sanitizeRekeningMaminRincian(input.maminRincian, defaultSatuan)
      : [];
  const rincianSumVol = cleanRincian.reduce((s, r) => s + r.volume, 0);
  const jumlahPax =
    cleanRincian.length > 0
      ? rincianSumVol > 0
        ? Math.min(1_000_000, rincianSumVol)
        : undefined
      : isMakananMinuman !== false &&
        typeof input.jumlahPax === 'number' &&
        Number.isFinite(input.jumlahPax) &&
        input.jumlahPax > 0
      ? Math.min(1_000_000, Math.round(input.jumlahPax))
      : undefined;
  const hargaPerPaxRaw =
    isMakananMinuman !== false ? clampMoney(input.hargaPerPax) : undefined;
  const hargaPerPax =
    hargaPerPaxRaw !== undefined
      ? Math.min(1_000_000_000, hargaPerPaxRaw)
      : cleanRincian.length === 1 && cleanRincian[0].hargaSatuan !== undefined
      ? cleanRincian[0].hargaSatuan
      : undefined;
  return {
    isMakananMinuman,
    kategoriBelanja,
    jumlahPax,
    hargaPerPax,
    maminRincian: cleanRincian.length > 0 ? cleanRincian : undefined,
  };
}

function docToRekeningAnggaran(
  id: string,
  data: Record<string, unknown>
): RekeningAnggaran {
  const parsedKategoriBelanja: KategoriBelanjaStored | undefined =
    data.isMakananMinuman === false
      ? undefined
      : data.kategoriBelanja === 'mamin' || data.kategoriBelanja === 'souvenir'
      ? data.kategoriBelanja
      : undefined;
  const rawRincian = Array.isArray(data.maminRincian)
    ? (data.maminRincian as Record<string, unknown>[])
    : [];
  const parsedRincian: RekeningMaminItem[] = rawRincian
    .slice(0, LIMITS.MAX_MAMIN_RINCIAN)
    .map((ri, idx) => ({
      id: String(ri.id || `mamin-${idx + 1}`),
      uraian: String(ri.uraian || ''),
      spesifikasi: (ri.spesifikasi as string | undefined) || undefined,
      volume: typeof ri.volume === 'number' ? ri.volume : 0,
      satuan: String(ri.satuan || (parsedKategoriBelanja === 'souvenir' ? 'Buah' : 'Pax')),
      hargaSatuan: typeof ri.hargaSatuan === 'number' ? ri.hargaSatuan : undefined,
      ppnPersen: typeof ri.ppnPersen === 'number' && ri.ppnPersen > 0 ? ri.ppnPersen : undefined,
    }))
    .filter((ri) => ri.uraian.trim() !== '');

  return {
    id,
    kodeRekening: (data.kodeRekening as string) || '',
    uraian: (data.uraian as string) || '',
    subKegiatan: (data.subKegiatan as string | undefined) || undefined,
    tahunAnggaran:
      typeof data.tahunAnggaran === 'number'
        ? data.tahunAnggaran
        : new Date().getFullYear(),
    paguAnggaran: typeof data.paguAnggaran === 'number' ? data.paguAnggaran : 0,
    isMakananMinuman:
      typeof data.isMakananMinuman === 'boolean' ? data.isMakananMinuman : undefined,
    kategoriBelanja: parsedKategoriBelanja,
    jumlahPax: typeof data.jumlahPax === 'number' ? data.jumlahPax : undefined,
    hargaPerPax: typeof data.hargaPerPax === 'number' ? data.hargaPerPax : undefined,
    maminRincian: parsedRincian.length > 0 ? parsedRincian : undefined,
    catatan: (data.catatan as string | undefined) || undefined,
    dibuatOlehId: (data.dibuatOlehId as string) || '',
    dibuatOlehNama: (data.dibuatOlehNama as string) || '',
    createdAt: formatTimestamp(data.createdAt),
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

export interface SubKegiatanMutationPayload {
  kodeSubKegiatan?: string;
  nama: string;
  catatan?: string;
}

function docToSubKegiatanMaster(
  id: string,
  data: Record<string, unknown>
): SubKegiatanMaster {
  return {
    id,
    kodeSubKegiatan: (data.kodeSubKegiatan as string | undefined) || undefined,
    nama: (data.nama as string) || '',
    catatan: (data.catatan as string | undefined) || undefined,
    dibuatOlehId: (data.dibuatOlehId as string) || '',
    dibuatOlehNama: (data.dibuatOlehNama as string) || '',
    createdAt: formatTimestamp(data.createdAt),
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

export function subscribeSubKegiatan(
  onData: (list: SubKegiatanMaster[]) => void,
  onError: (err: Error) => void
) {
  const path = 'subKegiatan';
  const q = query(collection(db, path), where('ownerId', '==', INTERNAL_WORKSPACE_ID));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((docSnap) =>
        docToSubKegiatanMaster(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      list.sort((a, b) => {
        const keyA = a.kodeSubKegiatan || a.nama;
        const keyB = b.kodeSubKegiatan || b.nama;
        const cmp = keyA.localeCompare(keyB, 'id-ID');
        if (cmp !== 0) return cmp;
        return a.nama.localeCompare(b.nama, 'id-ID');
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function createSubKegiatanDb(
  input: SubKegiatanMutationPayload,
  creator: { id: string; nama: string }
): Promise<SubKegiatanMaster> {
  const id = `subkeg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `subKegiatan/${id}`;
  const cleanNama = clampStr(input.nama, LIMITS.KEGIATAN_NAMA) || '-';
  const cleanKode = input.kodeSubKegiatan?.trim()
    ? clampStr(input.kodeSubKegiatan, LIMITS.KODE_SUBKEGIATAN)
    : undefined;
  const cleanCatatan = input.catatan?.trim()
    ? clampStr(input.catatan, LIMITS.SUBKEGIATAN_CATATAN)
    : undefined;
  const cleanCreatorId = clampStr(creator.id, LIMITS.ID) || 'system';
  const cleanCreatorNama = clampStr(creator.nama, LIMITS.NAMA) || 'Tim Wasdal';

  const payload: Record<string, unknown> = {
    ownerId: INTERNAL_WORKSPACE_ID,
    nama: cleanNama,
    dibuatOlehId: cleanCreatorId,
    dibuatOlehNama: cleanCreatorNama,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanKode) {
    payload.kodeSubKegiatan = cleanKode;
  }
  if (cleanCatatan) {
    payload.catatan = cleanCatatan;
  }

  try {
    await setDoc(doc(db, 'subKegiatan', id), payload);
    const nowStamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
    return {
      id,
      kodeSubKegiatan: cleanKode,
      nama: cleanNama,
      catatan: cleanCatatan,
      dibuatOlehId: cleanCreatorId,
      dibuatOlehNama: cleanCreatorNama,
      createdAt: nowStamp,
      updatedAt: nowStamp,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSubKegiatanDb(params: {
  id?: string;
  previousNama?: string;
  previousKodeSubKegiatan?: string;
  input: SubKegiatanMutationPayload;
  creator: { id: string; nama: string };
}): Promise<{ id: string; updatedRekeningCount: number; updatedPaketCount: number }> {
  const cleanNama = clampStr(params.input.nama, LIMITS.KEGIATAN_NAMA) || '-';
  const cleanKode = params.input.kodeSubKegiatan?.trim()
    ? clampStr(params.input.kodeSubKegiatan, LIMITS.KODE_SUBKEGIATAN)
    : undefined;
  const cleanCatatan = params.input.catatan?.trim()
    ? clampStr(params.input.catatan, LIMITS.SUBKEGIATAN_CATATAN)
    : undefined;
  const targetId =
    params.id || `subkeg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `subKegiatan/${targetId}`;
  const cleanCreatorId = clampStr(params.creator.id, LIMITS.ID) || 'system';
  const cleanCreatorNama = clampStr(params.creator.nama, LIMITS.NAMA) || 'Tim Wasdal';

  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    if (params.id) {
      ops.push((batch) =>
        batch.update(doc(db, 'subKegiatan', params.id!), {
          kodeSubKegiatan: cleanKode ? cleanKode : deleteField(),
          nama: cleanNama,
          catatan: cleanCatatan ? cleanCatatan : deleteField(),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      const createPayload: Record<string, unknown> = {
        ownerId: INTERNAL_WORKSPACE_ID,
        nama: cleanNama,
        dibuatOlehId: cleanCreatorId,
        dibuatOlehNama: cleanCreatorNama,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanKode) createPayload.kodeSubKegiatan = cleanKode;
      if (cleanCatatan) createPayload.catatan = cleanCatatan;
      ops.push((batch) => batch.set(doc(db, 'subKegiatan', targetId), createPayload));
    }

    const prevNamaTrimmed = (params.previousNama || '').trim();
    const prevNorm = prevNamaTrimmed.toLowerCase();
    const prevKodeNorm = (params.previousKodeSubKegiatan || '').trim().toLowerCase();
    const newKodeNorm = (cleanKode || '').trim().toLowerCase();
    const shouldPropagate =
      (prevNamaTrimmed !== '' && prevNamaTrimmed !== cleanNama) ||
      (cleanKode && !params.id);

    let updatedRekeningCount = 0;
    let updatedPaketCount = 0;

    if (shouldPropagate) {
      const [rekSnap, paketSnap] = await Promise.all([
        getDocs(
          query(collection(db, 'rekeningAnggaran'), where('ownerId', '==', INTERNAL_WORKSPACE_ID))
        ),
        getDocs(
          query(collection(db, 'paketPekerjaan'), where('ownerId', '==', INTERNAL_WORKSPACE_ID))
        ),
      ]);

      for (const docSnap of rekSnap.docs) {
        const data = docSnap.data();
        const rekSub = typeof data.subKegiatan === 'string' ? data.subKegiatan.trim() : '';
        const rekPrefix = extractSubKegiatanPrefix(
          typeof data.kodeRekening === 'string' ? data.kodeRekening : ''
        ).toLowerCase();
        const matchesByName = prevNorm !== '' && rekSub.toLowerCase() === prevNorm;
        const matchesByPrefix =
          !rekSub &&
          rekPrefix !== '' &&
          ((prevKodeNorm !== '' && rekPrefix === prevKodeNorm) ||
            (newKodeNorm !== '' && rekPrefix === newKodeNorm));
        if ((matchesByName || matchesByPrefix) && rekSub !== cleanNama) {
          updatedRekeningCount += 1;
          ops.push((batch) =>
            batch.update(docSnap.ref, {
              subKegiatan: cleanNama,
              updatedAt: serverTimestamp(),
            })
          );
        }
      }

      if (prevNorm !== '') {
        for (const docSnap of paketSnap.docs) {
          const data = docSnap.data();
          const pktSub = typeof data.subKegiatan === 'string' ? data.subKegiatan.trim() : '';
          if (pktSub.toLowerCase() === prevNorm && pktSub !== cleanNama) {
            updatedPaketCount += 1;
            ops.push((batch) =>
              batch.update(docSnap.ref, {
                subKegiatan: cleanNama,
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
      }
    }

    const CHUNK_SIZE = 400;
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const applyOp of ops.slice(i, i + CHUNK_SIZE)) {
        applyOp(batch);
      }
      await batch.commit();
    }

    return { id: targetId, updatedRekeningCount, updatedPaketCount };
  } catch (error) {
    handleFirestoreError(error, params.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteSubKegiatanDb(subKegiatanId: string): Promise<void> {
  const path = `subKegiatan/${subKegiatanId}`;
  try {
    await deleteDoc(doc(db, 'subKegiatan', subKegiatanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeRekeningAnggaran(
  onData: (list: RekeningAnggaran[]) => void,
  onError: (err: Error) => void
) {
  const path = 'rekeningAnggaran';
  const q = query(collection(db, path), where('ownerId', '==', INTERNAL_WORKSPACE_ID));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((docSnap) =>
        docToRekeningAnggaran(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      list.sort((a, b) => {
        if (b.tahunAnggaran !== a.tahunAnggaran) return b.tahunAnggaran - a.tahunAnggaran;
        return a.kodeRekening.localeCompare(b.kodeRekening, 'id-ID');
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function createRekeningAnggaranDb(
  input: RekeningAnggaranMutationPayload,
  creator: { id: string; nama: string }
): Promise<RekeningAnggaran> {
  const id = `rek-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `rekeningAnggaran/${id}`;
  const cleanKode = clampStr(input.kodeRekening, LIMITS.KODE_REKENING) || '-';
  const cleanUraian = clampStr(input.uraian, LIMITS.URAIAN_REKENING) || '-';
  const cleanSubKegiatan = input.subKegiatan?.trim()
    ? clampStr(input.subKegiatan, LIMITS.KEGIATAN_NAMA)
    : undefined;
  const cleanTahun = Math.max(
    2000,
    Math.min(2100, Math.round(Number(input.tahunAnggaran) || new Date().getFullYear()))
  );
  const cleanPagu = clampMoney(input.paguAnggaran) ?? 0;
  const mamin = sanitizeRekeningMaminFields(input);
  const cleanCatatan = input.catatan?.trim()
    ? clampStr(input.catatan, LIMITS.CATATAN_REKENING)
    : undefined;
  const cleanCreatorId = clampStr(creator.id, LIMITS.ID) || 'system';
  const cleanCreatorNama = clampStr(creator.nama, LIMITS.NAMA) || 'Tim Wasdal';

  const payload: Record<string, unknown> = {
    ownerId: INTERNAL_WORKSPACE_ID,
    kodeRekening: cleanKode,
    uraian: cleanUraian,
    tahunAnggaran: cleanTahun,
    paguAnggaran: cleanPagu,
    dibuatOlehId: cleanCreatorId,
    dibuatOlehNama: cleanCreatorNama,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanSubKegiatan) {
    payload.subKegiatan = cleanSubKegiatan;
  }
  if (mamin.isMakananMinuman !== undefined) {
    payload.isMakananMinuman = mamin.isMakananMinuman;
  }
  if (mamin.kategoriBelanja !== undefined) {
    payload.kategoriBelanja = mamin.kategoriBelanja;
  }
  if (mamin.jumlahPax !== undefined) {
    payload.jumlahPax = mamin.jumlahPax;
  }
  if (mamin.hargaPerPax !== undefined) {
    payload.hargaPerPax = mamin.hargaPerPax;
  }
  if (mamin.maminRincian) {
    payload.maminRincian = mamin.maminRincian;
  }
  if (cleanCatatan) {
    payload.catatan = cleanCatatan;
  }

  try {
    await setDoc(doc(db, 'rekeningAnggaran', id), payload);
    const nowStamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
    return {
      id,
      kodeRekening: cleanKode,
      uraian: cleanUraian,
      subKegiatan: cleanSubKegiatan,
      tahunAnggaran: cleanTahun,
      paguAnggaran: cleanPagu,
      isMakananMinuman: mamin.isMakananMinuman,
      kategoriBelanja: mamin.kategoriBelanja,
      jumlahPax: mamin.jumlahPax,
      hargaPerPax: mamin.hargaPerPax,
      maminRincian: mamin.maminRincian,
      catatan: cleanCatatan,
      dibuatOlehId: cleanCreatorId,
      dibuatOlehNama: cleanCreatorNama,
      createdAt: nowStamp,
      updatedAt: nowStamp,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createRekeningAnggaranBatchDb(
  inputs: RekeningAnggaranMutationPayload[],
  creator: { id: string; nama: string }
): Promise<RekeningAnggaran[]> {
  if (inputs.length === 0) return [];
  const cleanCreatorId = clampStr(creator.id, LIMITS.ID) || 'system';
  const cleanCreatorNama = clampStr(creator.nama, LIMITS.NAMA) || 'Tim Wasdal';
  const nowStamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
  const created: RekeningAnggaran[] = [];
  const batchBase = Date.now();

  try {
    const CHUNK_SIZE = 400;
    for (let offset = 0; offset < inputs.length; offset += CHUNK_SIZE) {
      const slice = inputs.slice(offset, offset + CHUNK_SIZE);
      const batch = writeBatch(db);
      slice.forEach((input, idx) => {
        const seq = offset + idx;
        const id = `rek-${batchBase}-${seq}-${Math.random().toString(36).slice(2, 6)}`;
        const cleanKode = clampStr(input.kodeRekening, LIMITS.KODE_REKENING) || '-';
        const cleanUraian = clampStr(input.uraian, LIMITS.URAIAN_REKENING) || '-';
        const cleanSubKegiatan = input.subKegiatan?.trim()
          ? clampStr(input.subKegiatan, LIMITS.KEGIATAN_NAMA)
          : undefined;
        const cleanTahun = Math.max(
          2000,
          Math.min(2100, Math.round(Number(input.tahunAnggaran) || new Date().getFullYear()))
        );
        const cleanPagu = clampMoney(input.paguAnggaran) ?? 0;
        const mamin = sanitizeRekeningMaminFields(input);
        const cleanCatatan = input.catatan?.trim()
          ? clampStr(input.catatan, LIMITS.CATATAN_REKENING)
          : undefined;

        const payload: Record<string, unknown> = {
          ownerId: INTERNAL_WORKSPACE_ID,
          kodeRekening: cleanKode,
          uraian: cleanUraian,
          tahunAnggaran: cleanTahun,
          paguAnggaran: cleanPagu,
          dibuatOlehId: cleanCreatorId,
          dibuatOlehNama: cleanCreatorNama,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (cleanSubKegiatan) {
          payload.subKegiatan = cleanSubKegiatan;
        }
        if (mamin.isMakananMinuman !== undefined) {
          payload.isMakananMinuman = mamin.isMakananMinuman;
        }
        if (mamin.kategoriBelanja !== undefined) {
          payload.kategoriBelanja = mamin.kategoriBelanja;
        }
        if (mamin.jumlahPax !== undefined) {
          payload.jumlahPax = mamin.jumlahPax;
        }
        if (mamin.hargaPerPax !== undefined) {
          payload.hargaPerPax = mamin.hargaPerPax;
        }
        if (mamin.maminRincian) {
          payload.maminRincian = mamin.maminRincian;
        }
        if (cleanCatatan) {
          payload.catatan = cleanCatatan;
        }

        batch.set(doc(db, 'rekeningAnggaran', id), payload);
        created.push({
          id,
          kodeRekening: cleanKode,
          uraian: cleanUraian,
          subKegiatan: cleanSubKegiatan,
          tahunAnggaran: cleanTahun,
          paguAnggaran: cleanPagu,
          isMakananMinuman: mamin.isMakananMinuman,
          kategoriBelanja: mamin.kategoriBelanja,
          jumlahPax: mamin.jumlahPax,
          hargaPerPax: mamin.hargaPerPax,
          maminRincian: mamin.maminRincian,
          catatan: cleanCatatan,
          dibuatOlehId: cleanCreatorId,
          dibuatOlehNama: cleanCreatorNama,
          createdAt: nowStamp,
          updatedAt: nowStamp,
        });
      });
      await batch.commit();
    }
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'rekeningAnggaran/batch');
  }
}

export async function updateRekeningAnggaranDb(
  rekeningId: string,
  input: RekeningAnggaranMutationPayload
): Promise<void> {
  const path = `rekeningAnggaran/${rekeningId}`;
  const cleanKode = clampStr(input.kodeRekening, LIMITS.KODE_REKENING) || '-';
  const cleanUraian = clampStr(input.uraian, LIMITS.URAIAN_REKENING) || '-';
  const cleanSubKegiatan = input.subKegiatan?.trim()
    ? clampStr(input.subKegiatan, LIMITS.KEGIATAN_NAMA)
    : undefined;
  const cleanTahun = Math.max(
    2000,
    Math.min(2100, Math.round(Number(input.tahunAnggaran) || new Date().getFullYear()))
  );
  const cleanPagu = clampMoney(input.paguAnggaran) ?? 0;
  const mamin = sanitizeRekeningMaminFields(input);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'rekeningAnggaran', rekeningId), {
      kodeRekening: cleanKode,
      uraian: cleanUraian,
      subKegiatan: cleanSubKegiatan ? cleanSubKegiatan : deleteField(),
      tahunAnggaran: cleanTahun,
      paguAnggaran: cleanPagu,
      isMakananMinuman:
        mamin.isMakananMinuman !== undefined ? mamin.isMakananMinuman : deleteField(),
      kategoriBelanja:
        mamin.kategoriBelanja !== undefined ? mamin.kategoriBelanja : deleteField(),
      jumlahPax: mamin.jumlahPax !== undefined ? mamin.jumlahPax : deleteField(),
      hargaPerPax: mamin.hargaPerPax !== undefined ? mamin.hargaPerPax : deleteField(),
      maminRincian: mamin.maminRincian ? mamin.maminRincian : deleteField(),
      catatan: input.catatan?.trim()
        ? clampStr(input.catatan, LIMITS.CATATAN_REKENING)
        : deleteField(),
      updatedAt: serverTimestamp(),
    });

    const paketSnap = await getDocs(
      query(collection(db, 'paketPekerjaan'), where('ownerId', '==', INTERNAL_WORKSPACE_ID))
    );
    for (const docSnap of paketSnap.docs) {
      if (docSnap.data().rekeningId === rekeningId) {
        batch.update(docSnap.ref, {
          kodeRekening: cleanKode,
          namaRekening: cleanUraian,
          tahunAnggaran: cleanTahun,
          nilaiAnggaran: cleanPagu,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRekeningAnggaranDb(rekeningId: string): Promise<void> {
  const path = `rekeningAnggaran/${rekeningId}`;
  try {
    await deleteDoc(doc(db, 'rekeningAnggaran', rekeningId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface PaketPekerjaanMutationPayload {
  rekeningId?: string;
  kodeRekening?: string;
  namaRekening?: string;
  namaKegiatan: string;
  subKegiatan: string;
  pekerjaan?: string;
  jenisPelaksanaan: JenisPelaksanaan;
  skemaKontrak?: PaketPekerjaan['skemaKontrak'];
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
  statusPencairan?: PaketPekerjaan['statusPencairan'];
  tanggalPencairan?: string;
  mekanismePencairan?: PaketPekerjaan['mekanismePencairan'];
  kodeRup?: string;
  nomorKontrak?: string;
  penyedia?: string;
  picNama?: string;
  catatan?: string;
  tahapan: TahapPekerjaan[];
}

function clampMoney(val: number | undefined): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  return Math.max(0, Math.min(1_000_000_000_000, Math.round(val)));
}

function sanitizePaketMaminFields(input: PaketPekerjaanMutationPayload): {
  isMakananMinuman?: boolean;
  kategoriBelanja?: KategoriBelanjaStored;
  jumlahPax?: number;
  hargaPerPax?: number;
  hargaRealisasi?: number;
  maminPemakaian?: PaketMaminPemakaianItem[];
} {
  const isMakananMinuman =
    typeof input.isMakananMinuman === 'boolean' ? input.isMakananMinuman : undefined;
  const kategoriBelanja = sanitizeKategoriBelanja(input.kategoriBelanja, isMakananMinuman);
  const defaultSatuan = kategoriBelanja === 'souvenir' ? 'Buah' : 'Pax';
  const cleanPemakaian =
    isMakananMinuman !== false
      ? sanitizePaketMaminPemakaian(input.maminPemakaian, defaultSatuan)
      : [];
  const sumVol = cleanPemakaian.reduce((s, r) => s + r.volume, 0);
  const jumlahPax =
    cleanPemakaian.length > 0
      ? Math.max(1, Math.min(1_000_000, sumVol))
      : isMakananMinuman !== false &&
        typeof input.jumlahPax === 'number' &&
        Number.isFinite(input.jumlahPax)
      ? Math.max(1, Math.min(1_000_000, Math.round(input.jumlahPax)))
      : undefined;
  const hargaPerPaxRaw =
    isMakananMinuman !== false ? clampMoney(input.hargaPerPax) : undefined;
  const hargaPerPax =
    hargaPerPaxRaw !== undefined
      ? Math.min(1_000_000_000, hargaPerPaxRaw)
      : cleanPemakaian.length === 1 && cleanPemakaian[0].hargaSatuan !== undefined
      ? cleanPemakaian[0].hargaSatuan
      : undefined;
  const hasItemRealisasi = cleanPemakaian.some(
    (mi) => typeof mi.hargaRealisasi === 'number'
  );
  const sumItemRealisasi = cleanPemakaian.reduce(
    (s, mi) =>
      s +
      (typeof mi.hargaRealisasi === 'number' && mi.volume > 0
        ? Math.round(mi.volume * mi.hargaRealisasi)
        : 0),
    0
  );
  const hargaRealisasi =
    isMakananMinuman !== false
      ? hasItemRealisasi
        ? clampMoney(sumItemRealisasi)
        : clampMoney(input.hargaRealisasi)
      : undefined;
  return {
    isMakananMinuman,
    kategoriBelanja,
    jumlahPax,
    hargaPerPax,
    hargaRealisasi,
    maminPemakaian: cleanPemakaian.length > 0 ? cleanPemakaian : undefined,
  };
}

export async function createPaketPekerjaanDb(
  input: PaketPekerjaanMutationPayload,
  creator: { id: string; nama: string }
): Promise<string> {
  const id = `paket-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `paketPekerjaan/${id}`;
  const cleanBudget = clampMoney(input.nilaiAnggaran) ?? 0;
  const cleanHps = clampMoney(input.hps);
  const cleanNilaiKontrak = clampMoney(input.nilaiKontrak);
  const mamin = sanitizePaketMaminFields(input);
  const cleanDurasi =
    typeof input.durasiHariKerja === 'number' && Number.isFinite(input.durasiHariKerja)
      ? Math.max(1, Math.min(1825, Math.round(input.durasiHariKerja)))
      : undefined;
  const cleanTahun =
    typeof input.tahunAnggaran === 'number' && Number.isFinite(input.tahunAnggaran)
      ? Math.max(2000, Math.min(2100, Math.round(input.tahunAnggaran)))
      : undefined;

  const payload: Record<string, unknown> = {
    ownerId: INTERNAL_WORKSPACE_ID,
    namaKegiatan: clampStr(input.namaKegiatan, LIMITS.KEGIATAN_NAMA) || '-',
    subKegiatan: clampStr(input.subKegiatan, LIMITS.KEGIATAN_NAMA) || '-',
    jenisPelaksanaan: input.jenisPelaksanaan,
    nilaiAnggaran: cleanBudget,
    tanggalMulai: clampStr(input.tanggalMulai, LIMITS.DATE_STR),
    tenggatWaktu: clampStr(input.tenggatWaktu, LIMITS.DATE_STR),
    tahapan: sanitizeTahapanPekerjaan(input.tahapan),
    dibuatOlehId: clampStr(creator.id, LIMITS.ID) || 'system',
    dibuatOlehNama: clampStr(creator.nama, LIMITS.NAMA) || 'Tim Wasdal',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.rekeningId?.trim()) {
    payload.rekeningId = clampStr(input.rekeningId, LIMITS.ID);
  }
  if (input.kodeRekening?.trim()) {
    payload.kodeRekening = clampStr(input.kodeRekening, LIMITS.KODE_REKENING);
  }
  if (input.namaRekening?.trim()) {
    payload.namaRekening = clampStr(input.namaRekening, LIMITS.URAIAN_REKENING);
  }
  if (input.pekerjaan?.trim()) {
    payload.pekerjaan = clampStr(input.pekerjaan, LIMITS.KEGIATAN_NAMA);
  }
  if (input.skemaKontrak) {
    payload.skemaKontrak = input.skemaKontrak;
  }
  if (cleanTahun !== undefined) {
    payload.tahunAnggaran = cleanTahun;
  }
  if (cleanHps !== undefined) {
    payload.hps = cleanHps;
  }
  if (cleanNilaiKontrak !== undefined) {
    payload.nilaiKontrak = cleanNilaiKontrak;
  }
  if (mamin.isMakananMinuman !== undefined) {
    payload.isMakananMinuman = mamin.isMakananMinuman;
  }
  if (mamin.kategoriBelanja !== undefined) {
    payload.kategoriBelanja = mamin.kategoriBelanja;
  }
  if (mamin.jumlahPax !== undefined) {
    payload.jumlahPax = mamin.jumlahPax;
  }
  if (mamin.hargaPerPax !== undefined) {
    payload.hargaPerPax = mamin.hargaPerPax;
  }
  if (mamin.hargaRealisasi !== undefined) {
    payload.hargaRealisasi = mamin.hargaRealisasi;
  }
  if (mamin.maminPemakaian) {
    payload.maminPemakaian = mamin.maminPemakaian;
  }
  if (cleanDurasi !== undefined) {
    payload.durasiHariKerja = cleanDurasi;
  }
  if (input.tanggalSelesai?.trim()) {
    payload.tanggalSelesai = clampStr(input.tanggalSelesai, LIMITS.DATE_STR);
  }
  if (input.skemaPembayaran) {
    payload.skemaPembayaran = input.skemaPembayaran;
  }
  if (
    input.skemaPembayaran === 'Termin' &&
    Array.isArray(input.terminPencairan) &&
    input.terminPencairan.length > 0
  ) {
    payload.terminPencairan = sanitizeTerminPekerjaan(input.terminPencairan);
  }
  if (input.statusPencairan) {
    payload.statusPencairan = input.statusPencairan;
  }
  if (input.skemaPembayaran !== 'Termin' && input.tanggalPencairan?.trim()) {
    payload.tanggalPencairan = clampStr(input.tanggalPencairan, LIMITS.DATE_STR);
  }
  if (input.mekanismePencairan) {
    payload.mekanismePencairan = input.mekanismePencairan;
  }
  if (input.kodeRup?.trim()) {
    payload.kodeRup = clampStr(input.kodeRup, LIMITS.KODE_RUP);
  }
  if (input.nomorKontrak?.trim()) {
    payload.nomorKontrak = clampStr(input.nomorKontrak, LIMITS.NOMOR_SURAT);
  }
  if (input.penyedia?.trim()) {
    payload.penyedia = clampStr(input.penyedia, LIMITS.PENYEDIA);
  }
  if (input.picNama?.trim()) {
    payload.picNama = clampStr(input.picNama, LIMITS.NAMA);
  }
  if (input.catatan?.trim()) {
    payload.catatan = clampStr(input.catatan, LIMITS.CATATAN_AGENDA);
  }

  try {
    await setDoc(doc(db, 'paketPekerjaan', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePaketPekerjaanDb(
  paketId: string,
  input: PaketPekerjaanMutationPayload
): Promise<void> {
  const path = `paketPekerjaan/${paketId}`;
  const cleanBudget = clampMoney(input.nilaiAnggaran) ?? 0;
  const cleanHps = clampMoney(input.hps);
  const cleanNilaiKontrak = clampMoney(input.nilaiKontrak);
  const mamin = sanitizePaketMaminFields(input);
  const cleanDurasi =
    typeof input.durasiHariKerja === 'number' && Number.isFinite(input.durasiHariKerja)
      ? Math.max(1, Math.min(1825, Math.round(input.durasiHariKerja)))
      : undefined;
  const cleanTahun =
    typeof input.tahunAnggaran === 'number' && Number.isFinite(input.tahunAnggaran)
      ? Math.max(2000, Math.min(2100, Math.round(input.tahunAnggaran)))
      : undefined;

  const isTermin =
    input.skemaPembayaran === 'Termin' &&
    Array.isArray(input.terminPencairan) &&
    input.terminPencairan.length > 0;

  const updatePayload: Record<string, unknown> = {
    rekeningId: input.rekeningId?.trim()
      ? clampStr(input.rekeningId, LIMITS.ID)
      : deleteField(),
    kodeRekening: input.kodeRekening?.trim()
      ? clampStr(input.kodeRekening, LIMITS.KODE_REKENING)
      : deleteField(),
    namaRekening: input.namaRekening?.trim()
      ? clampStr(input.namaRekening, LIMITS.URAIAN_REKENING)
      : deleteField(),
    namaKegiatan: clampStr(input.namaKegiatan, LIMITS.KEGIATAN_NAMA) || '-',
    subKegiatan: clampStr(input.subKegiatan, LIMITS.KEGIATAN_NAMA) || '-',
    pekerjaan: input.pekerjaan?.trim()
      ? clampStr(input.pekerjaan, LIMITS.KEGIATAN_NAMA)
      : deleteField(),
    jenisPelaksanaan: input.jenisPelaksanaan,
    skemaKontrak: input.skemaKontrak ? input.skemaKontrak : deleteField(),
    tahunAnggaran: cleanTahun !== undefined ? cleanTahun : deleteField(),
    nilaiAnggaran: cleanBudget,
    hps: cleanHps !== undefined ? cleanHps : deleteField(),
    nilaiKontrak: cleanNilaiKontrak !== undefined ? cleanNilaiKontrak : deleteField(),
    isMakananMinuman:
      mamin.isMakananMinuman !== undefined ? mamin.isMakananMinuman : deleteField(),
    kategoriBelanja:
      mamin.kategoriBelanja !== undefined ? mamin.kategoriBelanja : deleteField(),
    jumlahPax: mamin.jumlahPax !== undefined ? mamin.jumlahPax : deleteField(),
    hargaPerPax: mamin.hargaPerPax !== undefined ? mamin.hargaPerPax : deleteField(),
    hargaRealisasi:
      mamin.hargaRealisasi !== undefined ? mamin.hargaRealisasi : deleteField(),
    maminPemakaian: mamin.maminPemakaian ? mamin.maminPemakaian : deleteField(),
    tanggalMulai: clampStr(input.tanggalMulai, LIMITS.DATE_STR),
    durasiHariKerja: cleanDurasi !== undefined ? cleanDurasi : deleteField(),
    tenggatWaktu: clampStr(input.tenggatWaktu, LIMITS.DATE_STR),
    tanggalSelesai: input.tanggalSelesai?.trim()
      ? clampStr(input.tanggalSelesai, LIMITS.DATE_STR)
      : deleteField(),
    skemaPembayaran: input.skemaPembayaran ? input.skemaPembayaran : deleteField(),
    terminPencairan: isTermin
      ? sanitizeTerminPekerjaan(input.terminPencairan!)
      : deleteField(),
    statusPencairan: input.statusPencairan ? input.statusPencairan : deleteField(),
    tanggalPencairan:
      !isTermin && input.tanggalPencairan?.trim()
        ? clampStr(input.tanggalPencairan, LIMITS.DATE_STR)
        : deleteField(),
    mekanismePencairan: input.mekanismePencairan ? input.mekanismePencairan : deleteField(),
    kodeRup: input.kodeRup?.trim()
      ? clampStr(input.kodeRup, LIMITS.KODE_RUP)
      : deleteField(),
    nomorKontrak: input.nomorKontrak?.trim()
      ? clampStr(input.nomorKontrak, LIMITS.NOMOR_SURAT)
      : deleteField(),
    penyedia: input.penyedia?.trim()
      ? clampStr(input.penyedia, LIMITS.PENYEDIA)
      : deleteField(),
    picNama: input.picNama?.trim()
      ? clampStr(input.picNama, LIMITS.NAMA)
      : deleteField(),
    catatan: input.catatan?.trim()
      ? clampStr(input.catatan, LIMITS.CATATAN_AGENDA)
      : deleteField(),
    tahapan: sanitizeTahapanPekerjaan(input.tahapan),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'paketPekerjaan', paketId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePaketPekerjaanTahapanDb(
  paketId: string,
  tahapan: TahapPekerjaan[],
  tanggalSelesai?: string,
  pencairan?: {
    skemaPembayaran?: SkemaPembayaran;
    terminPencairan?: TerminPekerjaan[];
    statusPencairan?: PaketPekerjaan['statusPencairan'];
    tanggalPencairan?: string;
    mekanismePencairan?: PaketPekerjaan['mekanismePencairan'];
  }
): Promise<void> {
  const path = `paketPekerjaan/${paketId}`;
  const updatePayload: Record<string, unknown> = {
    tahapan: sanitizeTahapanPekerjaan(tahapan),
    tanggalSelesai: tanggalSelesai?.trim()
      ? clampStr(tanggalSelesai, LIMITS.DATE_STR)
      : deleteField(),
    updatedAt: serverTimestamp(),
  };
  if (pencairan) {
    if (pencairan.skemaPembayaran !== undefined) {
      updatePayload.skemaPembayaran = pencairan.skemaPembayaran;
      if (
        pencairan.skemaPembayaran === 'Termin' &&
        Array.isArray(pencairan.terminPencairan) &&
        pencairan.terminPencairan.length > 0
      ) {
        updatePayload.terminPencairan = sanitizeTerminPekerjaan(pencairan.terminPencairan);
        updatePayload.tanggalPencairan = deleteField();
      } else if (pencairan.skemaPembayaran === 'Sekaligus') {
        updatePayload.terminPencairan = deleteField();
      }
    } else if (Array.isArray(pencairan.terminPencairan)) {
      updatePayload.terminPencairan =
        pencairan.terminPencairan.length > 0
          ? sanitizeTerminPekerjaan(pencairan.terminPencairan)
          : deleteField();
    }
    if (pencairan.statusPencairan !== undefined) {
      updatePayload.statusPencairan = pencairan.statusPencairan;
    }
    if (pencairan.skemaPembayaran !== 'Termin' && 'tanggalPencairan' in pencairan) {
      updatePayload.tanggalPencairan = pencairan.tanggalPencairan?.trim()
        ? clampStr(pencairan.tanggalPencairan, LIMITS.DATE_STR)
        : deleteField();
    }
    if (pencairan.mekanismePencairan !== undefined) {
      updatePayload.mekanismePencairan = pencairan.mekanismePencairan
        ? pencairan.mekanismePencairan
        : deleteField();
    }
  }
  try {
    await updateDoc(doc(db, 'paketPekerjaan', paketId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePaketPekerjaanDb(paketId: string): Promise<void> {
  const path = `paketPekerjaan/${paketId}`;
  try {
    await deleteDoc(doc(db, 'paketPekerjaan', paketId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

