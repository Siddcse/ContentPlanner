const mongoose = require('mongoose');
const { Agency } = require('../models');
const ApiError = require('../utils/ApiError');
const { encryptSecret, decryptSecret, maskApiKey } = require('../utils/secretCrypto');

const DEFAULT_AI_PROVIDERS = [
  {
    providerId: 'gemini',
    name: 'Google Gemini',
    apiKeyEncrypted: '',
    apiKeyMasked: '',
    isActive: true,
    lastTestedAt: null,
    lastTestStatus: null,
    lastTestMessage: '',
    models: [
      {
        label: 'Gemini 3.8 Flash',
        modelId: 'gemini-3.8-flash',
        inputPricePer1M: 0.15,
        outputPricePer1M: 0.6,
        enabled: true,
      },
      {
        label: 'Gemini 3.5 Flash Lite',
        modelId: 'gemini-3.5-flash-lite',
        inputPricePer1M: 0.08,
        outputPricePer1M: 0.3,
        enabled: true,
      },
    ],
  },
  {
    providerId: 'openai',
    name: 'OpenAI',
    apiKeyEncrypted: '',
    apiKeyMasked: '',
    isActive: false,
    lastTestedAt: null,
    lastTestStatus: null,
    lastTestMessage: '',
    models: [
      {
        label: 'GPT-4o Mini',
        modelId: 'gpt-4o-mini',
        inputPricePer1M: 0.15,
        outputPricePer1M: 0.6,
        enabled: true,
      },
      {
        label: 'GPT-4o',
        modelId: 'gpt-4o',
        inputPricePer1M: 2.5,
        outputPricePer1M: 10.0,
        enabled: false,
      },
    ],
  },
  {
    providerId: 'anthropic',
    name: 'Anthropic (Claude)',
    apiKeyEncrypted: '',
    apiKeyMasked: '',
    isActive: false,
    lastTestedAt: null,
    lastTestStatus: null,
    lastTestMessage: '',
    models: [
      {
        label: 'Claude Sonnet 4.5',
        modelId: 'claude-sonnet-4-5',
        inputPricePer1M: 3.0,
        outputPricePer1M: 15.0,
        enabled: true,
      },
      {
        label: 'Claude Haiku 4.5',
        modelId: 'claude-haiku-4-5',
        inputPricePer1M: 0.8,
        outputPricePer1M: 4.0,
        enabled: true,
      },
    ],
  },
  {
    providerId: 'openrouter',
    name: 'OpenRouter',
    apiKeyEncrypted: '',
    apiKeyMasked: '',
    isActive: false,
    lastTestedAt: null,
    lastTestStatus: null,
    lastTestMessage: '',
    models: [
      {
        label: 'OpenRouter Free Router',
        modelId: 'openrouter/free',
        inputPricePer1M: 0,
        outputPricePer1M: 0,
        enabled: true,
      },
    ],
  },
];

const getEnvKeyForProvider = (providerId) => {
  if (providerId === 'gemini') {
    return process.env.GEMINI_API_KEY || process.env.Gemini_API_Key || '';
  }
  if (providerId === 'openai') {
    return process.env.OPENAI_API_KEY || process.env.OpenAI_API_Key || '';
  }
  if (providerId === 'anthropic') {
    return process.env.ANTHROPIC_API_KEY || '';
  }
  if (providerId === 'openrouter') {
    return process.env.OPENROUTER_API_KEY || '';
  }
  return '';
};

const ensureAiSettingsInitialized = async (agencyId) => {
  const agency = await Agency.findById(agencyId);
  if (!agency) {
    throw new ApiError('Agency not found', 404);
  }

  if (!agency.aiSettings || !Array.isArray(agency.aiSettings.providers) || agency.aiSettings.providers.length === 0) {
    agency.aiSettings = {
      aiEnabled: agency.aiSettings?.aiEnabled ?? true,
      autoFallbackEnabled: agency.aiSettings?.autoFallbackEnabled ?? true,
      monthlyTokenLimit: agency.aiSettings?.monthlyTokenLimit ?? 0,
      providers: JSON.parse(JSON.stringify(DEFAULT_AI_PROVIDERS)),
      taskRouting: agency.aiSettings?.taskRouting || {
        calendarExtraction: { providerId: 'gemini', modelId: 'gemini-3.8-flash' },
        fallbackModel: { providerId: 'gemini', modelId: 'gemini-3.5-flash-lite' },
      },
      usage: agency.aiSettings?.usage || {
        totalRequests: 0,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        estimatedCostUsd: 0,
        lastUsedAt: null,
        recentLogs: [],
      },
    };
    await agency.save();
  }

  return agency;
};

