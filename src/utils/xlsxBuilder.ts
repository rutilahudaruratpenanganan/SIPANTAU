import JSZip from 'jszip';

export const CM_TO_INCH = 1 / 2.54;
export const F4_PAPER_SIZE_CODE = 14; // Excel Folio 8.5 x 13 in (~215 x 330 mm)
export const F4_WIDTH_MM = '215mm';
export const F4_HEIGHT_MM = '330mm';
export const DEFAULT_MARGIN_CM = 1;

export type XlsxStyleKey =
  | 'plain'
  | 'kopSmall'
  | 'kopMain'
  | 'kopSub'
  | 'kopAddress'
  | 'docTitle'
  | 'docMeta'
  | 'sectionTitle'
  | 'sectionNote'
  | 'thLeft'
  | 'thCenter'
  | 'thRight'
  | 'tdLeft'
  | 'tdCenter'
  | 'tdRight'
  | 'tdLeftBold'
  | 'tdCenterBold'
  | 'tdRightBold'
  | 'tdMoney'
  | 'tdMoneyBold'
  | 'tdMoneyEmerald'
  | 'tdMoneyEmeraldBold'
  | 'tdMoneyRose'
  | 'tdMoneyRoseBold'
  | 'tdPercent'
  | 'tdPercentBold'
  | 'tdSubRow'
  | 'tdEmerald'
  | 'tdRose'
  | 'tdAmber'
  | 'tdFuchsia'
  | 'tdBlue'
  | 'totalLeft'
  | 'totalRight'
  | 'totalMoney'
  | 'totalEmerald'
  | 'totalNote'
  | 'ttdLabel'
  | 'ttdJabatan'
  | 'ttdNama'
  | 'ttdNip'
  | 'kartuBar'
  | 'kartuSpecLabel'
  | 'kartuSpecValue'
  | 'kartuSpecValueBold'
  | 'kartuSpecMoney';

export interface XlsxCellInput {
  value?: string | number | null;
  style?: XlsxStyleKey;
  type?: 'string' | 'number';
}

export interface XlsxRowInput {
  cells: Array<XlsxCellInput | string | number | null | undefined>;
  heightPt?: number;
  breakAfter?: boolean;
}

export interface XlsxMergeInput {
  startRow: number; // 1-indexed
  startCol: number; // 1-indexed
  endRow: number; // 1-indexed
  endCol: number; // 1-indexed
}

export interface XlsxSheetInput {
  name: string;
  colWidths: number[];
  rows: XlsxRowInput[];
  merges?: XlsxMergeInput[];
  orientation?: 'landscape' | 'portrait';
  marginCm?: {
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
    header?: number;
    footer?: number;
  };
  paperSize?: {
    code?: number;
    widthMm?: string;
    heightMm?: string;
  };
  fitToWidth?: number;
  fitToHeight?: number;
}

const STYLE_INDEX: Record<XlsxStyleKey, number> = {
  plain: 0,
  kopSmall: 1,
  kopMain: 2,
  kopSub: 3,
  kopAddress: 4,
  docTitle: 5,
  docMeta: 6,
  sectionTitle: 7,
  sectionNote: 8,
  thLeft: 9,
  thCenter: 10,
  thRight: 11,
  tdLeft: 12,
  tdCenter: 13,
  tdRight: 14,
  tdLeftBold: 15,
  tdCenterBold: 16,
  tdRightBold: 17,
  tdMoney: 18,
  tdMoneyBold: 19,
  tdMoneyEmerald: 20,
  tdMoneyEmeraldBold: 21,
  tdMoneyRose: 22,
  tdMoneyRoseBold: 23,
  tdPercent: 24,
  tdPercentBold: 25,
  tdSubRow: 26,
  tdEmerald: 27,
  tdRose: 28,
  tdAmber: 29,
  tdBlue: 30,
  totalLeft: 31,
  totalRight: 32,
  totalMoney: 33,
  totalEmerald: 34,
  totalNote: 35,
  ttdLabel: 36,
  ttdJabatan: 37,
  ttdNama: 38,
  ttdNip: 39,
  kartuBar: 40,
  kartuSpecLabel: 41,
  kartuSpecValue: 42,
  kartuSpecValueBold: 43,
  kartuSpecMoney: 44,
  tdFuchsia: 45,
};

