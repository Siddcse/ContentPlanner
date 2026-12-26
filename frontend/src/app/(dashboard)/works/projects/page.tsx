'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { endOfMonth, format, parseISO, startOfMonth } from 'date-fns';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FolderKanban,
  Loader2,
  MoreVertical,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { workApi } from '@/services/api';
import { CsvImportDialog } from '@/components/common/CsvImportDialog';
import { useAuthStore } from '@/store/authStore';
import { useDebounce } from '@/hooks/useDebounce';
import { isAdmin, isManagement } from '@/utils/permissions';
import { ClientLogo } from '@/components/clients/ClientLogo';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { resolveAvatarUrl } from '@/lib/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import type { Client, User } from '@/types';

interface ProjectRow {
  id: string;
  code: string;
  name: string;
  client?: Pick<Client, '_id' | 'name' | 'companyName' | 'logo' | 'email'>;
  members: Array<Pick<User, '_id' | 'name' | 'avatar' | 'role' | 'profession'>>;
  startDate?: string | null;
  deadline?: string | null;
  isOverdue: boolean;
  totalTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  completedTasks: number;
  overdueTasks: number;
  progressPct: number;
  projectStatus: 'to_start' | 'in_progress' | 'completed';
  tasksHref: string;
}

interface ProjectsResponse {
  projects: ProjectRow[];
  clients: Array<Pick<Client, '_id' | 'name' | 'companyName'>>;
  summary: {
    totalProjects: number;
    totalTasks: number;
    inProgress: number;
    completed: number;
  };
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'to_start', label: 'To start' },
  { value: 'in_progress', label: 'Work in progress' },
  { value: 'completed', label: 'Completed' },
];

const STATUS_META: Record<
  ProjectRow['projectStatus'],
  { label: string; dot: string; badge: string }
