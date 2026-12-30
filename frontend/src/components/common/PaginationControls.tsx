'use client';

import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface PaginationControlsProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
  className?: string;
}

export function PaginationControls({
  page,
  totalPages,
  onPageChange,
  disabled = false,
  className,
}: PaginationControlsProps) {
  const safeTotalPages = Math.max(1, totalPages || 1);
  const current = Math.min(Math.max(1, page || 1), safeTotalPages);

  const pageNumbers = useMemo(() => {
    if (safeTotalPages <= 7) {
      return Array.from({ length: safeTotalPages }, (_, i) => i + 1);
    }
    const items: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [];
    if (current <= 4) {
      items.push(1, 2, 3, 4, 5, 'ellipsis-right', safeTotalPages);
    } else if (current >= safeTotalPages - 3) {
      items.push(
        1,
        'ellipsis-left',
        safeTotalPages - 4,
        safeTotalPages - 3,
        safeTotalPages - 2,
        safeTotalPages - 1,
        safeTotalPages
      );
    } else {
      items.push(
        1,
        'ellipsis-left',
        current - 1,
        current,
        current + 1,
        'ellipsis-right',
        safeTotalPages
      );
    }
    return items;
  }, [current, safeTotalPages]);

  return (
    <div className={cn('flex flex-wrap items-center gap-1', className)}>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || current <= 1}
        onClick={() => onPageChange(Math.max(1, current - 1))}
        className="h-8 border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#546359]"
      >
        Previous
      </Button>

      {pageNumbers.map((item) =>
        typeof item === 'number' ? (
          <Button
            key={item}
            type="button"
            size="sm"
            variant={item === current ? 'default' : 'outline'}
            disabled={disabled}
            onClick={() => onPageChange(item)}
            className={
              item === current
                ? 'h-8 min-w-[32px] bg-[#244530] px-2.5 text-xs font-semibold text-white hover:bg-[#1d2d22]'
                : 'h-8 min-w-[32px] border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#546359] hover:bg-[#f7f9f3]'
            }
          >
            {item}
          </Button>
        ) : (
          <span
            key={item}
            className="px-1.5 text-xs text-[#546359] select-none"
          >
            ...
          </span>
        )
      )}

      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || current >= safeTotalPages}
        onClick={() => onPageChange(Math.min(safeTotalPages, current + 1))}
        className="h-8 border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#546359]"
      >
        Next
      </Button>
    </div>
  );
}
