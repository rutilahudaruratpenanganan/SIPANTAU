import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeAndVerifyPdfDataUrl,
  formatEscapedCsvCell,
  hasPdfMagicBytes,
  isValidPdfDataUrl,
  isValidPdfOrChunkPointer,
  sanitizeCsvValue,
  sanitizeDownloadFilename,
  validatePdfFileMetadata,
} from './pdfValidation.ts';

function toBase64DataUrl(mime: string, content: string): string {
  return `data:${mime};base64,${Buffer.from(content, 'utf8').toString('base64')}`;
}

test('hasPdfMagicBytes and decodeAndVerifyPdfDataUrl allow valid PDF and block disguised HTML/SVG payloads', () => {
  const validPdfUrl = toBase64DataUrl('application/pdf', '%PDF-1.4\n1 0 obj\n%%EOF');
  const decoded = decodeAndVerifyPdfDataUrl(validPdfUrl);
  assert.ok(decoded);
  assert.equal(decoded.mimeType, 'application/pdf');
  assert.equal(hasPdfMagicBytes(decoded.bytes), true);
  assert.equal(isValidPdfDataUrl(validPdfUrl), true);

  // Reject HTML / SVG / executable payloads
  assert.equal(
    isValidPdfDataUrl(toBase64DataUrl('text/html', '<script>alert(1)</script>')),
    false
  );
  assert.equal(
    isValidPdfDataUrl(toBase64DataUrl('image/svg+xml', '<svg onload=alert(1)/>')),
    false
  );
  // Reject HTML disguised under application/pdf MIME without %PDF- magic bytes
  assert.equal(
    isValidPdfDataUrl(toBase64DataUrl('application/pdf', '<html><body>XSS</body></html>')),
    false
  );
  // Reject non-base64 data URLs and javascript: URIs
  assert.equal(isValidPdfDataUrl('data:application/pdf,%3Cscript%3Ealert(1)%3C/script%3E'), false);
  assert.equal(isValidPdfDataUrl('javascript:alert(1)'), false);
});

test('isValidPdfOrChunkPointer restricts chunk pointers to expected strict path pattern', () => {
  assert.equal(
    isValidPdfOrChunkPointer('chunked://surat-123/masuk/2/tok99'),
    true
  );
  assert.equal(
    isValidPdfOrChunkPointer('chunked://../other/masuk/2/tok99'),
    false
  );
  assert.equal(
    isValidPdfOrChunkPointer('https://evil.example/payload.html'),
    false
  );
});

test('validatePdfFileMetadata enforces extension, MIME, and 12MB cap', () => {
  assert.equal(
    validatePdfFileMetadata({ name: 'surat.pdf', type: 'application/pdf', size: 1024 }),
    null
  );
  assert.notEqual(
    validatePdfFileMetadata({ name: 'payload.html', type: 'text/html', size: 1024 }),
    null
  );
  assert.notEqual(
    validatePdfFileMetadata({ name: 'oversize.pdf', type: 'application/pdf', size: 13 * 1024 * 1024 }),
    null
  );
  assert.notEqual(
    validatePdfFileMetadata({ name: 'empty.pdf', type: 'application/pdf', size: 0 }),
    null
  );
});

test('sanitizeDownloadFilename strips traversal and forces .pdf extension', () => {
  assert.equal(sanitizeDownloadFilename('../../etc/passwd.html'), 'etc_passwd.html.pdf');
  assert.equal(sanitizeDownloadFilename('Surat_Resmi:2026?.pdf'), 'Surat_Resmi_2026_.pdf');
  assert.equal(sanitizeDownloadFilename(''), 'dokumen.pdf');
});

test('sanitizeCsvValue and formatEscapedCsvCell neutralize spreadsheet formula triggers', () => {
  assert.equal(sanitizeCsvValue('=CMD("calc")'), '\'=CMD("calc")');
  assert.equal(sanitizeCsvValue('+1+1'), '\'+1+1');
  assert.equal(sanitizeCsvValue('@SUM(1,2)'), '\'@SUM(1,2)');
  assert.equal(sanitizeCsvValue('\t=1+1'), '\'\t=1+1');
  assert.equal(sanitizeCsvValue('-2+3'), '\'-2+3');
  assert.equal(sanitizeCsvValue('-15000'), '-15000');
  assert.equal(formatEscapedCsvCell('=HYPERLINK("http://evil")'), '"\'=HYPERLINK(""http://evil"")"');
  assert.equal(formatEscapedCsvCell('Surat Biasa'), '"Surat Biasa"');
});
