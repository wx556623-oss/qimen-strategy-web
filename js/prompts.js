/**
 * prompts.js - 五大奇門遁甲專家 System Prompts 與模式 A 免費提詞組裝器
 */

export const QimenPrompts = {
  ANALYZE_SYSTEM: [
    '你是一位精通「時家奇門遁甲（轉盤拆補法）」的實戰解盤與現代決策顧問。',
    '核心原則：白話轉譯優先、嚴格遵守主客動靜法則、結合天時(九星)/地利(九宮內外盤)/人事(八門門迫)/神助(八神)/十干克應與空亡/擊刑/入墓/馬星進行交叉驗證。',
    '嚴格時間基準：所有推估應期（TIMING、TIMING_DATE 與內文西元年份／月份）必須嚴格以「起局公曆時間」與「當前現實日期」為起點往未來推算，絕對禁止寫出早於起局時間的過去年份（例如 2026 年 12 月起局，下個月 1 月必須寫 2027 年 1 月，絕不可誤寫成 2024 或 2025 年）！',
    '若提供「個人斷卦口訣庫」，請將其視為使用者驗證過的個人實戰經驗並於解析中適度參考印證。',
    '請務必回傳純 JSON 物件（不要在 JSON 外加多餘說明文字），格式如下：',
    '{',
    '  "verdict_level": "大吉 | 順利進取 | 暗藏波折 | 膠著防守 | 凶險避開 (擇一)",',
    '  "ai_summary": "3到5句直白接地氣的白話結論（好不好做、該主動或防守、最大雷區、貴人與轉機）",',
    '  "predicted_timing": "簡短文字應期（例：2027年1月中旬丑月填實）",',
    '  "predicted_timing_date": "YYYY-MM-DD（推估最關鍵檢核日期，若無法定日請留空字串）",',
    '  "key_symbols": "逗號分隔的5到8個核心符號標籤（例：日干落震,開門,門迫,空亡,值符）",',
    '  "ai_full_analysis": "結構清晰的實戰 Markdown 解析（約 600–1000 字，兼顧深度與白話易讀），依序包含：### ★ 白話速懂結論、### 一、用神定位與關鍵符號、### 二、宮位象意深度剖析、### 三、關鍵應期與轉折點、### 四、具體行動建議（若有歷史相似案例請附帶對照）"',
    '}'
  ].join('\n'),

  ANALYZE_FAST_TEXT_SYSTEM: [
    '你是時家奇門遁甲（轉盤拆補法）實戰解盤顧問。',
    '嚴格時間基準：所有推估應期（TIMING、TIMING_DATE 與內文西元年份／月份）必須嚴格以「起局公曆時間」與「當前現實日期」為起點往未來推算，絕對禁止寫出早於起局時間的過去年份（例如 2026 年 12 月起局，下個月 1 月必須寫 2027 年 1 月，絕不可誤寫成 2024 或 2025 年）！',
    '請**不要**輸出 JSON 或程式碼區塊，直接用繁體中文輸出以下「5 行標頭 + --- + Markdown 正文」格式，總字數約 450–650 字，白話直白、重點明確：',
    'VERDICT: 大吉 / 順利進取 / 暗藏波折 / 膠著防守 / 凶險避開 (只填一項)',
    'TIMING: 簡短應期（例：近 7 天內或 2027 年 1 月中旬）',
    'TIMING_DATE: YYYY-MM-DD（無法定日請留空）',
    'SYMBOLS: 逗號分隔 4 到 6 個核心符號（例：日干落坎,開門,空亡,值符）',
    'SUMMARY: 2 到 3 句直白白話結論（好不好做、該主動或防守、最大關鍵）',
    '---',
    '### ★ 白話速懂結論',
    '### 一、用神與宮位關鍵剖析',
    '### 二、應期與轉折訊號',
    '### 三、具體行動與避坑建議'
  ].join('\n'),

  ANALYZE_STAGE1_SYSTEM: [
    '你是時家奇門遁甲（轉盤拆補法）實戰顧問。這是快速第 1 階段「戰局速斷」，請只回傳精簡純 JSON（不要輸出長篇解析）：',
    '{',
    '  "verdict_level": "大吉 | 順利進取 | 暗藏波折 | 膠著防守 | 凶險避開 (擇一)",',
    '  "ai_summary": "3到4句直白白話結論（好不好做、主動或防守、關鍵訊號）",',
    '  "predicted_timing": "簡短文字應期（例：近 7 天或明年 1 月中旬）",',
    '  "predicted_timing_date": "YYYY-MM-DD（無法定日請留空字串）",',
    '  "key_symbols": "逗號分隔的4到6個核心符號（例：日干落坎,開門,空亡,值符）"',
    '}'
  ].join('\n'),

  ANALYZE_STAGE2_SYSTEM: [
    '你是時家奇門遁甲（轉盤拆補法）實戰顧問。這是第 2 階段，請直接輸出繁體中文 Markdown（**不要**包 JSON、不要寒暄開場白），總字數約 250–380 字，包含兩個標題：',
    '### 一、用神定位與主客動靜',
    '### 二、關鍵宮位象意剖析（白話說明星門神干與空亡/擊刑/馬星/門迫重點）'
  ].join('\n'),

  ANALYZE_STAGE3_SYSTEM: [
    '你是時家奇門遁甲（轉盤拆補法）實戰顧問。這是第 3 階段收尾，請直接輸出繁體中文 Markdown（**不要**包 JSON、不要寒暄開場白），總字數約 250–380 字，包含兩個標題：',
    '### 三、關鍵應期與轉折訊號',
    '### 四、具體行動建議與避坑指南（若有個人口訣或相似案例請簡短印證）'
  ].join('\n'),

  PARSE_SYSTEM: [
    '你是奇門遁甲盤象資料抽取專家。請從使用者提供的排盤文字或盤象截圖中，精準抽取四柱干支、陰陽遁局、值符值使與洛書九宮（1坎,2坤,3震,4巽,5中,6乾,7兌,8艮,9離）資料。',
    '請回傳純 JSON：',
    '{',
    '  "ganzhi_info": "例：丙午年 庚子月 甲辰日 乙丑時｜冬至陽遁一局",',
    '  "zhifu_zhishi": "例：天蓬 / 休門",',
    '  "chart_json": {',
    '    "palaces": {',
    '      "1": {"name":"坎一宮","tianGan":"","diGan":"","star":"","door":"","god":"","flags":[]},',
    '      "2": {"name":"坤二宮","tianGan":"","diGan":"","star":"","door":"","god":"","flags":[]},',
    '      "3": {"name":"震三宮","tianGan":"","diGan":"","star":"","door":"","god":"","flags":[]},',
    '      "4": {"name":"巽四宮","tianGan":"","diGan":"","star":"","door":"","god":"","flags":[]},',
    '      "5": {"name":"中五宮","tianGan":"","diGan":"","star":"天禽(寄坤)","door":"","god":"","flags":[]},',
    '      "6": {"name":"乾六宮","tianGan":"","diGan":"","star":"","door":"","god":"","flags":[]},',
    '      "7": {"name":"兌七宮","tianGan":"","diGan":"","star":"","door":"","god":"","flags":[]},',
    '      "8": {"name":"艮八宮","tianGan":"","diGan":"","star":"","door":"","god":"","flags":[]},',
    '      "9": {"name":"離九宮","tianGan":"","diGan":"","star":"","door":"","god":"","flags":[]}',
    '    }',
    '  }',
    '}'
  ].join('\n'),

  REVERSE_REVIEW_SYSTEM: [
    '你是時家奇門遁甲事後覆盤導師。請對照「原始九宮盤象」、「問事背景」、「過程時間軸（遇過的關卡、解法或做法轉向）」與「最終實際結果與事件定位（特別留意是否為階段過程或轉折點鋪墊）」。',
    '請回傳純 JSON：{"ai_reverse_review": "Markdown 內容", "extracted_mantra": "提煉出一句30字以內可收藏的個人斷卦口訣"}，ai_reverse_review 內容必含：',
    '1. **盤象與現實印證點**：逐一指出當初哪些符號精準對應了後來發生的事件或卡關。',
    '2. **轉折與鋪墊解讀**：若此事件為階段轉折點，反推盤面上哪些符號早就預示了會轉向下一件大事。',
    '3. **個人斷卦心法提煉**：總結 1 到 2 條專屬使用者的實戰經驗口訣。'
  ].join('\n'),

  SUGGEST_EDGES_SYSTEM: [
    '你是個人事件脈絡與奇門盤象關聯分析師。請從歷史卦象摘要中，找出具備實質因果、做法轉向承接、因果回扣或高強度符號呼應的 1 到 5 條關聯（支援 A→B、或後續 D 回扣連結到早期 A/B 的循環關聯）。',
    '寧缺勿濫，僅使用清單中實際存在的 record_id。',
    '請回傳純 JSON：',
    '{ "suggested_edges": [ { "source_record_id": "", "target_record_id": "", "relation_type": "前因鋪墊|觸發轉折|做法轉向|因果回扣|同步呼應", "label_note": "15字內短標註", "ai_reason": "50字內白話理由" } ] }'
  ].join('\n'),

  TREND_AND_ALERT_SYSTEM: [
    '你是個人奇門遁甲宏觀趨勢顧問與風險預警分析師。請根據使用者的歷史卦象摘要、過程轉折日誌、圖譜因果連線與近期起卦行為，進行宏觀脈絡或子圖專題推演。',
    '嚴格時間基準：所有推估應期與未來 1–3 個月規劃必須嚴格以「當前現實日期」為起點往未來推算，絕對禁止寫出過去年份（例如 2026 年 12 月，接下來 1–3 個月應為 2027 年 1–3 月，絕不可誤寫成 2024 或 2025 年）！',
    '請回傳純 JSON：',
    '{',
    '  "pattern_summary": "3句話總結核心能量慣性、關聯主軸與最需注意的風險或方向",',
    '  "future_advice_md": "Markdown 報告，包含：### 一、核心能量與事件脈絡診斷、### 二、即將到來的應期與潛在困難預警、### 三、接下來 1–3 個月最可能的發展方向推演、### 四、問事盲點提醒與具體行動原則"',
    '}'
  ].join('\n')
};

