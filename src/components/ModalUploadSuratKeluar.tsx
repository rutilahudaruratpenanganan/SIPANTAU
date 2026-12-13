import React, { useState, useEffect } from 'react';
import { X, Upload, FileCheck, CheckCircle2, AlertCircle, Copy, Sparkles } from 'lucide-react';
import { SuratMasuk, DokumenFile } from '../types';
import {
  ALLOWED_PDF_MIME,
  decodeAndVerifyPdfDataUrl,
  validatePdfFileMetadata,
} from '../utils/pdfValidation';

export interface SuratKeluarPrefill {
  nomorSuratKeluar?: string;
  perihalSuratKeluar?: string;
  draftText?: string;
}

interface ModalUploadSuratKeluarProps {
  isOpen: boolean;
  onClose: () => void;
  surat: SuratMasuk | null;
  prefill?: SuratKeluarPrefill | null;
  onSaveSuratKeluar: (
    suratId: string,
    fileData: DokumenFile,
    nomorSuratKeluar: string,
    tanggalSuratKeluar: string,
    perihalSuratKeluar: string,
    tandaiSelesai: boolean
  ) => void;
  currentPengunggah: string;
}

export const ModalUploadSuratKeluar: React.FC<ModalUploadSuratKeluarProps> = ({
  isOpen,
  onClose,
  surat,
  prefill,
  onSaveSuratKeluar,
  currentPengunggah,
}) => {
  const [nomorSuratKeluar, setNomorSuratKeluar] = useState(
    prefill?.nomorSuratKeluar ||
      surat?.nomorSuratKeluar ||
      `503/WASDAL/${Date.now().toString().slice(-4)}/DPKP`
  );
  const [tanggalSuratKeluar, setTanggalSuratKeluar] = useState(
    surat?.tanggalSuratKeluar || new Date().toISOString().split('T')[0]
  );
  const [perihalSuratKeluar, setPerihalSuratKeluar] = useState(
    prefill?.perihalSuratKeluar ||
      surat?.perihalSuratKeluar ||
      (surat ? `Jawaban / Tanggapan atas ${surat.perihal}` : '')
  );
  const [tandaiSelesai, setTandaiSelesai] = useState(true);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewData, setFilePreviewData] = useState<DokumenFile | null>(
    surat?.fileSuratKeluar || null
  );
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Sync only when modal opens or active surat ID changes (avoid wiping selectedFile during snapshot updates)
  useEffect(() => {
    if (!isOpen || !surat) return;
    setNomorSuratKeluar(
      prefill?.nomorSuratKeluar ||
        surat.nomorSuratKeluar ||
        `503/WASDAL/${Date.now().toString().slice(-4)}/DPKP`
    );
    setTanggalSuratKeluar(
      surat.tanggalSuratKeluar || new Date().toISOString().split('T')[0]
    );
    setPerihalSuratKeluar(
      prefill?.perihalSuratKeluar ||
        surat.perihalSuratKeluar ||
        `Jawaban / Tanggapan atas ${surat.perihal}`
    );
    setFilePreviewData(surat.fileSuratKeluar || null);
    setTandaiSelesai(true);
    setCopiedDraft(false);
    setSelectedFile(null);
    setIsReadingFile(false);
    setErrorMessage('');
  }, [isOpen, surat?.id, prefill?.nomorSuratKeluar, prefill?.perihalSuratKeluar, prefill?.draftText]);

  if (!isOpen || !surat) return null;

  const handleCopyDraft = async () => {
    if (!prefill?.draftText) return;
    try {
      await navigator.clipboard.writeText(prefill.draftText);
      setCopiedDraft(true);
      window.setTimeout(() => setCopiedDraft(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    if (inputEl.files && inputEl.files[0]) {
      const file = inputEl.files[0];
      const metaError = validatePdfFileMetadata(file);
      if (metaError) {
        setErrorMessage(metaError);
        inputEl.value = '';
        return;
      }

      setErrorMessage('');
      setSelectedFile(file);
      setIsReadingFile(true);

      const sizeFormatted = Math.max(0.1, file.size / (1024 * 1024)).toFixed(1) + ' MB';
      const fileData: DokumenFile = {
        nama: file.name,
        ukuran: sizeFormatted,
        tipe: ALLOWED_PDF_MIME,
        tanggalUnggah: new Date().toISOString().replace('T', ' ').substring(0, 16),
        pengunggah: currentPengunggah,
      };

      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!decodeAndVerifyPdfDataUrl(result)) {
          setErrorMessage('Isi berkas tidak valid. Pastikan file merupakan dokumen PDF asli (%PDF-).');
          setSelectedFile(null);
          setIsReadingFile(false);
          inputEl.value = '';
          return;
        }
        fileData.dataUrl = result;
        setFilePreviewData(fileData);
        setIsReadingFile(false);
      };
      reader.onerror = () => {
        setErrorMessage('Gagal membaca berkas PDF yang dipilih. Silakan coba lagi.');
        setSelectedFile(null);
        setIsReadingFile(false);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadingFile) {
      setErrorMessage('Mohon tunggu hingga proses pembacaan berkas PDF selesai.');
      return;
    }

    if (!filePreviewData) {
      setErrorMessage('Silakan pilih berkas PDF Surat Keluar terlebih dahulu.');
      return;
    }

    onSaveSuratKeluar(
      surat.id,
      filePreviewData,
      nomorSuratKeluar,
      tanggalSuratKeluar,
      perihalSuratKeluar,
      tandaiSelesai
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white border-b border-slate-800">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-emerald-400" />
              Upload Berkas Surat Keluar (PDF)
            </h2>
            <p className="text-xs text-slate-400">
              Dokumen resmi jawaban / tindak lanjut akhir yang telah diparaf atau ditandatangani
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Surat Masuk Context */}
        <div className="p-4 bg-emerald-50/70 border-b border-emerald-100 text-xs">
          <div className="font-semibold text-emerald-950">
            Tindak Lanjut Surat Masuk: {surat.nomorSurat || `Surat Tanggal ${surat.tanggalSurat}`}
          </div>
          <div className="text-emerald-800 mt-0.5 truncate">
            {surat.perihal}
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          {prefill?.draftText && (
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-indigo-950 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  Draf Konsep Surat (Diteruskan dari Pemantauan Pekerjaan)
                </span>
                <button
                  type="button"
                  onClick={handleCopyDraft}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-indigo-200 hover:bg-indigo-100 text-indigo-800 font-semibold"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedDraft ? 'Tersalin' : 'Salin Draf'}</span>
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-800 bg-white p-2.5 rounded-lg border border-indigo-100 max-h-40 overflow-y-auto">
                {prefill.draftText}
              </pre>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-rose-800 flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Nomor Surat Keluar <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={nomorSuratKeluar}
                onChange={(e) => setNomorSuratKeluar(e.target.value)}
                placeholder="Contoh: 503/WASDAL/1102/DPKP"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Tanggal Surat Keluar <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={tanggalSuratKeluar}
                onChange={(e) => setTanggalSuratKeluar(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Perihal Surat Keluar <span className="text-rose-500">*</span>
            </label>
            <textarea
              required
              rows={2}
              value={perihalSuratKeluar}
              onChange={(e) => setPerihalSuratKeluar(e.target.value)}
              placeholder="Perihal surat balasan / penjelasan / surat keterangan..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
            />
          </div>

          {/* Upload PDF Box */}
          <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/80">
            <label className="block font-semibold text-slate-800 mb-1">
              Unggah File PDF Surat Keluar (TTE PESONA) <span className="text-rose-500">*</span>
            </label>
            <p className="text-[11px] text-slate-500 mb-3">
              Format dokumen PDF resmi yang telah disahkan dan siap didistribusikan (maks. 12MB)
            </p>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 hover:border-emerald-500 rounded-lg font-medium text-slate-700 shadow-xs transition-colors">
                <Upload className="w-4 h-4 text-emerald-600" />
                <span>{filePreviewData ? 'Ganti Berkas PDF' : 'Pilih Berkas PDF'}</span>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {isReadingFile ? (
                <div className="flex items-center gap-2 text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-200">
                  <div className="w-3.5 h-3.5 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
                  <span className="font-medium">Memproses berkas PDF...</span>
                </div>
              ) : (selectedFile || filePreviewData) && (
                <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="font-semibold truncate max-w-xs">
                    {selectedFile ? selectedFile.name : filePreviewData?.nama}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Tandai Selesai Checkbox */}
          <label className="flex items-center gap-2.5 p-3 rounded-lg bg-emerald-50 border border-emerald-200 cursor-pointer">
            <input
              type="checkbox"
              checked={tandaiSelesai}
              onChange={(e) => setTandaiSelesai(e.target.checked)}
              className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
            />
            <div>
              <span className="font-bold text-emerald-950 block">
                Tandai Tindak Lanjut Selesai Penuh
              </span>
              <span className="text-[11px] text-emerald-800">
                Surat akan diarsipkan dengan status 'Selesai' dan berkas surat keluar terpasang.
              </span>
            </div>
          </label>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isReadingFile}
              className="px-4 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-sm transition-colors flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <FileCheck className="w-4 h-4" />
              <span>{isReadingFile ? 'Memproses PDF...' : 'Simpan & Terbitkan Surat Keluar'}</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
