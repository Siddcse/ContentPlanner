'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { Database, Download, Loader2, Play, Save } from 'lucide-react';
import { agencyApi } from '@/services/api';
import { Badge } from '@/components/ui/badge';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface BackupEntry {
  _id?: string;
  fileName: string;
  createdAt: string;
  sizeBytes: number;
  type: 'auto' | 'manual';
}

function formatBytes(bytes: number) {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DatabaseBackupPanel() {
  const queryClient = useQueryClient();
  const [enabled, setEnabled] = useState(true);
  const [frequency, setFrequency] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [scheduledTime, setScheduledTime] = useState('02:00');
  const [autoDeleteAfterDays, setAutoDeleteAfterDays] = useState(30);
  const [downloading, setDownloading] = useState(false);

  const backupsQuery = useQuery({
    queryKey: ['settings', 'backups'],
    queryFn: () => agencyApi.getBackups(),
  });

  useEffect(() => {
    const data = backupsQuery.data?.data;
    if (data?.backupSettings) {
      setEnabled(Boolean(data.backupSettings.enabled));
      setFrequency(data.backupSettings.frequency || 'daily');
      setScheduledTime(data.backupSettings.scheduledTime || '02:00');
      setAutoDeleteAfterDays(data.backupSettings.autoDeleteAfterDays || 30);
    }
  }, [backupsQuery.data]);

  const saveScheduleMutation = useMutation({
    mutationFn: () =>
      agencyApi.updateBackupSchedule({
        enabled,
        frequency,
        scheduledTime,
        autoDeleteAfterDays,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings', 'backups'] });
      toast.success('Backup schedule saved');
    },
    onError: () => toast.error('Failed to update backup schedule'),
  });

  const createBackupMutation = useMutation({
    mutationFn: () => agencyApi.createManualBackup(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings', 'backups'] });
      toast.success('Database backup snapshot created');
    },
    onError: () => toast.error('Failed to create backup'),
  });

  const handleDownloadSnapshot = async (fileName?: string) => {
    setDownloading(true);
    try {
      const blob = await agencyApi.downloadBackupBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || `kvt-planner-${new Date().toISOString().slice(0, 10)}.json.gz`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Backup downloaded');
    } catch {
      toast.error('Failed to download backup');
    } finally {
      setDownloading(false);
    }
  };

  const history: BackupEntry[] = backupsQuery.data?.data?.backupHistory || [];
  const lastBackup = history[0]?.createdAt
    ? format(new Date(history[0].createdAt), 'MMM dd, yyyy, hh:mm a')
    : 'No backups yet';

  if (backupsQuery.isLoading) {
    return <Skeleton className="h-72 w-full rounded-xl" />;
  }

  return (
    <div className="space-y-6">
      <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-xs">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg text-[#1d2d22]">Automatic Backups</CardTitle>
            <CardDescription className="text-[#546359]">
              Schedule recurring database snapshots and retention rules.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#1d2d22]">
              {enabled ? 'Enabled' : 'Disabled'}
            </span>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Frequency</Label>
              <Select
                value={frequency}
                onValueChange={(v) => setFrequency(v as 'daily' | 'weekly' | 'monthly')}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="backup-time">Scheduled Time</Label>
              <Input
                id="backup-time"
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="backup-retention">Auto-Delete After</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="backup-retention"
                  type="number"
                  min={1}
                  value={autoDeleteAfterDays}
                  onChange={(e) => setAutoDeleteAfterDays(Number(e.target.value) || 30)}
                />
                <span className="text-xs text-[#546359]">days</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              disabled={saveScheduleMutation.isPending}
              onClick={() => saveScheduleMutation.mutate()}
              className="gap-1.5 bg-[#244530] text-white hover:bg-[#1d2d22]"
            >
              {saveScheduleMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save Schedule
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-xs">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg text-[#1d2d22]">Backup History</CardTitle>
            <CardDescription className="text-[#546359]">Last backup: {lastBackup}</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={downloading}
              onClick={() => handleDownloadSnapshot()}
              className="gap-1.5 border-[#e1e6dc] text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Download Live Snapshot
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={createBackupMutation.isPending}
              onClick={() => createBackupMutation.mutate()}
              className="gap-1.5 bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
            >
              {createBackupMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              Create Backup Now
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#d5ded1] bg-[#f7f9f3]/60 py-10 text-center">
              <Database className="h-8 w-8 text-[#647367]" />
              <p className="mt-2 text-sm font-medium text-[#1d2d22]">No backup snapshots yet</p>
              <p className="mt-1 text-xs text-[#546359]">
                Click &ldquo;Create Backup Now&rdquo; to generate a gzipped JSON snapshot of your
                workspace.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#e1e6dc]">
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#f7f9f3]/70">
                    <TableHead className="text-xs font-semibold text-[#546359]">
                      File Name
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-[#546359]">
                      Created At
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-[#546359]">Size</TableHead>
                    <TableHead className="text-xs font-semibold text-[#546359]">Type</TableHead>
                    <TableHead className="text-right text-xs font-semibold text-[#546359]">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.map((item, idx) => (
                    <TableRow key={item._id || `${item.fileName}-${idx}`} className="border-[#e1e6dc]">
                      <TableCell className="font-mono text-xs font-medium text-[#1d2d22]">
                        {item.fileName}
                      </TableCell>
                      <TableCell className="text-xs text-[#546359]">
                        {format(new Date(item.createdAt), 'MMM dd, yyyy, hh:mm a')}
                      </TableCell>
                      <TableCell className="text-xs text-[#1d2d22]">
                        {formatBytes(item.sizeBytes)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            item.type === 'auto'
                              ? 'border-sky-200 bg-sky-50 text-[10px] text-sky-700'
                              : 'border-[#c8dec0] bg-[#e7f0e3] text-[10px] text-[#244530]'
                          }
                        >
                          {item.type === 'auto' ? 'Auto' : 'Manual'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={downloading}
                          onClick={() => handleDownloadSnapshot(item.fileName)}
                          className="h-7 gap-1 px-2 text-xs text-[#244530]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
