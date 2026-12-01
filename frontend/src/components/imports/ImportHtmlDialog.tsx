'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  FileCode2,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { clientsApi, importsApi } from '@/services/api';
import type {
  Client,
  ParsedImportPost,
  ParsedImportPreview,
  Platform,
  PostType,
  TaskPriority,
} from '@/types';
import { PLATFORMS, POST_TYPES } from '@/utils/constants';
import { extractErrorMessage } from '@/components/posts/postHelpers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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

interface ImportHtmlDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultClientId?: string;
}

export function ImportHtmlDialog({
  open,
  onOpenChange,
  defaultClientId = '',
}: ImportHtmlDialogProps) {
  const queryClient = useQueryClient();

  const [selectedClientId, setSelectedClientId] = useState(defaultClientId);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ParsedImportPreview | null>(null);
  const [editablePlan, setEditablePlan] = useState<ParsedImportPreview['plan'] | null>(null);
  const [editablePosts, setEditablePosts] = useState<ParsedImportPost[]>([]);
  const [defaultAssigneeId, setDefaultAssigneeId] = useState<string>('');
  const [assignToClient, setAssignToClient] = useState(true);
  const [allowDuplicate, setAllowDuplicate] = useState(false);

  const clientsQuery = useQuery({
    queryKey: ['clients', 'import-dropdown'],
    queryFn: () => clientsApi.getClients({ limit: 100 }),
    enabled: open,
  });

  const clients: Client[] = useMemo(
    () => clientsQuery.data?.data ?? clientsQuery.data?.clients ?? [],
    [clientsQuery.data]
  );

  const parseMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile) throw new Error('Please choose an HTML file');
      const formData = new FormData();
      formData.append('file', selectedFile);
      if (selectedClientId) {
        formData.append('clientId', selectedClientId);
      }
      return importsApi.parseHtml(formData);
    },
    onSuccess: (res) => {
      const data: ParsedImportPreview = res.data;
      setPreview(data);
      setEditablePlan(data.plan);
      setEditablePosts(data.posts);
      setAllowDuplicate(false);

      if (data.assignedEmployees.length > 0) {
        setDefaultAssigneeId(data.assignedEmployees[0]._id);
      } else {
        setDefaultAssigneeId('');
      }
      toast.success(`Parsed ${data.totalPosts} post(s) from HTML`);
    },
    onError: (err) => {
      toast.error(extractErrorMessage(err, 'Failed to parse HTML file'));
    },
  });

  const confirmMutation = useMutation({
    mutationFn: async () => {
      if (!selectedClientId) {
        throw new Error('Please select a company/client');
      }
      if (!editablePosts.length) {
        throw new Error('At least one post is required');
      }

      return importsApi.confirmImport({
        clientId: selectedClientId,
        fileName: preview?.fileName || selectedFile?.name || 'calendar.html',
        fileHash: preview?.fileHash,
        plan: editablePlan,
        posts: editablePosts,
        warnings: preview?.warnings || [],
        allowDuplicate,
        assignSelectedEmployeeToClient: assignToClient,
        defaultAssigneeId: defaultAssigneeId || null,
      });
    },
    onSuccess: (res) => {
      const count = res?.data?.createdCount ?? editablePosts.length;
      toast.success(`Added ${count} post(s) to Content Plans & Calendar`);
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['imports'] });
      queryClient.invalidateQueries({ queryKey: ['reports'] });
      handleReset();
      onOpenChange(false);
    },
    onError: (err) => {
      toast.error(extractErrorMessage(err, 'Failed to save imported plan'));
    },
  });

  const handleReset = () => {
    setSelectedFile(null);
    setPreview(null);
    setEditablePlan(null);
    setEditablePosts([]);
    setDefaultAssigneeId('');
    setAllowDuplicate(false);
  };

  const handlePostChange = (
    tempId: string,
    patch: Partial<ParsedImportPost>
  ) => {
    setEditablePosts((prev) =>
      prev.map((p) => (p.tempId === tempId ? { ...p, ...patch } : p))
    );
  };

  const handleRemovePost = (tempId: string) => {
    setEditablePosts((prev) => prev.filter((p) => p.tempId !== tempId));
  };

  const handleBulkAssign = (employeeId: string) => {
    setDefaultAssigneeId(employeeId);
    setEditablePosts((prev) =>
      prev.map((p) => ({ ...p, assignedTo: employeeId || null }))
    );
  };

  const togglePlatform = (tempId: string, platform: Platform) => {
    setEditablePosts((prev) =>
      prev.map((p) => {
        if (p.tempId !== tempId) return p;
        const exists = p.platforms.includes(platform);
        const next = exists
          ? p.platforms.filter((item) => item !== platform)
          : [...p.platforms, platform];
        return { ...p, platforms: next };
      })
    );
  };

  const availableEmployees = useMemo(() => {
    if (!preview) return [];
    return preview.assignedEmployees.length > 0
      ? preview.assignedEmployees
      : preview.agencyEmployees;
  }, [preview]);

  const selectedClientLabel = useMemo(() => {
    if (!selectedClientId) return 'Select a company / client...';
    const match = clients.find((c) => c._id === selectedClientId);
    if (!match) return 'Select a company / client...';
    return match.companyName ? `${match.companyName} (${match.name})` : match.name;
  }, [clients, selectedClientId]);

  const getEmployeeLabel = (empId?: string | null) => {
    if (!empId) return 'Choose employee...';
    const match = availableEmployees.find((e) => e._id === empId);
    if (!match) return 'Choose employee...';
    return match.profession ? `${match.name} (${match.profession})` : match.name;
  };

  const getPostTypeLabel = (type: string) =>
    POST_TYPES.find((t) => t.value === type)?.label || type;

  const breakdownEntries = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of editablePosts) {
      const k = p.contentFormat || p.postType || 'text';
      counts[k] = (counts[k] || 0) + 1;
    }
    return Object.entries(counts);
  }, [editablePosts]);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleReset();
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-h-[94vh] w-[95vw] max-w-[95vw] overflow-y-auto sm:max-w-[92vw]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <FileCode2 className="h-5 w-5 text-blue-600" />
            Import HTML Content Calendar
          </DialogTitle>
          <DialogDescription>
            Upload an HTML content calendar, review extracted campaign details and posts, confirm employee assignments, and add to your Content Plan.
          </DialogDescription>
        </DialogHeader>

        {!preview ? (
          <div className="space-y-5 py-2">
            <div className="space-y-2">
              <Label>Target Company / Client</Label>
              <Select value={selectedClientId} onValueChange={(v) => setSelectedClientId(v ?? '')}>
                <SelectTrigger>
                  <SelectValue>{selectedClientLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c._id} value={c._id}>
                      {c.companyName ? `${c.companyName} (${c.name})` : c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>HTML Content Calendar File (.html / .htm)</Label>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-8 text-center transition hover:border-blue-400 hover:bg-blue-50/40">
                <Upload className="h-8 w-8 text-blue-600" />
                <span className="mt-2 text-sm font-medium text-slate-800">
                  {selectedFile ? selectedFile.name : 'Click to choose an HTML file'}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  Supports tables, cards, weekly sections, and multi-format calendars (max 5MB). Scripts are never executed.
                </span>
                <input
                  type="file"
                  accept=".html,.htm,text/html"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setSelectedFile(file);
                  }}
                />
              </label>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!selectedFile || !selectedClientId || parseMutation.isPending}
                onClick={() => parseMutation.mutate()}
                className="gap-2 bg-blue-600 text-white hover:bg-blue-700"
              >
                {parseMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Parsing HTML...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Parse & Preview
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-5 py-2">
            {/* Warnings & Duplicate Check */}
            {preview.warnings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  Review Warnings
                </div>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs">
                  {preview.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
                {preview.duplicateCheck.isDuplicate && (
                  <label className="mt-2.5 flex items-center gap-2 text-xs font-medium">
                    <Checkbox
                      checked={allowDuplicate}
                      onCheckedChange={(v) => setAllowDuplicate(Boolean(v))}
                    />
                    Allow importing this duplicate file again
                  </label>
                )}
              </div>
            )}

            {/* Client & Employee Assignment Bar */}
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase text-slate-500">
                  Company / Client
                </Label>
                <Select value={selectedClientId} onValueChange={(v) => setSelectedClientId(v ?? '')}>
                  <SelectTrigger className="bg-white">
                    <SelectValue>{selectedClientLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {clients.map((c) => (
                      <SelectItem key={c._id} value={c._id}>
                        {c.companyName ? `${c.companyName} (${c.name})` : c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                  <Users className="h-3.5 w-3.5" />
                  {preview.assignedEmployees.length > 0
                    ? `Auto-Assigned Team (${preview.assignedEmployees.length})`
                    : 'Select Employee (None Assigned to Client)'}
                </Label>
                <Select value={defaultAssigneeId} onValueChange={(v) => handleBulkAssign(v ?? '')}>
                  <SelectTrigger className="bg-white">
                    <SelectValue>{getEmployeeLabel(defaultAssigneeId)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {availableEmployees.map((emp) => (
                      <SelectItem key={emp._id} value={emp._id}>
                        {emp.name} {emp.profession ? `(${emp.profession})` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {preview.assignedEmployees.length === 0 && defaultAssigneeId && (
                  <label className="mt-1 flex items-center gap-2 text-xs text-slate-600">
                    <Checkbox
                      checked={assignToClient}
                      onCheckedChange={(v) => setAssignToClient(Boolean(v))}
                    />
                    Also assign this employee to the client for future imports
                  </label>
                )}
              </div>
            </div>

            {/* Campaign Overview */}
            {editablePlan && (
              <Card className="border-slate-200">
                <CardHeader className="pb-3">
                  <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                    <span>Campaign Overview</span>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="secondary">
                        Total Posts: {editablePosts.length}
                      </Badge>
                      {breakdownEntries.map(([type, count]) => (
                        <Badge key={type} variant="outline" className="capitalize">
                          {type}: {count}
                        </Badge>
                      ))}
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div>
                      <Label className="text-xs text-slate-500">Campaign Name</Label>
                      <Input
                        value={editablePlan.campaignName}
                        onChange={(e) =>
                          setEditablePlan({ ...editablePlan, campaignName: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-slate-500">Brand Name</Label>
                      <Input
                        value={editablePlan.brandName}
                        onChange={(e) =>
                          setEditablePlan({ ...editablePlan, brandName: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-slate-500">Date Range</Label>
                      <Input
                        value={editablePlan.dateRange}
                        onChange={(e) =>
                          setEditablePlan({ ...editablePlan, dateRange: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <Label className="text-xs text-slate-500">Strategy & Goals</Label>
                      <Textarea
                        rows={2}
                        value={editablePlan.strategyGoals}
                        onChange={(e) =>
                          setEditablePlan({ ...editablePlan, strategyGoals: e.target.value })
                        }
                        placeholder="Not specified in HTML"
                      />
                    </div>
                    <div className="space-y-2">
                      <div>
                        <Label className="text-xs text-slate-500">Posting Frequency</Label>
                        <Input
                          value={editablePlan.postingFrequency}
                          onChange={(e) =>
                            setEditablePlan({
                              ...editablePlan,
                              postingFrequency: e.target.value,
                            })
                          }
                          placeholder="Not specified"
                        />
                      </div>
                      {editablePlan.contentPillars.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {editablePlan.contentPillars.map((pillar) => (
                            <Badge key={pillar} variant="secondary" className="text-xs">
                              {pillar}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {editablePlan.weeklyThemes.length > 0 && (
                    <div>
                      <Label className="text-xs text-slate-500">Weekly Themes</Label>
                      <div className="mt-1 flex flex-wrap gap-2">
                        {editablePlan.weeklyThemes.map((wt, i) => (
                          <Badge key={i} variant="outline" className="text-xs">
                            {wt.week}: {wt.theme}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Post-wise Editable Preview */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-800">
                  Post-wise Preview ({editablePosts.length})
                </h3>
                <span className="text-xs text-slate-500">
                  Posts will be saved as Planned (never auto-published)
                </span>
              </div>

              <div className="space-y-3">
                {editablePosts.map((post, idx) => (
                  <Card
                    key={post.tempId}
                    className={
                      post.needsReview
                        ? 'border-amber-300 bg-amber-50/30'
                        : 'border-slate-200'
                    }
                  >
                    <CardContent className="space-y-3 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">#{idx + 1}</Badge>
                          {post.weekLabel && (
                            <Badge variant="secondary">{post.weekLabel}</Badge>
                          )}
                          {post.needsReview && (
                            <Badge className="bg-amber-100 text-amber-800">
                              Needs Review ({post.missingFields.join(', ')})
                            </Badge>
                          )}
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemovePost(post.tempId)}
                          className="h-7 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                        <div className="md:col-span-2">
                          <Label className="text-xs text-slate-500">Title</Label>
                          <Input
                            value={post.title}
                            onChange={(e) =>
                              handlePostChange(post.tempId, { title: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-slate-500">Scheduled Date</Label>
                          <Input
                            type="date"
                            value={post.scheduledDate || ''}
                            onChange={(e) =>
                              handlePostChange(post.tempId, {
                                scheduledDate: e.target.value || null,
                              })
                            }
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-slate-500">Content Type</Label>
                          <Select
                            value={post.postType}
                            onValueChange={(v) =>
                              handlePostChange(post.tempId, { postType: v as PostType })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue>{getPostTypeLabel(post.postType)}</SelectValue>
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

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                        <div>
                          <Label className="text-xs text-slate-500">Assigned Employee</Label>
                          <Select
                            value={post.assignedTo || ''}
                            onValueChange={(v) =>
                              handlePostChange(post.tempId, { assignedTo: v })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue>{getEmployeeLabel(post.assignedTo)}</SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              {availableEmployees.map((emp) => (
                                <SelectItem key={emp._id} value={emp._id}>
                                  {emp.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label className="text-xs text-slate-500">Priority</Label>
                          <Select
                            value={post.priority}
                            onValueChange={(v) =>
                              handlePostChange(post.tempId, {
                                priority: v as TaskPriority,
                              })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue className="capitalize">{post.priority}</SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="low">Low</SelectItem>
                              <SelectItem value="medium">Medium</SelectItem>
                              <SelectItem value="high">High</SelectItem>
                              <SelectItem value="urgent">Urgent</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label className="text-xs text-slate-500">Content Pillar</Label>
                          <Input
                            value={post.contentPillar || ''}
                            onChange={(e) =>
                              handlePostChange(post.tempId, {
                                contentPillar: e.target.value,
                              })
                            }
                            placeholder="e.g. Educational"
                          />
                        </div>
                      </div>

                      <div>
                        <Label className="text-xs text-slate-500">Platforms</Label>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {PLATFORMS.map((pl) => {
                            const active = post.platforms.includes(pl.value);
                            return (
                              <button
                                key={pl.value}
                                type="button"
                                onClick={() => togglePlatform(post.tempId, pl.value)}
                                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                                  active
                                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                {pl.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div>
                          <Label className="text-xs text-slate-500">Caption</Label>
                          <Textarea
                            rows={2}
                            value={post.caption || ''}
                            onChange={(e) =>
                              handlePostChange(post.tempId, { caption: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-slate-500">
                            Shot List / Visual Instructions
                          </Label>
                          <Textarea
                            rows={2}
                            value={post.shotList || ''}
                            onChange={(e) =>
                              handlePostChange(post.tempId, { shotList: e.target.value })
                            }
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                        <div>
                          <Label className="text-xs text-slate-500">On-Screen Text</Label>
                          <Input
                            value={post.onScreenText || ''}
                            onChange={(e) =>
                              handlePostChange(post.tempId, {
                                onScreenText: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-slate-500">CTA</Label>
                          <Input
                            value={post.cta || ''}
                            onChange={(e) =>
                              handlePostChange(post.tempId, { cta: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-slate-500">Hashtags</Label>
                          <Input
                            value={post.hashtags.join(' ')}
                            onChange={(e) =>
                              handlePostChange(post.tempId, {
                                hashtags: e.target.value
                                  .split(/\s+/)
                                  .filter(Boolean),
                              })
                            }
                          />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={handleReset}>
                Upload Different File
              </Button>
              <Button
                type="button"
                disabled={
                  !selectedClientId ||
                  editablePosts.length === 0 ||
                  confirmMutation.isPending ||
                  (preview.duplicateCheck.isDuplicate && !allowDuplicate)
                }
                onClick={() => confirmMutation.mutate()}
                className="gap-2 bg-emerald-600 text-white hover:bg-emerald-700"
              >
                {confirmMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving Plan...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Save Plan ({editablePosts.length} Posts)
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
