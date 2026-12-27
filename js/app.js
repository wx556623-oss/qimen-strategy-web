import { castQimenFromDate, PALACE_META } from './qimen-engine.js';
import { ApiClient, DEFAULT_CATEGORIES, DEFAULT_MANTRAS } from './api-client.js';
import { AiEngine } from './ai-engine.js';
import { downloadRecordIcs } from './ics-export.js';
import { VoiceInput } from './voice-input.js';

const LUOSHU_ORDER = [4, 9, 2, 3, 5, 7, 8, 1, 6];
const ALL_FLAGS = ['日干', '時干', '空亡', '馬星', '擊刑', '入墓', '門迫'];
const CAT_COLORS = {
  '事業職場': '#3b82f6', '創業開店': '#f59e0b', '求財投資': '#10b981', '商務標案': '#6366f1',
  '感情機緣': '#ec4899', '考試證照': '#8b5cf6', '健康疾厄': '#ef4444', '差旅出行': '#06b6d4',
  '人際合作': '#14b8a6', '其他': '#64748b'
};

const TAB_HEADINGS = {
  cast: ['起局與實戰解盤', '時家奇門・轉盤拆補法｜支援自動起局、文字解析、截圖辨識與九宮人工校驗'],
  history: ['追蹤與覆盤紀錄', '全生命週期追蹤時間軸、原盤九宮回顯、相連事件跳轉與 AI 事後反推'],
  graph: ['宏觀卦象關聯圖譜', '支援多對多與循環回扣連線、手動排版儲存、AI 關聯推薦與子圖專題推演'],
  stats: ['個人實證統計矩陣', '即時前端運算 KPI、分類與符號分布、轉折比例與符號交叉勝率表'],
  trend: ['推演・主動預警・個人口訣', '即時風險與盲點雷達、AI 趨勢報告與個人斷卦口訣庫管理']
};

