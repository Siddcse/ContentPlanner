'use client';

import { useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { Activity, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import type { WorkActivity } from '@/types';
import { formatDurationHMS, formatElapsedMinutes } from '@/utils/timerHelpers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

export const WORK_ACTIVITY_ACTION_OPTIONS = [
  { value: 'all', label: 'All Actions' },
  { value: 'work_started', label: 'Timer Started' },
  { value: 'work_resumed', label: 'Timer Resumed' },
  { value: 'work_paused', label: 'Timer Paused' },
  { value: 'work_stopped', label: 'Timer Stopped' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'approved', label: 'Approved' },
  { value: 'changes_requested', label: 'Changes Requested' },
  { value: 'rejected', label: 'Rejected' },
];

export interface TimelineMemberOption {
  id: string;
  label: string;
}

export interface TimelineClientOption {
  id: string;
  label: string;
}

interface WorkActivityTimelineCardProps {
  title?: string;
  activities: WorkActivity[];
  isLoading: boolean;
  memberOptions: TimelineMemberOption[];
  allMembersLabel?: string;
  clientOptions: TimelineClientOption[];
  feedEmployeeId: string;
  onFeedEmployeeChange: (value: string) => void;
  feedClientId: string;
  onFeedClientChange: (value: string) => void;
  feedAction: string;
  onFeedActionChange: (value: string) => void;
  onClearFilters: () => void;
  showActorRole?: boolean;
  defaultPageSize?: number;
}

function formatDateTimeSafe(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'MMM d, h:mm a');
  } catch {
    return '—';
  }
}

function formatActivityComment(comment?: string | null) {
  if (!comment) return '';
  return comment.replace(/\(\+(\d+)s\)/g, (_match, rawSec) => {
    const sec = Number(rawSec);
    if (!Number.isFinite(sec)) return _match;
    return `(+${formatElapsedMinutes(sec)})`;
  });
}

