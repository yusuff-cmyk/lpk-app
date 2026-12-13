import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationBarProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  itemLabel?: string;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  currentPage,
  totalItems,
  pageSize,
  itemLabel = 'data',
  pageSizeOptions = [5, 10, 25, 50],
  onPageChange,
  onPageSizeChange,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  const pageNumbers: (number | 'ellipsis-left' | 'ellipsis-right')[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pageNumbers.push(i);
  } else {
    pageNumbers.push(1);
    if (safePage > 3) pageNumbers.push('ellipsis-left');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let i = start; i <= end; i++) pageNumbers.push(i);
    if (safePage < totalPages - 2) pageNumbers.push('ellipsis-right');
    pageNumbers.push(totalPages);
  }

  return (
    <div className="px-4 py-3 border-t border-graphite-200 dark:border-graphite-800 bg-graphite-50/60 dark:bg-graphite-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
      <div className="flex flex-wrap items-center gap-3 text-graphite-600 dark:text-graphite-400">
        <span>
          Menampilkan{' '}
          <strong className="font-mono-tabular text-graphite-900 dark:text-graphite-100">
            {startIdx}–{endIdx}
          </strong>{' '}
          dari{' '}
          <strong className="font-mono-tabular text-graphite-900 dark:text-graphite-100">
            {totalItems}
          </strong>{' '}
          {itemLabel}
        </span>

        <label className="inline-flex items-center gap-1.5">
          <span>Baris:</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label="Jumlah baris per halaman"
            className="rounded-md border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-800 px-2 py-1 text-xs font-mono-tabular text-graphite-800 dark:text-graphite-100"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex items-center gap-1 self-end sm:self-auto">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          aria-label="Halaman sebelumnya"
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-800 text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-700 disabled:opacity-40 disabled:pointer-events-none"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {pageNumbers.map((item) =>
          typeof item === 'number' ? (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange(item)}
              className={`inline-flex items-center justify-center min-w-8 h-8 px-2 rounded-lg border text-xs font-mono-tabular font-medium transition-colors ${
                item === safePage
                  ? 'border-petrol-700 bg-petrol-700 dark:border-petrol-600 dark:bg-petrol-600 text-white'
                  : 'border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-800 text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-700'
              }`}
            >
              {item}
            </button>
          ) : (
            <span
              key={item}
              className="px-1.5 text-graphite-400 dark:text-graphite-500 select-none"
            >
              ...
            </span>
          )
        )}

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          aria-label="Halaman berikutnya"
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-800 text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-700 disabled:opacity-40 disabled:pointer-events-none"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
