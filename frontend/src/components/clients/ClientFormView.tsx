'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Building2,
  Check,
  Loader2,
  Palette,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { clientsApi, teamApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import type { Client, Platform, User } from '@/types';
import { ClientLogo } from './ClientLogo';
import { INDUSTRIES, PLATFORMS } from '@/utils/constants';
import { cn } from '@/utils/cn';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { resolveAvatarUrl } from '@/lib/avatar';
import {
  type ClientWithPopulatedMembers,
  PRESET_BRAND_COLORS,
  extractErrorMessage,
  getInitials,
  normalizeMemberIds,
} from './clientHelpers';

const clientFormSchema = z.object({
  name: z.string().trim().min(2, 'Client name must be at least 2 characters'),
  companyName: z.string().trim().optional(),
  email: z
    .string()
    .trim()
    .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
      message: 'Please enter a valid email address',
    }),
  phone: z.string().trim().optional(),
  industry: z.string().optional(),
  tg: z.string().trim().optional(),
  designer: z.string().trim().optional(),
  videoEditor: z.string().trim().optional(),
  smmLead: z.string().trim().optional(),
  website: z
    .string()
    .trim()
    .refine(
      (val) => {
        if (!val) return true;
        try {
          new URL(val.startsWith('http') ? val : `https://${val}`);
          return true;
        } catch {
          return false;
        }
      },
      { message: 'Please enter a valid website URL' }
    )
    .optional(),
  description: z.string().trim().optional(),
  brandColors: z.array(z.string()),
  socialPlatforms: z.array(z.string()),
  assignedMembers: z.array(z.string()),
  status: z.enum(['active', 'inactive']),
});

type ClientFormValues = z.infer<typeof clientFormSchema>;

const HEX_COLOR_REGEX = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

interface TeamMemberSearchInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onSelectMember?: (member: User) => void;
  placeholder: string;
  teamMembers: User[];
  isLoading?: boolean;
  dropdownPlacement?: 'top' | 'bottom';
}

