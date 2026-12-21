/**
 * Strategy C: AI-based extraction fallback for unstructured or complex HTML calendars.
 * Uses GEMINI_API_KEY or OPENAI_API_KEY from environment variables.
 * Supports multi-chunk extraction, partial JSON recovery, and deduplication.
 * Never invents missing values; validates returned JSON strictly.
 */

const { recordAiUsage } = require('./aiSettingsService');

const DEFAULT_CHUNK_SIZE = 35000;
const AI_REQUEST_TIMEOUT_MS = 45000;

const buildPrompt = (chunkText, chunkIndex = 0, totalChunks = 1) => `Extract all social media content calendar posts from the following HTML content${
  totalChunks > 1 ? ` (chunk ${chunkIndex + 1} of ${totalChunks})` : ''
}.
Return ONLY valid JSON with this exact shape (no markdown, no explanation):
{
  "plan": {
    "brandName": "",
    "campaignName": "",
    "dateRange": "",
    "strategyGoals": "",
    "postingFrequency": "",
    "contentPillars": [],
    "weeklyThemes": []
  },
  "posts": [
    {
      "title": "",
      "scheduledDate": "YYYY-MM-DD or empty string if missing",
      "scheduledEndDate": "YYYY-MM-DD or empty string if missing",
      "contentFormat": "One of: Reel, Carousel, Static, Story, Video, or empty string",
      "contentPillar": "Content Goal / Pillar",
      "contentPillarSubtype": "Target Audience / Subtype if present",
      "stage": "Workflow stage if present, else empty string",
      "platforms": "Comma-separated from: Instagram, Facebook, LinkedIn, Twitter, Pinterest, YouTube, Other",
      "description": "Brief / Description",
      "caption": "Post caption / copy without inventing text",
      "hashtags": ["#tag1"],
      "shotList": "Shot list / visual direction if present",
      "onScreenText": "On-screen text / hook if present",
      "cta": "Call to action if present",
      "weekLabel": "Week label if present",
      "notes": "Any additional production/editorial notes"
    }
  ]
}
Rules:
- Extract EVERY scheduled post or content calendar entry present in this content.
- Do NOT extract navigation menus, comparison tables, production checklists, or general rules as posts.
- Do NOT invent or fabricate missing dates, captions, hashtags, or other fields; leave unavailable fields as "" or [].
- Preserve all dates, titles, captions, shot lists, and CTAs accurately.

CONTENT:
${chunkText}`;

const cleanJsonEnvelope = (raw = '') =>
  String(raw)
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

/**
 * Attempt to recover complete post objects from a truncated JSON response.
 */
const recoverPartialPostsFromJson = (raw = '') => {
  const cleaned = cleanJsonEnvelope(raw);
  const postsMatch = cleaned.match(/"posts"\s*:\s*\[([\s\S]*)/);
  if (!postsMatch) return null;

  const arrayBody = postsMatch[1];
  const recovered = [];
  let depth = 0;
  let inString = false;
  let escaped = false;
  let objStart = -1;

  for (let i = 0; i < arrayBody.length; i++) {
    const ch = arrayBody[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === '{') {
      if (depth === 0) objStart = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && objStart !== -1) {
        const candidate = arrayBody.slice(objStart, i + 1);
        try {
          const parsedObj = JSON.parse(candidate);
          if (parsedObj && typeof parsedObj === 'object') {
            recovered.push(parsedObj);
          }
        } catch {
          // Skip malformed object
        }
        objStart = -1;
      }
    }
  }

  return recovered.length > 0 ? { plan: null, posts: recovered, partial: true } : null;
};

const parseJsonFromText = (raw = '') => {
  const cleaned = cleanJsonEnvelope(raw);
  try {
    return { ...JSON.parse(cleaned), partial: false };
  } catch (err) {
    const recovered = recoverPartialPostsFromJson(cleaned);
    if (recovered) return recovered;
    throw new Error(`Malformed AI JSON response: ${err.message}`);
  }
};

