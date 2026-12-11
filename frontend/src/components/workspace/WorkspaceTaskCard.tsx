'use client';

import { format, parseISO } from 'date-fns';
import {
  CheckCircle2,
  ChevronDown,
  Eye,
  PlayCircle,
  Plus,
  RotateCcw,
  User as UserIcon,
} from 'lucide-react';
import type { Client, ContentImportBatch, Post, User } from '@/types';
import { cn } from '@/utils/cn';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export type WorkspaceTaskItem = Omit<Post, 'clientId' | 'assignedTo' | 'importBatchId'> & {
  clientId?: Pick<Client, '_id' | 'name' | 'companyName'>;
  assignedTo?: Pick<User, '_id' | 'name' | 'email' | 'profession' | 'role'>;
  importBatchId?: Pick<
    ContentImportBatch,
    '_id' | 'campaignName' | 'dateRange' | 'brandName' | 'fileName' | 'totalPosts'
  >;
  isOverdue?: boolean;
  latestActivity?: {
    action?: string;
    comment?: string;
    createdAt?: string;
  } | null;
};

const WORK_STATUS_BADGE: Record<string, { badge: string; dot: string; label: string }> = {
  pending: {
    badge: 'border-slate-200 bg-slate-100 text-slate-700',
    dot: 'bg-slate-400',
    label: 'Pending',
  },
  in_progress: {
    badge: 'border-blue-200 bg-blue-50 text-blue-700',
    dot: 'bg-blue-500',
    label: 'In Progress',
  },
  submitted: {
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
    dot: 'bg-amber-500',
    label: 'Submitted',
  },
  approved: {
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dot: 'bg-emerald-500',
    label: 'Completed',
  },
  changes_requested: {
    badge: 'border-orange-200 bg-orange-50 text-orange-800',
    dot: 'bg-orange-500',
    label: 'Changes Requested',
  },
  rejected: {
    badge: 'border-rose-200 bg-rose-50 text-rose-700',
    dot: 'bg-rose-500',
    label: 'Rejected',
  },
};

function getDateBadgeParts(dateStr?: string | null): { dayNum: string; weekday: string } {
  if (!dateStr) return { dayNum: '--', weekday: 'TBD' };
  try {
    const d = parseISO(dateStr);
    if (Number.isNaN(d.getTime())) return { dayNum: '--', weekday: 'TBD' };
    return {
      dayNum: format(d, 'dd'),
      weekday: format(d, 'EEE').toUpperCase(),
    };
  } catch {
    return { dayNum: '--', weekday: 'TBD' };
  }
}

export function formatWorkspaceDeadline(dateStr?: string | null): string {
  if (!dateStr) return 'No deadline';
  try {
    const parsed = parseISO(dateStr);
    if (Number.isNaN(parsed.getTime())) return 'No deadline';
    const hasTime = dateStr.includes('T') && !dateStr.endsWith('T00:00:00.000Z');
    return format(parsed, hasTime ? 'MMM d, h:mm a' : 'MMM d, yyyy');
  } catch {
    return 'No deadline';
  }
}

interface WorkspaceTaskCardProps {
  task: WorkspaceTaskItem;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onStatusChange: (workStatus: 'pending' | 'in_progress' | 'approved') => void;
  isStatusPending?: boolean;
  showAssignee?: boolean;
  onOpenModal?: () => void;
}

