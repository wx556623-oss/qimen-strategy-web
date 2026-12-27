/**
 * ai-engine.js - 三軌 AI 解盤引擎（支援 3 段式高速小任務＋頁面即時組裝）
 * - 模式 A (COPY): 免費一鍵複製專家提詞（貼到免費 ChatGPT / Gemini / Claude，再貼回匯入）
 * - 模式 B (BYOK): 使用者自帶 API Key（支援 Google Gemini 與 OpenAI 相容端點）
 * - 模式 C (VIP):  官方 Supabase Edge Function 代理通道（qimen-ai-proxy，3 段合扣 1 點）
 * - 另支援在「個人 GAS 模式」下選擇由個人 GAS 後端代理呼叫 AI
 */

import { QimenPrompts, getSystemPrompt, buildUserPromptText, buildCopyablePrompt, parseFastTextAnalysis } from './prompts.js';
import { ApiClient, DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_KEY } from './api-client.js';

export function extractJsonFromText(rawText = '') {
  const txt = String(rawText || '').trim();
  if (!txt) return null;
  try { return JSON.parse(txt); } catch {}
  const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    try { return JSON.parse(fenced[1].trim()); } catch {}
  }
  const firstBrace = txt.indexOf('{');
  const lastBrace = txt.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try { return JSON.parse(txt.slice(firstBrace, lastBrace + 1)); } catch {}
  }
  return null;
}