const sanitizeAiSettings = (aiSettings = {}) => {
  const providers = (aiSettings.providers || []).map((p) => {
    const plain = typeof p.toObject === 'function' ? p.toObject() : { ...p };
    const envKey = getEnvKeyForProvider(plain.providerId);
    const hasCustomKey = Boolean(plain.apiKeyEncrypted);
    const hasEnvKey = Boolean(envKey);
    return {
      providerId: plain.providerId,
      name: plain.name,
      apiKeyMasked: plain.apiKeyMasked || (hasEnvKey ? maskApiKey(envKey) : ''),
      hasCustomKey,
      hasEnvKey,
      keySource: hasCustomKey ? 'custom' : hasEnvKey ? 'env' : 'none',
      isActive: Boolean(plain.isActive),
      lastTestedAt: plain.lastTestedAt || null,
      lastTestStatus: plain.lastTestStatus || null,
      lastTestMessage: plain.lastTestMessage || '',
      models: (plain.models || []).map((m) => ({
        label: m.label,
        modelId: m.modelId,
        inputPricePer1M: Number(m.inputPricePer1M || 0),
        outputPricePer1M: Number(m.outputPricePer1M || 0),
        enabled: Boolean(m.enabled),
      })),
    };
  });

  return {
    aiEnabled: aiSettings.aiEnabled !== false,
    autoFallbackEnabled: aiSettings.autoFallbackEnabled !== false,
    monthlyTokenLimit: Number(aiSettings.monthlyTokenLimit || 0),
    providers,
    taskRouting: {
      calendarExtraction: {
        providerId: aiSettings.taskRouting?.calendarExtraction?.providerId || 'gemini',
        modelId: aiSettings.taskRouting?.calendarExtraction?.modelId || 'gemini-3.8-flash',
      },
      fallbackModel: {
        providerId: aiSettings.taskRouting?.fallbackModel?.providerId || 'gemini',
        modelId: aiSettings.taskRouting?.fallbackModel?.modelId || 'gemini-3.5-flash-lite',
      },
    },
    usage: {
      totalRequests: Number(aiSettings.usage?.totalRequests || 0),
      totalInputTokens: Number(aiSettings.usage?.totalInputTokens || 0),
      totalOutputTokens: Number(aiSettings.usage?.totalOutputTokens || 0),
      estimatedCostUsd: Number(aiSettings.usage?.estimatedCostUsd || 0),
      lastUsedAt: aiSettings.usage?.lastUsedAt || null,
      recentLogs: Array.isArray(aiSettings.usage?.recentLogs) ? aiSettings.usage.recentLogs : [],
    },
  };
};

const getAiSettings = async (agencyId) => {
  const agency = await ensureAiSettingsInitialized(agencyId);
  return sanitizeAiSettings(agency.aiSettings);
};

const getDecryptedAiRuntimeConfig = async (agencyId) => {
  if (!agencyId || !mongoose.Types.ObjectId.isValid(String(agencyId))) return null;
  try {
    const agency = await ensureAiSettingsInitialized(agencyId);
    const s = agency.aiSettings;

    const providersById = {};
    for (const p of s.providers || []) {
      const customKey = p.apiKeyEncrypted ? decryptSecret(p.apiKeyEncrypted) : '';
      const envKey = getEnvKeyForProvider(p.providerId);
      providersById[p.providerId] = {
        providerId: p.providerId,
        name: p.name,
        isActive: Boolean(p.isActive),
        apiKey: customKey || envKey,
        models: p.models || [],
      };
    }

    return {
      aiEnabled: s.aiEnabled !== false,
      autoFallbackEnabled: s.autoFallbackEnabled !== false,
      monthlyTokenLimit: Number(s.monthlyTokenLimit || 0),
      providersById,
      taskRouting: {
        calendarExtraction: s.taskRouting?.calendarExtraction || {
          providerId: 'gemini',
          modelId: 'gemini-3.8-flash',
        },
        fallbackModel: s.taskRouting?.fallbackModel || {
          providerId: 'gemini',
          modelId: 'gemini-3.5-flash-lite',
        },
      },
    };
  } catch {
    return null;
  }
};