export function WorkspaceTaskCard({
  task,
  isExpanded,
  onToggleExpand,
  onStatusChange,
  isStatusPending = false,
  showAssignee = false,
  onOpenModal,
}: WorkspaceTaskCardProps) {
  const ws = task.workStatus || 'pending';
  const statusStyle = WORK_STATUS_BADGE[ws] || WORK_STATUS_BADGE.pending;
  const dateRef = task.deadline || task.scheduledDate;
  const { dayNum, weekday } = getDateBadgeParts(dateRef);
  const hasDate = Boolean(dateRef);
  const clientName = task.clientId?.companyName || task.clientId?.name || 'Internal / General';
  const empName = task.assignedTo?.name || 'Unassigned';
  const formatLabel = task.contentFormat || task.postType;

  return (
    <Card
      className={cn(
        'overflow-hidden rounded-xl border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-blue-300/80 hover:shadow-md',
        isExpanded && 'border-blue-300 shadow-md ring-1 ring-blue-500/25'
      )}
    >
      <CardContent className="p-0">
        {/* Accordion Header Row (matching Content Planner) */}
        <div
          role="button"
          tabIndex={0}
          onClick={onToggleExpand}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggleExpand();
            }
          }}
          className="flex cursor-pointer items-center justify-between gap-3.5 px-4 py-3.5 sm:px-5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            {/* Left Date Square */}
            <div
              className={cn(
                'flex h-[46px] w-[46px] shrink-0 flex-col items-center justify-center rounded-xl border',
                hasDate
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-slate-100 text-slate-500'
              )}
            >
              <span className="text-[15px] font-bold leading-none">{dayNum}</span>
              <span
                className={cn(
                  'mt-0.5 text-[9px] font-bold uppercase tracking-wider',
                  hasDate ? 'text-blue-600' : 'text-slate-400'
                )}
              >
                {weekday}
              </span>
            </div>

            {/* Center Title & Clean Metadata Pills (Client Name shown once) */}
            <div className="min-w-0 flex-1 space-y-1.5">
              <h3 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {task.title}
              </h3>

              <div className="flex flex-wrap items-center gap-1.5">
                <Badge
                  variant="outline"
                  className="rounded-full border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                >
                  {clientName}
                </Badge>

                {task.isOverdue && (
                  <Badge
                    variant="outline"
                    className="rounded-full border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700"
                  >
                    Overdue
                  </Badge>
                )}

                <Badge
                  variant="outline"
                  className={cn(
                    'gap-1 rounded-full px-2 py-0 text-[11px] font-medium',
                    statusStyle.badge
                  )}
                >
                  <span className={cn('h-1.5 w-1.5 rounded-full', statusStyle.dot)} />
                  {statusStyle.label}
                </Badge>

                {formatLabel && (
                  <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium capitalize text-indigo-700">
                    {formatLabel}
                  </span>
                )}

                {showAssignee && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                    <UserIcon className="h-3 w-3 text-slate-400" />
                    {empName}
                  </span>
                )}

                <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700">
                  Due · {formatWorkspaceDeadline(dateRef)}
                </span>
              </div>
            </div>
          </div>

          {/* Right Status Dropdown + Accordion Toggle */}
          <div
            className="flex shrink-0 items-center gap-2"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <DropdownMenu>
              <DropdownMenuTrigger
                disabled={isStatusPending}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-50"
              >
                Status
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  disabled={ws === 'pending'}
                  onClick={() => onStatusChange('pending')}
                >
                  <RotateCcw className="mr-2 h-3.5 w-3.5 text-slate-600" />
                  Pending
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={ws === 'in_progress'}
                  onClick={() => onStatusChange('in_progress')}
                >
                  <PlayCircle className="mr-2 h-3.5 w-3.5 text-blue-600" />
                  In Progress
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={ws === 'approved'}
                  onClick={() => onStatusChange('approved')}
                >
                  <CheckCircle2 className="mr-2 h-3.5 w-3.5 text-emerald-600" />
                  Complete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <button
              type="button"
              onClick={onToggleExpand}
              aria-label={isExpanded ? 'Collapse task details' : 'Expand task details'}
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-blue-600 transition-transform duration-200 hover:bg-blue-50',
                isExpanded && 'rotate-45 text-slate-500'
              )}
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Expanded Details Panel (Smooth Accordion matching Content Planner) */}
        <div
          className={cn(
            'grid transition-all duration-300 ease-out',
            isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          )}
        >
          <div className="overflow-hidden">
            <div className="space-y-3 border-t border-slate-100 bg-slate-50/70 px-4 py-4 sm:px-5">
              <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-200/80 bg-white p-3 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-[11px] font-medium text-slate-400">Deadline</span>
                  <p className="mt-0.5 font-semibold text-slate-800">
                    {formatWorkspaceDeadline(dateRef)}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-slate-400">Type / Format</span>
                  <p className="mt-0.5 font-semibold capitalize text-slate-800">
                    {formatLabel || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-slate-400">Platforms</span>
                  <p className="mt-0.5 font-semibold capitalize text-slate-800">
                    {task.platforms?.length ? task.platforms.join(', ') : '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-slate-400">Content Plan</span>
                  <p className="mt-0.5 truncate font-semibold text-slate-800">
                    {task.importBatchId?.campaignName || '—'}
                  </p>
                </div>
              </div>

              {(task.description ||
                task.shotList ||
                task.onScreenText ||
                task.cta ||
                task.notes) && (
                <div className="space-y-1.5 rounded-lg border border-slate-200/80 bg-white p-3 text-xs">
                  <p className="font-semibold text-slate-800">Task Brief</p>
                  {task.description && <p className="text-slate-600">{task.description}</p>}
                  {task.shotList && (
                    <p className="text-slate-600">
                      <span className="font-medium text-slate-800">Shot List: </span>
                      {task.shotList}
                    </p>
                  )}
                  {task.onScreenText && (
                    <p className="text-slate-600">
                      <span className="font-medium text-slate-800">On-Screen Text: </span>
                      {task.onScreenText}
                    </p>
                  )}
                  {task.cta && (
                    <p className="text-slate-600">
                      <span className="font-medium text-slate-800">CTA: </span>
                      {task.cta}
                    </p>
                  )}
                  {task.notes && (
                    <p className="text-slate-600">
                      <span className="font-medium text-slate-800">Notes: </span>
                      {task.notes}
                    </p>
                  )}
                </div>
              )}

              {(task.contentCopy?.trim() || task.latestActivity?.comment || onOpenModal) && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1 text-xs text-slate-600">
                    {task.contentCopy?.trim() && (
                      <p className="line-clamp-2">
                        <span className="font-medium text-slate-800">Caption: </span>
                        {task.contentCopy}
                      </p>
                    )}
                    {task.latestActivity?.comment && (
                      <p className="truncate text-[11px] text-slate-500">
                        <span className="font-medium text-slate-700">Latest update: </span>
                        {task.latestActivity.comment}
                      </p>
                    )}
                  </div>

                  {onOpenModal && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={onOpenModal}
                      className="shrink-0 gap-1.5 bg-white text-xs"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Full Details
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