> = {
  to_start: {
    label: 'To start',
    dot: 'bg-rose-500',
    badge: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  in_progress: {
    label: 'Work in progress',
    dot: 'bg-amber-500',
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  completed: {
    label: 'Completed',
    dot: 'bg-emerald-600',
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
};

function getProgressBarColor(pct: number, isOverdue = false): string {
  if (pct >= 100) return 'bg-emerald-600';
  if (isOverdue || pct === 0) return 'bg-rose-500';
  return 'bg-amber-500';
}

function formatDateDash(dateStr?: string | null): string {
  if (!dateStr) return '--';
  try {
    return format(parseISO(dateStr), 'dd-MM-yyyy');
  } catch {
    return '--';
  }
}

function getInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function WorksProjectsPage() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const canManage = isManagement(currentUser?.role);
  const isAdminUser = isAdmin(currentUser?.role);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [clientId, setClientId] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [deleteTarget, setDeleteTarget] = useState<ProjectRow | null>(null);
  const [permanentDelete, setPermanentDelete] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const queryParams = useMemo(
    () => ({
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      ...(canManage && clientId !== 'all' ? { clientId } : {}),
      ...(status !== 'all' ? { status } : {}),
    }),
    [debouncedSearch, canManage, clientId, status]
  );

  const projectsQuery = useQuery({
    queryKey: ['work', 'projects', queryParams],
    queryFn: async () => {
      const res = await workApi.getProjects(queryParams);
      return (res?.data || res) as ProjectsResponse;
    },
    staleTime: 30_000,
  });

  const data = projectsQuery.data;
  const projects = data?.projects ?? [];
  const clients = data?.clients ?? [];
  const summary = data?.summary ?? {
    totalProjects: 0,
    totalTasks: 0,
    inProgress: 0,
    completed: 0,
  };

  const hasFilters =
    Boolean(search.trim()) || (canManage && clientId !== 'all') || status !== 'all';

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, clientId, status, pageSize]);

  const totalPages = Math.max(1, Math.ceil(projects.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = projects.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(currentPage * pageSize, projects.length);
  const paginatedProjects = useMemo(
    () => projects.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [projects, currentPage, pageSize]
  );

  const deleteMutation = useMutation({
    mutationFn: async (proj: ProjectRow) => {
      if (proj.id.startsWith('batch:')) {
        return workApi.deleteProject({
          importBatchId: proj.id.slice(6),
          permanent: isAdminUser && permanentDelete,
        });
      }
      const parts = proj.id.split(':');
      const monthKey = parts[2];
      let sDate: string | null = null;
      let eDate: string | null = null;
      if (monthKey && /^\d{4}-\d{2}$/.test(monthKey)) {
        const d = parseISO(`${monthKey}-01`);
        sDate = format(startOfMonth(d), 'yyyy-MM-dd');
        eDate = format(endOfMonth(d), 'yyyy-MM-dd');
      }
      return workApi.deleteProject({
        clientId: proj.client?._id || parts[1],
        startDate: sDate,
        endDate: eDate,
        permanent: isAdminUser && permanentDelete,
      });
    },
    onSuccess: (res) => {
      const count = res?.data?.deletedCount ?? 0;
      const isPerm = Boolean(res?.data?.permanent);
      toast.success(
        isPerm
          ? `Permanently deleted project (${count} task${count === 1 ? '' : 's'})`
          : `Moved project to Trash (${count} task${count === 1 ? '' : 's'})`
      );
      setDeleteTarget(null);
      setPermanentDelete(false);
      queryClient.invalidateQueries({ queryKey: ['work', 'projects'] });
      queryClient.invalidateQueries({ queryKey: ['work', 'tasks-directory'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
    },
    onError: () => {
      toast.error('Failed to delete project');
    },
  });

  const clearFilters = () => {
    setSearch('');
    setClientId('all');
    setStatus('all');
  };

  const handleExportCsv = () => {
    const headers = [
      'Code',
      'Project Name',
      'Client',
      'Start Date',
      'Deadline',
      'Progress',
      'Status',
      'Tasks',
    ];
    const rows = projects.map((p) => [
      p.code,
      p.name,
      p.client?.companyName || p.client?.name || '',
      formatDateDash(p.startDate),
      formatDateDash(p.deadline),
      `${p.progressPct}%`,
      STATUS_META[p.projectStatus]?.label || p.projectStatus,
      `${p.completedTasks}/${p.totalTasks}`,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'projects-directory.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedClientLabel =
    clientId === 'all'
      ? 'All Clients'
      : clients.find((c) => c._id === clientId)?.companyName ||
        clients.find((c) => c._id === clientId)?.name ||
        'All Clients';

  const selectedStatusLabel =
    STATUS_OPTIONS.find((s) => s.value === status)?.label || 'All Statuses';

  if (projectsQuery.isError) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">
          Unable to load projects
        </h2>
        <Button
          variant="outline"
          onClick={() => projectsQuery.refetch()}
          className="mt-4 gap-2"
        >
          <RefreshCw className="h-4 w-4" />
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-[#1d2d22]">
            <FolderKanban className="h-6 w-6 text-[#244530]" />
            Projects
          </h1>
          <p className="mt-1 text-sm text-[#546359]">
            {canManage
              ? 'Monitor monthly client projects, assigned teams, deadlines, and delivery progress.'
              : 'View all projects that include tasks assigned to you and track your progress.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canManage && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setImportOpen(true)}
              className="h-9 border-[#e1e6dc] bg-[#fefffb] text-xs font-medium text-[#1d2d22]"
            >
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              Import CSV
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            className="h-9 border-[#e1e6dc] bg-[#fefffb] text-xs font-medium text-[#1d2d22]"
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Clickable KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: 'Total Projects',
            value: summary.totalProjects,
            statusKey: 'all',
            tone: 'text-[#1d2d22]',
          },
          {
            label: 'Total Tasks',
            value: summary.totalTasks,
            statusKey: 'all',
            tone: 'text-[#244530]',
          },
          {
            label: 'Work in Progress',
            value: summary.inProgress,
            statusKey: 'in_progress',
            tone: 'text-sky-700',
          },
          {
            label: 'Completed',
            value: summary.completed,
            statusKey: 'completed',
            tone: 'text-emerald-700',
          },
        ].map((kpi) => {
          const isActive = status === kpi.statusKey && kpi.label !== 'Total Tasks';
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => setStatus(kpi.statusKey)}
              className="text-left focus:outline-none"
            >
              <Card
                className={`gap-0 border py-0 transition-all hover:-translate-y-0.5 hover:shadow-sm ${
                  isActive
                    ? 'border-[#244530] bg-[#f7f9f3] ring-1 ring-[#244530]/20'
                    : 'border-[#e1e6dc] bg-[#fefffb]'
                }`}
              >
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-[#546359]">{kpi.label}</p>
                  <p className={`mt-1 text-2xl font-bold ${kpi.tone}`}>{kpi.value}</p>
                </CardContent>
              </Card>
            </button>
          );
        })}
      </div>

      {/* Projects Table Card */}
      <Card className="border-[#e1e6dc] bg-[#fefffb]">
        <CardHeader className="space-y-3 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold text-[#1d2d22]">
              Project Directory ({projects.length})
            </CardTitle>
            {hasFilters && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={clearFilters}
                className="h-7 text-xs text-[#546359]"
              >
                <X className="mr-1 h-3 w-3" />
                Clear
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#546359]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search code, project, or client..."
                className="h-8 border-[#e1e6dc] bg-[#fefffb] pl-8 text-xs"
              />
            </div>

            {canManage && (
              <Select value={clientId} onValueChange={(v) => v && setClientId(v)}>
                <SelectTrigger className="h-8 min-w-[165px] rounded-lg border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22]">
                  <SelectValue>{selectedClientLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  sideOffset={6}
                  className="max-h-64 w-max min-w-[200px] max-w-[320px] border-[#e1e6dc] bg-[#fefffb]"
                >
                  <SelectItem value="all" className="text-xs">
                    All Clients
                  </SelectItem>
                  {clients.map((cl) => (
                    <SelectItem key={cl._id} value={cl._id} className="text-xs">
                      {cl.companyName || cl.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select value={status} onValueChange={(v) => v && setStatus(v)}>
              <SelectTrigger className="h-8 min-w-[155px] rounded-lg border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22]">
                <SelectValue>{selectedStatusLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent align="start" className="border-[#e1e6dc] bg-[#fefffb]">
                {STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} className="text-xs">
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {projectsQuery.isLoading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-lg" />
              ))}
            </div>
          ) : projects.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <FolderKanban className="h-9 w-9 text-[#9ca89f]" />
              <p className="mt-3 text-sm font-medium text-[#1d2d22]">
                No projects found
              </p>
              <p className="mt-1 text-xs text-[#546359]">
                {canManage
                  ? 'Import a content calendar or create tasks for a client to see projects here.'
                  : 'Projects containing tasks assigned to you will appear here.'}
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-y border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Project Name</th>
                    <th className="px-4 py-3">Members</th>
                    <th className="px-4 py-3">Start Date</th>
                    <th className="px-4 py-3">Deadline</th>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2ea]">
                  {paginatedProjects.map((proj) => {
                    const statusMeta = STATUS_META[proj.projectStatus];
                    const visibleMembers = proj.members.slice(0, 3);
                    const overflowCount = Math.max(0, proj.members.length - 3);
                    const clientCompany =
                      proj.client?.companyName || proj.client?.name || 'Client';
                    const clientContact =
                      proj.client?.name && proj.client?.companyName && proj.client.name !== proj.client.companyName
                        ? proj.client.name
                        : clientCompany;

                    return (
                      <tr
                        key={proj.id}
                        className="transition-colors hover:bg-[#f7f9f3]/70"
                      >
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#546359]">
                          {proj.code}
                        </td>

                        <td className="px-4 py-3.5">
                          <Link
                            href={`/works/projects/${encodeURIComponent(proj.id)}`}
                            className="font-semibold text-[#1d2d22] hover:text-[#244530] hover:underline"
                          >
                            {proj.name}
                          </Link>
                          <p className="mt-0.5 text-[11px] text-[#6f7e73]">
                            {proj.completedTasks}/{proj.totalTasks} tasks completed
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          {proj.members.length === 0 ? (
                            <span className="text-xs text-[#6f7e73]">Unassigned</span>
                          ) : (
                            <div className="flex items-center -space-x-2">
                              {visibleMembers.map((m) => (
                                <Avatar
                                  key={m._id}
                                  title={`${m.name}${m.profession ? ` (${m.profession})` : ''}`}
                                  className="h-7 w-7 border-2 border-[#fefffb]"
                                >
                                  {m.avatar && (
                                    <AvatarImage
                                      src={resolveAvatarUrl(m.avatar)}
                                      alt={m.name}
                                    />
                                  )}
                                  <AvatarFallback className="bg-[#e7f0e3] text-[10px] font-semibold text-[#244530]">
                                    {getInitials(m.name)}
                                  </AvatarFallback>
                                </Avatar>
                              ))}
                              {overflowCount > 0 && (
                                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#fefffb] bg-[#f1f4ea] text-[10px] font-semibold text-[#244530]">
                                  +{overflowCount}
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-xs tabular-nums text-[#546359]">
                          {formatDateDash(proj.startDate)}
                        </td>

                        <td
                          className={`px-4 py-3.5 text-xs font-medium tabular-nums ${
                            proj.isOverdue ? 'text-rose-600' : 'text-[#546359]'
                          }`}
                        >
                          {formatDateDash(proj.deadline)}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <ClientLogo
                              name={clientCompany}
                              logo={proj.client?.logo}
                              sizeClassName="h-8 w-8 rounded-full"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#1d2d22]">
                                {clientContact}
                              </p>
                              <p className="truncate text-[11px] text-[#546359]">
                                {clientCompany}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="w-[140px] space-y-1.5">
                            <div className="flex items-center gap-2">
                              <div className="h-2 flex-1 overflow-hidden rounded-full bg-rose-100/70">
                                <div
                                  className={`h-full rounded-full transition-all ${getProgressBarColor(
                                    proj.progressPct,
                                    proj.isOverdue
                                  )}`}
                                  style={{
                                    width: `${Math.min(100, Math.max(proj.progressPct === 0 ? 4 : proj.progressPct, 0))}%`,
                                  }}
                                />
                              </div>
                              <span
                                className={`text-[11px] font-semibold tabular-nums ${
                                  proj.progressPct >= 100
                                    ? 'text-emerald-700'
                                    : proj.isOverdue || proj.progressPct === 0
                                      ? 'text-rose-700'
                                      : 'text-amber-700'
                                }`}
                              >
                                {proj.progressPct}%
                              </span>
                            </div>
                            <Badge
                              variant="outline"
                              className={`inline-flex items-center gap-1.5 rounded-full text-[11px] font-medium ${statusMeta.badge}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                              {statusMeta.label}
                            </Badge>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon-sm"
                                  className="h-8 w-8 border-[#e1e6dc] bg-[#fefffb]"
                                />
                              }
                            >
                              <MoreVertical className="h-4 w-4 text-[#546359]" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="border-[#e1e6dc] bg-[#fefffb]">
                              <DropdownMenuItem className="p-0">
                                <Link
                                  href={`/works/projects/${encodeURIComponent(proj.id)}`}
                                  className="flex w-full items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-[#1d2d22]"
                                >
                                  <FolderKanban className="h-3.5 w-3.5 text-[#244530]" />
                                  View Project Report
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem className="p-0">
                                <Link
                                  href={proj.tasksHref}
                                  className="flex w-full items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-[#1d2d22]"
                                >
                                  <ExternalLink className="h-3.5 w-3.5 text-[#244530]" />
                                  View Project Tasks
                                </Link>
                              </DropdownMenuItem>
                              {canManage && (
                                <DropdownMenuItem
                                  onClick={() => {
                                    setPermanentDelete(false);
                                    setDeleteTarget(proj);
                                  }}
                                  className="gap-2 px-2.5 py-1.5 text-xs font-medium text-rose-600 focus:bg-rose-50 focus:text-rose-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete Project
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* Table Footer Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e1e6dc] bg-[#f7f9f3]/50 px-4 py-3">
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#546359]">
                <span>
                  Showing{' '}
                  <span className="font-semibold text-[#1d2d22]">
                    {startIndex}–{endIndex}
                  </span>{' '}
                  of{' '}
                  <span className="font-semibold text-[#1d2d22]">
                    {projects.length}
                  </span>{' '}
                  projects
                </span>
                <div className="flex items-center gap-1.5">
                  <span>Rows:</span>
                  <Select
                    value={String(pageSize)}
                    onValueChange={(v) => v && setPageSize(Number(v))}
                  >
                    <SelectTrigger className="h-7 w-[68px] rounded-md border-[#e1e6dc] bg-[#fefffb] px-2 text-xs text-[#1d2d22]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="start" className="border-[#e1e6dc] bg-[#fefffb]">
                      {[10, 20, 50, 100].map((size) => (
                        <SelectItem key={size} value={String(size)} className="text-xs">
                          {size}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-[#546359]">
                  Page{' '}
                  <span className="font-semibold text-[#1d2d22]">{currentPage}</span>{' '}
                  of{' '}
                  <span className="font-semibold text-[#1d2d22]">{totalPages}</span>
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-7 border-[#e1e6dc] bg-[#fefffb] px-2 text-xs text-[#1d2d22]"
                  >
                    <ChevronLeft className="mr-0.5 h-3.5 w-3.5" />
                    Prev
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="h-7 border-[#e1e6dc] bg-[#fefffb] px-2 text-xs text-[#1d2d22]"
                  >
                    Next
                    <ChevronRight className="ml-0.5 h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
            </>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
            setPermanentDelete(false);
          }
        }}
      >
        <AlertDialogContent className="border-[#e1e6dc] bg-[#fefffb]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[#1d2d22]">
              Delete Project &ldquo;{deleteTarget?.name}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-[#546359]">
              This will delete all {deleteTarget?.totalTasks ?? 0} task
              {deleteTarget?.totalTasks === 1 ? '' : 's'} in this project (code{' '}
              <span className="font-mono font-semibold text-[#1d2d22]">
                {deleteTarget?.code}
              </span>
              ).
            </AlertDialogDescription>
          </AlertDialogHeader>

          {isAdminUser && (
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2.5 text-xs font-medium text-rose-800">
              <Checkbox
                checked={permanentDelete}
                onCheckedChange={(v) => setPermanentDelete(Boolean(v))}
              />
              Delete permanently from database (cannot be restored from Trash)
            </label>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (deleteTarget) deleteMutation.mutate(deleteTarget);
              }}
              className="gap-1.5 bg-rose-600 text-white hover:bg-rose-700"
            >
              {deleteMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              {permanentDelete ? 'Delete Permanently' : 'Move to Trash'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CsvImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Import Projects from CSV"
        description="Upload a CSV with Code, Project Name, Client, Start Date, Deadline, and Status columns."
        sampleFileName="projects-sample.csv"
        sampleHeaders={['Code', 'Project Name', 'Client', 'Start Date', 'Deadline', 'Status']}
        sampleRows={[
          ['PRJ-001', 'RSB Wellness | Mumbai', 'RSB Wellness', '01-12-2026', '31-12-2026', 'Work in progress'],
          ['PRJ-002', 'Hari Vilas Festive Campaign', 'Hari Vilas', '01-11-2026', '30-11-2026', 'Completed'],
        ]}
        onImport={async (rows) => {
          const res = await workApi.bulkImportProjects(rows);
          return res?.data || res;
        }}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['work', 'projects'] });
        }}
      />
    </div>
  );
}