const updateAiSettings = async (agencyId, data = {}) => {
  const agency = await ensureAiSettingsInitialized(agencyId);

  if (typeof data.aiEnabled === 'boolean') {
    agency.aiSettings.aiEnabled = data.aiEnabled;
  }
  if (typeof data.autoFallbackEnabled === 'boolean') {
    agency.aiSettings.autoFallbackEnabled = data.autoFallbackEnabled;
  }
  if (data.monthlyTokenLimit !== undefined) {
    agency.aiSettings.monthlyTokenLimit = Math.max(0, Number(data.monthlyTokenLimit) || 0);
  }
  if (data.taskRouting && typeof data.taskRouting === 'object') {
    if (data.taskRouting.calendarExtraction) {
      agency.aiSettings.taskRouting.calendarExtraction = {
        providerId:
          data.taskRouting.calendarExtraction.providerId ||
          agency.aiSettings.taskRouting.calendarExtraction.providerId,
        modelId:
          data.taskRouting.calendarExtraction.modelId ||
          agency.aiSettings.taskRouting.calendarExtraction.modelId,
      };
    }
    if (data.taskRouting.fallbackModel) {
      agency.aiSettings.taskRouting.fallbackModel = {
        providerId:
          data.taskRouting.fallbackModel.providerId ||
          agency.aiSettings.taskRouting.fallbackModel.providerId,
        modelId:
          data.taskRouting.fallbackModel.modelId ||
          agency.aiSettings.taskRouting.fallbackModel.modelId,
      };
    }
  }

  await agency.save();
  return sanitizeAiSettings(agency.aiSettings);
};

const upsertAiProvider = async (agencyId, payload = {}) => {
  const agency = await ensureAiSettingsInitialized(agencyId);
  const providerId = String(payload.providerId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  const name = String(payload.name || '').trim();

  if (!providerId || !name) {
    throw new ApiError('Provider ID and name are required', 400);
  }

  const existing = agency.aiSettings.providers.find((p) => p.providerId === providerId);
  const rawKey = typeof payload.apiKey === 'string' ? payload.apiKey.trim() : undefined;

  if (existing) {
    existing.name = name;
    if (typeof payload.isActive === 'boolean') {
      existing.isActive = payload.isActive;
    }
    if (rawKey !== undefined) {
      if (rawKey === '') {
        existing.apiKeyEncrypted = '';
        existing.apiKeyMasked = '';
      } else {
        existing.apiKeyEncrypted = encryptSecret(rawKey);
        existing.apiKeyMasked = maskApiKey(rawKey);
      }
    }
  } else {
    agency.aiSettings.providers.push({
      providerId,
      name,
      apiKeyEncrypted: rawKey ? encryptSecret(rawKey) : '',
      apiKeyMasked: rawKey ? maskApiKey(rawKey) : '',
      isActive: payload.isActive !== false,
      lastTestedAt: null,
      lastTestStatus: null,
      lastTestMessage: '',
      models: Array.isArray(payload.models) ? payload.models : [],
    });
  }

  await agency.save();
  return sanitizeAiSettings(agency.aiSettings);
};

const deleteAiProvider = async (agencyId, providerId) => {
  const agency = await ensureAiSettingsInitialized(agencyId);
  const before = agency.aiSettings.providers.length;
  agency.aiSettings.providers = agency.aiSettings.providers.filter(
    (p) => p.providerId !== providerId
  );
  if (agency.aiSettings.providers.length === before) {
    throw new ApiError('Provider not found', 404);
  }
  await agency.save();
  return sanitizeAiSettings(agency.aiSettings);
};

const testAiProviderConnection = async (agencyId, providerId) => {
  const agency = await ensureAiSettingsInitialized(agencyId);
  const provider = agency.aiSettings.providers.find((p) => p.providerId === providerId);
  if (!provider) {
    throw new ApiError('Provider not found', 404);
  }

  const customKey = provider.apiKeyEncrypted ? decryptSecret(provider.apiKeyEncrypted) : '';
  const apiKey = customKey || getEnvKeyForProvider(providerId);
  if (!apiKey) {
    provider.lastTestedAt = new Date();
    provider.lastTestStatus = 'error';
    provider.lastTestMessage = 'No API key configured for this provider';
    await agency.save();
    return {
      ok: false,
      message: provider.lastTestMessage,
      settings: sanitizeAiSettings(agency.aiSettings),
    };
  }

  const enabledModel =
    provider.models.find((m) => m.enabled)?.modelId || provider.models[0]?.modelId;

  let ok = false;
  let message = '';

  try {
    if (providerId === 'gemini') {
      const model = enabledModel || 'gemini-3.8-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Reply with OK' }] }],
          generationConfig: { maxOutputTokens: 5, temperature: 0 },
        }),
      });
      if (res.ok) {
        ok = true;
        message = `Connected to Gemini (${model})`;
      } else {
        const body = await res.json().catch(() => ({}));
        message = body?.error?.message || `Gemini returned HTTP ${res.status}`;
      }
    } else if (providerId === 'openai') {
      const res = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        ok = true;
        message = 'Connected to OpenAI API';
      } else {
        const body = await res.json().catch(() => ({}));
        message = body?.error?.message || `OpenAI returned HTTP ${res.status}`;
      }
    } else if (providerId === 'openrouter') {
      const res = await fetch('https://openrouter.ai/api/v1/auth/key', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        ok = true;
        message = 'Connected to OpenRouter API';
      } else {
        const body = await res.json().catch(() => ({}));
        message = body?.error?.message || `OpenRouter returned HTTP ${res.status}`;
      }
    } else if (providerId === 'anthropic') {
      const model = enabledModel || 'claude-haiku-4-5';
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          model,
          max_tokens: 8,
          messages: [{ role: 'user', content: 'Reply with OK' }],
        }),
      });
      if (res.ok) {
        ok = true;
        message = `Connected to Anthropic (${model})`;
      } else {
        const body = await res.json().catch(() => ({}));
        message = body?.error?.message || `Anthropic returned HTTP ${res.status}`;
      }
    } else {
      throw new ApiError(`Connection test not supported for provider "${providerId}"`, 400);
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    ok = false;
    message = err.message || 'Connection test failed';
  }

  provider.lastTestedAt = new Date();
  provider.lastTestStatus = ok ? 'ok' : 'error';
  provider.lastTestMessage = message;
  await agency.save();

  return {
    ok,
    message,
    settings: sanitizeAiSettings(agency.aiSettings),
  };
};

