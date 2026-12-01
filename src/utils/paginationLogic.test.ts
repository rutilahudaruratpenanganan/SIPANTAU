import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SURAT_PAGE_SIZE,
  buildPaginationNumbers,
  getPageForItemId,
  paginateItems,
} from './paginationLogic.ts';

test('paginateItems slices 10 items per page and computes indices accurately', () => {
  const items = Array.from({ length: 23 }, (_, i) => ({ id: `s-${i + 1}` }));

  const page1 = paginateItems(items, 1, SURAT_PAGE_SIZE);
  assert.equal(page1.items.length, 10);
  assert.equal(page1.items[0].id, 's-1');
  assert.equal(page1.items[9].id, 's-10');
  assert.equal(page1.currentPage, 1);
  assert.equal(page1.totalPages, 3);
  assert.equal(page1.startIndex, 1);
  assert.equal(page1.endIndex, 10);

  const page2 = paginateItems(items, 2, SURAT_PAGE_SIZE);
  assert.equal(page2.items.length, 10);
  assert.equal(page2.items[0].id, 's-11');
  assert.equal(page2.items[9].id, 's-20');
  assert.equal(page2.startIndex, 11);
  assert.equal(page2.endIndex, 20);

  const page3 = paginateItems(items, 3, SURAT_PAGE_SIZE);
  assert.equal(page3.items.length, 3);
  assert.equal(page3.items[0].id, 's-21');
  assert.equal(page3.items[2].id, 's-23');
  assert.equal(page3.startIndex, 21);
  assert.equal(page3.endIndex, 23);
});

test('paginateItems clamps out-of-bounds pages and handles empty lists', () => {
  const items = Array.from({ length: 13 }, (_, i) => ({ id: `s-${i + 1}` }));

  const clampedHigh = paginateItems(items, 5, 10);
  assert.equal(clampedHigh.currentPage, 2);
  assert.equal(clampedHigh.items.length, 3);
  assert.equal(clampedHigh.startIndex, 11);
  assert.equal(clampedHigh.endIndex, 13);

  const clampedLow = paginateItems(items, 0, 10);
  assert.equal(clampedLow.currentPage, 1);

  const empty = paginateItems([], 2, 10);
  assert.equal(empty.currentPage, 1);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.totalItems, 0);
  assert.equal(empty.startIndex, 0);
  assert.equal(empty.endIndex, 0);
  assert.deepEqual(empty.items, []);
});

test('getPageForItemId locates target row page across paginated slices', () => {
  const items = Array.from({ length: 25 }, (_, i) => ({ id: `s-${i + 1}` }));
  assert.equal(getPageForItemId(items, 's-1', 10), 1);
  assert.equal(getPageForItemId(items, 's-10', 10), 1);
  assert.equal(getPageForItemId(items, 's-11', 10), 2);
  assert.equal(getPageForItemId(items, 's-25', 10), 3);
  assert.equal(getPageForItemId(items, 'missing', 10), null);
  assert.equal(getPageForItemId(items, null, 10), null);
});

test('buildPaginationNumbers returns direct range or compact ellipsis range', () => {
  assert.deepEqual(buildPaginationNumbers(1, 1), [1]);
  assert.deepEqual(buildPaginationNumbers(2, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(buildPaginationNumbers(1, 10), [1, 2, 'ellipsis', 10]);
  assert.deepEqual(buildPaginationNumbers(5, 10), [1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
  assert.deepEqual(buildPaginationNumbers(10, 10), [1, 'ellipsis', 9, 10]);
});