export function parsePastedAiOutput(action, rawText) {
  const parsed = extractJsonFromText(rawText);
  if (parsed && typeof parsed === 'object') return parsed;

  const clean = String(rawText || '').trim();
  const firstLine = clean.split(/\r?\n/).find((l) => l.trim()) || clean;
  if (action === 'analyzeQimen') {
    return {
      verdict_level: '順利進取',
      ai_summary: firstLine.replace(/^#+\s*/, '').slice(0, 140),
      predicted_timing: '',
      predicted_timing_date: '',
      key_symbols: '',
      ai_full_analysis: clean
    };
  }
  if (action === 'reverseAnalyzeQimen') {
    return { ai_reverse_review: clean, extracted_mantra: '' };
  }
  if (action === 'generateTrend' || action === 'runProactiveScan') {
    return { pattern_summary: firstLine.replace(/^#+\s*/, '').slice(0, 160), future_advice_md: clean };
  }
  if (action === 'suggestEdges') {
    throw new Error('關聯分析需貼上 JSON 格式（建議讓 AI 直接輸出提詞要求的 JSON）。');
  }
  if (action === 'parseInput') {
    throw new Error('盤象解析需貼上 JSON 格式，或直接點擊九宮格手動微調。');
  }
  return { raw: clean };
}

let cachedGeminiAutoModel = '';
let cachedGeminiModelList = [];

function scoreGeminiOrGemmaModel(name) {
  let s = 0;
  if (/^gemini-3\.1-flash-lite$/i.test(name)) {
    s += 10500;
  } else if (/^gemini-2\.5-flash-lite$/i.test(name)) {
    s += 10200;
  } else if (/^gemini-.*flash-lite/i.test(name)) {
    s += 10000;
  } else if (/^gemini-(2\.5|2\.0|3\.5)-flash$/i.test(name)) {
    s += 6000;
  } else if (/^gemini-flash-latest$/i.test(name)) {
    s += 5000;
  } else if (/^gemini-3\.(6|7|8)-flash/i.test(name)) {
    s += 1000;
  } else if (/^gemma-3-27b-it$/i.test(name)) {
    s += 500;
  } else if (/^gemma-3-12b-it$/i.test(name)) {
    s += 400;
  } else if (/^gemma-3-/i.test(name)) {
    s += 300;
  } else if (/flash/i.test(name)) {
    s += 2000;
  } else if (/pro/i.test(name)) {
    s -= 300;
  }
  const m = name.match(/(?:gemini|gemma)-(\d+)(?:\.(\d+))?/i);
  if (m) s += Number(m[1]) * 10 + (m[2] ? Number(m[2]) : 0);
  if (/latest/i.test(name)) s -= 80;
  if (/preview|exp/i.test(name)) s -= 150;
  return s;
}

async function discoverGeminiFlashModels(apiKey, { hasImage = false } = {}) {
  if (!cachedGeminiModelList.length) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
    if (!res.ok) throw new Error(`無法查詢可用 Gemini 模型 (${res.status})`);
    const json = await res.json();
    const eligible = (json.models || [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((n) => (n.startsWith('gemini-') || n.startsWith('gemma-3-')) && !/(embedding|imagen|veo|tts|audio|live|aqa|robotics|computer-use|image-generation|-image\b|thinking)/i.test(n));
    if (!eligible.length) throw new Error('此 Gemini API Key 目前無可用的文字生成模型。');
    eligible.sort((a, b) => scoreGeminiOrGemmaModel(b) - scoreGeminiOrGemmaModel(a));
    cachedGeminiModelList = Array.from(new Set(eligible)).slice(0, 8);
  }
  const ordered = cachedGeminiAutoModel
    ? [cachedGeminiAutoModel, ...cachedGeminiModelList.filter((m) => m !== cachedGeminiAutoModel)]
    : cachedGeminiModelList;
  const filtered = hasImage ? ordered.filter((m) => !m.startsWith('gemma-')) : ordered;
  return (filtered.length ? filtered : ordered).slice(0, 5);
}

function extractGeminiOutputText(gemJson) {
  const parts = gemJson?.candidates?.[0]?.content?.parts || [];
  const answerParts = parts.filter((p) => !p.thought && typeof p.text === 'string');
  if (answerParts.length) return answerParts.map((p) => p.text).join('\n').trim();
  const anyText = parts.filter((p) => typeof p.text === 'string');
  return anyText.map((p) => p.text).join('\n').trim();
}

async function callGeminiDirect({ apiKey, model, systemPrompt, userParts, responseFormat = 'json' }) {
  const reqModel = (model || 'auto').trim();
  const hasImage = userParts.some((p) => p && p.inlineData);
  const discovered = await discoverGeminiFlashModels(apiKey, { hasImage });
  const candidates = (!reqModel || reqModel === 'auto' || reqModel === 'gemini-2.5-flash')
    ? discovered
    : [reqModel, ...discovered];
  const unique = Array.from(new Set(candidates)).slice(0, 5);

  const geminiModes = [{ thinkingBudget: 0 }, { thinkingLevel: 'MINIMAL' }, null];

  const doFetch = async (m, thinkingCfg) => {
    const isGemma = /^gemma-/i.test(m);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    let bodyObj;
    if (isGemma) {
      const mergedParts = systemPrompt
        ? [{ text: `${systemPrompt}\n\n---\n\n` }, ...userParts]
        : userParts;
      bodyObj = {
        contents: [{ role: 'user', parts: mergedParts }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 2200 }
      };
    } else {
      const generationConfig = {
        temperature: 0.4,
        maxOutputTokens: 2200
      };
      if (responseFormat === 'json') generationConfig.responseMimeType = 'application/json';
      if (thinkingCfg) generationConfig.thinkingConfig = thinkingCfg;
      bodyObj = {
        systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
        contents: [{ role: 'user', parts: userParts }],
        generationConfig
      };
    }
    try {
      return await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify(bodyObj)
      });
    } finally {
      clearTimeout(timer);
    }
  };

  let lastErr = '';
  for (const m of unique) {
    const isGemma = /^gemma-/i.test(m);
    const modes = isGemma ? [null] : geminiModes;
    try {
      let res = null;
      for (const tc of modes) {
        res = await doFetch(m, tc);
        if (res.status !== 400) break;
        const errTxt = await res.clone().text();
        if (!/thinking|config|budget|level|minimal/i.test(errTxt)) break;
      }
      if (res && res.ok) {
        cachedGeminiAutoModel = m;
        const json = await res.json();
        const rawText = extractGeminiOutputText(json);
        if (!rawText) {
          lastErr = `${m} (empty)`;
          continue;
        }
        if (responseFormat === 'text') return { text: rawText };
        return extractJsonFromText(rawText) || { raw: rawText };
      }
      if (res) {
        lastErr = `${m} (${res.status})`;
        if ([404, 429, 500, 503, 504].includes(res.status)) continue;
        const text = await res.text();
        throw new Error(`Gemini API 錯誤 (${res.status})：${text.slice(0, 220)}`);
      }
    } catch (e) {
      lastErr = e && e.name === 'AbortError' ? `${m} 逾時 (>18s)` : (e.message || String(e));
      continue;
    }
  }
  throw new Error(`Gemini 模型目前繁忙或配額已滿（${lastErr}），請稍後再試。`);
}

async function callOpenAiCompatible({ baseUrl, apiKey, model, systemPrompt, userText, imageBase64, mimeType, responseFormat = 'json' }) {
  const cleanBase = (baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const url = cleanBase.endsWith('/chat/completions') ? cleanBase : `${cleanBase}/chat/completions`;
  const userContent = imageBase64
    ? [
        { type: 'text', text: userText },
        { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${imageBase64}` } }
      ]
    : userText;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: (model || 'gpt-4o-mini').trim(),
        temperature: 0.4,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent }
        ]
      })
    });
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  if (res.status === 429) throw new Error('AI API 達到頻率上限，請稍候再試。');
  if (!res.ok) throw new Error(`OpenAI 相容端點錯誤 (${res.status})：${text.slice(0, 240)}`);

  const json = JSON.parse(text);
  const rawText = json?.choices?.[0]?.message?.content || '';
  if (responseFormat === 'text') return { text: rawText };
  return extractJsonFromText(rawText) || { raw: rawText };
}

async function callOfficialVipProxy({ action, model, systemPrompt, userParts, responseFormat = 'json', subStep = '' }) {
  const cfg = ApiClient.getConfig();
  const sbUrl = cfg.supabaseUrl || DEFAULT_SUPABASE_URL;
  const sbKey = cfg.supabaseKey || DEFAULT_SUPABASE_KEY;
  const session = await ApiClient.getSupabaseSession();
  if (!session || !session.access_token) {
    const err = new Error('使用官方 VIP AI 通道（模式 C）需先登入會員帳號。');
    err.code = 'NEED_LOGIN';
    throw err;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  let res;
  try {
    res = await fetch(`${sbUrl.replace(/\/+$/, '')}/functions/v1/qimen-ai-proxy`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
        apikey: sbKey
      },
      signal: controller.signal,
      body: JSON.stringify({
        action,
        model: model || 'auto',
        systemPrompt,
        userParts,
        responseFormat,
        subStep
      })
    });
  } catch (e) {
    if (e && e.name === 'AbortError') {
      const err = new Error('AI 本段回應逾時，未重複扣點，請點擊續跑。');
      err.code = 'TIMEOUT';
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({ ok: false, message: `代理伺服器回應異常 (${res.status})` }));
  if (!res.ok || !data.ok) {
    const err = new Error(data.message || `VIP 通道錯誤 (${res.status})`);
    err.code = data.error || 'PROXY_ERROR';
    throw err;
  }

  return {
    data: data.data,
    model_used: data.model_used,
    remaining_credits: data.remaining_credits
  };
}

async function runSingleCall({ action, systemPrompt, userParts, userText, responseFormat = 'json', subStep = '', payload = {} }) {
  const cfg = ApiClient.getConfig();
  const aiMode = cfg.aiMode || 'COPY';
  const isSubStage = Boolean(subStep);

  if (aiMode === 'BYOK') {
    if (cfg.byokProvider === 'openai') {
      if (!cfg.openaiKey) throw new Error('請先於設定頁填入你的 API Key（模式 B）。');
      const data = await callOpenAiCompatible({
        baseUrl: cfg.openaiBaseUrl || 'https://api.openai.com/v1',
        apiKey: cfg.openaiKey.trim(),
        model: cfg.openaiModel || 'gpt-4o-mini',
        systemPrompt,
        userText,
        imageBase64: payload.image_base64,
        mimeType: payload.mime_type,
        responseFormat
      });
      return { mode: 'BYOK', data };
    }
    if (!cfg.geminiKey) throw new Error('請先於設定頁填入你的 Gemini API Key（模式 B，免費申請）。');
    const data = await callGeminiDirect({
      apiKey: cfg.geminiKey.trim(),
      model: cfg.geminiModel || 'auto',
      systemPrompt,
      userParts,
      responseFormat,
      isSubStage
    });
    return { mode: 'BYOK', data };
  }

  if (aiMode === 'VIP') {
    const res = await callOfficialVipProxy({
      action,
      model: 'auto',
      systemPrompt,
      userParts,
      responseFormat,
      subStep
    });
    return { mode: 'VIP', data: res.data, model_used: res.model_used, remaining_credits: res.remaining_credits };
  }

  return { mode: 'COPY', needsCopyModal: true };
}

export const AiEngine = {
  getPromptForCopy(action, payload) {
    return buildCopyablePrompt(action, payload);
  },

  parseManualReply(action, rawText) {
    return parsePastedAiOutput(action, rawText);
  },

  getActiveModeLabel() {
    const cfg = ApiClient.getConfig();
    if (cfg.storageMode === 'gas' && cfg.useGasAi && cfg.gasUrl && cfg.token) {
      return { code: 'GAS', short: 'GAS 代理', full: '個人 GAS Gemini 代理' };
    }
    const mode = cfg.aiMode || 'COPY';
    if (mode === 'BYOK') {
      const prov = cfg.byokProvider === 'openai' ? '自帶 OpenAI 相容' : '自帶 Gemini Key';
      return { code: 'BYOK', short: '模式 B', full: `模式 B｜${prov}` };
    }
    if (mode === 'VIP') {
      return { code: 'VIP', short: '模式 C', full: '模式 C｜官方 VIP 通道' };
    }
    return { code: 'COPY', short: '模式 A', full: '模式 A｜免費複製提詞' };
  },

  async execute(action, payload) {
    const cfg = ApiClient.getConfig();
    if (cfg.storageMode === 'gas' && cfg.useGasAi && cfg.gasUrl && cfg.token) {
      const gasRes = await ApiClient.gasRequest(action, payload);
      return { mode: 'GAS', data: gasRes };
    }
    const aiMode = cfg.aiMode || 'COPY';
    if (aiMode === 'COPY') {
      return {
        mode: 'COPY',
        needsCopyModal: true,
        promptText: buildCopyablePrompt(action, payload)
      };
    }
    const systemPrompt = getSystemPrompt(action);
    const userText = buildUserPromptText(action, payload);
    const userParts = [{ text: userText }];
    if (action === 'parseInput' && payload.input_mode === 'IMAGE' && payload.image_base64) {
      userParts.push({
        inlineData: {
          mimeType: payload.mime_type || 'image/jpeg',
          data: payload.image_base64
        }
      });
    }
    return runSingleCall({ action, systemPrompt, userParts, userText, responseFormat: 'json', payload });
  },

  /**
   * 單次高速純文字標頭＋Markdown 解盤（v2.2.9：大幅降低 RPM 與 JSON 逾時，保留三段進度回饋）
   */
  async executeStagedAnalyze(payload, { startFromStage = 1, onStageStart, onStageComplete } = {}) {
    const cfg = ApiClient.getConfig();
    if (cfg.storageMode === 'gas' && cfg.useGasAi && cfg.gasUrl && cfg.token) {
      const gasRes = await ApiClient.gasRequest('analyzeQimen', payload);
      return { mode: 'GAS', data: gasRes };
    }
    const aiMode = cfg.aiMode || 'COPY';
    if (aiMode === 'COPY') {
      return {
        mode: 'COPY',
        needsCopyModal: true,
        promptText: buildCopyablePrompt('analyzeQimen', payload)
      };
    }

    const baseUserText = buildUserPromptText('analyzeQimen', payload);
    try {
      if (onStageStart) onStageStart(2);
      const res = await runSingleCall({
        action: 'analyzeQimen',
        subStep: '',
        responseFormat: 'text',
        systemPrompt: QimenPrompts.ANALYZE_FAST_TEXT_SYSTEM,
        userText: baseUserText,
        userParts: [{ text: baseUserText }]
      });
      const rawText = String(res.data?.text || res.data?.raw || '').trim();
      const parsed = parseFastTextAnalysis(rawText, payload.divination_time || '');
      if (!parsed.key_symbols && payload.key_symbols) {
        parsed.key_symbols = payload.key_symbols;
      }
      if (onStageStart) onStageStart(3);
      if (onStageComplete) await onStageComplete(3, { ...parsed }, res.remaining_credits, res.model_used || '');
      return {
        mode: aiMode,
        data: parsed,
        remaining_credits: res.remaining_credits,
        model_used: res.model_used || ''
      };
    } catch (err) {
      err.completedStage = Math.max(0, startFromStage - 1);
      throw err;
    }
  },

  async testByokKey() {
    const cfg = ApiClient.getConfig();
    if (cfg.byokProvider === 'openai') {
      if (!cfg.openaiKey) throw new Error('請先填入 API Key');
      return callOpenAiCompatible({
        baseUrl: cfg.openaiBaseUrl || 'https://api.openai.com/v1',
        apiKey: cfg.openaiKey.trim(),
        model: cfg.openaiModel || 'gpt-4o-mini',
        systemPrompt: '請回傳純 JSON：{"ok":true,"reply":"連線成功"}',
        userText: '測試連線'
      });
    }
    if (!cfg.geminiKey) throw new Error('請先填入 Gemini API Key');
    return callGeminiDirect({
      apiKey: cfg.geminiKey.trim(),
      model: cfg.geminiModel || 'auto',
      systemPrompt: '請回傳純 JSON：{"ok":true,"reply":"連線成功"}',
      userParts: [{ text: '測試連線' }],
      isSubStage: true
    });
  }
};
