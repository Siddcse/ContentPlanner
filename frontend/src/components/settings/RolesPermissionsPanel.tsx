'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ChevronDown, ChevronRight, Loader2, Save, ShieldCheck, Users } from 'lucide-react';
import { agencyApi } from '@/services/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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

const ROLE_LIST = [
  { key: 'super_admin', label: 'Super Admin' },
  { key: 'agency_admin', label: 'Agency Admin' },
  { key: 'manager', label: 'Project Manager' },
  { key: 'editor_designer', label: 'Employee (Editor / Designer)' },
  { key: 'team_member', label: 'Team Member' },
  { key: 'client', label: 'Client' },
];

const MODULES = [
  { key: 'works', label: 'Works' },
  { key: 'contentPlans', label: 'Content Plans' },
  { key: 'platforms', label: 'Platforms' },
  { key: 'clients', label: 'Clients' },
  { key: 'employees', label: 'Employees' },
  { key: 'reports', label: 'Reports' },
  { key: 'settings', label: 'Settings' },
];

const ACTIONS = ['add', 'view', 'update', 'delete'] as const;

const SCOPE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'added', label: 'Added' },
  { value: 'owned', label: 'Owned' },
  { value: 'added_owned', label: 'Added & Owned' },
  { value: 'none', label: 'None' },
];

interface RolesPermissionsPanelProps {
  canEdit: boolean;
}

export function RolesPermissionsPanel({ canEdit }: RolesPermissionsPanelProps) {
  const queryClient = useQueryClient();
  const [expandedRole, setExpandedRole] = useState<string>('manager');
  const [matrix, setMatrix] = useState<Record<string, Record<string, Record<string, string>>>>({});

  const query = useQuery({
    queryKey: ['settings', 'roles-permissions'],
    queryFn: () => agencyApi.getRolesPermissions(),
  });

  useEffect(() => {
    const data = query.data?.data;
    if (data?.permissions) {
      setMatrix(data.permissions);
    }
  }, [query.data]);

  const saveMutation = useMutation({
    mutationFn: () => agencyApi.updateRolesPermissions(matrix),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings', 'roles-permissions'] });
      toast.success('Role permissions saved');
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to update role permissions';
      toast.error(msg);
    },
  });

  const memberCounts: Record<string, number> = query.data?.data?.memberCounts || {};

  const updateCell = (roleKey: string, modKey: string, action: string, val: string) => {
    setMatrix((prev) => ({
      ...prev,
      [roleKey]: {
        ...(prev[roleKey] || {}),
        [modKey]: {
          ...((prev[roleKey] || {})[modKey] || {}),
          [action]: val,
        },
      },
    }));
  };

  if (query.isLoading) {
    return <Skeleton className="h-72 w-full rounded-xl" />;
  }

  return (
    <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-xs">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="text-lg text-[#1d2d22]">Manage Role</CardTitle>
          <CardDescription className="text-[#546359]">
            Manage roles and choose what each role can do across KVT Planner.
          </CardDescription>
        </div>
        {canEdit && (
          <Button
            type="button"
            size="sm"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            className="gap-1.5 bg-[#244530] text-white hover:bg-[#1d2d22]"
          >
            {saveMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save Permissions
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {ROLE_LIST.map((role) => {
          const isOpen = expandedRole === role.key;
          const count = memberCounts[role.key] ?? 0;
          const rolePerms = matrix[role.key] || {};

          return (
            <div
              key={role.key}
              className="overflow-hidden rounded-xl border border-[#e1e6dc] bg-[#fefffb]"
            >
              <button
                type="button"
                onClick={() => setExpandedRole(isOpen ? '' : role.key)}
                className="flex w-full items-center justify-between bg-[#f7f9f3]/70 px-4 py-3 text-left transition-colors hover:bg-[#f7f9f3]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e7f0e3] text-[#244530]">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#1d2d22]">{role.label}</p>
                    <p className="flex items-center gap-1 text-xs text-[#546359]">
                      <Users className="h-3 w-3" />
                      {count} {count === 1 ? 'member' : 'members'}
                    </p>
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className="gap-1 border-[#d5ded1] bg-[#fefffb] text-xs font-medium text-[#244530]"
                >
                  Permissions
                  {isOpen ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </Badge>
              </button>

              {isOpen && (
                <div className="overflow-x-auto border-t border-[#e1e6dc]">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-[#f7f9f3]/40">
                        <TableHead className="text-xs font-semibold text-[#546359]">
                          Module
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-[#546359]">Add</TableHead>
                        <TableHead className="text-xs font-semibold text-[#546359]">View</TableHead>
                        <TableHead className="text-xs font-semibold text-[#546359]">
                          Update
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-[#546359]">
                          Delete
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {MODULES.map((mod) => {
                        const modPerms = rolePerms[mod.key] || {};
                        return (
                          <TableRow key={mod.key} className="border-[#e1e6dc]">
                            <TableCell className="text-xs font-semibold text-[#1d2d22]">
                              {mod.label}
                            </TableCell>
                            {ACTIONS.map((action) => {
                              const currentVal = modPerms[action] || 'none';
                              return (
                                <TableCell key={action} className="py-2">
                                  <Select
                                    value={currentVal}
                                    disabled={!canEdit || role.key === 'super_admin'}
                                    onValueChange={(val) =>
                                      val && updateCell(role.key, mod.key, action, val)
                                    }
                                  >
                                    <SelectTrigger className="h-8 w-[140px] border-[#e1e6dc] text-xs">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {SCOPE_OPTIONS.map((opt) => (
                                        <SelectItem key={opt.value} value={opt.value}>
                                          {opt.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </TableCell>
                              );
                            })}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
