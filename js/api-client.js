/**
 * api-client.js - 三軌資料層（本地 IndexedDB/快取、Supabase 多用戶雲端同步、個人 GAS 試算表）
 * - 內建公開的 Supabase Project URL 與 Publishable Key（絕不包含 secret / service_role 金鑰）
 * - 支援本地快取優先（Stale-While-Revalidate），開啟即秒讀
 */

export const DEFAULT_SUPABASE_URL = 'https://zleeqzdciqodsdxqchty.supabase.co';
export const DEFAULT_SUPABASE_KEY = 'sb_publishable_1dU4Mo87j8zEjOQ8NsvDvg_SwUOFlTB';

const STORAGE_KEY_CFG = 'qimen_app_config_v3';
const STORAGE_KEY_DATA = 'qimen_app_local_db_v3';
const STORAGE_KEY_META = 'qimen_app_meta_v3';
const IDB_NAME = 'qimen_strategy_idb_v3';
const IDB_STORE = 'kv';

export const DEFAULT_CATEGORIES = [
  '事業職場', '創業開店', '求財投資', '商務標案',
  '感情機緣', '考試證照', '健康疾厄', '差旅出行',
  '人際合作', '其他'
];

export const DEFAULT_MANTRAS = [
  { id: 'MT-DEMO-1', tag: '轉折', text: '日干擊刑配驛馬，莫死守舊框架，宜主動規劃轉向與退路。', enabled: true },
  { id: 'MT-DEMO-2', tag: '求財', text: '杜門太陰臨生門時，宜輕資產精算啟動，保留至少六個月緩衝金。', enabled: true }
];

function createDemoChart(palacesOverride = {}) {
  const base = {
    '1': { palace: 1, name: '坎一宮', dir: '正北', element: '水', tianGan: '壬', diGan: '庚', star: '天蓬', door: '休門', god: '太陰', flags: [] },
    '2': { palace: 2, name: '坤二宮', dir: '西南', element: '土', tianGan: '戊/丙', diGan: '辛/丙', star: '天芮(禽)', door: '死門', god: '騰蛇', flags: ['空亡'] },
    '3': { palace: 3, name: '震三宮', dir: '正東', element: '木', tianGan: '戊', diGan: '丁', star: '天沖', door: '傷門', god: '白虎', flags: ['日干', '擊刑'] },
    '4': { palace: 4, name: '巽四宮', dir: '東南', element: '木', tianGan: '癸', diGan: '乙', star: '天輔', door: '杜門', god: '六合', flags: ['馬星'] },
    '5': { palace: 5, name: '中五宮', dir: '中宮', element: '土', tianGan: '', diGan: '丙', star: '天禽(寄坤)', door: '', god: '', flags: [] },
    '6': { palace: 6, name: '乾六宮', dir: '西北', element: '金', tianGan: '庚', diGan: '戊', star: '天心', door: '開門', god: '值符', flags: [] },
    '7': { palace: 7, name: '兌七宮', dir: '正西', element: '金', tianGan: '丁', diGan: '癸', star: '天柱', door: '驚門', god: '九天', flags: ['時干'] },
    '8': { palace: 8, name: '艮八宮', dir: '東北', element: '土', tianGan: '乙', diGan: '壬', star: '天任', door: '生門', god: '九地', flags: [] },
    '9': { palace: 9, name: '離九宮', dir: '正南', element: '火', tianGan: '辛', diGan: '己', star: '天英', door: '景門', god: '玄武', flags: ['擊刑'] }
  };
  Object.keys(palacesOverride).forEach((k) => {
    base[k] = { ...base[k], ...palacesOverride[k] };
  });
  return { palaces: base };
}

