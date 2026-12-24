'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CalendarDays,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Mail,
  Palette,
  Pencil,
  Phone,
  Plus,
  Share2,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { clientsApi, postsApi, socialAccountsApi, teamApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import type { Post, SocialAccount, User } from '@/types';
import { POST_STATUSES, STATUS_COLORS } from '@/utils/constants';
import { cn } from '@/utils/cn';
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { resolveAvatarUrl } from '@/lib/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ClientFormDialog } from '@/components/clients/ClientFormDialog';
import { ClientLogo } from '@/components/clients/ClientLogo';
import { InviteClientDialog } from '@/components/clients/InviteClientDialog';
import { SocialAccountDialog } from '@/components/clients/SocialAccountDialog';
import {
  CLIENT_STATUS_STYLES,
  type ClientWithPopulatedMembers,
  PLATFORM_LABEL_MAP,
  PLATFORM_PILL_STYLES,
  extractErrorMessage,
  getInitials,
  resolveAssignedMembers,
} from '@/components/clients/clientHelpers';

const POST_STATUS_LABELS: Record<string, string> = Object.fromEntries(
  POST_STATUSES.map((s) => [s.value, s.label])
);

function formatDateSafe(dateStr?: string): string {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return dateStr;
  }
}

export default function ClientWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const isAdmin =
    user?.role === 'super_admin' ||
    user?.role === 'agency_admin' ||
    user?.role === 'manager';
  const canManageClientLogo = isAdmin || user?.role === 'manager';

  const [editOpen, setEditOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [socialDialogOpen, setSocialDialogOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<SocialAccount | null>(
    null
  );
  const [deleteAccountTarget, setDeleteAccountTarget] =
    useState<SocialAccount | null>(null);

  const {
    data: clientResponse,
    isLoading: isClientLoading,
    isError: isClientError,
  } = useQuery({
    queryKey: ['client', id],
    queryFn: () => clientsApi.getClient(id),
    enabled: Boolean(id),
  });

  const { data: teamResponse } = useQuery({
    queryKey: ['team'],
    queryFn: () => teamApi.getTeam(),
  });

  const { data: socialResponse, isLoading: isSocialLoading } = useQuery({
    queryKey: ['social-accounts', id],
    queryFn: () => socialAccountsApi.getAccounts(id),
    enabled: Boolean(id),
  });

  const { data: postsResponse, isLoading: isPostsLoading } = useQuery({
    queryKey: ['client-posts', id],
    queryFn: () => postsApi.getPosts({ clientId: id, limit: 10 }),
    enabled: Boolean(id),
  });

  const deleteAccountMutation = useMutation({
    mutationFn: (accountId: string) =>
      socialAccountsApi.deleteAccount(accountId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['social-accounts', id],
      });
      toast.success('Social account removed');
      setDeleteAccountTarget(null);
    },
    onError: (err) => {
      toast.error(extractErrorMessage(err, 'Failed to remove social account'));
    },
  });

  const client: ClientWithPopulatedMembers | undefined = clientResponse?.data;
  const teamMembers: User[] = Array.isArray(teamResponse?.data)
    ? teamResponse.data
    : Array.isArray(teamResponse)
      ? teamResponse
      : [];
  const socialAccounts: SocialAccount[] = Array.isArray(socialResponse?.data)
    ? socialResponse.data
    : [];
  const recentPosts: Post[] = Array.isArray(postsResponse?.data)
    ? postsResponse.data
    : [];

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canManageClientLogo) return;
    setUploadingLogo(true);
    try {
      await clientsApi.uploadLogo(id, file);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['client', id] }),
        queryClient.invalidateQueries({ queryKey: ['clients'] }),
        queryClient.invalidateQueries({ queryKey: ['work'] }),
        queryClient.invalidateQueries({ queryKey: ['posts'] }),
      ]);
      toast.success('Client logo uploaded');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to upload client logo'));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleLogoRemove = async () => {
    if (!canManageClientLogo) return;
    setUploadingLogo(true);
    try {
      await clientsApi.deleteLogo(id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['client', id] }),
        queryClient.invalidateQueries({ queryKey: ['clients'] }),
        queryClient.invalidateQueries({ queryKey: ['work'] }),
        queryClient.invalidateQueries({ queryKey: ['posts'] }),
      ]);
      toast.success('Client logo removed');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to remove client logo'));
    } finally {
      setUploadingLogo(false);
    }
  };

  if (isClientLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-5 w-36" />
        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 ring-0">
          <CardContent className="p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <Skeleton className="h-16 w-16 rounded-2xl" />
                <div className="space-y-2">
                  <Skeleton className="h-6 w-48" />
                  <Skeleton className="h-4 w-36" />
                </div>
              </div>
              <div className="flex gap-2">
                <Skeleton className="h-9 w-28 rounded-lg" />
                <Skeleton className="h-9 w-36 rounded-lg" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  if (isClientError || !client) {
    return (
      <div className="space-y-4">
        <Link
          href="/clients"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#546359] hover:text-[#1d2d22]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Clients
        </Link>
        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 ring-0">
          <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-[#1d2d22]">
              Client workspace not found
            </h2>
            <p className="mt-1 max-w-sm text-sm text-[#546359]">
              This client may have been archived or you may not have permission
              to access it.
            </p>
            <Link
              href="/clients"
              className="mt-5 inline-flex h-9 items-center rounded-lg bg-[#ddf78c] px-4 text-sm font-medium font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
            >
              Return to Clients
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const primaryColor = client.brandColors?.[0] || '#244530';
  const statusInfo =
    CLIENT_STATUS_STYLES[client.status] ?? CLIENT_STATUS_STYLES.active;
  const assignedMembers = resolveAssignedMembers(
    client.assignedMembers,
    teamMembers
  );

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-[#546359]">
        <Link
          href="/clients"
          className="inline-flex items-center gap-1.5 font-medium text-[#546359] transition-colors hover:text-[#244530]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Clients
        </Link>
        <span>/</span>
        <span className="truncate font-medium text-[#1d2d22]">
          {client.companyName || client.name}
        </span>
      </div>

      {/* Workspace Header Card */}
      <Card className="gap-0 overflow-hidden border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(29,45,34,0.04)]">
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              {canManageClientLogo ? (
                <label
                  className="group relative cursor-pointer"
                  title="Click to upload client logo"
                >
                  <ClientLogo
                    logo={client.logo}
                    name={client.companyName || client.name}
                    color={primaryColor}
                    sizeClassName="h-16 w-16 rounded-2xl transition group-hover:opacity-80"
                    textClassName="text-lg"
                  />
                  <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-slate-900/45 text-white opacity-0 transition group-hover:opacity-100">
                    {uploadingLogo ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleLogoUpload}
                    disabled={uploadingLogo}
                    className="hidden"
                  />
                </label>
              ) : (
                <ClientLogo
                  logo={client.logo}
                  name={client.companyName || client.name}
                  color={primaryColor}
                  sizeClassName="h-16 w-16 rounded-2xl"
                  textClassName="text-lg"
                />
              )}

              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
                    {client.companyName || client.name}
                  </h1>
                  <Badge
                    variant="outline"
                    className={cn(
                      'gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                      statusInfo.badge
                    )}
                  >
                    <span
                      className={cn('h-1.5 w-1.5 rounded-full', statusInfo.dot)}
                    />
                    {statusInfo.label}
                  </Badge>
                  {client.industry && (
                    <Badge
                      variant="outline"
                      className="rounded-md border-[#e1e6dc] bg-[#f7f9f3] text-xs font-medium text-slate-700"
                    >
                      {client.industry}
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#546359]">
                  <span className="font-medium text-slate-700">
                    Contact: {client.name}
                  </span>
                  {client.website && (
                    <a
                      href={client.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#244530] hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      {client.website.replace(/^https?:\/\//, '')}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {client.brandColors && client.brandColors.length > 0 && (
                    <div className="inline-flex items-center gap-1.5">
                      <span className="text-slate-400">Palette:</span>
                      <div className="flex items-center gap-1">
                        {client.brandColors.map((hex) => (
                          <span
                            key={hex}
                            title={hex}
                            className="h-4 w-4 rounded-full border border-[#e1e6dc] shadow-2xs"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canManageClientLogo && (
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#e1e6dc] bg-[#fefffb] px-3 text-xs font-medium text-[#1d2d22] shadow-2xs transition hover:bg-[#f7f9f3]">
                  {uploadingLogo ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#244530]" />
                  ) : (
                    <Upload className="h-3.5 w-3.5 text-[#244530]" />
                  )}
                  {uploadingLogo ? 'Uploading...' : 'Upload Logo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleLogoUpload}
                    disabled={uploadingLogo}
                    className="hidden"
                  />
                </label>
              )}
              {canManageClientLogo && client.logo && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleLogoRemove}
                  disabled={uploadingLogo}
                  className="h-9 gap-1.5 border-rose-200 bg-[#fefffb] text-xs text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </Button>
              )}
              {isAdmin && (
                <>
                  <Link href={`/clients/${client.publicId || client._id}/edit`}>
                    <Button
                      variant="outline"
                      className="h-9 gap-1.5 border-[#e1e6dc] bg-[#fefffb] text-xs font-medium text-[#1d2d22] hover:bg-[#f7f9f3]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Client
                    </Button>
                  </Link>
                  <Button
                    variant="outline"
                    onClick={() => setInviteOpen(true)}
                    className="h-9 gap-1.5 border-[#d5ded1] bg-[#e7f0e3] text-xs font-semibold text-[#244530] hover:bg-[#d8e8d2]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Invite Client User
                  </Button>
                </>
              )}
              <Link
                href={`/posts/new?clientId=${client._id}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#ddf78c] px-3.5 text-xs font-semibold text-[#1d2d22] shadow-2xs transition-colors hover:bg-[#d2f074]"
              >
                <Plus className="h-4 w-4" />
                Create Post
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Workspace Tabs */}
      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="h-10 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-1 shadow-2xs">
          <TabsTrigger value="overview" className="rounded-lg px-4 text-xs sm:text-sm">
            Overview &amp; Brand Profile
          </TabsTrigger>
          <TabsTrigger value="social" className="rounded-lg px-4 text-xs sm:text-sm">
            Social Media Accounts
            <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-[#546359] tabular-nums">
              {socialAccounts.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="posts" className="rounded-lg px-4 text-xs sm:text-sm">
            Recent Posts
            <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-[#546359] tabular-nums">
              {recentPosts.length}
            </span>
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Overview & Brand Profile */}
        <TabsContent value="overview" className="mt-0">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
                <CardHeader className="border-b border-[#e1e6dc] px-5 py-3.5">
                  <CardTitle className="text-base font-semibold text-[#1d2d22]">
                    Brand Profile
                  </CardTitle>
                  <CardDescription className="text-xs text-[#546359]">
                    Positioning, brand colors, and target channels for this
                    client workspace
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 p-5">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Description &amp; Notes
                    </h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                      {client.description ||
                        'No brand description added yet. Use Edit Client to document brand voice, target audience, and campaign guidelines.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-5 border-t border-[#e1e6dc] pt-5 sm:grid-cols-2">
                    <div>
                      <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                        <Palette className="h-3.5 w-3.5" />
                        Brand Colors
                      </h4>
                      {client.brandColors && client.brandColors.length > 0 ? (
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {client.brandColors.map((hex) => (
                            <div
                              key={hex}
                              className="inline-flex items-center gap-2 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-1.5"
                            >
                              <span
                                className="h-4 w-4 rounded-full border border-[#e1e6dc]"
                                style={{ backgroundColor: hex }}
                              />
                              <span className="font-mono text-xs font-medium text-slate-700">
                                {hex}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-[#546359]">
                          No brand colors configured.
                        </p>
                      )}
                    </div>

                    <div>
                      <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                        <Share2 className="h-3.5 w-3.5" />
                        Target Platforms
                      </h4>
                      {client.socialPlatforms &&
                      client.socialPlatforms.length > 0 ? (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {client.socialPlatforms.map((platform) => (
                            <span
                              key={platform}
                              className={cn(
                                'inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-medium',
                                PLATFORM_PILL_STYLES[platform] ??
                                  'border-[#e1e6dc] bg-[#f7f9f3] text-slate-700'
                              )}
                            >
                              {PLATFORM_LABEL_MAP[platform] ?? platform}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-[#546359]">
                          No platforms selected yet.
                        </p>
                      )}
                    </div>
                  </div>

                  {(() => {
                    const addedByObj =
                      client.addedBy && typeof client.addedBy === 'object'
                        ? client.addedBy
                        : null;
                    const addedByName = addedByObj?.name || 'System';
                    const isSelfAdded = Boolean(addedByObj?._id && user?._id && addedByObj._id === user._id);
                    const subtitle =
                      addedByObj?.profession ||
                      (addedByObj?.role
                        ? addedByObj.role === 'super_admin'
                          ? 'Super Admin'
                          : addedByObj.role === 'agency_admin'
                            ? 'Agency Admin'
                            : addedByObj.role === 'manager'
                              ? 'Manager'
                              : addedByObj.role
                        : '');
                    const initials = addedByName
                      .split(' ')
                      .filter(Boolean)
                      .map((p) => p[0])
                      .join('')
                      .toUpperCase()
                      .slice(0, 2);

                    return (
                      <div className="border-t border-[#e1e6dc] pt-5">
                        <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                          <UserPlus className="h-3.5 w-3.5" />
                          Added By
                        </h4>
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] px-4 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9 border border-[#d5ded1] shadow-2xs">
                              {addedByObj?.avatar && (
                                <AvatarImage
                                  src={resolveAvatarUrl(addedByObj.avatar)}
                                  alt={addedByName}
                                />
                              )}
                              <AvatarFallback className="bg-[#e7f0e3] text-xs font-semibold text-[#244530]">
                                {initials}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="truncate text-sm font-semibold text-[#1d2d22]">
                                  {addedByName}
                                </p>
                                {isSelfAdded && (
                                  <span className="rounded-full border border-[#c8dec0] bg-[#e7f0e3] px-2 py-0.5 text-[10px] font-semibold text-[#244530]">
                                    You
                                  </span>
                                )}
                              </div>
                              {subtitle && (
                                <p className="text-xs text-[#546359]">{subtitle}</p>
                              )}
                            </div>
                          </div>
                          {client.createdAt && (
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#e1e6dc] bg-[#fefffb] px-2.5 py-1 text-[11px] font-medium text-[#546359] tabular-nums">
                              <CalendarDays className="h-3 w-3 text-[#244530]" />
                              {format(parseISO(client.createdAt), 'dd MMM yyyy')}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>

              <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
                <CardHeader className="border-b border-[#e1e6dc] px-5 py-3.5">
                  <CardTitle className="text-base font-semibold text-[#1d2d22]">
                    Contact Information
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
                  <div className="flex items-start gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] p-3.5">
                    <Mail className="mt-0.5 h-4 w-4 text-[#244530]" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Email
                      </p>
                      <p className="mt-0.5 truncate text-sm font-medium text-slate-800">
                        {client.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] p-3.5">
                    <Phone className="mt-0.5 h-4 w-4 text-[#244530]" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Phone
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-slate-800 tabular-nums">
                        {client.phone || 'Not provided'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] p-3.5">
                    <Globe className="mt-0.5 h-4 w-4 text-[#244530]" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Website
                      </p>
                      {client.website ? (
                        <a
                          href={client.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-0.5 block truncate text-sm font-medium text-[#244530] hover:underline"
                        >
                          {client.website}
                        </a>
                      ) : (
                        <p className="mt-0.5 text-sm text-[#546359]">
                          Not provided
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] p-3.5">
                    <CalendarClock className="mt-0.5 h-4 w-4 text-[#244530]" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Onboarded
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-slate-800 tabular-nums">
                        {formatDateSafe(client.createdAt)}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Assigned Team Members */}
            <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
              <CardHeader className="flex flex-row items-center justify-between border-b border-[#e1e6dc] px-6 py-4">
                <div>
                  <CardTitle className="text-base font-semibold text-[#1d2d22]">
                    Assigned Team
                  </CardTitle>
                  <CardDescription className="text-xs text-[#546359]">
                    Agency members with workspace access
                  </CardDescription>
                </div>
                <Badge
                  variant="outline"
                  className="rounded-full border-[#e1e6dc] bg-[#f7f9f3] text-xs font-semibold text-slate-700 tabular-nums"
                >
                  {assignedMembers.length}
                </Badge>
              </CardHeader>
              <CardContent className="p-0">
                {assignedMembers.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-[#546359]">
                      <Users className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-sm font-medium text-slate-800">
                      No team members assigned
                    </p>
                    <p className="mt-1 text-xs text-[#546359]">
                      Assign agency team members to collaborate on this client.
                    </p>
                    {isAdmin && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditOpen(true)}
                        className="mt-4 border-[#e1e6dc] text-xs"
                      >
                        Assign Members
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-[#e1e6dc]">
                    {assignedMembers.map((member) => (
                      <div
                        key={member._id}
                        className="flex items-center gap-3 px-6 py-3.5"
                      >
                        <Avatar>
                          <AvatarImage
                            src={resolveAvatarUrl(member.avatar)}
                            alt={member.name}
                          />
                          <AvatarFallback className="bg-[#e7f0e3] text-xs font-semibold text-[#244530]">
                            {getInitials(member.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-[#1d2d22]">
                            {member.name}
                          </p>
                          <p className="truncate text-xs text-[#546359]">
                            {member.email || 'Agency Team'}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className="shrink-0 rounded-full border-[#d5ded1] bg-[#f7f9f3] text-[11px] font-medium text-[#244530]"
                        >
                          {(member as User).profession ||
                            (member.role === 'super_admin'
                              ? 'Super Admin'
                              : member.role === 'agency_admin'
                                ? 'Admin'
                                : member.role === 'manager'
                                  ? 'Manager (SMM)'
                                  : member.role === 'editor_designer'
                                    ? 'Editor / Designer'
                                    : 'Team Member')}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 2: Social Media Accounts (Module 4) */}
        <TabsContent value="social" className="mt-0">
          <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
            <CardHeader className="flex flex-col gap-3 border-b border-[#e1e6dc] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base font-semibold text-[#1d2d22]">
                  Social Media Accounts
                </CardTitle>
                <CardDescription className="text-xs text-[#546359]">
                  Channel metadata registered for this client. OAuth token
                  integrations are clearly marked as pending.
                </CardDescription>
              </div>
              <Button
                onClick={() => {
                  setEditingAccount(null);
                  setSocialDialogOpen(true);
                }}
                className="h-9 gap-1.5 bg-[#ddf78c] text-xs font-medium font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
              >
                <Plus className="h-4 w-4" />
                Add Social Account
              </Button>
            </CardHeader>

            <CardContent className="p-5">
              {isSocialLoading ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} className="h-32 rounded-xl" />
                  ))}
                </div>
              ) : socialAccounts.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] px-6 py-12 text-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e7f0e3] text-[#244530] ring-1 ring-[#d5ded1]">
                    <Share2 className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-[#1d2d22]">
                    No social accounts registered
                  </h3>
                  <p className="mt-1 max-w-sm text-xs text-[#546359]">
                    Add Instagram, Facebook, LinkedIn, X/Twitter, Pinterest, or
                    YouTube metadata for this client workspace.
                  </p>
                  <Button
                    onClick={() => {
                      setEditingAccount(null);
                      setSocialDialogOpen(true);
                    }}
                    className="mt-4 h-8 gap-1.5 bg-[#ddf78c] text-xs font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Social Account
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {socialAccounts.map((account) => (
                    <div
                      key={account._id}
                      className="flex flex-col justify-between rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-4 shadow-2xs transition-colors hover:border-[#e1e6dc]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={cn(
                              'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold',
                              PLATFORM_PILL_STYLES[account.platform] ??
                                'border-[#e1e6dc] bg-[#f7f9f3] text-slate-700'
                            )}
                          >
                            {PLATFORM_LABEL_MAP[account.platform] ??
                              account.platform}
                          </span>

                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => {
                                setEditingAccount(account);
                                setSocialDialogOpen(true);
                              }}
                              aria-label={`Edit ${account.accountName}`}
                              className="text-[#546359] hover:text-[#1d2d22]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => setDeleteAccountTarget(account)}
                              aria-label={`Delete ${account.accountName}`}
                              className="text-[#546359] hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>

                        <div className="mt-3 flex items-center gap-3">
                          <Avatar>
                            <AvatarImage
                              src={account.profileImage}
                              alt={account.accountName}
                            />
                            <AvatarFallback className="bg-slate-100 text-xs font-semibold text-slate-700">
                              {getInitials(account.accountName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#1d2d22]">
                              {account.accountName}
                            </p>
                            <p className="truncate text-xs text-[#546359]">
                              {account.username
                                ? account.username.startsWith('@')
                                  ? account.username
                                  : `@${account.username}`
                                : 'No username set'}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-[#e1e6dc] pt-3">
                        <Badge
                          variant="outline"
                          className="rounded-full border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800"
                        >
                          Manual Metadata (OAuth Pending)
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Recent Posts */}
        <TabsContent value="posts" className="mt-0">
          <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
            <CardHeader className="flex flex-col gap-3 border-b border-[#e1e6dc] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base font-semibold text-[#1d2d22]">
                  Recent Posts
                </CardTitle>
                <CardDescription className="text-xs text-[#546359]">
                  Latest content created for {client.companyName || client.name}
                </CardDescription>
              </div>
              <Link
                href={`/posts/new?clientId=${client._id}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#ddf78c] px-3.5 text-xs font-medium font-semibold text-[#1d2d22] shadow-xs transition-colors hover:bg-[#d2f074]"
              >
                <Plus className="h-4 w-4" />
                Create Post for Client
              </Link>
            </CardHeader>

            <CardContent className="p-0">
              {isPostsLoading ? (
                <div className="divide-y divide-[#e1e6dc] px-6 py-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between py-4"
                    >
                      <div className="space-y-2">
                        <Skeleton className="h-4 w-52" />
                        <Skeleton className="h-3 w-36" />
                      </div>
                      <Skeleton className="h-5 w-24 rounded-full" />
                    </div>
                  ))}
                </div>
              ) : recentPosts.length === 0 ? (
                <div className="p-6">
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] px-6 py-12 text-center">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e7f0e3] text-[#244530] ring-1 ring-[#d5ded1]">
                      <FileText className="h-5 w-5" />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-[#1d2d22]">
                      No posts created for this client yet
                    </h3>
                    <p className="mt-1 max-w-sm text-xs text-[#546359]">
                      Draft a multi-platform post, attach creatives, and submit
                      it for client approval.
                    </p>
                    <Link
                      href={`/posts/new?clientId=${client._id}`}
                      className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#ddf78c] px-3.5 text-xs font-medium font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create Post for Client
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-[#e1e6dc]">
                  {recentPosts.map((post) => (
                    <Link
                      key={post._id}
                      href={`/posts/${post._id}`}
                      className="flex flex-col justify-between gap-3 px-6 py-4 transition-colors hover:bg-[#f7f9f3] sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md border border-[#e1e6dc] bg-[#f7f9f3] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#546359]">
                            {post.postType}
                          </span>
                          {post.platforms?.map((platform) => (
                            <span
                              key={platform}
                              className={cn(
                                'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium',
                                PLATFORM_PILL_STYLES[platform] ??
                                  'border-[#e1e6dc] bg-[#f7f9f3] text-slate-700'
                              )}
                            >
                              {PLATFORM_LABEL_MAP[platform] ?? platform}
                            </span>
                          ))}
                        </div>
                        <p className="truncate text-sm font-semibold text-[#1d2d22]">
                          {post.title}
                        </p>
                        <p className="text-xs text-[#546359] tabular-nums">
                          {post.scheduledDate
                            ? `Scheduled: ${formatDateSafe(post.scheduledDate)}${post.scheduledTime ? ` · ${post.scheduledTime}` : ''}`
                            : `Created ${formatDateSafe(post.createdAt)}`}
                        </p>
                      </div>

                      <Badge
                        variant="outline"
                        className={cn(
                          'w-fit shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                          STATUS_COLORS[post.status] ??
                            'border-[#e1e6dc] bg-slate-100 text-slate-700'
                        )}
                      >
                        {POST_STATUS_LABELS[post.status] ?? post.status}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialogs */}
      <ClientFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        client={client}
      />

      <InviteClientDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        clientId={client._id}
        clientName={client.companyName || client.name}
        defaultEmail={client.email}
      />

      <SocialAccountDialog
        open={socialDialogOpen}
        onOpenChange={setSocialDialogOpen}
        clientId={client._id}
        account={editingAccount}
      />

      <AlertDialog
        open={Boolean(deleteAccountTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteAccountTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Social Account?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove{' '}
              <strong className="font-semibold text-[#1d2d22]">
                {deleteAccountTarget?.accountName}
              </strong>{' '}
              from this client workspace? Existing posts will remain intact.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteAccountMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleteAccountMutation.isPending}
              onClick={() => {
                if (deleteAccountTarget) {
                  deleteAccountMutation.mutate(deleteAccountTarget._id);
                }
              }}
            >
              {deleteAccountMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Remove Account
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
