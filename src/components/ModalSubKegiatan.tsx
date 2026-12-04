import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Info,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { PaketPekerjaan, RekeningAnggaran, SubKegiatanMaster } from '../types';
import { SubKegiatanMutationPayload } from '../services/firestoreService';
import {
  MAX_CATATAN_SUBKEGIATAN,
  MAX_KODE_SUBKEGIATAN,
  MAX_NAMA_SUBKEGIATAN,
  SubKegiatanSummaryItem,
  formatRupiah,
  getTodayLocalIso,
  summarizeSubKegiatanMaster,
  validateSubKegiatanInput,
} from '../utils/pekerjaanLogic';
import {
  TahunAnggaranFilter,
  filterPaketByTahunAnggaran,
  filterRekeningByTahunAnggaran,
  getSelectableTahunAnggaranOptions,
} from '../utils/tahunAnggaranLogic';

export interface SubKegiatanEditTarget {
  id?: string;
  kodeSubKegiatan?: string;
  nama: string;
  catatan?: string;
}

interface ModalSubKegiatanProps {
  isOpen: boolean;
  onClose: () => void;
  subKegiatanList: SubKegiatanMaster[];
  rekeningList: RekeningAnggaran[];
  paketList: PaketPekerjaan[];
  defaultTahunAnggaran?: TahunAnggaranFilter;
  initialEditTarget?: SubKegiatanEditTarget | null;
  onSaveSubKegiatan: (params: {
    id?: string;
    previousNama?: string;
    previousKodeSubKegiatan?: string;
    input: SubKegiatanMutationPayload;
  }) => Promise<void>;
  onDeleteSubKegiatan: (subKegiatanId: string) => Promise<void>;
}

