import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/src/lib/utils';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

export const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
}) => {
  if (totalPages <= 1) return null;

  const getPages = (): (number | '...')[] => {
    const pages: (number | '...')[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (currentPage > 3) pages.push('...');
      for (let i = Math.max(2, currentPage - 1); i <= Math.min(totalPages - 1, currentPage + 1); i++) {
        pages.push(i);
      }
      if (currentPage < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  };

  const start = (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, totalItems);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 bg-white border-t border-slate-100">
      <p className="text-sm text-slate-500 font-medium">
        <span className="font-bold text-slate-900">{start}–{end}</span> / jami{' '}
        <span className="font-bold text-slate-900">{totalItems}</span> ta
      </p>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage === 1}
          className={cn(
            "size-9 flex items-center justify-center rounded-xl border text-sm font-bold transition-all",
            currentPage === 1
              ? "border-slate-100 text-slate-300 cursor-not-allowed"
              : "border-slate-200 text-slate-600 hover:bg-slate-50"
          )}
        >
          <ChevronLeft size={16} />
        </button>

        {getPages().map((page, idx) =>
          page === '...' ? (
            <span key={`dots-${idx}`} className="size-9 flex items-center justify-center text-slate-400 text-sm font-bold">···</span>
          ) : (
            <button
              key={page}
              onClick={() => onPageChange(page as number)}
              className={cn(
                "size-9 flex items-center justify-center rounded-xl border text-sm font-bold transition-all",
                currentPage === page
                  ? "bg-[#ec5b13] border-[#ec5b13] text-white shadow-md shadow-orange-200"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50"
              )}
            >
              {page}
            </button>
          )
        )}

        <button
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage === totalPages}
          className={cn(
            "size-9 flex items-center justify-center rounded-xl border text-sm font-bold transition-all",
            currentPage === totalPages
              ? "border-slate-100 text-slate-300 cursor-not-allowed"
              : "border-slate-200 text-slate-600 hover:bg-slate-50"
          )}
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
};