function TeamMemberSearchInput({
  id,
  value,
  onChange,
  onSelectMember,
  placeholder,
  teamMembers,
  isLoading = false,
  dropdownPlacement = 'bottom',
}: TeamMemberSearchInputProps) {
  const [openDropdown, setOpenDropdown] = useState(false);
  const [searchText, setSearchText] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedNames = (value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const filteredMembers = teamMembers.filter((m) => {
    const q = searchText.trim().toLowerCase();
    if (!q) return true;
    return (
      (m.name || '').toLowerCase().includes(q) ||
      (m.profession || '').toLowerCase().includes(q) ||
      (m.role || '').toLowerCase().includes(q)
    );
  });

  const toggleMember = (member: User) => {
    const exists = selectedNames.some(
      (n) => n.toLowerCase() === member.name.toLowerCase()
    );
    let nextNames: string[];
    if (exists) {
      nextNames = selectedNames.filter(
        (n) => n.toLowerCase() !== member.name.toLowerCase()
      );
    } else {
      nextNames = [...selectedNames, member.name];
      onSelectMember?.(member);
    }
    onChange(nextNames.join(', '));
    setSearchText('');
  };

  const removeName = (nameToRemove: string) => {
    const nextNames = selectedNames.filter((n) => n !== nameToRemove);
    onChange(nextNames.join(', '));
  };

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      {selectedNames.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedNames.map((name) => (
            <span
              key={name}
              className="inline-flex items-center gap-1 rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-xs font-medium text-[#244530]"
            >
              {name}
              <button
                type="button"
                onClick={() => removeName(name)}
                className="rounded-full p-0.5 text-[#244530]/70 hover:bg-[#d5ded1] hover:text-[#1d2d22]"
                aria-label={`Remove ${name}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <Input
          id={id}
          value={searchText}
          onFocus={() => setOpenDropdown(true)}
          onChange={(e) => {
            setSearchText(e.target.value);
            setOpenDropdown(true);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="h-10 border-[#e1e6dc] bg-[#fefffb] pl-8 text-sm focus-visible:border-[#244530] focus-visible:ring-[#244530]/15"
        />

        {openDropdown && (
          <div
            className={cn(
              'absolute z-50 max-h-52 w-full overflow-y-auto rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-1 shadow-lg',
              dropdownPlacement === 'top' ? 'bottom-full mb-1' : 'top-full mt-1'
            )}
          >
            {isLoading ? (
              <div className="flex items-center justify-center py-4 text-xs text-[#546359]">
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                Loading team...
              </div>
            ) : filteredMembers.length === 0 ? (
              <p className="px-3 py-2.5 text-xs text-slate-400">
                No matching team members
              </p>
            ) : (
              filteredMembers.map((member) => {
                const isSelected = selectedNames.some(
                  (n) => n.toLowerCase() === member.name.toLowerCase()
                );
                return (
                  <button
                    key={member._id}
                    type="button"
                    onClick={() => toggleMember(member)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors',
                      isSelected
                        ? 'bg-[#e7f0e3] text-[#1d2d22]'
                        : 'text-slate-700 hover:bg-[#f7f9f3]'
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Avatar className="h-6 w-6 shrink-0 border border-[#e1e6dc]">
                        {member.avatar && (
                          <AvatarImage
                            src={resolveAvatarUrl(member.avatar)}
                            alt={member.name}
                          />
                        )}
                        <AvatarFallback className="bg-[#e7f0e3] text-[10px] font-semibold text-[#244530]">
                          {getInitials(member.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{member.name}</p>
                        <p className="truncate text-[10px] text-[#546359]">
                          {member.profession || member.role}
                        </p>
                      </div>
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#244530]" />}
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface ClientFormViewProps {
  client?: Client | ClientWithPopulatedMembers | null;
  backHref: string;
  backLabel: string;
  onSuccess?: (savedClient?: Client) => void;
  onCancel?: () => void;
}

export function ClientFormView({
  client,
  backHref,
  backLabel,
  onSuccess,
  onCancel,
}: ClientFormViewProps) {
  const isEditing = Boolean(client?._id);
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'super_admin' || user?.role === 'agency_admin';
  const canManageLogo = isAdmin || user?.role === 'manager';
  const [hexInput, setHexInput] = useState('#2563EB');
  const [logoPreview, setLogoPreview] = useState('');
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const objectUrlRef = useRef<string | null>(null);

  const revokeObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  useEffect(() => {
    return () => revokeObjectUrl();
  }, []);

  const { data: teamResponse, isLoading: isTeamLoading } = useQuery({
    queryKey: ['team', 'client-form-members'],
    queryFn: async () => {
      const res = await teamApi.getTeam();
      const payload = res?.data ?? res;
      return Array.isArray(payload) ? payload : [];
    },
  });

  const teamMembers: User[] = (
    Array.isArray(teamResponse) ? teamResponse : []
  ).filter((m) => m.status !== 'inactive');

  const smmMembers = useMemo(
    () =>
      teamMembers.filter((m) => {
        const prof = (m.profession || '').toLowerCase();
        if (prof) {
          return /smm|sme|social|lead|manager|marketing|strategist|content/.test(prof);
        }
        return m.role === 'manager' || m.role === 'agency_admin' || m.role === 'super_admin';
      }),
    [teamMembers]
  );

  const designerMembers = useMemo(
    () =>
      teamMembers.filter((m) => {
        const prof = (m.profession || '').toLowerCase();
        if (prof) {
          return /design|graphic|creative|ui|ux|art|illustrator/.test(prof);
        }
        return m.role === 'editor_designer';
      }),
    [teamMembers]
  );

  const videoEditorMembers = useMemo(
    () =>
      teamMembers.filter((m) => {
        const prof = (m.profession || '').toLowerCase();
        if (prof) {
          return /video|editor|reel|motion|animation|film/.test(prof);
        }
        return m.role === 'editor_designer';
      }),
    [teamMembers]
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ClientFormValues>({
    resolver: zodResolver(clientFormSchema),
    defaultValues: {
      name: '',
      companyName: '',
      email: '',
      phone: '',
      industry: '',
      tg: '',
      designer: '',
      videoEditor: '',
      smmLead: '',
      website: '',
      description: '',
      brandColors: ['#2563EB'],
      socialPlatforms: [],
      assignedMembers: [],
      status: 'active',
    },
  });

  useEffect(() => {
    if (client) {
      reset({
        name: client.name ?? '',
        companyName: client.companyName ?? '',
        email: client.email ?? '',
        phone: client.phone ?? '',
        industry: client.industry ?? '',
        tg: client.tg ?? '',
        designer: client.designer ?? '',
        videoEditor: client.videoEditor ?? '',
        smmLead: client.smmLead ?? '',
        website: client.website ?? '',
        description: client.description ?? '',
        brandColors:
          client.brandColors && client.brandColors.length > 0
            ? client.brandColors
            : ['#2563EB'],
        socialPlatforms: (client.socialPlatforms ?? []) as string[],
        assignedMembers: normalizeMemberIds(
          (client as ClientWithPopulatedMembers).assignedMembers
        ),
        status: client.status === 'inactive' ? 'inactive' : 'active',
      });
    }
    setHexInput('#2563EB');
    revokeObjectUrl();
    setPendingLogoFile(null);
    setLogoPreview(client?.logo ?? '');
  }, [client, reset]);

  const brandColors = watch('brandColors');
  const selectedPlatforms = watch('socialPlatforms');
  const selectedMembers = watch('assignedMembers');
  const namePreview =
    watch('companyName') || watch('name') || client?.companyName || client?.name;

  const invalidateClientQueries = async (targetId?: string) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['clients'] }),
      ...(targetId
        ? [queryClient.invalidateQueries({ queryKey: ['client', targetId] })]
        : []),
      queryClient.invalidateQueries({ queryKey: ['work'] }),
      queryClient.invalidateQueries({ queryKey: ['posts'] }),
      queryClient.invalidateQueries({ queryKey: ['approvals'] }),
      queryClient.invalidateQueries({ queryKey: ['reports'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['imports'] }),
      queryClient.invalidateQueries({ queryKey: ['content-plans'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar'] }),
    ]);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canManageLogo) return;

    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Logo must be a JPG, PNG or WebP image');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Logo must be 2 MB or smaller');
      return;
    }

    if (!isEditing || !client?._id) {
      revokeObjectUrl();
      const previewUrl = URL.createObjectURL(file);
      objectUrlRef.current = previewUrl;
      setPendingLogoFile(file);
      setLogoPreview(previewUrl);
      return;
    }

    setUploadingLogo(true);
    try {
      const res = await clientsApi.uploadLogo(client._id, file);
      const updatedLogo = res?.data?.logo || '';
      setLogoPreview(updatedLogo);
      await invalidateClientQueries(client._id);
      toast.success('Client logo uploaded');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to upload client logo'));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleLogoRemove = async () => {
    if (!canManageLogo) return;

    if (!isEditing || !client?._id) {
      revokeObjectUrl();
      setPendingLogoFile(null);
      setLogoPreview('');
      return;
    }

    setUploadingLogo(true);
    try {
      await clientsApi.deleteLogo(client._id);
      setLogoPreview('');
      await invalidateClientQueries(client._id);
      toast.success('Client logo removed');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to remove client logo'));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleAddColor = (colorToAdd?: string) => {
    const raw = (colorToAdd ?? hexInput).trim();
    const formatted = raw.startsWith('#') ? raw.toUpperCase() : `#${raw.toUpperCase()}`;
    if (!HEX_COLOR_REGEX.test(formatted)) {
      toast.error('Enter a valid hex color (e.g. #2563EB)');
      return;
    }
    if (brandColors.includes(formatted)) return;
    setValue('brandColors', [...brandColors, formatted], { shouldDirty: true });
  };

  const handleRemoveColor = (color: string) => {
    setValue(
      'brandColors',
      brandColors.filter((c) => c !== color),
      { shouldDirty: true }
    );
  };

  const toggleArrayValue = (
    field: 'socialPlatforms' | 'assignedMembers',
    current: string[],
    value: string
  ) => {
    const next = current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value];
    setValue(field, next, { shouldDirty: true });
  };

  const onSubmit = async (values: ClientFormValues) => {
    const normalizedWebsite = values.website?.trim()
      ? values.website.trim().startsWith('http')
        ? values.website.trim()
        : `https://${values.website.trim()}`
      : '';

    const matchedRoleMemberIds = [values.designer, values.videoEditor, values.smmLead]
      .flatMap((val) => (val || '').split(','))
      .map((name) => name.trim().toLowerCase())
      .filter(Boolean)
      .map((lowerName) =>
        teamMembers.find((m) => (m.name || '').trim().toLowerCase() === lowerName)?._id
      )
      .filter((id): id is string => Boolean(id));

    const mergedAssignedMembers = Array.from(
      new Set([...(values.assignedMembers || []), ...matchedRoleMemberIds])
    );

    const payload: Record<string, unknown> = {
      name: values.name.trim(),
      companyName: isEditing
        ? (values.companyName?.trim() ?? '')
        : values.companyName?.trim() || undefined,
      email: isEditing
        ? values.email.trim().toLowerCase()
        : values.email.trim().toLowerCase() || undefined,
      phone: isEditing ? (values.phone?.trim() ?? '') : values.phone?.trim() || undefined,
      industry: values.industry || undefined,
      tg: values.tg?.trim() || undefined,
      designer: values.designer?.trim() || undefined,
      videoEditor: values.videoEditor?.trim() || undefined,
      smmLead: values.smmLead?.trim() || undefined,
      website: normalizedWebsite || undefined,
      description: values.description?.trim() || undefined,
      brandColors: values.brandColors,
      socialPlatforms: values.socialPlatforms as Platform[],
      assignedMembers: mergedAssignedMembers,
    };

    if (isEditing) {
      payload.status = values.status;
    }

    try {
      const response =
        isEditing && client?._id
          ? await clientsApi.updateClient(client._id, payload)
          : await clientsApi.createClient(payload);

      let savedClient = response?.data;
      if (!isEditing && savedClient?._id && pendingLogoFile) {
        try {
          const logoRes = await clientsApi.uploadLogo(savedClient._id, pendingLogoFile);
          savedClient = logoRes?.data || savedClient;
        } catch (logoErr) {
          toast.error(
            extractErrorMessage(
              logoErr,
              'Client created, but logo upload failed. You can retry from Edit Client.'
            )
          );
        }
      }

      await invalidateClientQueries(savedClient?._id || client?._id);
      await queryClient.invalidateQueries({ queryKey: ['team'] });

      toast.success(
        isEditing ? 'Client updated successfully' : 'Client created successfully'
      );
      revokeObjectUrl();
      setPendingLogoFile(null);
      onSuccess?.(savedClient);
    } catch (err) {
      toast.error(
        extractErrorMessage(
          err,
          isEditing ? 'Failed to update client' : 'Failed to create client'
        )
      );
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 pb-10">
      {/* Top Breadcrumb & Action Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#244530] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {backLabel}
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
            {isEditing ? 'Edit Client Workspace' : 'New Client Workspace'}
          </h1>
          <p className="text-sm text-[#546359]">
            {isEditing
              ? 'Update client brand details, connected platforms, and team assignments.'
              : 'Create an isolated client workspace for content planning, approvals, and scheduling.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isSubmitting}
            className="border-[#e1e6dc] bg-[#fefffb]"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isSubmitting}
            className="bg-[#244530] font-semibold text-white hover:bg-[#1d2d22]"
          >
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isEditing ? 'Save Changes' : 'Create Client'}
          </Button>
        </div>
      </div>

      {/* 2-Column Professional Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT MAIN COLUMN */}
        <div className="space-y-6 lg:col-span-8">
          {/* Card 1: Brand Identity & Contact Info */}
          <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
            <CardHeader className="border-b border-[#f0f3ec] pb-4">
              <CardTitle className="flex items-center gap-2 text-base font-bold text-[#1d2d22]">
                <Building2 className="h-4 w-4 text-[#244530]" />
                Brand &amp; Contact Information
              </CardTitle>
              <CardDescription className="text-xs text-[#546359]">
                Core workspace identity, primary contact details, and brand notes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 pt-5">
              {canManageLogo && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] p-4">
                  <div className="flex items-center gap-4">
                    <label
                      className="group relative cursor-pointer"
                      title="Click to upload client logo"
                    >
                      <ClientLogo
                        logo={logoPreview}
                        name={namePreview}
                        color={brandColors[0] || '#2563EB'}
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
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-[#1d2d22]">
                        {namePreview || 'Client Brand Logo'}
                      </p>
                      <p className="text-xs text-[#546359]">
                        JPG, PNG or WebP (max 2 MB)
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e1e6dc] bg-[#fefffb] px-3 py-2 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-[#f7f9f3]">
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
                    {logoPreview && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={uploadingLogo}
                        onClick={handleLogoRemove}
                        className="h-8 gap-1.5 border-rose-200 bg-[#fefffb] text-xs text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="client-name" className="text-xs font-medium text-slate-700">
                    Client Name <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="client-name"
                    placeholder="e.g. Sarah Jenkins"
                    className="h-10 border-[#e1e6dc]"
                    {...register('name')}
                  />
                  {errors.name && (
                    <p className="text-xs text-rose-600">{errors.name.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="client-company" className="text-xs font-medium text-slate-700">
                    Business / Company Name
                  </Label>
                  <Input
                    id="client-company"
                    placeholder="e.g. Lumina Skincare Co."
                    className="h-10 border-[#e1e6dc]"
                    {...register('companyName')}
                  />
                  <p className="text-[11px] text-[#546359]">
                    Displayed across posts, calendar, and timelines when set.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="client-email" className="text-xs font-medium text-slate-700">
                    Email Address <span className="font-normal text-slate-400">(optional)</span>
                  </Label>
                  <Input
                    id="client-email"
                    type="email"
                    placeholder="contact@luminaskincare.com"
                    className="h-10 border-[#e1e6dc]"
                    {...register('email')}
                  />
                  {errors.email && (
                    <p className="text-xs text-rose-600">{errors.email.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="client-phone" className="text-xs font-medium text-slate-700">
                    Phone Number
                  </Label>
                  <Input
                    id="client-phone"
                    placeholder="+1 (555) 234-5678"
                    className="h-10 border-[#e1e6dc]"
                    {...register('phone')}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Industry</Label>
                  <Controller
                    name="industry"
                    control={control}
                    render={({ field }) => (
                      <Select
                        value={field.value || ''}
                        onValueChange={(val) => field.onChange(val ?? '')}
                      >
                        <SelectTrigger className="h-10 w-full border-[#e1e6dc] bg-[#fefffb]">
                          <SelectValue placeholder="Select industry">
                            {field.value || 'Select industry'}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {INDUSTRIES.map((industry) => (
                            <SelectItem key={industry} value={industry}>
                              {industry}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="client-website" className="text-xs font-medium text-slate-700">
                    Website
                  </Label>
                  <Input
                    id="client-website"
                    placeholder="https://luminaskincare.com"
                    className="h-10 border-[#e1e6dc]"
                    {...register('website')}
                  />
                  {errors.website && (
                    <p className="text-xs text-rose-600">{errors.website.message}</p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="client-description" className="text-xs font-medium text-slate-700">
                  Brand Description &amp; Notes
                </Label>
                <Textarea
                  id="client-description"
                  rows={3}
                  placeholder="Target audience, brand voice, campaign goals..."
                  className="border-[#e1e6dc]"
                  {...register('description')}
                />
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Team Assignments & Deliverables */}
          <Card className="overflow-visible border-[#e1e6dc] bg-[#fefffb] shadow-none">
            <CardHeader className="border-b border-[#f0f3ec] pb-4">
              <CardTitle className="flex items-center gap-2 text-base font-bold text-[#1d2d22]">
                <Users className="h-4 w-4 text-[#244530]" />
                Team &amp; Deliverables
              </CardTitle>
              <CardDescription className="text-xs text-[#546359]">
                Assign leads, designers, video editors, and target deliverables.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 pt-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="client-tg" className="text-xs font-medium text-slate-700">
                    TG (Deliverables / Target)
                  </Label>
                  <Input
                    id="client-tg"
                    placeholder="e.g. 10-6, 12-18"
                    className="h-10 border-[#e1e6dc]"
                    {...register('tg')}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="client-smm" className="text-xs font-medium text-slate-700">
                    SMM / SME Lead
                  </Label>
                  <Controller
                    name="smmLead"
                    control={control}
                    render={({ field }) => (
                      <TeamMemberSearchInput
                        id="client-smm"
                        value={field.value ?? ''}
                        onChange={field.onChange}
                        onSelectMember={(member) => {
                          if (!selectedMembers.includes(member._id)) {
                            setValue('assignedMembers', [...selectedMembers, member._id], {
                              shouldDirty: true,
                            });
                          }
                        }}
                        placeholder="Search SMM / SME lead..."
                        teamMembers={smmMembers}
                        isLoading={isTeamLoading}
                        dropdownPlacement="top"
                      />
                    )}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="client-designer" className="text-xs font-medium text-slate-700">
                    Default Designer
                  </Label>
                  <Controller
                    name="designer"
                    control={control}
                    render={({ field }) => (
                      <TeamMemberSearchInput
                        id="client-designer"
                        value={field.value ?? ''}
                        onChange={field.onChange}
                        onSelectMember={(member) => {
                          if (!selectedMembers.includes(member._id)) {
                            setValue('assignedMembers', [...selectedMembers, member._id], {
                              shouldDirty: true,
                            });
                          }
                        }}
                        placeholder="Search designer..."
                        teamMembers={designerMembers}
                        isLoading={isTeamLoading}
                        dropdownPlacement="top"
                      />
                    )}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="client-editor" className="text-xs font-medium text-slate-700">
                    Default Video Editor
                  </Label>
                  <Controller
                    name="videoEditor"
                    control={control}
                    render={({ field }) => (
                      <TeamMemberSearchInput
                        id="client-editor"
                        value={field.value ?? ''}
                        onChange={field.onChange}
                        onSelectMember={(member) => {
                          if (!selectedMembers.includes(member._id)) {
                            setValue('assignedMembers', [...selectedMembers, member._id], {
                              shouldDirty: true,
                            });
                          }
                        }}
                        placeholder="Search video editor..."
                        teamMembers={videoEditorMembers}
                        isLoading={isTeamLoading}
                        dropdownPlacement="top"
                      />
                    )}
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="client-other-members" className="text-xs font-medium text-slate-700">
                    Other Assigned Members (Tech, SEO, Photo, Print, Leads)
                  </Label>
                  <TeamMemberSearchInput
                    id="client-other-members"
                    value={selectedMembers
                      .map((id) => teamMembers.find((m) => m._id === id)?.name)
                      .filter(Boolean)
                      .join(', ')}
                    onChange={(namesStr) => {
                      const nameSet = new Set(
                        namesStr
                          .split(',')
                          .map((s) => s.trim().toLowerCase())
                          .filter(Boolean)
                      );
                      const nextIds = teamMembers
                        .filter((m) => nameSet.has((m.name || '').trim().toLowerCase()))
                        .map((m) => m._id);
                      setValue('assignedMembers', nextIds, { shouldDirty: true });
                    }}
                    placeholder="Search developers, SEO, photographer, printers, leads..."
                    teamMembers={teamMembers}
                    isLoading={isTeamLoading}
                    dropdownPlacement="top"
                  />
                  <p className="text-[11px] text-[#546359]">
                    Grants client workspace access to additional team members beyond default roles.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* RIGHT SIDEBAR COLUMN */}
        <div className="space-y-6 lg:col-span-4">
          {isEditing && (
            <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
              <CardHeader className="border-b border-[#f0f3ec] pb-3">
                <CardTitle className="flex items-center gap-2 text-sm font-bold text-[#1d2d22]">
                  <ShieldCheck className="h-4 w-4 text-[#244530]" />
                  Workspace Status
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <Controller
                  name="status"
                  control={control}
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(val) =>
                        field.onChange((val as 'active' | 'inactive') ?? 'active')
                      }
                    >
                      <SelectTrigger className="h-10 w-full border-[#e1e6dc] bg-[#fefffb]">
                        <SelectValue>
                          {field.value === 'inactive' ? 'Inactive' : 'Active'}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </CardContent>
            </Card>
          )}

          {/* Brand Colors */}
          <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
            <CardHeader className="border-b border-[#f0f3ec] pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-bold text-[#1d2d22]">
                <Palette className="h-4 w-4 text-[#244530]" />
                Brand Colors
              </CardTitle>
              <CardDescription className="text-xs text-[#546359]">
                Click presets or add a custom hex color.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              <div className="flex flex-wrap items-center gap-2">
                {PRESET_BRAND_COLORS.map((preset) => {
                  const isSelected = brandColors.includes(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        isSelected ? handleRemoveColor(preset) : handleAddColor(preset)
                      }
                      title={preset}
                      className={cn(
                        'h-7 w-7 rounded-full border transition-transform hover:scale-110',
                        isSelected
                          ? 'border-white ring-2 ring-blue-600 ring-offset-2'
                          : 'border-[#e1e6dc]'
                      )}
                      style={{ backgroundColor: preset }}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  aria-label="Pick brand color"
                  value={HEX_COLOR_REGEX.test(hexInput) ? hexInput : '#2563EB'}
                  onChange={(e) => setHexInput(e.target.value.toUpperCase())}
                  className="h-8 w-8 cursor-pointer rounded-md border border-[#e1e6dc] bg-[#fefffb] p-0.5"
                />
                <Input
                  value={hexInput}
                  onChange={(e) => setHexInput(e.target.value)}
                  placeholder="#2563EB"
                  className="h-8 flex-1 border-[#e1e6dc] bg-[#fefffb] font-mono text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleAddColor()}
                  className="h-8 gap-1 border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </Button>
              </div>

              {brandColors.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {brandColors.map((color) => (
                    <span
                      key={color}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#e1e6dc] bg-[#f7f9f3] py-1 pr-2 pl-1.5 text-xs font-medium text-slate-700"
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-[#e1e6dc]"
                        style={{ backgroundColor: color }}
                      />
                      <span className="font-mono text-[11px]">{color}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveColor(color)}
                        className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                        aria-label={`Remove ${color}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Social Platforms */}
          <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
            <CardHeader className="border-b border-[#f0f3ec] pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-bold text-[#1d2d22]">
                <Share2 className="h-4 w-4 text-[#244530]" />
                Social Platforms
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="grid grid-cols-2 gap-2">
                {PLATFORMS.map((platform) => {
                  const checked = selectedPlatforms.includes(platform.value);
                  return (
                    <label
                      key={platform.value}
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors',
                        checked
                          ? 'border-[#244530]/40 bg-[#e7f0e3]/60 text-[#244530]'
                          : 'border-[#e1e6dc] bg-[#fefffb] text-slate-700 hover:bg-[#f7f9f3]'
                      )}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() =>
                          toggleArrayValue(
                            'socialPlatforms',
                            selectedPlatforms,
                            platform.value
                          )
                        }
                      />
                      <span className="truncate font-medium">{platform.label}</span>
                    </label>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </form>
  );
}