export const ModalSubKegiatan: React.FC<ModalSubKegiatanProps> = ({
  isOpen,
  onClose,
  subKegiatanList,
  rekeningList,
  paketList,
  defaultTahunAnggaran = 'all',
  initialEditTarget,
  onSaveSubKegiatan,
  onDeleteSubKegiatan,
}) => {
  const todayIso = useMemo(() => getTodayLocalIso(), []);
  const currentCalendarYear = new Date().getFullYear();
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const [isEditingMode, setIsEditingMode] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [previousNama, setPreviousNama] = useState<string | undefined>(undefined);
  const [previousKode, setPreviousKode] = useState<string | undefined>(undefined);

  const [kodeSubKegiatan, setKodeSubKegiatan] = useState('');
  const [nama, setNama] = useState('');
  const [catatan, setCatatan] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTahun, setFilterTahun] = useState<TahunAnggaranFilter>(defaultTahunAnggaran);

  const [errorMessage, setErrorMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);

  const availableYears = useMemo(() => {
    const years = new Set(
      getSelectableTahunAnggaranOptions({
        suratList: [],
        agendaList: [],
        paketList,
        rekeningList,
        currentYear: currentCalendarYear,
      })
    );
    if (typeof defaultTahunAnggaran === 'number' && Number.isInteger(defaultTahunAnggaran)) {
      years.add(defaultTahunAnggaran);
    }
    if (typeof filterTahun === 'number' && Number.isInteger(filterTahun)) {
      years.add(filterTahun);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [paketList, rekeningList, currentCalendarYear, defaultTahunAnggaran, filterTahun]);

  const scopedRekeningList = useMemo(
    () => filterRekeningByTahunAnggaran(rekeningList, filterTahun),
    [rekeningList, filterTahun]
  );

  const scopedPaketList = useMemo(
    () => filterPaketByTahunAnggaran(paketList, filterTahun, rekeningList),
    [paketList, filterTahun, rekeningList]
  );

  const summaryItems = useMemo(
    () =>
      summarizeSubKegiatanMaster(
        subKegiatanList,
        scopedRekeningList,
        scopedPaketList,
        todayIso
      ),
    [subKegiatanList, scopedRekeningList, scopedPaketList, todayIso]
  );

  const globalSummaryItems = useMemo(
    () => summarizeSubKegiatanMaster(subKegiatanList, rekeningList, paketList, todayIso),
    [subKegiatanList, rekeningList, paketList, todayIso]
  );

  const globalSummaryByKey = useMemo(() => {
    const map = new Map<string, SubKegiatanSummaryItem>();
    for (const item of globalSummaryItems) {
      map.set(item.groupKey, item);
    }
    return map;
  }, [globalSummaryItems]);

  const resetForm = () => {
    setIsEditingMode(false);
    setEditingId(undefined);
    setPreviousNama(undefined);
    setPreviousKode(undefined);
    setKodeSubKegiatan('');
    setNama('');
    setCatatan('');
    setErrorMessage('');
  };

  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    setFilterTahun(defaultTahunAnggaran);
    setConfirmDeleteId(null);
    setIsDeletingId(null);
    setErrorMessage('');

    if (initialEditTarget) {
      const matched = globalSummaryItems.find(
        (s) =>
          (initialEditTarget.id && s.id === initialEditTarget.id) ||
          s.nama.trim().toLowerCase() === initialEditTarget.nama.trim().toLowerCase()
      );
      setIsEditingMode(true);
      setEditingId(matched?.id ?? initialEditTarget.id);
      setPreviousNama(matched?.nama ?? initialEditTarget.nama);
      setPreviousKode(matched?.kodeSubKegiatan ?? initialEditTarget.kodeSubKegiatan);
      setKodeSubKegiatan(matched?.kodeSubKegiatan ?? initialEditTarget.kodeSubKegiatan ?? '');
      setNama(matched?.nama ?? initialEditTarget.nama);
      setCatatan(matched?.catatan ?? initialEditTarget.catatan ?? '');
    } else {
      resetForm();
    }
  }, [isOpen, initialEditTarget, defaultTahunAnggaran]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return summaryItems;
    return summaryItems.filter(
      (item) =>
        item.nama.toLowerCase().includes(q) ||
        (item.kodeSubKegiatan || '').toLowerCase().includes(q) ||
        (item.catatan || '').toLowerCase().includes(q)
    );
  }, [summaryItems, searchQuery]);

  const activeEditingUsage = useMemo(() => {
    if (!isEditingMode) return null;
    return (
      globalSummaryItems.find(
        (item) =>
          (editingId && item.id === editingId) ||
          (previousNama &&
            item.nama.trim().toLowerCase() === previousNama.trim().toLowerCase())
      ) || null
    );
  }, [isEditingMode, globalSummaryItems, editingId, previousNama]);

  if (!isOpen) return null;

  const handleStartEdit = (item: SubKegiatanSummaryItem) => {
    setIsEditingMode(true);
    setEditingId(item.id);
    setPreviousNama(item.nama);
    setPreviousKode(item.kodeSubKegiatan);
    setKodeSubKegiatan(item.kodeSubKegiatan || '');
    setNama(item.nama);
    setCatatan(item.catatan || '');
    setErrorMessage('');
    setConfirmDeleteId(null);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateSubKegiatanInput(
      {
        kodeSubKegiatan: kodeSubKegiatan.trim() || undefined,
        nama: nama.trim(),
        catatan: catatan.trim() || undefined,
      },
      globalSummaryItems,
      isEditingMode ? { id: editingId, previousNama } : undefined
    );

    if (validationErr) {
      setErrorMessage(validationErr);
      return;
    }

    setErrorMessage('');
    setIsSaving(true);
    try {
      await onSaveSubKegiatan({
        id: isEditingMode ? editingId : undefined,
        previousNama: isEditingMode ? previousNama : undefined,
        previousKodeSubKegiatan: isEditingMode ? previousKode : undefined,
        input: {
          kodeSubKegiatan: kodeSubKegiatan.trim() || undefined,
          nama: nama.trim(),
          catatan: catatan.trim() || undefined,
        },
      });
      resetForm();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan data Sub Kegiatan.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async (subKegiatanId: string) => {
    setErrorMessage('');
    setIsDeletingId(subKegiatanId);
    try {
      await onDeleteSubKegiatan(subKegiatanId);
      setConfirmDeleteId(null);
      if (editingId === subKegiatanId) {
        resetForm();
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghapus Sub Kegiatan.'
      );
    } finally {
      setIsDeletingId(null);
    }
  };

  const persistedCount = summaryItems.filter((s) => s.isMasterPersisted).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-subkegiatan-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 text-sky-300" />
            </div>
            <div className="min-w-0">
              <h2
                id="modal-subkegiatan-title"
                className="text-sm sm:text-base font-bold truncate"
              >
                Kelola Master Sub Kegiatan
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Tambah, edit, atau hapus daftar Sub Kegiatan untuk pengelompokan Kode Rekening dan Kegiatan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kelola sub kegiatan"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 text-xs"
        >
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Form Tambah / Edit */}
          <form
            onSubmit={handleSubmit}
            className="p-4 rounded-xl border border-slate-200 bg-slate-50/80 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                {isEditingMode ? 'Edit Sub Kegiatan' : 'Tambah Sub Kegiatan Baru'}
              </h3>
              {isEditingMode && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Batal Edit
                </button>
              )}
            </div>

            {isEditingMode &&
              activeEditingUsage &&
              (activeEditingUsage.rekeningCount > 0 || activeEditingUsage.paketCount > 0) && (
                <div className="flex items-start gap-2 p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-[11px]">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-blue-700" />
                  <span>
                    Perubahan nama akan otomatis diperbarui pada{' '}
                    <strong>{activeEditingUsage.rekeningCount} Kode Rekening</strong> dan{' '}
                    <strong>{activeEditingUsage.paketCount} Paket Kegiatan</strong> terkait.
                  </span>
                </div>
              )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4">
                <label
                  htmlFor="subkegiatan-kode-input"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Kode Sub Kegiatan (Opsional)
                </label>
                <input
                  id="subkegiatan-kode-input"
                  type="text"
                  maxLength={MAX_KODE_SUBKEGIATAN}
                  value={kodeSubKegiatan}
                  onChange={(e) => setKodeSubKegiatan(e.target.value)}
                  placeholder="Contoh: 1.04.02.2.05.0001"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Awalan kode dipakai untuk pengenalan otomatis rekening SIPD.
                </p>
              </div>

              <div className="sm:col-span-8">
                <label
                  htmlFor="subkegiatan-nama-input"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Nama Sub Kegiatan <span className="text-rose-600">*</span>
                </label>
                <input
                  id="subkegiatan-nama-input"
                  type="text"
                  required
                  maxLength={MAX_NAMA_SUBKEGIATAN}
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Contoh: FASILITASI PENGELOLAAN KELEMBAGAAN DAN PEMILIK/PENGHUNI RUMAH SUSUN"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="sm:col-span-12">
                <label
                  htmlFor="subkegiatan-catatan-input"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Catatan (Opsional)
                </label>
                <input
                  id="subkegiatan-catatan-input"
                  type="text"
                  maxLength={MAX_CATATAN_SUBKEGIATAN}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Keterangan singkat lingkup Sub Kegiatan..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="submit"
                disabled={isSaving}
                data-testid="submit-subkegiatan-btn"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                {isEditingMode ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>{isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isSaving ? 'Menyimpan...' : 'Tambah Sub Kegiatan'}</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Daftar Sub Kegiatan */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  Daftar Sub Kegiatan ({summaryItems.length})
                </h3>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {filterTahun === 'all' ? 'Lintas semua TA' : `Menampilkan ringkasan TA ${filterTahun}`} ·{' '}
                  {persistedCount} tersimpan di Master · {summaryItems.length - persistedCount}{' '}
                  terdeteksi dari Rekening/Kegiatan
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                <select
                  aria-label="Filter tahun sub kegiatan"
                  data-testid="subkegiatan-tahun-filter"
                  value={filterTahun === 'all' ? 'all' : String(filterTahun)}
                  onChange={(e) =>
                    setFilterTahun(e.target.value === 'all' ? 'all' : Number(e.target.value))
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-semibold text-slate-800"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      TA {yr}
                      {yr === defaultTahunAnggaran ? ' (Aktif)' : ''}
                    </option>
                  ))}
                  <option value="all">Semua TA</option>
                </select>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="subkegiatan-search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari kode atau nama sub kegiatan..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            </div>

            {filteredItems.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 text-center text-slate-500 text-xs">
                {summaryItems.length === 0
                  ? 'Belum ada Sub Kegiatan terdaftar. Tambahkan Sub Kegiatan baru melalui formulir di atas.'
                  : 'Tidak ada Sub Kegiatan yang sesuai dengan pencarian Anda.'}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredItems.map((item, idx) => {
                  const isInUse = item.rekeningCount > 0 || item.paketCount > 0;
                  const globalItem = globalSummaryByKey.get(item.groupKey);
                  const globalInUse =
                    isInUse ||
                    Boolean(
                      globalItem && (globalItem.rekeningCount > 0 || globalItem.paketCount > 0)
                    );
                  const canDelete = Boolean(item.id && item.isMasterPersisted && !globalInUse);
                  const isConfirmingDelete = Boolean(item.id && confirmDeleteId === item.id);
                  const isBeingEdited =
                    isEditingMode &&
                    ((editingId && item.id === editingId) ||
                      (previousNama &&
                        item.nama.trim().toLowerCase() === previousNama.trim().toLowerCase()));

                  return (
                    <div
                      key={item.id || item.groupKey}
                      data-testid={`subkegiatan-row-${idx}`}
                      className={`p-3 rounded-xl border transition-colors ${
                        isBeingEdited
                          ? 'border-blue-500 bg-blue-50/60'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                        <div className="min-w-0 space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {item.kodeSubKegiatan && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-800 text-[10px] font-bold tabular-nums">
                                {item.kodeSubKegiatan}
                              </span>
                            )}
                            {item.isMasterPersisted ? (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold">
                                Master Tersimpan
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                                Terdeteksi Otomatis
                              </span>
                            )}
                            <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                              {item.rekeningCount} rekening · {item.paketCount} kegiatan · Pagu{' '}
                              {formatRupiah(item.totalPagu)}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-900 break-words">
                            {item.nama}
                          </div>
                          {item.catatan && (
                            <p className="text-[11px] text-slate-600 break-words">
                              {item.catatan}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-start">
                          <button
                            type="button"
                            data-testid={`edit-subkegiatan-${idx}`}
                            onClick={() => handleStartEdit(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3 h-3 text-blue-600" />
                            <span>Edit</span>
                          </button>

                          {isConfirmingDelete && item.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                data-testid={`confirm-delete-subkegiatan-${idx}`}
                                disabled={isDeletingId === item.id}
                                onClick={() => handleConfirmDelete(item.id!)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                              >
                                {isDeletingId === item.id ? 'Menghapus...' : 'Ya, Hapus'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-semibold cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              data-testid={`delete-subkegiatan-${idx}`}
                              disabled={!canDelete}
                              title={
                                !item.isMasterPersisted
                                  ? 'Item terdeteksi otomatis dari Rekening/Kegiatan — klik Edit untuk mengelola namanya'
                                  : isInUse
                                  ? `Tidak dapat dihapus karena masih digunakan oleh ${item.rekeningCount} rekening & ${item.paketCount} kegiatan`
                                  : globalInUse && globalItem
                                  ? `Tidak dapat dihapus karena masih digunakan di tahun anggaran lain (${globalItem.rekeningCount} rekening & ${globalItem.paketCount} kegiatan)`
                                  : 'Hapus Sub Kegiatan dari Master'
                              }
                              onClick={() => item.id && setConfirmDeleteId(item.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-45 disabled:cursor-not-allowed text-rose-700 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Hapus</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