const state = {
  records: [],
  logs: [],
  edges: [],
  reports: [],
  settings: {
    personal_mantras: DEFAULT_MANTRAS,
    mantras_enabled: true,
    custom_categories: []
  },
  activeTab: 'cast',
  inputMode: 'AUTO',
  currentChart: null,
  chartManuallyEdited: false,
  currentImageBase64: '',
  currentImageMime: 'image/jpeg',
  currentImageUrl: '',
  lastCreatedRecord: null,
  lastPendingRecordId: null,
  lastPendingAiPayload: null,
  lastPendingCompletedStage: 0,
  lastPendingPartialData: null,
  activeRecordId: null,
  editingPalace: null,
  extractedMantraCandidate: '',
  historyFilter: 'ALL',
  linkMode: false,
  linkSourceId: null,
  selectMode: false,
  selectedNodeIds: new Set(),
  pendingEdge: null,
  pendingEdgeRel: '前因鋪墊',
  pendingCopyContext: null,
  deferredInstallPrompt: null,
  cy: null,
  charts: {},
  draftAiMode: 'COPY',
  draftStorageMode: 'local',
  confirmResolver: null,
  lastPairUrl: ''
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function esc(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderMd(md = '') {
  const txt = String(md || '');
  if (window.marked && typeof window.marked.parse === 'function') {
    return window.marked.parse(txt);
  }
  return esc(txt).replace(/\n/g, '<br/>');
}

function todayStr() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDaysStr(days) {
  const d = new Date(Date.now() + days * 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toast(message, type = 'info', duration = 3200) {
  const box = $('#toast-container');
  const styles = {
    info: 'bg-slate-800/95 border-slate-600 text-slate-100',
    success: 'bg-emerald-950/95 border-emerald-500/60 text-emerald-100',
    warn: 'bg-amber-950/95 border-amber-500/60 text-amber-100',
    error: 'bg-rose-950/95 border-rose-500/60 text-rose-100'
  };
  const el = document.createElement('div');
  el.className = `toast-item border rounded-xl px-3.5 py-2.5 text-xs shadow-xl backdrop-blur flex items-start justify-between gap-2 ${styles[type] || styles.info}`;
  el.innerHTML = `<span class="leading-relaxed">${esc(message)}</span><button class="text-slate-400 hover:text-white leading-none">&times;</button>`;
  el.querySelector('button').onclick = () => el.remove();
  box.appendChild(el);
  if (duration > 0) setTimeout(() => el.remove(), duration);
}

function customConfirm({ title = '確認操作', message = '確定要執行此動作嗎？', okText = '確認' }) {
  return new Promise((resolve) => {
    state.confirmResolver = resolve;
    $('#confirm-title').textContent = title;
    $('#confirm-message').textContent = message;
    $('#btn-confirm-ok').textContent = okText;
    $('#modal-confirm').classList.remove('hidden');
  });
}

function closeModal(id) {
  const el = $(`#${id}`);
  if (el) el.classList.add('hidden');
}

function openModal(id) {
  const el = $(`#${id}`);
  if (el) el.classList.remove('hidden');
}

function getAllCategories() {
  const custom = Array.isArray(state.settings.custom_categories) ? state.settings.custom_categories : [];
  return Array.from(new Set([...DEFAULT_CATEGORIES, ...custom.filter(Boolean)]));
}

function populateCategorySelects() {
  const cats = getAllCategories();
  const qCat = $('#q-category');
  const prevQ = qCat.value;
  qCat.innerHTML = cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  if (cats.includes(prevQ)) qCat.value = prevQ;

  const gCat = $('#graph-cat-filter');
  const prevG = gCat.value || 'ALL';
  gCat.innerHTML = `<option value="ALL">全部分類</option>` +
    cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  gCat.value = prevG === 'ALL' || cats.includes(prevG) ? prevG : 'ALL';

  const customList = $('#custom-cats-list');
  const custom = Array.isArray(state.settings.custom_categories) ? state.settings.custom_categories : [];
  customList.innerHTML = custom.length
    ? custom.map((c, idx) => `
      <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
        ${esc(c)} <button data-del-cat="${idx}" class="hover:text-white">&times;</button>
      </span>`).join('')
    : `<span class="text-slate-500">尚未新增自訂分類</span>`;
  $$('[data-del-cat]').forEach((btn) => {
    btn.onclick = async () => {
      const next = custom.filter((_, i) => i !== Number(btn.dataset.delCat));
      state.settings.custom_categories = next;
      await ApiClient.request('updateSettings', { custom_categories: next });
      populateCategorySelects();
      toast('已移除自訂分類', 'info');
    };
  });
}

function updateStatusUI() {
  const mode = ApiClient.getStorageMode();
  const user = ApiClient.getCurrentUser();
  const profile = ApiClient.getProfile();
  const ai = AiEngine.getActiveModeLabel();

  const sideTier = $('#side-tier-badge');
  const sideMode = $('#side-mode-label');
  const sideCredits = $('#side-credits-label');
  const sideAi = $('#side-ai-label');
  const mobBadge = $('#mode-badge');
  const castChip = $('#cast-ai-chip');
  const mobAuthBtn = $('#btn-open-auth');

  sideAi.textContent = ai.full;
  castChip.textContent = ai.short;

  if (mode === 'gas') {
    sideTier.textContent = 'GAS';
    sideTier.className = 'text-[10px] px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-300 font-semibold';
    sideMode.textContent = '個人 Google 試算表';
    sideCredits.textContent = '已綁定 GAS 雲端同步';
    mobBadge.textContent = `GAS 試算表・${ai.short}`;
    mobBadge.className = 'text-[10px] text-amber-300 truncate';
    mobAuthBtn.textContent = '會員';
  } else if (mode === 'supabase' && user) {
    const tier = profile?.tier || 'FREE';
    const credits = profile?.ai_credits ?? 0;
    sideTier.textContent = tier;
    sideTier.className = tier === 'VIP'
      ? 'text-[10px] px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-bold'
      : 'text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-300 font-semibold';
    sideMode.textContent = user.email || '已登入雲端帳號';
    sideCredits.textContent = `官方 AI 點數：${credits} 次`;
    mobBadge.textContent = `雲端(${tier})・${credits}點・${ai.short}`;
    mobBadge.className = 'text-[10px] text-emerald-400 truncate';
    mobAuthBtn.textContent = `${tier} ${credits}點`;
  } else {
    sideTier.textContent = '本機';
    sideTier.className = 'text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold';
    sideMode.textContent = '免登入本地模式';
    sideCredits.textContent = '點擊登入雲端同步／領 VIP';
    mobBadge.textContent = `本機離線・${ai.short}`;
    mobBadge.className = 'text-[10px] text-amber-400 truncate';
    mobAuthBtn.textContent = '登入';
  }

  // Update Auth modal views
  if (user) {
    $('#auth-guest-view').classList.add('hidden');
    $('#auth-user-view').classList.remove('hidden');
    $('#user-display-email').textContent = user.email || '';
    $('#user-tier-pill').textContent = profile?.tier || 'FREE';
    $('#user-credits-num').textContent = profile?.ai_credits ?? 0;
    $('#user-vip-expiry').textContent = profile?.vip_expires_at
      ? `到期：${String(profile.vip_expires_at).slice(0, 10)}`
      : '免費方案';
  } else {
    $('#auth-guest-view').classList.remove('hidden');
    $('#auth-user-view').classList.add('hidden');
  }

  // Drive save checkbox only in GAS mode
  $('#save-drive-wrap').classList.toggle('hidden', mode !== 'gas');

  // Backup reminder check (local mode)
  const meta = ApiClient.getMeta();
  const lastBackup = meta.lastBackupAt;
  const pill = $('#backup-reminder-pill');
  const txt = $('#last-backup-text');
  if (lastBackup) {
    const days = Math.floor((Date.now() - new Date(lastBackup).getTime()) / 86400000);
    txt.textContent = `上次備份：${lastBackup.slice(0, 10)}（${days} 天前）`;
    if (mode === 'local' && days >= 7) {
      pill.textContent = `已 ${days} 天未備份・點此備份`;
      pill.classList.remove('hidden');
    } else {
      pill.classList.add('hidden');
    }
  } else {
    txt.textContent = '尚未匯出備份';
    if (mode === 'local' && state.records.length >= 4) {
      pill.textContent = '尚未備份資料・點此匯出';
      pill.classList.remove('hidden');
    } else {
      pill.classList.add('hidden');
    }
  }
}

function initDefaults() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  $('#cast-datetime').value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  $('#q-remind-date').value = addDaysStr(7);
  populateCategorySelects();
}

function applyDataToState(res) {
  state.records = Array.isArray(res.records) ? res.records : [];
  state.logs = Array.isArray(res.logs) ? res.logs : [];
  state.edges = Array.isArray(res.edges) ? res.edges : [];
  state.reports = Array.isArray(res.reports) ? res.reports : [];
  if (res.settings && typeof res.settings === 'object') {
    state.settings = {
      personal_mantras: Array.isArray(res.settings.personal_mantras) ? res.settings.personal_mantras : DEFAULT_MANTRAS,
      mantras_enabled: res.settings.mantras_enabled !== false,
      custom_categories: Array.isArray(res.settings.custom_categories) ? res.settings.custom_categories : []
    };
  }
  populateCategorySelects();
  renderAlertBanner();
  renderHistory();
  renderProactiveRadar();
  renderMantras();
  renderTrendReports();
  updateStatusUI();
  if (state.activeTab === 'graph') renderGraph();
  if (state.activeTab === 'stats') renderStats();
}

/**
 * Stale-While-Revalidate 資料載入：先秒讀本地快取，背景與雲端同步
 */
async function loadAllData({ showToast = false } = {}) {
  const syncPill = $('#sync-status-pill');
  const mode = ApiClient.getStorageMode();
  if (mode === 'local') {
    const localDb = ApiClient.getLocalDbSync();
    applyDataToState(localDb);
    syncPill.textContent = '本機快取';
    if (showToast) toast('已重新讀取本機資料', 'info', 1800);
    return;
  }
  if (!state.records.length) {
    const cached = await ApiClient.getLocalDbAsync();
    if (cached) applyDataToState(cached);
  }
  syncPill.textContent = '同步中...';
  try {
    const fresh = await ApiClient.request('getAllData');
    applyDataToState(fresh);
    syncPill.textContent = `已同步 ${new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })}`;
    if (showToast) toast('雲端資料同步完成', 'success', 2000);
  } catch (err) {
    syncPill.textContent = '離線快取';
    toast(`雲端同步暫時失敗（已顯示本地快取）：${err.message}`, 'warn', 4500);
  }
}

function switchTab(tabName) {
  state.activeTab = tabName;
  $$('.tab-panel').forEach((el) => el.classList.add('hidden'));
  $(`#tab-${tabName}`).classList.remove('hidden');
  $$('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  const [h, sub] = TAB_HEADINGS[tabName] || ['', ''];
  $('#page-heading').textContent = h;
  $('#page-subheading').textContent = sub;
  if (tabName === 'graph') renderGraph();
  if (tabName === 'stats') renderStats();
  if (tabName === 'trend') {
    renderProactiveRadar();
    renderMantras();
    renderTrendReports();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- 即時主動巡檢 ----------
function computeProactiveRadar() {
  const today = todayStr();
  const in14 = addDaysStr(14);
  const ago30 = new Date(Date.now() - 30 * 86400000).toISOString();

  const due = state.records.filter((r) => r.status === '進行中' && r.next_remind_date && r.next_remind_date <= today);
  const upcoming = state.records.filter((r) => r.status === '進行中' && r.predicted_timing_date && r.predicted_timing_date >= today && r.predicted_timing_date <= in14);
  const recent30 = state.records.filter((r) => (r.created_at || '') >= ago30 || (r.divination_time || '') >= ago30.slice(0, 10));
  const catCounts = {};
  recent30.forEach((r) => { catCounts[r.category] = (catCounts[r.category] || 0) + 1; });
  const blindSpots = Object.entries(catCounts).filter(([, c]) => c >= 3).map(([cat, count]) => ({ cat, count }));
  const unreadAlerts = state.reports.filter((rep) => !rep.is_read && rep.report_type === 'PROACTIVE_ALERT');

  return { due, upcoming, blindSpots, unreadAlerts };
}

function renderAlertBanner() {
  const { due, upcoming, blindSpots, unreadAlerts } = computeProactiveRadar();
  const badge = $('#side-due-badge');
  const mobDue = $('#mob-due-dot');
  const sideAlert = $('#side-alert-dot');
  const mobAlert = $('#mob-alert-dot');

  badge.textContent = String(due.length);
  badge.classList.toggle('hidden', due.length === 0);
  mobDue.classList.toggle('hidden', due.length === 0);
  sideAlert.classList.toggle('hidden', unreadAlerts.length === 0 && upcoming.length === 0 && blindSpots.length === 0);
  mobAlert.classList.toggle('hidden', unreadAlerts.length === 0 && upcoming.length === 0 && blindSpots.length === 0);

  const box = $('#alert-banner');
  if (!due.length && !upcoming.length && !unreadAlerts.length && !blindSpots.length) {
    box.classList.add('hidden');
    return;
  }

  const parts = [];
  if (due.length) parts.push(`<span class="font-bold text-rose-300">到期追蹤 ${due.length} 筆</span>`);
  if (upcoming.length) parts.push(`<span class="font-bold text-amber-300">14天內應期逼近 ${upcoming.length} 筆</span>`);
  if (blindSpots.length) parts.push(`<span class="font-bold text-indigo-300">高頻盲點：${blindSpots.map((b) => `${esc(b.cat)}(${b.count}次)`).join('、')}</span>`);
  if (unreadAlerts.length) parts.push(`<span class="text-amber-100">未讀預警：${esc((unreadAlerts[0].pattern_summary || '').slice(0, 42))}...</span>`);

  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="bg-amber-500/10 border border-amber-500/35 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-amber-100">${parts.join('<span class="text-slate-600">｜</span>')}</div>
      <button id="btn-banner-jump" class="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold shrink-0">查看詳情</button>
    </div>
  `;
  $('#btn-banner-jump').onclick = () => switchTab(due.length ? 'history' : 'trend');
}

function renderProactiveRadar() {
  const { due, upcoming, blindSpots } = computeProactiveRadar();
  const grid = $('#proactive-radar-grid');
  grid.innerHTML = `
    <div class="bg-slate-950/80 border border-rose-500/25 rounded-xl p-3 space-y-2">
      <div class="flex items-center justify-between text-xs">
        <span class="font-bold text-rose-300">到期追蹤案件</span>
        <span class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold">${due.length}</span>
      </div>
      ${due.length ? due.slice(0, 4).map((r) => `
        <div class="flex items-center justify-between gap-2 text-[11px]">
          <button data-radar-open="${esc(r.record_id)}" class="text-slate-200 hover:text-amber-300 truncate text-left">${esc(r.question_title)}</button>
          <button data-radar-ics="${esc(r.record_id)}" class="text-amber-300 shrink-0 hover:underline">.ics</button>
        </div>`).join('') : '<p class="text-[11px] text-slate-500">目前無到期未追蹤案件</p>'}
    </div>
    <div class="bg-slate-950/80 border border-amber-500/25 rounded-xl p-3 space-y-2">
      <div class="flex items-center justify-between text-xs">
        <span class="font-bold text-amber-300">14 天內逼近應期</span>
        <span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">${upcoming.length}</span>
      </div>
      ${upcoming.length ? upcoming.slice(0, 4).map((r) => `
        <div class="flex items-center justify-between gap-2 text-[11px]">
          <button data-radar-open="${esc(r.record_id)}" class="text-slate-200 hover:text-amber-300 truncate text-left">${esc(r.question_title)}</button>
          <span class="text-amber-400 shrink-0">${esc(r.predicted_timing_date)}</span>
        </div>`).join('') : '<p class="text-[11px] text-slate-500">未來 14 天暫無預估應期</p>'}
    </div>
    <div class="bg-slate-950/80 border border-indigo-500/25 rounded-xl p-3 space-y-2">
      <div class="flex items-center justify-between text-xs">
        <span class="font-bold text-indigo-300">30 天反覆問事盲點</span>
        <span class="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-bold">${blindSpots.length}</span>
      </div>
      ${blindSpots.length ? blindSpots.map((b) => `
        <div class="text-[11px] text-slate-200">
          <strong class="text-indigo-300">${esc(b.cat)}</strong> 近 30 天已問 ${b.count} 次 — 建議檢視是否陷入舊思維內耗。
        </div>`).join('') : '<p class="text-[11px] text-slate-500">近期各主題問事頻率健康均衡</p>'}
    </div>
  `;
  $$('[data-radar-open]').forEach((el) => el.onclick = () => openRecordDetail(el.dataset.radarOpen));
  $$('[data-radar-ics]').forEach((el) => el.onclick = () => {
    const r = state.records.find((x) => x.record_id === el.dataset.radarIcs);
    if (r) {
      downloadRecordIcs({ record: r, dateStr: r.next_remind_date || r.predicted_timing_date, label: '追蹤提醒' });
      toast('已下載行事曆提醒檔（.ics）', 'success');
    }
  });
}

// ---------- 九宮格渲染與人工校驗編輯器 ----------
function renderNinePalaces(chartData, targetSelector = '#qimen-grid', { editable = true, compact = false } = {}) {
  const grid = $(targetSelector);
  if (!grid) return;
  if (!chartData || !chartData.palaces || !Object.keys(chartData.palaces).length) {
    grid.innerHTML = `<div class="col-span-3 text-center py-6 text-xs text-slate-500 bg-slate-950/50 rounded-xl border border-dashed border-slate-800">尚未建立九宮盤象資料</div>`;
    return;
  }
  if (targetSelector === '#qimen-grid') {
    $('#chart-ganzhi-bar').textContent = chartData.ganzhi_info || '未填寫四柱干支';
    $('#chart-zhifu-bar').textContent = chartData.zhifu_zhishi ? `值符／值使：${chartData.zhifu_zhishi}` : '';
  }

  grid.innerHTML = LUOSHU_ORDER.map((p) => {
    const cell = chartData.palaces[String(p)] || { name: PALACE_META[p]?.name || `第${p}宮`, flags: [] };
    if (p === 5) {
      return `
        <div ${editable ? `data-edit-palace="5"` : ''} class="palace-cell palace-center ${editable ? 'editable' : ''} ${compact ? 'palace-compact' : ''} items-center justify-center text-center">
          <div class="text-[10px] text-slate-400">${esc(cell.name || '中五宮')}</div>
          <div class="text-sm font-bold text-amber-300 mt-1">地：${esc(cell.diGan || '')}</div>
          <div class="text-[10px] text-slate-500 mt-0.5">中五寄坤二</div>
        </div>`;
    }
    const flagsHtml = (cell.flags || []).map((f) => {
      const cls = ['空亡', '擊刑', '門迫', '入墓'].includes(f)
        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30';
      return `<span class="flag-badge ${cls}">${esc(f)}</span>`;
    }).join('');
    return `
      <div ${editable ? `data-edit-palace="${p}"` : ''} class="palace-cell ${editable ? 'editable' : ''} ${compact ? 'palace-compact' : ''}">
        <div class="flex justify-between items-center text-[10px] gap-1">
          <span class="text-slate-400 truncate">${esc(cell.name || PALACE_META[p]?.name || '')}</span>
          <span class="text-indigo-300 font-semibold shrink-0">${esc(cell.god || '')}</span>
        </div>
        <div class="${compact ? 'my-1' : 'my-1.5'} flex justify-between items-center gap-1">
          <div class="min-w-0">
            <div class="${compact ? 'text-[11px]' : 'text-xs'} font-bold text-slate-100 truncate">${esc(cell.star || '')}</div>
            <div class="${compact ? 'text-[11px]' : 'text-xs'} font-semibold text-emerald-300 truncate">${esc(cell.door || '')}</div>
          </div>
          <div class="text-right font-mono shrink-0">
            <div class="${compact ? 'text-xs' : 'text-sm'} font-bold text-amber-300 leading-tight">${esc(cell.tianGan || '')}</div>
            <div class="${compact ? 'text-[10px]' : 'text-xs'} text-slate-400 leading-tight">${esc(cell.diGan || '')}</div>
          </div>
        </div>
        <div class="flex flex-wrap gap-1 min-h-[14px]">${flagsHtml}</div>
      </div>`;
  }).join('');

  if (editable) {
    grid.querySelectorAll('[data-edit-palace]').forEach((el) => {
      el.onclick = () => openPalaceEditor(el.dataset.editPalace);
    });
  }
}

function openPalaceEditor(pStr) {
  if (!state.currentChart || !state.currentChart.palaces) return;
  state.editingPalace = String(pStr);
  const cell = state.currentChart.palaces[state.editingPalace] || {
    name: PALACE_META[Number(pStr)]?.name || `第${pStr}宮`,
    tianGan: '', diGan: '', star: '', door: '', god: '', flags: []
  };
  $('#pe-title').textContent = `微調宮位：${cell.name || `第${pStr}宮`}`;
  $('#pe-tiangan').value = cell.tianGan || '';
  $('#pe-digan').value = cell.diGan || '';
  $('#pe-star').value = cell.star || '';
  $('#pe-door').value = cell.door || '';
  $('#pe-god').value = cell.god || '';
  const selected = new Set(cell.flags || []);
  $('#pe-flags').innerHTML = ALL_FLAGS.map((f) => `
    <label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 cursor-pointer text-xs">
      <input type="checkbox" value="${f}" ${selected.has(f) ? 'checked' : ''} class="pe-flag-chk accent-amber-500" />
      <span>${f}</span>
    </label>
  `).join('');
  openModal('modal-palace-edit');
}

function savePalaceEditor() {
  if (!state.currentChart || !state.editingPalace) return;
  const flags = $$('.pe-flag-chk:checked').map((el) => el.value);
  const prev = state.currentChart.palaces[state.editingPalace] || {};
  state.currentChart.palaces[state.editingPalace] = {
    ...prev,
    palace: Number(state.editingPalace),
    name: prev.name || PALACE_META[Number(state.editingPalace)]?.name,
    tianGan: $('#pe-tiangan').value.trim(),
    diGan: $('#pe-digan').value.trim(),
    star: $('#pe-star').value,
    door: $('#pe-door').value,
    god: $('#pe-god').value,
    flags
  };
  renderNinePalaces(state.currentChart, '#qimen-grid', { editable: true });
  state.chartManuallyEdited = true;
  closeModal('modal-palace-edit');
  toast('已更新宮位盤象校驗', 'success', 1800);
}

function runAutoCast() {
  const dtVal = $('#cast-datetime').value;
  const dateObj = dtVal ? new Date(dtVal) : new Date();
  if (Number.isNaN(dateObj.getTime())) return;
  try {
    state.currentChart = castQimenFromDate(dateObj);
    state.chartManuallyEdited = false;
    renderNinePalaces(state.currentChart, '#qimen-grid', { editable: true });
  } catch (err) {
    toast('自動起局錯誤：' + err.message, 'error');
  }
}

function getActiveMantrasForAi() {
  if (state.settings.mantras_enabled === false) return [];
  return (state.settings.personal_mantras || []).filter((m) => m && m.text && m.enabled !== false);
}

function findSimilarRecords(category, keySymbolsStr) {
  const syms = new Set((keySymbolsStr || '').split(',').map((s) => s.trim()).filter(Boolean));
  return state.records
    .filter((r) => r.actual_outcome)
    .map((r) => {
      let score = r.category === category ? 40 : 0;
      const rSyms = (r.key_symbols || '').split(',').map((s) => s.trim()).filter(Boolean);
      const overlap = rSyms.filter((s) => syms.has(s)).length;
      score += Math.min(60, overlap * 20);
      return { r, score };
    })
    .filter((x) => x.score >= 40)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => ({
      title: x.r.question_title,
      category: x.r.category,
      verdict: x.r.verdict_level,
      event_role: x.r.event_role,
      actual_outcome: x.r.actual_outcome
    }));
}

// ---------- Mode A Copy-Prompt Workbench ----------
function openCopyWorkbench(action, payload, onApply) {
  const promptText = AiEngine.getPromptForCopy(action, payload);
  state.pendingCopyContext = { action, payload, onApply };
  $('#ai-copy-prompt-box').value = promptText;
  $('#ai-paste-reply-box').value = '';
  openModal('modal-ai-copy');
}

// ---------- 截圖上傳與壓縮 ----------
async function handleImageSelected(file) {
  if (!file) return;
  $('#image-preview-wrap').classList.remove('hidden');
  $('#image-status').textContent = '圖片壓縮中...';
  try {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    state.currentImageBase64 = dataUrl.split(',')[1];
    state.currentImageMime = 'image/jpeg';
    $('#image-preview').src = dataUrl;
    $('#image-status').textContent = `已壓縮為 ${canvas.width}×${canvas.height}px，點擊「開始辨識九宮」進行 AI 辨識。`;
  } catch (err) {
    $('#image-status').textContent = '圖片讀取失敗：' + err.message;
  }
}

async function runParseInput(mode, { forceCopy = false } = {}) {
  const payload = mode === 'IMAGE'
    ? {
        input_mode: 'IMAGE',
        image_base64: state.currentImageBase64,
        mime_type: state.currentImageMime,
        save_to_drive: Boolean($('#chk-save-drive').checked && ApiClient.getStorageMode() === 'gas')
      }
    : { input_mode: 'TEXT', raw_text: $('#raw-chart-text').value.trim() };

  if (mode === 'TEXT' && !payload.raw_text) return toast('請先貼上盤象文字', 'warn');
  if (mode === 'IMAGE' && !payload.image_base64) return toast('請先選擇排盤截圖', 'warn');

  const applyParsed = (parsed) => {
    const chartObj = typeof parsed.chart_json === 'string'
      ? JSON.parse(parsed.chart_json || '{}')
      : (parsed.chart_json || {});
    state.currentChart = {
      ganzhi_info: parsed.ganzhi_info || '',
      zhifu_zhishi: parsed.zhifu_zhishi || '',
      palaces: chartObj.palaces || {},
      key_symbols: ''
    };
    if (parsed.image_drive_url) state.currentImageUrl = parsed.image_drive_url;
    renderNinePalaces(state.currentChart, '#qimen-grid', { editable: true });
    $('#image-status').textContent = '解析完成！請點選九宮格核對微調無誤後再進行解盤。';
    toast('盤象解析完成，可直接點擊九宮格校驗微調', 'success');
  };

  if (forceCopy) {
    openCopyWorkbench('parseInput', payload, applyParsed);
    return;
  }

  try {
    toast('正在解析盤象結構...', 'info', 2500);
    const res = await AiEngine.execute('parseInput', payload);
    if (res.needsCopyModal) {
      openCopyWorkbench('parseInput', payload, applyParsed);
      return;
    }
    applyParsed(res.data || res);
    if (res.remaining_credits !== undefined) {
      await ApiClient.refreshProfile();
      updateStatusUI();
    }
  } catch (err) {
    toast('解析失敗：' + err.message, 'error', 4500);
  }
}

function showCastProgress({ stage, desc, elapsedSec = 0, percent = 18 }) {
  const box = $('#cast-progress-box');
  if (!box) return;
  box.classList.remove('hidden');
  $('#cast-progress-stage').textContent = stage;
  if (desc) $('#cast-progress-desc').textContent = desc;
  $('#cast-progress-elapsed').textContent = `${elapsedSec}s`;
  $('#cast-progress-bar').style.width = `${Math.max(8, Math.min(96, percent))}%`;
}

function hideCastProgress() {
  const box = $('#cast-progress-box');
  if (box) box.classList.add('hidden');
}

function normalizeAiAnalyzeResult(rawRes) {
  if (!rawRes || typeof rawRes !== 'object') {
    return {
      verdict_level: '尚未解盤',
      ai_summary: 'AI 回傳內容為空，請再試一次。',
      ai_full_analysis: '',
      predicted_timing: '',
      predicted_timing_date: '',
      key_symbols: ''
    };
  }
  const fullAnalysis = rawRes.ai_full_analysis || rawRes.raw || '';
  const summary = rawRes.ai_summary
    || (fullAnalysis ? String(fullAnalysis).replace(/^#+\s*/gm, '').slice(0, 140) : '已完成解盤，請查看完整分析。');
  return {
    ...rawRes,
    verdict_level: rawRes.verdict_level || '順利進取',
    ai_summary: summary,
    ai_full_analysis: fullAnalysis,
    predicted_timing: rawRes.predicted_timing || '',
    predicted_timing_date: rawRes.predicted_timing_date || '',
    key_symbols: rawRes.key_symbols || ''
  };
}

// ---------- 儲存與解盤流程 ----------
async function saveCastRecord({ aiRes = null, isQuickDraft = false }) {
  if (!state.currentChart || (state.inputMode === 'AUTO' && !state.chartManuallyEdited)) runAutoCast();
  const normalizedAi = aiRes ? normalizeAiAnalyzeResult(aiRes) : null;
  const title = isQuickDraft
    ? `快速鎖盤草稿 (${new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })})`
    : ($('#q-title').value.trim() || '未命名問事');

  const recPayload = {
    divination_time: $('#cast-datetime').value || new Date().toISOString().slice(0, 16),
    input_mode: isQuickDraft ? 'QUICK_DRAFT' : state.inputMode,
    category: $('#q-category').value,
    question_title: title,
    question_detail: $('#q-detail').value.trim(),
    user_notes: $('#q-notes').value.trim(),
    image_drive_url: state.currentImageUrl,
    ganzhi_info: state.currentChart.ganzhi_info || '',
    zhifu_zhishi: state.currentChart.zhifu_zhishi || '',
    chart_json: JSON.stringify({ palaces: state.currentChart.palaces || {} }),
    key_symbols: (normalizedAi?.key_symbols) || state.currentChart.key_symbols || '',
    verdict_level: normalizedAi?.verdict_level || '尚未解盤',
    ai_summary: normalizedAi?.ai_summary || '',
    ai_full_analysis: normalizedAi?.ai_full_analysis || '',
    predicted_timing: normalizedAi?.predicted_timing || '',
    predicted_timing_date: normalizedAi?.predicted_timing_date || '',
    remind_frequency: $('#q-remind-freq').value,
    next_remind_date: $('#q-remind-freq').value === 'NONE' ? '' : $('#q-remind-date').value
  };

  const created = await ApiClient.request('createRecord', recPayload);
  const savedRec = created.record || { ...recPayload, record_id: created.record_id };
  state.lastCreatedRecord = savedRec;

  // 立即置頂加入目前列表，確保歷史紀錄即時出現
  if (savedRec.record_id) {
    state.records = [savedRec, ...state.records.filter((r) => r.record_id !== savedRec.record_id)];
    renderHistory();
    renderAlertBanner();
  }

  if (normalizedAi) {
    $('#cast-result-box').classList.remove('hidden');
    $('#res-verdict').textContent = normalizedAi.verdict_level || '';
    $('#res-summary').textContent = normalizedAi.ai_summary || '';
    $('#res-timing').textContent = normalizedAi.predicted_timing ? `推估應期：${normalizedAi.predicted_timing}` : '';
    $('#res-full').innerHTML = renderMd(normalizedAi.ai_full_analysis || '');
    $('#btn-res-ics').classList.toggle('hidden', !recPayload.next_remind_date && !recPayload.predicted_timing_date);
    $('#cast-result-box').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    toast('已完成 AI 實戰解盤，並自動寫入歷史紀錄！', 'success', 4000);
  } else {
    toast('已存檔！可至「追蹤與覆盤」補寫細節或進度', 'success');
  }
  await loadAllData();
}

function updateStagePills(currentStage = 0, completedUpTo = 0) {
  [1, 2, 3].forEach((n) => {
    const el = $(`#stage-pill-${n}`);
    if (!el) return;
    if (n <= completedUpTo) {
      el.className = 'px-2 py-1 rounded-lg border border-emerald-500/50 bg-emerald-500/15 text-emerald-300 text-center truncate font-semibold';
      el.textContent = n === 1 ? '✓ ① 戰局速斷' : n === 2 ? '✓ ② 宮位剖析' : '✓ ③ 應期與行動';
    } else if (n === currentStage) {
      el.className = 'px-2 py-1 rounded-lg border border-amber-400 bg-amber-500/20 text-amber-200 text-center truncate font-bold';
      el.textContent = n === 1 ? '⏳ ① 戰局速斷' : n === 2 ? '⏳ ② 宮位剖析' : '⏳ ③ 應期與行動';
    } else {
      el.className = 'px-2 py-1 rounded-lg border border-slate-700 bg-slate-950 text-slate-400 text-center truncate';
      el.textContent = n === 1 ? '① 戰局速斷' : n === 2 ? '② 宮位剖析' : '③ 應期與行動';
    }
  });
}

function showCastError(message, { completedStage = 0 } = {}) {
  const box = $('#cast-error-box');
  if (!box) return;
  box.classList.remove('hidden');
  $('#cast-error-msg').textContent = message || 'AI 暫時無法回應，請點擊重試或改用免費提詞。';
  const retryBtn = $('#btn-retry-pending-ai');
  if (retryBtn) {
    retryBtn.textContent = completedStage > 0
      ? `續跑第 ${completedStage + 1} 段（不重複扣點）`
      : '立即重試 AI 解盤';
  }
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function hideCastError() {
  const box = $('#cast-error-box');
  if (box) box.classList.add('hidden');
}

function renderCastResultBox(normalizedAi, recPayload, pendingNote = '') {
  $('#cast-result-box').classList.remove('hidden');
  $('#res-verdict').textContent = normalizedAi.verdict_level || '';
  $('#res-summary').textContent = normalizedAi.ai_summary || '';
  $('#res-timing').textContent = normalizedAi.predicted_timing ? `推估應期：${normalizedAi.predicted_timing}` : '';
  const bodyHtml = normalizedAi.ai_full_analysis ? renderMd(normalizedAi.ai_full_analysis) : '';
  const pendingHtml = pendingNote
    ? `<div class="mt-3 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2"><span class="inline-block w-3.5 h-3.5 rounded-full border-2 border-amber-500/30 border-t-amber-300 animate-spin shrink-0"></span><span>${esc(pendingNote)}</span></div>`
    : '';
  $('#res-full').innerHTML = bodyHtml + pendingHtml;
  $('#btn-res-ics').classList.toggle('hidden', !recPayload.next_remind_date && !recPayload.predicted_timing_date);
}

async function handleAnalyzeAndSave({ withAi = true, isQuickDraft = false, forceCopy = false, retryRecordId = null, startFromStage = 1, existingData = {} } = {}) {
  if (!state.currentChart || (state.inputMode === 'AUTO' && !state.chartManuallyEdited)) runAutoCast();
  const title = isQuickDraft
    ? `快速鎖盤草稿 (${new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })})`
    : ($('#q-title').value.trim() || '未命名問事');
  const category = $('#q-category').value;
  const detail = $('#q-detail').value.trim();

  if (!withAi) {
    try {
      await saveCastRecord({ aiRes: null, isQuickDraft });
    } catch (err) {
      toast('存檔失敗：' + err.message, 'error');
    }
    return;
  }

  const aiPayload = retryRecordId && state.lastPendingAiPayload
    ? state.lastPendingAiPayload
    : {
        category,
        question_title: title,
        question_detail: detail,
        ganzhi_info: state.currentChart.ganzhi_info || '',
        zhifu_zhishi: state.currentChart.zhifu_zhishi || '',
        chart_json: JSON.stringify({ palaces: state.currentChart.palaces || {} }),
        key_symbols: state.currentChart.key_symbols || '',
        similar_records: findSimilarRecords(category, state.currentChart.key_symbols),
        personal_mantras: getActiveMantrasForAi()
      };

  if (forceCopy) {
    openCopyWorkbench('analyzeQimen', aiPayload, (parsed) => saveCastRecord({ aiRes: parsed, isQuickDraft }));
    return;
  }

  const btn = $('#btn-analyze-save');
  btn.disabled = true;
  const orig = btn.textContent;
  const startedAt = Date.now();
  if (startFromStage === 1) $('#cast-result-box').classList.add('hidden');
  hideCastError();
  updateStagePills(startFromStage, startFromStage - 1);
  showCastProgress({
    stage: `準備啟動第 ${startFromStage}/3 段...`,
    desc: '先將盤面安全存入歷史紀錄，每完成一段立刻顯示並同步（3 段合計只扣 1 點）',
    elapsedSec: 0,
    percent: startFromStage === 1 ? 10 : startFromStage === 2 ? 42 : 74
  });
  $('#cast-progress-box')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

  const baseRecPayload = {
    divination_time: $('#cast-datetime').value || new Date().toISOString().slice(0, 16),
    input_mode: isQuickDraft ? 'QUICK_DRAFT' : state.inputMode,
    category,
    question_title: title,
    question_detail: detail,
    user_notes: $('#q-notes').value.trim(),
    image_drive_url: state.currentImageUrl,
    ganzhi_info: state.currentChart.ganzhi_info || '',
    zhifu_zhishi: state.currentChart.zhifu_zhishi || '',
    chart_json: JSON.stringify({ palaces: state.currentChart.palaces || {} }),
    key_symbols: state.currentChart.key_symbols || '',
    verdict_level: existingData.verdict_level || 'AI 解盤中...',
    ai_summary: existingData.ai_summary || '',
    ai_full_analysis: existingData.ai_full_analysis || '',
    predicted_timing: existingData.predicted_timing || '',
    predicted_timing_date: existingData.predicted_timing_date || '',
    remind_frequency: $('#q-remind-freq').value,
    next_remind_date: $('#q-remind-freq').value === 'NONE' ? '' : $('#q-remind-date').value
  };

  let targetRecordId = retryRecordId || null;
  try {
    if (!targetRecordId) {
      const created = await ApiClient.request('createRecord', baseRecPayload);
      targetRecordId = created.record_id || created.record?.record_id;
      const savedDraft = created.record || { ...baseRecPayload, record_id: targetRecordId };
      state.lastCreatedRecord = savedDraft;
      if (targetRecordId) {
        state.records = [savedDraft, ...state.records.filter((r) => r.record_id !== targetRecordId)];
        renderHistory();
        renderAlertBanner();
      }
    } else if (startFromStage === 1) {
      await ApiClient.request('updateRecord', { record_id: targetRecordId, verdict_level: 'AI 解盤中...' });
    }
    state.lastPendingRecordId = targetRecordId;
    state.lastPendingAiPayload = aiPayload;
  } catch (saveErr) {
    hideCastProgress();
    btn.disabled = false;
    btn.textContent = orig;
    toast('建立紀錄失敗：' + saveErr.message, 'error', 5000);
    return;
  }

  let activeStage = startFromStage;
  const stageLabels = {
    1: '第 1/3 段：戰局速斷與白話結論',
    2: '第 2/3 段：用神定位與宮位剖析',
    3: '第 3/3 段：應期細節與行動建議'
  };
  btn.textContent = `執行第 ${activeStage}/3 段（0s）...`;
  const tickTimer = setInterval(() => {
    const sec = Math.floor((Date.now() - startedAt) / 1000);
    btn.textContent = `第 ${activeStage}/3 段推演中（${sec}s）...`;
    const basePct = activeStage === 1 ? 15 : activeStage === 2 ? 48 : 78;
    showCastProgress({
      stage: stageLabels[activeStage] || 'AI 組裝中...',
      desc: '完成後立刻拼接至下方結果卡並存入歷史紀錄（3 段合計只扣 1 點）',
      elapsedSec: sec,
      percent: Math.min(basePct + 20, basePct + sec * 1.4)
    });
  }, 1000);

  try {
    const res = await AiEngine.executeStagedAnalyze(aiPayload, {
      startFromStage,
      existingData,
      onStageStart: (s) => {
        activeStage = s;
        updateStagePills(s, s - 1);
      },
      onStageComplete: async (s, partial) => {
        updateStagePills(s < 3 ? s + 1 : 0, s);
        state.lastPendingCompletedStage = s;
        state.lastPendingPartialData = partial;

        // 即時渲染至結果卡片
        const pendingNote = s === 1
          ? '第 1 段已完成！正在組裝第 2 段：用神與宮位剖析...'
          : s === 2
            ? '第 2 段已完成！正在組裝第 3 段：應期與行動建議...'
            : '';
        renderCastResultBox(partial, baseRecPayload, pendingNote);

        // 即時寫入資料庫，確保每段都不遺失
        await ApiClient.request('updateRecord', {
          record_id: targetRecordId,
          verdict_level: partial.verdict_level || '順利進取',
          ai_summary: partial.ai_summary || '',
          ai_full_analysis: partial.ai_full_analysis || '',
          predicted_timing: partial.predicted_timing || '',
          predicted_timing_date: partial.predicted_timing_date || '',
          key_symbols: partial.key_symbols || baseRecPayload.key_symbols
        });
        state.lastCreatedRecord = { ...baseRecPayload, ...partial, record_id: targetRecordId };
        state.records = [
          state.lastCreatedRecord,
          ...state.records.filter((r) => r.record_id !== targetRecordId)
        ];
        renderHistory();
      }
    });

    if (res.needsCopyModal) {
      hideCastProgress();
      await ApiClient.request('updateRecord', { record_id: targetRecordId, verdict_level: '尚未解盤' }).catch(() => {});
      openCopyWorkbench('analyzeQimen', aiPayload, async (parsed) => {
        const normalized = normalizeAiAnalyzeResult(parsed);
        await ApiClient.request('updateRecord', {
          record_id: targetRecordId,
          verdict_level: normalized.verdict_level,
          ai_summary: normalized.ai_summary,
          ai_full_analysis: normalized.ai_full_analysis,
          predicted_timing: normalized.predicted_timing,
          predicted_timing_date: normalized.predicted_timing_date,
          key_symbols: normalized.key_symbols || baseRecPayload.key_symbols
        });
        renderCastResultBox(normalized, baseRecPayload);
        state.lastPendingRecordId = null;
        state.lastPendingCompletedStage = 0;
        state.lastPendingPartialData = null;
        await loadAllData();
        toast('已套用免費提詞回覆並更新至歷史紀錄！', 'success');
      });
      return;
    }

    // GAS 單次代理相容分支
    if (res.mode === 'GAS') {
      const normalized = normalizeAiAnalyzeResult(res.data);
      await ApiClient.request('updateRecord', {
        record_id: targetRecordId,
        verdict_level: normalized.verdict_level,
        ai_summary: normalized.ai_summary,
        ai_full_analysis: normalized.ai_full_analysis,
        predicted_timing: normalized.predicted_timing,
        predicted_timing_date: normalized.predicted_timing_date,
        key_symbols: normalized.key_symbols || baseRecPayload.key_symbols
      });
      renderCastResultBox(normalized, baseRecPayload);
    }

    state.lastPendingRecordId = null;
    state.lastPendingCompletedStage = 0;
    state.lastPendingPartialData = null;
    hideCastError();
    toast('3 段式 AI 實戰解盤已全數組裝完成並存檔！', 'success', 4200);
    await loadAllData();
    if (res.remaining_credits !== undefined) {
      await ApiClient.refreshProfile();
      updateStatusUI();
    }
  } catch (err) {
    const doneStage = err.completedStage || 0;
    if (err.partialResult) {
      state.lastPendingCompletedStage = doneStage;
      state.lastPendingPartialData = err.partialResult;
    }
    if (doneStage === 0) {
      await ApiClient.request('updateRecord', { record_id: targetRecordId, verdict_level: '尚未解盤' }).catch(() => {});
    } else if (err.partialResult) {
      renderCastResultBox(err.partialResult, baseRecPayload, `已完成前 ${doneStage} 段，可點擊下方「續跑」補齊剩餘內容`);
    }
    await loadAllData();
    showCastError(err.message, { completedStage: doneStage });
    toast(err.message, 'error', 6000);
    if (err.code === 'NEED_LOGIN') openAuthModal();
  } finally {
    clearInterval(tickTimer);
    hideCastProgress();
    btn.disabled = false;
    btn.textContent = orig;
  }
}

// ---------- 歷史與追蹤頁 ----------
function renderHistory() {
  const list = $('#history-list');
  const q = ($('#history-search').value || '').trim().toLowerCase();
  $('#btn-clear-search').classList.toggle('hidden', !q);
  const today = todayStr();

  const filtered = state.records.filter((r) => {
    if (state.historyFilter === 'DUE' && !(r.status === '進行中' && r.next_remind_date && r.next_remind_date <= today)) return false;
    if (state.historyFilter === '進行中' && r.status !== '進行中') return false;
    if (state.historyFilter === '已結案' && r.status !== '已結案') return false;
    if (state.historyFilter === 'PIVOT' && r.event_role !== '階段過程與轉折鋪墊') return false;
    if (q) {
      const hay = `${r.question_title} ${r.question_detail} ${r.category} ${r.key_symbols} ${r.actual_outcome} ${r.ganzhi_info}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (!filtered.length) {
    list.innerHTML = `<div class="col-span-full text-center py-12 text-slate-500 text-sm glass-card">目前沒有符合條件的起卦紀錄</div>`;
    return;
  }

  list.innerHTML = filtered.map((r) => {
    const isDue = r.status === '進行中' && r.next_remind_date && r.next_remind_date <= today;
    const logCount = state.logs.filter((l) => l.record_id === r.record_id).length;
    const edgeCount = state.edges.filter((e) => e.source_record_id === r.record_id || e.target_record_id === r.record_id).length;
    return `
      <article data-open-id="${esc(r.record_id)}" class="cursor-pointer glass-card hover:bg-slate-800/80 border ${isDue ? 'border-rose-500/50' : 'border-slate-800'} p-4 space-y-2.5 transition">
        <div class="flex justify-between items-center text-[11px] gap-2">
          <span class="px-2 py-0.5 rounded bg-slate-800 text-amber-300 font-semibold">${esc(r.category)}</span>
          <div class="flex gap-1.5 items-center shrink-0">
            ${isDue ? '<span class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-semibold">到期提醒</span>' : ''}
            ${r.event_role === '階段過程與轉折鋪墊' ? '<span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">轉折鋪墊</span>' : ''}
            <span class="px-2 py-0.5 rounded bg-slate-800 text-slate-300">${esc(r.status)}</span>
          </div>
        </div>
        <h3 class="text-sm font-bold text-slate-100 leading-snug">${esc(r.question_title)}</h3>
        <p class="text-xs text-slate-400 line-clamp-2 leading-relaxed">${esc(r.ai_summary || r.question_detail || '尚無摘要')}</p>
        <div class="flex justify-between items-center pt-1.5 border-t border-slate-800/70 text-[10px] text-slate-500">
          <span>${esc((r.divination_time || '').slice(0, 10))}｜${esc(r.verdict_level || '-')}</span>
          <span>時間軸 ${logCount}｜關聯 ${edgeCount}</span>
        </div>
      </article>`;
  }).join('');

  $$('[data-open-id]').forEach((el) => {
    el.onclick = () => openRecordDetail(el.dataset.openId);
  });
}

function openRecordDetail(recordId) {
  const r = state.records.find((x) => x.record_id === recordId);
  if (!r) return;
  state.activeRecordId = recordId;
  state.extractedMantraCandidate = '';

  $('#md-cat').textContent = `${r.category}｜${r.status}`;
  $('#md-verdict').textContent = r.verdict_level || '尚未解盤';
  $('#md-title').textContent = r.question_title;
  $('#md-meta').textContent = `${r.ganzhi_info || ''}｜值符值使：${r.zhifu_zhishi || ''}`;
  $('#md-summary').textContent = r.ai_summary || '尚未產生白話結論';
  $('#md-question-detail').textContent = r.question_detail ? `問事背景：${r.question_detail}` : '（未填寫詳細背景）';
  $('#md-full-analysis').innerHTML = renderMd(r.ai_full_analysis || '尚無完整解析內容');

  const driveLink = $('#md-drive-link');
  if (r.image_drive_url) {
    driveLink.href = r.image_drive_url;
    driveLink.classList.remove('hidden');
  } else {
    driveLink.classList.add('hidden');
  }

  // Render compact original 9-palace chart
  let chartObj = null;
  try {
    chartObj = typeof r.chart_json === 'string' ? JSON.parse(r.chart_json || '{}') : (r.chart_json || {});
  } catch {}
  renderNinePalaces({ palaces: chartObj?.palaces || {} }, '#md-palace-grid', { editable: false, compact: true });

  // Render linked events
  const linkedEdges = state.edges.filter((e) => e.source_record_id === recordId || e.target_record_id === recordId);
  const linkedEl = $('#md-linked-events');
  if (!linkedEdges.length) {
    linkedEl.innerHTML = `<span class="text-xs text-slate-500">尚未建立關聯事件，可至「宏觀關聯圖譜」連線或讓 AI 掃描。</span>`;
  } else {
    linkedEl.innerHTML = linkedEdges.map((e) => {
      const isSrc = e.source_record_id === recordId;
      const otherId = isSrc ? e.target_record_id : e.source_record_id;
      const other = state.records.find((x) => x.record_id === otherId);
      if (!other) return '';
      return `
        <button data-jump-record="${esc(otherId)}" class="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border ${e.status === 'SUGGESTED' ? 'border-amber-500/40 border-dashed' : 'border-slate-700'} text-xs text-left transition">
          <span class="text-amber-300 font-semibold">${isSrc ? '→' : '←'} ${esc(e.relation_type)}</span>
          <span class="text-slate-200 ml-1">${esc(other.question_title)}</span>
        </button>`;
    }).join('');
    $$('[data-jump-record]').forEach((b) => b.onclick = () => openRecordDetail(b.dataset.jumpRecord));
  }

  $('#rev-status').value = r.status || '進行中';
  $('#rev-role').value = r.event_role || '尚未定論';
  $('#rev-accuracy').value = r.accuracy_rating || '未填寫';
  $('#rev-actual-timing').value = r.actual_timing || '';
  $('#rev-next-remind').value = r.next_remind_date || '';
  $('#rev-notes').value = r.user_notes || '';
  $('#rev-outcome').value = r.actual_outcome || '';
  $('#rev-reflection').value = r.review_reflection || '';

  const revBox = $('#md-reverse-box');
  if (r.ai_reverse_review) {
    revBox.classList.remove('hidden');
    $('#md-reverse-content').innerHTML = renderMd(r.ai_reverse_review);
    $('#md-reverse-mantra-bar').classList.add('hidden');
  } else {
    revBox.classList.add('hidden');
  }

  renderTimeline(recordId);
  openModal('modal-detail');
}

function renderTimeline(recordId) {
  const logs = state.logs.filter((l) => l.record_id === recordId);
  const el = $('#md-timeline');
  if (!logs.length) {
    el.innerHTML = `<p class="text-xs text-slate-500">尚未紀錄過程節點，有新進展、遇到關卡或換做法時可隨時新增。</p>`;
    return;
  }
  el.innerHTML = logs.map((l) => `
    <div class="border-l-2 border-indigo-500 pl-3 py-1 text-xs">
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-slate-400">${esc(l.log_date)}</span>
        <span class="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-semibold">${esc(l.log_type)}</span>
        ${l.matched_symbols ? `<span class="text-amber-400">[${esc(l.matched_symbols)}]</span>` : ''}
      </div>
      <p class="text-slate-200 mt-1 leading-relaxed">${esc(l.content)}</p>
    </div>
  `).join('');
}

// ---------- 宏觀關聯圖譜 (Phase 3) ----------
function renderGraph() {
  if (!window.cytoscape) return;
  const catFilter = $('#graph-cat-filter').value || 'ALL';
  const layoutChoice = $('#graph-layout-select').value || 'preset';

  const visibleRecords = catFilter === 'ALL'
    ? state.records
    : state.records.filter((r) => r.category === catFilter);
  const validIds = new Set(visibleRecords.map((r) => r.record_id));

  const degreeMap = {};
  state.edges.forEach((e) => {
    if (validIds.has(e.source_record_id) && validIds.has(e.target_record_id)) {
      degreeMap[e.source_record_id] = (degreeMap[e.source_record_id] || 0) + 1;
      degreeMap[e.target_record_id] = (degreeMap[e.target_record_id] || 0) + 1;
    }
  });

  let hasAllPreset = visibleRecords.length > 0;
  const elements = visibleRecords.map((r) => {
    let pos = null;
    if (r.graph_pos_json) {
      try { pos = typeof r.graph_pos_json === 'string' ? JSON.parse(r.graph_pos_json) : r.graph_pos_json; } catch {}
    }
    if (!pos || typeof pos.x !== 'number' || typeof pos.y !== 'number') hasAllPreset = false;
    return {
      data: {
        id: r.record_id,
        label: `${(r.divination_time || '').slice(5, 10)}\n${(r.question_title || '').slice(0, 11)}`,
        color: CAT_COLORS[r.category] || '#64748b',
        size: 38 + Math.min(26, (degreeMap[r.record_id] || 0) * 8),
        isPivot: r.event_role === '階段過程與轉折鋪墊' ? 'yes' : 'no',
        selectedSub: state.selectedNodeIds.has(r.record_id) ? 'yes' : 'no'
      },
      position: pos && typeof pos.x === 'number' ? pos : undefined
    };
  });

  let edgeCount = 0;
  state.edges.forEach((e) => {
    if (validIds.has(e.source_record_id) && validIds.has(e.target_record_id)) {
      edgeCount++;
      elements.push({
        data: {
          id: e.edge_id,
          source: e.source_record_id,
          target: e.target_record_id,
          label: `${e.relation_type}${e.label_note ? '：' + e.label_note : ''}`,
          status: e.status,
          ai_reason: e.ai_reason || ''
        }
      });
    }
  });

  $('#graph-stats-text').textContent = `節點 ${visibleRecords.length}｜連線 ${edgeCount}`;

  let effectiveLayout = layoutChoice;
  if (layoutChoice === 'preset' && !hasAllPreset) {
    effectiveLayout = 'cose';
  }

  if (state.cy) state.cy.destroy();
  state.cy = window.cytoscape({
    container: $('#cy-graph'),
    elements,
    style: [
      {
        selector: 'node',
        style: {
          'background-color': 'data(color)',
          width: 'data(size)',
          height: 'data(size)',
          label: 'data(label)',
          color: '#e2e8f0',
          'font-size': '10px',
          'text-wrap': 'wrap',
          'text-valign': 'bottom',
          'text-margin-y': 6,
          'border-width': 2,
          'border-color': '#cbd5e1'
        }
      },
      {
        selector: 'node[isPivot = "yes"]',
        style: {
          'border-width': 4,
          'border-color': '#f59e0b'
        }
      },
      {
        selector: 'node[selectedSub = "yes"]',
        style: {
          'border-width': 5,
          'border-color': '#38bdf8',
          'overlay-color': '#38bdf8',
          'overlay-opacity': 0.2
        }
      },
      {
        selector: 'edge',
        style: {
          width: 2.3,
          'curve-style': 'bezier',
          'control-point-step-size': 42,
          'target-arrow-shape': 'triangle',
          'line-color': '#94a3b8',
          'target-arrow-color': '#94a3b8',
          label: 'data(label)',
          'font-size': '9px',
          color: '#e2e8f0',
          'text-background-color': '#0b1120',
          'text-background-opacity': 0.88,
          'text-background-padding': '2px'
        }
      },
      {
        selector: 'edge[status = "SUGGESTED"]',
        style: {
          'line-style': 'dashed',
          'line-color': '#f59e0b',
          'target-arrow-color': '#f59e0b',
          color: '#fde68a'
        }
      }
    ],
    layout: effectiveLayout === 'preset'
      ? { name: 'preset', padding: 48 }
      : effectiveLayout === 'breadthfirst'
        ? { name: 'breadthfirst', directed: true, padding: 42, spacingFactor: 1.25 }
        : { name: 'cose', padding: 40, animate: false }
  });

  state.cy.on('tap', 'node', (evt) => {
    const id = evt.target.id();
    const r = state.records.find((x) => x.record_id === id);
    if (!r) return;

    if (state.linkMode) {
      if (!state.linkSourceId) {
        state.linkSourceId = id;
        $('#graph-status-hint').textContent = `已選起點「${r.question_title}」，請點擊目標節點完成連線...`;
      } else if (state.linkSourceId !== id) {
        const src = state.records.find((x) => x.record_id === state.linkSourceId);
        state.pendingEdge = { source_record_id: state.linkSourceId, target_record_id: id };
        state.pendingEdgeRel = '觸發轉折';
        $('#edge-modal-desc').textContent = `從「${src?.question_title || ''}」 ➔ 指向「${r.question_title}」`;
        $('#edge-label-note').value = '';
        $('#edge-custom-type').value = '';
        $('#edge-custom-type').classList.add('hidden');
        $$('.edge-rel-pill').forEach((p) => {
          const active = p.dataset.rel === '觸發轉折';
          p.classList.toggle('bg-amber-500', active);
          p.classList.toggle('text-slate-950', active);
          p.classList.toggle('bg-slate-800', !active);
          p.classList.toggle('text-slate-300', !active);
        });
        openModal('modal-edge-create');
        state.linkSourceId = null;
      }
      return;
    }

    if (state.selectMode) {
      if (state.selectedNodeIds.has(id)) state.selectedNodeIds.delete(id);
      else state.selectedNodeIds.add(id);
      evt.target.data('selectedSub', state.selectedNodeIds.has(id) ? 'yes' : 'no');
      updateSubgraphButton();
      return;
    }

    const insp = $('#graph-inspector');
    insp.classList.remove('hidden');
    insp.innerHTML = `
      <div class="flex flex-wrap justify-between items-center gap-2">
        <div>
          <strong class="text-amber-300">${esc(r.question_title)}</strong>
          <span class="text-[11px] text-slate-400 ml-2">${esc(r.category)}｜${esc((r.divination_time || '').slice(0, 10))}</span>
        </div>
        <button id="btn-insp-open" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">開啟詳情與覆盤</button>
      </div>
      <p class="text-xs text-slate-300">${esc(r.ai_summary || r.question_detail || '尚無摘要')}</p>
    `;
    $('#btn-insp-open').onclick = () => openRecordDetail(id);
  });

  state.cy.on('tap', 'edge', (evt) => {
    const d = evt.target.data();
    const insp = $('#graph-inspector');
    insp.classList.remove('hidden');
    insp.innerHTML = `
      <div class="flex flex-wrap justify-between items-center gap-2">
        <div>
          <span class="text-xs font-bold text-amber-300">${esc(d.label)}</span>
          ${d.ai_reason ? `<p class="text-xs text-slate-300 mt-1">AI 理由：${esc(d.ai_reason)}</p>` : ''}
        </div>
        <div class="flex gap-2">
          ${d.status === 'SUGGESTED' ? `<button id="btn-accept-edge" class="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold">採納轉實線</button>` : ''}
          <button id="btn-del-edge" class="px-3 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-xs">移除連線</button>
        </div>
      </div>
    `;
    if ($('#btn-accept-edge')) {
      $('#btn-accept-edge').onclick = async () => {
        await ApiClient.request('upsertEdge', { edge_id: d.id, status: 'CONFIRMED' });
        await loadAllData();
        insp.classList.add('hidden');
        toast('已採納 AI 建議關聯', 'success');
      };
    }
    $('#btn-del-edge').onclick = async () => {
      await ApiClient.request('deleteEdge', { edge_id: d.id });
      await loadAllData();
      insp.classList.add('hidden');
      toast('已移除關聯連線', 'info');
    };
  });
}

function updateSubgraphButton() {
  const n = state.selectedNodeIds.size;
  $('#subgraph-count').textContent = String(n);
  $('#btn-run-subgraph-ai').classList.toggle('hidden', n < 2);
}

// ---------- 實證統計儀表板 (Phase 3) ----------
function renderStats() {
  const total = state.records.length;
  const active = state.records.filter((r) => r.status === '進行中').length;
  const closed = state.records.filter((r) => r.status === '已結案').length;
  const pivots = state.records.filter((r) => r.event_role === '階段過程與轉折鋪墊').length;
  const rated = state.records.filter((r) => r.accuracy_rating && r.accuracy_rating !== '未填寫');
  const hitCount = rated.filter((r) => ['完全應驗', '部分應驗'].includes(r.accuracy_rating)).length;
  const hitRate = rated.length ? `${Math.round((hitCount / rated.length) * 100)}%` : '-';

  $('#stats-kpis').innerHTML = [
    ['總起局數', total, 'text-amber-300'],
    ['進行中追蹤', active, 'text-sky-300'],
    ['已結案覆盤', closed, 'text-emerald-300'],
    ['轉折鋪墊事件', pivots, 'text-indigo-300'],
    ['覆盤應驗率', hitRate, 'text-rose-300']
  ].map(([k, v, cls]) => `
    <div class="glass-card p-3.5">
      <div class="text-xs text-slate-400">${k}</div>
      <div class="text-2xl font-bold ${cls} mt-1">${v}</div>
    </div>`).join('');

  if (!window.Chart) return;
  const catMap = {};
  const roleMap = { '尚未定論': 0, '單純結局': 0, '階段過程與轉折鋪墊': 0 };
  const accMap = { '完全應驗': 0, '部分應驗': 0, '未應驗': 0, '結果反轉': 0, '未填寫': 0 };
  const symStats = {};

  state.records.forEach((r) => {
    catMap[r.category] = (catMap[r.category] || 0) + 1;
    roleMap[r.event_role || '尚未定論'] = (roleMap[r.event_role || '尚未定論'] || 0) + 1;
    accMap[r.accuracy_rating || '未填寫'] = (accMap[r.accuracy_rating || '未填寫'] || 0) + 1;

    const syms = Array.from(new Set((r.key_symbols || '').split(',').map((s) => s.trim()).filter(Boolean)));
    syms.forEach((s) => {
      if (!symStats[s]) symStats[s] = { count: 0, rated: 0, hits: 0, pivots: 0, verdicts: {} };
      symStats[s].count++;
      if (r.accuracy_rating && r.accuracy_rating !== '未填寫') {
        symStats[s].rated++;
        if (['完全應驗', '部分應驗'].includes(r.accuracy_rating)) symStats[s].hits++;
      }
      if (r.event_role === '階段過程與轉折鋪墊') symStats[s].pivots++;
      if (r.verdict_level) symStats[s].verdicts[r.verdict_level] = (symStats[s].verdicts[r.verdict_level] || 0) + 1;
    });
  });

  const destroy = (k) => { if (state.charts[k]) state.charts[k].destroy(); };
  ['cat', 'sym', 'role', 'acc'].forEach(destroy);

  state.charts.cat = new window.Chart($('#chart-categories'), {
    type: 'doughnut',
    data: {
      labels: Object.keys(catMap),
      datasets: [{ data: Object.values(catMap), backgroundColor: Object.keys(catMap).map((c) => CAT_COLORS[c] || '#64748b'), borderWidth: 0 }]
    },
    options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: '#cbd5e1', font: { size: 11 } } } } }
  });

  const topSyms = Object.entries(symStats).sort((a, b) => b[1].count - a[1].count).slice(0, 10);
  state.charts.sym = new window.Chart($('#chart-symbols'), {
    type: 'bar',
    data: {
      labels: topSyms.map((x) => x[0]),
      datasets: [{ label: '出現次數', data: topSyms.map((x) => x[1].count), backgroundColor: '#f59e0b', borderRadius: 6 }]
    },
    options: {
      maintainAspectRatio: false,
      scales: { x: { ticks: { color: '#cbd5e1', font: { size: 10 } } }, y: { ticks: { color: '#94a3b8', stepSize: 1 } } },
      plugins: { legend: { display: false } }
    }
  });

  state.charts.role = new window.Chart($('#chart-roles'), {
    type: 'doughnut',
    data: {
      labels: Object.keys(roleMap),
      datasets: [{ data: Object.values(roleMap), backgroundColor: ['#475569', '#10b981', '#f59e0b'], borderWidth: 0 }]
    },
    options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: '#cbd5e1', font: { size: 11 } } } } }
  });

  state.charts.acc = new window.Chart($('#chart-accuracy'), {
    type: 'bar',
    data: {
      labels: Object.keys(accMap),
      datasets: [{ data: Object.values(accMap), backgroundColor: ['#10b981', '#38bdf8', '#f43f5e', '#a855f7', '#475569'], borderRadius: 6 }]
    },
    options: {
      maintainAspectRatio: false,
      scales: { x: { ticks: { color: '#cbd5e1', font: { size: 10 } } }, y: { ticks: { color: '#94a3b8', stepSize: 1 } } },
      plugins: { legend: { display: false } }
    }
  });

  // Cross matrix table
  const tbody = $('#stats-matrix-body');
  if (!topSyms.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-slate-500">尚無足夠核心符號統計資料</td></tr>`;
    return;
  }
  tbody.innerHTML = topSyms.map(([sym, st]) => {
    const rate = st.rated ? `${Math.round((st.hits / st.rated) * 100)}%` : '-';
    const pivotRate = `${Math.round((st.pivots / st.count) * 100)}%`;
    const topVerdict = Object.entries(st.verdicts).sort((a, b) => b[1] - a[1])[0]?.[0] || '-';
    return `
      <tr class="hover:bg-slate-800/50 transition">
        <td class="py-2.5 pr-3">
          <button data-filter-sym="${esc(sym)}" class="text-amber-300 hover:underline font-semibold">${esc(sym)}</button>
        </td>
        <td class="py-2.5 px-2 text-slate-200">${st.count}</td>
        <td class="py-2.5 px-2 text-slate-300">${st.rated}</td>
        <td class="py-2.5 px-2 text-emerald-300 font-semibold">${rate}</td>
        <td class="py-2.5 px-2 text-indigo-300">${pivotRate}</td>
        <td class="py-2.5 pl-2 text-slate-400">${esc(topVerdict)}</td>
      </tr>`;
  }).join('');

  $$('[data-filter-sym]').forEach((b) => {
    b.onclick = () => {
      $('#history-search').value = b.dataset.filterSym;
      state.historyFilter = 'ALL';
      $$('.filter-pill').forEach((x) => {
        const active = x.dataset.filter === 'ALL';
        x.classList.toggle('bg-amber-500', active);
        x.classList.toggle('text-slate-950', active);
        x.classList.toggle('bg-slate-800', !active);
      });
      renderHistory();
      switchTab('history');
    };
  });
}

// ---------- 個人斷卦口訣庫 (Phase 4) ----------
function renderMantras() {
  $('#chk-mantras-enabled').checked = state.settings.mantras_enabled !== false;
  const list = state.settings.personal_mantras || [];
  const el = $('#mantras-list');
  if (!list.length) {
    el.innerHTML = `<p class="text-xs text-slate-500">尚未收藏任何口訣，可在上方新增或從 AI 事後反推一鍵收藏。</p>`;
    return;
  }
  el.innerHTML = list.map((m, idx) => `
    <div class="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
      <div class="flex items-center gap-2 min-w-0">
        <input type="checkbox" data-toggle-mantra="${idx}" ${m.enabled !== false ? 'checked' : ''} class="accent-amber-500 shrink-0" />
        ${m.tag ? `<span class="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] shrink-0">${esc(m.tag)}</span>` : ''}
        <span class="text-slate-200 leading-relaxed">${esc(m.text)}</span>
      </div>
      <button data-del-mantra="${idx}" class="text-slate-500 hover:text-rose-300 shrink-0 px-1">&times;</button>
    </div>
  `).join('');

  $$('[data-toggle-mantra]').forEach((chk) => {
    chk.onchange = async () => {
      const i = Number(chk.dataset.toggleMantra);
      state.settings.personal_mantras[i].enabled = chk.checked;
      await ApiClient.request('updateSettings', { personal_mantras: state.settings.personal_mantras });
      toast('已更新口訣啟用狀態', 'info', 1600);
    };
  });
  $$('[data-del-mantra]').forEach((btn) => {
    btn.onclick = async () => {
      const i = Number(btn.dataset.delMantra);
      state.settings.personal_mantras.splice(i, 1);
      await ApiClient.request('updateSettings', { personal_mantras: state.settings.personal_mantras });
      renderMantras();
      toast('已刪除口訣', 'info', 1600);
    };
  });
}

// ---------- 趨勢與預警報告 ----------
function renderTrendReports() {
  const el = $('#trend-reports-list');
  if (!state.reports.length) {
    el.innerHTML = `<div class="text-center py-8 text-slate-500 text-sm glass-card">尚無推演或預警報告，點擊上方按鈕即可立即產生。</div>`;
    return;
  }
  el.innerHTML = state.reports.map((rep) => {
    const typeLabel = rep.report_type === 'PROACTIVE_ALERT'
      ? ['AI 主動預警', 'bg-amber-500/20 text-amber-300', 'border-amber-500/40']
      : rep.report_type === 'SUBGRAPH_ANALYSIS'
        ? ['子圖專題推演', 'bg-sky-500/20 text-sky-300', 'border-sky-500/35']
        : ['趨勢推演', 'bg-indigo-500/20 text-indigo-300', 'border-slate-800'];
    const unread = !rep.is_read;
    return `
      <div class="glass-card border ${typeLabel[2]} p-4 space-y-2.5">
        <div class="flex flex-wrap justify-between items-center gap-2 text-xs">
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded ${typeLabel[1]} font-semibold">${typeLabel[0]}</span>
            ${unread ? '<span class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">未讀</span>' : ''}
          </div>
          <div class="flex items-center gap-2 text-slate-400">
            <span>${esc((rep.generated_at || '').slice(0, 10))}｜涵蓋 ${rep.record_count || 0} 筆</span>
            ${unread ? `<button data-mark-read="${esc(rep.report_id)}" class="text-[11px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700">標記已讀</button>` : ''}
          </div>
        </div>
        <h3 class="text-sm font-bold text-slate-100">${esc(rep.scope_label)}</h3>
        <p class="text-xs text-amber-200 bg-amber-500/10 rounded-lg p-2.5 leading-relaxed">${esc(rep.pattern_summary)}</p>
        <div class="prose-qimen pt-1">${renderMd(rep.future_advice_md || '')}</div>
      </div>`;
  }).join('');

  $$('[data-mark-read]').forEach((btn) => {
    btn.onclick = async () => {
      await ApiClient.request('markReportRead', { report_id: btn.dataset.markRead, is_read: true });
      await loadAllData();
      toast('已標記為已讀', 'success', 1600);
    };
  });
}

async function runTrendAi({ reportType = 'MANUAL_TREND', scopeLabel = '全歷史趨勢推演', targetRecords = null }) {
  const list = targetRecords || state.records.slice(0, 30);
  const digest = list.map((r) => ({
    record_id: r.record_id,
    date: (r.divination_time || '').slice(0, 10),
    category: r.category,
    title: r.question_title,
    verdict: r.verdict_level,
    status: r.status,
    event_role: r.event_role,
    predicted_timing: r.predicted_timing,
    key_symbols: r.key_symbols,
    outcome: r.actual_outcome
  }));
  const payload = {
    report_type: reportType,
    scope_label: scopeLabel,
    records_digest: digest,
    edges_digest: state.edges.slice(0, 40),
    personal_mantras: getActiveMantrasForAi()
  };

  const saveReport = async (parsed) => {
    await ApiClient.request('saveTrendReport', {
      report_type: reportType,
      scope_label: scopeLabel,
      record_ids: digest.map((d) => d.record_id).join(','),
      record_count: digest.length,
      pattern_summary: parsed.pattern_summary || '',
      future_advice_md: parsed.future_advice_md || ''
    });
    await loadAllData();
    switchTab('trend');
    toast('已產出並儲存推演報告', 'success');
  };

  try {
    const res = await AiEngine.execute('generateTrend', payload);
    if (res.needsCopyModal) {
      openCopyWorkbench('generateTrend', payload, saveReport);
      return;
    }
    if (res.mode === 'GAS' && res.data?.report) {
      await loadAllData();
      switchTab('trend');
      toast('已透過個人 GAS 產出推演報告', 'success');
      return;
    }
    await saveReport(res.data);
    if (res.remaining_credits !== undefined) {
      await ApiClient.refreshProfile();
      updateStatusUI();
    }
  } catch (err) {
    toast('推演失敗：' + err.message, 'error', 4500);
    if (err.code === 'NEED_LOGIN') openModal('modal-auth');
  }
}

// ---------- 設定視窗 ----------
function openSettingsModal(initialTab = 'ai') {
  const cfg = ApiClient.getConfig();
  state.draftAiMode = cfg.aiMode || 'COPY';
  state.draftStorageMode = cfg.storageMode || 'local';

  $('#cfg-byok-provider').value = cfg.byokProvider || 'gemini';
  $('#cfg-gemini-key').value = cfg.geminiKey || '';
  $('#cfg-gemini-model').value = cfg.geminiModel || 'auto';
  $('#cfg-openai-base').value = cfg.openaiBaseUrl || 'https://api.openai.com/v1';
  $('#cfg-openai-key').value = cfg.openaiKey || '';
  $('#cfg-openai-model').value = cfg.openaiModel || 'gpt-4o-mini';

  $('#cfg-gas-url').value = cfg.gasUrl || '';
  $('#cfg-gas-token').value = cfg.token || '';
  $('#cfg-use-gas-ai').checked = Boolean(cfg.useGasAi);
  $('#gas-qr-wrap').classList.add('hidden');
  $('#cfg-gas-status').textContent = '';

  syncSettingsHighlight();
  switchSettingsTab(initialTab);
  openModal('modal-settings');
}

function switchSettingsTab(tab) {
  $$('.set-tab-btn').forEach((b) => {
    const active = b.dataset.setTab === tab;
    b.classList.toggle('bg-amber-500', active);
    b.classList.toggle('text-slate-950', active);
    b.classList.toggle('font-semibold', active);
    b.classList.toggle('text-slate-300', !active);
  });
  $$('.set-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `set-panel-${tab}`));
}

function syncSettingsHighlight() {
  $$('.ai-mode-card').forEach((c) => {
    const active = c.dataset.aiMode === state.draftAiMode;
    c.classList.toggle('border-amber-500', active);
    c.classList.toggle('bg-amber-500/10', active);
    c.classList.toggle('border-slate-700', !active);
  });
  $('#cfg-byok-box').classList.toggle('hidden', state.draftAiMode !== 'BYOK');
  $('#cfg-vip-box').classList.toggle('hidden', state.draftAiMode !== 'VIP');
  const prov = $('#cfg-byok-provider').value;
  $('#cfg-gemini-fields').classList.toggle('hidden', prov !== 'gemini');
  $('#cfg-openai-fields').classList.toggle('hidden', prov !== 'openai');

  $$('.storage-mode-card').forEach((c) => {
    const active = c.dataset.storage === state.draftStorageMode;
    c.classList.toggle('border-amber-500', active);
    c.classList.toggle('bg-amber-500/10', active);
    c.classList.toggle('border-slate-700', !active);
  });
}

async function refreshGoogleAuthAvailability() {
  const providers = await ApiClient.checkAuthProviders();
  const btn = $('#btn-google-login');
  const label = $('#google-login-label');
  const hint = $('#google-auth-hint');
  if (!btn || !label || !hint) return;
  if (providers.google === false) {
    label.textContent = '使用 Google 帳號一鍵登入（尚未開通）';
    btn.classList.add('opacity-75');
    hint.classList.remove('hidden');
    hint.textContent = '提醒：站方尚未於 Supabase 後台填入 Google OAuth 憑證，目前請先使用下方「Email 登入／免費註冊」即可立即跨裝置同步。';
  } else {
    label.textContent = '使用 Google 帳號一鍵登入';
    btn.classList.remove('opacity-75');
    hint.classList.add('hidden');
  }
}

function openAuthModal() {
  openModal('modal-auth');
  refreshGoogleAuthAvailability();
}

function bindVoiceControls() {
  const langSelect = $('#voice-lang-select');
  if (langSelect) {
    langSelect.value = VoiceInput.getLang();
    langSelect.onchange = () => {
      VoiceInput.setLang(langSelect.value);
      toast(`已切換語音辨識語言：${langSelect.options[langSelect.selectedIndex].text.replace('🎙 ', '')}`, 'info', 2000);
    };
  }

  const interimBar = $('#voice-interim-bar');
  $$('[data-voice-target]').forEach((btn) => {
    btn.onclick = () => {
      const targetEl = document.getElementById(btn.dataset.voiceTarget);
      if (!targetEl) return;
      VoiceInput.toggle(targetEl, btn, {
        onStatus: (status) => {
          if (status === 'listening') {
            toast('開始語音輸入，說完再點一次按鈕停止', 'info', 2400);
            if (interimBar && ['q-title', 'q-detail', 'q-notes'].includes(targetEl.id)) {
              interimBar.classList.remove('hidden');
              interimBar.textContent = '🎙 正在聆聽中，請開始說話...';
            }
          } else {
            if (interimBar) {
              interimBar.classList.add('hidden');
              interimBar.textContent = '';
            }
          }
        },
        onInterim: (text) => {
          if (interimBar && ['q-title', 'q-detail', 'q-notes'].includes(targetEl.id)) {
            interimBar.classList.remove('hidden');
            interimBar.textContent = text ? `🎙 辨識中：${text}` : '🎙 正在聆聽中，請開始說話...';
          }
        },
        onError: (msg) => {
          toast(msg, 'warn', 4800);
        }
      });
    };
  });
}

// ---------- 事件綁定 ----------
function bindEvents() {
  // Close modals
  $$('[data-close]').forEach((b) => b.onclick = () => closeModal(b.dataset.close));
  ['modal-detail', 'modal-palace-edit', 'modal-meta-edit', 'modal-edge-create', 'modal-ai-copy', 'modal-auth', 'modal-settings'].forEach((id) => {
    const el = $(`#${id}`);
    el.addEventListener('click', (e) => { if (e.target === el) closeModal(id); });
  });

  // Confirm modal
  $('#btn-confirm-cancel').onclick = () => {
    closeModal('modal-confirm');
    if (state.confirmResolver) { state.confirmResolver(false); state.confirmResolver = null; }
  };
  $('#btn-confirm-ok').onclick = () => {
    closeModal('modal-confirm');
    if (state.confirmResolver) { state.confirmResolver(true); state.confirmResolver = null; }
  };

  // Nav
  $$('.nav-btn').forEach((b) => b.onclick = () => switchTab(b.dataset.tab));
  $('#side-btn-auth').onclick = openAuthModal;
  $('#btn-open-auth').onclick = openAuthModal;
  $('#side-btn-ai').onclick = () => openSettingsModal('ai');
  $('#side-btn-settings').onclick = () => openSettingsModal('ai');
  $('#btn-open-settings').onclick = () => openSettingsModal('ai');
  $('#side-btn-sync').onclick = () => loadAllData({ showToast: true });
  $('#btn-sync').onclick = () => loadAllData({ showToast: true });
  $('#backup-reminder-pill').onclick = () => openSettingsModal('backup');

  // Cast input modes
  $$('.mode-btn').forEach((b) => {
    b.onclick = () => {
      state.inputMode = b.dataset.inputMode;
      $$('.mode-btn').forEach((x) => {
        const active = x === b;
        x.classList.toggle('bg-amber-500', active);
        x.classList.toggle('text-slate-950', active);
        x.classList.toggle('font-semibold', active);
        x.classList.toggle('text-slate-300', !active);
      });
      ['AUTO', 'TEXT', 'IMAGE'].forEach((m) => $(`#panel-mode-${m}`).classList.toggle('hidden', m !== state.inputMode));
    };
  });

  const onCastDateChange = () => {
    if (state.inputMode === 'AUTO' && $('#cast-datetime').value) {
      runAutoCast();
    }
  };
  $('#cast-datetime').onchange = onCastDateChange;
  $('#cast-datetime').oninput = onCastDateChange;
  $('#btn-now-time').onclick = () => {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    $('#cast-datetime').value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
    runAutoCast();
    toast('已設為現在時間並更新盤面', 'success', 1800);
  };
  if ($('#btn-run-cast')) $('#btn-run-cast').onclick = runAutoCast;
  $('#btn-parse-text').onclick = () => runParseInput('TEXT');
  $('#btn-parse-text-copy').onclick = () => runParseInput('TEXT', { forceCopy: true });
  $('#chart-image-input').onchange = (e) => handleImageSelected(e.target.files[0]);
  $('#btn-run-image-parse').onclick = () => runParseInput('IMAGE');

  // Palace & Meta calibration editors
  $('#btn-save-palace').onclick = savePalaceEditor;
  $('#btn-edit-meta').onclick = () => {
    if (!state.currentChart) runAutoCast();
    $('#me-ganzhi').value = state.currentChart.ganzhi_info || '';
    $('#me-zhifu').value = state.currentChart.zhifu_zhishi || '';
    $('#me-symbols').value = state.currentChart.key_symbols || '';
    openModal('modal-meta-edit');
  };
  $('#btn-save-meta').onclick = () => {
    if (!state.currentChart) return;
    state.currentChart.ganzhi_info = $('#me-ganzhi').value.trim();
    state.currentChart.zhifu_zhishi = $('#me-zhifu').value.trim();
    state.currentChart.key_symbols = $('#me-symbols').value.trim();
    renderNinePalaces(state.currentChart, '#qimen-grid', { editable: true });
    state.chartManuallyEdited = true;
    closeModal('modal-meta-edit');
    toast('已更新盤頭干支資訊', 'success', 1800);
  };

  // Auto-calculate next remind date when switching frequency
  $('#q-remind-freq').onchange = () => {
    const f = $('#q-remind-freq').value;
    if (f === 'WEEKLY') $('#q-remind-date').value = addDaysStr(7);
    else if (f === 'BIWEEKLY') $('#q-remind-date').value = addDaysStr(14);
    else if (f === 'MONTHLY') $('#q-remind-date').value = addDaysStr(30);
    else if (f === 'NONE') $('#q-remind-date').value = '';
  };

  $('#btn-quick-draft').onclick = () => handleAnalyzeAndSave({ withAi: false, isQuickDraft: true });
  $('#btn-analyze-save').onclick = () => handleAnalyzeAndSave({ withAi: true, isQuickDraft: false });
  $('#btn-copy-cast-prompt').onclick = () => handleAnalyzeAndSave({ withAi: true, isQuickDraft: false, forceCopy: true });
  $('#btn-save-only').onclick = () => handleAnalyzeAndSave({ withAi: false, isQuickDraft: false });
  $('#btn-res-ics').onclick = () => {
    if (state.lastCreatedRecord) {
      downloadRecordIcs({ record: state.lastCreatedRecord, label: '應期追蹤' });
      toast('已下載行事曆提醒檔（.ics）', 'success');
    }
  };
  $('#btn-res-open-history').onclick = () => {
    if (state.lastCreatedRecord && state.lastCreatedRecord.record_id) {
      openRecordDetail(state.lastCreatedRecord.record_id);
    } else {
      switchTab('history');
    }
  };
  $('#btn-retry-pending-ai').onclick = () => {
    if (state.lastPendingRecordId) {
      const done = state.lastPendingCompletedStage || 0;
      handleAnalyzeAndSave({
        withAi: true,
        isQuickDraft: false,
        retryRecordId: state.lastPendingRecordId,
        startFromStage: done >= 1 && done < 3 ? done + 1 : 1,
        existingData: done >= 1 ? (state.lastPendingPartialData || {}) : {}
      });
    } else {
      handleAnalyzeAndSave({ withAi: true, isQuickDraft: false });
    }
  };
  $('#btn-pending-use-copy').onclick = () => {
    const rid = state.lastPendingRecordId;
    const payload = state.lastPendingAiPayload;
    if (!payload) return handleAnalyzeAndSave({ withAi: true, isQuickDraft: false, forceCopy: true });
    openCopyWorkbench('analyzeQimen', payload, async (parsed) => {
      const normalized = normalizeAiAnalyzeResult(parsed);
      if (rid) {
        await ApiClient.request('updateRecord', {
          record_id: rid,
          verdict_level: normalized.verdict_level,
          ai_summary: normalized.ai_summary,
          ai_full_analysis: normalized.ai_full_analysis,
          predicted_timing: normalized.predicted_timing,
          predicted_timing_date: normalized.predicted_timing_date,
          key_symbols: normalized.key_symbols
        });
        hideCastError();
        renderCastResultBox(normalized, state.lastCreatedRecord || {});
        await loadAllData();
        toast('已套用免費提詞回覆並更新至歷史紀錄！', 'success');
      } else {
        await saveCastRecord({ aiRes: parsed, isQuickDraft: false });
      }
    });
  };
  $('#btn-pending-open-history').onclick = () => {
    if (state.lastPendingRecordId) openRecordDetail(state.lastPendingRecordId);
    else switchTab('history');
  };
  $('#btn-detail-reanalyze').onclick = async () => {
    const r = state.records.find((x) => x.record_id === state.activeRecordId);
    if (!r) return;
    const payload = {
      category: r.category,
      question_title: r.question_title,
      question_detail: r.question_detail,
      ganzhi_info: r.ganzhi_info,
      zhifu_zhishi: r.zhifu_zhishi,
      chart_json: r.chart_json,
      key_symbols: r.key_symbols,
      similar_records: findSimilarRecords(r.category, r.key_symbols),
      personal_mantras: getActiveMantrasForAi()
    };
    const btn = $('#btn-detail-reanalyze');
    const st = $('#md-reanalyze-status');
    const started = Date.now();
    btn.disabled = true;
    const orig = btn.textContent;
    let stageNow = 1;
    const timer = setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      st.textContent = `第 ${stageNow}/3 段推演中（${s}s）...`;
    }, 1000);

    const applyUpdate = async (parsed) => {
      const normalized = normalizeAiAnalyzeResult(parsed);
      await ApiClient.request('updateRecord', {
        record_id: r.record_id,
        verdict_level: normalized.verdict_level,
        ai_summary: normalized.ai_summary,
        ai_full_analysis: normalized.ai_full_analysis,
        predicted_timing: normalized.predicted_timing,
        predicted_timing_date: normalized.predicted_timing_date,
        key_symbols: normalized.key_symbols || r.key_symbols
      });
    };

    try {
      const res = await AiEngine.executeStagedAnalyze(payload, {
        onStageStart: (s) => { stageNow = s; },
        onStageComplete: async (s, partial) => {
          await applyUpdate(partial);
          st.textContent = s < 3 ? `已完成第 ${s}/3 段，正在組裝下一段...` : '3 段組裝完成！';
        }
      });
      if (res.needsCopyModal) {
        openCopyWorkbench('analyzeQimen', payload, async (parsed) => {
          await applyUpdate(parsed);
          await loadAllData();
          openRecordDetail(r.record_id);
          toast('已套用免費提詞回覆並更新！', 'success');
        });
        return;
      }
      if (res.mode === 'GAS') await applyUpdate(res.data);
      await loadAllData();
      openRecordDetail(r.record_id);
      toast('已完成 3 段式補跑 AI 實戰解盤並更新！', 'success');
      if (res.remaining_credits !== undefined) {
        await ApiClient.refreshProfile();
        updateStatusUI();
      }
    } catch (err) {
      toast('補跑解盤失敗：' + err.message, 'error', 5500);
      st.textContent = err.message;
      await loadAllData();
      if (err.code === 'NEED_LOGIN') openAuthModal();
    } finally {
      clearInterval(timer);
      btn.disabled = false;
      btn.textContent = orig;
    }
  };

  // History filter & search
  $$('.filter-pill').forEach((p) => {
    p.onclick = () => {
      state.historyFilter = p.dataset.filter;
      $$('.filter-pill').forEach((x) => {
        const active = x === p;
        x.classList.toggle('bg-amber-500', active);
        x.classList.toggle('text-slate-950', active);
        x.classList.toggle('bg-slate-800', !active);
      });
      renderHistory();
    };
  });
  $('#history-search').oninput = renderHistory;
  $('#btn-clear-search').onclick = () => { $('#history-search').value = ''; renderHistory(); };

  // Record detail actions
  $('#btn-add-log').onclick = async () => {
    const content = $('#log-content').value.trim();
    if (!content) return toast('請輸入進度或轉折內容', 'warn');
    await ApiClient.request('addReviewLog', {
      record_id: state.activeRecordId,
      log_type: $('#log-type').value,
      content,
      matched_symbols: $('#log-symbols').value.trim(),
      next_remind_date: $('#log-next-remind').value || undefined
    });
    $('#log-content').value = '';
    $('#log-symbols').value = '';
    await loadAllData();
    renderTimeline(state.activeRecordId);
    toast('已新增時間軸節點', 'success');
  };

  $('#btn-save-review').onclick = async () => {
    await ApiClient.request('updateRecord', {
      record_id: state.activeRecordId,
      status: $('#rev-status').value,
      event_role: $('#rev-role').value,
      accuracy_rating: $('#rev-accuracy').value,
      actual_timing: $('#rev-actual-timing').value.trim(),
      next_remind_date: $('#rev-status').value === '已結案' ? '' : $('#rev-next-remind').value,
      user_notes: $('#rev-notes').value.trim(),
      actual_outcome: $('#rev-outcome').value.trim(),
      review_reflection: $('#rev-reflection').value.trim()
    });
    await loadAllData();
    toast('覆盤資料已更新儲存', 'success');
  };

  $('#btn-detail-ics').onclick = () => {
    const r = state.records.find((x) => x.record_id === state.activeRecordId);
    if (!r) return;
    downloadRecordIcs({
      record: r,
      dateStr: $('#rev-next-remind').value || r.next_remind_date || r.predicted_timing_date || todayStr(),
      label: '追蹤覆盤'
    });
    toast('已下載行事曆提醒檔（.ics）', 'success');
  };

  $('#btn-delete-record').onclick = async () => {
    const ok = await customConfirm({
      title: '刪除起卦紀錄',
      message: '確定要刪除此筆紀錄嗎？雲端模式採軟刪除保留圖譜完整性，本機模式會直接移除。',
      okText: '確定刪除'
    });
    if (!ok) return;
    await ApiClient.request('deleteRecord', { record_id: state.activeRecordId });
    closeModal('modal-detail');
    await loadAllData();
    toast('已刪除該筆紀錄', 'info');
  };

  $('#btn-ai-reverse').onclick = async () => {
    const r = state.records.find((x) => x.record_id === state.activeRecordId);
    if (!r) return;
    const linkedSummary = state.edges
      .filter((e) => e.source_record_id === r.record_id || e.target_record_id === r.record_id)
      .map((e) => {
        const otherId = e.source_record_id === r.record_id ? e.target_record_id : e.source_record_id;
        const other = state.records.find((x) => x.record_id === otherId);
        return other ? `${e.relation_type}：${other.question_title}（${other.actual_outcome || '進行中'}）` : null;
      }).filter(Boolean);

    const payload = {
      record_id: r.record_id,
      ganzhi_info: r.ganzhi_info,
      zhifu_zhishi: r.zhifu_zhishi,
      chart_json: r.chart_json,
      question_title: r.question_title,
      question_detail: r.question_detail,
      review_logs: state.logs.filter((l) => l.record_id === r.record_id),
      event_role: $('#rev-role').value,
      actual_outcome: $('#rev-outcome').value.trim(),
      actual_timing: $('#rev-actual-timing').value.trim(),
      review_reflection: $('#rev-reflection').value.trim(),
      linked_summary: linkedSummary,
      personal_mantras: getActiveMantrasForAi()
    };

    const applyReverse = async (parsed) => {
      const mdText = parsed.ai_reverse_review || '';
      await ApiClient.request('updateRecord', { record_id: r.record_id, ai_reverse_review: mdText });
      $('#md-reverse-box').classList.remove('hidden');
      $('#md-reverse-content').innerHTML = renderMd(mdText);
      if (parsed.extracted_mantra) {
        state.extractedMantraCandidate = parsed.extracted_mantra;
        $('#md-extracted-mantra').textContent = parsed.extracted_mantra;
        $('#md-reverse-mantra-bar').classList.remove('hidden');
      } else {
        $('#md-reverse-mantra-bar').classList.add('hidden');
      }
      await loadAllData();
      toast('已完成 AI 事後反推解盤', 'success');
    };

    const btn = $('#btn-ai-reverse');
    btn.textContent = 'AI 反推中...';
    try {
      const res = await AiEngine.execute('reverseAnalyzeQimen', payload);
      if (res.needsCopyModal) {
        openCopyWorkbench('reverseAnalyzeQimen', payload, applyReverse);
        return;
      }
      await applyReverse(res.data || res);
      if (res.remaining_credits !== undefined) {
        await ApiClient.refreshProfile();
        updateStatusUI();
      }
    } catch (err) {
      toast('反推失敗：' + err.message, 'error', 4500);
      if (err.code === 'NEED_LOGIN') openModal('modal-auth');
    } finally {
      btn.textContent = '一鍵 AI 事後反推';
    }
  };

  $('#btn-save-extracted-mantra').onclick = async () => {
    if (!state.extractedMantraCandidate) return;
    const list = state.settings.personal_mantras || [];
    list.unshift({ id: `MT-${Date.now()}`, tag: '反推', text: state.extractedMantraCandidate, enabled: true });
    state.settings.personal_mantras = list;
    await ApiClient.request('updateSettings', { personal_mantras: list });
    $('#md-reverse-mantra-bar').classList.add('hidden');
    renderMantras();
    toast('已收藏至個人斷卦口訣庫！', 'success');
  };

  // Mode A Workbench
  $('#btn-copy-prompt-text').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('#ai-copy-prompt-box').value);
      toast('已複製專家提詞！請貼到 ChatGPT / Gemini / Claude', 'success');
    } catch {
      $('#ai-copy-prompt-box').select();
      document.execCommand('copy');
      toast('已選取複製專家提詞', 'success');
    }
  };
  $('#btn-apply-pasted-ai').onclick = async () => {
    const raw = $('#ai-paste-reply-box').value.trim();
    if (!raw || !state.pendingCopyContext) return toast('請先貼回 AI 的回覆內容', 'warn');
    try {
      const parsed = AiEngine.parseManualReply(state.pendingCopyContext.action, raw);
      const cb = state.pendingCopyContext.onApply;
      closeModal('modal-ai-copy');
      state.pendingCopyContext = null;
      await cb(parsed);
    } catch (err) {
      toast('解析失敗：' + err.message, 'error', 4500);
    }
  };
  $('#btn-copy-switch-b').onclick = () => {
    closeModal('modal-ai-copy');
    openSettingsModal('ai');
  };

  // Graph controls
  $('#btn-toggle-link-mode').onclick = () => {
    state.linkMode = !state.linkMode;
    state.linkSourceId = null;
    if (state.linkMode) {
      state.selectMode = false;
      state.selectedNodeIds.clear();
      updateSubgraphButton();
      $('#btn-toggle-select-mode').classList.remove('bg-sky-500', 'text-slate-950');
    }
    const btn = $('#btn-toggle-link-mode');
    btn.classList.toggle('bg-amber-500', state.linkMode);
    btn.classList.toggle('text-slate-950', state.linkMode);
    $('#graph-status-hint').textContent = state.linkMode
      ? '連線模式開啟：請先點擊起點節點 A，再點目標節點 B'
      : '實線＝已確認關聯｜金虛線＝AI 建議（點擊採納或移除）｜金外框＝轉折鋪墊事件';
  };

  $('#btn-toggle-select-mode').onclick = () => {
    state.selectMode = !state.selectMode;
    if (state.selectMode) {
      state.linkMode = false;
      state.linkSourceId = null;
      $('#btn-toggle-link-mode').classList.remove('bg-amber-500', 'text-slate-950');
    } else {
      state.selectedNodeIds.clear();
      updateSubgraphButton();
      renderGraph();
    }
    const btn = $('#btn-toggle-select-mode');
    btn.classList.toggle('bg-sky-500', state.selectMode);
    btn.classList.toggle('text-slate-950', state.selectMode);
    $('#graph-status-hint').textContent = state.selectMode
      ? '多選子圖模式：點擊 2 個以上節點，即可一鍵做 AI 子圖專題推演'
      : '實線＝已確認關聯｜金虛線＝AI 建議（點擊採納或移除）｜金外框＝轉折鋪墊事件';
  };

  $('#btn-run-subgraph-ai').onclick = () => {
    const picked = state.records.filter((r) => state.selectedNodeIds.has(r.record_id));
    if (picked.length < 2) return toast('請至少選取 2 個節點', 'warn');
    runTrendAi({
      reportType: 'SUBGRAPH_ANALYSIS',
      scopeLabel: `子圖專題推演（${picked.map((r) => r.question_title).slice(0, 3).join('／')}${picked.length > 3 ? '...' : ''}）`,
      targetRecords: picked
    });
  };

  $$('.edge-rel-pill').forEach((p) => {
    p.onclick = () => {
      state.pendingEdgeRel = p.dataset.rel;
      $$('.edge-rel-pill').forEach((x) => {
        const active = x === p;
        x.classList.toggle('bg-amber-500', active);
        x.classList.toggle('text-slate-950', active);
        x.classList.toggle('bg-slate-800', !active);
        x.classList.toggle('text-slate-300', !active);
      });
      $('#edge-custom-type').classList.toggle('hidden', state.pendingEdgeRel !== '自訂');
    };
  });

  $('#btn-confirm-edge').onclick = async () => {
    if (!state.pendingEdge) return;
    const rel = state.pendingEdgeRel === '自訂'
      ? ($('#edge-custom-type').value.trim() || '相關聯')
      : state.pendingEdgeRel;
    await ApiClient.request('upsertEdge', {
      ...state.pendingEdge,
      relation_type: rel,
      label_note: $('#edge-label-note').value.trim(),
      status: 'CONFIRMED',
      created_by: 'USER'
    });
    state.pendingEdge = null;
    closeModal('modal-edge-create');
    await loadAllData();
    toast('已建立事件關聯連線', 'success');
  };

  $('#graph-cat-filter').onchange = renderGraph;
  $('#graph-layout-select').onchange = renderGraph;

  $('#btn-save-graph-pos').onclick = async () => {
    if (!state.cy) return;
    const positions = state.cy.nodes().map((n) => ({
      record_id: n.id(),
      x: n.position('x'),
      y: n.position('y')
    }));
    await ApiClient.request('saveNodePositions', { positions });
    await loadAllData();
    $('#graph-layout-select').value = 'preset';
    toast(`已儲存 ${positions.length} 個節點排版位置`, 'success');
  };

  $('#btn-ai-suggest-edges').onclick = async () => {
    const digest = state.records.slice(0, 25).map((r) => ({
      record_id: r.record_id,
      date: (r.divination_time || '').slice(0, 10),
      category: r.category,
      title: r.question_title,
      key_symbols: r.key_symbols,
      event_role: r.event_role,
      actual_outcome: r.actual_outcome
    }));
    const payload = { candidate_records_digest: digest };

    const applyEdges = async (parsed) => {
      const list = parsed.suggested_edges || [];
      let added = 0;
      for (const e of list) {
        if (e.source_record_id && e.target_record_id && e.source_record_id !== e.target_record_id) {
          await ApiClient.request('upsertEdge', {
            source_record_id: e.source_record_id,
            target_record_id: e.target_record_id,
            relation_type: e.relation_type || '前因鋪墊',
            label_note: e.label_note || '',
            created_by: 'AI_SUGGESTED',
            status: 'SUGGESTED',
            ai_reason: e.ai_reason || ''
          });
          added++;
        }
      }
      await loadAllData();
      toast(`AI 掃描完成！新增 ${added} 條金色虛線建議關聯`, 'success');
    };

    try {
      const res = await AiEngine.execute('suggestEdges', payload);
      if (res.needsCopyModal) {
        openCopyWorkbench('suggestEdges', payload, applyEdges);
        return;
      }
      if (res.mode === 'GAS') {
        await loadAllData();
        toast('AI 關聯掃描完成！金色虛線為新建議關聯', 'success');
        return;
      }
      await applyEdges(res.data);
      if (res.remaining_credits !== undefined) {
        await ApiClient.refreshProfile();
        updateStatusUI();
      }
    } catch (err) {
      toast('AI 找關聯失敗：' + err.message, 'error', 4500);
      if (err.code === 'NEED_LOGIN') openModal('modal-auth');
    }
  };

  // Trend & Proactive AI
  $('#btn-run-proactive').onclick = () => {
    const { due, upcoming, blindSpots } = computeProactiveRadar();
    const scope = `AI 主動預警與方向推演（${todayStr()}）｜到期 ${due.length} 筆｜應期逼近 ${upcoming.length} 筆${blindSpots.length ? `｜盲點：${blindSpots.map((b) => b.cat).join('、')}` : ''}`;
    runTrendAi({ reportType: 'PROACTIVE_ALERT', scopeLabel: scope });
  };
  $('#btn-run-trend').onclick = () => runTrendAi({ reportType: 'MANUAL_TREND', scopeLabel: `全歷史趨勢推演（${todayStr()}）` });

  // Mantras
  $('#chk-mantras-enabled').onchange = async (e) => {
    state.settings.mantras_enabled = e.target.checked;
    await ApiClient.request('updateSettings', { mantras_enabled: e.target.checked });
    toast(e.target.checked ? '已啟用 AI 解盤自動參考口訣庫' : '已關閉 AI 解盤參考口訣庫', 'info');
  };
  $('#btn-add-mantra').onclick = async () => {
    const text = $('#mantra-text').value.trim();
    if (!text) return toast('請先輸入斷卦口訣內容', 'warn');
    const tag = $('#mantra-tag').value.trim();
    const list = state.settings.personal_mantras || [];
    list.unshift({ id: `MT-${Date.now()}`, tag, text, enabled: true });
    state.settings.personal_mantras = list;
    await ApiClient.request('updateSettings', { personal_mantras: list });
    $('#mantra-text').value = '';
    $('#mantra-tag').value = '';
    renderMantras();
    toast('已新增個人口訣', 'success');
  };

  // Auth modal
  $('#btn-google-login').onclick = async () => {
    try {
      await ApiClient.signInWithGoogle();
    } catch (err) {
      if (err.code === 'GOOGLE_NOT_ENABLED') {
        refreshGoogleAuthAvailability();
        toast('Google 登入尚未於後台開通，請先使用下方 Email 登入／註冊。', 'warn', 5000);
        $('#auth-status-msg').textContent = err.message;
        const emailInput = $('#auth-email');
        if (emailInput) emailInput.focus();
      } else {
        toast('Google 登入失敗：' + err.message, 'error', 5000);
        $('#auth-status-msg').textContent = err.message || '請先改用 Email 登入';
      }
    }
  };
  $('#btn-email-login').onclick = async () => {
    const email = $('#auth-email').value.trim();
    const pw = $('#auth-password').value;
    if (!email || !pw) return toast('請填寫 Email 與密碼', 'warn');
    try {
      $('#auth-status-msg').textContent = '登入中...';
      await ApiClient.signInEmail(email, pw);
      $('#auth-status-msg').textContent = '';
      closeModal('modal-auth');
      await loadAllData();
      toast('登入成功！已啟用雲端跨裝置同步', 'success');
    } catch (err) {
      $('#auth-status-msg').textContent = '登入失敗：' + err.message;
    }
  };
  $('#btn-email-signup').onclick = async () => {
    const email = $('#auth-email').value.trim();
    const pw = $('#auth-password').value;
    const name = $('#auth-display-name').value.trim();
    if (!email || pw.length < 6) return toast('請輸入有效 Email 與至少 6 碼密碼', 'warn');
    try {
      $('#auth-status-msg').textContent = '註冊中...';
      const data = await ApiClient.signUpEmail(email, pw, name);
      if (data.session) {
        closeModal('modal-auth');
        await loadAllData();
        toast('註冊並登入成功！', 'success');
      } else {
        $('#auth-status-msg').textContent = '註冊成功！請至你的信箱點擊驗證連結後再登入。';
      }
    } catch (err) {
      $('#auth-status-msg').textContent = '註冊失敗：' + err.message;
    }
  };
  $('#btn-logout').onclick = async () => {
    await ApiClient.signOut();
    closeModal('modal-auth');
    await loadAllData();
    toast('已登出，已切換回本機離線模式', 'info');
  };
  $('#btn-redeem-vip').onclick = async () => {
    const code = $('#vip-code-input').value.trim();
    if (!code) return toast('請輸入兌換碼', 'warn');
    try {
      const res = await ApiClient.redeemVipCode(code);
      $('#vip-code-input').value = '';
      updateStatusUI();
      toast(`兌換成功！已增加 ${res.added_credits} 次官方 AI 點數（目前剩餘 ${res.ai_credits} 次）`, 'success', 4500);
    } catch (err) {
      toast('兌換失敗：' + err.message, 'error', 4500);
    }
  };
  $('#btn-import-local-cloud').onclick = async () => {
    try {
      const local = await ApiClient.getLocalDbAsync();
      const res = await ApiClient.importLocalToSupabase(local);
      await loadAllData();
      toast(`已成功匯入 ${res.importedRecords} 筆紀錄至你的雲端帳號`, 'success');
    } catch (err) {
      toast('匯入失敗：' + err.message, 'error');
    }
  };

  // Settings modal
  $$('.set-tab-btn').forEach((b) => b.onclick = () => switchSettingsTab(b.dataset.setTab));
  $$('.ai-mode-card').forEach((c) => {
    c.onclick = () => { state.draftAiMode = c.dataset.aiMode; syncSettingsHighlight(); };
  });
  $('#cfg-byok-provider').onchange = syncSettingsHighlight;
  $$('.storage-mode-card').forEach((c) => {
    c.onclick = () => { state.draftStorageMode = c.dataset.storage; syncSettingsHighlight(); };
  });
  $('#btn-open-auth-from-cfg').onclick = () => { closeModal('modal-settings'); openAuthModal(); };

  $('#btn-save-ai-cfg').onclick = () => {
    ApiClient.saveConfig({
      aiMode: state.draftAiMode,
      byokProvider: $('#cfg-byok-provider').value,
      geminiKey: $('#cfg-gemini-key').value.trim(),
      geminiModel: $('#cfg-gemini-model').value.trim() || 'auto',
      openaiBaseUrl: $('#cfg-openai-base').value.trim() || 'https://api.openai.com/v1',
      openaiKey: $('#cfg-openai-key').value.trim(),
      openaiModel: $('#cfg-openai-model').value.trim() || 'gpt-4o-mini'
    });
    updateStatusUI();
    toast('已儲存 AI 模式設定', 'success');
    closeModal('modal-settings');
  };

  $('#btn-test-byok').onclick = async () => {
    ApiClient.saveConfig({
      aiMode: 'BYOK',
      byokProvider: $('#cfg-byok-provider').value,
      geminiKey: $('#cfg-gemini-key').value.trim(),
      geminiModel: $('#cfg-gemini-model').value.trim() || 'auto',
      openaiBaseUrl: $('#cfg-openai-base').value.trim() || 'https://api.openai.com/v1',
      openaiKey: $('#cfg-openai-key').value.trim(),
      openaiModel: $('#cfg-openai-model').value.trim() || 'gpt-4o-mini'
    });
    try {
      toast('測試金鑰連線中...', 'info', 2000);
      await AiEngine.testByokKey();
      toast('AI 金鑰測試成功！可以直接使用模式 B 解盤', 'success');
    } catch (err) {
      toast('金鑰測試失敗：' + err.message, 'error', 4500);
    }
  };

  $('#btn-save-gas-cfg').onclick = async () => {
    const targetStorage = state.draftStorageMode;
    const gasUrl = $('#cfg-gas-url').value.trim();
    const token = $('#cfg-gas-token').value.trim();
    ApiClient.saveConfig({
      storageMode: targetStorage,
      gasUrl,
      token,
      useGasAi: $('#cfg-use-gas-ai').checked
    });
    if (targetStorage === 'gas') {
      try {
        const res = await ApiClient.gasRequest('ping');
        $('#cfg-gas-status').textContent = `連線成功！試算表：${res.sheetName}（共 ${res.totalRecords} 筆紀錄）`;
        await loadAllData();
        toast('個人 GAS 試算表連線成功', 'success');
      } catch (err) {
        $('#cfg-gas-status').textContent = '連線失敗：' + err.message;
        toast('GAS 連線失敗：' + err.message, 'error');
      }
    } else if (targetStorage === 'supabase' && !ApiClient.getCurrentUser()) {
      closeModal('modal-settings');
      openModal('modal-auth');
      toast('請先登入會員帳號以啟用雲端同步', 'info');
    } else {
      await loadAllData();
      toast('已切換儲存模式', 'success');
    }
    updateStatusUI();
  };

  $('#btn-gen-gas-qr').onclick = () => {
    const url = $('#cfg-gas-url').value.trim();
    const token = $('#cfg-gas-token').value.trim();
    if (!url || !token) return toast('請先填入 GAS Web App 網址與 APP_TOKEN', 'warn');
    state.lastPairUrl = ApiClient.encodeGasPairUrl(url, token);
    $('#gas-qr-wrap').classList.remove('hidden');
    const qrBox = $('#gas-qr-box');
    qrBox.innerHTML = '';
    if (window.QRCode) {
      new window.QRCode(qrBox, { text: state.lastPairUrl, width: 176, height: 176 });
    }
    toast('已產生手機配對 QR Code', 'success');
  };
  $('#btn-copy-pair-url').onclick = async () => {
    if (!state.lastPairUrl) return;
    try {
      await navigator.clipboard.writeText(state.lastPairUrl);
      toast('已複製手機配對連結', 'success');
    } catch {
      toast('複製失敗，請直接掃描 QR Code', 'warn');
    }
  };

  // Backup & custom categories
  $('#btn-export-json').onclick = () => {
    const blob = new Blob([JSON.stringify({
      exported_at: new Date().toISOString(),
      records: state.records,
      logs: state.logs,
      edges: state.edges,
      reports: state.reports,
      settings: state.settings
    }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `qimen_backup_${todayStr()}.json`;
    a.click();
    ApiClient.saveMeta({ lastBackupAt: new Date().toISOString() });
    updateStatusUI();
    toast('已匯出 JSON 備份檔', 'success');
  };

  $('#input-import-json').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const txt = await file.text();
      const obj = JSON.parse(txt);
      const res = await ApiClient.importBackupJson(obj);
      await loadAllData();
      toast(`已還原／匯入 ${res.importedRecords} 筆紀錄`, 'success');
    } catch (err) {
      toast('匯入失敗：' + err.message, 'error');
    } finally {
      e.target.value = '';
    }
  };

  $('#btn-add-cat').onclick = async () => {
    const val = $('#new-cat-input').value.trim();
    if (!val) return;
    const custom = Array.isArray(state.settings.custom_categories) ? state.settings.custom_categories : [];
    if (!getAllCategories().includes(val)) {
      custom.push(val);
      state.settings.custom_categories = custom;
      await ApiClient.request('updateSettings', { custom_categories: custom });
      populateCategorySelects();
      toast(`已新增分類「${val}」`, 'success');
    }
    $('#new-cat-input').value = '';
  };

  $('#btn-reset-demo').onclick = async () => {
    const ok = await customConfirm({ title: '還原示範資料', message: '確定要將本機資料重設為預設示範紀錄嗎？', okText: '還原示範' });
    if (!ok) return;
    ApiClient.resetDemoData();
    await loadAllData();
    toast('已還原示範資料', 'success');
  };

  $('#btn-clear-local').onclick = async () => {
    const ok = await customConfirm({ title: '清空本機紀錄', message: '確定要清空此裝置上的所有本機紀錄嗎？（建議先匯出備份）', okText: '確定清空' });
    if (!ok) return;
    ApiClient.clearLocalRecords();
    await loadAllData();
    toast('已清空本機紀錄', 'info');
  };

  // PWA Install Prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    $('#btn-install-pwa-side').classList.remove('hidden');
    $('#btn-install-pwa-settings').classList.remove('hidden');
  });
  const triggerInstall = async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    $('#btn-install-pwa-side').classList.add('hidden');
    $('#btn-install-pwa-settings').classList.add('hidden');
  };
  $('#btn-install-pwa-side').onclick = triggerInstall;
  $('#btn-install-pwa-settings').onclick = triggerInstall;
}

// Register Service Worker (HTTPS or localhost)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// ---------- Bootstrap ----------
(async function bootstrap() {
  const paired = ApiClient.consumePairHash();
  initDefaults();
  bindEvents();
  bindVoiceControls();
  switchTab('cast');
  runAutoCast();

  if (paired) {
    toast('已完成手機掃碼配對！正在同步你的 Google 試算表...', 'success', 4000);
  }

  await ApiClient.initAuth(() => {
    updateStatusUI();
    loadAllData();
  });
  updateStatusUI();
  refreshGoogleAuthAvailability();
  await loadAllData();
})();