export function WorkActivityTimelineCard({
  title = 'Real-Time Planner & Work Activity Timeline',
  activities,
  isLoading,
  memberOptions,
  allMembersLabel = 'All Team Members',
  clientOptions,
  feedEmployeeId,
  onFeedEmployeeChange,
  feedClientId,
  onFeedClientChange,
  feedAction,
  onFeedActionChange,
  onClearFilters,
  showActorRole = true,
  defaultPageSize = 10,
}: WorkActivityTimelineCardProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const hasActiveFilters =
    feedEmployeeId !== 'all' || feedClientId !== 'all' || feedAction !== 'all';

  // Reset to page 1 when filters or page size change
  useEffect(() => {
    setCurrentPage(1);
  }, [feedEmployeeId, feedClientId, feedAction, pageSize]);

  const totalItems = activities.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedActivities = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return activities.slice(start, start + pageSize);
  }, [activities, safePage, pageSize]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: Array<number | 'ellipsis'> = [1];
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    if (start > 2) pages.push('ellipsis');
    for (let p = start; p <= end; p++) pages.push(p);
    if (end < totalPages - 1) pages.push('ellipsis');
    pages.push(totalPages);
    return pages;
  }, [safePage, totalPages]);

  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, totalItems);

  return (
    <Card className="border-[#e1e6dc] bg-[#fefffb]">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base text-[#1d2d22]">
            <Activity className="h-4 w-4 text-emerald-600" />
            {title}
          </CardTitle>

          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={onClearFilters}
                className="h-7 text-xs text-[#546359]"
              >
                <X className="mr-1 h-3 w-3" />
                Clear filters
              </Button>
            )}
            <Select
              value={String(pageSize)}
              onValueChange={(val) => {
                if (val) setPageSize(Number(val));
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label="Logs per page"
                className="h-7 rounded-lg border-[#e1e6dc] bg-[#f7f9f3] px-2.5 text-xs text-[#1d2d22] focus-visible:border-[#244530] focus-visible:ring-[#244530]/20"
              >
                <SelectValue>
                  {`${pageSize} / page`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="end" className="min-w-[110px] border-[#e1e6dc] bg-[#fefffb]">
                <SelectItem value="10" className="text-xs text-[#1d2d22] focus:bg-[#e7f0e3] focus:text-[#244530]">
                  10 / page
                </SelectItem>
                <SelectItem value="20" className="text-xs text-[#1d2d22] focus:bg-[#e7f0e3] focus:text-[#244530]">
                  20 / page
                </SelectItem>
                <SelectItem value="50" className="text-xs text-[#1d2d22] focus:bg-[#e7f0e3] focus:text-[#244530]">
                  50 / page
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={feedEmployeeId}
            onValueChange={(val) => {
              if (val) onFeedEmployeeChange(val);
            }}
          >
            <SelectTrigger
              aria-label="Filter feed by member"
              className="h-8 min-w-[165px] rounded-lg border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22] focus-visible:border-[#244530] focus-visible:ring-[#244530]/20"
            >
              <SelectValue>
                {feedEmployeeId === 'all'
                  ? allMembersLabel
                  : memberOptions.find((m) => m.id === feedEmployeeId)?.label ||
                    allMembersLabel}
              </SelectValue>
            </SelectTrigger>
            <SelectContent align="start" className="max-h-64 border-[#e1e6dc] bg-[#fefffb]">
              <SelectItem value="all" className="text-xs text-[#1d2d22] focus:bg-[#e7f0e3] focus:text-[#244530]">
                {allMembersLabel}
              </SelectItem>
              {memberOptions.map((m) => (
                <SelectItem
                  key={m.id}
                  value={m.id}
                  className="text-xs text-[#1d2d22] focus:bg-[#e7f0e3] focus:text-[#244530]"
                >
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={feedClientId}
            onValueChange={(val) => {
              if (val) onFeedClientChange(val);
            }}
          >
            <SelectTrigger
              aria-label="Filter feed by client"
              className="h-8 min-w-[155px] rounded-lg border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22] focus-visible:border-[#244530] focus-visible:ring-[#244530]/20"
            >
              <SelectValue>
                {feedClientId === 'all'
                  ? 'All Clients'
                  : clientOptions.find((cl) => cl.id === feedClientId)?.label ||
                    'All Clients'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent align="start" className="max-h-64 border-[#e1e6dc] bg-[#fefffb]">
              <SelectItem value="all" className="text-xs text-[#1d2d22] focus:bg-[#e7f0e3] focus:text-[#244530]">
                All Clients
              </SelectItem>
              {clientOptions.map((cl) => (
                <SelectItem
                  key={cl.id}
                  value={cl.id}
                  className="text-xs text-[#1d2d22] focus:bg-[#e7f0e3] focus:text-[#244530]"
                >
                  {cl.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={feedAction}
            onValueChange={(val) => {
              if (val) onFeedActionChange(val);
            }}
          >
            <SelectTrigger
              aria-label="Filter feed by action"
              className="h-8 min-w-[140px] rounded-lg border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22] focus-visible:border-[#244530] focus-visible:ring-[#244530]/20"
            >
              <SelectValue>
                {WORK_ACTIVITY_ACTION_OPTIONS.find((opt) => opt.value === feedAction)
                  ?.label || 'All Actions'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent align="start" className="border-[#e1e6dc] bg-[#fefffb]">
              {WORK_ACTIVITY_ACTION_OPTIONS.map((opt) => (
                <SelectItem
                  key={opt.value}
                  value={opt.value}
                  className="text-xs text-[#1d2d22] focus:bg-[#e7f0e3] focus:text-[#244530]"
                >
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 text-xs">
        {isLoading ? (
          <Skeleton className="h-56 w-full" />
        ) : totalItems === 0 ? (
          <p className="py-8 text-center text-[#546359]">
            No activity recorded for the selected filters.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-[#e1e6dc]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-semibold uppercase tracking-wide text-[#546359]">
                    <th className="px-3 py-2">Action</th>
                    <th className="px-3 py-2">Member</th>
                    <th className="px-3 py-2">Task &amp; Client</th>
                    <th className="px-3 py-2">Details</th>
                    <th className="px-3 py-2 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e1e6dc] bg-[#fefffb]">
                  {paginatedActivities.map((act) => {
                    const actorName =
                      typeof act.actorId === 'object'
                        ? act.actorId?.name
                        : 'Team Member';
                    const actorRole =
                      typeof act.actorId === 'object'
                        ? act.actorId?.role
                        : undefined;
                    const postTitle =
                      typeof act.postId === 'object' ? act.postId?.title : 'Task';
                    const clientName =
                      typeof act.clientId === 'object'
                        ? act.clientId?.companyName || act.clientId?.name
                        : '';
                    const changes = act.metadata?.changes ?? [];
                    const totalWorkSeconds = act.metadata?.totalWorkSeconds;
                    const isTimerEvent = act.action.startsWith('work_');
                    const hasStatusChange =
                      Boolean(act.previousWorkStatus) &&
                      Boolean(act.newWorkStatus) &&
                      act.previousWorkStatus !== act.newWorkStatus;

                    return (
                      <tr
                        key={act._id}
                        className="transition-colors hover:bg-[#f7f9f3]/70"
                      >
                        <td className="whitespace-nowrap px-3 py-2 align-middle">
                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant="outline"
                              className={
                                isTimerEvent
                                  ? 'border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] capitalize text-emerald-700'
                                  : 'px-2 py-0.5 text-[11px] capitalize'
                              }
                            >
                              {act.action.replace(/_/g, ' ')}
                            </Badge>
                            {typeof totalWorkSeconds === 'number' &&
                              totalWorkSeconds > 0 && (
                                <span className="inline-flex items-center gap-1 rounded bg-[#f7f9f3] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#244530] ring-1 ring-[#e1e6dc]">
                                  <Clock className="h-2.5 w-2.5" />
                                  {formatDurationHMS(totalWorkSeconds)}
                                </span>
                              )}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-3 py-2 align-middle">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-[#1d2d22]">
                              {actorName}
                            </span>
                            {showActorRole && actorRole && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] capitalize text-[#546359]">
                                {actorRole.replace(/_/g, ' ')}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="max-w-[300px] px-3 py-2 align-middle">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="min-w-0 truncate font-semibold text-[#244530]"
                              title={postTitle}
                            >
                              {postTitle}
                            </span>
                            {clientName && (
                              <span
                                className="max-w-[150px] shrink-0 truncate text-[#546359]"
                                title={clientName}
                              >
                                ({clientName})
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="max-w-[280px] px-3 py-2 align-middle text-[#546359]">
                          <div className="truncate">
                            {hasStatusChange && (
                              <span className="mr-1.5">
                                <span className="capitalize">
                                  {act.previousWorkStatus!.replace(/_/g, ' ')}
                                </span>{' '}
                                →{' '}
                                <span className="font-semibold capitalize text-[#1d2d22]">
                                  {act.newWorkStatus!.replace(/_/g, ' ')}
                                </span>
                              </span>
                            )}
                            {changes.length > 0 ? (
                              <span>
                                {changes
                                  .map(
                                    (c) =>
                                      `${c.label}: ${String(c.previousValue ?? 'None')} → ${String(c.newValue ?? 'None')}`
                                  )
                                  .join(' · ')}
                              </span>
                            ) : (
                              act.comment && (
                                <span>{formatActivityComment(act.comment)}</span>
                              )
                            )}
                            {!hasStatusChange &&
                              changes.length === 0 &&
                              !act.comment && <span>—</span>}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-3 py-2 text-right align-middle text-[#546359]">
                          {formatDateTimeSafe(act.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-[#546359]">
                Showing{' '}
                <span className="font-semibold text-[#1d2d22]">
                  {startIdx}–{endIdx}
                </span>{' '}
                of{' '}
                <span className="font-semibold text-[#1d2d22]">{totalItems}</span>{' '}
                logs
              </p>

              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="h-7 border-[#e1e6dc] bg-[#fefffb] px-2 text-xs text-[#1d2d22]"
                  >
                    <ChevronLeft className="mr-0.5 h-3.5 w-3.5" />
                    Prev
                  </Button>

                  {pageNumbers.map((item, idx) =>
                    item === 'ellipsis' ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="px-1.5 text-xs text-[#546359]"
                      >
                        …
                      </span>
                    ) : (
                      <Button
                        key={item}
                        type="button"
                        size="sm"
                        variant={item === safePage ? 'default' : 'outline'}
                        onClick={() => setCurrentPage(item)}
                        className={
                          item === safePage
                            ? 'h-7 min-w-[28px] bg-[#244530] px-2 text-xs text-white hover:bg-[#1d3826]'
                            : 'h-7 min-w-[28px] border-[#e1e6dc] bg-[#fefffb] px-2 text-xs text-[#1d2d22]'
                        }
                      >
                        {item}
                      </Button>
                    )
                  )}

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={safePage >= totalPages}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    className="h-7 border-[#e1e6dc] bg-[#fefffb] px-2 text-xs text-[#1d2d22]"
                  >
                    Next
                    <ChevronRight className="ml-0.5 h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
