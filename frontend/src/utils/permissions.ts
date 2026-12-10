import type { UserRole } from '@/types';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  agency_admin: 'Admin',
  manager: 'Manager (SMM / SME)',
  editor_designer: 'Editor / Designer',
  team_member: 'Editor / Designer',
  client: 'Client',
};

export const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  super_admin: 'border-purple-200 bg-purple-50 text-purple-700',
  agency_admin: 'border-blue-200 bg-blue-50 text-blue-700',
  manager: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  editor_designer: 'border-slate-200 bg-slate-100 text-slate-700',
  team_member: 'border-slate-200 bg-slate-100 text-slate-700',
  client: 'border-amber-200 bg-amber-50 text-amber-700',
};

export const isSuperAdmin = (role?: UserRole | string) => role === 'super_admin';

export const isAdmin = (role?: UserRole | string) =>
  role === 'super_admin' || role === 'agency_admin';

export const isManager = (role?: UserRole | string) => role === 'manager';

export const isManagement = (role?: UserRole | string) =>
  role === 'super_admin' || role === 'agency_admin' || role === 'manager';

export const isWorker = (role?: UserRole | string) =>
  role === 'editor_designer' || role === 'team_member';

export const canEditAgencyWorkspace = (role?: UserRole | string) =>
  role === 'super_admin';

export const canManageAdmins = (role?: UserRole | string) =>
  role === 'super_admin';

export const canManageTeam = (role?: UserRole | string) =>
  isAdmin(role);

export const canManageClients = (role?: UserRole | string) =>
  isAdmin(role);

export const canViewClients = (role?: UserRole | string) =>
  isManagement(role);

export const canImportHtml = (role?: UserRole | string) =>
  isManagement(role);

export const canAssignTasks = (role?: UserRole | string) =>
  isManagement(role);

export const canDeletePlans = (role?: UserRole | string) =>
  isManagement(role);

export const canPermanentDelete = (role?: UserRole | string) =>
  isAdmin(role);

export const canViewMonitoring = (role?: UserRole | string) =>
  isManagement(role);

export const canViewReports = (role?: UserRole | string) =>
  isManagement(role);

export const getRoleLabel = (role?: UserRole | string): string => {
  if (!role) return 'Member';
  return ROLE_LABELS[role as UserRole] ?? String(role).replace(/_/g, ' ');
};
