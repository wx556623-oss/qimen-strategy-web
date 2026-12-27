/**
 * ai-engine.js - 三軌 AI 解盤引擎
 * - 模式 A (COPY): 免費一鍵複製專家提詞（貼到免費 ChatGPT / Gemini / Claude，再貼回匯入）
 * - 模式 B (BYOK): 使用者自帶 API Key（支援 Google Gemini 與 OpenAI 相容端點）
 * - 模式 C (VIP):  官方 Supabase Edge Function 代理通道（qimen-ai-proxy，自動扣點）
 * - 另支援在「個人 GAS 模式」下選擇由個人 GAS 後端代理呼叫 AI
 */

import { getSystemPrompt, buildUserPromptText, buildCopyablePrompt } from './prompts.js';
import { ApiClient, DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_KEY } from './api-client.js';

export function extractJsonFromText(rawText = '') {
  const txt = String(rawText || '').trim();
  if (!txt) throw new Error('回覆內容為空');

  // 1. 直接嘗試解析
  try { return JSON.parse(txt); } catch {}

  // 2. 去掉 ```json ... ```
  const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    try { return JSON.parse(fenced[1].trim()); } catch {}
  }

  // 3. 截取第一個 { 到最後一個 }
  const firstBrace = txt.indexOf('{');
  const lastBrace = txt.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try { return JSON.parse(txt.slice(firstBrace, lastBrace + 1)); } catch {}
  }

  return null;
}

/**
 * 將使用者從外部 AI 貼回的文字（JSON 或一般 Markdown）轉成系統統一結構
 */
export function parsePastedAiOutput(action, rawText) {
  const parsed = extractJsonFromText(rawText);
  if (parsed && typeof parsed === 'object') return parsed;

  // 若使用者貼的是一般白話 Markdown，優雅包裝以免遺失內容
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
    throw new Error('關聯分析需貼上 JSON 格式（建議讓 AI 直接輸出題詞要求的 JSON）。');
  }
  if (action === 'parseInput') {
    throw new Error('盤象解析需貼上 JSON 格式，或直接點擊九宮格手動微調。');
  }
  return { raw: clean };
}

let cachedGeminiAutoModel = '';

async function discoverGeminiFlashModel(apiKey) {
  if (cachedGeminiAutoModel) return cachedGeminiAutoModel;
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
  if (!res.ok) throw new Error(`無法查詢可用 Gemini 模型 (${res.status})`);
  const json = await res.json();
  const eligible = (json.models || [])
    .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
    .map((m) => String(m.name || '').replace(/^models\//, ''))
    .filter((n) => n.startsWith('gemini-') && !/(embedding|imagen|veo|tts|audio|live|aqa|robotics|computer-use|image-generation)/i.test(n));
  if (!eligible.length) throw new Error('此 Gemini API Key 目前無可用的文字生成模型。');
  if (eligible.includes('gemini-flash-latest')) {
    cachedGeminiAutoModel = 'gemini-flash-latest';
    return cachedGeminiAutoModel;
  }
  const score = (name) => {
    const m = name.match(/gemini-(\d+)(?:\.(\d+))?/i);
    let s = (m ? Number(m[1]) : 0) * 1000 + (m && m[2] ? Number(m[2]) : 0) * 100;
    if (/flash/i.test(name)) s += 500;
    if (/lite/i.test(name)) s -= 80;
    if (/preview|exp/i.test(name)) s -= 20;
    if (/pro/i.test(name)) s -= 200;
    return s;
  };
  eligible.sort((a, b) => score(b) - score(a));
  cachedGeminiAutoModel = eligible[0];
  return cachedGeminiAutoModel;
}

function extractGeminiOutputText(gemJson) {
  const parts = gemJson?.candidates?.[0]?.content?.parts || [];
  const answerParts = parts.filter((p) => !p.thought && typeof p.text === 'string');
  if (answerParts.length) return answerParts.map((p) => p.text).join('\n').trim();
  const anyText = parts.filter((p) => typeof p.text === 'string');
  return anyText.map((p) => p.text).join('\n').trim();
}

async function callGeminiDirect({ apiKey, model, systemPrompt, userParts }) {
  const reqModel = (model || 'auto').trim();
  let targetModel = (!reqModel || reqModel === 'auto' || reqModel === 'gemini-2.5-flash')
    ? await discoverGeminiFlashModel(apiKey)
    : reqModel;

  const doFetch = async (m, thinkingCfg = { thinkingLevel: 'low' }) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 50000);
    const generationConfig = {
      temperature: 0.4,
      maxOutputTokens: 3600,
      responseMimeType: 'application/json'
    };
    if (thinkingCfg) {
      generationConfig.thinkingConfig = thinkingCfg;
    }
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
    } catch (e) {
      if (e && e.name === 'AbortError') {
        throw new Error('AI 思考逾時（超過 50 秒），請再試一次。');
      }
      throw e;
    } finally {
      clearTimeout(timer);
    }
  };

  const tryModes = async (m) => {
    for (const tc of [{ thinkingLevel: 'low' }, { thinkingBudget: 1024 }, null]) {
      const r = await doFetch(m, tc);
      if (r.status !== 400) return r;
      const errTxt = await r.clone().text();
      if (!/thinking|config|budget|level/i.test(errTxt)) return r;
    }
    return doFetch(m, null);
  };

  let res = await tryModes(targetModel);
  if (res.status === 404 || res.status === 503) {
    cachedGeminiAutoModel = '';
    targetModel = await discoverGeminiFlashModel(apiKey);
    res = await tryModes(targetModel);
  }

  const text = await res.text();
  if (res.status === 429) {
    throw new Error('Gemini API 免費額度達到頻率上限，請稍候 30 秒後再試。');
  }
  if (!res.ok) {
    let detail = text.slice(0, 260);
    try {
      const j = JSON.parse(text);
      if (j.error && j.error.message) detail = j.error.message;
    } catch {}
    throw new Error(`Gemini API 錯誤 (${res.status})：${detail}`);
  }

  const json = JSON.parse(text);
  const rawText = extractGeminiOutputText(json);
  const parsed = extractJsonFromText(rawText);
  if (parsed) return parsed;
  return { raw: rawText };
}

