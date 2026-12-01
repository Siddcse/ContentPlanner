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
  Search,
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ClientFormDialog } from '@/components/clients/ClientFormDialog';
import { InviteClientDialog } from '@/components/clients/InviteClientDialog';
import {
  CLIENT_STATUS_STYLES,
  type ClientWithPopulatedMembers,
  PLATFORM_LABEL_MAP,
  PLATFORM_PILL_STYLES,
  extractErrorMessage,
  getInitials,
  resolveAssignedMembers,
} from '@/components/clients/clientHelpers';

const PAGE_LIMIT = 9;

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
  const isAdmin = user?.role === 'agency_admin';

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>(
    'all'
  );
  const [industryFilter, setIndustryFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingClient, setEditingClient] =
    useState<ClientWithPopulatedMembers | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteTarget, setInviteTarget] =
    useState<ClientWithPopulatedMembers | null>(null);

  const [archiveTarget, setArchiveTarget] =
    useState<ClientWithPopulatedMembers | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const queryParams: Record<string, unknown> = {
    page,
    limit: PAGE_LIMIT,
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
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_LIMIT));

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

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    statusFilter !== 'all' ||
    industryFilter !== 'all';

  const handleOpenCreate = () => {
    setEditingClient(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (client: ClientWithPopulatedMembers) => {
    setEditingClient(client);
    setFormOpen(true);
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
    setPage(1);
  };

  const renderClientActions = (client: ClientWithPopulatedMembers) => (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label={`Actions for ${client.name}`}
          />
        }
      >
        <MoreHorizontal className="h-4 w-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={() => router.push(`/clients/${client._id}`)}>
          <Eye className="h-4 w-4 text-slate-500" />
          View Workspace
        </DropdownMenuItem>
        {isAdmin && (
          <>
            <DropdownMenuItem onClick={() => handleOpenEdit(client)}>
              <Pencil className="h-4 w-4 text-slate-500" />
              Edit Client
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleOpenInvite(client)}>
              <UserPlus className="h-4 w-4 text-blue-600" />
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
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Clients
            </h1>
            <Badge
              variant="outline"
              className="rounded-full border-blue-200/80 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 tabular-nums"
            >
              {totalCount}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Manage client workspaces, brand profiles, connected platforms, and
            portal access.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                viewMode === 'table'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:text-slate-900'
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
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:text-slate-900'
              )}
              aria-label="Cards view"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Cards
            </button>
          </div>

          {isAdmin && (
            <Button
              onClick={handleOpenCreate}
              className="h-9 gap-1.5 bg-blue-600 px-3.5 text-sm font-medium text-white shadow-xs hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Add Client
            </Button>
          )}
        </div>
      </div>

      {/* Filters Toolbar */}
      <Card className="gap-0 border border-slate-200/80 bg-white py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search clients by name..."
              className="h-9 border-slate-200 bg-slate-50/50 pl-9 text-sm focus-visible:border-blue-500 focus-visible:bg-white focus-visible:ring-blue-500/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(
                  (val as 'all' | 'active' | 'inactive') ?? 'all'
                );
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-36 border-slate-200 bg-white text-xs font-medium text-slate-700">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={industryFilter}
              onValueChange={(val) => {
                setIndustryFilter(val ?? 'all');
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-44 border-slate-200 bg-white text-xs font-medium text-slate-700">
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
                className="h-9 px-2.5 text-xs text-slate-600 hover:text-slate-900"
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
          <Card className="gap-0 border border-slate-200/80 bg-white py-0 ring-0">
            <div className="divide-y divide-slate-100 p-4">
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
                className="gap-0 border border-slate-200/80 bg-white py-0 ring-0"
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
        <Card className="gap-0 border border-slate-200/80 bg-white py-0 ring-0">
          <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
              <Building2 className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900">
              {hasActiveFilters
                ? 'No clients match your filters'
                : 'No clients added yet'}
            </h3>
            <p className="mt-1.5 max-w-sm text-sm text-slate-500">
              {hasActiveFilters
                ? 'Try adjusting your search query, status, or industry filter.'
                : 'Add your first client to organize brand assets, social accounts, content calendars, and portal approvals.'}
            </p>
            <div className="mt-5 flex items-center gap-2.5">
              {hasActiveFilters ? (
                <Button
                  variant="outline"
                  onClick={handleClearFilters}
                  className="border-slate-200"
                >
                  Clear Filters
                </Button>
              ) : (
                isAdmin && (
                  <Button
                    onClick={handleOpenCreate}
                    className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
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
        <Card className="gap-0 overflow-hidden border border-slate-200/80 bg-white py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
          <Table>
            <TableHeader className="bg-slate-50/80">
              <TableRow className="border-slate-200/80 hover:bg-transparent">
                <TableHead className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Client
                </TableHead>
                <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Contact
                </TableHead>
                <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Industry
                </TableHead>
                <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Team
                </TableHead>
                <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Platforms
                </TableHead>
                <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Status
                </TableHead>
                <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Created
                </TableHead>
                <TableHead className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clients.map((client) => {
                const statusInfo =
                  CLIENT_STATUS_STYLES[client.status] ??
                  CLIENT_STATUS_STYLES.active;
                const assigned = resolveAssignedMembers(
                  client.assignedMembers,
                  teamMembers
                );
                const primaryColor = client.brandColors?.[0] || '#2563EB';

                return (
                  <TableRow
                    key={client._id}
                    className="border-slate-100 hover:bg-slate-50/70"
                  >
                    <TableCell className="px-5 py-3.5">
                      <Link
                        href={`/clients/${client._id}`}
                        className="group flex items-center gap-3"
                      >
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white shadow-2xs"
                          style={{ backgroundColor: primaryColor }}
                        >
                          {getInitials(client.companyName || client.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900 group-hover:text-blue-600">
                            {client.name}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {client.companyName || 'Independent Brand'}
                          </p>
                        </div>
                      </Link>
                    </TableCell>

                    <TableCell className="px-4 py-3.5">
                      <div className="space-y-0.5 text-xs">
                        <p className="flex items-center gap-1.5 text-slate-700">
                          <Mail className="h-3 w-3 text-slate-400" />
                          <span className="max-w-[180px] truncate">
                            {client.email}
                          </span>
                        </p>
                        {client.phone && (
                          <p className="flex items-center gap-1.5 text-slate-500 tabular-nums">
                            <Phone className="h-3 w-3 text-slate-400" />
                            <span>{client.phone}</span>
                          </p>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="px-4 py-3.5">
                      {client.industry ? (
                        <Badge
                          variant="outline"
                          className="rounded-md border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700"
                        >
                          {client.industry}
                        </Badge>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </TableCell>

                    <TableCell className="px-4 py-3.5">
                      {assigned.length === 0 ? (
                        <span className="text-xs text-slate-400">Unassigned</span>
                      ) : (
                        <AvatarGroup>
                          {assigned.slice(0, 3).map((member) => (
                            <Avatar
                              key={member._id}
                              size="sm"
                              title={member.name}
                            >
                              <AvatarImage
                                src={member.avatar}
                                alt={member.name}
                              />
                              <AvatarFallback className="bg-blue-100 text-[10px] font-semibold text-blue-700">
                                {getInitials(member.name)}
                              </AvatarFallback>
                            </Avatar>
                          ))}
                          {assigned.length > 3 && (
                            <AvatarGroupCount className="size-6 bg-slate-100 text-[10px] font-semibold text-slate-600">
                              +{assigned.length - 3}
                            </AvatarGroupCount>
                          )}
                        </AvatarGroup>
                      )}
                    </TableCell>

                    <TableCell className="px-4 py-3.5">
                      {client.socialPlatforms &&
                      client.socialPlatforms.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {client.socialPlatforms.slice(0, 2).map((platform) => (
                            <span
                              key={platform}
                              className={cn(
                                'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium',
                                PLATFORM_PILL_STYLES[platform] ??
                                  'border-slate-200 bg-slate-50 text-slate-700'
                              )}
                            >
                              {PLATFORM_LABEL_MAP[platform] ?? platform}
                            </span>
                          ))}
                          {client.socialPlatforms.length > 2 && (
                            <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                              +{client.socialPlatforms.length - 2}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">None</span>
                      )}
                    </TableCell>

                    <TableCell className="px-4 py-3.5">
                      <Badge
                        variant="outline"
                        className={cn(
                          'gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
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

                    <TableCell className="px-4 py-3.5 text-xs text-slate-500 tabular-nums">
                      {formatDateSafe(client.createdAt)}
                    </TableCell>

                    <TableCell className="px-5 py-3.5 text-right">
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
            const primaryColor = client.brandColors?.[0] || '#2563EB';

            return (
              <Card
                key={client._id}
                className="group gap-0 border border-slate-200/80 bg-white py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0 transition-all duration-200 hover:border-slate-300/80 hover:shadow-md"
              >
                <CardContent className="flex h-full flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        href={`/clients/${client._id}`}
                        className="flex min-w-0 items-center gap-3"
                      >
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white shadow-xs"
                          style={{ backgroundColor: primaryColor }}
                        >
                          {getInitials(client.companyName || client.name)}
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-slate-900 group-hover:text-blue-600">
                            {client.name}
                          </h3>
                          <p className="truncate text-xs text-slate-500">
                            {client.companyName || 'Independent Brand'}
                          </p>
                        </div>
                      </Link>
                      {renderClientActions(client)}
                    </div>

                    <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                      <p className="flex items-center gap-2 truncate">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{client.email}</span>
                      </p>
                      {client.phone && (
                        <p className="flex items-center gap-2 tabular-nums">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>{client.phone}</span>
                        </p>
                      )}
                      {client.website && (
                        <a
                          href={client.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-blue-600 hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span className="truncate">
                            {client.website.replace(/^https?:\/\//, '')}
                          </span>
                        </a>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-1.5">
                      {client.industry && (
                        <Badge
                          variant="outline"
                          className="rounded-md border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700"
                        >
                          {client.industry}
                        </Badge>
                      )}
                      {client.socialPlatforms?.slice(0, 3).map((platform) => (
                        <span
                          key={platform}
                          className={cn(
                            'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium',
                            PLATFORM_PILL_STYLES[platform] ??
                              'border-slate-200 bg-slate-50 text-slate-700'
                          )}
                        >
                          {PLATFORM_LABEL_MAP[platform] ?? platform}
                        </span>
                      ))}
                      {client.socialPlatforms &&
                        client.socialPlatforms.length > 3 && (
                          <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                            +{client.socialPlatforms.length - 3}
                          </span>
                        )}
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5">
                    <div className="flex items-center gap-2">
                      {assigned.length === 0 ? (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <Users className="h-3.5 w-3.5" />
                          Unassigned
                        </span>
                      ) : (
                        <AvatarGroup>
                          {assigned.slice(0, 3).map((member) => (
                            <Avatar
                              key={member._id}
                              size="sm"
                              title={member.name}
                            >
                              <AvatarImage
                                src={member.avatar}
                                alt={member.name}
                              />
                              <AvatarFallback className="bg-blue-100 text-[10px] font-semibold text-blue-700">
                                {getInitials(member.name)}
                              </AvatarFallback>
                            </Avatar>
                          ))}
                          {assigned.length > 3 && (
                            <AvatarGroupCount className="size-6 bg-slate-100 text-[10px] font-semibold text-slate-600">
                              +{assigned.length - 3}
                            </AvatarGroupCount>
                          )}
                        </AvatarGroup>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateSafe(client.createdAt)}
                      </span>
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
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {!isLoading && totalCount > PAGE_LIMIT && (
        <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 sm:flex-row">
          <p className="text-xs text-slate-500 tabular-nums">
            Showing{' '}
            <span className="font-semibold text-slate-700">
              {(page - 1) * PAGE_LIMIT + 1}
            </span>{' '}
            to{' '}
            <span className="font-semibold text-slate-700">
              {Math.min(page * PAGE_LIMIT, totalCount)}
            </span>{' '}
            of <span className="font-semibold text-slate-700">{totalCount}</span>{' '}
            clients
          </p>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-8 gap-1 border-slate-200 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </Button>
            <span className="px-2 text-xs font-medium text-slate-600 tabular-nums">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-8 gap-1 border-slate-200 text-xs"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* Dialogs */}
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
              <strong className="font-semibold text-slate-900">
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
    </div>
  );
}
