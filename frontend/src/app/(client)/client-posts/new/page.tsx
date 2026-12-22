'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Check,
  Loader2,
  User as UserIcon,
} from 'lucide-react';
import { clientsApi, importsApi, postsApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { POST_TYPES } from '@/utils/constants';
import type { PostType } from '@/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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

interface AssignedRoleOption {
  _id: string;
  name: string;
  role?: string;
  profession?: string;
}

interface ImportBatchItem {
  _id: string;
  campaignName?: string;
  fileName?: string;
}

export default function ClientAddTaskPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);

  const [title, setTitle] = useState('');
  const [postType, setPostType] = useState<PostType>('image');
  const [importBatchId, setImportBatchId] = useState('none');
  const [startDate, setStartDate] = useState(todayStr);
  const [dueDate, setDueDate] = useState(todayStr);
  const [withoutDueDate, setWithoutDueDate] = useState(false);
  const [assignedTo, setAssignedTo] = useState('none');
  const [description, setDescription] = useState('');

  const clientQuery = useQuery({
    queryKey: ['client', user?.clientId],
    queryFn: async () => {
      if (!user?.clientId) return null;
      const res = await clientsApi.getClient(user.clientId);
      return res?.data?.client || res?.client || res?.data || null;
    },
    enabled: !!user?.clientId,
  });

  const batchesQuery = useQuery({
    queryKey: ['client-new-task-batches'],
    queryFn: async () => {
      const res = await importsApi.getBatches();
      return (res?.data || []) as ImportBatchItem[];
    },
  });

  const assignedMembers: AssignedRoleOption[] = useMemo(() => {
    const raw = clientQuery.data?.assignedMembers;
    return Array.isArray(raw) ? raw : [];
  }, [clientQuery.data]);

  const batches: ImportBatchItem[] = useMemo(
    () => (Array.isArray(batchesQuery.data) ? batchesQuery.data : []),
    [batchesQuery.data]
  );

  const createMutation = useMutation({
    mutationFn: () =>
      postsApi.createPost({
        title: title.trim(),
        postType,
        ...(importBatchId !== 'none' ? { importBatchId } : {}),
        scheduledDate: startDate || undefined,
        ...(!withoutDueDate && dueDate ? { scheduledEndDate: dueDate } : {}),
        ...(assignedTo !== 'none' ? { assignedTo } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
      } as Parameters<typeof postsApi.createPost>[0]),
    onSuccess: () => {
      toast.success('Task created successfully');
      queryClient.invalidateQueries({ queryKey: ['client'] });
      queryClient.invalidateQueries({ queryKey: ['client-dashboard-posts'] });
      queryClient.invalidateQueries({ queryKey: ['client-calendar'] });
      router.push('/client-posts');
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      toast.error(err?.response?.data?.message || 'Failed to create task');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Please enter a task title');
      return;
    }
    if (!startDate) {
      toast.error('Please select a start date');
      return;
    }
    if (!withoutDueDate && !dueDate) {
      toast.error('Please select a due date or check Without Due Date');
      return;
    }
    createMutation.mutate();
  };

  const selectedCategoryLabel =
    POST_TYPES.find((t) => t.value === postType)?.label || 'Image';
  const selectedProjectLabel =
    importBatchId === 'none'
      ? '--'
      : batches.find((b) => b._id === importBatchId)?.campaignName ||
        batches.find((b) => b._id === importBatchId)?.fileName ||
        'Selected Project';
  const selectedAssigneeLabel =
    assignedTo === 'none'
      ? 'Nothing selected'
      : assignedMembers.find((m) => m._id === assignedTo)?.name || 'Selected Role';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/client-posts"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#546359] hover:text-[#244530]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Tasks
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
            Add Task
          </h1>
        </div>
      </div>

      <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(29,45,34,0.04)]">
        <CardHeader className="border-b border-[#e1e6dc] pb-4">
          <CardTitle className="text-base font-semibold text-[#1d2d22]">
            Task Info
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Row 1: Title & Task Category */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="task-title" className="text-xs font-medium text-[#1d2d22]">
                  Title <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="task-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter a task title"
                  required
                  className="h-9 border-[#e1e6dc] bg-[#fefffb]"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-[#1d2d22]">
                  Task category
                </Label>
                <Select
                  value={postType}
                  onValueChange={(val) => val && setPostType(val as PostType)}
                >
                  <SelectTrigger className="h-9 w-full border-[#e1e6dc] bg-[#fefffb] text-sm">
                    <SelectValue>{selectedCategoryLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {POST_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Row 2: Project, Start Date, Due Date */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-4">
              <div className="space-y-1.5 md:col-span-2">
                <Label className="text-xs font-medium text-[#1d2d22]">
                  Project
                </Label>
                <Select
                  value={importBatchId}
                  onValueChange={(val) => val && setImportBatchId(val)}
                >
                  <SelectTrigger className="h-9 w-full border-[#e1e6dc] bg-[#fefffb] text-sm">
                    <SelectValue>
                      <span className="truncate">{selectedProjectLabel}</span>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    align="start"
                    sideOffset={6}
                    className="w-max min-w-[240px] max-w-[360px] border-[#e1e6dc] bg-[#fefffb]"
                  >
                    <SelectItem value="none">--</SelectItem>
                    {batches.map((b) => (
                      <SelectItem key={b._id} value={b._id}>
                        {b.campaignName?.trim() || b.fileName || 'Monthly Project'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="start-date" className="text-xs font-medium text-[#1d2d22]">
                  Start Date <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                  className="h-9 border-[#e1e6dc] bg-[#fefffb]"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="due-date" className="text-xs font-medium text-[#1d2d22]">
                  Due Date {!withoutDueDate && <span className="text-rose-500">*</span>}
                </Label>
                <Input
                  id="due-date"
                  type="date"
                  value={dueDate}
                  disabled={withoutDueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  required={!withoutDueDate}
                  className="h-9 border-[#e1e6dc] bg-[#fefffb] disabled:bg-[#f7f9f3]"
                />
              </div>
            </div>

            {/* Without Due Date */}
            <div className="flex items-center gap-2">
              <Checkbox
                id="without-due-date"
                checked={withoutDueDate}
                onCheckedChange={(checked) => setWithoutDueDate(Boolean(checked))}
              />
              <Label
                htmlFor="without-due-date"
                className="cursor-pointer text-xs font-medium text-[#546359]"
              >
                Without Due Date
              </Label>
            </div>

            {/* Assigned To (Strictly scoped to client's assignedMembers) */}
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-[#1d2d22]">
                Assigned To (Project Team Only)
              </Label>
              <div className="flex items-center gap-2">
                <Select
                  value={assignedTo}
                  onValueChange={(val) => val && setAssignedTo(val)}
                >
                  <SelectTrigger className="h-9 flex-1 border-[#e1e6dc] bg-[#fefffb] text-sm">
                    <SelectValue>{selectedAssigneeLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    align="start"
                    sideOffset={6}
                    className="w-max min-w-[220px] max-w-[340px] border-[#e1e6dc] bg-[#fefffb]"
                  >
                    <SelectItem value="none">Nothing selected</SelectItem>
                    {assignedMembers.map((m) => (
                      <SelectItem key={m._id} value={m._id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#e1e6dc] bg-[#f7f9f3] text-[#546359]">
                  <UserIcon className="h-4 w-4" />
                </div>
              </div>
              {assignedMembers.length === 0 && !clientQuery.isLoading && (
                <p className="text-[11px] text-[#6f7e73]">
                  No team members are currently assigned to your brand. You can still create the task and your agency will assign it.
                </p>
              )}
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <Label htmlFor="task-desc" className="text-xs font-medium text-[#1d2d22]">
                Description
              </Label>
              <Textarea
                id="task-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add brief, instructions, or deliverables..."
                className="border-[#e1e6dc] bg-[#fefffb] text-sm"
              />
            </div>

            <div className="flex items-center gap-3 pt-1">
              <Button
                type="submit"
                disabled={createMutation.isPending || !title.trim()}
                className="h-9 gap-2 bg-[#ddf78c] px-5 font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
              >
                {createMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Save Task
              </Button>
              <Link
                href="/client-posts"
                className="inline-flex h-9 items-center rounded-md border border-[#e1e6dc] bg-[#fefffb] px-4 text-sm font-medium text-[#546359] hover:bg-[#f7f9f3]"
              >
                Cancel
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