async function callOpenAiCompatible({ baseUrl, apiKey, model, systemPrompt, userText, imageBase64, mimeType }) {
  const cleanBase = (baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const url = cleanBase.endsWith('/chat/completions') ? cleanBase : `${cleanBase}/chat/completions`;
  const userContent = imageBase64
    ? [
        { type: 'text', text: userText },
        { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${imageBase64}` } }
      ]
    : userText;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: (model || 'gpt-4o-mini').trim(),
      temperature: 0.4,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent }
      ]
    })
  });

  const text = await res.text();
  if (res.status === 429) throw new Error('AI API 達到頻率上限，請稍候再試。');
  if (!res.ok) throw new Error(`OpenAI 相容端點錯誤 (${res.status})：${text.slice(0, 260)}`);

  const json = JSON.parse(text);
  const rawText = json?.choices?.[0]?.message?.content || '';
  const parsed = extractJsonFromText(rawText);
  if (!parsed) throw new Error('模型回傳格式非 JSON，建議改用 Gemini 或模式 A 複製提詞。');
  return parsed;
}

async function callOfficialVipProxy({ action, model, systemPrompt, userParts }) {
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
  const timer = setTimeout(() => controller.abort(), 95000);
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
        userParts
      })
    });
  } catch (e) {
    if (e && e.name === 'AbortError') {
      const err = new Error('AI 深度思考逾時（超過 85 秒），請稍後再試（若已扣點系統會自動退回）。');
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
    remaining_credits: data.remaining_credits
  };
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

  /**
   * 執行 AI 任務。若為模式 A，回傳 { needsCopyModal: true, promptText }
   */
  async execute(action, payload) {
    const cfg = ApiClient.getConfig();

    // 若使用者選擇用個人 GAS 代理呼叫 AI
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

    if (aiMode === 'BYOK') {
      const provider = cfg.byokProvider || 'gemini';
      if (provider === 'openai') {
        if (!cfg.openaiKey) throw new Error('請先於設定頁填入你的 API Key（模式 B）。');
        const data = await callOpenAiCompatible({
          baseUrl: cfg.openaiBaseUrl || 'https://api.openai.com/v1',
          apiKey: cfg.openaiKey.trim(),
          model: cfg.openaiModel || 'gpt-4o-mini',
          systemPrompt,
          userText,
          imageBase64: payload.image_base64,
          mimeType: payload.mime_type
        });
        return { mode: 'BYOK', data };
      }

      if (!cfg.geminiKey) throw new Error('請先於設定頁填入你的 Gemini API Key（模式 B，免費申請）。');
      const data = await callGeminiDirect({
        apiKey: cfg.geminiKey.trim(),
        model: cfg.geminiModel || 'gemini-2.5-flash',
        systemPrompt,
        userParts
      });
      return { mode: 'BYOK', data };
    }

    if (aiMode === 'VIP') {
      const res = await callOfficialVipProxy({
        action,
        model: 'auto',
        systemPrompt,
        userParts
      });
      return { mode: 'VIP', data: res.data, remaining_credits: res.remaining_credits };
    }

    return {
      mode: 'COPY',
      needsCopyModal: true,
      promptText: buildCopyablePrompt(action, payload)
    };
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
      model: cfg.geminiModel || 'gemini-2.5-flash',
      systemPrompt: '請回傳純 JSON：{"ok":true,"reply":"連線成功"}',
      userParts: [{ text: '測試連線' }]
    });
  }
};