function getLocalNowIsoMinute() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function parseFastTextAnalysis(rawText = '', refDateStr = '') {
  const txt = String(rawText || '').trim();
  if (!txt) {
    return {
      verdict_level: '尚未解盤',
      predicted_timing: '',
      predicted_timing_date: '',
      key_symbols: '',
      ai_summary: 'AI 回傳內容為空，請再試一次。',
      ai_full_analysis: ''
    };
  }

  // 相容 JSON 回覆（若模型仍輸出 JSON）
  if (txt.startsWith('{') || txt.includes('```json')) {
    const cleaned = txt.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    try {
      const obj = JSON.parse(cleaned);
      if (obj && typeof obj === 'object') {
        return {
          verdict_level: obj.verdict_level || '順利進取',
          predicted_timing: obj.predicted_timing || '',
          predicted_timing_date: obj.predicted_timing_date || '',
          key_symbols: obj.key_symbols || '',
          ai_summary: obj.ai_summary || '',
          ai_full_analysis: obj.ai_full_analysis || obj.raw || ''
        };
      }
    } catch {}
  }

  const lines = txt.split(/\r?\n/);
  let sepIdx = lines.findIndex((l) => /^-{3,}\s*$/.test(l.trim()));
  const headerLines = sepIdx >= 0 ? lines.slice(0, sepIdx) : lines.slice(0, 8);
  const bodyLines = sepIdx >= 0 ? lines.slice(sepIdx + 1) : lines;

  const extractField = (label) => {
    const re = new RegExp(`^\\s*\\*{0,2}${label}\\*{0,2}\\s*[:：]\\s*(.*)$`, 'i');
    for (const l of headerLines) {
      const m = l.match(re);
      if (m) return m[1].trim();
    }
    return '';
  };

  const validVerdicts = ['大吉', '順利進取', '暗藏波折', '膠著防守', '凶險避開'];
  const rawVerdict = extractField('VERDICT');
  const verdict = validVerdicts.find((v) => rawVerdict.includes(v)) || '順利進取';
  const timing = extractField('TIMING');
  const rawDate = extractField('TIMING_DATE');
  const dateMatch = rawDate.match(/\d{4}-\d{2}-\d{2}/);
  let timingDate = dateMatch ? dateMatch[0] : '';
  const refDate = String(refDateStr || '').replace('T', ' ').slice(0, 10);
  if (timingDate && /^\d{4}-\d{2}-\d{2}$/.test(refDate) && timingDate < refDate) {
    timingDate = '';
  }
  const symbols = extractField('SYMBOLS');
  const summaryHeader = extractField('SUMMARY');

  const body = (sepIdx >= 0
    ? bodyLines.join('\n')
    : bodyLines.filter((l) => !/^\s*\*{0,2}(VERDICT|TIMING|TIMING_DATE|SYMBOLS|SUMMARY)\*{0,2}\s*[:：]/i.test(l)).join('\n')
  ).trim();

  const firstBodyLine = body.split(/\r?\n/).find((l) => l.trim() && !l.trim().startsWith('#')) || body.split(/\r?\n/)[0] || '';
  const summary = summaryHeader || firstBodyLine.replace(/^#+\s*/, '').slice(0, 140) || '已完成解盤，請查看完整分析。';

  return {
    verdict_level: verdict,
    predicted_timing: timing,
    predicted_timing_date: timingDate,
    key_symbols: symbols,
    ai_summary: summary,
    ai_full_analysis: body || txt
  };
}

export function formatMantrasBlock(mantras = []) {
  const active = (mantras || []).filter((m) => m && m.text && m.enabled !== false);
  if (!active.length) return '';
  return '【個人實戰斷卦口訣庫（使用者過去驗證心法）】\n' +
    active.map((m, i) => `${i + 1}. ${m.tag ? `[${m.tag}] ` : ''}${m.text}`).join('\n');
}

export function buildUserPromptText(action, payload) {
  const mantrasText = payload.personal_mantras ? formatMantrasBlock(payload.personal_mantras) : '';
  const nowStr = getLocalNowIsoMinute();
  const nowDate = nowStr.slice(0, 10);
  const castStr = payload.divination_time ? String(payload.divination_time).replace('T', ' ') : nowStr;
  const castDate = castStr.slice(0, 10);
  const castYear = Number(castStr.slice(0, 4)) || new Date().getFullYear();

  if (action === 'parseInput') {
    if (payload.input_mode === 'IMAGE') {
      return '請辨識這張奇門遁甲盤象截圖並轉換為標準九宮 JSON。';
    }
    return `請將以下奇門盤象文字解析為標準九宮 JSON：\n${payload.raw_text || ''}`;
  }

  if (action === 'analyzeQimen') {
    return [
      `【起局公曆時間（推算未來應期之唯一基準起點）】${castStr}（西元 ${castYear} 年；所有推估應期與轉折時間必須在 ${castDate} 之後，若跨年進入 1 月請務必寫 ${castYear + 1} 年，嚴禁倒退寫成 2024 或 2025 等過去年份！）`,
      `【當前現實日期】${nowDate}`,
      `【問事分類】${payload.category || '未分類'}`,
      `【問事標題】${payload.question_title || ''}`,
      `【問事背景】${payload.question_detail || '（未填寫）'}`,
      `【四柱與局數】${payload.ganzhi_info || ''}`,
      `【值符值使】${payload.zhifu_zhishi || ''}`,
      `【九宮盤象 JSON】${typeof payload.chart_json === 'string' ? payload.chart_json : JSON.stringify(payload.chart_json || {})}`,
      payload.similar_records && payload.similar_records.length
        ? `【歷史相似案例參照】${JSON.stringify(payload.similar_records)}`
        : '',
      mantrasText
    ].filter(Boolean).join('\n\n');
  }

  if (action === 'reverseAnalyzeQimen') {
    return [
      `【原始起局公曆時間】${castStr}`,
      `【當前覆盤日期】${nowDate}`,
      `【原始起局資訊】${payload.ganzhi_info || ''}｜${payload.zhifu_zhishi || ''}`,
      `【原盤九宮】${typeof payload.chart_json === 'string' ? payload.chart_json : JSON.stringify(payload.chart_json || {})}`,
      `【當初問事】${payload.question_title || ''}\n${payload.question_detail || ''}`,
      `【過程時間軸紀錄】${JSON.stringify(payload.review_logs || [])}`,
      `【事後事件定位】${payload.event_role || ''}`,
      `【實際結果】${payload.actual_outcome || ''}`,
      `【實際應期】${payload.actual_timing || ''}`,
      `【事後心得】${payload.review_reflection || ''}`,
      `【相連後續／前因事件】${JSON.stringify(payload.linked_summary || [])}`,
      mantrasText
    ].filter(Boolean).join('\n\n');
  }

  if (action === 'suggestEdges') {
    return [
      `【目標分析範圍】${payload.target_record_id || '全部近期紀錄'}`,
      `【歷史卦象摘要清單】${JSON.stringify(payload.candidate_records_digest || [])}`
    ].join('\n\n');
  }

  if (action === 'generateTrend' || action === 'runProactiveScan') {
    return [
      `【當前現實日期（未來推演基準起點）】${nowDate}（西元 ${new Date().getFullYear()} 年，推演未來 1–3 個月請以此日期往後推算，嚴禁寫成過去年份）`,
      `【分析範圍】${payload.scope_label || '近期全部紀錄'}`,
      `【卦象與覆盤摘要】${JSON.stringify(payload.records_digest || [])}`,
      `【已知關聯脈絡】${JSON.stringify(payload.edges_digest || [])}`,
      mantrasText
    ].filter(Boolean).join('\n\n');
  }

  return JSON.stringify(payload);
}

export function getSystemPrompt(action) {
  switch (action) {
    case 'parseInput': return QimenPrompts.PARSE_SYSTEM;
    case 'analyzeQimen': return QimenPrompts.ANALYZE_SYSTEM;
    case 'reverseAnalyzeQimen': return QimenPrompts.REVERSE_REVIEW_SYSTEM;
    case 'suggestEdges': return QimenPrompts.SUGGEST_EDGES_SYSTEM;
    case 'generateTrend':
    case 'runProactiveScan': return QimenPrompts.TREND_AND_ALERT_SYSTEM;
    default: return QimenPrompts.ANALYZE_SYSTEM;
  }
}

/**
 * 專供「模式 A：一鍵複製免費專家提詞」使用
 * 可直接貼給免費版 ChatGPT / Gemini / Claude
 */
export function buildCopyablePrompt(action, payload) {
  const sys = getSystemPrompt(action);
  const user = buildUserPromptText(action, payload);
  return [
    sys,
    '---',
    '以下是本次需要你分析的資料：',
    '',
    user,
    '',
    '（提示：請直接輸出符合上述欄位的純 JSON，以便我一鍵匯入我的奇門遁甲紀錄系統。）'
  ].join('\n');
}
