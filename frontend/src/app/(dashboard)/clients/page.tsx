'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import {
  Archive,
  Building2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  LayoutGrid,
  List,
  Loader2,
  Mail,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { clientsApi, teamApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import type { User } from '@/types';
import { INDUSTRIES } from '@/utils/constants';
import { cn } from '@/utils/cn';
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from '@/components/ui/avatar';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { CsvImportDialog } from '@/components/common/CsvImportDialog';
import { ClientFormDialog } from '@/components/clients/ClientFormDialog';
import { ClientLogo } from '@/components/clients/ClientLogo';
import { InviteClientDialog } from '@/components/clients/InviteClientDialog';
import {
  CLIENT_STATUS_STYLES,
  type ClientWithPopulatedMembers,
  PLATFORM_LABEL_MAP,
  PLATFORM_PILL_STYLES,
  extractErrorMessage,
  resolveAssignedMembers,
} from '@/components/clients/clientHelpers';

const DEFAULT_CLIENT_LIMIT = 20;

function formatDateSafe(dateStr?: string): string {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return '—';
  }
}

export default function ClientsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const isAdmin =
    user?.role === 'super_admin' ||
    user?.role === 'agency_admin' ||
    user?.role === 'manager';

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<string>(String(DEFAULT_CLIENT_LIMIT));
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'archived'>(
    'all'
  );
  const [industryFilter, setIndustryFilter] = useState<string>('all');

  const [importOpen, setImportOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingClient, setEditingClient] =
    useState<ClientWithPopulatedMembers | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteTarget, setInviteTarget] =
    useState<ClientWithPopulatedMembers | null>(null);

  const [archiveTarget, setArchiveTarget] =
    useState<ClientWithPopulatedMembers | null>(null);
  const [permanentDeleteTarget, setPermanentDeleteTarget] =
    useState<ClientWithPopulatedMembers | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const numericLimit = pageSize === 'all' ? 500 : Number(pageSize) || DEFAULT_CLIENT_LIMIT;

  const queryParams: Record<string, unknown> = {
    page: pageSize === 'all' ? 1 : page,
    limit: numericLimit,
  };
  if (debouncedSearch) queryParams.search = debouncedSearch;
  if (statusFilter !== 'all') queryParams.status = statusFilter;
  if (industryFilter !== 'all') queryParams.industry = industryFilter;

  const { data: clientsResponse, isLoading } = useQuery({
    queryKey: ['clients', queryParams],
    queryFn: () => clientsApi.getClients(queryParams),
  });

  const { data: teamResponse } = useQuery({
    queryKey: ['team'],
    queryFn: () => teamApi.getTeam(),
  });

  const teamMembers: User[] = Array.isArray(teamResponse?.data)
    ? teamResponse.data
    : Array.isArray(teamResponse)
      ? teamResponse
      : [];

  const clients: ClientWithPopulatedMembers[] = clientsResponse?.data ?? [];
  const totalCount: number =
    clientsResponse?.pagination?.total ?? clients.length;
  const totalPages: number =
    pageSize === 'all'
      ? 1
      : clientsResponse?.pagination?.pages ?? Math.max(1, Math.ceil(totalCount / numericLimit));

  const archiveMutation = useMutation({
    mutationFn: (id: string) => clientsApi.deleteClient(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success('Client archived successfully');
      setArchiveTarget(null);
    },
    onError: (err) => {
      toast.error(extractErrorMessage(err, 'Failed to archive client'));
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => clientsApi.updateClient(id, { status: 'active' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success('Client restored to Active');
    },
    onError: (err) => {
      toast.error(extractErrorMessage(err, 'Failed to restore client'));
    },
  });

  const permanentDeleteMutation = useMutation({
    mutationFn: (id: string) => clientsApi.deleteClient(id, true),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success('Client deleted permanently');
      setPermanentDeleteTarget(null);
    },
    onError: (err) => {
      toast.error(extractErrorMessage(err, 'Failed to delete client'));
    },
  });

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    statusFilter !== 'all' ||
    industryFilter !== 'all';

  const handleOpenCreate = () => {
    router.push('/clients/new');
  };

  const handleOpenEdit = (client: ClientWithPopulatedMembers) => {
    router.push(`/clients/${client.publicId || client._id}/edit`);
  };

  const handleOpenInvite = (client: ClientWithPopulatedMembers) => {
    setInviteTarget(client);
    setInviteOpen(true);
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setStatusFilter('all');
    setIndustryFilter('all');
  };

  const renderClientActions = (client: ClientWithPopulatedMembers) => (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-[#546359] hover:bg-slate-100 hover:text-[#1d2d22]"
            aria-label={`Actions for ${client.name}`}
          />
        }
      >
        <MoreHorizontal className="h-4 w-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={() => router.push(`/clients/${client._id}`)}>
          <Eye className="h-4 w-4 text-[#546359]" />
          View Workspace
        </DropdownMenuItem>
        {isAdmin && (
          <>
            {client.status === 'archived' ? (
              <>
                <DropdownMenuItem
                  onClick={() => restoreMutation.mutate(client._id)}
                  disabled={restoreMutation.isPending}
                >
                  <RotateCcw className="h-4 w-4 text-[#244530]" />
                  Restore Client
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setPermanentDeleteTarget(client)}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Permanently
                </DropdownMenuItem>
              </>
            ) : (
              <>
                <DropdownMenuItem onClick={() => handleOpenEdit(client)}>
                  <Pencil className="h-4 w-4 text-[#546359]" />
                  Edit Client
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleOpenInvite(client)}>
                  <UserPlus className="h-4 w-4 text-[#244530]" />
                  Invite to Portal
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setArchiveTarget(client)}
                >
                  <Archive className="h-4 w-4" />
                  Deactivate / Archive
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setPermanentDeleteTarget(client)}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Permanently
                </DropdownMenuItem>
              </>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
              Clients
            </h1>
            <Badge
              variant="outline"
              className="rounded-full border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-xs font-semibold text-[#244530] tabular-nums"
            >
              {totalCount}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#546359]">
            Manage client workspaces, brand profiles, connected platforms, and
            portal access.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                viewMode === 'table'
                  ? 'bg-[#ddf78c] font-semibold text-[#1d2d22]'
                  : 'text-[#546359] hover:text-[#1d2d22]'
              )}
              aria-label="Table view"
            >
              <List className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                viewMode === 'cards'
                  ? 'bg-[#ddf78c] font-semibold text-[#1d2d22]'
                  : 'text-[#546359] hover:text-[#1d2d22]'
              )}
              aria-label="Cards view"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Cards
            </button>
          </div>

          {isAdmin && (
            <>
              <Button
                variant="outline"
                onClick={() => setImportOpen(true)}
                className="h-9 gap-1.5 rounded-[9px] border-[#d5ded1] bg-[#fefffb] px-3.5 text-sm font-semibold text-[#1d2d22] hover:bg-[#f7f9f3]"
              >
                <Upload className="h-4 w-4 text-[#244530]" />
                Import CSV
              </Button>
              <Button
                onClick={handleOpenCreate}
                variant="lime"
                className="h-9 gap-1.5 rounded-[9px] px-3.5 text-sm shadow-2xs"
              >
                <Plus className="h-4 w-4" />
                Add Client
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Filters Toolbar */}
      <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(29,45,34,0.04)] ring-0">
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#647367]" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search clients by name..."
              className="h-9 border-[#d5ded1] bg-[#f7f9f3] pl-9 text-sm text-[#1d2d22] placeholder:text-[#647367] focus-visible:border-[#244530] focus-visible:bg-[#fefffb] focus-visible:ring-[#244530]/15"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(
                  (val as 'all' | 'active' | 'inactive' | 'archived') ?? 'all'
                );
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-36 border-[#e1e6dc] bg-[#fefffb] text-xs font-medium text-slate-700">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
                <SelectItem value="archived">Archived</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={industryFilter}
              onValueChange={(val) => {
                setIndustryFilter(val ?? 'all');
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-44 border-[#e1e6dc] bg-[#fefffb] text-xs font-medium text-slate-700">
                <SelectValue placeholder="All Industries" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Industries</SelectItem>
                {INDUSTRIES.map((industry) => (
                  <SelectItem key={industry} value={industry}>
                    {industry}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClearFilters}
                className="h-9 px-2.5 text-xs text-[#546359] hover:text-[#1d2d22]"
              >
                Reset
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Content Area */}
      {isLoading ? (
        viewMode === 'table' ? (
          <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 ring-0">
            <div className="divide-y divide-[#e1e6dc] p-4">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-4 py-3.5"
                >
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-9 w-9 rounded-lg" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>
                  <Skeleton className="hidden h-4 w-40 md:block" />
                  <Skeleton className="hidden h-5 w-24 rounded-full lg:block" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
              ))}
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Card
                key={idx}
                className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 ring-0"
              >
                <CardContent className="space-y-4 p-5">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-11 w-11 rounded-xl" />
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-2/3" />
                  <div className="flex items-center justify-between pt-2">
                    <Skeleton className="h-6 w-20 rounded-full" />
                    <Skeleton className="h-6 w-16 rounded-full" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : clients.length === 0 ? (
        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 ring-0">
          <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e7f0e3] text-[#244530] ring-1 ring-[#d5ded1]">
              <Building2 className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-[#1d2d22]">
              {hasActiveFilters
                ? 'No clients match your filters'
                : 'No clients added yet'}
            </h3>
            <p className="mt-1.5 max-w-sm text-sm text-[#546359]">
              {hasActiveFilters
                ? 'Try adjusting your search query, status, or industry filter.'
                : 'Add your first client to organize brand assets, social accounts, content calendars, and portal approvals.'}
            </p>
            <div className="mt-5 flex items-center gap-2.5">
              {hasActiveFilters ? (
                <Button
                  variant="outline"
                  onClick={handleClearFilters}
                  className="border-[#d5ded1]"
                >
                  Clear Filters
                </Button>
              ) : (
                isAdmin && (
                  <Button
                    onClick={handleOpenCreate}
                    variant="lime"
                    className="gap-1.5 rounded-[9px]"
                  >
                    <Plus className="h-4 w-4" />
                    Add First Client
                  </Button>
                )
              )}
            </div>
          </CardContent>
        </Card>
      ) : viewMode === 'table' ? (
        <Card className="gap-0 overflow-hidden border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(29,45,34,0.04)] ring-0">
          <Table>
            <TableHeader className="border-b border-[#e1e6dc] bg-[#f7f9f3]">
              <TableRow className="border-[#e1e6dc] hover:bg-transparent">
                <TableHead className="py-3 pl-5 pr-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Client
                </TableHead>
                <TableHead className="px-3 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Category
                </TableHead>
                <TableHead className="px-3 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Email
                </TableHead>
                <TableHead className="px-3 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Phone
                </TableHead>
                <TableHead className="px-3 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Status
                </TableHead>
                <TableHead className="py-3 pl-3 pr-5 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clients.map((client) => {
                const statusInfo =
                  CLIENT_STATUS_STYLES[client.status] ??
                  CLIENT_STATUS_STYLES.active;
                const primaryColor = client.brandColors?.[0] || '#2563EB';

                return (
                  <TableRow
                    key={client._id}
                    className="border-[#e1e6dc] transition-colors hover:bg-[#f7f9f3]/80"
                  >
                    <TableCell className="max-w-[220px] py-3.5 pl-5 pr-3">
                      <TooltipProvider delay={200}>
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <Link
                                href={`/clients/${client._id}`}
                                className="group flex items-center gap-3"
                              >
                                <ClientLogo
                                  logo={client.logo}
                                  name={client.companyName || client.name}
                                  color={primaryColor}
                                  sizeClassName="h-9 w-9 shrink-0 rounded-lg"
                                  textClassName="text-xs"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-[#1d2d22] group-hover:text-[#244530]">
                                    {client.name}
                                  </p>
                                  <p className="truncate text-xs text-[#546359]">
                                    {client.companyName || 'null'}
                                  </p>
                                </div>
                              </Link>
                            }
                          />
                          <TooltipContent
                            side="top"
                            sideOffset={4}
                            className="rounded-md bg-[#1d2d22] px-2.5 py-1 text-[11px] font-medium text-white shadow-md"
                          >
                            {client.name}
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </TableCell>

                    <TableCell className="px-3 py-3.5">
                      {client.industry ? (
                        <Badge
                          variant="outline"
                          className="whitespace-nowrap rounded-md border-[#d5ded1] bg-[#f7f9f3] text-[11px] font-medium text-[#1d2d22]"
                        >
                          {client.industry}
                        </Badge>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </TableCell>

                    <TableCell className="max-w-[220px] px-3 py-3.5 text-xs text-slate-700">
                      {client.email ? (
                        <span className="block truncate font-medium">
                          {client.email}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </TableCell>

                    <TableCell className="whitespace-nowrap px-3 py-3.5 text-xs font-medium text-slate-700 tabular-nums">
                      {client.phone ? (
                        <span>{client.phone}</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </TableCell>

                    <TableCell className="px-3 py-3.5">
                      <Badge
                        variant="outline"
                        className={cn(
                          'gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                          statusInfo.badge
                        )}
                      >
                        <span
                          className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            statusInfo.dot
                          )}
                        />
                        {statusInfo.label}
                      </Badge>
                    </TableCell>

                    <TableCell className="py-3.5 pl-3 pr-5 text-right">
                      {renderClientActions(client)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {clients.map((client) => {
            const statusInfo =
              CLIENT_STATUS_STYLES[client.status] ??
              CLIENT_STATUS_STYLES.active;
            const assigned = resolveAssignedMembers(
              client.assignedMembers,
              teamMembers
            );
            const primaryColor = client.brandColors?.[0] || '#244530';

            return (
              <Card
                key={client._id}
                className="group gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(29,45,34,0.04)] ring-0 transition-all duration-200 hover:border-[#244530]/35 hover:shadow-md"
              >
                <CardContent className="flex h-full flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        href={`/clients/${client._id}`}
                        className="flex min-w-0 items-center gap-3"
                      >
                        <ClientLogo
                          logo={client.logo}
                          name={client.companyName || client.name}
                          color={primaryColor}
                          sizeClassName="h-11 w-11 rounded-xl"
                          textClassName="text-sm"
                        />
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-[#1d2d22] group-hover:text-[#244530]">
                            {client.name}
                          </h3>
                          <p className="truncate text-xs text-[#546359]">
                            {client.companyName || 'null'}
                          </p>
                        </div>
                      </Link>
                      {renderClientActions(client)}
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3 text-xs">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          TG
                        </p>
                        <p className="mt-0.5 font-medium text-slate-700">
                          {client.tg || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          SMM / SME
                        </p>
                        <p className="mt-0.5 truncate font-medium text-slate-700">
                          {client.smmLead || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Designer
                        </p>
                        <p className="mt-0.5 truncate font-medium text-slate-700">
                          {client.designer || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Video Editor
                        </p>
                        <p className="mt-0.5 truncate font-medium text-slate-700">
                          {client.videoEditor || '—'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {client.industry && (
                        <Badge
                          variant="outline"
                          className="rounded-md border-[#d5ded1] bg-[#f7f9f3] text-[11px] font-medium text-[#1d2d22]"
                        >
                          {client.industry}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-end border-t border-[#e1e6dc] pt-3">
                    <Badge
                      variant="outline"
                      className={cn(
                        'gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium',
                        statusInfo.badge
                      )}
                    >
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          statusInfo.dot
                        )}
                      />
                      {statusInfo.label}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination Summary */}
      {!isLoading && clients.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-[#e1e6dc] bg-[#fefffb] px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-xs text-[#546359] tabular-nums">
              Showing{' '}
              <span className="font-semibold text-[#1d2d22]">
                {(page - 1) * numericLimit + 1}–{(page - 1) * numericLimit + clients.length}
              </span>{' '}
              of <span className="font-semibold text-[#1d2d22]">{totalCount}</span> clients
            </p>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-[#546359]">Show</span>
              <Select
                value={pageSize}
                onValueChange={(val) => {
                  setPageSize(val ?? String(DEFAULT_CLIENT_LIMIT));
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-7 w-[76px] border-[#e1e6dc] bg-[#fefffb] text-xs font-medium text-slate-700">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="20">20</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                  <SelectItem value="all">All</SelectItem>
                </SelectContent>
              </Select>
              <span className="text-xs text-[#546359]">entries</span>
            </div>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 gap-1 border-[#e1e6dc] text-xs"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </Button>
              <span className="text-xs font-medium text-[#546359] tabular-nums">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-8 gap-1 border-[#e1e6dc] text-xs"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Dialogs */}
      <CsvImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Import Clients from CSV"
        description="Upload a CSV file with your clients. Existing clients (by email or name/company) are automatically skipped or merged without duplicates."
        sampleFileName="clients-sample.csv"
        sampleHeaders={['Customers', 'Company Name', 'Email', 'Mobile']}
        sampleRows={[
          ['Mr Yogesh Gupta', 'RSB WELLNESS', 'yogesh@example.com', '+91 9876543210'],
          ['Ms. Ananya Sharma', 'Lumina Studio', '', ''],
        ]}
        onImport={async (rows) => {
          const res = await clientsApi.bulkImport(rows);
          return res?.data ?? res;
        }}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['clients'] });
        }}
      />

      <ClientFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        client={editingClient}
      />

      {inviteTarget && (
        <InviteClientDialog
          open={inviteOpen}
          onOpenChange={setInviteOpen}
          clientId={inviteTarget._id}
          clientName={inviteTarget.companyName || inviteTarget.name}
          defaultEmail={inviteTarget.email}
        />
      )}

      <AlertDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) setArchiveTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive Client Workspace?</AlertDialogTitle>
            <AlertDialogDescription>
              This will deactivate and archive{' '}
              <strong className="font-semibold text-[#1d2d22]">
                {archiveTarget?.companyName || archiveTarget?.name}
              </strong>
              . Existing posts and history are preserved, but the workspace will
              be hidden from active client lists.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archiveMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={archiveMutation.isPending}
              onClick={() => {
                if (archiveTarget) {
                  archiveMutation.mutate(archiveTarget._id);
                }
              }}
            >
              {archiveMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Archive Client
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(permanentDeleteTarget)}
        onOpenChange={(open) => {
          if (!open) setPermanentDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Client Permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete{' '}
              <strong className="font-semibold text-[#1d2d22]">
                {permanentDeleteTarget?.companyName || permanentDeleteTarget?.name}
              </strong>{' '}
              along with its posts, approvals, and social accounts. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={permanentDeleteMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={permanentDeleteMutation.isPending}
              onClick={() => {
                if (permanentDeleteTarget) {
                  permanentDeleteMutation.mutate(permanentDeleteTarget._id);
                }
              }}
            >
              {permanentDeleteMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Delete Permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
