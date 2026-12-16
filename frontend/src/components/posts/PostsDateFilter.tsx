'use client';

import { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import type { DateRange } from 'react-day-picker';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/utils/cn';

interface PostsDateFilterProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dateFilter: string;
  monthFilter: string;
  dateRangeFilter: {
    startDate?: string;
    endDate?: string;
    dateField?: string;
    period?: string;
  };
  customMonth: number;
  customYear: number;
  onSelectToday: () => void;
  onSelectYesterday?: () => void;
  onSelectTomorrow?: () => void;
  onSelectWeek: () => void;
  onSelectThisMonth: () => void;
  onSelectPreset: (preset: 'current_upcoming' | 'all') => void;
  onSelectSingleDate: (date: string) => void;
  onSelectCustomMonthYear: (year: number, monthIndex: number) => void;
  onSelectCustomRange: (startDate?: string, endDate?: string) => void;
}

export function PostsDateFilter({
  open,
  onOpenChange,
  dateFilter,
  monthFilter,
  dateRangeFilter,
  customMonth,
  customYear,
  onSelectToday,
  onSelectYesterday,
  onSelectTomorrow,
  onSelectWeek,
  onSelectThisMonth,
  onSelectPreset,
  onSelectSingleDate,
  onSelectCustomMonthYear,
  onSelectCustomRange,
}: PostsDateFilterProps) {
  const [showCustom, setShowCustom] = useState(false);
  const [hasPickedDay, setHasPickedDay] = useState(false);
  const [viewedMonth, setViewedMonth] = useState<Date>(
    () => new Date(customYear, customMonth, 1)
  );

  const currentYear = new Date().getFullYear();

  const isCustomActive =
    Boolean(dateFilter) || dateRangeFilter.period === 'custom';

  const selectedRange: DateRange | undefined = useMemo(() => {
    if (dateFilter) {
      try {
        const d = parseISO(dateFilter);
        return { from: d, to: d };
      } catch {
        return undefined;
      }
    }
    if (dateRangeFilter.period === 'custom' && dateRangeFilter.startDate) {
      try {
        const from = parseISO(dateRangeFilter.startDate);
        const to = dateRangeFilter.endDate
          ? parseISO(dateRangeFilter.endDate)
          : from;
        return { from, to };
      } catch {
        return undefined;
      }
    }
    return undefined;
  }, [dateFilter, dateRangeFilter]);

  const triggerLabel = useMemo(() => {
    if (dateFilter) {
      try {
        return format(parseISO(dateFilter), 'dd MMM yyyy');
      } catch {
        return dateFilter;
      }
    }
    if (dateRangeFilter.period === 'today') return 'Today';
    if (dateRangeFilter.period === 'yesterday') return 'Yesterday';
    if (dateRangeFilter.period === 'tomorrow') return 'Tomorrow';
    if (dateRangeFilter.period === 'week') return 'This Week';
    if (dateRangeFilter.period === 'month') return 'This Month';
    if (dateRangeFilter.period === 'custom') {
      if (
        monthFilter &&
        monthFilter !== 'all' &&
        monthFilter !== 'current_upcoming'
      ) {
        try {
          return format(parseISO(`${monthFilter}-01`), 'MMM yyyy');
        } catch {
          return monthFilter;
        }
      }
      if (dateRangeFilter.startDate && dateRangeFilter.endDate) {
        if (dateRangeFilter.startDate === dateRangeFilter.endDate) {
          try {
            return format(parseISO(dateRangeFilter.startDate), 'dd MMM yyyy');
          } catch {
            return dateRangeFilter.startDate;
          }
        }
        return `${dateRangeFilter.startDate} → ${dateRangeFilter.endDate}`;
      }
      if (dateRangeFilter.startDate) return dateRangeFilter.startDate;
      return 'Custom';
    }
    if (monthFilter === 'all') return 'All (incl. Past)';
    return 'Current & Upcoming';
  }, [dateFilter, dateRangeFilter, monthFilter]);

  const presets = [
    {
      id: 'today',
      label: 'Today',
      active: dateRangeFilter.period === 'today',
      onClick: () => {
        setShowCustom(false);
        onSelectToday();
        onOpenChange(false);
      },
    },
    ...(onSelectYesterday
      ? [
          {
            id: 'yesterday',
            label: 'Yesterday',
            active: dateRangeFilter.period === 'yesterday',
            onClick: () => {
              setShowCustom(false);
              onSelectYesterday();
              onOpenChange(false);
            },
          },
        ]
      : []),
    ...(onSelectTomorrow
      ? [
          {
            id: 'tomorrow',
            label: 'Tomorrow',
            active: dateRangeFilter.period === 'tomorrow',
            onClick: () => {
              setShowCustom(false);
              onSelectTomorrow();
              onOpenChange(false);
            },
          },
        ]
      : []),
    {
      id: 'week',
      label: 'This Week',
      active: dateRangeFilter.period === 'week',
      onClick: () => {
        setShowCustom(false);
        onSelectWeek();
        onOpenChange(false);
      },
    },
    {
      id: 'month',
      label: 'This Month',
      active: dateRangeFilter.period === 'month',
      onClick: () => {
        setShowCustom(false);
        onSelectThisMonth();
        onOpenChange(false);
      },
    },
    {
      id: 'current_upcoming',
      label: 'Current & Upcoming',
      active:
        !isCustomActive &&
        !dateRangeFilter.startDate &&
        monthFilter === 'current_upcoming',
      onClick: () => {
        setShowCustom(false);
        onSelectPreset('current_upcoming');
        onOpenChange(false);
      },
    },
    {
      id: 'all',
      label: 'All (incl. Past)',
      active:
        !isCustomActive && !dateRangeFilter.startDate && monthFilter === 'all',
      onClick: () => {
        setShowCustom(false);
        onSelectPreset('all');
        onOpenChange(false);
      },
    },
  ];

  const handleRangeSelect = (range: DateRange | undefined) => {
    setHasPickedDay(true);
    if (!range?.from) {
      onSelectSingleDate('');
      return;
    }
    const fromStr = format(range.from, 'yyyy-MM-dd');
    if (!range.to || format(range.to, 'yyyy-MM-dd') === fromStr) {
      onSelectSingleDate(fromStr);
      return;
    }
    const toStr = format(range.to, 'yyyy-MM-dd');
    onSelectCustomRange(fromStr, toStr);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          setShowCustom(isCustomActive);
          setHasPickedDay(false);
          setViewedMonth(new Date(customYear, customMonth, 1));
        }
        onOpenChange(nextOpen);
      }}
    >
      <PopoverTrigger
        type="button"
        aria-label="Filter by date, week, month, or custom range"
        className={cn(
          'inline-flex h-9 w-auto min-w-[168px] items-center justify-between gap-2.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-2xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#244530]/20',
          open || isCustomActive || Boolean(dateRangeFilter.period)
            ? 'border-[#244530]/40 bg-[#e7f0e3]/65 text-[#1d2d22]'
            : 'border-[#d5ded1] bg-[#fefffb] text-[#1d2d22] hover:border-[#244530]/35 hover:bg-[#f7f9f3]'
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#e7f0e3] text-[#244530]">
            <CalendarIcon className="h-3.5 w-3.5" />
          </span>
          <span className="truncate">{triggerLabel}</span>
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-[#546359] transition-transform duration-150',
            open && 'rotate-180'
          )}
        />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto min-w-[240px] p-2">
        {!showCustom ? (
          <div className="flex flex-col gap-1">
            {presets.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={cn(
                  'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors',
                  item.active
                    ? 'bg-[#e7f0e3] text-[#244530]'
                    : 'text-slate-700 hover:bg-slate-100'
                )}
              >
                <span>{item.label}</span>
                {item.active && <Check className="h-3.5 w-3.5 text-[#244530]" />}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShowCustom(true)}
              className={cn(
                'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors',
                isCustomActive
                  ? 'bg-[#e7f0e3] text-[#244530]'
                  : 'text-slate-700 hover:bg-slate-100'
              )}
            >
              <span>Custom</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div>
            <div className="mb-1.5 flex items-center justify-between border-b border-[#e1e6dc] pb-1.5">
              <button
                type="button"
                onClick={() => setShowCustom(false)}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-[#546359] hover:bg-slate-100 hover:text-[#1d2d22]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Back
              </button>
              <span className="px-1.5 text-xs font-semibold text-slate-700">
                Custom Date
              </span>
            </div>
            <Calendar
              mode="range"
              captionLayout="dropdown"
              month={viewedMonth}
              onMonthChange={(nextMonth) => {
                setViewedMonth(nextMonth);
                setHasPickedDay(false);
                onSelectCustomMonthYear(
                  nextMonth.getFullYear(),
                  nextMonth.getMonth()
                );
              }}
              selected={selectedRange}
              onSelect={handleRangeSelect}
              startMonth={new Date(currentYear - 4, 0)}
              endMonth={new Date(currentYear + 2, 11)}
            />
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[#e1e6dc] pt-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setHasPickedDay(false);
                  onSelectCustomMonthYear(
                    viewedMonth.getFullYear(),
                    viewedMonth.getMonth()
                  );
                  onOpenChange(false);
                }}
                className="h-7 flex-1 text-xs"
              >
                View Full {format(viewedMonth, 'MMM yyyy')}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  if (!hasPickedDay) {
                    onSelectCustomMonthYear(
                      viewedMonth.getFullYear(),
                      viewedMonth.getMonth()
                    );
                  }
                  onOpenChange(false);
                }}
                className="h-7 bg-[#ddf78c] px-3 text-xs font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
              >
                Done
              </Button>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
