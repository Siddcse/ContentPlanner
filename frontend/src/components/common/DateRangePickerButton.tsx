'use client';

import { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, X } from 'lucide-react';
import { endOfMonth, format, parseISO, startOfMonth, subDays } from 'date-fns';
import type { DateRange } from 'react-day-picker';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/utils/cn';

interface DateRangePickerButtonProps {
  startDate: string;
  endDate: string;
  onChange: (startDate: string, endDate: string) => void;
  placeholder?: string;
  className?: string;
}

export function DateRangePickerButton({
  startDate,
  endDate,
  onChange,
  placeholder = 'Select date range',
  className,
}: DateRangePickerButtonProps) {
  const [open, setOpen] = useState(false);

  const selectedRange: DateRange | undefined = useMemo(() => {
    if (!startDate) return undefined;
    try {
      const from = parseISO(startDate);
      const to = endDate ? parseISO(endDate) : undefined;
      return { from, to };
    } catch {
      return undefined;
    }
  }, [startDate, endDate]);

  const label = useMemo(() => {
    if (!startDate) return placeholder;
    try {
      const fromStr = format(parseISO(startDate), 'dd MMM yyyy');
      if (!endDate || endDate === startDate) return fromStr;
      const toStr = format(parseISO(endDate), 'dd MMM yyyy');
      return `${fromStr} – ${toStr}`;
    } catch {
      return placeholder;
    }
  }, [startDate, endDate, placeholder]);

  const applyPreset = (from: Date, to: Date) => {
    onChange(format(from, 'yyyy-MM-dd'), format(to, 'yyyy-MM-dd'));
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              'h-8 justify-start gap-2 rounded-lg border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs font-medium text-[#1d2d22] hover:bg-[#f7f9f3]',
              startDate && 'border-[#244530]/40 bg-[#f7f9f3]',
              className
            )}
          >
            <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-[#244530]" />
            <span className="truncate">{label}</span>
            {startDate && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear date range"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange('', '');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                    onChange('', '');
                  }
                }}
                className="ml-0.5 rounded-full p-0.5 text-[#546359] hover:bg-[#e7f0e3] hover:text-[#244530]"
              >
                <X className="h-3 w-3" />
              </span>
            )}
          </Button>
        }
      />
      <PopoverContent
        align="start"
        className="w-auto border-[#e1e6dc] bg-[#fefffb] p-3 shadow-md"
      >
        <div className="mb-2 flex flex-wrap gap-1.5 border-b border-[#e1e6dc] pb-2">
          <button
            type="button"
            onClick={() => {
              const today = new Date();
              applyPreset(today, today);
            }}
            className="rounded-md border border-[#e1e6dc] bg-[#f7f9f3] px-2 py-1 text-[11px] font-medium text-[#1d2d22] hover:bg-[#e7f0e3] hover:text-[#244530]"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => {
              const today = new Date();
              applyPreset(subDays(today, 6), today);
            }}
            className="rounded-md border border-[#e1e6dc] bg-[#f7f9f3] px-2 py-1 text-[11px] font-medium text-[#1d2d22] hover:bg-[#e7f0e3] hover:text-[#244530]"
          >
            Last 7 Days
          </button>
          <button
            type="button"
            onClick={() => {
              const today = new Date();
              applyPreset(startOfMonth(today), endOfMonth(today));
            }}
            className="rounded-md border border-[#e1e6dc] bg-[#f7f9f3] px-2 py-1 text-[11px] font-medium text-[#1d2d22] hover:bg-[#e7f0e3] hover:text-[#244530]"
          >
            This Month
          </button>
          {startDate && (
            <button
              type="button"
              onClick={() => {
                onChange('', '');
                setOpen(false);
              }}
              className="rounded-md px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
            >
              Clear
            </button>
          )}
        </div>

        <Calendar
          mode="range"
          selected={selectedRange}
          onSelect={(range) => {
            if (!range?.from) {
              onChange('', '');
              return;
            }
            const fromStr = format(range.from, 'yyyy-MM-dd');
            const toStr = range.to ? format(range.to, 'yyyy-MM-dd') : fromStr;
            onChange(fromStr, toStr);
          }}
          numberOfMonths={1}
          className="rounded-md bg-[#fefffb]"
        />
      </PopoverContent>
    </Popover>
  );
}
