'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  Bell,
  Bot,
  Building2,
  CheckSquare,
  ChevronRight,
  CreditCard,
  Database,
  Eye,
  EyeOff,
  Globe,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import api from '@/lib/axios';
import { useAuthStore } from '@/store/authStore';
import { canDeletePlans, canPermanentDelete, isManager } from '@/utils/permissions';
import {
  ManagerClientBadgeToggle,
  useManagerClientBadge,
} from '@/components/clients/ClientLogo';
import { postsApi } from '@/services/api';
import { AiSettingsPanel } from '@/components/settings/AiSettingsPanel';
import {
  BusinessAddressPanel,
  type BusinessAddressItem,
} from '@/components/settings/BusinessAddressPanel';
import { DatabaseBackupPanel } from '@/components/settings/DatabaseBackupPanel';
import { NotificationSettingsPanel } from '@/components/settings/NotificationSettingsPanel';
import {
  DocumentsPanel,
  EmergencyContactsPanel,
} from '@/components/settings/ProfileSettingsExtraPanels';
import { RolesPermissionsPanel } from '@/components/settings/RolesPermissionsPanel';
import {
  TaskSettingsPanel,
  type TaskSettingsData,
} from '@/components/settings/TaskSettingsPanel';
import { resolveAvatarUrl } from '@/lib/avatar';
import type { Agency, Post, SubscriptionPlan, User, UserRole } from '@/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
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
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/utils/cn';

interface ExtendedUser extends User {
  phone?: string;
}

interface AgencyDetails extends Agency {
  phone?: string;
  website?: string;
  address?: string;
  description?: string;
  businessAddresses?: BusinessAddressItem[];
  taskSettings?: TaskSettingsData;
}

