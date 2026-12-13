const PDF_MAGIC_PREFIX = '%PDF-';

export const ALLOWED_PDF_MIME = 'application/pdf';
export const MAX_PDF_FILE_SIZE_BYTES = 12 * 1024 * 1024; // 12 MB
export const SAFE_CHUNKED_URL_REGEX =
  /^chunked:\/\/[a-zA-Z0-9_-]{1,128}\/(?:masuk|keluar)\/\d{1,2}\/[a-zA-Z0-9]{1,64}$/;

const PDF_DATA_URL_REGEX =
  /^data:application\/pdf(?:;charset=[^;,]+)?;base64,([A-Za-z0-9+/=\s]+)$/i;

export function hasPdfMagicBytes(bytes: Uint8Array): boolean {
  if (!bytes || bytes.length < PDF_MAGIC_PREFIX.length) return false;
  return (
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

function decodeBase64ToBytes(base64Payload: string): Uint8Array | null {
  try {
    const clean = base64Payload.replace(/\s+/g, '');
    if (!clean) return null;
    if (typeof atob === 'function') {
      const binary = atob(clean);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes;
    }
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(clean, 'base64'));
    }
    return null;
  } catch {
    return null;
  }
}

export function decodeAndVerifyPdfDataUrl(
  dataUrl?: string | null
): { bytes: Uint8Array; mimeType: 'application/pdf' } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const trimmed = dataUrl.trim();
  const match = PDF_DATA_URL_REGEX.exec(trimmed);
  if (!match) return null;

  const base64Body = match[1];
  const bytes = decodeBase64ToBytes(base64Body);
  if (!bytes || bytes.length === 0 || !hasPdfMagicBytes(bytes)) {
    return null;
  }

  return {
    bytes,
    mimeType: ALLOWED_PDF_MIME,
  };
}

export function isValidPdfDataUrl(dataUrl?: string | null): boolean {
  return decodeAndVerifyPdfDataUrl(dataUrl) !== null;
}

export function isValidPdfOrChunkPointer(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  if (SAFE_CHUNKED_URL_REGEX.test(url)) return true;
  return isValidPdfDataUrl(url);
}

export function validatePdfFileMetadata(file: {
  name: string;
  type?: string;
  size: number;
}): string | null {
  const cleanName = (file.name || '').trim();
  if (!cleanName || !/\.pdf$/i.test(cleanName)) {
    return 'Berkas harus berformat PDF dengan ekstensi .pdf.';
  }
  const declaredType = (file.type || '').trim().toLowerCase();
  if (declaredType && declaredType !== ALLOWED_PDF_MIME && declaredType !== 'application/x-pdf') {
    return 'Tipe berkas tidak valid. Hanya berkas PDF (application/pdf) yang diizinkan.';
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return 'Berkas PDF tidak boleh kosong.';
  }
  if (file.size > MAX_PDF_FILE_SIZE_BYTES) {
    return 'Ukuran berkas PDF maksimal 12 MB agar dapat tersimpan penuh di database.';
  }
  return null;
}

export function sanitizeDownloadFilename(rawName?: string | null): string {
  const cleaned = (rawName || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[/\\:*?"<>|]/g, '_')
    .replace(/\.{2,}/g, '.')
    .trim()
    .replace(/^[._-]+/, '');

  const base = cleaned || 'dokumen.pdf';
  const withExt = /\.pdf$/i.test(base) ? base : `${base}.pdf`;
  return withExt.slice(0, 180);
}

const CSV_FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;
const PLAIN_SIGNED_NUMBER_REGEX = /^-\d+(?:\.\d+)?$/;

/**
 * Neutralizes spreadsheet formula triggers (=, +, -, @, tab, CR) in exported CSV cells
 * while preserving ordinary negative numbers.
 */
export function sanitizeCsvValue(value: string | number | undefined | null): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  const str = String(value ?? '');
  if (!str) return '';
  if (PLAIN_SIGNED_NUMBER_REGEX.test(str.trim())) {
    return str;
  }
  if (CSV_FORMULA_PREFIX_REGEX.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function formatEscapedCsvCell(value: string | number | undefined | null): string {
  const safe = sanitizeCsvValue(value);
  return `"${safe.replace(/"/g, '""')}"`;
}
