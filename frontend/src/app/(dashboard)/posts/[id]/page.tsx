'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  ChevronRight,
  Clock,
  Eye,
  Loader2,
  Pencil,
  Tag,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { postsApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import type { ApiResponse, Platform, Post, User } from '@/types';
import { canDeletePlans, getRoleLabel } from '@/utils/permissions';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PostForm } from '@/components/posts/PostForm';
import {
  PLATFORM_PILL_STYLES,
  type PopulatedClientRef,
  extractErrorMessage,
  formatDateTimeSafe,
  formatScheduledDateTime,
  getClientDisplayName,
  getPlatformLabel,
  getStatusBadgeClass,
  getStatusDotClass,
  getStatusLabel,
} from '@/components/posts/postHelpers';

type PostDetailResponse = Omit<Post, 'assignedTo' | 'createdBy' | 'clientId'> & {
  clientId?: PopulatedClientRef;
  assignedTo?: string | Pick<User, '_id' | 'name' | 'email'>;
  createdBy?: string | Pick<User, '_id' | 'name' | 'email'>;
};

function getUserName(ref?: string | Pick<User, '_id' | 'name' | 'email'>): string {
  if (!ref) return 'Unassigned';
  if (typeof ref === 'string') return 'Team Member';
  return ref.name || ref.email || 'Team Member';
}

export default function PostDetailPage() {
  const params = useParams<{ id: string }>();
  const postId = params?.id ?? '';
  const router = useRouter();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);
  const canDelete = canDeletePlans(currentUser?.role);

  const [activeTab, setActiveTab] = useState<string>('details');
  const [deleteOpen, setDeleteOpen] = useState(false);

  const postQuery = useQuery<ApiResponse<PostDetailResponse>>({
    queryKey: ['post', postId],
    queryFn: () => postsApi.getPost(postId),
    enabled: Boolean(postId),
  });

  const deletePostMutation = useMutation({
    mutationFn: () => postsApi.deletePost(postId),
    onSuccess: () => {
      toast.success('Content plan deleted');
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      queryClient.invalidateQueries({ queryKey: ['reports'] });
      router.push('/posts');
    },
    onError: (error) => {
      toast.error(extractErrorMessage(error, 'Failed to delete content plan'));
    },
  });

  if (postQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  const post = postQuery.data?.data;

  if (!post) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-8 text-center">
        <h2 className="text-lg font-semibold text-[#1d2d22]">Content plan not found</h2>
        <p className="mt-1 text-sm text-[#546359]">
          This content plan may have been deleted or you do not have access.
        </p>
        <Link
          href="/posts"
          className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-[#ddf78c] px-4 text-sm font-medium font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Content Plans
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs font-medium text-[#546359]"
          >
            <Link href="/posts" className="transition-colors hover:text-[#244530]">
              Content Plans
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="max-w-[260px] truncate text-slate-700">{post.title}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
              {post.title}
            </h1>
            <Badge
              variant="outline"
              className={cn(
                'gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                getStatusBadgeClass(post.status)
              )}
            >
              <span
                className={cn('h-1.5 w-1.5 rounded-full', getStatusDotClass(post.status))}
              />
              {getStatusLabel(post.status)}
            </Badge>
          </div>

          <p className="text-xs text-[#546359]">
            Last updated {formatDateTimeSafe(post.updatedAt || post.createdAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/posts"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e1e6dc] bg-[#fefffb] px-3 text-sm font-medium text-slate-700 hover:bg-[#f7f9f3]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
          {canDelete && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeleteOpen(true)}
              className="h-9 gap-1.5 border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          )}
        </div>
      </div>

      {/* Tabs: Details & Edit */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="details" className="gap-1.5">
            <Eye className="h-3.5 w-3.5" />
            Content Details
          </TabsTrigger>
          <TabsTrigger value="edit" className="gap-1.5">
            <Pencil className="h-3.5 w-3.5" />
            Edit Plan
          </TabsTrigger>
        </TabsList>

        <TabsContent value="details">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="border-[#e1e6dc] shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-8">
              <CardHeader className="border-b border-[#e1e6dc] pb-4">
                <CardTitle className="text-base font-semibold text-[#1d2d22]">
                  Topic &amp; Notes
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5 pt-5">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Description / Topic
                  </h3>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {post.description?.trim() || 'No description provided.'}
                  </p>
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Social Media Platforms
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(post.platforms ?? []).map((platform) => (
                      <Badge
                        key={platform}
                        variant="outline"
                        className={cn(
                          'rounded-md px-2.5 py-1 text-xs font-medium',
                          PLATFORM_PILL_STYLES[platform as Platform] ??
                            'border-[#e1e6dc] bg-[#f7f9f3] text-slate-700'
                        )}
                      >
                        {getPlatformLabel(platform)}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Additional Notes
                  </h3>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {post.notes?.trim() || 'No additional notes.'}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border-[#e1e6dc] shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-4">
              <CardHeader className="border-b border-[#e1e6dc] pb-4">
                <CardTitle className="text-base font-semibold text-[#1d2d22]">
                  Schedule &amp; Metadata
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-5 text-sm">
                <div className="flex items-start gap-3">
                  <Building2 className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <p className="text-xs font-medium text-[#546359]">Client</p>
                    <p className="font-medium text-[#1d2d22]">
                      {post.clientId
                        ? getClientDisplayName(post.clientId)
                        : 'Internal / General'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <CalendarClock className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <p className="text-xs font-medium text-[#546359]">Planned Publish Date</p>
                    <p className="font-medium text-[#1d2d22]">
                      {formatScheduledDateTime(post.scheduledDate, post.scheduledTime)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Tag className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <p className="text-xs font-medium text-[#546359]">Content Category</p>
                    <p className="font-medium text-[#1d2d22]">{post.category || 'General'}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <UserIcon className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <p className="text-xs font-medium text-[#546359]">Assigned Team Member</p>
                    <p className="font-medium text-[#1d2d22]">
                      {getUserName(post.assignedTo)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <UserIcon className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <p className="text-xs font-medium text-[#546359]">Assigned By</p>
                    <p className="font-medium text-[#1d2d22]">
                      {getUserName(post.assignedBy || post.createdBy)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {Array.isArray(post.activityLog) && post.activityLog.length > 0 && (
              <Card className="gap-0 border-[#e1e6dc] py-0 lg:col-span-3">
                <CardHeader className="border-b border-[#e1e6dc] px-5 py-3.5">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Clock className="h-4 w-4 text-[#546359]" />
                    Activity History
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4">
                  <div className="space-y-2.5">
                    {[...post.activityLog]
                      .reverse()
                      .slice(0, 15)
                      .map((entry, idx) => (
                        <div
                          key={entry._id || idx}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] px-3 py-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-800">
                              {entry.actorName || 'System'}
                            </span>
                            {entry.actorRole && (
                              <Badge variant="outline" className="text-[10px]">
                                {getRoleLabel(entry.actorRole)}
                              </Badge>
                            )}
                            <span className="text-[#546359]">
                              {entry.details || entry.action}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {formatDateTimeSafe(entry.createdAt)}
                          </span>
                        </div>
                      ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="edit">
          <PostForm initialData={post as unknown as Post} />
        </TabsContent>
      </Tabs>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Content Plan</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete &ldquo;{post.title}&rdquo;? This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletePostMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deletePostMutation.mutate()}
              disabled={deletePostMutation.isPending}
              className="bg-rose-600 text-white hover:bg-rose-700"
            >
              {deletePostMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
