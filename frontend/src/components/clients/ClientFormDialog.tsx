'use client';

import { useEffect, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Loader2, Palette, Plus, X } from 'lucide-react';
import { clientsApi, teamApi } from '@/services/api';
import type { Client, Platform, User } from '@/types';
import { INDUSTRIES, PLATFORMS } from '@/utils/constants';
import { cn } from '@/utils/cn';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  email: z.string().trim().email('Please enter a valid email address'),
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

export interface ClientFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client?: Client | ClientWithPopulatedMembers | null;
  onSuccess?: (savedClient?: Client) => void;
}

const HEX_COLOR_REGEX = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

export function ClientFormDialog({
  open,
  onOpenChange,
  client,
  onSuccess,
}: ClientFormDialogProps) {
  const isEditing = Boolean(client?._id);
  const queryClient = useQueryClient();
  const [hexInput, setHexInput] = useState('#2563EB');

  const { data: teamResponse, isLoading: isTeamLoading } = useQuery({
    queryKey: ['team'],
    queryFn: () => teamApi.getTeam(),
    enabled: open,
  });

  const teamMembers: User[] = Array.isArray(teamResponse?.data)
    ? teamResponse.data
    : Array.isArray(teamResponse)
      ? teamResponse
      : [];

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
    if (!open) return;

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
    } else {
      reset({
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
      });
    }
    setHexInput('#2563EB');
  }, [open, client, reset]);

  const brandColors = watch('brandColors');
  const selectedPlatforms = watch('socialPlatforms');
  const selectedMembers = watch('assignedMembers');

  const handleAddColor = (colorToAdd?: string) => {
    const raw = (colorToAdd ?? hexInput).trim();
    const formatted = raw.startsWith('#') ? raw.toUpperCase() : `#${raw.toUpperCase()}`;
    if (!HEX_COLOR_REGEX.test(formatted)) {
      toast.error('Enter a valid hex color (e.g. #2563EB)');
      return;
    }
    if (brandColors.includes(formatted)) {
      return;
    }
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

    const payload: Record<string, unknown> = {
      name: values.name.trim(),
      companyName: values.companyName?.trim() || undefined,
      email: values.email.trim().toLowerCase(),
      phone: values.phone?.trim() || undefined,
      industry: values.industry || undefined,
      tg: values.tg?.trim() || undefined,
      designer: values.designer?.trim() || undefined,
      videoEditor: values.videoEditor?.trim() || undefined,
      smmLead: values.smmLead?.trim() || undefined,
      website: normalizedWebsite || undefined,
      description: values.description?.trim() || undefined,
      brandColors: values.brandColors,
      socialPlatforms: values.socialPlatforms as Platform[],
      assignedMembers: values.assignedMembers,
    };

    if (isEditing) {
      payload.status = values.status;
    }

    try {
      const response =
        isEditing && client?._id
          ? await clientsApi.updateClient(client._id, payload)
          : await clientsApi.createClient(payload);

      await queryClient.invalidateQueries({ queryKey: ['clients'] });
      if (isEditing && client?._id) {
        await queryClient.invalidateQueries({ queryKey: ['client', client._id] });
      }
      await queryClient.invalidateQueries({ queryKey: ['team'] });

      toast.success(
        isEditing ? 'Client updated successfully' : 'Client created successfully'
      );
      onOpenChange(false);
      onSuccess?.(response?.data);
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto p-0 sm:max-w-2xl">
        <DialogHeader className="border-b border-slate-100 px-6 py-5">
          <DialogTitle className="text-lg font-semibold text-slate-900">
            {isEditing ? 'Edit Client Workspace' : 'Add New Client'}
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            {isEditing
              ? 'Update client brand details, connected platforms, and team assignments.'
              : 'Create an isolated client workspace for content planning, approvals, and scheduling.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 px-6 py-5">
          {/* Basic Info */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="client-name" className="text-xs font-medium text-slate-700">
                Client Name <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="client-name"
                placeholder="e.g. Sarah Jenkins"
                className="h-10 border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
                {...register('name')}
              />
              {errors.name && (
                <p className="text-xs text-rose-600">{errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="client-company"
                className="text-xs font-medium text-slate-700"
              >
                Business / Company Name
              </Label>
              <Input
                id="client-company"
                placeholder="e.g. Lumina Skincare Co."
                className="h-10 border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
                {...register('companyName')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-email" className="text-xs font-medium text-slate-700">
                Email Address <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="client-email"
                type="email"
                placeholder="contact@luminaskincare.com"
                className="h-10 border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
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
                className="h-10 border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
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
                    <SelectTrigger className="h-10 w-full border-slate-200 bg-white">
                      <SelectValue placeholder="Select industry" />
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
                className="h-10 border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
                {...register('website')}
              />
              {errors.website && (
                <p className="text-xs text-rose-600">{errors.website.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-tg" className="text-xs font-medium text-slate-700">
                TG (Deliverables / Target)
              </Label>
              <Input
                id="client-tg"
                placeholder="e.g. 10-6, 12-18"
                className="h-10 border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
                {...register('tg')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-smm" className="text-xs font-medium text-slate-700">
                SMM / SME Lead
              </Label>
              <Input
                id="client-smm"
                placeholder="e.g. Prithvi, Anushka"
                className="h-10 border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
                {...register('smmLead')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-designer" className="text-xs font-medium text-slate-700">
                Default Designer
              </Label>
              <Input
                id="client-designer"
                placeholder="e.g. Mani, Trisha, Anustha"
                className="h-10 border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
                {...register('designer')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-editor" className="text-xs font-medium text-slate-700">
                Default Video Editor
              </Label>
              <Input
                id="client-editor"
                placeholder="e.g. Anil, Mridul, Outsourced"
                className="h-10 border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
                {...register('videoEditor')}
              />
            </div>
          </div>

          {isEditing && (
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-slate-700">Account Status</Label>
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
                    <SelectTrigger className="h-10 w-full border-slate-200 bg-white sm:w-56">
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          )}

          {/* Description */}
          <div className="space-y-1.5">
            <Label
              htmlFor="client-description"
              className="text-xs font-medium text-slate-700"
            >
              Brand Description & Notes
            </Label>
            <Textarea
              id="client-description"
              rows={3}
              placeholder="Target audience, brand voice, campaign goals..."
              className="border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
              {...register('description')}
            />
          </div>

          {/* Brand Colors */}
          <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-blue-600" />
                <Label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Brand Colors
                </Label>
              </div>
              <span className="text-xs text-slate-500">
                Click presets or add a custom hex
              </span>
            </div>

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
                        ? 'ring-2 ring-blue-600 ring-offset-2 border-white'
                        : 'border-slate-300/80'
                    )}
                    style={{ backgroundColor: preset }}
                  />
                );
              })}

              <div className="ml-auto flex items-center gap-1.5">
                <input
                  type="color"
                  aria-label="Pick brand color"
                  value={HEX_COLOR_REGEX.test(hexInput) ? hexInput : '#2563EB'}
                  onChange={(e) => setHexInput(e.target.value.toUpperCase())}
                  className="h-8 w-8 cursor-pointer rounded-md border border-slate-200 bg-white p-0.5"
                />
                <Input
                  value={hexInput}
                  onChange={(e) => setHexInput(e.target.value)}
                  placeholder="#2563EB"
                  className="h-8 w-24 border-slate-200 bg-white font-mono text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleAddColor()}
                  className="h-8 gap-1 border-slate-200 bg-white px-2.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </Button>
              </div>
            </div>

            {brandColors.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {brandColors.map((color) => (
                  <span
                    key={color}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white py-1 pr-2 pl-1.5 text-xs font-medium text-slate-700 shadow-2xs"
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-slate-200"
                      style={{ backgroundColor: color }}
                    />
                    <span className="font-mono text-[11px]">{color}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveColor(color)}
                      className="rounded-full p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                      aria-label={`Remove ${color}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Social Platforms */}
          <div className="space-y-2.5">
            <Label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Social Platforms
            </Label>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {PLATFORMS.map((platform) => {
                const checked = selectedPlatforms.includes(platform.value);
                return (
                  <label
                    key={platform.value}
                    className={cn(
                      'flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors',
                      checked
                        ? 'border-blue-500/60 bg-blue-50/60 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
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
                    <span className="text-xs font-medium">{platform.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <DialogFooter className="-mx-6 -mb-5 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="border-slate-200 bg-white"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? 'Save Changes' : 'Create Client'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
