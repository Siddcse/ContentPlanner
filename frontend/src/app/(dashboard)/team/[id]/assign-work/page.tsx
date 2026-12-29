'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, Briefcase, Clock, Loader2 } from 'lucide-react';
import { teamApi } from '@/services/api';
import { resolveAvatarUrl } from '@/lib/avatar';
import { useAuthStore } from '@/store/authStore';
import type { EmployeeDetail } from '@/types';
import { ROLE_LABELS, getInitials } from '@/components/team/teamHelpers';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';

export default function AssignWorkPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const id = String(params?.id || '');

  const currentUser = useAuthStore((s) => s.user);
  const isAdmin =
    currentUser?.role === 'super_admin' || currentUser?.role === 'agency_admin';

  const [assignedWork, setAssignedWork] = useState('');

  const memberQuery = useQuery<{ data: EmployeeDetail }>({
    queryKey: ['team', 'member', id],
    queryFn: () => teamApi.getMember(id),
    enabled: Boolean(id),
  });

  const member = memberQuery.data?.data;

  useEffect(() => {
    if (member) {
      setAssignedWork(member.assignedWork || '');
    }
  }, [member]);

  const assignWorkMutation = useMutation({
    mutationFn: (nextWork: string) =>
      teamApi.updateMember(member?._id || id, { assignedWork: nextWork }),
    onSuccess: (_data, nextWork) => {
      queryClient.invalidateQueries({ queryKey: ['team'] });
      queryClient.invalidateQueries({ queryKey: ['team', 'member', id] });
      toast.success(
        nextWork.trim()
          ? 'Work assigned to team member'
          : 'Assigned work cleared'
      );
      router.push(`/team/${member?.publicId || id}`);
    },
    onError: (err: unknown) => {
      const e = err as {
        response?: { data?: { error?: string; message?: string } };
        message?: string;
      };
      toast.error(
        e?.response?.data?.error ||
          e?.response?.data?.message ||
          e?.message ||
          'Failed to assign work'
      );
    },
  });

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Button
          variant="outline"
          size="sm"
          render={<Link href="/team" />}
          className="border-[#e1e6dc] bg-[#fefffb]"
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Back to Employees
        </Button>
        <Card className="border-[#e1e6dc] bg-[#fefffb]">
          <CardContent className="py-12 text-center text-sm text-[#546359]">
            Only Admins and Super Admins can assign work.
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="outline"
          size="sm"
          render={<Link href={`/team/${member?.publicId || id}`} />}
          className="border-[#e1e6dc] bg-[#fefffb] text-[#1d2d22]"
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Back to Profile
        </Button>
        <Button
          variant="ghost"
          size="sm"
          render={<Link href="/team" />}
          className="text-xs text-[#546359]"
        >
          All Employees
        </Button>
      </div>

      {memberQuery.isLoading ? (
        <Card className="border-[#e1e6dc] bg-[#fefffb]">
          <CardContent className="space-y-4 p-6">
            <Skeleton className="h-14 w-64" />
            <Skeleton className="h-32 w-full" />
          </CardContent>
        </Card>
      ) : !member ? (
        <Card className="border-[#e1e6dc] bg-[#fefffb]">
          <CardContent className="py-12 text-center text-sm text-[#546359]">
            Employee not found.
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex items-center gap-3.5">
                <Avatar className="h-12 w-12 border border-[#e1e6dc]">
                  {member.avatar && (
                    <AvatarImage
                      src={resolveAvatarUrl(member.avatar)}
                      alt={member.name}
                    />
                  )}
                  <AvatarFallback className="bg-[#e7f0e3] text-sm font-semibold text-[#244530]">
                    {getInitials(member.name)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-lg font-bold text-[#1d2d22]">
                      Assign Work to {member.name}
                    </h1>
                    <Badge
                      variant="outline"
                      className="border-[#c8dec0] bg-[#e7f0e3] text-[11px] text-[#244530]"
                    >
                      {ROLE_LABELS[member.role] || member.role}
                    </Badge>
                  </div>
                  <p className="text-xs text-[#546359]">
                    {[member.profession, member.department]
                      .filter(Boolean)
                      .join(' · ') || member.email}
                  </p>
                </div>
              </div>
              {member.currentWork && (
                <div className="flex items-center gap-1.5 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] px-3 py-1.5 text-xs text-[#546359]">
                  <Clock className="h-3.5 w-3.5 text-[#244530]" />
                  <span>
                    Current:{' '}
                    <strong className="text-[#1d2d22]">
                      {member.currentWork}
                    </strong>
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#1d2d22]">
                <Briefcase className="h-4 w-4 text-[#244530]" />
                Work Instruction
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  assignWorkMutation.mutate(assignedWork);
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="assign-work-input" className="text-xs text-[#546359]">
                    Assign a task or work instruction for this team member (e.g.
                    &quot;Edit 2 reels for Jho&quot;). Leave empty to clear.
                  </Label>
                  <Textarea
                    id="assign-work-input"
                    rows={5}
                    value={assignedWork}
                    onChange={(e) => setAssignedWork(e.target.value)}
                    placeholder="e.g. Jho company ki reel video edit karni hai"
                    disabled={assignWorkMutation.isPending}
                    className="border-[#e1e6dc] bg-white text-sm focus-visible:border-[#244530] focus-visible:ring-[#244530]/15"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => router.back()}
                    disabled={assignWorkMutation.isPending}
                    className="border-[#e1e6dc]"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={assignWorkMutation.isPending}
                    className="bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
                  >
                    {assignWorkMutation.isPending && (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    )}
                    Assign Work
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