const extractErrorDetail = async (res) => {
  try {
    const body = await res.json();
    return body?.error?.message || body?.message || '';
  } catch {
    return '';
  }
};

const extractWithGemini = async (prompt, apiKey, preferredModels = null) => {
  const configuredModel = process.env.GEMINI_MODEL;
  const modelsToTry =
    Array.isArray(preferredModels) && preferredModels.length > 0
      ? preferredModels
      : configuredModel
        ? [configuredModel]
        : ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];

  let lastError = null;
  for (let idx = 0; idx < modelsToTry.length; idx++) {
    const model = modelsToTry[idx];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
        }),
      });
    } catch (err) {
      if (err.name === 'TimeoutError' || err.name === 'AbortError') {
        throw new Error('Gemini API request timed out');
      }
      throw new Error(`Gemini network error: ${err.message}`);
    }

    if (!res.ok) {
      const detail = await extractErrorDetail(res);
      lastError = new Error(
        res.status === 429
          ? 'Gemini API rate limit exceeded (429). Please retry shortly.'
          : `Gemini API error (${res.status})${detail ? `: ${detail}` : ''}`
      );
      // Retry next fallback model on transient/unavailable errors (404, 429, 5xx)
      if ([404, 429, 500, 502, 503, 504].includes(res.status) && idx < modelsToTry.length - 1) {
        continue;
      }
      throw lastError;
    }

    const json = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!text) {
      throw new Error('Gemini returned an empty response');
    }
    const parsed = parseJsonFromText(text);
    const usageMeta = json?.usageMetadata || {};
    return {
      ...parsed,
      _usage: {
        providerId: 'gemini',
        modelId: model,
        inputTokens: Number(usageMeta.promptTokenCount || 0),
        outputTokens: Number(usageMeta.candidatesTokenCount || 0),
      },
    };
  }

  throw lastError || new Error('Gemini API request failed');
};

const extractWithOpenAICompatible = async (
  prompt,
  apiKey,
  preferredModel = null,
  {
    providerId = 'openai',
    providerLabel = 'OpenAI',
    endpoint = 'https://api.openai.com/v1/chat/completions',
    defaultModel = 'gpt-4o-mini',
    extraHeaders = {},
  } = {}
) => {
  const model = preferredModel || defaultModel;
  const sendRequest = async (includeResponseFormat) => {
    const payload = {
      model,
      temperature: 0.1,
      messages: [{ role: 'user', content: prompt }],
      ...(includeResponseFormat ? { response_format: { type: 'json_object' } } : {}),
    };
    try {
      return await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          ...extraHeaders,
        },
        signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (err.name === 'TimeoutError' || err.name === 'AbortError') {
        throw new Error(`${providerLabel} API request timed out`);
      }
      throw new Error(`${providerLabel} network error: ${err.message}`);
    }
  };

  let res = await sendRequest(true);
  if (res.status === 400) {
    res = await sendRequest(false);
  }

  if (res.status === 429) {
    throw new Error(`${providerLabel} API rate limit exceeded (429). Please retry shortly.`);
  }
  if (!res.ok) {
    const detail = await extractErrorDetail(res);
    throw new Error(`${providerLabel} API error (${res.status})${detail ? `: ${detail}` : ''}`);
  }

  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content || '';
  if (!text) {
    throw new Error(`${providerLabel} returned an empty response`);
  }
  const parsed = parseJsonFromText(text);
  return {
    ...parsed,
    _usage: {
      providerId,
      modelId: model,
      inputTokens: Number(json?.usage?.prompt_tokens || 0),
      outputTokens: Number(json?.usage?.completion_tokens || 0),
    },
  };
};

const extractWithOpenAI = (prompt, apiKey, preferredModel = null) =>
  extractWithOpenAICompatible(prompt, apiKey, preferredModel, {
    providerId: 'openai',
    providerLabel: 'OpenAI',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    defaultModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  });

