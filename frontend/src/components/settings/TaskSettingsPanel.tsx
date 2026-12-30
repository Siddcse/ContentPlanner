'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Loader2, Save } from 'lucide-react';
import { agencyApi } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

export interface TaskSettingsData {
  daysBeforeDueDate?: number;
  sendOnDueDate?: boolean;
  daysAfterDueDate?: number;
  defaultTaskStatus?: string;
  taskboardDefaultLength?: number;
  clientVisibility?: Record<string, boolean>;
}

const CLIENT_VISIBILITY_FIELDS: Array<{ key: string; label: string }> = [
  { key: 'dueDate', label: 'Due Date' },
  { key: 'startDate', label: 'Start Date' },
  { key: 'description', label: 'Description' },
  { key: 'status', label: 'Status' },
  { key: 'priority', label: 'Priority' },
  { key: 'assignedTo', label: 'Assigned To' },
  { key: 'subTasks', label: 'Sub Tasks' },
  { key: 'comments', label: 'Comments' },
  { key: 'attachments', label: 'Attachments' },
  { key: 'timeLogs', label: 'Time Logs' },
  { key: 'hoursLogged', label: 'Hours Logged' },
  { key: 'history', label: 'History' },
];

interface TaskSettingsPanelProps {
  initialSettings?: TaskSettingsData;
  taskApprovalEnabled?: boolean;
  managerLiveTimelineEnabled?: boolean;
  canEdit: boolean;
}

