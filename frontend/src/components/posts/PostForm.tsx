'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  Building2,
  Calendar,
  Check,
  FileText,
  Loader2,
  Save,
  Tag,
  User as UserIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { clientsApi, postsApi, teamApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import type { ApiResponse, Client, Platform, Post, PostStatus, User } from '@/types';
import { CONTENT_CATEGORIES, PLATFORMS, POST_STATUSES, STAGE_OPTIONS } from '@/utils/constants';
import { cn } from '@/utils/cn';
import { extractErrorMessage } from '@/components/posts/postHelpers';
import { SearchableSelect } from '@/components/common/SearchableSelect';

const PLATFORM_VALUES = [
  'instagram',
  'facebook',
  'linkedin',
  'twitter',
  'pinterest',
  'youtube',
  'other',
] as const;
const STATUS_VALUES = [
  'idea',
  'planned',
  'draft',
  'scheduled',
  'published',
  'cancelled',
] as const;

const contentPlanSchema = z
  .object({
    title: z.string().trim().min(1, 'Content title is required'),
    clientId: z.string().optional(),
    description: z.string().optional(),
    platforms: z.array(z.enum(PLATFORM_VALUES)).optional(),
    category: z.string().min(1, 'Select a content category'),
    contentPillar: z.string().optional(),
    contentPillarSubtype: z.string().optional(),
    contentFormat: z.string().optional(),
    contentCopy: z.string().optional(),
    deptLead: z.string().optional(),
    stage: z.string().optional(),
    liveUrl: z.string().optional(),
    scheduledDate: z.string().optional(),
    scheduledEndDate: z.string().optional(),
    goLiveDate: z.string().optional(),
    status: z.enum(STATUS_VALUES),
    assignedTo: z.string().optional(),
    notes: z.string().optional(),
  })
  .refine(
    (data) => {
      if (data.scheduledDate && data.scheduledEndDate) {
        return data.scheduledEndDate >= data.scheduledDate;
      }
      return true;
    },
    {
      message: 'Ending date must be on or after the start date',
      path: ['scheduledEndDate'],
    }
  );

type ContentPlanFormValues = z.infer<typeof contentPlanSchema>;

export interface PostFormProps {
  initialData?: Post | null;
  defaultClientId?: string;
  defaultDate?: string;
}

function formatDateInputValue(dateStr?: string): string {
  if (!dateStr) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
}

function resolveRefId(ref: string | { _id?: string } | null | undefined): string {
  if (!ref) return '';
  if (typeof ref === 'string') return ref;
  if (typeof ref === 'object' && '_id' in ref && ref._id) {
    return ref._id;
  }
  return '';
}

function normalizeStatus(status?: string): (typeof STATUS_VALUES)[number] {
  if (STATUS_VALUES.includes(status as (typeof STATUS_VALUES)[number])) {
    return status as (typeof STATUS_VALUES)[number];
  }
  return 'planned';
}

export function PostForm({ initialData, defaultClientId, defaultDate }: PostFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);
  const isTeamMember =
    currentUser?.role === 'editor_designer' || currentUser?.role === 'team_member';
  const isEditing = Boolean(initialData?._id);
  const isWorkerEditing = isTeamMember && isEditing;

  const clientsQuery = useQuery<ApiResponse<Client[]>>({
    queryKey: ['clients', 'plan-options'],
    queryFn: () => clientsApi.getClients({ limit: 100 }),
  });

  const teamQuery = useQuery<ApiResponse<User[]>>({
    queryKey: ['team', 'plan-assignees'],
    queryFn: () => teamApi.getTeam(),
  });

  const clients = clientsQuery.data?.data ?? [];
  const teamMembers = teamQuery.data?.data ?? [];

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContentPlanFormValues>({
    resolver: zodResolver(contentPlanSchema),
    defaultValues: {
      title: initialData?.title ?? '',
      clientId: resolveRefId(initialData?.clientId as string | { _id?: string }) || defaultClientId || '',
      description: initialData?.description ?? '',
      platforms: (() => {
        const filtered =
          initialData?.platforms?.filter((p): p is (typeof PLATFORM_VALUES)[number] =>
            PLATFORM_VALUES.includes(p as (typeof PLATFORM_VALUES)[number])
          ) ?? [];
        return filtered;
      })(),
      category: initialData?.category || 'General',
      contentPillar: initialData?.contentPillar ?? '',
      contentPillarSubtype: initialData?.contentPillarSubtype ?? '',
      contentFormat: initialData?.contentFormat ?? '',
      contentCopy: initialData?.contentCopy ?? '',
      deptLead: initialData?.deptLead ?? '',
      stage: initialData?.stage ?? '',
      liveUrl: initialData?.liveUrl ?? '',
      scheduledDate: formatDateInputValue(initialData?.scheduledDate) || defaultDate || '',
      scheduledEndDate: formatDateInputValue(initialData?.scheduledEndDate) || '',
      goLiveDate: formatDateInputValue(initialData?.goLiveDate) || '',
      status: normalizeStatus(initialData?.status),
      assignedTo: resolveRefId(initialData?.assignedTo as string | { _id?: string }),
      notes: initialData?.notes ?? '',
    },
  });

  useEffect(() => {
    if (initialData) {
      reset({
        title: initialData.title ?? '',
        clientId: resolveRefId(initialData.clientId as string | { _id?: string }),
        description: initialData.description ?? '',
        platforms: (() => {
          const filtered =
            initialData.platforms?.filter((p): p is (typeof PLATFORM_VALUES)[number] =>
              PLATFORM_VALUES.includes(p as (typeof PLATFORM_VALUES)[number])
            ) ?? [];
          return filtered;
        })(),
        category: initialData.category || 'General',
        contentPillar: initialData.contentPillar ?? '',
        contentPillarSubtype: initialData.contentPillarSubtype ?? '',
        contentFormat: initialData.contentFormat ?? '',
        contentCopy: initialData.contentCopy ?? '',
        deptLead: initialData.deptLead ?? '',
        stage: initialData.stage ?? '',
        liveUrl: initialData.liveUrl ?? '',
        scheduledDate: formatDateInputValue(initialData.scheduledDate),
        scheduledEndDate: formatDateInputValue(initialData.scheduledEndDate),
        goLiveDate: formatDateInputValue(initialData.goLiveDate),
        status: normalizeStatus(initialData.status),
        assignedTo: resolveRefId(initialData.assignedTo as string | { _id?: string }),
        notes: initialData.notes ?? '',
      });
    }
  }, [initialData, reset]);

  const selectedPlatforms = watch('platforms');
  const watchedClientId = watch('clientId');
  const watchedContentFormat = watch('contentFormat');
  const watchedStatus = watch('status');
  const watchedAssignedTo = watch('assignedTo');

  // Auto-assign team member based on selected Client + Content Format (for new plans)
  useEffect(() => {
    if (isEditing) return;

    if (isTeamMember && currentUser?._id) {
      setValue('assignedTo', currentUser._id, { shouldDirty: false });
      return;
    }

    if (!watchedClientId || clients.length === 0 || teamMembers.length === 0) {
      return;
    }

    const client = clients.find((c) => c._id === watchedClientId);
    if (!client) return;

    const isVideo = /reel|video|short|motion|youtube|anim/i.test(
      watchedContentFormat || ''
    );
    const roleStr = isVideo ? client.videoEditor : client.designer;

    let matchedMemberId = '';
    if (roleStr) {
      const candidates = roleStr
        .split(/[/,&]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      for (const candidate of candidates) {
        const match = teamMembers.find((m) =>
          (m.name || '').toLowerCase().includes(candidate)
        );
        if (match) {
          matchedMemberId = match._id;
          break;
        }
      }
    }

    if (!matchedMemberId && Array.isArray(client.assignedMembers) && client.assignedMembers.length > 0) {
      const firstRef = client.assignedMembers[0] as unknown as string | { _id?: string };
      matchedMemberId = typeof firstRef === 'string' ? firstRef : firstRef?._id || '';
    }

    if (matchedMemberId) {
      setValue('assignedTo', matchedMemberId, { shouldDirty: false });
    }
  }, [isEditing, watchedClientId, watchedContentFormat, clients, teamMembers, setValue]);

  const selectedClientLabel = watchedClientId
    ? (() => {
        const match = clients.find((c) => c._id === watchedClientId);
        return match ? match.companyName || match.name : 'Selected Client';
      })()
    : 'General / Internal';

  const selectedStatusLabel =
    POST_STATUSES.find((s) => s.value === watchedStatus)?.label ?? 'Planned';

  const selectedAssigneeLabel = watchedAssignedTo
    ? (() => {
        const match = teamMembers.find((m) => m._id === watchedAssignedTo);
        if (!match) return 'Assigned Member';
        return match.profession ? `${match.name} (${match.profession})` : match.name;
      })()
    : 'Unassigned';

  const togglePlatform = (platform: (typeof PLATFORM_VALUES)[number]) => {
    const current = selectedPlatforms ?? [];
    const exists = current.includes(platform);
    if (exists) {
      setValue(
        'platforms',
        current.filter((p) => p !== platform),
        { shouldValidate: true, shouldDirty: true }
      );
    } else {
      setValue('platforms', [...current, platform], {
        shouldValidate: true,
        shouldDirty: true,
      });
    }
  };

  const clearPlatforms = () => {
    setValue('platforms', [], { shouldValidate: true, shouldDirty: true });
  };

  const onSubmit = async (values: ContentPlanFormValues) => {
    try {
      const payload: Record<string, unknown> =
        isTeamMember && isEditing
          ? {
              contentCopy: values.contentCopy?.trim() ?? '',
              stage: values.stage?.trim() ?? '',
              liveUrl: values.liveUrl?.trim() ?? '',
              notes: values.notes?.trim() ?? '',
            }
          : {
              title: values.title.trim(),
              clientId: values.clientId || null,
              description: values.description?.trim() ?? '',
              platforms: values.platforms ?? [],
              category: values.category,
              contentPillar: values.contentPillar?.trim() ?? '',
              contentPillarSubtype: values.contentPillarSubtype?.trim() ?? '',
              contentFormat: values.contentFormat?.trim() ?? '',
              contentCopy: values.contentCopy?.trim() ?? '',
              deptLead: values.deptLead?.trim() ?? '',
              stage: values.stage?.trim() ?? '',
              liveUrl: values.liveUrl?.trim() ?? '',
              status: values.status as PostStatus,
              notes: values.notes?.trim() ?? '',
              scheduledDate: values.scheduledDate || null,
              scheduledEndDate: values.scheduledEndDate || null,
              goLiveDate: values.goLiveDate || null,
              assignedTo: values.assignedTo || null,
            };

      if (isEditing && initialData?._id) {
        await postsApi.updatePost(initialData._id, payload);
        toast.success('Content plan updated');
      } else {
        await postsApi.createPost(payload);
        toast.success('Content plan created');
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['posts'] }),
        queryClient.invalidateQueries({ queryKey: ['calendar'] }),
        queryClient.invalidateQueries({ queryKey: ['reports'] }),
      ]);

      router.push('/posts');
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Failed to save content plan'));
    }
  };

  const onInvalid = (formErrors: Record<string, { message?: string }>) => {
    const firstMsg = Object.values(formErrors).find((e) => e?.message)?.message;
    toast.error(firstMsg || 'Please check required fields before saving');
  };

  return (
    <form onSubmit={handleSubmit(onSubmit, onInvalid)} className="space-y-6">
      {isWorkerEditing && (
        <div className="rounded-lg border border-[#d5ded1] bg-[#e7f0e3] px-4 py-2.5 text-xs text-[#244530]">
          You can update <strong>Stage</strong>, <strong>Content Copy</strong>,{' '}
          <strong>Live URL</strong>, and <strong>Remarks / Notes</strong>. Plan details,
          schedule dates, platforms, and status are managed by Managers/Admins.
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Core Content Plan Details */}
        <div className="space-y-6 lg:col-span-8">
          <Card className="border-[#e1e6dc] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <CardHeader className="border-b border-[#e1e6dc] pb-4">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#1d2d22]">
                <FileText className="h-4 w-4 text-[#244530]" />
                Content Plan Details
              </CardTitle>
              <CardDescription className="text-xs text-[#546359]">
                Define the content title, topic description, target platforms, and notes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 pt-5">
              {/* F: Headline / Creative Topic */}
              <div className="space-y-1.5">
                <Label htmlFor="title" className="text-sm font-medium text-slate-700">
                  Headline / Creative Topic <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="title"
                  placeholder="e.g., Medical Day — Ending AIDS starts with access"
                  disabled={isWorkerEditing}
                  {...register('title')}
                  className={cn(errors.title && 'border-rose-400 focus-visible:ring-rose-400')}
                />
                {errors.title && (
                  <p className="text-xs text-rose-600">{errors.title.message}</p>
                )}
              </div>

              {/* C: Content Goal */}
              <div className="space-y-1.5">
                <Label htmlFor="contentPillar" className="text-sm font-medium text-slate-700">
                  Content Goal
                </Label>
                <Input
                  id="contentPillar"
                  placeholder="e.g., Awareness, Engagement, Leads & Bookings"
                  disabled={isWorkerEditing}
                  {...register('contentPillar')}
                />
              </div>

              {/* E & H: Content Type / Format & Stage */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="contentFormat" className="text-sm font-medium text-slate-700">
                    Content Type / Format
                  </Label>
                  <Input
                    id="contentFormat"
                    placeholder="e.g., Static 1080×1440, Reel 9:16, Carousel"
                    disabled={isWorkerEditing}
                    {...register('contentFormat')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="stage" className="text-sm font-medium text-slate-700">
                    Stage
                  </Label>
                  <Select
                    value={watch('stage') || ''}
                    onValueChange={(val) =>
                      setValue('stage', val ?? '', { shouldDirty: true })
                    }
                  >
                    <SelectTrigger id="stage" className="w-full">
                      <SelectValue>{watch('stage') || 'Select stage...'}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {STAGE_OPTIONS.map((stageOption) => (
                        <SelectItem key={stageOption} value={stageOption}>
                          {stageOption}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Target Platforms (Multi-select + None + Other) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-sm font-medium text-slate-700">
                    Target Platforms
                  </Label>
                  <span className="text-[11px] text-slate-400">
                    Select one, multiple, Other, or None
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isWorkerEditing}
                    onClick={clearPlatforms}
                    className={cn(
                      'inline-flex h-8 items-center rounded-lg border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                      (selectedPlatforms ?? []).length === 0
                        ? 'border-slate-900 bg-slate-900 text-white shadow-2xs'
                        : 'border-[#e1e6dc] bg-[#fefffb] text-[#546359] hover:bg-[#f7f9f3]'
                    )}
                  >
                    None (No Platform)
                  </button>
                  {PLATFORMS.map((platform) => {
                    const active = (selectedPlatforms ?? []).includes(platform.value);
                    return (
                      <button
                        key={platform.value}
                        type="button"
                        disabled={isWorkerEditing}
                        onClick={() => togglePlatform(platform.value)}
                        className={cn(
                          'inline-flex h-8 items-center rounded-lg border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                          active
                            ? 'border-blue-600 bg-[#244530] text-white shadow-2xs'
                            : 'border-[#e1e6dc] bg-[#fefffb] text-slate-700 hover:bg-[#f7f9f3]'
                        )}
                      >
                        {platform.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Description / Topic */}
              <div className="space-y-1.5">
                <Label htmlFor="description" className="text-sm font-medium text-slate-700">
                  Brief / Description
                </Label>
                <Textarea
                  id="description"
                  rows={3}
                  disabled={isWorkerEditing}
                  placeholder="Outline the key message, talking points, or campaign goal..."
                  {...register('description')}
                />
              </div>

              {/* G: Content Copy (Caption & Hashtags) */}
              <div className="space-y-1.5">
                <Label htmlFor="contentCopy" className="text-sm font-medium text-slate-700">
                  Content Copy (Caption &amp; Hashtags)
                </Label>
                <Textarea
                  id="contentCopy"
                  rows={4}
                  placeholder="Write the post caption and #hashtags..."
                  {...register('contentCopy')}
                />
              </div>

              {/* L: Live URL & Remarks / Notes */}
              <div className="space-y-1.5">
                <Label htmlFor="liveUrl" className="text-sm font-medium text-slate-700">
                  Live URL (Optional)
                </Label>
                <Input
                  id="liveUrl"
                  placeholder="https://..."
                  {...register('liveUrl')}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="notes" className="text-sm font-medium text-slate-700">
                  Remarks / Notes
                </Label>
                <Textarea
                  id="notes"
                  rows={3}
                  placeholder="Remarks, internal reminders, or coordination notes..."
                  {...register('notes')}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Scheduling, Category, Status & Assignment */}
        <div className="space-y-6 lg:col-span-4">
          <Card className="border-[#e1e6dc] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <CardHeader className="border-b border-[#e1e6dc] pb-4">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#1d2d22]">
                <Calendar className="h-4 w-4 text-[#244530]" />
                Schedule &amp; Workflow
              </CardTitle>
              <CardDescription className="text-xs text-[#546359]">
                Set status, category, publish date, and team assignment.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-5">
              {/* Client Selection */}
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  Client (For Whom)
                </Label>
                <Controller
                  name="clientId"
                  control={control}
                  render={({ field }) => (
                    <SearchableSelect
                      value={field.value || 'none'}
                      disabled={isWorkerEditing}
                      placeholder={selectedClientLabel}
                      searchPlaceholder="Search client..."
                      emptyText="No client found."
                      onValueChange={(val) => field.onChange(val === 'none' ? '' : val)}
                      options={[
                        { value: 'none', label: 'General / Internal' },
                        ...clients.map((client) => ({
                          value: client._id,
                          label: client.companyName || client.name || 'Unnamed',
                          searchKeywords: `${client.name ?? ''} ${client.companyName ?? ''}`,
                        })),
                      ]}
                    />
                  )}
                />
                {watchedClientId &&
                  (() => {
                    const selectedClient = clients.find((c) => c._id === watchedClientId);
                    if (
                      !selectedClient ||
                      (!selectedClient.designer &&
                        !selectedClient.videoEditor &&
                        !selectedClient.smmLead)
                    ) {
                      return null;
                    }
                    return (
                      <p className="text-[11px] text-[#546359] leading-relaxed">
                        {selectedClient.designer ? `Designer: ${selectedClient.designer}` : ''}
                        {selectedClient.designer && selectedClient.videoEditor ? ' · ' : ''}
                        {selectedClient.videoEditor ? `Editor: ${selectedClient.videoEditor}` : ''}
                        {(selectedClient.designer || selectedClient.videoEditor) &&
                        selectedClient.smmLead
                          ? ' · '
                          : ''}
                        {selectedClient.smmLead ? `SMM: ${selectedClient.smmLead}` : ''}
                      </p>
                    );
                  })()}
              </div>

              {/* Content Status */}
              <div className="space-y-1.5">
                <Label className="text-sm font-medium text-slate-700">Content Status</Label>
                <Controller
                  name="status"
                  control={control}
                  render={({ field }) => (
                    <Select value={field.value} disabled={isTeamMember} onValueChange={field.onChange}>
                      <SelectTrigger className="w-full">
                        <SelectValue>{selectedStatusLabel}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {POST_STATUSES.map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              {/* Content Category */}
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                  <Tag className="h-3.5 w-3.5 text-slate-400" />
                  Content Category
                </Label>
                <Controller
                  name="category"
                  control={control}
                  render={({ field }) => (
                    <Select value={field.value} disabled={isWorkerEditing} onValueChange={field.onChange}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {CONTENT_CATEGORIES.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {cat}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              {/* Start Date */}
              <div className="space-y-1.5">
                <Label htmlFor="scheduledDate" className="text-sm font-medium text-slate-700">
                  Start Date
                </Label>
                <Input id="scheduledDate" type="date" disabled={isWorkerEditing} {...register('scheduledDate')} />
              </div>

              {/* Ending Date */}
              <div className="space-y-1.5">
                <Label htmlFor="scheduledEndDate" className="text-sm font-medium text-slate-700">
                  Ending Date (Optional)
                </Label>
                <Input
                  id="scheduledEndDate"
                  type="date"
                  disabled={isWorkerEditing}
                  min={watch('scheduledDate') || undefined}
                  {...register('scheduledEndDate')}
                />
                {errors.scheduledEndDate && (
                  <p className="text-xs text-rose-600">{errors.scheduledEndDate.message}</p>
                )}
              </div>

              {/* A & B: Go-Live Date & Go-Live Day */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="goLiveDate" className="text-sm font-medium text-slate-700">
                    Go-Live Date
                  </Label>
                  {watch('goLiveDate') && (
                    <span className="rounded bg-[#e7f0e3] px-2 py-0.5 text-[11px] font-semibold text-[#244530]">
                      {new Date(`${watch('goLiveDate')}T00:00:00`).toLocaleDateString(
                        'en-US',
                        { weekday: 'long' }
                      )}
                    </span>
                  )}
                </div>
                <Input id="goLiveDate" type="date" disabled={isWorkerEditing} {...register('goLiveDate')} />
              </div>

              {/* Assigned Team Member */}
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                  <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                  Assigned Team Member (Optional)
                </Label>
                <Controller
                  name="assignedTo"
                  control={control}
                  render={({ field }) => (
                    <SearchableSelect
                      value={field.value || 'unassigned'}
                      disabled={isTeamMember}
                      placeholder={selectedAssigneeLabel}
                      searchPlaceholder="Search team member..."
                      emptyText="No team member found."
                      onValueChange={(val) =>
                        field.onChange(val === 'unassigned' ? '' : val)
                      }
                      options={
                        isTeamMember && currentUser
                          ? [
                              {
                                value: currentUser._id,
                                label: `${currentUser.name} (Self)`,
                              },
                            ]
                          : [
                              { value: 'unassigned', label: 'Unassigned' },
                              ...teamMembers.map((member) => ({
                                value: member._id,
                                label: `${member.name}${
                                  member.profession ? ` (${member.profession})` : ''
                                }`,
                                searchKeywords: `${member.email ?? ''} ${
                                  member.profession ?? ''
                                }`,
                              })),
                            ]
                      }
                    />
                  )}
                />
              </div>
            </CardContent>
          </Card>

          {/* Submit Actions */}
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push('/posts')}
              className="flex-1"
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 gap-2 bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {isEditing ? 'Update Plan' : 'Save Plan'}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
