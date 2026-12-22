'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Globe,
  Layers,
  List as ListIcon,
  Loader2,
  SlidersHorizontal,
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
} from '@/types';
import { PLATFORMS, POST_TYPES } from '@/utils/constants';
import { extractErrorMessage } from '@/components/posts/postHelpers';
import { SearchableSelect } from '@/components/common/SearchableSelect';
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

const MAPPING_TARGET_OPTIONS = [
  { value: 'title', label: 'Post Title' },
  { value: 'scheduledDate', label: 'Scheduled Date' },
  { value: 'scheduledEndDate', label: 'End Date' },
  { value: 'contentFormat', label: 'Content Type / Format' },
  { value: 'contentPillar', label: 'Content Goal' },
  { value: 'contentPillarSubtype', label: 'Target Audience' },
  { value: 'description', label: 'Description / Concept' },
  { value: 'caption', label: 'Caption / Copy' },
  { value: 'shotList', label: 'Shot List / Visuals' },
  { value: 'onScreenText', label: 'On-Screen Text' },
  { value: 'cta', label: 'CTA' },
  { value: 'platforms', label: 'Platforms' },
  { value: 'weekLabel', label: 'Week Label' },
  { value: 'stage', label: 'Stage' },
  { value: 'status', label: 'Status' },
  { value: 'language', label: 'Language' },
  { value: 'mediaReferences', label: 'Media References' },
  { value: 'notes', label: 'Notes / Remarks' },
  { value: 'hashtags', label: 'Hashtags' },
  { value: 'ignore', label: 'Ignore' },
  { value: 'unmapped', label: 'Keep as Unmapped Note' },
];

const WEEK_ROW_CARD_STYLES = [
  'border-[#e2d4ec] bg-[#f2eaf6] hover:bg-[#eadcf1]',
  'border-[#d0dff2] bg-[#e6eef8] hover:bg-[#dce7f5]',
  'border-[#d3dcd5] bg-[#e7ece8] hover:bg-[#dce4de]',
  'border-[#eed4d2] bg-[#f8eae9] hover:bg-[#f4dedc]',
  'border-[#f2deb8] bg-[#fcf0d8] hover:bg-[#fae7c2]',
];

const STRATEGY_LABELS: Record<string, string> = {
  static_table: 'Strategy 1: Static Table (Cheerio)',
  static_cards: 'Strategy 1: Static Cards / Grid (Cheerio)',
  embedded_json: 'Strategy 2: Embedded JSON / JSON-LD',
  script_ast: 'Strategy 3: JS AST (Acorn)',
  ai_fallback: 'Strategy 5: AI Extraction',
};

function normalizePostTypeClient(raw = ''): PostType {
  const val = raw.toLowerCase().trim();
  if (!val) return 'text';
  if (/reel|short/.test(val)) return 'reel';
  if (/carousel|swipe|multi|slider/.test(val)) return 'carousel';
  if (/story|stories/.test(val)) return 'story';
  if (/video|vlog|igtv|clip|motion/.test(val)) return 'video';
  if (/image|static|photo|graphic|poster|infographic|meme|banner|post/.test(val)) return 'image';
  return 'text';
}

