export const SURAT_PAGE_SIZE = 10;

export interface PaginationResult<T> {
  items: T[];
  currentPage: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
}

export function paginateItems<T>(
  list: T[],
  requestedPage: number,
  pageSize: number = SURAT_PAGE_SIZE
): PaginationResult<T> {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const totalItems = list.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const rawPage = Number.isFinite(requestedPage) ? Math.floor(requestedPage) : 1;
  const currentPage = Math.min(Math.max(1, rawPage), totalPages);

  if (totalItems === 0) {
    return {
      items: [],
      currentPage: 1,
      pageSize: safePageSize,
      totalItems: 0,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
    };
  }

  const sliceStart = (currentPage - 1) * safePageSize;
  const sliceEnd = Math.min(sliceStart + safePageSize, totalItems);

  return {
    items: list.slice(sliceStart, sliceEnd),
    currentPage,
    pageSize: safePageSize,
    totalItems,
    totalPages,
    startIndex: sliceStart + 1,
    endIndex: sliceEnd,
  };
}

export function getPageForItemId<T extends { id: string }>(
  list: T[],
  targetId: string | null | undefined,
  pageSize: number = SURAT_PAGE_SIZE
): number | null {
  if (!targetId) return null;
  const idx = list.findIndex((item) => item.id === targetId);
  if (idx < 0) return null;
  const safePageSize = Math.max(1, Math.floor(pageSize));
  return Math.floor(idx / safePageSize) + 1;
}

export function buildPaginationNumbers(
  currentPage: number,
  totalPages: number
): Array<number | 'ellipsis'> {
  if (totalPages <= 1) return [1];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);

  if (left > 2) {
    pages.push('ellipsis');
  }
  for (let p = left; p <= right; p++) {
    pages.push(p);
  }
  if (right < totalPages - 1) {
    pages.push('ellipsis');
  }
  pages.push(totalPages);

  return pages;
}