function buildDemoSeed() {
  const now = new Date();
  const isoDay = (offset) => new Date(now.getTime() + offset * 86400000).toISOString().slice(0, 10);
  return {
    records: [
      {
        record_id: 'QM-DEMO-001',
        is_deleted: false,
        created_at: '2026-10-12T09:15:00.000Z',
        updated_at: '2026-11-20T10:00:00.000Z',
        divination_time: '2026-10-12T09:15',
        input_mode: 'AUTO',
        category: '事業職場',
        question_title: '原職位遇到瓶頸與離職評估',
        question_detail: '目前工作環境阻力大，詢問是否該繼續硬撐或離開另尋出路。',
        image_drive_url: '',
        ganzhi_info: '丙午年 戊戌月 戊子日 丁巳時｜寒露上元 陰遁六局',
        zhifu_zhishi: '天柱 / 驚門',
        chart_json: JSON.stringify(createDemoChart()),
        key_symbols: '日干落震,戊擊刑,開門,空亡,馬星',
        verdict_level: '暗藏波折',
        ai_summary: '舊體制內部消耗大，硬撐只會加重內耗；驛馬動在巽宮，這段卡關其實是推動你離開舒適圈、轉往新合作跑道的過渡期。',
        ai_full_analysis: '### ★ 白話速懂結論\n原職位阻力已達高點，短期內難有突破，但這並非壞事，盤象顯示驛馬與六合暗動，適合順勢轉向。\n\n### 五、戰略決策\n先止損整理資源，留意身邊家人或熟人帶來的合作契機。',
        predicted_timing: '2026年11月亥月驛馬引動',
        predicted_timing_date: '2026-11-15',
        user_notes: '當時以為只是單純工作不順，沒想到後面變成合夥契機。',
        status: '已結案',
        remind_frequency: 'NONE',
        next_remind_date: '',
        event_role: '階段過程與轉折鋪墊',
        actual_outcome: '正式離職後暫時待業，但空出時間開始與家人認真討論合夥創業。',
        accuracy_rating: '完全應驗',
        actual_timing: '2026年11月中旬',
        review_reflection: '回頭看，離職不是終點，而是讓我能啟動新計畫的必要轉折點。',
        ai_reverse_review: '1. **盤象印證**：日干戊落震擊刑對應職場內耗；巽宮六合逢驛馬早就暗示「離舊迎新合作」。\n2. **個人心法**：往後遇日干擊刑配驛馬，代表別死守舊框架，應主動規劃轉向。',
        graph_pos_json: JSON.stringify({ x: 140, y: 180 })
      },
      {
        record_id: 'QM-DEMO-002',
        is_deleted: false,
        created_at: '2026-11-28T14:20:00.000Z',
        updated_at: '2026-12-20T09:00:00.000Z',
        divination_time: '2026-11-28T14:20',
        input_mode: 'TEXT',
        category: '創業開店',
        question_title: '與家人討論合夥開店可行性',
        question_detail: '評估店面選址、初期資金分工與營運模式。',
        image_drive_url: '',
        ganzhi_info: '丙午年 己亥月 乙亥日 癸未時｜小雪中元 陰遁八局',
        zhifu_zhishi: '天任 / 生門',
        chart_json: JSON.stringify(createDemoChart({
          '8': { tianGan: '乙', diGan: '戊', star: '天任', door: '生門', god: '值符', flags: ['日干'] },
          '4': { tianGan: '癸', diGan: '辛', star: '天輔', door: '杜門', god: '六合', flags: ['時干'] },
          '3': { tianGan: '丁', diGan: '庚', star: '天沖', door: '開門', god: '九天', flags: ['門迫'] },
          '6': { tianGan: '丙', diGan: '壬', star: '天心', door: '休門', god: '太陰', flags: ['空亡'] }
        })),
        key_symbols: '生門,六合,天任,值符',
        verdict_level: '順利進取',
        ai_summary: '生門與值符得位，方向具長期潛力，但前期資金與分工條款務必白紙黑字寫清楚，避免後續情緒摩擦。',
        ai_full_analysis: '### ★ 白話速懂結論\n整體方向正向，生門旺相主有實質現金流機會；唯需先做好小規模試算與權責劃分。\n\n### 建議行動\n- 先簽簡易合夥備忘錄\n- 評估小坪數外帶型店面降低租金風險',
        predicted_timing: '兩週內進入選址定案',
        predicted_timing_date: isoDay(10),
        user_notes: '正在比較兩個地點的租金與人流。',
        status: '進行中',
        remind_frequency: 'WEEKLY',
        next_remind_date: isoDay(0),
        event_role: '尚未定論',
        actual_outcome: '',
        accuracy_rating: '未填寫',
        actual_timing: '',
        review_reflection: '',
        ai_reverse_review: '',
        graph_pos_json: JSON.stringify({ x: 380, y: 120 })
      },
      {
        record_id: 'QM-DEMO-003',
        is_deleted: false,
        created_at: '2026-12-18T11:00:00.000Z',
        updated_at: '2026-12-24T12:00:00.000Z',
        divination_time: '2026-12-18T11:00',
        input_mode: 'AUTO',
        category: '求財投資',
        question_title: '開店前期資金調度與現金流控管',
        question_detail: '確認保留預備金比例，避免初期裝潢超支。',
        image_drive_url: '',
        ganzhi_info: '丙午年 庚子月 乙未日 壬午時｜大雪下元 陰遁一局',
        zhifu_zhishi: '天輔 / 杜門',
        chart_json: JSON.stringify(createDemoChart({
          '4': { tianGan: '乙', diGan: '癸', star: '天輔', door: '杜門', god: '值符', flags: ['日干'] },
          '2': { tianGan: '壬', diGan: '丁', star: '天芮(禽)', door: '死門', god: '太陰', flags: ['時干', '馬星'] },
          '8': { tianGan: '戊', diGan: '辛', star: '天任', door: '生門', god: '九地', flags: ['空亡'] },
          '3': { tianGan: '庚', diGan: '丙', star: '天沖', door: '傷門', god: '白虎', flags: [] }
        })),
        key_symbols: '杜門,太陰,生門,空亡',
        verdict_level: '膠著防守',
        ai_summary: '宜採輕資產啟動，把裝潢與固定成本壓低，預留至少 6 個月週轉緩衝最穩妥。',
        ai_full_analysis: '### ★ 白話速懂結論\n杜門配太陰主低調精算、控管支出，切忌一次性重金投入。\n\n### 資金配置原則\n裝潢預算壓在總資金 30% 以內，剩餘作為營運週轉與緊急預備金。',
        predicted_timing: '預計未來 12 天完成預算定案',
        predicted_timing_date: isoDay(12),
        user_notes: '回頭也檢視了離職當時保留的財務緩衝。',
        status: '進行中',
        remind_frequency: 'BIWEEKLY',
        next_remind_date: isoDay(7),
        event_role: '尚未定論',
        actual_outcome: '',
        accuracy_rating: '未填寫',
        actual_timing: '',
        review_reflection: '',
        ai_reverse_review: '',
        graph_pos_json: JSON.stringify({ x: 380, y: 290 })
      }
    ],
    logs: [
      {
        log_id: 'LOG-DEMO-01',
        record_id: 'QM-DEMO-001',
        log_date: '2026-10-28',
        log_type: '遇到關卡',
        content: '內部溝通持續卡關，確認原環境無法施展。',
        matched_symbols: '戊擊刑'
      },
      {
        log_id: 'LOG-DEMO-02',
        record_id: 'QM-DEMO-001',
        log_date: '2026-11-18',
        log_type: '命運轉折點',
        content: '離開原職後與家人深談，正式啟動合夥開店評估。',
        matched_symbols: '馬星,六合'
      },
      {
        log_id: 'LOG-DEMO-03',
        record_id: 'QM-DEMO-002',
        log_date: '2026-12-15',
        log_type: '做法轉向',
        content: '原本看大坪數店面，評估租金壓力後改找小坪數外帶型店面。',
        matched_symbols: '生門'
      }
    ],
    edges: [
      {
        edge_id: 'EDGE-DEMO-01',
        source_record_id: 'QM-DEMO-001',
        target_record_id: 'QM-DEMO-002',
        relation_type: '觸發轉折',
        label_note: '離職促使啟動合夥開店',
        created_by: 'USER',
        status: 'CONFIRMED',
        ai_reason: ''
      },
      {
        edge_id: 'EDGE-DEMO-02',
        source_record_id: 'QM-DEMO-002',
        target_record_id: 'QM-DEMO-003',
        relation_type: '前因鋪墊',
        label_note: '開店延伸資金控管規劃',
        created_by: 'USER',
        status: 'CONFIRMED',
        ai_reason: ''
      },
      {
        edge_id: 'EDGE-DEMO-03',
        source_record_id: 'QM-DEMO-003',
        target_record_id: 'QM-DEMO-001',
        relation_type: '因果回扣',
        label_note: '財務控管呼應離職緩衝',
        created_by: 'AI_SUGGESTED',
        status: 'SUGGESTED',
        ai_reason: '兩筆卦象皆涉及風險緩衝與空亡訊號，顯示前期資金控管直接承接職涯轉換期之安全網。'
      }
    ],
    reports: [
      {
        report_id: 'TR-DEMO-01',
        report_type: 'PROACTIVE_ALERT',
        generated_at: now.toISOString(),
        scope_label: 'AI 主動預警與方向推演（示範報告）',
        record_ids: 'QM-DEMO-001,QM-DEMO-002,QM-DEMO-003',
        record_count: 3,
        pattern_summary: '你正處於「舊跑道收尾 ➔ 輕資產創業籌備」的關鍵過渡期，未來 30 天核心重點在於壓低初期固定成本與明確合夥分工。',
        future_advice_md: '### 一、近期能量與事件脈絡\n從職涯卡關轉向合夥開店，整體呈現「破舊立新」軌跡。\n\n### 二、即將到來的應期與困難預警\n- **合夥開店可行性應期**：易因租金或裝潢報價出現反覆拉扯，建議提前準備兩套備案。\n\n### 三、行動建議\n採小步試錯、保留 6 個月以上生活與營運預備金。',
        is_read: false
      }
    ],
    settings: {
      ai_model: 'gemini-2.5-flash',
      alert_email: '',
      alert_enabled: 'TRUE',
      personal_mantras: DEFAULT_MANTRAS,
      mantras_enabled: true,
      custom_categories: []
    },
    sheetUrl: ''
  };
}