const extractWithOpenRouter = (prompt, apiKey, preferredModel = null) =>
  extractWithOpenAICompatible(prompt, apiKey, preferredModel, {
    providerId: 'openrouter',
    providerLabel: 'OpenRouter',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: process.env.OPENROUTER_MODEL || 'openrouter/free',
    extraHeaders: { 'X-Title': 'ContentPlanner' },
  });

const extractWithAnthropic = async (prompt, apiKey, preferredModel = null) => {
  const model = preferredModel || process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5';
  let res;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        temperature: 0.1,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
  } catch (err) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      throw new Error('Anthropic API request timed out');
    }
    throw new Error(`Anthropic network error: ${err.message}`);
  }

  if (res.status === 429) {
    throw new Error('Anthropic API rate limit exceeded (429). Please retry shortly.');
  }
  if (!res.ok) {
    const detail = await extractErrorDetail(res);
    throw new Error(`Anthropic API error (${res.status})${detail ? `: ${detail}` : ''}`);
  }

  const json = await res.json();
  const text = json?.content?.[0]?.text || '';
  if (!text) {
    throw new Error('Anthropic returned an empty response');
  }
  const parsed = parseJsonFromText(text);
  return {
    ...parsed,
    _usage: {
      providerId: 'anthropic',
      modelId: model,
      inputTokens: Number(json?.usage?.input_tokens || 0),
      outputTokens: Number(json?.usage?.output_tokens || 0),
    },
  };
};

const normalizeAiPost = (p) => {
  const hashtagsVal = Array.isArray(p.hashtags)
    ? p.hashtags.map((h) => String(h || '').trim()).filter(Boolean).join(' ')
    : String(p.hashtags || '');

  const rawPlatforms = p.platforms ?? p.platform ?? '';
  const platformsVal = Array.isArray(rawPlatforms)
    ? rawPlatforms.map((pl) => String(pl || '').trim()).filter(Boolean).join(', ')
    : String(rawPlatforms);

  return {
    title: String(p.title || '').trim(),
    scheduledDate: String(p.scheduledDate || p.date || '').trim(),
    scheduledEndDate: String(p.scheduledEndDate || p.endDate || '').trim(),
    contentFormat: String(p.contentFormat || p.format || '').trim(),
    contentPillar: String(p.contentPillar || p.pillar || p.contentGoal || '').trim(),
    contentPillarSubtype: String(p.contentPillarSubtype || p.audience || '').trim(),
    stage: String(p.stage || '').trim(),
    platforms: platformsVal.trim(),
    description: String(p.description || '').trim(),
    caption: String(p.caption || '').trim(),
    hashtags: hashtagsVal.trim(),
    shotList: String(p.shotList || '').trim(),
    onScreenText: String(p.onScreenText || '').trim(),
    cta: String(p.cta || '').trim(),
    weekLabel: String(p.weekLabel || '').trim(),
    notes: String(p.notes || '').trim(),
  };
};

