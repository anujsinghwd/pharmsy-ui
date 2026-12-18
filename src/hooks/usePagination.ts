import { useEffect, useMemo, useState } from 'react';
import type { PaginationMeta } from '../types/pharmacy';

export const DEFAULT_PAGE_SIZE = 15;

export interface PaginationResult<T> {
  page: number;
  setPage: (next: number | ((prev: number) => number)) => void;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  startIndex: number;
  endIndex: number;
  pagedItems: T[];
}

export interface ServerPaginationState {
  page: number;
  setPage: (next: number | ((prev: number) => number)) => void;
  pageSize: number;
}

export function toPaginationControlsProps(
  meta: PaginationMeta | undefined,
  onPageChange: (nextPage: number) => void,
) {
  const total = meta?.total ?? 0;
  const pageSize = meta?.pageSize ?? DEFAULT_PAGE_SIZE;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);
  const page = Math.min(Math.max(1, meta?.page ?? 1), totalPages);
  const startIndex = total === 0 ? 0 : (page - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, total);
  return {
    page,
    totalPages,
    totalItems: total,
    pageSize,
    startIndex,
    endIndex,
    onPageChange,
  };
}

/**
 * Tracks active page for server-paginated queries (`?page=&pageSize=15`) and resets
 * back to page 1 whenever filters or tabs change.
 */
export function useServerPagination(
  resetKey?: unknown,
  pageSize: number = DEFAULT_PAGE_SIZE,
): ServerPaginationState {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [resetKey]);

  return { page, setPage, pageSize };
}

/**
 * Client-side slice helper for lists already in memory (e.g. modals/local arrays).
 */
export function usePagination<T>(
  items: readonly T[],
  resetKey?: unknown,
  pageSize: number = DEFAULT_PAGE_SIZE,
): PaginationResult<T> {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [resetKey]);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const startIndex = totalItems === 0 ? 0 : (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);

  const pagedItems = useMemo(
    () => items.slice(startIndex, endIndex),
    [items, startIndex, endIndex],
  );

  return {
    page: safePage,
    setPage,
    totalPages,
    totalItems,
    pageSize,
    startIndex,
    endIndex,
    pagedItems,
  };
}