// ---------- IndexedDB 輕量封裝（失敗時自動退回 localStorage） ----------
function openIdb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('No IndexedDB'));
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  try {
    const db = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbSet(key, val) {
  try {
    const db = await openIdb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

let supabaseInstance = null;
let supabaseUser = null;
let supabaseProfile = null;

function ensureSupabase() {
  if (supabaseInstance) return supabaseInstance;
  if (typeof window === 'undefined' || !window.supabase || !window.supabase.createClient) {
    return null;
  }
  const cfg = ApiClient.getConfig();
  const url = cfg.supabaseUrl || DEFAULT_SUPABASE_URL;
  const key = cfg.supabaseKey || DEFAULT_SUPABASE_KEY;
  supabaseInstance = window.supabase.createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });
  return supabaseInstance;
}

function normalizeRecordFromSb(row) {
  return {
    ...row,
    chart_json: typeof row.chart_json === 'string' ? row.chart_json : JSON.stringify(row.chart_json || {}),
    graph_pos_json: row.graph_pos_json
      ? (typeof row.graph_pos_json === 'string' ? row.graph_pos_json : JSON.stringify(row.graph_pos_json))
      : ''
  };
}

function safeParseJson(v, fallback = null) {
  if (v === null || v === undefined || v === '') return fallback;
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch { return fallback; }
}

export const ApiClient = {
  getConfig() {
    const defaults = {
      storageMode: 'local', // 'local' | 'supabase' | 'gas'
      aiMode: 'COPY',       // 'COPY' | 'BYOK' | 'VIP'
      byokProvider: 'gemini', // 'gemini' | 'openai'
      geminiKey: '',
      geminiModel: 'gemini-2.5-flash',
      openaiBaseUrl: 'https://api.openai.com/v1',
      openaiKey: '',
      openaiModel: 'gpt-4o-mini',
      supabaseUrl: DEFAULT_SUPABASE_URL,
      supabaseKey: DEFAULT_SUPABASE_KEY,
      gasUrl: '',
      token: '',
      useGasAi: false
    };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_CFG) || '{}');
      return { ...defaults, ...saved };
    } catch {
      return defaults;
    }
  },

  saveConfig(partial) {
    const next = { ...this.getConfig(), ...partial };
    localStorage.setItem(STORAGE_KEY_CFG, JSON.stringify(next));
    return next;
  },

  getMeta() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY_META) || '{}'); } catch { return {}; }
  },

  saveMeta(partial) {
    const next = { ...this.getMeta(), ...partial };
    localStorage.setItem(STORAGE_KEY_META, JSON.stringify(next));
    return next;
  },

  getStorageMode() {
    const cfg = this.getConfig();
    if (cfg.storageMode === 'gas' && cfg.gasUrl && cfg.token) return 'gas';
    if (cfg.storageMode === 'supabase' && supabaseUser) return 'supabase';
    return 'local';
  },

  getSupabaseClient() {
    return ensureSupabase();
  },

  getCurrentUser() {
    return supabaseUser;
  },

  getProfile() {
    return supabaseProfile;
  },

  async initAuth(onChange) {
    const sb = ensureSupabase();
    if (!sb) return null;
    try {
      const { data: { session } } = await sb.auth.getSession();
      supabaseUser = session?.user || null;
      if (supabaseUser) {
        await this.refreshProfile();
        // 如果已登入 Supabase 且目前不是強制在 GAS，自動啟用雲端同步
        const cfg = this.getConfig();
        if (cfg.storageMode !== 'gas') {
          this.saveConfig({ storageMode: 'supabase' });
        }
      }
      sb.auth.onAuthStateChange(async (_event, nextSession) => {
        supabaseUser = nextSession?.user || null;
        if (supabaseUser) {
          await this.refreshProfile();
          const cfg = this.getConfig();
          if (cfg.storageMode !== 'gas') this.saveConfig({ storageMode: 'supabase' });
        } else {
          supabaseProfile = null;
          if (this.getConfig().storageMode === 'supabase') this.saveConfig({ storageMode: 'local' });
        }
        if (typeof onChange === 'function') onChange(supabaseUser, supabaseProfile);
      });
      return session;
    } catch {
      return null;
    }
  },

  async getSupabaseSession() {
    const sb = ensureSupabase();
    if (!sb) return null;
    const { data: { session } } = await sb.auth.getSession();
    return session;
  },

  async refreshProfile() {
    const sb = ensureSupabase();
    if (!sb || !supabaseUser) return null;
    const { data, error } = await sb.from('profiles').select('*').eq('id', supabaseUser.id).maybeSingle();
    if (!error && data) {
      supabaseProfile = data;
    }
    return supabaseProfile;
  },

  async signUpEmail(email, password, displayName = '') {
    const sb = ensureSupabase();
    if (!sb) throw new Error('Supabase 尚未載入，請確認網路連線。');
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: { data: { full_name: displayName || email.split('@')[0] } }
    });
    if (error) throw error;
    return data;
  },

  async signInEmail(email, password) {
    const sb = ensureSupabase();
    if (!sb) throw new Error('Supabase 尚未載入，請確認網路連線。');
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    supabaseUser = data.user;
    await this.refreshProfile();
    this.saveConfig({ storageMode: 'supabase' });
    return data;
  },

  async checkAuthProviders() {
    const cfg = this.getConfig();
    const url = (cfg.supabaseUrl || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
    const key = cfg.supabaseKey || DEFAULT_SUPABASE_KEY;
    try {
      const res = await fetch(`${url}/auth/v1/settings`, {
        headers: { apikey: key }
      });
      if (!res.ok) return { google: null, email: true };
      const data = await res.json();
      return {
        google: Boolean(data?.external?.google),
        email: data?.external?.email !== false
      };
    } catch {
      return { google: null, email: true };
    }
  },

  async signInWithGoogle() {
    const sb = ensureSupabase();
    if (!sb) throw new Error('Supabase 尚未載入，請確認網路連線。');
    const providers = await this.checkAuthProviders();
    if (providers.google === false) {
      const err = new Error('Google 一鍵登入尚未於 Supabase 後台開通（需填入 Google Cloud OAuth 憑證），請先改用下方 Email 登入或免費註冊。');
      err.code = 'GOOGLE_NOT_ENABLED';
      throw err;
    }
    const redirectTo = window.location.origin + window.location.pathname;
    const { data, error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo }
    });
    if (error) throw error;
    return data;
  },

  async signOut() {
    const sb = ensureSupabase();
    if (sb) await sb.auth.signOut();
    supabaseUser = null;
    supabaseProfile = null;
    if (this.getConfig().storageMode === 'supabase') {
      this.saveConfig({ storageMode: 'local' });
    }
  },

  async redeemVipCode(code) {
    const sb = ensureSupabase();
    if (!sb || !supabaseUser) throw new Error('請先登入會員帳號再兌換序號。');
    const { data, error } = await sb.rpc('redeem_vip_code', { p_code: String(code || '').trim() });
    if (error) throw new Error(error.message || '序號兌換失敗');
    await this.refreshProfile();
    return data;
  },

  // ---------- 本地資料庫 / SWR 快取 ----------
  getLocalDbSync() {
    const raw = localStorage.getItem(STORAGE_KEY_DATA);
    if (!raw) {
      const seed = buildDemoSeed();
      localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(seed));
      idbSet(STORAGE_KEY_DATA, seed);
      return structuredClone(seed);
    }
    try {
      const parsed = JSON.parse(raw);
      return {
        records: parsed.records || [],
        logs: parsed.logs || [],
        edges: parsed.edges || [],
        reports: parsed.reports || [],
        settings: { ...buildDemoSeed().settings, ...(parsed.settings || {}) },
        sheetUrl: parsed.sheetUrl || ''
      };
    } catch {
      return buildDemoSeed();
    }
  },

  async getLocalDbAsync() {
    const fromIdb = await idbGet(STORAGE_KEY_DATA);
    if (fromIdb && Array.isArray(fromIdb.records)) return fromIdb;
    return this.getLocalDbSync();
  },

  saveLocalDb(db) {
    const clean = {
      records: db.records || [],
      logs: db.logs || [],
      edges: db.edges || [],
      reports: db.reports || [],
      settings: db.settings || {},
      sheetUrl: db.sheetUrl || ''
    };
    try { localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(clean)); } catch {}
    idbSet(STORAGE_KEY_DATA, clean);
  },

  resetDemoData() {
    const seed = buildDemoSeed();
    this.saveLocalDb(seed);
    return seed;
  },

  clearLocalRecords() {
    const db = this.getLocalDbSync();
    const next = { ...db, records: [], logs: [], edges: [], reports: [] };
    this.saveLocalDb(next);
    return next;
  },

  // ---------- 手機掃碼配對 GAS ----------
  encodeGasPairUrl(gasUrl, token) {
    const json = JSON.stringify({ gasUrl, token });
    const b64 = btoa(unescape(encodeURIComponent(json)));
    return `${window.location.origin}${window.location.pathname}#pair=${encodeURIComponent(b64)}`;
  },

  consumePairHash() {
    const hash = window.location.hash || '';
    if (!hash.startsWith('#pair=')) return null;
    try {
      const b64 = decodeURIComponent(hash.slice(6));
      const parsed = JSON.parse(decodeURIComponent(escape(atob(b64))));
      if (parsed && parsed.gasUrl && parsed.token) {
        this.saveConfig({
          storageMode: 'gas',
          gasUrl: String(parsed.gasUrl).trim(),
          token: String(parsed.token).trim()
        });
        history.replaceState(null, '', window.location.pathname + window.location.search);
        return parsed;
      }
    } catch {}
    return null;
  },

  // ---------- 統一請求入口 ----------
  async gasRequest(action, payload = {}) {
    const cfg = this.getConfig();
    if (!cfg.gasUrl || !cfg.token) throw new Error('尚未設定 GAS Web App 網址或 APP_TOKEN');
    const res = await fetch(cfg.gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token: cfg.token, action, payload })
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.message || 'GAS API 呼叫失敗');
    return data;
  },

  async request(action, payload = {}) {
    const mode = this.getStorageMode();
    if (mode === 'gas') {
      const res = await this.gasRequest(action, payload);
      if (action === 'getAllData') this.saveLocalDb(res);
      return res;
    }
    if (mode === 'supabase') {
      return this.handleSupabase(action, payload);
    }
    return this.handleLocal(action, payload);
  },

  // ---------- Supabase 多用戶雲端實作 ----------
  async handleSupabase(action, payload) {
    const sb = ensureSupabase();
    if (!sb || !supabaseUser) throw new Error('請先登入 Supabase 會員帳號');
    const uid = supabaseUser.id;
    const now = new Date().toISOString();

    if (action === 'ping') {
      const { count } = await sb.from('records').select('*', { count: 'exact', head: true }).eq('is_deleted', false);
      return { ok: true, sheetName: `Supabase 雲端帳號（${supabaseUser.email}）`, totalRecords: count || 0 };
    }

    if (action === 'getAllData') {
      const [recRes, logRes, edgeRes, repRes, profRes] = await Promise.all([
        sb.from('records').select('*').eq('is_deleted', false).order('created_at', { ascending: false }),
        sb.from('review_logs').select('*').order('created_at', { ascending: true }),
        sb.from('record_edges').select('*').neq('status', 'DISMISSED').order('created_at', { ascending: true }),
        sb.from('trend_reports').select('*').order('generated_at', { ascending: false }),
        sb.from('profiles').select('*').eq('id', uid).maybeSingle()
      ]);
      if (recRes.error) throw recRes.error;
      if (profRes.data) supabaseProfile = profRes.data;
      const out = {
        ok: true,
        records: (recRes.data || []).map(normalizeRecordFromSb),
        logs: logRes.data || [],
        edges: edgeRes.data || [],
        reports: repRes.data || [],
        settings: {
          personal_mantras: DEFAULT_MANTRAS,
          mantras_enabled: true,
          custom_categories: [],
          ...(profRes.data?.settings_json || {})
        },
        profile: supabaseProfile,
        sheetUrl: ''
      };
      this.saveLocalDb(out); // 更新本地快取供 SWR 秒開
      return out;
    }

    if (action === 'createRecord') {
      const recordId = payload.record_id || `QM-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-4)}`;
      const row = {
        user_id: uid,
        record_id: recordId,
        is_deleted: false,
        divination_time: payload.divination_time || now.slice(0, 16),
        input_mode: payload.input_mode || 'AUTO',
        category: payload.category || '其他',
        question_title: payload.question_title || '未命名問事',
        question_detail: payload.question_detail || '',
        image_drive_url: payload.image_drive_url || '',
        ganzhi_info: payload.ganzhi_info || '',
        zhifu_zhishi: payload.zhifu_zhishi || '',
        chart_json: safeParseJson(payload.chart_json, {}),
        key_symbols: payload.key_symbols || '',
        verdict_level: payload.verdict_level || '',
        ai_summary: payload.ai_summary || '',
        ai_full_analysis: payload.ai_full_analysis || '',
        predicted_timing: payload.predicted_timing || '',
        predicted_timing_date: payload.predicted_timing_date || '',
        user_notes: payload.user_notes || '',
        status: payload.status || '進行中',
        remind_frequency: payload.remind_frequency || 'WEEKLY',
        next_remind_date: payload.next_remind_date || '',
        event_role: payload.event_role || '尚未定論',
        actual_outcome: payload.actual_outcome || '',
        accuracy_rating: payload.accuracy_rating || '未填寫',
        actual_timing: payload.actual_timing || '',
        review_reflection: payload.review_reflection || '',
        ai_reverse_review: payload.ai_reverse_review || '',
        graph_pos_json: safeParseJson(payload.graph_pos_json, null),
        updated_at: now
      };
      const { data, error } = await sb.from('records').insert(row).select().single();
      if (error) throw error;
      return { ok: true, record_id: recordId, record: normalizeRecordFromSb(data) };
    }

    if (action === 'updateRecord') {
      if (!payload.record_id) throw new Error('缺少 record_id');
      const allowed = [
        'divination_time', 'category', 'question_title', 'question_detail', 'image_drive_url',
        'ganzhi_info', 'zhifu_zhishi', 'chart_json', 'key_symbols', 'verdict_level',
        'ai_summary', 'ai_full_analysis', 'predicted_timing', 'predicted_timing_date',
        'user_notes', 'status', 'remind_frequency', 'next_remind_date', 'event_role',
        'actual_outcome', 'accuracy_rating', 'actual_timing', 'review_reflection',
        'ai_reverse_review', 'graph_pos_json', 'is_deleted'
      ];
      const patch = { updated_at: now };
      allowed.forEach((k) => {
        if (payload[k] !== undefined) {
          if (k === 'chart_json') patch[k] = safeParseJson(payload[k], {});
          else if (k === 'graph_pos_json') patch[k] = safeParseJson(payload[k], null);
          else patch[k] = payload[k];
        }
      });
      if (patch.status === '已結案') patch.next_remind_date = '';
      const { error } = await sb.from('records').update(patch).eq('record_id', payload.record_id).eq('user_id', uid);
      if (error) throw error;
      return { ok: true, record_id: payload.record_id };
    }

    if (action === 'deleteRecord') {
      const { error } = await sb.from('records').update({ is_deleted: true, updated_at: now })
        .eq('record_id', payload.record_id).eq('user_id', uid);
      if (error) throw error;
      return { ok: true, record_id: payload.record_id };
    }

    if (action === 'addReviewLog') {
      const logId = `LOG-${Date.now().toString().slice(-8)}`;
      const row = {
        user_id: uid,
        log_id: logId,
        record_id: payload.record_id,
        log_date: payload.log_date || now.slice(0, 10),
        log_type: payload.log_type || '進度推進',
        content: payload.content || '',
        matched_symbols: payload.matched_symbols || ''
      };
      const { data, error } = await sb.from('review_logs').insert(row).select().single();
      if (error) throw error;
      if (payload.update_status || payload.next_remind_date !== undefined) {
        const patch = { updated_at: now };
        if (payload.update_status) patch.status = payload.update_status;
        if (payload.next_remind_date !== undefined) patch.next_remind_date = payload.next_remind_date;
        if (patch.status === '已結案') patch.next_remind_date = '';
        await sb.from('records').update(patch).eq('record_id', payload.record_id).eq('user_id', uid);
      }
      return { ok: true, log_id: logId, log: data };
    }

    if (action === 'upsertEdge') {
      const edgeId = payload.edge_id || `EDGE-${Date.now().toString().slice(-7)}-${Math.floor(Math.random() * 90 + 10)}`;
      if (payload.edge_id) {
        const patch = {};
        ['relation_type', 'label_note', 'status', 'ai_reason'].forEach((k) => {
          if (payload[k] !== undefined) patch[k] = payload[k];
        });
        const { error } = await sb.from('record_edges').update(patch).eq('edge_id', edgeId).eq('user_id', uid);
        if (error) throw error;
        return { ok: true, edge_id: edgeId };
      }
      const row = {
        user_id: uid,
        edge_id: edgeId,
        source_record_id: payload.source_record_id,
        target_record_id: payload.target_record_id,
        relation_type: payload.relation_type || '前因鋪墊',
        label_note: payload.label_note || '',
        created_by: payload.created_by || 'USER',
        status: payload.status || 'CONFIRMED',
        ai_reason: payload.ai_reason || ''
      };
      const { data, error } = await sb.from('record_edges').insert(row).select().single();
      if (error) throw error;
      return { ok: true, edge_id: edgeId, edge: data };
    }

    if (action === 'deleteEdge') {
      const { error } = await sb.from('record_edges').delete().eq('edge_id', payload.edge_id).eq('user_id', uid);
      if (error) throw error;
      return { ok: true };
    }

    if (action === 'saveNodePositions') {
      const list = payload.positions || [];
      await Promise.all(list.map((p) =>
        sb.from('records')
          .update({ graph_pos_json: { x: Math.round(p.x), y: Math.round(p.y) }, updated_at: now })
          .eq('record_id', p.record_id)
          .eq('user_id', uid)
      ));
      return { ok: true, count: list.length };
    }

    if (action === 'saveTrendReport') {
      const reportId = payload.report_id || `TR-${Date.now().toString().slice(-8)}`;
      const row = {
        user_id: uid,
        report_id: reportId,
        report_type: payload.report_type || 'MANUAL_TREND',
        scope_label: payload.scope_label || '趨勢推演報告',
        record_ids: payload.record_ids || '',
        record_count: payload.record_count || 0,
        pattern_summary: payload.pattern_summary || '',
        future_advice_md: payload.future_advice_md || '',
        is_read: false
      };
      const { data, error } = await sb.from('trend_reports').insert(row).select().single();
      if (error) throw error;
      return { ok: true, report: data };
    }

    if (action === 'markReportRead') {
      const { error } = await sb.from('trend_reports')
        .update({ is_read: payload.is_read !== false })
        .eq('report_id', payload.report_id).eq('user_id', uid);
      if (error) throw error;
      return { ok: true };
    }

    if (action === 'updateSettings') {
      const curSettings = { ...(supabaseProfile?.settings_json || {}) };
      const merged = { ...curSettings, ...payload };
      const { data, error } = await sb.from('profiles')
        .update({ settings_json: merged, updated_at: now })
        .eq('id', uid).select().single();
      if (error) throw error;
      supabaseProfile = data;
      return { ok: true, settings: merged };
    }

    return { ok: true };
  },

  async importLocalToSupabase(localData) {
    const sb = ensureSupabase();
    if (!sb || !supabaseUser) throw new Error('請先登入會員帳號');
    const uid = supabaseUser.id;
    let recCount = 0;

    for (const r of (localData.records || [])) {
      const row = {
        user_id: uid,
        record_id: r.record_id,
        is_deleted: Boolean(r.is_deleted),
        divination_time: r.divination_time || '',
        input_mode: r.input_mode || 'AUTO',
        category: r.category || '其他',
        question_title: r.question_title || '',
        question_detail: r.question_detail || '',
        image_drive_url: r.image_drive_url || '',
        ganzhi_info: r.ganzhi_info || '',
        zhifu_zhishi: r.zhifu_zhishi || '',
        chart_json: safeParseJson(r.chart_json, {}),
        key_symbols: r.key_symbols || '',
        verdict_level: r.verdict_level || '',
        ai_summary: r.ai_summary || '',
        ai_full_analysis: r.ai_full_analysis || '',
        predicted_timing: r.predicted_timing || '',
        predicted_timing_date: r.predicted_timing_date || '',
        user_notes: r.user_notes || '',
        status: r.status || '進行中',
        remind_frequency: r.remind_frequency || 'WEEKLY',
        next_remind_date: r.next_remind_date || '',
        event_role: r.event_role || '尚未定論',
        actual_outcome: r.actual_outcome || '',
        accuracy_rating: r.accuracy_rating || '未填寫',
        actual_timing: r.actual_timing || '',
        review_reflection: r.review_reflection || '',
        ai_reverse_review: r.ai_reverse_review || '',
        graph_pos_json: safeParseJson(r.graph_pos_json, null)
      };
      const { error } = await sb.from('records').upsert(row, { onConflict: 'user_id,record_id' });
      if (!error) recCount++;
    }

    for (const l of (localData.logs || [])) {
      await sb.from('review_logs').upsert({
        user_id: uid,
        log_id: l.log_id,
        record_id: l.record_id,
        log_date: l.log_date || '',
        log_type: l.log_type || '進度推進',
        content: l.content || '',
        matched_symbols: l.matched_symbols || ''
      }, { onConflict: 'user_id,log_id' });
    }

    for (const e of (localData.edges || [])) {
      await sb.from('record_edges').upsert({
        user_id: uid,
        edge_id: e.edge_id,
        source_record_id: e.source_record_id,
        target_record_id: e.target_record_id,
        relation_type: e.relation_type || '前因鋪墊',
        label_note: e.label_note || '',
        created_by: e.created_by || 'USER',
        status: e.status || 'CONFIRMED',
        ai_reason: e.ai_reason || ''
      }, { onConflict: 'user_id,edge_id' });
    }

    for (const rep of (localData.reports || [])) {
      await sb.from('trend_reports').upsert({
        user_id: uid,
        report_id: rep.report_id,
        report_type: rep.report_type || 'MANUAL_TREND',
        scope_label: rep.scope_label || '',
        record_ids: rep.record_ids || '',
        record_count: rep.record_count || 0,
        pattern_summary: rep.pattern_summary || '',
        future_advice_md: rep.future_advice_md || '',
        is_read: Boolean(rep.is_read)
      }, { onConflict: 'user_id,report_id' });
    }

    return { ok: true, importedRecords: recCount };
  },

  // ---------- 本地模式實作 ----------
  async handleLocal(action, payload) {
    const db = this.getLocalDbSync();
    const now = new Date().toISOString();

    if (action === 'ping') {
      return { ok: true, sheetName: '本地離線資料庫（IndexedDB）', totalRecords: db.records.length };
    }
    if (action === 'getAllData') {
      return { ok: true, ...db };
    }
    if (action === 'createRecord') {
      const id = payload.record_id || `QM-LOC-${Date.now().toString().slice(-6)}`;
      const rec = {
        record_id: id, is_deleted: false, created_at: now, updated_at: now,
        status: '進行中', remind_frequency: 'WEEKLY', event_role: '尚未定論',
        accuracy_rating: '未填寫', actual_timing: '', user_notes: '', image_drive_url: '',
        graph_pos_json: '',
        ...payload
      };
      db.records.unshift(rec);
      this.saveLocalDb(db);
      return { ok: true, record_id: id, record: rec };
    }
    if (action === 'updateRecord') {
      const idx = db.records.findIndex((r) => r.record_id === payload.record_id);
      if (idx !== -1) {
        db.records[idx] = { ...db.records[idx], ...payload, updated_at: now };
        if (payload.status === '已結案') db.records[idx].next_remind_date = '';
        this.saveLocalDb(db);
      }
      return { ok: true, record_id: payload.record_id };
    }
    if (action === 'deleteRecord') {
      db.records = db.records.filter((r) => r.record_id !== payload.record_id);
      db.logs = db.logs.filter((l) => l.record_id !== payload.record_id);
      db.edges = db.edges.filter((e) => e.source_record_id !== payload.record_id && e.target_record_id !== payload.record_id);
      this.saveLocalDb(db);
      return { ok: true };
    }
    if (action === 'addReviewLog') {
      const log = {
        log_id: `LOG-${Date.now().toString().slice(-6)}`,
        log_date: payload.log_date || now.slice(0, 10),
        created_at: now,
        ...payload
      };
      db.logs.push(log);
      if (payload.update_status || payload.next_remind_date !== undefined) {
        const r = db.records.find((x) => x.record_id === payload.record_id);
        if (r) {
          if (payload.update_status) r.status = payload.update_status;
          if (payload.next_remind_date !== undefined) r.next_remind_date = payload.next_remind_date;
          if (r.status === '已結案') r.next_remind_date = '';
        }
      }
      this.saveLocalDb(db);
      return { ok: true, log };
    }
    if (action === 'upsertEdge') {
      const idx = db.edges.findIndex((e) => e.edge_id === payload.edge_id);
      if (idx !== -1) {
        if (payload.status === 'DISMISSED') db.edges.splice(idx, 1);
        else db.edges[idx] = { ...db.edges[idx], ...payload };
      } else {
        db.edges.push({
          edge_id: payload.edge_id || `EDGE-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`,
          created_by: 'USER',
          status: 'CONFIRMED',
          ai_reason: '',
          created_at: now,
          ...payload
        });
      }
      this.saveLocalDb(db);
      return { ok: true };
    }
    if (action === 'deleteEdge') {
      db.edges = db.edges.filter((e) => e.edge_id !== payload.edge_id);
      this.saveLocalDb(db);
      return { ok: true };
    }
    if (action === 'saveNodePositions') {
      (payload.positions || []).forEach((p) => {
        const r = db.records.find((x) => x.record_id === p.record_id);
        if (r) r.graph_pos_json = JSON.stringify({ x: Math.round(p.x), y: Math.round(p.y) });
      });
      this.saveLocalDb(db);
      return { ok: true };
    }
    if (action === 'saveTrendReport') {
      const rep = {
        report_id: `TR-${Date.now().toString().slice(-6)}`,
        report_type: payload.report_type || 'MANUAL_TREND',
        generated_at: now,
        scope_label: payload.scope_label || '趨勢推演',
        record_ids: payload.record_ids || '',
        record_count: payload.record_count || 0,
        pattern_summary: payload.pattern_summary || '',
        future_advice_md: payload.future_advice_md || '',
        is_read: false
      };
      db.reports.unshift(rep);
      this.saveLocalDb(db);
      return { ok: true, report: rep };
    }
    if (action === 'markReportRead') {
      const rep = db.reports.find((x) => x.report_id === payload.report_id);
      if (rep) { rep.is_read = payload.is_read !== false; this.saveLocalDb(db); }
      return { ok: true };
    }
    if (action === 'updateSettings') {
      db.settings = { ...(db.settings || {}), ...payload };
      this.saveLocalDb(db);
      return { ok: true, settings: db.settings };
    }
    return { ok: true };
  },

  async importBackupJson(jsonObj) {
    if (!jsonObj || !Array.isArray(jsonObj.records)) {
      throw new Error('備份檔格式不正確（缺少 records 陣列）');
    }
    const mode = this.getStorageMode();
    if (mode === 'supabase') {
      return this.importLocalToSupabase(jsonObj);
    }
    const db = this.getLocalDbSync();
    const merged = {
      records: jsonObj.records || [],
      logs: jsonObj.logs || [],
      edges: jsonObj.edges || [],
      reports: jsonObj.reports || [],
      settings: { ...db.settings, ...(jsonObj.settings || {}) },
      sheetUrl: db.sheetUrl || ''
    };
    this.saveLocalDb(merged);
    return { ok: true, importedRecords: merged.records.length };
  }
};
