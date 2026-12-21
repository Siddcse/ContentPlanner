'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import {
  Activity,
  Bot,
  Calendar,
  CheckCircle2,
  Coins,
  Cpu,
  KeyRound,
  Loader2,
  Pencil,
  Plug,
  Plus,
  Route,
  Search,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { agencyApi } from '@/services/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/utils/cn';

interface AiModelItem {
  label: string;
  modelId: string;
  inputPricePer1M: number;
  outputPricePer1M: number;
  enabled: boolean;
}

interface AiProviderItem {
  providerId: string;
  name: string;
  apiKeyMasked: string;
  hasCustomKey: boolean;
  hasEnvKey: boolean;
  keySource: 'custom' | 'env' | 'none';
  isActive: boolean;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | null;
  lastTestMessage: string;
  models: AiModelItem[];
}

interface AiUsageLog {
  _id?: string;
  task: string;
  providerId: string;
  modelId: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  status: 'success' | 'error';
  error?: string;
  createdAt: string;
}

interface AiSettingsData {
  aiEnabled: boolean;
  autoFallbackEnabled: boolean;
  monthlyTokenLimit: number;
  providers: AiProviderItem[];
  taskRouting: {
    calendarExtraction: { providerId: string; modelId: string };
    fallbackModel: { providerId: string; modelId: string };
  };
  usage: {
    totalRequests: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    estimatedCostUsd: number;
    lastUsedAt: string | null;
    recentLogs: AiUsageLog[];
  };
}

interface AvailableProviderModel {
  modelId: string;
  label: string;
  inputPricePer1M: number;
  outputPricePer1M: number;
  isFree: boolean;
}

function getErrMsg(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null) {
    const err = error as {
      response?: { data?: { error?: string; message?: string } };
      message?: string;
    };
    return err.response?.data?.error || err.response?.data?.message || err.message || fallback;
  }
  return fallback;
}

function formatRelative(dateStr?: string | null): string {
  if (!dateStr) return 'Never tested';
  try {
    return formatDistanceToNow(parseISO(dateStr), { addSuffix: true });
  } catch {
    return 'Recently';
  }
}