const fetchProviderAvailableModels = async (agencyId, providerId) => {
  const agency = await ensureAiSettingsInitialized(agencyId);
  const provider = agency.aiSettings.providers.find((p) => p.providerId === providerId);
  if (!provider) {
    throw new ApiError('Provider not found', 404);
  }

  const customKey = provider.apiKeyEncrypted ? decryptSecret(provider.apiKeyEncrypted) : '';
  const apiKey = customKey || getEnvKeyForProvider(providerId);
  if (!apiKey && providerId !== 'anthropic') {
    throw new ApiError('Please add an API key for this provider first', 400);
  }

  const models = [];

  if (providerId === 'openrouter') {
    const res = await fetch('https://openrouter.ai/api/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new ApiError(body?.error?.message || `OpenRouter returned HTTP ${res.status}`, 400);
    }
    const json = await res.json();
    for (const m of json?.data || []) {
      const inputPer1M = Number(m?.pricing?.prompt || 0) * 1_000_000;
      const outputPer1M = Number(m?.pricing?.completion || 0) * 1_000_000;
      const isFree = inputPer1M === 0 && outputPer1M === 0;
      models.push({
        modelId: m.id,
        label: m.name || m.id,
        inputPricePer1M: Number(inputPer1M.toFixed(4)),
        outputPricePer1M: Number(outputPer1M.toFixed(4)),
        isFree,
      });
    }
    models.sort((a, b) => Number(b.isFree) - Number(a.isFree) || a.label.localeCompare(b.label));
  } else if (providerId === 'gemini') {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(15000) }
    );
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new ApiError(body?.error?.message || `Gemini returned HTTP ${res.status}`, 400);
    }
    const json = await res.json();
    for (const m of json?.models || []) {
      if (
        !Array.isArray(m.supportedGenerationMethods) ||
        !m.supportedGenerationMethods.includes('generateContent')
      ) {
        continue;
      }
      const cleanId = String(m.name || '').replace(/^models\//, '');
      if (!cleanId) continue;
      models.push({
        modelId: cleanId,
        label: m.displayName || cleanId,
        inputPricePer1M: 0,
        outputPricePer1M: 0,
        isFree: false,
      });
    }
  } else if (providerId === 'openai') {
    const res = await fetch('https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new ApiError(body?.error?.message || `OpenAI returned HTTP ${res.status}`, 400);
    }
    const json = await res.json();
    for (const m of json?.data || []) {
      const id = String(m.id || '');
      if (!/^(gpt-|o1|o3|o4|chatgpt-)/i.test(id)) continue;
      models.push({
        modelId: id,
        label: id,
        inputPricePer1M: 0,
        outputPricePer1M: 0,
        isFree: false,
      });
    }
    models.sort((a, b) => a.label.localeCompare(b.label));
  } else if (providerId === 'anthropic') {
    models.push(
      { modelId: 'claude-sonnet-4-5', label: 'Claude Sonnet 4.5', inputPricePer1M: 3.0, outputPricePer1M: 15.0, isFree: false },
      { modelId: 'claude-haiku-4-5', label: 'Claude Haiku 4.5', inputPricePer1M: 0.8, outputPricePer1M: 4.0, isFree: false },
      { modelId: 'claude-opus-4-5', label: 'Claude Opus 4.5', inputPricePer1M: 15.0, outputPricePer1M: 75.0, isFree: false }
    );
  }

  return { providerId, models };
};