const mergeAndDeduplicateRecords = (records = []) => {
  const byKey = new Map();

  for (const rec of records) {
    if (!rec.title && !rec.description && !rec.caption) continue;
    const normTitle = String(rec.title || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const normDate = String(rec.scheduledDate || rec.date || '').toLowerCase().trim();
    const normFormat = String(rec.contentFormat || rec.format || '').toLowerCase().trim();
    const dedupeKey = normDate
      ? `${normTitle}::${normDate}`
      : `${normTitle}::${normFormat}::${String(rec.description || '').slice(0, 50).toLowerCase()}`;

    if (!byKey.has(dedupeKey)) {
      byKey.set(dedupeKey, { ...rec });
    } else {
      const existing = byKey.get(dedupeKey);
      for (const [k, v] of Object.entries(rec)) {
        if (v && (!existing[k] || String(v).length > String(existing[k]).length)) {
          existing[k] = v;
        }
      }
    }
  }

  return Array.from(byKey.values());
};

const splitOversizedText = (text, maxChars = DEFAULT_CHUNK_SIZE, overlap = 500) => {
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + maxChars);
    if (end < text.length) {
      const lastNewline = text.lastIndexOf('\n', end);
      if (lastNewline > start + Math.floor(maxChars * 0.6)) {
        end = lastNewline;
      }
    }
    chunks.push(text.slice(start, end));
    if (end >= text.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
};

const extractCalendarWithAI = async (chunksOrText, options = {}) => {
  const runtimeConfig = options?.aiRuntimeConfig || null;
  const agencyId = options?.agencyId || null;

  if (runtimeConfig && runtimeConfig.aiEnabled === false) {
    return {
      used: false,
      configured: true,
      error: 'AI features are disabled in Agency AI Settings.',
      plan: null,
      records: [],
      chunksProcessed: 0,
      warnings: [],
    };
  }

  const envGeminiKey = process.env.GEMINI_API_KEY || process.env.Gemini_API_Key;
  const envOpenAiKey = process.env.OPENAI_API_KEY || process.env.OpenAI_API_Key;
  const envAnthropicKey = process.env.ANTHROPIC_API_KEY || '';

  const providersById = runtimeConfig?.providersById || {};
  const primaryRoute = runtimeConfig?.taskRouting?.calendarExtraction || {
    providerId: 'gemini',
    modelId: 'gemini-3.8-flash',
  };
  const fallbackRoute = runtimeConfig?.taskRouting?.fallbackModel || {
    providerId: 'gemini',
    modelId: 'gemini-3.5-flash-lite',
  };

  const resolveProviderChain = () => {
    const chain = [];
    if (runtimeConfig) {
      const candidateIds = Array.from(
        new Set([
          primaryRoute.providerId,
          fallbackRoute.providerId,
          ...Object.keys(providersById),
        ])
      );
      for (const pid of candidateIds) {
        const p = providersById[pid];
        if (!p || !p.isActive || !p.apiKey) continue;
        const enabledModels = (p.models || []).filter((m) => m.enabled).map((m) => m.modelId);
        const primaryModel =
          pid === primaryRoute.providerId && primaryRoute.modelId ? primaryRoute.modelId : null;
        const fallbackModel =
          pid === fallbackRoute.providerId && fallbackRoute.modelId ? fallbackRoute.modelId : null;
        const orderedModels = Array.from(
          new Set([primaryModel, fallbackModel, ...enabledModels].filter(Boolean))
        );
        chain.push({ providerId: pid, apiKey: p.apiKey, orderedModels });
      }
      return chain;
    }
    if (envGeminiKey) chain.push({ providerId: 'gemini', apiKey: envGeminiKey, orderedModels: null });
    if (envOpenAiKey) chain.push({ providerId: 'openai', apiKey: envOpenAiKey, orderedModels: null });
    if (envAnthropicKey) {
      chain.push({ providerId: 'anthropic', apiKey: envAnthropicKey, orderedModels: null });
    }
    return chain;
  };

  const providerChain = resolveProviderChain();
  const activeProvider = providerChain[0] || null;

  if (!activeProvider) {
    return {
      used: false,
      configured: false,
      error:
        'AI fallback is not configured (add an API key in Settings → AI Settings or set GEMINI_API_KEY / OPENAI_API_KEY).',
      plan: null,
      records: [],
      chunksProcessed: 0,
      warnings: [],
    };
  }

  const maxChunkSize = Number(process.env.AI_CHUNK_SIZE) || DEFAULT_CHUNK_SIZE;
  const rawChunks = Array.isArray(chunksOrText)
    ? chunksOrText.filter((c) => c && String(c).trim().length > 0)
    : splitOversizedText(String(chunksOrText || ''), maxChunkSize);

  const chunks = rawChunks.flatMap((c) =>
    c.length > maxChunkSize ? splitOversizedText(c, maxChunkSize) : [c]
  );

  if (chunks.length === 0) {
    return {
      used: true,
      configured: true,
      error: 'No readable content available for AI extraction.',
      plan: null,
      records: [],
      chunksProcessed: 0,
      warnings: [],
    };
  }

  let mergedPlan = null;
  const allRecords = [];
  const chunkErrors = [];
  let partialRecoveryUsed = false;

  const callProvider = async (prov, prompt) => {
    if (prov.providerId === 'gemini') {
      return extractWithGemini(prompt, prov.apiKey, prov.orderedModels);
    }
    if (prov.providerId === 'openai') {
      return extractWithOpenAI(prompt, prov.apiKey, prov.orderedModels?.[0]);
    }
    if (prov.providerId === 'openrouter') {
      return extractWithOpenRouter(prompt, prov.apiKey, prov.orderedModels?.[0]);
    }
    if (prov.providerId === 'anthropic') {
      return extractWithAnthropic(prompt, prov.apiKey, prov.orderedModels?.[0]);
    }
    throw new Error(`Unsupported AI provider: ${prov.providerId}`);
  };

  for (let i = 0; i < chunks.length; i++) {
    let chunkSuccess = false;
    let lastChunkErr = null;
    const prompt = buildPrompt(chunks[i], i, chunks.length);

    for (const prov of providerChain) {
      try {
        const parsed = await callProvider(prov, prompt);

        if (agencyId && parsed?._usage) {
          recordAiUsage(agencyId, {
            task: 'calendar_extraction',
            providerId: parsed._usage.providerId,
            modelId: parsed._usage.modelId,
            inputTokens: parsed._usage.inputTokens,
            outputTokens: parsed._usage.outputTokens,
            status: 'success',
          });
        }

        if (parsed?.partial) partialRecoveryUsed = true;

        if (parsed?.plan && typeof parsed.plan === 'object') {
          if (!mergedPlan) {
            mergedPlan = { ...parsed.plan };
          } else {
            for (const key of ['brandName', 'campaignName', 'dateRange', 'strategyGoals', 'postingFrequency']) {
              if (!mergedPlan[key] && parsed.plan[key]) mergedPlan[key] = parsed.plan[key];
            }
            if (Array.isArray(parsed.plan.contentPillars)) {
              mergedPlan.contentPillars = Array.from(
                new Set([...(mergedPlan.contentPillars || []), ...parsed.plan.contentPillars])
              );
            }
            if (Array.isArray(parsed.plan.weeklyThemes)) {
              mergedPlan.weeklyThemes = [
                ...(mergedPlan.weeklyThemes || []),
                ...parsed.plan.weeklyThemes,
              ];
            }
          }
        }

        const posts = Array.isArray(parsed?.posts) ? parsed.posts : [];
        for (const p of posts) {
          if (p && typeof p === 'object') {
            allRecords.push(normalizeAiPost(p));
          }
        }
        chunkSuccess = true;
        break;
      } catch (err) {
        lastChunkErr = err;
        if (agencyId) {
          recordAiUsage(agencyId, {
            task: 'calendar_extraction',
            providerId: prov.providerId,
            modelId: prov.orderedModels?.[0] || '',
            status: 'error',
            error: err.message,
          });
        }
      }
    }

    if (!chunkSuccess && lastChunkErr) {
      chunkErrors.push(`Chunk ${i + 1}/${chunks.length}: ${lastChunkErr.message}`);
    }
  }

  const deduplicated = mergeAndDeduplicateRecords(allRecords);
  const warnings = [...chunkErrors];
  if (partialRecoveryUsed) {
    warnings.push('AI output was partially truncated; recovered complete post entries.');
  }

  return {
    used: true,
    configured: true,
    error: deduplicated.length === 0 && chunkErrors.length > 0 ? chunkErrors.join('; ') : null,
    plan: mergedPlan,
    records: deduplicated,
    chunksProcessed: chunks.length,
    warnings,
  };
};

module.exports = {
  extractCalendarWithAI,
  parseJsonFromText,
  recoverPartialPostsFromJson,
  mergeAndDeduplicateRecords,
  DEFAULT_CHUNK_SIZE,
};