export function TaskSettingsPanel({
  initialSettings,
  taskApprovalEnabled = false,
  managerLiveTimelineEnabled = false,
  canEdit,
}: TaskSettingsPanelProps) {
  const queryClient = useQueryClient();
  const [daysBeforeDueDate, setDaysBeforeDueDate] = useState(2);
  const [sendOnDueDate, setSendOnDueDate] = useState(true);
  const [daysAfterDueDate, setDaysAfterDueDate] = useState(1);
  const [defaultTaskStatus, setDefaultTaskStatus] = useState('pending');
  const [taskboardDefaultLength, setTaskboardDefaultLength] = useState(20);
  const [approvalToggle, setApprovalToggle] = useState(taskApprovalEnabled);
  const [liveTimelineToggle, setLiveTimelineToggle] = useState(managerLiveTimelineEnabled);
  const [visibility, setVisibility] = useState<Record<string, boolean>>({
    dueDate: true,
    startDate: true,
    description: true,
    status: true,
    priority: true,
    assignedTo: true,
    subTasks: true,
    comments: true,
    attachments: true,
    timeLogs: false,
    hoursLogged: false,
    history: false,
  });

  useEffect(() => {
    if (initialSettings) {
      setDaysBeforeDueDate(initialSettings.daysBeforeDueDate ?? 2);
      setSendOnDueDate(initialSettings.sendOnDueDate ?? true);
      setDaysAfterDueDate(initialSettings.daysAfterDueDate ?? 1);
      setDefaultTaskStatus(initialSettings.defaultTaskStatus || 'pending');
      setTaskboardDefaultLength(initialSettings.taskboardDefaultLength ?? 20);
      if (initialSettings.clientVisibility) {
        setVisibility((prev) => ({ ...prev, ...initialSettings.clientVisibility }));
      }
    }
    setApprovalToggle(taskApprovalEnabled);
    setLiveTimelineToggle(managerLiveTimelineEnabled);
  }, [initialSettings, taskApprovalEnabled, managerLiveTimelineEnabled]);

  const saveMutation = useMutation({
    mutationFn: () =>
      agencyApi.updateTaskSettings({
        daysBeforeDueDate,
        sendOnDueDate,
        daysAfterDueDate,
        defaultTaskStatus,
        taskboardDefaultLength,
        clientVisibility: visibility,
        taskApprovalEnabled: approvalToggle,
        managerLiveTimelineEnabled: liveTimelineToggle,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings', 'agency'] });
      queryClient.invalidateQueries({ queryKey: ['agency', 'features'] });
      toast.success('Task settings saved');
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to save task settings';
      toast.error(msg);
    },
  });

  return (
    <div className="space-y-6">
      <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-xs">
        <CardHeader>
          <CardTitle className="text-lg text-[#1d2d22]">Reminders & Defaults</CardTitle>
          <CardDescription className="text-[#546359]">
            Choose when reminders are sent and how new tasks are initialized.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="days-before">Days before due date</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="days-before"
                  type="number"
                  min={0}
                  disabled={!canEdit}
                  value={daysBeforeDueDate}
                  onChange={(e) => setDaysBeforeDueDate(Number(e.target.value) || 0)}
                />
                <span className="text-xs text-[#546359]">days</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Send on due date</Label>
              <div className="flex h-10 items-center justify-between rounded-md border border-[#e1e6dc] bg-[#f7f9f3]/60 px-3">
                <span className="text-xs font-medium text-[#1d2d22]">
                  {sendOnDueDate ? 'Yes' : 'No'}
                </span>
                <Switch
                  checked={sendOnDueDate}
                  disabled={!canEdit}
                  onCheckedChange={setSendOnDueDate}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="days-after">Days after due date</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="days-after"
                  type="number"
                  min={0}
                  disabled={!canEdit}
                  value={daysAfterDueDate}
                  onChange={(e) => setDaysAfterDueDate(Number(e.target.value) || 0)}
                />
                <span className="text-xs text-[#546359]">day</span>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Default Task Status</Label>
              <Select
                value={defaultTaskStatus}
                disabled={!canEdit}
                onValueChange={(val) => val && setDefaultTaskStatus(val)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">To Do (Pending)</SelectItem>
                  <SelectItem value="in_progress">Doing (In Progress)</SelectItem>
                  <SelectItem value="submitted">Submitted</SelectItem>
                  <SelectItem value="approved">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="board-length">Taskboard Default Length</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="board-length"
                  type="number"
                  min={5}
                  max={200}
                  disabled={!canEdit}
                  value={taskboardDefaultLength}
                  onChange={(e) => setTaskboardDefaultLength(Number(e.target.value) || 20)}
                />
                <span className="text-xs text-[#546359]">tasks</span>
              </div>
            </div>
          </div>

          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/50 px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-[#1d2d22]">Task Approval Workflow</p>
                <p className="text-[11px] text-[#546359]">
                  Require manager review before marking tasks complete
                </p>
              </div>
              <Switch
                checked={approvalToggle}
                disabled={!canEdit}
                onCheckedChange={setApprovalToggle}
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/50 px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-[#1d2d22]">Manager Live Timeline</p>
                <p className="text-[11px] text-[#546359]">
                  Allow managers to inspect real-time employee timers
                </p>
              </div>
              <Switch
                checked={liveTimelineToggle}
                disabled={!canEdit}
                onCheckedChange={setLiveTimelineToggle}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-xs">
        <CardHeader>
          <CardTitle className="text-lg text-[#1d2d22]">Client Visibility</CardTitle>
          <CardDescription className="text-[#546359]">
            Choose the task fields clients can view in their portal.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CLIENT_VISIBILITY_FIELDS.map((field) => (
              <label
                key={field.key}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/40 px-3.5 py-2.5"
              >
                <span className="text-xs font-medium text-[#1d2d22]">{field.label}</span>
                <Switch
                  checked={Boolean(visibility[field.key])}
                  disabled={!canEdit}
                  onCheckedChange={(checked) =>
                    setVisibility((prev) => ({ ...prev, [field.key]: checked }))
                  }
                />
              </label>
            ))}
          </div>

          {canEdit && (
            <div className="flex justify-end">
              <Button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate()}
                className="gap-1.5 bg-[#244530] text-white hover:bg-[#1d2d22]"
              >
                {saveMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Settings
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