const addProviderModel = async (agencyId, providerId, payload = {}) => {
  const agency = await ensureAiSettingsInitialized(agencyId);
  const provider = agency.aiSettings.providers.find((p) => p.providerId === providerId);
  if (!provider) {
    throw new ApiError('Provider not found', 404);
  }

  const label = String(payload.label || '').trim();
  const modelId = String(payload.modelId || '').trim();
  if (!label || !modelId) {
    throw new ApiError('Model label and model ID are required', 400);
  }

  if (provider.models.some((m) => m.modelId === modelId)) {
    throw new ApiError(`Model "${modelId}" already exists for this provider`, 409);
  }

  provider.models.push({
    label,
    modelId,
    inputPricePer1M: Math.max(0, Number(payload.inputPricePer1M) || 0),
    outputPricePer1M: Math.max(0, Number(payload.outputPricePer1M) || 0),
    enabled: payload.enabled !== false,
  });

  await agency.save();
  return sanitizeAiSettings(agency.aiSettings);
};

const updateProviderModel = async (agencyId, providerId, modelId, payload = {}) => {
  const agency = await ensureAiSettingsInitialized(agencyId);
  const provider = agency.aiSettings.providers.find((p) => p.providerId === providerId);
  if (!provider) {
    throw new ApiError('Provider not found', 404);
  }

  const model = provider.models.find((m) => m.modelId === modelId);
  if (!model) {
    throw new ApiError('Model not found', 404);
  }

  if (typeof payload.label === 'string' && payload.label.trim()) {
    model.label = payload.label.trim();
  }
  if (payload.inputPricePer1M !== undefined) {
    model.inputPricePer1M = Math.max(0, Number(payload.inputPricePer1M) || 0);
  }
  if (payload.outputPricePer1M !== undefined) {
    model.outputPricePer1M = Math.max(0, Number(payload.outputPricePer1M) || 0);
  }
  if (typeof payload.enabled === 'boolean') {
    model.enabled = payload.enabled;
  }

  await agency.save();
  return sanitizeAiSettings(agency.aiSettings);
};

const deleteProviderModel = async (agencyId, providerId, modelId) => {
  const agency = await ensureAiSettingsInitialized(agencyId);
  const provider = agency.aiSettings.providers.find((p) => p.providerId === providerId);
  if (!provider) {
    throw new ApiError('Provider not found', 404);
  }

  const before = provider.models.length;
  provider.models = provider.models.filter((m) => m.modelId !== modelId);
  if (provider.models.length === before) {
    throw new ApiError('Model not found', 404);
  }

  await agency.save();
  return sanitizeAiSettings(agency.aiSettings);
};

