/**
 * ai-engine.js - 三軌 AI 解盤引擎（支援 3 段式高速小任務＋頁面即時組裝）
 * - 模式 A (COPY): 免費一鍵複製專家提詞（貼到免費 ChatGPT / Gemini / Claude，再貼回匯入）
 * - 模式 B (BYOK): 使用者自帶 API Key（支援 Google Gemini 與 OpenAI 相容端點）
 * - 模式 C (VIP):  官方 Supabase Edge Function 代理通道（qimen-ai-proxy，3 段合扣 1 點）
 * - 另支援在「個人 GAS 模式」下選擇由個人 GAS 後端代理呼叫 AI
 */

import { QimenPrompts, getSystemPrompt, buildUserPromptText, buildCopyablePrompt } from './prompts.js';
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

async function discoverGeminiFlashModels(apiKey) {
  if (cachedGeminiModelList.length) {
    return cachedGeminiAutoModel
      ? [cachedGeminiAutoModel, ...cachedGeminiModelList.filter((m) => m !== cachedGeminiAutoModel)]
      : cachedGeminiModelList;
  }
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
  if (!res.ok) throw new Error(`無法查詢可用 Gemini 模型 (${res.status})`);
  const json = await res.json();
  const eligible = (json.models || [])
    .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
    .map((m) => String(m.name || '').replace(/^models\//, ''))
    .filter((n) => n.startsWith('gemini-') && !/(embedding|imagen|veo|tts|audio|live|aqa|robotics|computer-use|image-generation|thinking)/i.test(n));
  if (!eligible.length) throw new Error('此 Gemini API Key 目前無可用的文字生成模型。');
  const score = (name) => {
    const m = name.match(/gemini-(\d+)(?:\.(\d+))?/i);
    let s = (m ? Number(m[1]) : 0) * 1000 + (m && m[2] ? Number(m[2]) : 0) * 100;
    if (/flash-lite/i.test(name)) s += 620;
    else if (/flash/i.test(name)) s += 500;
    if (/preview|exp/i.test(name)) s -= 60;
    if (/pro/i.test(name)) s -= 300;
    if (name === 'gemini-flash-latest') s -= 120;
    return s;
  };
  eligible.sort((a, b) => score(b) - score(a));
  cachedGeminiModelList = eligible.slice(0, 4);
  return cachedGeminiModelList;
}

function extractGeminiOutputText(gemJson) {
  const parts = gemJson?.candidates?.[0]?.content?.parts || [];
  const answerParts = parts.filter((p) => !p.thought && typeof p.text === 'string');
  if (answerParts.length) return answerParts.map((p) => p.text).join('\n').trim();
  const anyText = parts.filter((p) => typeof p.text === 'string');
  return anyText.map((p) => p.text).join('\n').trim();
}

async function callGeminiDirect({ apiKey, model, systemPrompt, userParts, responseFormat = 'json', isSubStage = false }) {
  const reqModel = (model || 'auto').trim();
  const candidates = (!reqModel || reqModel === 'auto' || reqModel === 'gemini-2.5-flash')
    ? await discoverGeminiFlashModels(apiKey)
    : [reqModel, ...(await discoverGeminiFlashModels(apiKey))];
  const unique = Array.from(new Set(candidates)).slice(0, 2);

  const modes = isSubStage
    ? [{ thinkingLevel: 'MINIMAL' }, { thinkingBudget: 0 }, { thinkingBudget: 256 }, null]
    : [{ thinkingLevel: 'low' }, { thinkingBudget: 512 }, null];

  const doFetch = async (m, thinkingCfg) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 40000);
    const generationConfig = {
      temperature: 0.4,
      maxOutputTokens: isSubStage ? 1400 : 3000
    };
    if (responseFormat === 'json') generationConfig.responseMimeType = 'application/json';
    if (thinkingCfg) generationConfig.thinkingConfig = thinkingCfg;
    try {
      return await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
          contents: [{ role: 'user', parts: userParts }],
          generationConfig
        })
      });
    } finally {
      clearTimeout(timer);
    }
  };

  let lastErr = '';
  for (const m of unique) {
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
      lastErr = e && e.name === 'AbortError' ? `${m} 逾時` : (e.message || String(e));
      continue;
    }
  }
  throw new Error(`Gemini 模型目前繁忙或逾時（${lastErr}），請稍後再試。`);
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
   * 3 段式高速解盤與即時組裝（支援斷點續跑，3 段合起來只扣 1 點）
   */
  async executeStagedAnalyze(payload, { startFromStage = 1, existingData = {}, onStageStart, onStageComplete } = {}) {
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
    const assembled = {
      verdict_level: existingData.verdict_level || '',
      ai_summary: existingData.ai_summary || '',
      predicted_timing: existingData.predicted_timing || '',
      predicted_timing_date: existingData.predicted_timing_date || '',
      key_symbols: existingData.key_symbols || payload.key_symbols || '',
      part2: existingData.part2 || '',
      part3: existingData.part3 || '',
      ai_full_analysis: existingData.ai_full_analysis || ''
    };
    let lastCredits = undefined;
    let lastModel = '';
    let completedStage = startFromStage - 1;

    const rebuildMarkdown = () => {
      const chunks = [];
      if (assembled.part2) chunks.push(assembled.part2.trim());
      if (assembled.part3) chunks.push(assembled.part3.trim());
      assembled.ai_full_analysis = chunks.join('\n\n');
    };

    try {
      // Stage 1: 極小 JSON 戰局速斷
      if (startFromStage <= 1) {
        if (onStageStart) onStageStart(1);
        const res1 = await runSingleCall({
          action: 'analyzeQimen',
          subStep: 'stage1',
          responseFormat: 'json',
          systemPrompt: QimenPrompts.ANALYZE_STAGE1_SYSTEM,
          userText: baseUserText,
          userParts: [{ text: baseUserText }]
        });
        const d1 = res1.data || {};
        assembled.verdict_level = d1.verdict_level || '順利進取';
        assembled.ai_summary = d1.ai_summary || (d1.raw ? String(d1.raw).slice(0, 140) : '已完成速斷，正在補充詳解...');
        assembled.predicted_timing = d1.predicted_timing || '';
        assembled.predicted_timing_date = d1.predicted_timing_date || '';
        assembled.key_symbols = d1.key_symbols || assembled.key_symbols;
        if (res1.remaining_credits !== undefined) lastCredits = res1.remaining_credits;
        if (res1.model_used) lastModel = res1.model_used;
        completedStage = 1;
        rebuildMarkdown();
        if (onStageComplete) await onStageComplete(1, { ...assembled }, lastCredits, lastModel);
      }

      // Stage 2: 純 Markdown 文字 - 用神與宮位剖析
      if (startFromStage <= 2) {
        if (onStageStart) onStageStart(2);
        const ctx2 = `${baseUserText}\n\n【已產出之第 1 段結論（請保持論點一致，直接銜接細節）】\n吉凶：${assembled.verdict_level}\n結論：${assembled.ai_summary}`;
        const res2 = await runSingleCall({
          action: 'analyzeQimen',
          subStep: 'stage2',
          responseFormat: 'text',
          systemPrompt: QimenPrompts.ANALYZE_STAGE2_SYSTEM,
          userText: ctx2,
          userParts: [{ text: ctx2 }]
        });
        assembled.part2 = String(res2.data?.text || '').trim();
        if (res2.remaining_credits !== undefined) lastCredits = res2.remaining_credits;
        if (res2.model_used) lastModel = res2.model_used;
        completedStage = 2;
        rebuildMarkdown();
        if (onStageComplete) await onStageComplete(2, { ...assembled }, lastCredits, lastModel);
      }

      // Stage 3: 純 Markdown 文字 - 應期與行動建議
      if (startFromStage <= 3) {
        if (onStageStart) onStageStart(3);
        const ctx3 = `${baseUserText}\n\n【已產出之前段重點（請直接銜接收尾，不要重複）】\n吉凶：${assembled.verdict_level}\n結論：${assembled.ai_summary}\n推估應期：${assembled.predicted_timing}`;
        const res3 = await runSingleCall({
          action: 'analyzeQimen',
          subStep: 'stage3',
          responseFormat: 'text',
          systemPrompt: QimenPrompts.ANALYZE_STAGE3_SYSTEM,
          userText: ctx3,
          userParts: [{ text: ctx3 }]
        });
        assembled.part3 = String(res3.data?.text || '').trim();
        if (res3.remaining_credits !== undefined) lastCredits = res3.remaining_credits;
        if (res3.model_used) lastModel = res3.model_used;
        completedStage = 3;
        rebuildMarkdown();
        if (onStageComplete) await onStageComplete(3, { ...assembled }, lastCredits, lastModel);
      }

      return { mode: aiMode, data: assembled, remaining_credits: lastCredits, model_used: lastModel };
    } catch (err) {
      err.completedStage = completedStage;
      err.partialResult = { ...assembled };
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
