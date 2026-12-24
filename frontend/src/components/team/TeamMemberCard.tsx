'use client';

import Link from 'next/link';
import {
  ClipboardList,
  Eye,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  UserMinus,
} from 'lucide-react';
import { resolveAvatarUrl } from '@/lib/avatar';
import type { UserRole } from '@/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/utils/cn';
import {
  ROLE_LABELS,
  STATUS_CONFIG,
  type TeamMember,
  formatJoinedDate,
  getInitials,
} from './teamHelpers';

interface TeamMemberCardProps {
  member: TeamMember;
  isSelf: boolean;
  isSuperAdmin: boolean;
  canManageMember: boolean;
  isExpanded: boolean;
  isBusy: boolean;
  isRoleBusy: boolean;
  isRemoving: boolean;
  onToggleExpand: () => void;
  onEditCurrentWork: () => void;
  onAssignWork: () => void;
  onChangeRole: (role: UserRole) => void;
  onToggleStatus: (nextStatus: 'active' | 'inactive') => void;
  onRequestRemove: () => void;
}

export function TeamMemberCard({
  member,
  isSelf,
  isSuperAdmin,
  canManageMember,
  isExpanded,
  isBusy,
  isRoleBusy,
  isRemoving,
  onToggleExpand,
  onEditCurrentWork,
  onAssignWork,
  onChangeRole,
  onToggleStatus,
  onRequestRemove,
}: TeamMemberCardProps) {
  const statusInfo = STATUS_CONFIG[member.status] ?? STATUS_CONFIG.active;
  const assignedClients = member.assignedClients ?? [];
  const normalizedRole: UserRole = member.role;
  const nextStatus = member.status === 'inactive' ? 'active' : 'inactive';

  return (
    <div className="bg-[#fefffb] transition-colors">
      <div
        role="button"
        tabIndex={0}
        onClick={onToggleExpand}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleExpand();
          }
        }}
        className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[#f7f9f3] sm:px-5"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <Link
            href={`/team/${member.publicId || member._id}`}
            onClick={(e) => e.stopPropagation()}
            className="shrink-0"
          >
            <Avatar className="h-10 w-10 border border-[#e1e6dc] transition-transform hover:scale-105">
              {member.avatar && (
                <AvatarImage src={resolveAvatarUrl(member.avatar)} alt={member.name} />
              )}
              <AvatarFallback className="bg-[#e7f0e3] text-xs font-semibold text-[#244530]">
                {getInitials(member.name)}
              </AvatarFallback>
            </Avatar>
          </Link>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/team/${member.publicId || member._id}`}
                onClick={(e) => e.stopPropagation()}
                className="truncate text-sm font-semibold text-[#1d2d22] hover:text-[#244530] hover:underline"
              >
                {member.name}
              </Link>
              {isSelf && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-[#546359]">
                  You
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {member.profession ? (
                <Badge
                  variant="outline"
                  className="border-[#d5ded1] bg-[#e7f0e3] px-2 py-0 text-[11px] font-medium text-[#244530]"
                >
                  {member.profession}
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-[#e1e6dc] bg-[#f7f9f3] px-2 py-0 text-[11px] font-medium text-slate-700"
                >
                  {ROLE_LABELS[member.role] ?? member.role}
                </Badge>
              )}
              {member.currentWork && (
                <span className="max-w-[260px] truncate text-xs font-medium text-emerald-700">
                  • Working on: {member.currentWork}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <Badge
            variant="outline"
            className={cn(
              'px-2 py-0 text-[11px] font-medium',
              statusInfo.badgeClass
            )}
          >
            <span
              className={cn(
                'mr-1.5 h-1.5 w-1.5 rounded-full',
                statusInfo.dotClass
              )}
            />
            {statusInfo.label}
          </Badge>
          <span
            className={cn(
              'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#244530] transition-transform duration-200 hover:bg-[#e7f0e3]',
              isExpanded && 'rotate-45 text-[#546359]'
            )}
          >
          <Plus className="h-5 w-5" />
          </span>
        </div>
      </div>

      {isExpanded && (
        <div className="border-t border-[#e1e6dc] bg-[#f7f9f3] px-4 py-4 sm:px-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="space-y-3 md:col-span-8">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Assigned Work (By Admin)
                  </p>
                  {member.assignedWork ? (
                    <div className="mt-1 space-y-0.5">
                      <p className="whitespace-normal break-words text-xs font-medium text-slate-800">
                        {member.assignedWork}
                      </p>
                      {member.assignedWorkAt && (
                        <p className="text-[11px] text-slate-400">
                          Assigned {formatJoinedDate(member.assignedWorkAt)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-slate-400">
                      No work assigned
                    </p>
                  )}
                </div>

                <div className="rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Current Work (By Member)
                    </p>
                    {isSelf && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={onEditCurrentWork}
                        className="h-6 border-[#e1e6dc] px-2 text-[11px] font-medium text-slate-700 hover:bg-[#e7f0e3] hover:text-[#244530]"
                      >
                        <Pencil className="mr-1 h-3 w-3" />
                        Edit
                      </Button>
                    )}
                  </div>
                  {member.currentWork ? (
                    <div className="mt-1 space-y-0.5">
                      <p className="whitespace-normal break-words text-xs font-medium text-slate-800">
                        {member.currentWork}
                      </p>
                      {member.currentWorkUpdatedAt && (
                        <p className="text-[11px] text-slate-400">
                          Updated {formatJoinedDate(member.currentWorkUpdatedAt)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-slate-400">
                      Not updated yet
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Assigned Clients
                </p>
                {assignedClients.length === 0 ? (
                  <p className="mt-1 text-xs text-slate-400">
                    No clients assigned
                  </p>
                ) : (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {assignedClients.map((client) => (
                      <Badge
                        key={client._id}
                        variant="secondary"
                        className="bg-slate-100 font-normal text-slate-700"
                      >
                        {client.name}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-3.5 md:col-span-4">
              <div className="space-y-1.5 text-xs">
                <div>
                  <span className="text-slate-400">Joined:</span>{' '}
                  <span className="font-semibold text-slate-800">
                    {formatJoinedDate(member.createdAt)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">Profession:</span>{' '}
                  <span className="font-semibold text-slate-800">
                    {member.profession || 'Not specified'}
                  </span>
                </div>
                {member.department && (
                  <div>
                    <span className="text-slate-400">Department:</span>{' '}
                    <span className="font-semibold text-slate-800">{member.department}</span>
                  </div>
                )}
                {member.location && (
                  <div>
                    <span className="text-slate-400">Location:</span>{' '}
                    <span className="font-semibold text-slate-800">{member.location}</span>
                  </div>
                )}
                {member.phone && (
                  <div>
                    <span className="text-slate-400">Phone:</span>{' '}
                    <span className="font-semibold text-slate-800">{member.phone}</span>
                  </div>
                )}
                {member.skills && (
                  <div>
                    <span className="text-slate-400">Skills:</span>{' '}
                    <span className="font-medium text-slate-700">{member.skills}</span>
                  </div>
                )}
                {member.bio && (
                  <p className="pt-1 text-[11px] leading-relaxed text-[#546359]">{member.bio}</p>
                )}
                {member.portfolioUrl && (
                  <div>
                    <a
                      href={member.portfolioUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-medium text-[#244530] hover:underline"
                    >
                      View Portfolio / LinkedIn
                    </a>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#e1e6dc] pt-2.5">
                <Link href={`/team/${member.publicId || member._id}`}>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 border-[#d5ded1] bg-[#fefffb] text-xs font-medium text-[#244530] hover:bg-[#e7f0e3]"
                  >
                    <Eye className="mr-1.5 h-3.5 w-3.5" />
                    View Profile
                  </Button>
                </Link>
                {canManageMember && (
                  <>
                    <Select
                      value={normalizedRole}
                      disabled={isRoleBusy}
                      onValueChange={(val) => {
                        if (val && val !== member.role) {
                          onChangeRole(val as UserRole);
                        }
                      }}
                    >
                      <SelectTrigger className="h-8 w-[180px] border-[#e1e6dc] bg-[#fefffb] text-xs font-medium text-slate-700">
                        <SelectValue placeholder="Change role" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="editor_designer">
                          Editor / Designer
                        </SelectItem>
                        <SelectItem value="team_member">
                          Employee
                        </SelectItem>
                        <SelectItem value="manager">
                          Manager (SMM / SME)
                        </SelectItem>
                        {isSuperAdmin && (
                          <SelectItem value="agency_admin">Admin</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={onAssignWork}
                      className="h-8 border-[#d5ded1] text-xs font-medium text-[#244530] hover:bg-[#e7f0e3]"
                    >
                      <ClipboardList className="mr-1.5 h-3.5 w-3.5" />
                      Assign Work
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => onToggleStatus(nextStatus)}
                      className={cn(
                        'h-8 text-xs font-medium',
                        nextStatus === 'active'
                          ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          : 'border-[#e1e6dc] text-slate-700 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-700'
                      )}
                    >
                      {isBusy ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : nextStatus === 'active' ? (
                        <UserCheck className="mr-1.5 h-3.5 w-3.5" />
                      ) : (
                        <UserMinus className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      {nextStatus === 'active' ? 'Activate' : 'Deactivate'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isRemoving}
                      onClick={onRequestRemove}
                      className="h-8 border-rose-200 text-xs font-medium text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                      Remove
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