const ROLE_CONFIG: Record<UserRole, { label: string; className: string }> = {
  super_admin: {
    label: 'Super Admin',
    className: 'border-purple-200 bg-purple-50 text-purple-700',
  },
  agency_admin: {
    label: 'Admin',
    className: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  },
  manager: {
    label: 'Manager (SMM / SME)',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  editor_designer: {
    label: 'Editor / Designer',
    className: 'border-sky-200 bg-sky-50 text-sky-700',
  },
  team_member: {
    label: 'Editor / Designer',
    className: 'border-sky-200 bg-sky-50 text-sky-700',
  },
  client: {
    label: 'Client',
    className: 'border-[#e1e6dc] bg-slate-100 text-slate-700',
  },
};

const PLAN_CONFIG: Record<SubscriptionPlan, { label: string; className: string }> = {
  free: {
    label: 'Free Plan',
    className: 'border-[#e1e6dc] bg-slate-100 text-slate-700',
  },
  starter: {
    label: 'Starter Plan',
    className: 'border-sky-200 bg-sky-50 text-sky-700',
  },
  professional: {
    label: 'Professional Plan',
    className: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  },
  enterprise: {
    label: 'Enterprise Plan',
    className: 'border-amber-200 bg-amber-50 text-amber-700',
  },
};

const AGENCY_STATUS_CONFIG: Record<
  Agency['status'],
  { label: string; className: string; dotClass: string }
> = {
  active: {
    label: 'Active',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dotClass: 'bg-emerald-500',
  },
  inactive: {
    label: 'Inactive',
    className: 'border-[#e1e6dc] bg-slate-100 text-[#546359]',
    dotClass: 'bg-slate-400',
  },
  suspended: {
    label: 'Suspended',
    className: 'border-rose-200 bg-rose-50 text-rose-700',
    dotClass: 'bg-rose-500',
  },
};

const profileSchema = z.object({
  salutation: z.string().trim().max(20).optional().or(z.literal('')),
  name: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  email: z.string().trim().email(),
  phone: z.string().trim().max(30, 'Phone number is too long').optional().or(z.literal('')),
  avatar: z
    .string()
    .trim()
    .optional()
    .or(z.literal('')),
  profession: z.string().trim().max(80).optional().or(z.literal('')),
  department: z.string().trim().max(80).optional().or(z.literal('')),
  gender: z.string().trim().max(30).optional().or(z.literal('')),
  dateOfBirth: z.string().trim().optional().or(z.literal('')),
  joiningDate: z.string().trim().optional().or(z.literal('')),
  country: z.string().trim().max(60).optional().or(z.literal('')),
  phoneCode: z.string().trim().max(10).optional().or(z.literal('')),
  language: z.string().trim().max(40).optional().or(z.literal('')),
  slackMemberId: z.string().trim().max(60).optional().or(z.literal('')),
  maritalStatus: z.string().trim().max(30).optional().or(z.literal('')),
  anniversaryDate: z.string().trim().optional().or(z.literal('')),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  emailNotifications: z.boolean().optional(),
  googleCalendarEnabled: z.boolean().optional(),
  location: z.string().trim().max(100).optional().or(z.literal('')),
  skills: z.string().trim().max(200).optional().or(z.literal('')),
  portfolioUrl: z
    .string()
    .trim()
    .url('Please enter a valid URL (e.g. https://...)')
    .optional()
    .or(z.literal('')),
  bio: z.string().trim().max(500).optional().or(z.literal('')),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(6, 'New password must be at least 6 characters'),
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New passwords do not match',
    path: ['confirmPassword'],
  });

type PasswordFormValues = z.infer<typeof passwordSchema>;

const agencySchema = z.object({
  agencyName: z.string().trim().min(2, 'Agency name must be at least 2 characters'),
  email: z.string().trim().email('Please enter a valid contact email'),
  phone: z.string().trim().max(30, 'Phone number is too long').optional().or(z.literal('')),
  website: z
    .string()
    .trim()
    .url('Please enter a valid website URL (e.g. https://example.com)')
    .optional()
    .or(z.literal('')),
  address: z.string().trim().max(300, 'Address is too long').optional().or(z.literal('')),
  description: z
    .string()
    .trim()
    .max(1000, 'Description must be 1000 characters or fewer')
    .optional()
    .or(z.literal('')),
});

type AgencyFormValues = z.infer<typeof agencySchema>;

function getInitials(name?: string): string {
  if (!name) return 'U';
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function getErrorMessage(error: unknown, fallback: string): string {
  const err = error as {
    response?: { data?: { error?: string; message?: string } };
    message?: string;
  };
  return (
    err?.response?.data?.error ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-6">
      <Card className="border-[#e1e6dc] shadow-xs">
        <CardHeader>
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-72" />
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center gap-4">
            <Skeleton className="h-16 w-16 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-48" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </CardContent>
      </Card>
      <Card className="border-[#e1e6dc] shadow-xs">
        <CardHeader>
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-4 w-64" />
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-10 w-full max-w-md" />
          <Skeleton className="h-10 w-full max-w-md" />
          <Skeleton className="h-10 w-full max-w-md" />
        </CardContent>
      </Card>
    </div>
  );
}

function AgencySkeleton() {
  return (
    <Card className="border-[#e1e6dc] shadow-xs">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-72" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-6 w-28 rounded-full" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-24 w-full" />
      </CardContent>
    </Card>
  );
}

export default function SettingsPage() {
  const user = useAuthStore((state) => state.user) as ExtendedUser | null;
  const isAuthLoading = useAuthStore((state) => state.isLoading);
  const setUser = useAuthStore((state) => state.setUser);
  const queryClient = useQueryClient();

  const isAgencyAdmin = user?.role === 'super_admin' || user?.role === 'agency_admin';
  const canEditAgency = user?.role === 'super_admin';
  const roleBadge = user?.role ? ROLE_CONFIG[user.role] : null;

  const [activeTab, setActiveTab] = useState('profile');
  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get('tab');
    if (tab) setActiveTab(tab);
  }, []);
  const [settingsSearch, setSettingsSearch] = useState('');
  const [profileSubTab, setProfileSubTab] = useState<'profile' | 'emergency' | 'documents'>(
    'profile'
  );
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Profile Form
  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      salutation: 'Mr',
      name: '',
      email: '',
      phone: '',
      avatar: '',
      profession: '',
      department: '',
      gender: '',
      dateOfBirth: '',
      joiningDate: '',
      country: 'India',
      phoneCode: '+91',
      language: 'English',
      slackMemberId: '',
      maritalStatus: '',
      anniversaryDate: '',
      address: '',
      emailNotifications: true,
      googleCalendarEnabled: false,
      location: '',
      skills: '',
      portfolioUrl: '',
      bio: '',
    },
  });

  useEffect(() => {
    if (user) {
      const dobStr = user.dateOfBirth
        ? new Date(user.dateOfBirth).toISOString().slice(0, 10)
        : '';
      const annivStr = user.anniversaryDate
        ? new Date(user.anniversaryDate).toISOString().slice(0, 10)
        : '';
      const joiningSource = user.joiningDate || user.createdAt;
      const joiningStr = joiningSource
        ? new Date(joiningSource).toISOString().slice(0, 10)
        : '';
      profileForm.reset({
        salutation: user.salutation ?? 'Mr',
        name: user.name ?? '',
        email: user.email ?? '',
        phone: user.phone ?? '',
        avatar: user.avatar ?? '',
        profession: user.profession ?? '',
        department: user.department ?? '',
        gender: user.gender ?? '',
        dateOfBirth: dobStr,
        joiningDate: joiningStr,
        country: user.country ?? 'India',
        phoneCode: user.phoneCode ?? '+91',
        language: user.language ?? 'English',
        slackMemberId: user.slackMemberId ?? '',
        maritalStatus: user.maritalStatus ?? '',
        anniversaryDate: annivStr,
        address: user.address ?? '',
        emailNotifications: user.emailNotifications ?? true,
        googleCalendarEnabled: user.googleCalendarEnabled ?? false,
        location: user.location ?? '',
        skills: user.skills ?? '',
        portfolioUrl: user.portfolioUrl ?? '',
        bio: user.bio ?? '',
      });
    }
  }, [user, profileForm]);

  const avatarPreview = profileForm.watch('avatar');
  const namePreview = profileForm.watch('name');

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append('avatar', file);
      const res = await api.post('/auth/avatar', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const updatedUser = res?.data?.data;
      if (!updatedUser?.avatar) {
        toast.error('Upload succeeded but no image URL was returned');
        return;
      }
      profileForm.setValue('avatar', updatedUser.avatar, { shouldDirty: true, shouldValidate: true });
      setUser(updatedUser);
      queryClient.invalidateQueries({ queryKey: ['team'] });
      toast.success('Profile photo uploaded');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to upload profile photo'));
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleAvatarRemove = async () => {
    setUploadingAvatar(true);
    try {
      profileForm.setValue('avatar', '', { shouldDirty: true, shouldValidate: true });
      const saveRes = await api.put('/auth/profile', { avatar: '' });
      const updatedUser =
        saveRes?.data?.data?.user ||
        saveRes?.data?.data ||
        (user ? { ...user, avatar: '' } : null);
      if (updatedUser) {
        setUser(updatedUser);
      }
      queryClient.invalidateQueries({ queryKey: ['team'] });
      toast.success('Profile photo removed');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to remove profile photo'));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const updateProfileMutation = useMutation({
    mutationFn: async (values: ProfileFormValues) => {
      const payload = {
        salutation: values.salutation || 'Mr',
        name: values.name,
        email: values.email,
        phone: values.phone || '',
        avatar: values.avatar || '',
        profession: values.profession || '',
        department: values.department || '',
        gender: values.gender || '',
        dateOfBirth: values.dateOfBirth || null,
        joiningDate: values.joiningDate || null,
        country: values.country || 'India',
        location: values.location || '',
        skills: values.skills || '',
        portfolioUrl: values.portfolioUrl || '',
        bio: values.bio || '',
      };
      const res = await api.put('/auth/profile', payload);
      return res.data;
    },
    onSuccess: (res, variables) => {
      const updatedUser: ExtendedUser | null =
        res?.data?.user || res?.data || res?.user || (user ? { ...user, ...variables } : null);
      if (updatedUser) {
        setUser(updatedUser);
      }
      queryClient.invalidateQueries({ queryKey: ['team'] });
      toast.success('Profile updated successfully');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Failed to update profile'));
    },
  });

  // Password Form
  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const updatePasswordMutation = useMutation({
    mutationFn: async (values: PasswordFormValues) => {
      const res = await api.put('/auth/password', {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      return res.data;
    },
    onSuccess: () => {
      passwordForm.reset();
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      toast.success('Password updated successfully');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Failed to update password'));
    },
  });

  // Agency Query & Form
  const agencyQuery = useQuery<AgencyDetails>({
    queryKey: ['agency'],
    queryFn: async () => {
      const res = await api.get('/agency');
      return res.data?.data ?? res.data;
    },
    enabled: !!user && isAgencyAdmin,
  });

  const agencyForm = useForm<AgencyFormValues>({
    resolver: zodResolver(agencySchema),
    defaultValues: {
      agencyName: '',
      email: '',
      phone: '',
      website: '',
      address: '',
      description: '',
    },
  });

  useEffect(() => {
    if (agencyQuery.data) {
      agencyForm.reset({
        agencyName: agencyQuery.data.agencyName ?? '',
        email: agencyQuery.data.email ?? '',
        phone: agencyQuery.data.phone ?? '',
        website: agencyQuery.data.website ?? '',
        address: agencyQuery.data.address ?? '',
        description: agencyQuery.data.description ?? '',
      });
    }
  }, [agencyQuery.data, agencyForm]);

  const updateAgencyMutation = useMutation({
    mutationFn: async (values: AgencyFormValues) => {
      const res = await api.put('/agency', {
        agencyName: values.agencyName,
        email: values.email,
        phone: values.phone || '',
        website: values.website || '',
        address: values.address || '',
        description: values.description || '',
      });
      return res.data;
    },
    onSuccess: (res) => {
      const updated = res?.data ?? res;
      if (updated) {
        queryClient.setQueryData(['agency'], updated);
      } else {
        queryClient.invalidateQueries({ queryKey: ['agency'] });
      }
      toast.success('Agency settings updated successfully');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Failed to update agency settings'));
    },
  });

  const toggleTaskApprovalMutation = useMutation({
    mutationFn: async (enabled: boolean) => {
      const res = await api.put('/agency', { taskApprovalEnabled: enabled });
      return res.data;
    },
    onSuccess: (res, enabled) => {
      const updated = res?.data ?? res;
      if (updated) {
        queryClient.setQueryData(['agency'], updated);
      }
      queryClient.setQueryData(
        ['agency', 'features'],
        (prev: Record<string, boolean> | undefined) => ({
          ...(prev || {}),
          taskApprovalEnabled: enabled,
        })
      );
      queryClient.invalidateQueries({ queryKey: ['agency'] });
      queryClient.invalidateQueries({ queryKey: ['work'] });
      toast.success(
        enabled
          ? 'Task Approval workflow turned ON'
          : 'Task Approval workflow turned OFF'
      );
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Failed to update Task Approval setting'));
    },
  });

  const toggleManagerLiveTimelineMutation = useMutation({
    mutationFn: async (enabled: boolean) => {
      const res = await api.put('/agency', { managerLiveTimelineEnabled: enabled });
      return res.data;
    },
    onSuccess: (res, enabled) => {
      const updated = res?.data ?? res;
      if (updated) {
        queryClient.setQueryData(['agency'], updated);
      }
      queryClient.setQueryData(
        ['agency', 'features'],
        (prev: Record<string, boolean> | undefined) => ({
          ...(prev || {}),
          managerLiveTimelineEnabled: enabled,
        })
      );
      queryClient.invalidateQueries({ queryKey: ['agency'] });
      toast.success(
        enabled
          ? 'Manager Live Timeline turned ON'
          : 'Manager Live Timeline turned OFF'
      );
    },
    onError: (error) => {
      toast.error(
        getErrorMessage(error, 'Failed to update Manager Live Timeline setting')
      );
    },
  });

  const agency = agencyQuery.data;
  const isManagerUser = isManager(user?.role);
  const [showClientBadge, setShowClientBadge] = useManagerClientBadge(isManagerUser);
  const canUseTrash = canDeletePlans(user?.role);
  const canPurgeTrash = canPermanentDelete(user?.role);

  const trashQuery = useQuery({
    queryKey: ['posts', 'settings-trash'],
    queryFn: () => postsApi.getPosts({ onlyDeleted: true, limit: 50 }),
    enabled: Boolean(user?._id && canUseTrash),
  });

  const trashedPosts: Array<
    Omit<Post, 'clientId'> & {
      clientId?: string | { _id: string; name?: string; companyName?: string };
    }
  > = trashQuery.data?.data ?? [];

  const restorePostMutation = useMutation({
    mutationFn: (id: string) => postsApi.restorePosts([id]),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      toast.success('Post restored from Trash');
    },
    onError: (err) => toast.error(getErrorMessage(err, 'Failed to restore post')),
  });

  const permanentDeleteMutation = useMutation({
    mutationFn: (id: string) => postsApi.permanentDeletePosts([id]),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      toast.success('Post permanently deleted');
    },
    onError: (err) => toast.error(getErrorMessage(err, 'Failed to permanently delete post')),
  });
  const planConfig = agency?.subscriptionPlan
    ? PLAN_CONFIG[agency.subscriptionPlan]
    : PLAN_CONFIG.free;
  const statusConfig = agency?.status
    ? AGENCY_STATUS_CONFIG[agency.status]
    : AGENCY_STATUS_CONFIG.active;

  const navItems = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      subtitle?: string;
      description: string;
      icon: typeof UserIcon;
      adminBadge?: boolean;
    }> = [
      {
        id: 'profile',
        label: 'My Profile',
        description: 'Manage your personal profile, emergency contacts, and documents.',
        icon: UserIcon,
      },
      {
        id: 'security',
        label: 'Security Changes',
        description: 'Update your account password and keep your login secure.',
        icon: KeyRound,
      },
    ];

    if (isAgencyAdmin) {
      items.push(
        {
          id: 'agency',
          label: 'Company Settings',
          subtitle: 'Agency Workspace',
          description: 'Manage the company details associated with your agency workspace.',
          icon: Building2,
          adminBadge: true,
        },
        {
          id: 'address',
          label: 'Business Address',
          description: 'Manage office addresses and choose the default for company documents.',
          icon: MapPin,
          adminBadge: true,
        },
        {
          id: 'tasks',
          label: 'Task Settings',
          description: 'Set task defaults, reminders, workflow toggles, and client visibility.',
          icon: CheckSquare,
          adminBadge: true,
        },
        {
          id: 'roles',
          label: 'Roles & Permissions',
          description: 'Manage roles and choose what each role can do across KVT Planner.',
          icon: ShieldCheck,
          adminBadge: true,
        },
        {
          id: 'ai',
          label: 'AI Settings',
          description: 'Configure AI providers, model routing, and monthly usage limits.',
          icon: Bot,
          adminBadge: true,
        },
        {
          id: 'notifications',
          label: 'Notification Settings',
          description: 'Configure Email SMTP, Slack, Push, and real-time notification channels.',
          icon: Bell,
          adminBadge: true,
        }
      );
    }

    if (canEditAgency) {
      items.push({
        id: 'backup',
        label: 'Database Backup',
        description: 'Schedule database snapshots and download or create manual backups.',
        icon: Database,
        adminBadge: true,
      });
    }

    items.push({
      id: 'trash',
      label: 'Trash',
      description: 'Restore soft-deleted content plans or permanently remove them.',
      icon: Trash2,
    });

    return items;
  }, [isAgencyAdmin, canEditAgency]);

  const filteredNavItems = useMemo(() => {
    const q = settingsSearch.trim().toLowerCase();
    if (!q) return navItems;
    return navItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(q))
    );
  }, [navItems, settingsSearch]);

  const currentNavItem =
    navItems.find((item) => item.id === activeTab) || navItems[0];

  return (
    <div className="-m-4 sm:-m-6">
      <div className="flex min-h-[calc(100vh-64px)] flex-col bg-[#f8f9fa] lg:flex-row">
        {/* Left Settings Sub-Sidebar */}
        <aside className="w-full shrink-0 border-b border-[#e5e7eb] bg-[#fefffb] p-4 lg:w-[240px] lg:border-r lg:border-b-0">
          <div className="space-y-3">
            <div className="flex items-center justify-between px-2">
              <h1 className="text-base font-bold tracking-tight text-[#1d2d22]">Settings</h1>
              {roleBadge ? (
                <Badge
                  variant="outline"
                  className={cn('px-2 py-0.5 text-[10px] font-medium', roleBadge.className)}
                >
                  {roleBadge.label}
                </Badge>
              ) : isAuthLoading ? (
                <Skeleton className="h-5 w-20 rounded-full" />
              ) : null}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#647367]" />
              <Input
                value={settingsSearch}
                onChange={(e) => setSettingsSearch(e.target.value)}
                placeholder="Search settings..."
                className="h-9 border-[#d5ded1] bg-[#fefffb] pl-8 text-xs"
              />
            </div>
          </div>

          <nav className="mt-4 flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-visible lg:pb-0">
            {filteredNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentNavItem.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={cn(
                    'relative flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs transition-colors lg:w-full',
                    isActive
                      ? 'bg-[#e7f0e3]/80 font-semibold text-[#1d2d22]'
                      : 'font-medium text-[#546359] hover:bg-[#fefffb] hover:text-[#1d2d22]'
                  )}
                >
                  {isActive && (
                    <span className="absolute top-1.5 bottom-1.5 left-0 hidden w-[3px] rounded-r bg-[#244530] lg:block" />
                  )}
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isActive ? 'text-[#244530]' : 'text-[#647367]'
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{item.label}</span>
                    {item.subtitle && (
                      <span className="block truncate text-[10px] font-normal text-[#647367]">
                        {item.subtitle}
                      </span>
                    )}
                  </span>
                  {item.id === 'backup' && (
                    <Lock className="h-3.5 w-3.5 shrink-0 text-[#647367]" />
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Content Area */}
        <div className="min-w-0 flex-1 p-5 sm:p-6">
          <div className="mb-6 space-y-2 border-b border-[#e1e6dc] pb-4">
            <div className="flex items-center gap-1.5 text-xs text-[#647367]">
              <span>Settings</span>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="font-medium text-[#1d2d22]">{currentNavItem.label}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold tracking-tight text-[#1d2d22]">
                {currentNavItem.label}
              </h2>
              {currentNavItem.adminBadge && (
                <Badge
                  variant="outline"
                  className="gap-1 border-[#c8dec0] bg-[#e7f0e3] text-[11px] font-medium text-[#244530]"
                >
                  <ShieldCheck className="h-3 w-3" />
                  {canEditAgency ? 'Super Admin' : 'Admin'}
                </Badge>
              )}
            </div>
            <p className="text-sm text-[#546359]">{currentNavItem.description}</p>
          </div>

          <Tabs value={currentNavItem.id} onValueChange={setActiveTab} className="space-y-6">
            <TabsList className="hidden" />

        {/* Tab 1: My Profile */}
        <TabsContent value="profile" className="space-y-6">
          {isAuthLoading && !user ? (
            <ProfileSkeleton />
          ) : !user ? (
            <Card className="border-rose-200 bg-rose-50/40">
              <CardContent className="flex items-center gap-3 py-6 text-sm text-rose-700">
                <AlertCircle className="h-5 w-5 shrink-0" />
                <span>Unable to load your profile information. Please refresh the page.</span>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="overflow-hidden rounded-[12px] border border-[#e5e7eb] bg-white">
                {/* Underline Sub-Tabs (Profile | Emergency Contacts | Documents) */}
                <div className="flex h-[52px] items-center gap-6 border-b border-[#e5e7eb] px-6">
                  {(
                    [
                      { key: 'profile', label: 'Profile' },
                      { key: 'emergency', label: 'Emergency Contacts' },
                      { key: 'documents', label: 'Documents' },
                    ] as const
                  ).map((sub) => {
                    const activeSub = profileSubTab === sub.key;
                    return (
                      <button
                        key={sub.key}
                        type="button"
                        onClick={() => setProfileSubTab(sub.key)}
                        className={cn(
                          'relative flex h-[52px] items-center px-0.5 text-[14px] transition-colors',
                          activeSub
                            ? 'font-semibold text-[#166534]'
                            : 'font-medium text-[#4e5e54] hover:text-[#1d2d22]'
                        )}
                      >
                        {sub.label}
                        {activeSub && (
                          <span className="absolute right-0 bottom-0 left-0 h-[2px] bg-[#16a34a]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {profileSubTab === 'emergency' ? (
                  <div className="p-6">
                    <EmergencyContactsPanel
                      contacts={user.emergencyContacts || []}
                      saving={updateProfileMutation.isPending}
                      onSave={(emergencyContacts) =>
                        updateProfileMutation.mutate({ emergencyContacts } as never)
                      }
                    />
                  </div>
                ) : profileSubTab === 'documents' ? (
                  <div className="p-6">
                    <DocumentsPanel
                      documents={user.documents || []}
                      saving={updateProfileMutation.isPending}
                      onSave={(documents) =>
                        updateProfileMutation.mutate({ documents } as never)
                      }
                    />
                  </div>
                ) : (
                  <form
                    onSubmit={profileForm.handleSubmit((values) =>
                      updateProfileMutation.mutate(values)
                    )}
                    className="space-y-5 p-6"
                  >
                    {/* Profile Picture Dashed Dropzone */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <Label className="text-[13px] font-medium text-[#1d2d22]">
                          Profile Picture
                        </Label>
                        <span
                          title="Click the box below to upload a new profile photo"
                          className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#97a39a] text-[10px] font-semibold text-[#4e5e54]"
                        >
                          ?
                        </span>
                      </div>

                      <div className="relative flex h-[120px] w-full items-center justify-center rounded-[10px] border border-dashed border-[#d2ddd5] bg-[#f8faf9]">
                        <label className="group relative cursor-pointer">
                          <Avatar className="h-[82px] w-[82px] rounded-[10px] border border-[#e5e7eb] transition group-hover:opacity-85">
                            <AvatarImage
                              src={resolveAvatarUrl(avatarPreview) || undefined}
                              alt={namePreview || user.name}
                              className="rounded-[10px] object-cover"
                            />
                            <AvatarFallback className="rounded-[10px] bg-[#e7f0e3] text-lg font-semibold text-[#244530]">
                              {getInitials(namePreview || user.name)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="absolute inset-0 flex items-center justify-center rounded-[10px] bg-slate-900/45 text-white opacity-0 transition group-hover:opacity-100">
                            {uploadingAvatar ? (
                              <Loader2 className="h-5 w-5 animate-spin" />
                            ) : (
                              <Upload className="h-5 w-5" />
                            )}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleAvatarUpload}
                            disabled={uploadingAvatar}
                            className="hidden"
                          />
                        </label>
                        {avatarPreview && (
                          <button
                            type="button"
                            disabled={uploadingAvatar}
                            onClick={handleAvatarRemove}
                            className="absolute right-3 bottom-2.5 rounded-md border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Row 1: Your Name | Your Email * | Your Password */}
                    <div className="grid gap-4 md:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="profile-name" className="text-[13px] font-medium text-[#1d2d22]">
                          Your Name
                        </Label>
                        <div className="flex h-[40px] overflow-hidden rounded-[10px] border border-[#e5e7eb] bg-white">
                          <select
                            aria-label="Salutation"
                            className="h-full border-r border-[#e5e7eb] bg-[#f8f9fa] px-2.5 text-[13px] font-medium text-[#1d2d22] focus:outline-none"
                            {...profileForm.register('salutation')}
                          >
                            <option value="Mr">Mr</option>
                            <option value="Ms">Ms</option>
                            <option value="Mrs">Mrs</option>
                            <option value="Dr">Dr</option>
                          </select>
                          <input
                            id="profile-name"
                            placeholder="Siddharth Singh"
                            className="min-w-0 flex-1 bg-transparent px-3 text-[13px] text-[#1d2d22] focus:outline-none"
                            {...profileForm.register('name')}
                          />
                        </div>
                        {profileForm.formState.errors.name && (
                          <p className="text-xs text-rose-600">
                            {profileForm.formState.errors.name.message}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="profile-email" className="text-[13px] font-medium text-[#1d2d22]">
                          Your Email <span className="font-semibold text-[#b42318]">*</span>
                        </Label>
                        <Input
                          id="profile-email"
                          type="email"
                          className="h-[40px] rounded-[10px] border-[#e5e7eb] text-[13px]"
                          {...profileForm.register('email')}
                        />
                        {profileForm.formState.errors.email && (
                          <p className="text-xs text-rose-600">
                            {profileForm.formState.errors.email.message}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[13px] font-medium text-[#1d2d22]">
                          Your Password
                        </Label>
                        <button
                          type="button"
                          onClick={() => setActiveTab('security')}
                          className="flex h-[40px] w-full items-center justify-between rounded-[10px] border border-[#e5e7eb] bg-white px-3 text-left text-[12px] text-[#5d6b62] hover:bg-[#f8f9fa]"
                        >
                          <span>Must have at least 8 characters</span>
                          <KeyRound className="h-3.5 w-3.5 text-[#647367]" />
                        </button>
                        <p className="text-[11px] text-[#647367]">
                          Leave blank to keep the current password.
                        </p>
                      </div>
                    </div>

                    {/* Row 2: Receive email notifications? | Enable Google Calendar */}
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <Label className="text-[13px] font-medium text-[#1d2d22]">
                          Receive email notifications?
                        </Label>
                        <div className="flex items-center gap-5 pt-1">
                          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#1d2d22]">
                            <input
                              type="radio"
                              checked={Boolean(profileForm.watch('emailNotifications'))}
                              onChange={() => profileForm.setValue('emailNotifications', true)}
                              className="h-4 w-4 accent-[#244530]"
                            />
                            Enable
                          </label>
                          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#1d2d22]">
                            <input
                              type="radio"
                              checked={!profileForm.watch('emailNotifications')}
                              onChange={() => profileForm.setValue('emailNotifications', false)}
                              className="h-4 w-4 accent-[#244530]"
                            />
                            Disable
                          </label>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label className="text-[13px] font-medium text-[#1d2d22]">
                          Enable Google Calendar
                        </Label>
                        <div className="flex items-center gap-5 pt-1">
                          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#1d2d22]">
                            <input
                              type="radio"
                              checked={Boolean(profileForm.watch('googleCalendarEnabled'))}
                              onChange={() => profileForm.setValue('googleCalendarEnabled', true)}
                              className="h-4 w-4 accent-[#244530]"
                            />
                            Yes
                          </label>
                          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#1d2d22]">
                            <input
                              type="radio"
                              checked={!profileForm.watch('googleCalendarEnabled')}
                              onChange={() => profileForm.setValue('googleCalendarEnabled', false)}
                              className="h-4 w-4 accent-[#244530]"
                            />
                            No
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Row 3: Country | Mobile | Change Language */}
                    <div className="grid gap-4 md:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="profile-country" className="text-[13px] font-medium text-[#1d2d22]">
                          Country
                        </Label>
                        <Input
                          id="profile-country"
                          placeholder="India"
                          className="h-[40px] rounded-[10px] border-[#e5e7eb] text-[13px]"
                          {...profileForm.register('country')}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="profile-phone" className="text-[13px] font-medium text-[#1d2d22]">
                          Mobile
                        </Label>
                        <div className="flex h-[40px] overflow-hidden rounded-[10px] border border-[#e5e7eb] bg-white">
                          <input
                            aria-label="Phone code"
                            className="w-[60px] border-r border-[#e5e7eb] bg-[#f8f9fa] px-2.5 text-center text-[13px] font-medium text-[#1d2d22] focus:outline-none"
                            {...profileForm.register('phoneCode')}
                          />
                          <input
                            id="profile-phone"
                            placeholder="9874940555"
                            className="min-w-0 flex-1 bg-transparent px-3 text-[13px] text-[#1d2d22] focus:outline-none"
                            {...profileForm.register('phone')}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="profile-language" className="text-[13px] font-medium text-[#1d2d22]">
                          Change Language
                        </Label>
                        <select
                          id="profile-language"
                          className="flex h-[40px] w-full rounded-[10px] border border-[#e5e7eb] bg-white px-3 text-[13px] text-[#1d2d22] focus:outline-none"
                          {...profileForm.register('language')}
                        >
                          <option value="English">English</option>
                          <option value="Hindi">Hindi</option>
                        </select>
                      </div>
                    </div>

                    {/* Row 4: Gender | Date of Birth | Slack Member ID */}
                    <div className="grid gap-4 md:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="profile-gender" className="text-[13px] font-medium text-[#1d2d22]">
                          Gender
                        </Label>
                        <select
                          id="profile-gender"
                          className="flex h-[40px] w-full rounded-[10px] border border-[#e5e7eb] bg-white px-3 text-[13px] text-[#1d2d22] focus:outline-none"
                          {...profileForm.register('gender')}
                        >
                          <option value="">Not specified</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="profile-dob" className="text-[13px] font-medium text-[#1d2d22]">
                          Date of Birth
                        </Label>
                        <Input
                          id="profile-dob"
                          type="date"
                          className="h-[40px] rounded-[10px] border-[#e5e7eb] text-[13px]"
                          {...profileForm.register('dateOfBirth')}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="profile-slack" className="text-[13px] font-medium text-[#1d2d22]">
                          Slack Member ID
                        </Label>
                        <div className="flex h-[40px] overflow-hidden rounded-[10px] border border-[#e5e7eb] bg-white">
                          <span className="flex items-center border-r border-[#e5e7eb] bg-[#f8f9fa] px-3 text-[13px] font-medium text-[#5d6b62]">
                            @
                          </span>
                          <input
                            id="profile-slack"
                            placeholder="e.g. U012ABC34"
                            className="min-w-0 flex-1 bg-transparent px-3 text-[13px] text-[#1d2d22] focus:outline-none"
                            {...profileForm.register('slackMemberId')}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Row 5: Marital Status | Marriage Anniversary Date */}
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="profile-marital" className="text-[13px] font-medium text-[#1d2d22]">
                          Marital Status
                        </Label>
                        <select
                          id="profile-marital"
                          className="flex h-[40px] w-full rounded-[10px] border border-[#e5e7eb] bg-white px-3 text-[13px] text-[#1d2d22] focus:outline-none"
                          {...profileForm.register('maritalStatus')}
                        >
                          <option value="">Not specified</option>
                          <option value="Single">Single</option>
                          <option value="Married">Married</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="profile-anniversary" className="text-[13px] font-medium text-[#1d2d22]">
                          Marriage Anniversary Date
                        </Label>
                        <Input
                          id="profile-anniversary"
                          type="date"
                          className="h-[40px] rounded-[10px] border-[#e5e7eb] text-[13px]"
                          {...profileForm.register('anniversaryDate')}
                        />
                      </div>
                    </div>

                    {/* Profession / Job Title | Department / Team */}
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="profile-profession" className="text-[13px] font-medium text-[#1d2d22]">
                          Profession / Job Title
                        </Label>
                        <Input
                          id="profile-profession"
                          placeholder="e.g. Graphic Designer & SMM"
                          className="h-[40px] rounded-[10px] border-[#e5e7eb] text-[13px]"
                          {...profileForm.register('profession')}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="profile-department" className="text-[13px] font-medium text-[#1d2d22]">
                          Department / Team
                        </Label>
                        <Input
                          id="profile-department"
                          placeholder="e.g. Social Media"
                          className="h-[40px] rounded-[10px] border-[#e5e7eb] text-[13px]"
                          {...profileForm.register('department')}
                        />
                      </div>
                    </div>

                    {/* Row 6: Your Address */}
                    <div className="space-y-1.5">
                      <Label htmlFor="profile-address" className="text-[13px] font-medium text-[#1d2d22]">
                        Your Address
                      </Label>
                      <Textarea
                        id="profile-address"
                        rows={3}
                        placeholder="e.g. 132, My Street, Kingston, New York 12401"
                        className="rounded-[10px] border-[#e5e7eb] text-[13px]"
                        {...profileForm.register('address')}
                      />
                    </div>

                    {/* Row 7: About */}
                    <div className="space-y-1.5">
                      <Label htmlFor="profile-bio" className="text-[13px] font-medium text-[#1d2d22]">
                        About
                      </Label>
                      <Textarea
                        id="profile-bio"
                        rows={3}
                        placeholder="Write a short bio about your experience and responsibilities..."
                        className="rounded-[10px] border-[#e5e7eb] text-[13px]"
                        {...profileForm.register('bio')}
                      />
                    </div>

                    <div className="flex justify-end pt-2">
                      <Button
                        type="submit"
                        disabled={updateProfileMutation.isPending}
                        className="gap-2 bg-[#244530] px-5 text-white hover:bg-[#1d2d22]"
                      >
                        {updateProfileMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4" />
                        )}
                        Save
                      </Button>
                    </div>
                  </form>
                )}
              </div>

              {isManagerUser && (
                <Card className="border-[#e1e6dc] shadow-xs">
                  <CardHeader>
                    <CardTitle className="text-lg">Workspace Preferences</CardTitle>
                    <CardDescription>
                      Customize how client badges appear on your Content Plans, Task Approvals, and Workspace cards.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-[#546359]">
                      When turned <strong>ON</strong>, the client name badge will also appear alongside uploaded client logos.
                    </p>
                    <ManagerClientBadgeToggle
                      checked={showClientBadge}
                      onCheckedChange={setShowClientBadge}
                      id="settings-manager-client-badge-toggle"
                    />
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </TabsContent>

        {/* Tab 2: Security Changes */}
        <TabsContent value="security" className="space-y-6">
          <Card className="border-[#e1e6dc] shadow-xs">
            <CardHeader>
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-[#546359]" />
                <CardTitle className="text-lg">Change Password</CardTitle>
              </div>
              <CardDescription>
                Keep your account secure with a strong password.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={passwordForm.handleSubmit((values) =>
                  updatePasswordMutation.mutate(values)
                )}
                className="max-w-md space-y-4"
              >
                    <div className="space-y-2">
                      <Label htmlFor="current-password">Current Password</Label>
                      <div className="relative">
                        <Input
                          id="current-password"
                          type={showCurrentPassword ? 'text' : 'password'}
                          placeholder="Enter current password"
                          className="pr-10"
                          {...passwordForm.register('currentPassword')}
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPassword((prev) => !prev)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#546359]"
                          aria-label={
                            showCurrentPassword
                              ? 'Hide current password'
                              : 'Show current password'
                          }
                        >
                          {showCurrentPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                      {passwordForm.formState.errors.currentPassword && (
                        <p className="text-xs text-rose-600">
                          {passwordForm.formState.errors.currentPassword.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="new-password">New Password</Label>
                      <div className="relative">
                        <Input
                          id="new-password"
                          type={showNewPassword ? 'text' : 'password'}
                          placeholder="At least 6 characters"
                          className="pr-10"
                          {...passwordForm.register('newPassword')}
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword((prev) => !prev)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#546359]"
                          aria-label={
                            showNewPassword ? 'Hide new password' : 'Show new password'
                          }
                        >
                          {showNewPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                      {passwordForm.formState.errors.newPassword && (
                        <p className="text-xs text-rose-600">
                          {passwordForm.formState.errors.newPassword.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="confirm-password">Confirm New Password</Label>
                      <div className="relative">
                        <Input
                          id="confirm-password"
                          type={showConfirmPassword ? 'text' : 'password'}
                          placeholder="Re-enter new password"
                          className="pr-10"
                          {...passwordForm.register('confirmPassword')}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#546359]"
                          aria-label={
                            showConfirmPassword
                              ? 'Hide confirm password'
                              : 'Show confirm password'
                          }
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                      {passwordForm.formState.errors.confirmPassword && (
                        <p className="text-xs text-rose-600">
                          {passwordForm.formState.errors.confirmPassword.message}
                        </p>
                      )}
                    </div>

                    <div className="pt-2">
                      <Button
                        type="submit"
                        variant="outline"
                        disabled={updatePasswordMutation.isPending}
                        className="gap-2"
                      >
                        {updatePasswordMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <KeyRound className="h-4 w-4" />
                        )}
                        Update Password
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
        </TabsContent>

        {/* Tab 3: Trash */}
        <TabsContent value="trash" className="space-y-6">
          <Card className="border-[#e1e6dc] shadow-xs">
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Trash2 className="h-5 w-5 text-rose-600" />
                  <CardTitle className="text-lg">Trash</CardTitle>
                </div>
                <CardDescription>
                  Soft-deleted content plans can be restored or permanently removed (auto-purged after 30 days).
                </CardDescription>
              </div>
              {canUseTrash && (
                <Link href="/posts?view=trash">
                  <Button variant="outline" size="sm">
                    Open Full Trash View
                  </Button>
                </Link>
              )}
            </CardHeader>
            <CardContent>
              {!canUseTrash ? (
                <p className="rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] px-4 py-8 text-center text-sm text-[#546359]">
                  Only Managers and Admins can view and restore items in Trash.
                </p>
              ) : trashQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-14 w-full rounded-lg" />
                  <Skeleton className="h-14 w-full rounded-lg" />
                </div>
              ) : trashedPosts.length === 0 ? (
                <p className="rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] px-4 py-8 text-center text-sm text-[#546359]">
                  Trash is empty. Deleted content plans will appear here.
                </p>
              ) : (
                <div className="divide-y divide-[#e1e6dc] rounded-lg border border-[#e1e6dc]">
                  {trashedPosts.map((item) => {
                    const clientName =
                      typeof item.clientId === 'object'
                        ? item.clientId?.companyName || item.clientId?.name
                        : '';
                    return (
                      <div
                        key={item._id}
                        className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#1d2d22]">
                            {item.title}
                          </p>
                          <p className="text-xs text-[#546359]">
                            {clientName ? `${clientName} • ` : ''}
                            {item.contentFormat || item.postType}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={restorePostMutation.isPending}
                            onClick={() => restorePostMutation.mutate(item._id)}
                            className="gap-1.5 text-xs"
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-[#244530]" />
                            Restore
                          </Button>
                          {canPurgeTrash && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={permanentDeleteMutation.isPending}
                              onClick={() => permanentDeleteMutation.mutate(item._id)}
                              className="gap-1.5 border-rose-200 text-xs text-rose-700 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete Permanently
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Agency Workspace (Admin Only) */}
        {isAgencyAdmin && (
        <TabsContent value="agency" className="space-y-6">
          {agencyQuery.isLoading ? (
            <AgencySkeleton />
          ) : agencyQuery.isError ? (
            <Card className="border-rose-200 bg-rose-50/40">
              <CardContent className="flex flex-col items-start justify-between gap-4 py-6 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3 text-sm text-rose-700">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <p className="font-medium">Failed to load agency workspace</p>
                    <p className="mt-0.5 text-rose-600/90">
                      {getErrorMessage(
                        agencyQuery.error,
                        'Could not retrieve agency settings.'
                      )}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => agencyQuery.refetch()}
                  className="gap-1.5 border-rose-200 bg-[#fefffb] text-rose-700 hover:bg-rose-50"
                >
                  <RefreshCw className="h-4 w-4" />
                  Retry
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-[#e1e6dc] shadow-xs">
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg">Agency Workspace</CardTitle>
                    <CardDescription>
                      Manage your agency profile, contact details, and subscription status.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant="outline"
                      className={cn('gap-1.5 font-medium', planConfig.className)}
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      {planConfig.label}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={cn('gap-1.5 font-medium', statusConfig.className)}
                    >
                      <span
                        className={cn('h-1.5 w-1.5 rounded-full', statusConfig.dotClass)}
                      />
                      {statusConfig.label}
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                {!isAgencyAdmin && (
                  <div className="flex items-start gap-3 rounded-lg border border-sky-200 bg-sky-50/70 p-4 text-sm text-sky-800">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                    <div>
                      <p className="font-medium">Read-only access</p>
                      <p className="mt-0.5 text-sky-700">
                        Only an Agency Admin can edit workspace settings. Contact your
                        administrator if these details need to be updated.
                      </p>
                    </div>
                  </div>
                )}

                <form
                  onSubmit={agencyForm.handleSubmit((values) => {
                    if (!isAgencyAdmin) return;
                    updateAgencyMutation.mutate(values);
                  })}
                  className="space-y-5"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="agency-name">Agency Name</Label>
                      <Input
                        id="agency-name"
                        placeholder="Acme Creative Studio"
                        disabled={!isAgencyAdmin}
                        {...agencyForm.register('agencyName')}
                      />
                      {agencyForm.formState.errors.agencyName && (
                        <p className="text-xs text-rose-600">
                          {agencyForm.formState.errors.agencyName.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="agency-email">Contact Email</Label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input
                          id="agency-email"
                          type="email"
                          placeholder="hello@agency.com"
                          className="pl-9"
                          disabled={!isAgencyAdmin}
                          {...agencyForm.register('email')}
                        />
                      </div>
                      {agencyForm.formState.errors.email && (
                        <p className="text-xs text-rose-600">
                          {agencyForm.formState.errors.email.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="agency-phone">Phone</Label>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input
                          id="agency-phone"
                          placeholder="+1 (555) 987-6543"
                          className="pl-9"
                          disabled={!isAgencyAdmin}
                          {...agencyForm.register('phone')}
                        />
                      </div>
                      {agencyForm.formState.errors.phone && (
                        <p className="text-xs text-rose-600">
                          {agencyForm.formState.errors.phone.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="agency-website">Website</Label>
                      <div className="relative">
                        <Globe className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input
                          id="agency-website"
                          placeholder="https://agency.com"
                          className="pl-9"
                          disabled={!isAgencyAdmin}
                          {...agencyForm.register('website')}
                        />
                      </div>
                      {agencyForm.formState.errors.website && (
                        <p className="text-xs text-rose-600">
                          {agencyForm.formState.errors.website.message}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="agency-address">Address</Label>
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        id="agency-address"
                        placeholder="123 Market St, Suite 400, San Francisco, CA"
                        className="pl-9"
                        disabled={!isAgencyAdmin}
                        {...agencyForm.register('address')}
                      />
                    </div>
                    {agencyForm.formState.errors.address && (
                      <p className="text-xs text-rose-600">
                        {agencyForm.formState.errors.address.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="agency-description">Description</Label>
                    <Textarea
                      id="agency-description"
                      rows={4}
                      placeholder="Tell clients and team members about your agency..."
                      disabled={!isAgencyAdmin}
                      {...agencyForm.register('description')}
                    />
                    {agencyForm.formState.errors.description && (
                      <p className="text-xs text-rose-600">
                        {agencyForm.formState.errors.description.message}
                      </p>
                    )}
                  </div>

                  {canEditAgency && (
                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        disabled={updateAgencyMutation.isPending}
                        className="gap-2"
                      >
                        {updateAgencyMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4" />
                        )}
                        Save Agency Settings
                      </Button>
                    </div>
                  )}
                </form>
              </CardContent>
            </Card>
          )}

          {canEditAgency && !agencyQuery.isLoading && !agencyQuery.isError && (
            <Card className="border-[#e1e6dc] shadow-xs">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">Task Approval Workflow</CardTitle>
                    <CardDescription>
                      Control whether Task Approvals, Submissions, and Manager Reviews are enabled across your agency workspace.
                    </CardDescription>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                      agency?.taskApprovalEnabled
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-[#e1e6dc] bg-slate-100 text-[#546359]'
                    )}
                  >
                    {agency?.taskApprovalEnabled ? 'ON' : 'OFF'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-[#546359]">
                  When turned <strong>OFF</strong>, Task Approvals and Review actions are hidden from Managers, Admins, and Employees. Turn <strong>ON</strong> whenever your agency needs formal task review &amp; approval.
                </p>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(agency?.taskApprovalEnabled)}
                  disabled={toggleTaskApprovalMutation.isPending}
                  onClick={() =>
                    toggleTaskApprovalMutation.mutate(!Boolean(agency?.taskApprovalEnabled))
                  }
                  className={cn(
                    'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50',
                    agency?.taskApprovalEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-5 w-5 transform rounded-full bg-[#fefffb] shadow-sm transition-transform',
                      agency?.taskApprovalEnabled ? 'translate-x-5' : 'translate-x-0.5'
                    )}
                  />
                </button>
              </CardContent>
            </Card>
          )}

          {canEditAgency && !agencyQuery.isLoading && !agencyQuery.isError && (
            <Card className="border-[#e1e6dc] shadow-xs">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">
                      Manager Live Timeline Visibility
                    </CardTitle>
                    <CardDescription>
                      Allow Managers to view the Live Timeline section (live designer/editor timers &amp; activity) on their Work Monitoring page.
                    </CardDescription>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                      agency?.managerLiveTimelineEnabled
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-[#e1e6dc] bg-slate-100 text-[#546359]'
                    )}
                  >
                    {agency?.managerLiveTimelineEnabled ? 'ON' : 'OFF'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-[#546359]">
                  When turned <strong>OFF</strong>, Managers cannot see the Live Timeline section. Turn <strong>ON</strong> so Managers can monitor live timers &amp; activity for their assigned designers/editors.
                </p>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(agency?.managerLiveTimelineEnabled)}
                  disabled={toggleManagerLiveTimelineMutation.isPending}
                  onClick={() =>
                    toggleManagerLiveTimelineMutation.mutate(
                      !Boolean(agency?.managerLiveTimelineEnabled)
                    )
                  }
                  className={cn(
                    'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50',
                    agency?.managerLiveTimelineEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-5 w-5 transform rounded-full bg-[#fefffb] shadow-sm transition-transform',
                      agency?.managerLiveTimelineEnabled ? 'translate-x-5' : 'translate-x-0.5'
                    )}
                  />
                </button>
              </CardContent>
            </Card>
          )}
        </TabsContent>
        )}

        {isAgencyAdmin && (
          <TabsContent value="ai" className="space-y-6">
            <AiSettingsPanel />
          </TabsContent>
        )}

        {isAgencyAdmin && (
          <TabsContent value="address" className="space-y-6">
            <BusinessAddressPanel
              addresses={agency?.businessAddresses || []}
              canEdit={canEditAgency || isAgencyAdmin}
            />
          </TabsContent>
        )}

        {isAgencyAdmin && (
          <TabsContent value="tasks" className="space-y-6">
            <TaskSettingsPanel
              initialSettings={agency?.taskSettings}
              taskApprovalEnabled={Boolean(agency?.taskApprovalEnabled)}
              managerLiveTimelineEnabled={Boolean(agency?.managerLiveTimelineEnabled)}
              canEdit={canEditAgency || isAgencyAdmin}
            />
          </TabsContent>
        )}

        {isAgencyAdmin && (
          <TabsContent value="roles" className="space-y-6">
            <RolesPermissionsPanel canEdit={canEditAgency || isAgencyAdmin} />
          </TabsContent>
        )}

        {isAgencyAdmin && (
          <TabsContent value="notifications" className="space-y-6">
            <NotificationSettingsPanel />
          </TabsContent>
        )}

        {canEditAgency && (
          <TabsContent value="backup" className="space-y-6">
            <DatabaseBackupPanel />
          </TabsContent>
        )}
      </Tabs>
        </div>
      </div>
    </div>
  );
}