const recordAiUsage = async (
  agencyId,
  {
    task = 'calendar_extraction',
    providerId = '',
    modelId = '',
    inputTokens = 0,
    outputTokens = 0,
    status = 'success',
    error = '',
  } = {}
) => {
  if (!agencyId) return;
  try {
    const agency = await Agency.findById(agencyId);
    if (!agency) return;

    const provider = agency.aiSettings?.providers?.find((p) => p.providerId === providerId);
    const model = provider?.models?.find((m) => m.modelId === modelId);
    const inputRate = Number(model?.inputPricePer1M || 0);
    const outputRate = Number(model?.outputPricePer1M || 0);
    const costUsd =
      (Number(inputTokens || 0) / 1_000_000) * inputRate +
      (Number(outputTokens || 0) / 1_000_000) * outputRate;

    const logItem = {
      task,
      providerId,
      modelId,
      inputTokens: Number(inputTokens || 0),
      outputTokens: Number(outputTokens || 0),
      costUsd: Number(costUsd.toFixed(6)),
      status,
      error: String(error || '').slice(0, 300),
      createdAt: new Date(),
    };

    await Agency.findByIdAndUpdate(agencyId, {
      $inc: {
        'aiSettings.usage.totalRequests': 1,
        'aiSettings.usage.totalInputTokens': Number(inputTokens || 0),
        'aiSettings.usage.totalOutputTokens': Number(outputTokens || 0),
        'aiSettings.usage.estimatedCostUsd': Number(costUsd.toFixed(6)),
      },
      $set: { 'aiSettings.usage.lastUsedAt': new Date() },
      $push: {
        'aiSettings.usage.recentLogs': {
          $each: [logItem],
          $position: 0,
          $slice: 1000,
        },
      },
    });
  } catch {
    // Usage tracking must never break extraction
  }
};

const getAiUsageReport = async (agencyId, query = {}) => {
  const agency = await ensureAiSettingsInitialized(agencyId);
  const usage = agency.aiSettings?.usage || {};
  const allLogs = Array.isArray(usage.recentLogs) ? usage.recentLogs : [];

  const mode = String(query.mode || 'all');
  let start = null;
  let end = null;

  if (mode === 'day' && query.date) {
    const d = new Date(`${query.date}T00:00:00.000Z`);
    if (!Number.isNaN(d.getTime())) {
      start = d;
      end = new Date(`${query.date}T23:59:59.999Z`);
    }
  } else if (mode === 'month' && query.year && query.month) {
    const y = Number(query.year);
    const m = Number(query.month) - 1;
    if (Number.isInteger(y) && Number.isInteger(m) && m >= 0 && m <= 11) {
      start = new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
    }
  } else if (mode === 'year' && query.year) {
    const y = Number(query.year);
    if (Number.isInteger(y)) {
      start = new Date(Date.UTC(y, 0, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999));
    }
  } else if (mode === 'range' && (query.startDate || query.endDate)) {
    if (query.startDate) {
      const s = new Date(`${query.startDate}T00:00:00.000Z`);
      if (!Number.isNaN(s.getTime())) start = s;
    }
    if (query.endDate) {
      const e = new Date(`${query.endDate}T23:59:59.999Z`);
      if (!Number.isNaN(e.getTime())) end = e;
    }
  }

  const filteredLogs = allLogs.filter((log) => {
    const dt = log.createdAt ? new Date(log.createdAt) : null;
    if (!dt || Number.isNaN(dt.getTime())) return false;
    if (start && dt < start) return false;
    if (end && dt > end) return false;
    return true;
  });

  if (mode === 'all') {
    return {
      mode,
      totalRequests: Number(usage.totalRequests || filteredLogs.length),
      totalInputTokens: Number(usage.totalInputTokens || 0),
      totalOutputTokens: Number(usage.totalOutputTokens || 0),
      estimatedCostUsd: Number(usage.estimatedCostUsd || 0),
      successCount: filteredLogs.filter((l) => l.status === 'success').length,
      errorCount: filteredLogs.filter((l) => l.status === 'error').length,
      logs: filteredLogs.slice(0, 100),
    };
  }

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let estimatedCostUsd = 0;
  let successCount = 0;
  let errorCount = 0;

  for (const log of filteredLogs) {
    totalInputTokens += Number(log.inputTokens || 0);
    totalOutputTokens += Number(log.outputTokens || 0);
    estimatedCostUsd += Number(log.costUsd || 0);
    if (log.status === 'success') successCount += 1;
    else errorCount += 1;
  }

  return {
    mode,
    totalRequests: filteredLogs.length,
    totalInputTokens,
    totalOutputTokens,
    estimatedCostUsd: Number(estimatedCostUsd.toFixed(6)),
    successCount,
    errorCount,
    logs: filteredLogs.slice(0, 100),
  };
};

module.exports = {
  getAiSettings,
  getAiUsageReport,
  getDecryptedAiRuntimeConfig,
  updateAiSettings,
  upsertAiProvider,
  deleteAiProvider,
  testAiProviderConnection,
  fetchProviderAvailableModels,
  addProviderModel,
  updateProviderModel,
  deleteProviderModel,
  recordAiUsage,
};