export function AiSettingsPanel() {
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<'providers' | 'routing' | 'usage'>('providers');

  // Provider dialog state
  const [providerDialogOpen, setProviderDialogOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<AiProviderItem | null>(null);
  const [providerIdInput, setProviderIdInput] = useState('gemini');
  const [providerNameInput, setProviderNameInput] = useState('');
  const [providerKeyInput, setProviderKeyInput] = useState('');
  const [providerActiveInput, setProviderActiveInput] = useState(true);

  // Add model dialog state
  const [modelDialogProviderId, setModelDialogProviderId] = useState<string | null>(null);
  const [modelLabelInput, setModelLabelInput] = useState('');
  const [modelIdInput, setModelIdInput] = useState('');
  const [inputPriceInput, setInputPriceInput] = useState('0.15');
  const [outputPriceInput, setOutputPriceInput] = useState('0.60');

  // Available models browser dialog
  const [browseProvider, setBrowseProvider] = useState<AiProviderItem | null>(null);
  const [browseModels, setBrowseModels] = useState<AvailableProviderModel[]>([]);
  const [browseSearch, setBrowseSearch] = useState('');
  const [browseFreeOnly, setBrowseFreeOnly] = useState(false);

  // Routing local state
  const [routingDraft, setRoutingDraft] = useState<{
    primary: string;
    fallback: string;
    monthlyLimit: string;
  } | null>(null);

  // Usage filter state (All / Day / Month / Year / Custom Range)
  const [usageMode, setUsageMode] = useState<'all' | 'day' | 'month' | 'year' | 'range'>('all');
  const [usageDate, setUsageDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [usageMonth, setUsageMonth] = useState(() => new Date().getMonth() + 1);
  const [usageYear, setUsageYear] = useState(() => new Date().getFullYear());
  const [usageStartDate, setUsageStartDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [usageEndDate, setUsageEndDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));

  const aiQuery = useQuery<{ success: boolean; data: AiSettingsData }>({
    queryKey: ['agency', 'ai-settings'],
    queryFn: () => agencyApi.getAiSettings(),
  });

  const usageQuery = useQuery<{
    success: boolean;
    data: {
      mode: string;
      totalRequests: number;
      totalInputTokens: number;
      totalOutputTokens: number;
      estimatedCostUsd: number;
      successCount: number;
      errorCount: number;
      logs: AiUsageLog[];
    };
  }>({
    queryKey: [
      'agency',
      'ai-usage',
      usageMode,
      usageDate,
      usageMonth,
      usageYear,
      usageStartDate,
      usageEndDate,
    ],
    queryFn: () =>
      agencyApi.getAiUsage({
        mode: usageMode,
        ...(usageMode === 'day' ? { date: usageDate } : {}),
        ...(usageMode === 'month' ? { month: usageMonth, year: usageYear } : {}),
        ...(usageMode === 'year' ? { year: usageYear } : {}),
        ...(usageMode === 'range'
          ? { startDate: usageStartDate, endDate: usageEndDate }
          : {}),
      }),
    enabled: subTab === 'usage',
  });

  const settings = aiQuery.data?.data;

  const updateSettingsMutation = useMutation({
    mutationFn: agencyApi.updateAiSettings,
    onSuccess: (res) => {
      queryClient.setQueryData(['agency', 'ai-settings'], res);
      toast.success('AI settings updated');
    },
    onError: (err) => toast.error(getErrMsg(err, 'Failed to update AI settings')),
  });

  const upsertProviderMutation = useMutation({
    mutationFn: agencyApi.upsertAiProvider,
    onSuccess: (res) => {
      queryClient.setQueryData(['agency', 'ai-settings'], res);
      setProviderDialogOpen(false);
      toast.success(editingProvider ? 'Provider updated' : 'Provider added');
    },
    onError: (err) => toast.error(getErrMsg(err, 'Failed to save provider')),
  });

  const deleteProviderMutation = useMutation({
    mutationFn: agencyApi.deleteAiProvider,
    onSuccess: (res) => {
      queryClient.setQueryData(['agency', 'ai-settings'], res);
      toast.success('Provider removed');
    },
    onError: (err) => toast.error(getErrMsg(err, 'Failed to delete provider')),
  });

  const [testingProviderId, setTestingProviderId] = useState<string | null>(null);
  const testProviderMutation = useMutation({
    mutationFn: agencyApi.testAiProvider,
    onMutate: (pid) => setTestingProviderId(pid),
    onSuccess: (res) => {
      const result = res?.data;
      if (result?.settings) {
        queryClient.setQueryData(['agency', 'ai-settings'], {
          success: true,
          data: result.settings,
        });
      }
      if (result?.ok) {
        toast.success(result.message || 'Connection successful');
      } else {
        toast.error(result?.message || 'Connection failed');
      }
    },
    onError: (err) => toast.error(getErrMsg(err, 'Connection test failed')),
    onSettled: () => setTestingProviderId(null),
  });

  const addModelMutation = useMutation({
    mutationFn: ({
      providerId,
      data,
    }: {
      providerId: string;
      data: {
        label: string;
        modelId: string;
        inputPricePer1M: number;
        outputPricePer1M: number;
      };
    }) => agencyApi.addAiModel(providerId, data),
    onSuccess: (res) => {
      queryClient.setQueryData(['agency', 'ai-settings'], res);
      setModelDialogProviderId(null);
      setModelLabelInput('');
      setModelIdInput('');
      toast.success('Model added');
    },
    onError: (err) => toast.error(getErrMsg(err, 'Failed to add model')),
  });

  const toggleModelMutation = useMutation({
    mutationFn: ({
      providerId,
      modelId,
      enabled,
    }: {
      providerId: string;
      modelId: string;
      enabled: boolean;
    }) => agencyApi.updateAiModel(providerId, modelId, { enabled }),
    onSuccess: (res) => {
      queryClient.setQueryData(['agency', 'ai-settings'], res);
    },
    onError: (err) => toast.error(getErrMsg(err, 'Failed to update model')),
  });

  const deleteModelMutation = useMutation({
    mutationFn: ({ providerId, modelId }: { providerId: string; modelId: string }) =>
      agencyApi.deleteAiModel(providerId, modelId),
    onSuccess: (res) => {
      queryClient.setQueryData(['agency', 'ai-settings'], res);
      toast.success('Model deleted');
    },
    onError: (err) => toast.error(getErrMsg(err, 'Failed to delete model')),
  });

  const [fetchingModelsProviderId, setFetchingModelsProviderId] = useState<string | null>(null);
  const fetchAvailableMutation = useMutation({
    mutationFn: async (provider: AiProviderItem) => {
      setFetchingModelsProviderId(provider.providerId);
      const res = await agencyApi.fetchAvailableAiModels(provider.providerId);
      return { provider, models: (res?.data?.models ?? []) as AvailableProviderModel[] };
    },
    onSuccess: ({ provider, models }) => {
      setBrowseProvider(provider);
      setBrowseModels(models);
      setBrowseSearch('');
      setBrowseFreeOnly(provider.providerId === 'openrouter');
    },
    onError: (err) => toast.error(getErrMsg(err, 'Failed to fetch available models')),
    onSettled: () => setFetchingModelsProviderId(null),
  });

  const enabledModelOptions = useMemo(() => {
    if (!settings) return [];
    const list: Array<{ value: string; label: string; providerId: string; modelId: string }> = [];
    for (const p of settings.providers) {
      if (!p.isActive) continue;
      for (const m of p.models) {
        if (!m.enabled) continue;
        list.push({
          value: `${p.providerId}::${m.modelId}`,
          label: `${p.name} — ${m.label} (${m.modelId})`,
          providerId: p.providerId,
          modelId: m.modelId,
        });
      }
    }
    return list;
  }, [settings]);

  const effectivePrimary =
    routingDraft?.primary ??
    (settings
      ? `${settings.taskRouting.calendarExtraction.providerId}::${settings.taskRouting.calendarExtraction.modelId}`
      : '');
  const effectiveFallback =
    routingDraft?.fallback ??
    (settings
      ? `${settings.taskRouting.fallbackModel.providerId}::${settings.taskRouting.fallbackModel.modelId}`
      : '');
  const effectiveMonthlyLimit =
    routingDraft?.monthlyLimit ?? String(settings?.monthlyTokenLimit ?? 0);

  const openAddProvider = () => {
    setEditingProvider(null);
    setProviderIdInput('');
    setProviderNameInput('');
    setProviderKeyInput('');
    setProviderActiveInput(true);
    setProviderDialogOpen(true);
  };

  const openEditProvider = (provider: AiProviderItem) => {
    setEditingProvider(provider);
    setProviderIdInput(provider.providerId);
    setProviderNameInput(provider.name);
    setProviderKeyInput('');
    setProviderActiveInput(provider.isActive);
    setProviderDialogOpen(true);
  };

  if (aiQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  if (!settings) {
    return (
      <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
        <CardContent className="py-10 text-center text-sm text-[#546359]">
          Unable to load AI settings.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Global AI Controls Strip */}
      <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e7f0e3] text-[#244530]">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[#1d2d22]">
                  AI Workspace Controls
                </h2>
                <Badge
                  variant="outline"
                  className={cn(
                    'rounded-full px-2.5 py-0 text-[11px] font-medium',
                    settings.aiEnabled
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-[#e1e6dc] bg-[#f7f9f3] text-[#546359]'
                  )}
                >
                  {settings.aiEnabled ? 'AI Enabled' : 'AI Paused'}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-[#546359]">
                Manage AI providers, API keys, model pricing, task routing, and token usage across your agency.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <div className="flex items-center gap-2.5">
              <Switch
                checked={settings.aiEnabled}
                onCheckedChange={(checked) =>
                  updateSettingsMutation.mutate({ aiEnabled: checked })
                }
                disabled={updateSettingsMutation.isPending}
              />
              <span className="text-xs font-medium text-[#1d2d22]">Use AI</span>
            </div>

            <div className="flex items-center gap-2.5">
              <Switch
                checked={settings.autoFallbackEnabled}
                onCheckedChange={(checked) =>
                  updateSettingsMutation.mutate({ autoFallbackEnabled: checked })
                }
                disabled={updateSettingsMutation.isPending || !settings.aiEnabled}
              />
              <span className="text-xs font-medium text-[#1d2d22]">
                Auto-Fallback on Imports
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Sub-Tabs */}
      <Tabs
        value={subTab}
        onValueChange={(v) => setSubTab(v as 'providers' | 'routing' | 'usage')}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e1e6dc] pb-2">
          <TabsList className="h-auto bg-[#f1f4ea] p-1">
            <TabsTrigger value="providers" className="gap-1.5 text-xs">
              <KeyRound className="h-3.5 w-3.5" />
              Providers &amp; API Keys
            </TabsTrigger>
            <TabsTrigger value="routing" className="gap-1.5 text-xs">
              <Route className="h-3.5 w-3.5" />
              Models &amp; Task Routing
            </TabsTrigger>
            <TabsTrigger value="usage" className="gap-1.5 text-xs">
              <Activity className="h-3.5 w-3.5" />
              Usage
            </TabsTrigger>
          </TabsList>

          {subTab === 'providers' && (
            <Button
              type="button"
              size="sm"
              onClick={openAddProvider}
              className="h-8 gap-1.5 bg-[#ddf78c] text-xs font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Provider
            </Button>
          )}
        </div>

        {/* Sub-Tab 1: Providers & API Keys */}
        <TabsContent value="providers" className="space-y-4">
          {settings.providers.map((provider) => {
            const isTesting = testingProviderId === provider.providerId;
            return (
              <Card
                key={provider.providerId}
                className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0"
              >
                {/* Provider Header */}
                <CardHeader className="flex flex-col gap-3 border-b border-[#e1e6dc] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base font-semibold text-[#1d2d22]">
                        {provider.name}
                      </CardTitle>
                      {provider.keySource === 'env' && (
                        <Badge
                          variant="outline"
                          className="border-[#d5ded1] bg-[#f7f9f3] text-[11px] font-medium text-[#546359]"
                        >
                          Server Env Key
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-[#546359]">
                      <span className="font-medium">{provider.providerId}</span>
                      {' · '}
                      <span className="font-mono text-rose-700">
                        {provider.apiKeyMasked || 'No API key configured'}
                      </span>
                      {' · '}
                      <span>Last tested: {formatRelative(provider.lastTestedAt)}</span>
                      {provider.lastTestMessage && (
                        <span
                          className={cn(
                            'ml-1.5',
                            provider.lastTestStatus === 'ok'
                              ? 'text-emerald-700'
                              : 'text-rose-600'
                          )}
                        >
                          ({provider.lastTestMessage})
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant="outline"
                      className={cn(
                        'gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                        provider.isActive
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-[#e1e6dc] bg-[#f7f9f3] text-[#546359]'
                      )}
                    >
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          provider.isActive ? 'bg-emerald-500' : 'bg-[#546359]'
                        )}
                      />
                      {provider.isActive ? 'Active' : 'Inactive'}
                    </Badge>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isTesting}
                      onClick={() => testProviderMutation.mutate(provider.providerId)}
                      className="h-8 gap-1.5 text-xs"
                    >
                      {isTesting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plug className="h-3.5 w-3.5" />
                      )}
                      Test Connection
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openEditProvider(provider)}
                      className="h-8 gap-1.5 text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={deleteProviderMutation.isPending}
                      onClick={() => deleteProviderMutation.mutate(provider.providerId)}
                      className="h-8 gap-1.5 border-rose-200 text-xs text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                </CardHeader>

                {/* Models Sub-Header & Table */}
                <CardContent className="p-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e1e6dc]/70 bg-[#f7f9f3]/60 px-5 py-2.5">
                    <span className="text-xs font-semibold text-[#1d2d22]">Models</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={fetchingModelsProviderId === provider.providerId}
                        onClick={() => fetchAvailableMutation.mutate(provider)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#546359] hover:text-[#244530] hover:underline disabled:opacity-50"
                      >
                        {fetchingModelsProviderId === provider.providerId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Search className="h-3.5 w-3.5" />
                        )}
                        Fetch Available Models
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setModelDialogProviderId(provider.providerId);
                          setModelLabelInput('');
                          setModelIdInput('');
                          setInputPriceInput('0.15');
                          setOutputPriceInput('0.60');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#244530] hover:underline"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Model
                      </button>
                    </div>
                  </div>

                  {provider.models.length === 0 ? (
                    <div className="px-5 py-6 text-center text-xs text-[#546359]">
                      No models added for {provider.name} yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="pl-5 text-xs">Label</TableHead>
                            <TableHead className="text-xs">Model ID</TableHead>
                            <TableHead className="text-right text-xs">
                              Input $ / 1M tokens
                            </TableHead>
                            <TableHead className="text-right text-xs">
                              Output $ / 1M tokens
                            </TableHead>
                            <TableHead className="text-center text-xs">Enabled</TableHead>
                            <TableHead className="pr-5 text-right text-xs">Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {provider.models.map((model) => (
                            <TableRow key={model.modelId}>
                              <TableCell className="pl-5 text-sm font-medium text-[#1d2d22]">
                                {model.label}
                              </TableCell>
                              <TableCell className="font-mono text-xs text-rose-700">
                                {model.modelId}
                              </TableCell>
                              <TableCell className="text-right text-xs tabular-nums text-[#1d2d22]">
                                {model.inputPricePer1M.toFixed(2)}
                              </TableCell>
                              <TableCell className="text-right text-xs tabular-nums text-[#1d2d22]">
                                {model.outputPricePer1M.toFixed(2)}
                              </TableCell>
                              <TableCell className="text-center">
                                <Switch
                                  checked={model.enabled}
                                  onCheckedChange={(checked) =>
                                    toggleModelMutation.mutate({
                                      providerId: provider.providerId,
                                      modelId: model.modelId,
                                      enabled: checked,
                                    })
                                  }
                                  disabled={toggleModelMutation.isPending}
                                />
                              </TableCell>
                              <TableCell className="pr-5 text-right">
                                <button
                                  type="button"
                                  title="Delete model"
                                  onClick={() =>
                                    deleteModelMutation.mutate({
                                      providerId: provider.providerId,
                                      modelId: model.modelId,
                                    })
                                  }
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#546359] transition-colors hover:bg-rose-50 hover:text-rose-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </TabsContent>

        {/* Sub-Tab 2: Models & Task Routing */}
        <TabsContent value="routing" className="space-y-4">
          <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
            <CardHeader className="border-b border-[#e1e6dc] px-5 py-3.5">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#1d2d22]">
                <Cpu className="h-4 w-4 text-[#244530]" />
                Task Model Routing
              </CardTitle>
              <CardDescription className="text-xs text-[#546359]">
                Choose which active provider and enabled model handles each AI workflow.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[#1d2d22]">
                    HTML Calendar Extraction (Primary)
                  </Label>
                  <Select
                    value={effectivePrimary}
                    onValueChange={(val) =>
                      setRoutingDraft({
                        primary: val ?? effectivePrimary,
                        fallback: effectiveFallback,
                        monthlyLimit: effectiveMonthlyLimit,
                      })
                    }
                  >
                    <SelectTrigger className="w-full bg-[#fefffb]">
                      <SelectValue placeholder="Select primary model">
                        {enabledModelOptions.find((o) => o.value === effectivePrimary)?.label ??
                          effectivePrimary}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent className="min-w-[320px] max-w-[90vw]">
                      {enabledModelOptions.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value} className="pr-8">
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[#1d2d22]">
                    Fallback Model
                  </Label>
                  <Select
                    value={effectiveFallback}
                    onValueChange={(val) =>
                      setRoutingDraft({
                        primary: effectivePrimary,
                        fallback: val ?? effectiveFallback,
                        monthlyLimit: effectiveMonthlyLimit,
                      })
                    }
                  >
                    <SelectTrigger className="w-full bg-[#fefffb]">
                      <SelectValue placeholder="Select fallback model">
                        {enabledModelOptions.find((o) => o.value === effectiveFallback)?.label ??
                          effectiveFallback}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent className="min-w-[320px] max-w-[90vw]">
                      {enabledModelOptions.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value} className="pr-8">
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="max-w-xs space-y-1.5">
                <Label className="text-xs font-medium text-[#1d2d22]">
                  Monthly Token Budget (0 = Unlimited)
                </Label>
                <Input
                  type="number"
                  min={0}
                  value={effectiveMonthlyLimit}
                  onChange={(e) =>
                    setRoutingDraft({
                      primary: effectivePrimary,
                      fallback: effectiveFallback,
                      monthlyLimit: e.target.value,
                    })
                  }
                />
              </div>

              <div className="flex justify-end border-t border-[#e1e6dc] pt-4">
                <Button
                  type="button"
                  disabled={updateSettingsMutation.isPending}
                  onClick={() => {
                    const [pProv, pMod] = effectivePrimary.split('::');
                    const [fProv, fMod] = effectiveFallback.split('::');
                    updateSettingsMutation.mutate({
                      monthlyTokenLimit: Number(effectiveMonthlyLimit) || 0,
                      taskRouting: {
                        calendarExtraction: {
                          providerId: pProv || 'gemini',
                          modelId: pMod || 'gemini-3.8-flash',
                        },
                        fallbackModel: {
                          providerId: fProv || 'gemini',
                          modelId: fMod || 'gemini-3.5-flash-lite',
                        },
                      },
                    });
                  }}
                  className="gap-2 bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
                >
                  {updateSettingsMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Save Routing
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Sub-Tab 3: Usage */}
        <TabsContent value="usage" className="space-y-4">
          {/* Usage Filter Bar */}
          <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
            <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1d2d22]">
                  <Calendar className="h-3.5 w-3.5 text-[#244530]" />
                  Period:
                </span>
                {(
                  [
                    { value: 'all', label: 'All Time' },
                    { value: 'day', label: 'Day' },
                    { value: 'month', label: 'Month' },
                    { value: 'year', label: 'Year' },
                    { value: 'range', label: 'Custom Range' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setUsageMode(item.value)}
                    className={cn(
                      'h-8 rounded-lg border px-3 text-xs font-medium transition-colors',
                      usageMode === item.value
                        ? 'border-[#244530] bg-[#e7f0e3] font-semibold text-[#244530]'
                        : 'border-[#e1e6dc] bg-[#f7f9f3] text-[#546359] hover:text-[#1d2d22]'
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {usageMode === 'day' && (
                  <Input
                    type="date"
                    value={usageDate}
                    onChange={(e) => setUsageDate(e.target.value)}
                    className="h-8 w-auto bg-[#fefffb] text-xs"
                  />
                )}

                {usageMode === 'month' && (
                  <>
                    <Select
                      value={String(usageMonth)}
                      onValueChange={(v) => setUsageMonth(Number(v) || 1)}
                    >
                      <SelectTrigger className="h-8 w-[130px] bg-[#fefffb] text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[
                          'January',
                          'February',
                          'March',
                          'April',
                          'May',
                          'June',
                          'July',
                          'August',
                          'September',
                          'October',
                          'November',
                          'December',
                        ].map((name, idx) => (
                          <SelectItem key={name} value={String(idx + 1)}>
                            {name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={String(usageYear)}
                      onValueChange={(v) => setUsageYear(Number(v) || new Date().getFullYear())}
                    >
                      <SelectTrigger className="h-8 w-[95px] bg-[#fefffb] text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - 3 + i).map(
                          (yr) => (
                            <SelectItem key={yr} value={String(yr)}>
                              {yr}
                            </SelectItem>
                          )
                        )}
                      </SelectContent>
                    </Select>
                  </>
                )}

                {usageMode === 'year' && (
                  <Select
                    value={String(usageYear)}
                    onValueChange={(v) => setUsageYear(Number(v) || new Date().getFullYear())}
                  >
                    <SelectTrigger className="h-8 w-[105px] bg-[#fefffb] text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - 3 + i).map(
                        (yr) => (
                          <SelectItem key={yr} value={String(yr)}>
                            {yr}
                          </SelectItem>
                        )
                      )}
                    </SelectContent>
                  </Select>
                )}

                {usageMode === 'range' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="date"
                      value={usageStartDate}
                      onChange={(e) => setUsageStartDate(e.target.value)}
                      className="h-8 w-auto bg-[#fefffb] text-xs"
                    />
                    <span className="text-xs text-[#546359]">to</span>
                    <Input
                      type="date"
                      value={usageEndDate}
                      onChange={(e) => setUsageEndDate(e.target.value)}
                      className="h-8 w-auto bg-[#fefffb] text-xs"
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {(() => {
            const activeUsage = usageQuery.data?.data;
            const totalRequests = activeUsage?.totalRequests ?? settings.usage.totalRequests;
            const totalInputTokens =
              activeUsage?.totalInputTokens ?? settings.usage.totalInputTokens;
            const totalOutputTokens =
              activeUsage?.totalOutputTokens ?? settings.usage.totalOutputTokens;
            const estimatedCostUsd =
              activeUsage?.estimatedCostUsd ?? settings.usage.estimatedCostUsd;
            const logs = activeUsage?.logs ?? settings.usage.recentLogs;

            return (
              <>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
                    <CardContent className="p-4">
                      <p className="text-xs font-medium text-[#546359]">Total AI Requests</p>
                      <p className="mt-1 text-2xl font-bold text-[#1d2d22] tabular-nums">
                        {totalRequests.toLocaleString()}
                      </p>
                    </CardContent>
                  </Card>
                  <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
                    <CardContent className="p-4">
                      <p className="text-xs font-medium text-[#546359]">Input Tokens</p>
                      <p className="mt-1 text-2xl font-bold text-[#244530] tabular-nums">
                        {totalInputTokens.toLocaleString()}
                      </p>
                    </CardContent>
                  </Card>
                  <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
                    <CardContent className="p-4">
                      <p className="text-xs font-medium text-[#546359]">Output Tokens</p>
                      <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
                        {totalOutputTokens.toLocaleString()}
                      </p>
                    </CardContent>
                  </Card>
                  <Card className="gap-0 border-[#d5ded1] bg-[#e7f0e3]/60 py-0">
                    <CardContent className="p-4">
                      <p className="flex items-center gap-1 text-xs font-medium text-[#244530]">
                        <Coins className="h-3.5 w-3.5" />
                        Estimated Cost
                      </p>
                      <p className="mt-1 text-2xl font-bold text-[#1d2d22] tabular-nums">
                        ${estimatedCostUsd.toFixed(4)}
                      </p>
                    </CardContent>
                  </Card>
                </div>

                <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
                  <CardHeader className="flex flex-row items-center justify-between border-b border-[#e1e6dc] px-5 py-3.5">
                    <CardTitle className="text-sm font-semibold text-[#1d2d22]">
                      AI Activity Logs
                    </CardTitle>
                    {usageQuery.isFetching && (
                      <Loader2 className="h-4 w-4 animate-spin text-[#546359]" />
                    )}
                  </CardHeader>
                  <CardContent className="p-0">
                    {logs.length === 0 ? (
                      <div className="py-10 text-center text-xs text-[#546359]">
                        No AI requests recorded for this period.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="pl-5 text-xs">When</TableHead>
                              <TableHead className="text-xs">Task</TableHead>
                              <TableHead className="text-xs">Model</TableHead>
                              <TableHead className="text-right text-xs">
                                Tokens (In / Out)
                              </TableHead>
                              <TableHead className="text-right text-xs">Cost</TableHead>
                              <TableHead className="pr-5 text-right text-xs">Status</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {logs.map((log, idx) => (
                              <TableRow key={log._id || idx}>
                                <TableCell className="pl-5 text-xs text-[#546359]">
                                  {formatRelative(log.createdAt)}
                                </TableCell>
                                <TableCell className="text-xs font-medium text-[#1d2d22]">
                                  {log.task}
                                </TableCell>
                                <TableCell className="font-mono text-xs text-[#244530]">
                                  {log.providerId} / {log.modelId || '—'}
                                </TableCell>
                                <TableCell className="text-right text-xs tabular-nums text-[#546359]">
                                  {log.inputTokens.toLocaleString()} /{' '}
                                  {log.outputTokens.toLocaleString()}
                                </TableCell>
                                <TableCell className="text-right text-xs tabular-nums text-[#1d2d22]">
                                  ${Number(log.costUsd || 0).toFixed(4)}
                                </TableCell>
                                <TableCell className="pr-5 text-right">
                                  {log.status === 'success' ? (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      Success
                                    </span>
                                  ) : (
                                    <span
                                      title={log.error}
                                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-600"
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                      Error
                                    </span>
                                  )}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </>
            );
          })()}
        </TabsContent>
      </Tabs>

      {/* Add / Edit Provider Dialog */}
      <Dialog open={providerDialogOpen} onOpenChange={setProviderDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingProvider ? `Edit ${editingProvider.name}` : 'Add AI Provider'}
            </DialogTitle>
            <DialogDescription>
              Configure an AI provider and encrypted API key for your agency.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {!editingProvider && (
              <div className="space-y-1.5">
                <Label className="text-xs">Provider Type</Label>
                <Select
                  value={providerIdInput}
                  onValueChange={(val) => {
                    const v = val ?? 'gemini';
                    setProviderIdInput(v);
                    if (v === 'gemini') setProviderNameInput('Google Gemini');
                    else if (v === 'openai') setProviderNameInput('OpenAI');
                    else if (v === 'openrouter') setProviderNameInput('OpenRouter');
                    else if (v === 'anthropic') setProviderNameInput('Anthropic (Claude)');
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Choose provider" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gemini">Google Gemini</SelectItem>
                    <SelectItem value="openai">OpenAI</SelectItem>
                    <SelectItem value="openrouter">OpenRouter</SelectItem>
                    <SelectItem value="anthropic">Anthropic (Claude)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs">Display Name</Label>
              <Input
                value={providerNameInput}
                onChange={(e) => setProviderNameInput(e.target.value)}
                placeholder="e.g. Google Gemini"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">
                API Key {editingProvider ? '(leave blank to keep existing)' : ''}
              </Label>
              <Input
                type="password"
                value={providerKeyInput}
                onChange={(e) => setProviderKeyInput(e.target.value)}
                placeholder={editingProvider?.apiKeyMasked || 'Paste API key...'}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] px-3 py-2.5">
              <span className="text-xs font-medium text-[#1d2d22]">Provider Active</span>
              <Switch
                checked={providerActiveInput}
                onCheckedChange={setProviderActiveInput}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setProviderDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={upsertProviderMutation.isPending || !providerIdInput || !providerNameInput}
              onClick={() =>
                upsertProviderMutation.mutate({
                  providerId: providerIdInput,
                  name: providerNameInput,
                  ...(providerKeyInput.trim() ? { apiKey: providerKeyInput.trim() } : {}),
                  isActive: providerActiveInput,
                })
              }
              className="bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
            >
              {upsertProviderMutation.isPending && (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              )}
              Save Provider
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Model Dialog */}
      <Dialog
        open={Boolean(modelDialogProviderId)}
        onOpenChange={(open) => {
          if (!open) setModelDialogProviderId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Model</DialogTitle>
            <DialogDescription>
              Register a model ID and token pricing for this provider.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Label</Label>
              <Input
                value={modelLabelInput}
                onChange={(e) => setModelLabelInput(e.target.value)}
                placeholder="e.g. Gemini 3.8 Flash"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Model ID</Label>
              <Input
                value={modelIdInput}
                onChange={(e) => setModelIdInput(e.target.value)}
                placeholder="e.g. gemini-3.8-flash"
                className="font-mono text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Input $ / 1M tokens</Label>
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  value={inputPriceInput}
                  onChange={(e) => setInputPriceInput(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Output $ / 1M tokens</Label>
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  value={outputPriceInput}
                  onChange={(e) => setOutputPriceInput(e.target.value)}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setModelDialogProviderId(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={
                addModelMutation.isPending ||
                !modelDialogProviderId ||
                !modelLabelInput.trim() ||
                !modelIdInput.trim()
              }
              onClick={() => {
                if (!modelDialogProviderId) return;
                addModelMutation.mutate({
                  providerId: modelDialogProviderId,
                  data: {
                    label: modelLabelInput.trim(),
                    modelId: modelIdInput.trim(),
                    inputPricePer1M: Number(inputPriceInput) || 0,
                    outputPricePer1M: Number(outputPriceInput) || 0,
                  },
                });
              }}
              className="bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
            >
              {addModelMutation.isPending && (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              )}
              Add Model
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Browse Available Models Dialog */}
      <Dialog
        open={Boolean(browseProvider)}
        onOpenChange={(open) => {
          if (!open) setBrowseProvider(null);
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)] overflow-hidden p-5 sm:max-w-2xl">
          <DialogHeader className="min-w-0 pr-6">
            <DialogTitle className="text-base font-semibold text-[#1d2d22]">
              Available Models — {browseProvider?.name}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#546359]">
              Live models returned by your API key. Click Add to enable any model in your workspace.
            </DialogDescription>
          </DialogHeader>
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#546359]" />
                <Input
                  value={browseSearch}
                  onChange={(e) => setBrowseSearch(e.target.value)}
                  placeholder="Search model name or ID (e.g. gemini, llama, free)..."
                  className="pl-9"
                />
              </div>
              {browseProvider?.providerId === 'openrouter' && (
                <Button
                  type="button"
                  size="sm"
                  variant={browseFreeOnly ? 'default' : 'outline'}
                  onClick={() => setBrowseFreeOnly((v) => !v)}
                  className={cn(
                    'h-9 shrink-0 text-xs',
                    browseFreeOnly && 'bg-[#244530] text-white hover:bg-[#1d3827]'
                  )}
                >
                  Free Models Only
                </Button>
              )}
            </div>

            <div className="max-h-[380px] w-full min-w-0 divide-y divide-[#e1e6dc] overflow-x-hidden overflow-y-auto rounded-lg border border-[#e1e6dc] bg-[#fefffb]">
              {(() => {
                const existingIds = new Set(
                  (
                    settings.providers.find(
                      (p) => p.providerId === browseProvider?.providerId
                    )?.models || []
                  ).map((m) => m.modelId)
                );
                const q = browseSearch.trim().toLowerCase();
                const filtered = browseModels.filter((m) => {
                  if (browseFreeOnly && !m.isFree) return false;
                  if (!q) return true;
                  return (
                    m.label.toLowerCase().includes(q) ||
                    m.modelId.toLowerCase().includes(q)
                  );
                });
                if (filtered.length === 0) {
                  return (
                    <div className="py-10 text-center text-xs text-[#546359]">
                      No models match your filter.
                    </div>
                  );
                }
                const showPricing = browseProvider?.providerId === 'openrouter';
                return filtered.slice(0, 80).map((m) => {
                  const alreadyAdded = existingIds.has(m.modelId);
                  return (
                    <div
                      key={m.modelId}
                      className="flex min-w-0 items-center justify-between gap-3 px-4 py-2.5 text-xs transition-colors hover:bg-[#f7f9f3]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-semibold text-[#1d2d22]">
                            {m.label}
                          </span>
                          {m.isFree && (
                            <Badge className="bg-emerald-100 px-1.5 py-0 text-[10px] text-emerald-800">
                              Free
                            </Badge>
                          )}
                        </div>
                        <p className="truncate font-mono text-[11px] text-rose-700">
                          {m.modelId}
                        </p>
                      </div>
                      {showPricing && (
                        <div className="shrink-0 text-right text-[11px] tabular-nums text-[#546359]">
                          ${m.inputPricePer1M.toFixed(2)} / ${m.outputPricePer1M.toFixed(2)}
                        </div>
                      )}
                      {alreadyAdded ? (
                        <Badge
                          variant="outline"
                          className="shrink-0 border-[#d5ded1] bg-[#e7f0e3] text-[11px] text-[#244530]"
                        >
                          Added
                        </Badge>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          disabled={addModelMutation.isPending}
                          onClick={() => {
                            if (!browseProvider) return;
                            addModelMutation.mutate({
                              providerId: browseProvider.providerId,
                              data: {
                                label: m.label,
                                modelId: m.modelId,
                                inputPricePer1M: m.inputPricePer1M,
                                outputPricePer1M: m.outputPricePer1M,
                              },
                            });
                          }}
                          className="h-7 shrink-0 gap-1 bg-[#ddf78c] px-2.5 text-[11px] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
                        >
                          <Plus className="h-3 w-3" />
                          Add
                        </Button>
                      )}
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