const FONT_SIZE_BY_STYLE: Partial<Record<XlsxStyleKey, number>> = {
  kopSmall: 10,
  kopMain: 13,
  kopSub: 10,
  kopAddress: 9,
  docTitle: 11,
  docMeta: 9,
  sectionTitle: 10,
  sectionNote: 8.5,
  thLeft: 9,
  thCenter: 9,
  thRight: 9,
  totalNote: 8.5,
  ttdLabel: 9.5,
  ttdJabatan: 9.5,
  ttdNama: 9.5,
  ttdNip: 9,
};

function sanitizeXmlText(raw: string): string {
  // Remove XML 1.0 invalid control characters while preserving \t, \n, \r
  // eslint-disable-next-line no-control-regex
  const cleaned = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  return cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function sanitizeSheetName(raw: string, fallbackIndex: number): string {
  const cleaned = (raw || '')
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const safe = cleaned || `Sheet ${fallbackIndex}`;
  return safe.slice(0, 31);
}

export function columnIndexToLetter(colOneBased: number): string {
  let n = colOneBased;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters || 'A';
}

function toCellRef(row: number, col: number): string {
  return `${columnIndexToLetter(col)}${row}`;
}

function cmToInchesString(cm: number): string {
  return (cm * CM_TO_INCH).toFixed(6);
}

function normalizeCell(
  input: XlsxCellInput | string | number | null | undefined
): Required<Pick<XlsxCellInput, 'style'>> & XlsxCellInput {
  if (input === null || input === undefined) {
    return { value: '', style: 'plain', type: 'string' };
  }
  if (typeof input === 'string' || typeof input === 'number') {
    return {
      value: input,
      style: 'plain',
      type: typeof input === 'number' ? 'number' : 'string',
    };
  }
  return {
    value: input.value ?? '',
    style: input.style ?? 'plain',
    type: input.type ?? (typeof input.value === 'number' ? 'number' : 'string'),
  };
}

function estimateRowHeightPt(
  rowIdxOneBased: number,
  row: XlsxRowInput,
  colWidths: number[],
  merges: XlsxMergeInput[]
): number {
  if (typeof row.heightPt === 'number' && row.heightPt > 0) {
    return row.heightPt;
  }

  let maxLines = 1;
  let maxFontPt = 9;

  for (let c = 0; c < row.cells.length; c++) {
    const cell = normalizeCell(row.cells[c]);
    const fontPt = FONT_SIZE_BY_STYLE[cell.style] ?? 9;
    if (fontPt > maxFontPt) maxFontPt = fontPt;

    if (typeof cell.value !== 'string' || cell.value.length === 0) continue;

    // Check if this cell starts a horizontal merge to sum available character width
    const colNum = c + 1;
    const merge = merges.find(
      (m) => m.startRow === rowIdxOneBased && m.startCol === colNum
    );
    let availableChars = colWidths[c] || 14;
    if (merge && merge.endCol > merge.startCol) {
      let summed = 0;
      for (let mc = merge.startCol; mc <= merge.endCol; mc++) {
        summed += colWidths[mc - 1] || 12;
      }
      availableChars = summed;
    }

    const effectiveWidth = Math.max(8, Math.floor(availableChars * 0.92));
    const explicitLines = cell.value.split('\n');
    let lineCount = 0;
    for (const part of explicitLines) {
      const len = part.trim().length;
      lineCount += Math.max(1, Math.ceil(len / effectiveWidth));
    }
    if (lineCount > maxLines) {
      maxLines = lineCount;
    }
  }

  const lineLead = maxFontPt + 4.5;
  const padding = maxLines > 1 ? 7 : 6;
  return Math.max(18, Math.round((maxLines * lineLead + padding) * 10) / 10);
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="&quot;Rp&quot; #,##0"/>
    <numFmt numFmtId="165" formatCode="0&quot;%&quot;"/>
  </numFmts>
  <fonts count="14">
    <font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/><family val="2"/></font>
    <font><b/><sz val="10"/><color rgb="FF334155"/><name val="Calibri"/><family val="2"/></font>
    <font><b/><sz val="13"/><color rgb="FF0F172A"/><name val="Calibri"/><family val="2"/></font>
    <font><b/><sz val="10"/><color rgb="FF1E293B"/><name val="Calibri"/><family val="2"/></font>
    <font><sz val="9"/><color rgb="FF475569"/><name val="Calibri"/><family val="2"/></font>
    <font><b/><u/><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/><family val="2"/></font>
    <font><sz val="9"/><color rgb="FF334155"/><name val="Calibri"/><family val="2"/></font>
    <font><b/><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/><family val="2"/></font>
    <font><i/><sz val="8.5"/><color rgb="FF475569"/><name val="Calibri"/><family val="2"/></font>
    <font><b/><sz val="9"/><color rgb="FF0F172A"/><name val="Calibri"/><family val="2"/></font>
    <font><sz val="9"/><color rgb="FF0F172A"/><name val="Calibri"/><family val="2"/></font>
    <font><b/><sz val="9"/><color rgb="FF065F46"/><name val="Calibri"/><family val="2"/></font>
    <font><b/><sz val="9"/><color rgb="FFBE123C"/><name val="Calibri"/><family val="2"/></font>
    <font><b/><u/><sz val="9.5"/><color rgb="FF0F172A"/><name val="Calibri"/><family val="2"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFBEB"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEFF6FF"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFDF4FF"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF1E293B"/></left>
      <right style="thin"><color rgb="FF1E293B"/></right>
      <top style="thin"><color rgb="FF1E293B"/></top>
      <bottom style="thin"><color rgb="FF1E293B"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left/><right/><top/>
      <bottom style="double"><color rgb="FF0F172A"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="46">
    <!-- 0: plain -->
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <!-- 1: kopSmall -->
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 2: kopMain -->
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 3: kopSub -->
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 4: kopAddress (double bottom border) -->
    <xf numFmtId="0" fontId="4" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 5: docTitle -->
    <xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 6: docMeta -->
    <xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 7: sectionTitle -->
    <xf numFmtId="0" fontId="7" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <!-- 8: sectionNote -->
    <xf numFmtId="0" fontId="8" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>
    <!-- 9: thLeft -->
    <xf numFmtId="0" fontId="9" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <!-- 10: thCenter -->
    <xf numFmtId="0" fontId="9" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 11: thRight -->
    <xf numFmtId="0" fontId="9" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>
    <!-- 12: tdLeft -->
    <xf numFmtId="0" fontId="10" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
    <!-- 13: tdCenter -->
    <xf numFmtId="0" fontId="10" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>
    <!-- 14: tdRight -->
    <xf numFmtId="0" fontId="10" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1"/></xf>
    <!-- 15: tdLeftBold -->
    <xf numFmtId="0" fontId="9" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
    <!-- 16: tdCenterBold -->
    <xf numFmtId="0" fontId="9" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>
    <!-- 17: tdRightBold -->
    <xf numFmtId="0" fontId="9" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1"/></xf>
    <!-- 18: tdMoney -->
    <xf numFmtId="164" fontId="10" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1"/></xf>
    <!-- 19: tdMoneyBold -->
    <xf numFmtId="164" fontId="9" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1"/></xf>
    <!-- 20: tdMoneyEmerald -->
    <xf numFmtId="164" fontId="11" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1"/></xf>
    <!-- 21: tdMoneyEmeraldBold -->
    <xf numFmtId="164" fontId="11" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1"/></xf>
    <!-- 22: tdMoneyRose -->
    <xf numFmtId="164" fontId="12" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1"/></xf>
    <!-- 23: tdMoneyRoseBold -->
    <xf numFmtId="164" fontId="12" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1"/></xf>
    <!-- 24: tdPercent -->
    <xf numFmtId="165" fontId="10" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1"/></xf>
    <!-- 25: tdPercentBold -->
    <xf numFmtId="165" fontId="9" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1"/></xf>
    <!-- 26: tdSubRow -->
    <xf numFmtId="0" fontId="6" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
    <!-- 27: tdEmerald -->
    <xf numFmtId="0" fontId="11" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
    <!-- 28: tdRose -->
    <xf numFmtId="0" fontId="12" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
    <!-- 29: tdAmber -->
    <xf numFmtId="0" fontId="9" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
    <!-- 30: tdBlue -->
    <xf numFmtId="0" fontId="9" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
    <!-- 31: totalLeft -->
    <xf numFmtId="0" fontId="9" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>
    <!-- 32: totalRight -->
    <xf numFmtId="0" fontId="9" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <!-- 33: totalMoney -->
    <xf numFmtId="164" fontId="9" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>
    <!-- 34: totalEmerald -->
    <xf numFmtId="164" fontId="11" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>
    <!-- 35: totalNote -->
    <xf numFmtId="0" fontId="6" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <!-- 36: ttdLabel -->
    <xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 37: ttdJabatan -->
    <xf numFmtId="0" fontId="9" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>
    <!-- 38: ttdNama -->
    <xf numFmtId="0" fontId="13" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 39: ttdNip -->
    <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 40: kartuBar -->
    <xf numFmtId="0" fontId="9" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <!-- 41: kartuSpecLabel -->
    <xf numFmtId="0" fontId="9" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <!-- 42: kartuSpecValue -->
    <xf numFmtId="0" fontId="10" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <!-- 43: kartuSpecValueBold -->
    <xf numFmtId="0" fontId="9" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <!-- 44: kartuSpecMoney -->
    <xf numFmtId="164" fontId="9" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <!-- 45: tdFuchsia -->
    <xf numFmtId="0" fontId="9" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;
}

function buildWorksheetXml(sheet: XlsxSheetInput): string {
  const colCount = Math.max(1, sheet.colWidths.length);
  const merges = sheet.merges || [];
  const rowCount = Math.max(1, sheet.rows.length);
  const dimRef = `A1:${toCellRef(rowCount, colCount)}`;

  const orientation = sheet.orientation ?? 'landscape';
  const mTop = sheet.marginCm?.top ?? DEFAULT_MARGIN_CM;
  const mBottom = sheet.marginCm?.bottom ?? DEFAULT_MARGIN_CM;
  const mLeft = sheet.marginCm?.left ?? DEFAULT_MARGIN_CM;
  const mRight = sheet.marginCm?.right ?? DEFAULT_MARGIN_CM;
  const mHeader = sheet.marginCm?.header ?? 0.5;
  const mFooter = sheet.marginCm?.footer ?? 0.5;

  const paperCode = sheet.paperSize?.code ?? F4_PAPER_SIZE_CODE;
  const paperW = sheet.paperSize?.widthMm ?? F4_WIDTH_MM;
  const paperH = sheet.paperSize?.heightMm ?? F4_HEIGHT_MM;
  const fitW = sheet.fitToWidth ?? 1;
  const fitH = sheet.fitToHeight ?? 0;

  const colsXml = sheet.colWidths
    .map(
      (w, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${Math.max(4, w).toFixed(2)}" customWidth="1"/>`
    )
    .join('');

  const rowBreakIds: number[] = [];
  const rowsXmlParts: string[] = [];

  for (let rIdx = 0; rIdx < sheet.rows.length; rIdx++) {
    const rowNum = rIdx + 1;
    const row = sheet.rows[rIdx];
    if (row.breakAfter) {
      rowBreakIds.push(rowNum);
    }
    const heightPt = estimateRowHeightPt(rowNum, row, sheet.colWidths, merges);
    const cellsXmlParts: string[] = [];

    for (let cIdx = 0; cIdx < row.cells.length; cIdx++) {
      const colNum = cIdx + 1;
      const cell = normalizeCell(row.cells[cIdx]);
      const styleIdx = STYLE_INDEX[cell.style] ?? 0;
      const ref = toCellRef(rowNum, colNum);

      const isNumeric =
        cell.type === 'number' &&
        typeof cell.value === 'number' &&
        Number.isFinite(cell.value);

      if (isNumeric) {
        cellsXmlParts.push(`<c r="${ref}" s="${styleIdx}" t="n"><v>${cell.value}</v></c>`);
      } else {
        const text = cell.value === undefined || cell.value === null ? '' : String(cell.value);
        if (text === '') {
          if (styleIdx !== 0) {
            cellsXmlParts.push(`<c r="${ref}" s="${styleIdx}"/>`);
          }
        } else {
          const escaped = sanitizeXmlText(text);
          cellsXmlParts.push(
            `<c r="${ref}" s="${styleIdx}" t="inlineStr"><is><t xml:space="preserve">${escaped}</t></is></c>`
          );
        }
      }
    }

    rowsXmlParts.push(
      `<row r="${rowNum}" ht="${heightPt}" customHeight="1">${cellsXmlParts.join('')}</row>`
    );
  }

  const mergeCellsXml =
    merges.length > 0
      ? `<mergeCells count="${merges.length}">${merges
          .map(
            (m) =>
              `<mergeCell ref="${toCellRef(m.startRow, m.startCol)}:${toCellRef(m.endRow, m.endCol)}"/>`
          )
          .join('')}</mergeCells>`
      : '';

  const rowBreaksXml =
    rowBreakIds.length > 0
      ? `<rowBreaks count="${rowBreakIds.length}" manualBreakCount="${rowBreakIds.length}">${rowBreakIds
          .map((id) => `<brk id="${id}" max="16383" man="1"/>`)
          .join('')}</rowBreaks>`
      : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <dimension ref="${dimRef}"/>
  <sheetViews>
    <sheetView workbookViewId="0"/>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXmlParts.join('')}</sheetData>
  ${mergeCellsXml}
  <pageMargins left="${cmToInchesString(mLeft)}" right="${cmToInchesString(mRight)}" top="${cmToInchesString(mTop)}" bottom="${cmToInchesString(mBottom)}" header="${cmToInchesString(mHeader)}" footer="${cmToInchesString(mFooter)}"/>
  <pageSetup paperSize="${paperCode}" paperWidth="${paperW}" paperHeight="${paperH}" orientation="${orientation}" fitToWidth="${fitW}" fitToHeight="${fitH}" horizontalDpi="300" verticalDpi="300"/>
  ${rowBreaksXml}
</worksheet>`;
}

export async function buildXlsxUint8Array(sheets: XlsxSheetInput[]): Promise<Uint8Array> {
  const safeSheets = sheets.length > 0 ? sheets : [{ name: 'Laporan', colWidths: [20], rows: [] }];
  const normalizedNames = safeSheets.map((s, idx) => sanitizeSheetName(s.name, idx + 1));

  // Deduplicate sheet names if needed
  const seenNames = new Set<string>();
  const finalNames = normalizedNames.map((n, idx) => {
    let candidate = n;
    let counter = 2;
    while (seenNames.has(candidate.toLowerCase())) {
      const suffix = ` (${counter++})`;
      candidate = `${n.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`;
    }
    seenNames.add(candidate.toLowerCase());
    if (!candidate) candidate = `Sheet ${idx + 1}`;
    return candidate;
  });

  const zip = new JSZip();

  const sheetOverrides = safeSheets
    .map(
      (_, idx) =>
        `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheetOverrides}
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );

  const sheetTags = finalNames
    .map(
      (name, idx) =>
        `<sheet name="${sanitizeXmlText(name)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`
    )
    .join('');

  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetTags}</sheets>
</workbook>`
  );

  const wbRels = safeSheets
    .map(
      (_, idx) =>
        `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
    )
    .join('');

  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${wbRels}
  <Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
  );

  zip.file('xl/styles.xml', buildStylesXml());

  safeSheets.forEach((sheet, idx) => {
    zip.file(`xl/worksheets/sheet${idx + 1}.xml`, buildWorksheetXml(sheet));
  });

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export async function buildXlsxBlob(sheets: XlsxSheetInput[]): Promise<Blob> {
  const bytes = await buildXlsxUint8Array(sheets);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