function normalizePlatformsClient(raw = ''): Platform[] {
  const lower = raw.toLowerCase();
  const found: Platform[] = [];
  if (/instagram|\big\b/.test(lower)) found.push('instagram');
  if (/facebook|\bfb\b/.test(lower)) found.push('facebook');
  if (/linkedin|\bli\b/.test(lower)) found.push('linkedin');
  if (/twitter|\bx\.com\b|\btweet\b/.test(lower)) found.push('twitter');
  if (/pinterest/.test(lower)) found.push('pinterest');
  if (/youtube|\byt\b/.test(lower)) found.push('youtube');
  if (/\bother\b/.test(lower)) found.push('other');
  return Array.from(new Set(found));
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
  const [fieldMappings, setFieldMappings] = useState<Record<string, string>>({});
  const [showMappingPanel, setShowMappingPanel] = useState(false);
  const [saveMappingProfile, setSaveMappingProfile] = useState(true);
  const [profileName, setProfileName] = useState('');
  const [defaultAssigneeId, setDefaultAssigneeId] = useState<string>('');
  const [assignToClient, setAssignToClient] = useState(true);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [groupByDate, setGroupByDate] = useState(false);
  const [importMode, setImportMode] = useState<'file' | 'url'>('file');
  const [sourceUrlInput, setSourceUrlInput] = useState('');
  const [fetchError, setFetchError] = useState<string | null>(null);

  const clientsQuery = useQuery({
    queryKey: ['clients', 'import-dropdown'],
    queryFn: () => clientsApi.getClients({ limit: 100 }),
    enabled: open,
  });

  const clients: Client[] = useMemo(
    () => clientsQuery.data?.data ?? clientsQuery.data?.clients ?? [],
    [clientsQuery.data]
  );

  const [downloadingFormat, setDownloadingFormat] = useState<'excel' | 'word' | 'pdf' | null>(null);
  const [previewMode, setPreviewMode] = useState<'list' | 'calendar'>('calendar');
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date());
  const [reviewedIds, setReviewedIds] = useState<Set<string>>(() => new Set());
  const [activeCalendarPostId, setActiveCalendarPostId] = useState<string | null>(null);

  const handleDownloadTemplate = async (format: 'excel' | 'word' | 'pdf') => {
    try {
      setDownloadingFormat(format);
      const blob = await importsApi.downloadTemplate(format);
      const ext = format === 'excel' ? 'xlsx' : format === 'word' ? 'docx' : 'pdf';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `socialflow-calendar-template.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(extractErrorMessage(err, `Failed to download ${format} template`));
    } finally {
      setDownloadingFormat(null);
    }
  };

  const updateEditablePost = (
    tempId: string,
    patch: Partial<ParsedImportPost>
  ) => {
    setEditablePosts((prev) =>
      prev.map((p) => (p.tempId === tempId ? { ...p, ...patch } : p))
    );
  };

  const applyPreviewSuccess = (data: ParsedImportPreview) => {
    setFetchError(null);
    setPreview(data);
    setEditablePlan(data.plan);
    setEditablePosts(data.posts);
    setReviewedIds(new Set());
    setActiveCalendarPostId(null);
    const firstDated = (data.posts || []).find((p) => p.scheduledDate)?.scheduledDate;
    if (firstDated) {
      try {
        setCalendarMonth(parseISO(firstDated));
      } catch {
        // keep current month
      }
    }
    setFieldMappings(data.fieldMappings || {});
    setShowMappingPanel((data.unrecognizedKeys?.length ?? 0) > 0);
    setProfileName(
      data.matchedProfile?.name ||
        `${data.plan.brandName || 'Custom'} (${data.strategy || 'auto'})`
    );
    setSaveMappingProfile(true);
    setAllowDuplicate(false);

    if (data.assignedEmployees.length > 0) {
      setDefaultAssigneeId(data.assignedEmployees[0]._id);
    } else {
      setDefaultAssigneeId('');
    }
    toast.success(`Extracted ${data.totalPosts} post(s)`);
  };

  const parseMutation = useMutation({
    mutationFn: async (opts?: { forceAi?: boolean }) => {
      if (!selectedFile) throw new Error('Please choose an HTML file');
      const formData = new FormData();
      formData.append('file', selectedFile);
      if (selectedClientId) {
        formData.append('clientId', selectedClientId);
      }
      if (opts?.forceAi) {
        formData.append('forceAi', 'true');
      }
      return importsApi.parseHtml(formData);
    },
    onSuccess: (res) => applyPreviewSuccess(res.data),
    onError: (err) => {
      const msg = extractErrorMessage(err, 'Failed to parse HTML file');
      setFetchError(msg);
      toast.error(msg);
    },
  });

  const fetchUrlMutation = useMutation({
    mutationFn: async (opts?: { forceAi?: boolean }) => {
      const trimmed = sourceUrlInput.trim();
      if (!trimmed) throw new Error('Please enter a public website URL');
      const hashIdx = trimmed.indexOf('#');
      const fragment = hashIdx !== -1 ? trimmed.slice(hashIdx + 1).trim() : '';
      return importsApi.fetchUrl({
        url: trimmed,
        fragment: fragment || undefined,
        clientId: selectedClientId || undefined,
        forceAi: opts?.forceAi,
      });
    },
    onSuccess: (res) => applyPreviewSuccess(res.data),
    onError: (err) => {
      const msg = extractErrorMessage(err, 'Failed to fetch content calendar from URL');
      setFetchError(msg);
      toast.error(msg);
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
        strategy: preview?.strategy,
        structureSignature: preview?.structureSignature,
        rawKeys: preview?.rawKeys || [],
        fieldMappings,
        saveMappingProfile,
        profileName,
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
      toast.success(`Saved ${count} post(s) to Content Plans & Calendar`);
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
    setSourceUrlInput('');
    setFetchError(null);
    setPreview(null);
    setEditablePlan(null);
    setEditablePosts([]);
    setFieldMappings({});
    setShowMappingPanel(false);
    setDefaultAssigneeId('');
    setAllowDuplicate(false);
  };

  const handleFieldMappingChange = (rawKey: string, targetField: string) => {
    const nextMappings = { ...fieldMappings, [rawKey]: targetField };
    setFieldMappings(nextMappings);

    if (!preview?.rawRecords) return;

    // Live re-map rawRecords into editablePosts while keeping current assignedTo
    setEditablePosts((prevPosts) =>
      preview.rawRecords!.map((rec, idx) => {
        const existing = prevPosts[idx];
        const mapped: Record<string, string> = {};
        const unmappedFields: Record<string, string> = {};

        for (const [k, v] of Object.entries(rec)) {
          const val = String(v || '').trim();
          if (!val) continue;
          const t = nextMappings[k];
          if (!t || t === 'ignore' || t === 'unmapped') {
            if (t === 'unmapped') unmappedFields[k] = val;
            continue;
          }
          mapped[t] = mapped[t] ? `${mapped[t]}\n${val}` : val;
        }

        const contentFormat = mapped.contentFormat || '';
        const postType = normalizePostTypeClient(contentFormat);
        const platforms = normalizePlatformsClient(mapped.platforms || mapped.platform || '');
        const scheduledDate =
          /^\d{4}-\d{2}-\d{2}$/.test(mapped.scheduledDate || '')
            ? mapped.scheduledDate
            : existing?.scheduledDate || null;
        const scheduledEndDate =
          /^\d{4}-\d{2}-\d{2}$/.test(mapped.scheduledEndDate || '')
            ? mapped.scheduledEndDate
            : existing?.scheduledEndDate || null;

        return {
          ...(existing || {
            tempId: `import-${idx + 1}`,
            priority: 'medium',
            hashtags: [],
          }),
          title: mapped.title || existing?.title || `Imported Post #${idx + 1}`,
          scheduledDate,
          scheduledEndDate,
          contentFormat,
          postType,
          contentPillar: mapped.contentPillar || '',
          contentPillarSubtype: mapped.contentPillarSubtype || '',
          description: mapped.description || '',
          caption: mapped.caption || '',
          shotList: mapped.shotList || '',
          onScreenText: mapped.onScreenText || '',
          cta: mapped.cta || '',
          platforms,
          weekLabel: mapped.weekLabel || '',
          stage: mapped.stage || mapped.status || '',
          status: mapped.status || '',
          language: mapped.language || '',
          notes: mapped.notes || '',
          unmappedFields,
          missingFields: [
            ...(!mapped.title ? ['title'] : []),
            ...(!scheduledDate ? ['scheduledDate'] : []),
          ],
          needsReview: !mapped.title || !scheduledDate,
        };
      })
    );
  };

  const handlePostChange = (
    tempId: string,
    patch: Partial<ParsedImportPost>
  ) => {
    setEditablePosts((prev) =>
      prev.map((p) => {
        if (p.tempId !== tempId) return p;
        const next = { ...p, ...patch };
        const missingFields: string[] = [];
        if (!next.title || /^Imported Post #\d+$/i.test(next.title.trim())) {
          missingFields.push('title');
        }
        if (!next.scheduledDate) {
          missingFields.push('scheduledDate');
        }
        return {
          ...next,
          missingFields,
          needsReview: missingFields.length > 0,
        };
      })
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
            <FileCode2 className="h-5 w-5 text-[#244530]" />
            Adaptive HTML Content Calendar Import
          </DialogTitle>
          <DialogDescription>
            Supports static tables, cards, JavaScript-generated calendars (Acorn AST), and optional AI fallback with reusable mapping profiles.
          </DialogDescription>
        </DialogHeader>

        {!preview ? (
          <div className="space-y-5 py-2">
            {/* Import Method Switcher */}
            <div className="inline-flex rounded-lg border border-[#e1e6dc] bg-slate-100/70 p-1">
              <button
                type="button"
                onClick={() => {
                  setImportMode('file');
                  setFetchError(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition ${
                  importMode === 'file'
                    ? 'bg-[#fefffb] text-[#1d2d22] shadow-sm'
                    : 'text-[#546359] hover:text-[#1d2d22]'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                Upload HTML File
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportMode('url');
                  setFetchError(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition ${
                  importMode === 'url'
                    ? 'bg-[#fefffb] text-[#1d2d22] shadow-sm'
                    : 'text-[#546359] hover:text-[#1d2d22]'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Fetch by URL
              </button>
            </div>

            <div className="space-y-2">
              <Label>Target Company / Client</Label>
              <SearchableSelect
                value={selectedClientId}
                onValueChange={(v) => setSelectedClientId(v ?? '')}
                placeholder={selectedClientLabel}
                searchPlaceholder="Search company or client..."
                emptyText="No client found."
                className="w-full sm:w-[320px]"
                popoverClassName="w-[320px] max-w-[90vw]"
                options={clients.map((c) => ({
                  value: c._id,
                  label:
                    c.companyName && c.name && c.companyName !== c.name
                      ? `${c.companyName} (${c.name})`
                      : c.companyName || c.name || 'Unnamed',
                  searchKeywords: `${c.name ?? ''} ${c.companyName ?? ''}`,
                }))}
              />
            </div>

            {importMode === 'file' ? (
              <div className="space-y-3">
                {/* Ready-made templates: no AI needed */}
                <div className="flex flex-col gap-3 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#1d2d22]">
                      <FileText className="h-4 w-4 shrink-0 text-[#244530]" />
                      <span>Ready-made templates: no AI needed</span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#546359]">
                      Download one, put each post&apos;s content in its fields, and upload it here. It imports instantly, word for word.
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={downloadingFormat !== null}
                      onClick={() => handleDownloadTemplate('excel')}
                      className="h-8 gap-1.5 border-[#e1e6dc] bg-[#fefffb] px-3 text-xs font-medium text-[#1d2d22] hover:bg-[#e7f0e3]"
                    >
                      {downloadingFormat === 'excel' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                      )}
                      Excel
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={downloadingFormat !== null}
                      onClick={() => handleDownloadTemplate('word')}
                      className="h-8 gap-1.5 border-[#e1e6dc] bg-[#fefffb] px-3 text-xs font-medium text-[#1d2d22] hover:bg-[#e7f0e3]"
                    >
                      {downloadingFormat === 'word' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 text-blue-700" />
                      )}
                      Word
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={downloadingFormat !== null}
                      onClick={() => handleDownloadTemplate('pdf')}
                      className="h-8 gap-1.5 border-[#e1e6dc] bg-[#fefffb] px-3 text-xs font-medium text-[#1d2d22] hover:bg-[#e7f0e3]"
                    >
                      {downloadingFormat === 'pdf' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 text-rose-700" />
                      )}
                      PDF
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Content Calendar File (.xlsx, .docx, .pdf, .html)</Label>
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#e1e6dc] bg-[#f7f9f3] p-8 text-center transition hover:border-[#244530] hover:bg-[#e7f0e3]">
                    <Upload className="h-8 w-8 text-[#244530]" />
                    <span className="mt-2 text-sm font-medium text-[#1d2d22]">
                      {selectedFile
                        ? selectedFile.name
                        : 'Click to choose an Excel, Word, PDF, or HTML file'}
                    </span>
                    <span className="mt-1 text-xs text-[#546359]">
                      Ready-made Excel, Word, PDF templates import instantly without AI. HTML tables/cards/JS also supported (max 10MB).
                    </span>
                    <input
                      type="file"
                      accept=".html,.htm,.xlsx,.xls,.csv,.docx,.pdf,text/html,text/csv,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        if (file && file.size > 10 * 1024 * 1024) {
                          toast.error('File must be 10MB or smaller');
                          e.target.value = '';
                          return;
                        }
                        setSelectedFile(file);
                      }}
                    />
                  </label>
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] p-4">
                <div className="space-y-1.5">
                  <Label htmlFor="import-url-input">Public Website URL</Label>
                  <Input
                    id="import-url-input"
                    type="url"
                    value={sourceUrlInput}
                    onChange={(e) => {
                      setSourceUrlInput(e.target.value);
                      if (fetchError) setFetchError(null);
                    }}
                    placeholder="https://example.com/calendar#november"
                    className="bg-[#fefffb]"
                  />
                  <p className="text-xs text-[#546359]">
                    Supports public HTML pages, embedded JSON, and JS calendar variables. URL fragments (e.g.{' '}
                    <code className="rounded bg-slate-200/70 px-1 py-0.5 text-[11px]">#november</code>) are
                    preserved as section-selection hints.
                  </p>
                </div>
              </div>
            )}

            {fetchError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                {fetchError}
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              {importMode === 'file' ? (
                <Button
                  type="button"
                  disabled={!selectedFile || !selectedClientId || parseMutation.isPending}
                  onClick={() => parseMutation.mutate({})}
                  className="gap-2 bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
                >
                  {parseMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Extracting...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Parse &amp; Preview
                    </>
                  )}
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled={!sourceUrlInput.trim() || !selectedClientId || fetchUrlMutation.isPending}
                  onClick={() => fetchUrlMutation.mutate({})}
                  className="gap-2 bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
                >
                  {fetchUrlMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Fetching URL...
                    </>
                  ) : (
                    <>
                      <Globe className="h-4 w-4" />
                      Fetch &amp; Preview
                    </>
                  )}
                </Button>
              )}
            </DialogFooter>
          </div>
        ) : (() => {
          const activeIdx = activeCalendarPostId
            ? editablePosts.findIndex((p) => p.tempId === activeCalendarPostId)
            : -1;
          const activePost = activeIdx >= 0 ? editablePosts[activeIdx] : null;

          if (activePost) {
            const isReviewed = reviewedIds.has(activePost.tempId);
            const prevPost = activeIdx > 0 ? editablePosts[activeIdx - 1] : null;
            const nextPost =
              activeIdx < editablePosts.length - 1
                ? editablePosts[activeIdx + 1]
                : null;

            return (
              <div className="space-y-5 py-2">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setActiveCalendarPostId(null)}
                      className="h-8 gap-1.5 border-[#e1e6dc] bg-[#fefffb] text-xs font-medium text-[#1d2d22] hover:bg-[#e7f0e3]"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Back to Calendar
                    </Button>
                    {!isReviewed ? (
                      <Badge
                        variant="outline"
                        className="gap-1 border-amber-200 bg-amber-50 text-xs text-amber-800"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                        Unread / Needs Review
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="gap-1 border-[#c8dec0] bg-[#e7f0e3] text-xs text-[#244530]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Reviewed
                      </Badge>
                    )}
                    <Badge variant="outline" className="border-[#e1e6dc] bg-[#fefffb] text-xs">
                      {activePost.scheduledDate || 'Unscheduled'}
                    </Badge>
                    <span className="text-xs text-[#546359]">
                      Post {activeIdx + 1} of {editablePosts.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!prevPost}
                      onClick={() =>
                        prevPost && setActiveCalendarPostId(prevPost.tempId)
                      }
                      className="h-8 gap-1 border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Prev
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!nextPost}
                      onClick={() =>
                        nextPost && setActiveCalendarPostId(nextPost.tempId)
                      }
                      className="h-8 gap-1 border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-5 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-5">
                  <div>
                    <h3 className="text-xl font-bold text-[#1d2d22]">
                      {activePost.title || 'Untitled Post'}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#546359]">
                      Review or edit extracted details, then mark as read to clear the warning icon.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="space-y-1.5 lg:col-span-2">
                        <Label className="text-xs text-[#546359]">Title</Label>
                        <Input
                          value={activePost.title}
                          onChange={(e) =>
                            updateEditablePost(activePost.tempId, { title: e.target.value })
                          }
                          className="h-9 border-[#e1e6dc] text-sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs text-[#546359]">Scheduled Date</Label>
                        <Input
                          type="date"
                          value={(activePost.scheduledDate || '').slice(0, 10)}
                          onChange={(e) =>
                            updateEditablePost(activePost.tempId, {
                              scheduledDate: e.target.value,
                            })
                          }
                          className="h-9 border-[#e1e6dc] text-sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs text-[#546359]">Post Type</Label>
                        <select
                          value={activePost.postType}
                          onChange={(e) =>
                            updateEditablePost(activePost.tempId, {
                              postType: e.target.value as PostType,
                            })
                          }
                          className="h-9 w-full rounded-md border border-[#e1e6dc] bg-[#fefffb] px-2.5 text-sm text-[#1d2d22]"
                        >
                          {POST_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs text-[#546359]">Content Pillar</Label>
                        <Input
                          value={activePost.contentPillar || ''}
                          onChange={(e) =>
                            updateEditablePost(activePost.tempId, {
                              contentPillar: e.target.value,
                            })
                          }
                          className="h-9 border-[#e1e6dc] text-sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs text-[#546359]">CTA</Label>
                        <Input
                          value={activePost.cta || ''}
                          onChange={(e) =>
                            updateEditablePost(activePost.tempId, { cta: e.target.value })
                          }
                          className="h-9 border-[#e1e6dc] text-sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs text-[#546359]">Notes</Label>
                        <Input
                          value={activePost.notes || ''}
                          onChange={(e) =>
                            updateEditablePost(activePost.tempId, { notes: e.target.value })
                          }
                          className="h-9 border-[#e1e6dc] text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label className="text-xs text-[#546359]">Caption</Label>
                        <Textarea
                          rows={6}
                          value={activePost.caption || ''}
                          onChange={(e) =>
                            updateEditablePost(activePost.tempId, { caption: e.target.value })
                          }
                          className="border-[#e1e6dc] text-sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs text-[#546359]">Description / Visual Brief</Label>
                        <Textarea
                          rows={6}
                          value={activePost.description || ''}
                          onChange={(e) =>
                            updateEditablePost(activePost.tempId, {
                              description: e.target.value,
                            })
                          }
                          className="border-[#e1e6dc] text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e1e6dc] pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setActiveCalendarPostId(null)}
                      className="border-[#e1e6dc]"
                    >
                      Back to Calendar
                    </Button>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        onClick={() => {
                          setReviewedIds((prev) => {
                            const next = new Set(prev);
                            next.add(activePost.tempId);
                            return next;
                          });
                          setActiveCalendarPostId(null);
                        }}
                        className="gap-1.5 bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {isReviewed ? 'Reviewed ✓' : 'Mark as Read'}
                      </Button>
                      {nextPost && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setReviewedIds((prev) => {
                              const next = new Set(prev);
                              next.add(activePost.tempId);
                              return next;
                            });
                            setActiveCalendarPostId(nextPost.tempId);
                          }}
                          className="gap-1 border-[#c8dec0] bg-[#e7f0e3] text-[#244530] hover:bg-[#d8e8d2]"
                        >
                          Mark Read & Next
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          }

          return (
          <div className="space-y-5 py-2">
            {/* Strategy & Profile Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {preview.sourceUrl && (
                  <Badge variant="outline" className="max-w-md truncate gap-1 bg-[#fefffb] text-slate-700">
                    <Globe className="h-3.5 w-3.5 shrink-0 text-[#244530]" />
                    <span className="truncate">{preview.sourceUrl}</span>
                  </Badge>
                )}
                <Badge variant="outline" className="gap-1 bg-[#fefffb]">
                  <Layers className="h-3.5 w-3.5 text-[#244530]" />
                  {STRATEGY_LABELS[preview.strategy || 'static_table'] || preview.strategy}
                </Badge>
                {preview.matchedProfile && (
                  <Badge className="bg-emerald-100 text-emerald-800">
                    Reused Profile: {preview.matchedProfile.name} (used {preview.matchedProfile.usageCount}×)
                  </Badge>
                )}
                {(preview.unrecognizedKeys?.length ?? 0) > 0 && (
                  <Badge className="bg-amber-100 text-amber-800">
                    {preview.unrecognizedKeys!.length} Unrecognized Field(s)
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('calendar')}
                    className={`inline-flex h-6 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors ${
                      previewMode === 'calendar'
                        ? 'bg-[#ddf78c] font-semibold text-[#1d2d22]'
                        : 'text-[#546359] hover:text-[#1d2d22]'
                    }`}
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    Calendar
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('list')}
                    className={`inline-flex h-6 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors ${
                      previewMode === 'list'
                        ? 'bg-[#ddf78c] font-semibold text-[#1d2d22]'
                        : 'text-[#546359] hover:text-[#1d2d22]'
                    }`}
                  >
                    <ListIcon className="h-3.5 w-3.5" />
                    List
                  </button>
                </div>
                {((importMode === 'file' && selectedFile) ||
                  (importMode === 'url' && sourceUrlInput.trim())) &&
                  preview.strategy !== 'ai_fallback' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={parseMutation.isPending || fetchUrlMutation.isPending}
                      onClick={() => {
                        if (importMode === 'file') {
                          parseMutation.mutate({ forceAi: true });
                        } else {
                          fetchUrlMutation.mutate({ forceAi: true });
                        }
                      }}
                      className="h-7 gap-1.5 border-[#c8dec0] bg-[#e7f0e3] text-xs font-medium text-[#244530] hover:bg-[#d8e8d2]"
                    >
                      {parseMutation.isPending || fetchUrlMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      Re-extract with AI
                    </Button>
                  )}
                {(preview.rawKeys?.length ?? 0) > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowMappingPanel((v) => !v)}
                    className="h-7 gap-1.5 bg-[#fefffb] text-xs"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    {showMappingPanel ? 'Hide Field Mapping' : `Field Mapping (${preview.rawKeys!.length})`}
                  </Button>
                )}
              </div>
            </div>

            {/* Adaptive Field Mapping Panel */}
            {showMappingPanel && (preview.rawKeys?.length ?? 0) > 0 && (
              <Card className="border-[#d5ded1] bg-[#e7f0e3]/40">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold text-[#1d2d22]">
                    Field Mapping &amp; Reusable Profile
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {preview.rawKeys!.map((rawKey) => {
                      const currentTarget = fieldMappings[rawKey] || 'unmapped';
                      const isUnmapped = currentTarget === 'unmapped';
                      return (
                        <div
                          key={rawKey}
                          className={`rounded-lg border bg-[#fefffb] p-2.5 ${
                            isUnmapped ? 'border-amber-300' : 'border-[#e1e6dc]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 pb-1">
                            <span className="truncate text-xs font-semibold text-slate-800">
                              {rawKey}
                            </span>
                            {isUnmapped && (
                              <span className="text-[10px] font-semibold text-amber-700">
                                Unmapped
                              </span>
                            )}
                          </div>
                          <select
                            value={currentTarget}
                            onChange={(e) => handleFieldMappingChange(rawKey, e.target.value)}
                            className="h-8 w-full rounded-md border border-[#e1e6dc] bg-[#fefffb] px-2 text-xs text-slate-700 outline-none focus:border-[#244530]"
                          >
                            {MAPPING_TARGET_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-col gap-3 rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-3 sm:flex-row sm:items-center sm:justify-between">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                      <Checkbox
                        checked={saveMappingProfile}
                        onCheckedChange={(v) => setSaveMappingProfile(Boolean(v))}
                      />
                      Save this mapping as a reusable profile for future HTML imports
                    </label>
                    {saveMappingProfile && (
                      <Input
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        placeholder="Profile name..."
                        className="h-8 max-w-xs text-xs"
                      />
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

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
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] p-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase text-[#546359]">
                  Company / Client
                </Label>
                <SearchableSelect
                  value={selectedClientId}
                  onValueChange={(v) => setSelectedClientId(v ?? '')}
                  placeholder={selectedClientLabel}
                  searchPlaceholder="Search company or client..."
                  emptyText="No client found."
                  popoverClassName="w-[360px] max-w-[90vw]"
                  options={clients.map((c) => ({
                    value: c._id,
                    label:
                      c.companyName && c.name && c.companyName !== c.name
                        ? `${c.companyName} (${c.name})`
                        : c.companyName || c.name || 'Unnamed',
                    searchKeywords: `${c.name ?? ''} ${c.companyName ?? ''}`,
                  }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase text-[#546359]">
                  <Users className="h-3.5 w-3.5" />
                  {preview.assignedEmployees.length > 0
                    ? `Auto-Assigned Team (${preview.assignedEmployees.length})`
                    : 'Select Employee (None Assigned to Client)'}
                </Label>
                <Select value={defaultAssigneeId} onValueChange={(v) => handleBulkAssign(v ?? '')}>
                  <SelectTrigger className="bg-[#fefffb]">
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
                  <label className="mt-1 flex items-center gap-2 text-xs text-[#546359]">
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
              <Card className="border-[#e1e6dc]">
                <CardHeader className="pb-3">
                  <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                    <span>Campaign Overview</span>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="secondary">
                        Total Posts: {editablePosts.length}
                      </Badge>
                      {(preview.detectedMonth || preview.detectedYear) && (
                        <Badge variant="outline" className="border-[#d5ded1] bg-[#e7f0e3] text-[#244530]">
                          {[preview.detectedMonth, preview.detectedYear].filter(Boolean).join(' ')}
                        </Badge>
                      )}
                      {(preview.duplicateCount ?? 0) > 0 && (
                        <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700">
                          Duplicates: {preview.duplicateCount}
                        </Badge>
                      )}
                      <Badge
                        variant="outline"
                        className="border-emerald-200 bg-emerald-50 text-emerald-700"
                      >
                        Mapped: {editablePosts.filter((p) => !p.needsReview).length}
                      </Badge>
                      {editablePosts.some((p) => p.needsReview) && (
                        <Badge
                          variant="outline"
                          className="border-amber-200 bg-amber-50 text-amber-800"
                        >
                          Needs Review: {editablePosts.filter((p) => p.needsReview).length}
                        </Badge>
                      )}
                      {breakdownEntries.map(([type, count]) => (
                        <Badge key={type} variant="outline" className="capitalize">
                          {type}: {count}
                        </Badge>
                      ))}
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d5ded1] bg-[#e7f0e3] px-3 py-2 text-xs">
                    <span className="font-medium text-[#244530]">
                      Importing for Next Month? Shift all post dates to target month:
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="month"
                        aria-label="Target month for imported calendar"
                        defaultValue={
                          editablePosts[0]?.scheduledDate?.slice(0, 7) ||
                          new Date().toISOString().slice(0, 7)
                        }
                        onChange={(e) => {
                          const ym = e.target.value;
                          if (!/^\d{4}-\d{2}$/.test(ym)) return;
                          const [yrStr, moStr] = ym.split('-');
                          const yr = Number(yrStr);
                          const mo = Number(moStr);
                          const maxDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
                          setEditablePosts((prev) =>
                            prev.map((p) => {
                              if (!p.scheduledDate) return p;
                              const day = Math.min(
                                Number(p.scheduledDate.slice(8, 10)) || 1,
                                maxDay
                              );
                              return {
                                ...p,
                                scheduledDate: `${yrStr}-${moStr}-${String(day).padStart(2, '0')}`,
                              };
                            })
                          );
                          toast.success(`Shifted post dates to ${ym}`);
                        }}
                        className="h-7 rounded border border-[#d5ded1] bg-[#fefffb] px-2 text-xs text-slate-700 outline-none focus:border-[#244530]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div>
                      <Label className="text-xs text-[#546359]">Campaign Name</Label>
                      <Input
                        value={editablePlan.campaignName}
                        onChange={(e) =>
                          setEditablePlan({ ...editablePlan, campaignName: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-[#546359]">Brand / Company Name</Label>
                      <Input
                        value={editablePlan.brandName}
                        onChange={(e) =>
                          setEditablePlan({ ...editablePlan, brandName: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-[#546359]">Date Range</Label>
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
                      <Label className="text-xs text-[#546359]">Strategy &amp; Goals</Label>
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
                        <Label className="text-xs text-[#546359]">Posting Frequency</Label>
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
                      <Label className="text-xs text-[#546359]">Weekly Themes</Label>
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-800">
                  Post-wise Preview ({editablePosts.length})
                </h3>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex items-center rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-0.5">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('list')}
                      className={`inline-flex h-6 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors ${
                        previewMode === 'list'
                          ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                          : 'text-[#546359] hover:text-[#1d2d22]'
                      }`}
                    >
                      <ListIcon className="h-3.5 w-3.5" />
                      List
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('calendar')}
                      className={`inline-flex h-6 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors ${
                        previewMode === 'calendar'
                          ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                          : 'text-[#546359] hover:text-[#1d2d22]'
                      }`}
                    >
                      <CalendarDays className="h-3.5 w-3.5" />
                      Calendar
                    </button>
                  </div>
                  {previewMode === 'list' && (
                    <Button
                      type="button"
                      variant={groupByDate ? 'secondary' : 'outline'}
                      size="sm"
                      onClick={() => setGroupByDate((v) => !v)}
                      className="h-7 text-xs"
                    >
                      {groupByDate ? 'Flat List View' : 'Group by Date'}
                    </Button>
                  )}
                  <span className="text-xs text-[#546359]">
                    Posts will be saved as Planned (never auto-published)
                  </span>
                </div>
              </div>

              {(preview.skippedRecords?.length ?? 0) > 0 && (
                <div className="rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3 text-xs text-slate-700">
                  <div className="font-semibold text-slate-800">
                    Skipped / Empty Records ({preview.skippedRecords?.length})
                  </div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {preview.skippedRecords?.slice(0, 5).map((sr) => (
                      <li key={sr.tempId}>
                        {sr.sourceLocation || sr.tempId}: {sr.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {previewMode === 'calendar' ? (
                (() => {
                  const monthStart = startOfMonth(calendarMonth);
                  const monthEnd = endOfMonth(calendarMonth);
                  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
                  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
                  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });
                  const postsByDay = new Map<string, ParsedImportPost[]>();
                  const unscheduled: ParsedImportPost[] = [];

                  for (const p of editablePosts) {
                    const key = (p.scheduledDate || '').slice(0, 10);
                    if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
                      if (!postsByDay.has(key)) postsByDay.set(key, []);
                      postsByDay.get(key)!.push(p);
                    } else {
                      unscheduled.push(p);
                    }
                  }

                  const unreviewedCount = editablePosts.filter(
                    (p) => !reviewedIds.has(p.tempId)
                  ).length;

                  return (
                    <div className="space-y-3 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            onClick={() => setCalendarMonth((m) => subMonths(m, 1))}
                            className="h-7 w-7 border-[#e1e6dc]"
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </Button>
                          <span className="text-sm font-semibold text-[#1d2d22]">
                            {format(calendarMonth, 'MMMM yyyy')}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            onClick={() => setCalendarMonth((m) => addMonths(m, 1))}
                            className="h-7 w-7 border-[#e1e6dc]"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-[#546359]">
                            {editablePosts.length - unscheduled.length} dated posts
                          </span>
                          {unreviewedCount > 0 ? (
                            <>
                              <Badge
                                variant="outline"
                                className="gap-1 border-amber-200 bg-amber-50 text-[11px] font-medium text-amber-800"
                              >
                                <AlertTriangle className="h-3 w-3 text-amber-600" />
                                {unreviewedCount} Unread
                              </Badge>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  setReviewedIds(new Set(editablePosts.map((p) => p.tempId)))
                                }
                                className="h-7 gap-1 border-[#c8dec0] bg-[#e7f0e3] px-2.5 text-xs font-medium text-[#244530] hover:bg-[#d8e8d2]"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Mark All Read
                              </Button>
                            </>
                          ) : (
                            <Badge
                              variant="outline"
                              className="gap-1 border-[#c8dec0] bg-[#e7f0e3] text-[11px] font-medium text-[#244530]"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              All Read
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-[#e1e6dc] bg-[#e1e6dc]">
                        {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((d) => (
                          <div
                            key={d}
                            className="bg-[#f7f9f3] py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-[#546359]"
                          >
                            {d}
                          </div>
                        ))}
                        {days.map((day, dayIdx) => {
                          const key = format(day, 'yyyy-MM-dd');
                          const dayPosts = postsByDay.get(key) || [];
                          const inMonth = isSameMonth(day, calendarMonth);
                          const todayFlag = isToday(day);
                          const weekIdx = Math.floor(dayIdx / 7);
                          const weekCardClass =
                            WEEK_ROW_CARD_STYLES[weekIdx % WEEK_ROW_CARD_STYLES.length];
                          return (
                            <div
                              key={key}
                              className={`min-h-[108px] bg-[#fefffb] p-2 transition-colors ${
                                !inMonth ? 'bg-[#f7f8f4]/70 opacity-60' : ''
                              } ${todayFlag ? 'bg-[#f8fce8]' : ''}`}
                            >
                              <div className="mb-1.5 flex items-center justify-between gap-1">
                                {dayPosts.length > 1 ? (
                                  <span className="rounded border border-[#e1e6dc] bg-[#f7f9f3] px-1.5 py-0.5 text-[10px] font-medium text-[#546359]">
                                    {dayPosts.length} tasks
                                  </span>
                                ) : (
                                  <span />
                                )}
                                <span
                                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                                    todayFlag
                                      ? 'bg-[#ddf78c] text-[#1d2d22]'
                                      : 'text-[#1d2d22]'
                                  }`}
                                >
                                  {format(day, 'd')}
                                </span>
                              </div>
                              <div className="space-y-1.5">
                                {dayPosts.map((dp) => {
                                  const isReviewed = reviewedIds.has(dp.tempId);
                                  return (
                                    <button
                                      key={dp.tempId}
                                      type="button"
                                      onClick={() => setActiveCalendarPostId(dp.tempId)}
                                      title="Click to inspect & mark as read"
                                      className={`w-full rounded-lg border px-2 py-1.5 text-left transition-all ${weekCardClass}`}
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#546359]">
                                          <span
                                            className={`h-1.5 w-1.5 rounded-full ${
                                              isReviewed ? 'bg-emerald-500' : 'bg-indigo-500'
                                            }`}
                                          />
                                          <span className="truncate">
                                            {dp.postType}
                                            {dp.platforms?.[0] ? ` • ${dp.platforms[0]}` : ''}
                                          </span>
                                        </span>
                                        {!isReviewed ? (
                                          <span
                                            title="Unread — click to review"
                                            className="inline-flex shrink-0 items-center text-amber-600"
                                          >
                                            <AlertTriangle className="h-3.5 w-3.5" />
                                          </span>
                                        ) : (
                                          <span
                                            title="Reviewed"
                                            className="inline-flex shrink-0 items-center text-emerald-700"
                                          >
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                          </span>
                                        )}
                                      </div>
                                      <p className="mt-0.5 line-clamp-2 text-[11px] font-semibold leading-snug text-[#1d2d22]">
                                        {dp.title}
                                      </p>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {unscheduled.length > 0 && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 text-xs text-amber-900">
                          <span className="font-semibold">Unscheduled ({unscheduled.length}): </span>
                          {unscheduled.map((u) => (
                            <button
                              key={u.tempId}
                              type="button"
                              onClick={() => setActiveCalendarPostId(u.tempId)}
                              className="mr-2 underline hover:text-amber-950"
                            >
                              {u.title}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : (
              <div className="space-y-3">
                {(groupByDate
                  ? [...editablePosts].sort((a, b) =>
                      (a.scheduledDate || '9999-99-99').localeCompare(b.scheduledDate || '9999-99-99')
                    )
                  : editablePosts
                ).map((post, idx) => (
                  <Card
                    key={post.tempId}
                    className={
                      post.isDuplicate
                        ? 'border-rose-300 bg-rose-50/30'
                        : post.needsReview
                          ? 'border-amber-300 bg-amber-50/30'
                          : 'border-[#e1e6dc]'
                    }
                  >
                    <CardContent className="space-y-3 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline">#{idx + 1}</Badge>
                          {groupByDate && (
                            <Badge variant="secondary">
                              {post.scheduledDate || 'Unscheduled'}
                            </Badge>
                          )}
                          {post.weekLabel && (
                            <Badge variant="secondary">{post.weekLabel}</Badge>
                          )}
                          {post.language && (
                            <Badge variant="outline" className="text-[11px]">
                              {post.language}
                            </Badge>
                          )}
                          {typeof post.confidenceScore === 'number' && (
                            <Badge
                              variant="outline"
                              className={
                                post.confidenceScore >= 80
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : post.confidenceScore >= 50
                                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                                    : 'border-rose-200 bg-rose-50 text-rose-700'
                              }
                            >
                              {post.confidenceScore}% conf
                            </Badge>
                          )}
                          {post.sourceLocation && (
                            <span className="text-[11px] text-slate-400">
                              {post.sourceLocation}
                            </span>
                          )}
                          {post.isDuplicate && (
                            <Badge className="bg-rose-100 text-rose-800">
                              Duplicate
                            </Badge>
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

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
                        <div className="md:col-span-2">
                          <Label className="text-xs text-[#546359]">Title</Label>
                          <Input
                            value={post.title}
                            onChange={(e) =>
                              handlePostChange(post.tempId, { title: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-[#546359]">Scheduled Date</Label>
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
                          <Label className="text-xs text-[#546359]">End Date</Label>
                          <Input
                            type="date"
                            value={post.scheduledEndDate || ''}
                            onChange={(e) =>
                              handlePostChange(post.tempId, {
                                scheduledEndDate: e.target.value || null,
                              })
                            }
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-[#546359]">Content Type</Label>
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
                          <Label className="text-xs text-[#546359]">Assigned Employee</Label>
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
                          <Label className="text-xs text-[#546359]">Content Goal</Label>
                          <Input
                            value={post.contentPillar || ''}
                            onChange={(e) =>
                              handlePostChange(post.tempId, {
                                contentPillar: e.target.value,
                              })
                            }
                            placeholder="e.g. Awareness / Engagement"
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-[#546359]">Target Audience</Label>
                          <Input
                            value={post.contentPillarSubtype || ''}
                            onChange={(e) =>
                              handlePostChange(post.tempId, {
                                contentPillarSubtype: e.target.value,
                              })
                            }
                            placeholder="e.g. Brides & Planners"
                          />
                        </div>
                      </div>

                      <div>
                        <Label className="text-xs text-[#546359]">Platforms</Label>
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
                                    ? 'border-blue-600 bg-[#e7f0e3] text-[#244530]'
                                    : 'border-[#e1e6dc] bg-[#fefffb] text-[#546359] hover:bg-[#f7f9f3]'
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
                          <Label className="text-xs text-[#546359]">
                            Description / Concept
                          </Label>
                          <Textarea
                            rows={2}
                            value={post.description || ''}
                            onChange={(e) =>
                              handlePostChange(post.tempId, { description: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-[#546359]">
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

                      <div>
                        <Label className="text-xs text-[#546359]">Caption / Copy</Label>
                        <Textarea
                          rows={2}
                          value={post.caption || ''}
                          onChange={(e) =>
                            handlePostChange(post.tempId, { caption: e.target.value })
                          }
                          placeholder="Post caption / copy..."
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                        <div>
                          <Label className="text-xs text-[#546359]">On-Screen Text</Label>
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
                          <Label className="text-xs text-[#546359]">CTA</Label>
                          <Input
                            value={post.cta || ''}
                            onChange={(e) =>
                              handlePostChange(post.tempId, { cta: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-[#546359]">Notes</Label>
                          <Input
                            value={post.notes || ''}
                            onChange={(e) =>
                              handlePostChange(post.tempId, { notes: e.target.value })
                            }
                          />
                        </div>
                      </div>

                      {post.unmappedFields && Object.keys(post.unmappedFields).length > 0 && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2 text-xs text-amber-900">
                          <span className="font-semibold">Preserved Unmapped Fields: </span>
                          {Object.entries(post.unmappedFields)
                            .map(([k, v]) => `${k}: ${v}`)
                            .join(' | ')}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
              )}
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
          );
        })()}
      </DialogContent>
    </Dialog>
  );
}
