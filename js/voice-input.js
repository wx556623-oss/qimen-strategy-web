/**
 * voice-input.js - 跨裝置 Web Speech API 語音輸入控制器
 * - 預設繁體中文（zh-TW），支援切換 zh-CN / en-US
 * - 支援連續口述、即時辨識預覽、自動附加文字（不覆蓋原內容）
 */

const STORAGE_KEY_VOICE_LANG = 'qimen_voice_lang';

const SpeechRec = (typeof window !== 'undefined')
  ? (window.SpeechRecognition || window.webkitSpeechRecognition || null)
  : null;

export function isVoiceSupported() {
  return Boolean(SpeechRec);
}

let activeRec = null;
let activeBtn = null;
let activeBtnOrigHtml = '';
let activeTarget = null;
let activeCallbacks = null;

function restoreButton() {
  if (activeBtn) {
    activeBtn.classList.remove('recording');
    activeBtn.innerHTML = activeBtnOrigHtml;
    activeBtn.setAttribute('aria-pressed', 'false');
    activeBtn = null;
    activeBtnOrigHtml = '';
  }
}

export const VoiceInput = {
  isSupported() {
    return isVoiceSupported();
  },

  getLang() {
    try {
      return localStorage.getItem(STORAGE_KEY_VOICE_LANG) || 'zh-TW';
    } catch {
      return 'zh-TW';
    }
  },

  setLang(lang) {
    try {
      localStorage.setItem(STORAGE_KEY_VOICE_LANG, lang || 'zh-TW');
    } catch {}
  },

  stop() {
    if (activeRec) {
      const rec = activeRec;
      activeRec = null;
      try { rec.stop(); } catch {}
    }
    if (activeCallbacks?.onInterim) activeCallbacks.onInterim('');
    if (activeCallbacks?.onStatus) activeCallbacks.onStatus('idle');
    restoreButton();
    activeTarget = null;
    activeCallbacks = null;
  },

  /**
   * 切換某個輸入欄位的語音錄音狀態
   */
  toggle(targetInputEl, triggerBtnEl, opts = {}) {
    if (!targetInputEl || !triggerBtnEl) return;

    const { onInterim, onStatus, onError } = opts;

    // 若點擊同一個正在錄音的按鈕 → 停止
    if (activeRec && activeTarget === targetInputEl) {
      this.stop();
      return;
    }

    // 若另一個欄位正在錄音 → 先停止前一個
    if (activeRec) {
      this.stop();
    }

    if (!isVoiceSupported()) {
      if (onError) {
        onError('此瀏覽器目前不支援網頁麥克風語音辨識，建議使用 Chrome / Safari / Edge，或直接用手機鍵盤內建的語音輸入。');
      }
      return;
    }

    const rec = new SpeechRec();
    rec.lang = this.getLang();
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    activeRec = rec;
    activeTarget = targetInputEl;
    activeBtn = triggerBtnEl;
    activeBtnOrigHtml = triggerBtnEl.innerHTML;
    activeCallbacks = { onInterim, onStatus, onError };

    triggerBtnEl.classList.add('recording');
    triggerBtnEl.innerHTML = triggerBtnEl.dataset.voiceRecLabel || '⏹ 停止';
    triggerBtnEl.setAttribute('aria-pressed', 'true');
    if (onStatus) onStatus('listening');

    const isTextarea = targetInputEl.tagName === 'TEXTAREA';

    rec.onresult = (event) => {
      let interimText = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = (res[0]?.transcript || '').trim();
        if (!transcript) continue;
        if (res.isFinal) {
          finalChunk += transcript;
        } else {
          interimText += transcript;
        }
      }

      if (finalChunk) {
        const existing = targetInputEl.value || '';
        const sep = existing && !/[\s\n，。！？、,.!?]$/.test(existing)
          ? (isTextarea ? '，' : ' ')
          : '';
        targetInputEl.value = existing + sep + finalChunk;
        targetInputEl.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (onInterim) onInterim(interimText);
    };

    rec.onerror = (event) => {
      const errCode = event.error || '';
      if (errCode === 'aborted') return;
      let msg = '語音辨識發生錯誤，請再試一次。';
      if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        msg = '麥克風權限被拒絕，請在瀏覽器網址列允許麥克風存取，或改用手機鍵盤內建語音輸入。';
      } else if (errCode === 'no-speech') {
        msg = '沒有偵測到聲音，請靠近麥克風再說一次。';
      } else if (errCode === 'network') {
        msg = '語音辨識需要網路連線，請確認連線後再試。';
      } else if (errCode === 'audio-capture') {
        msg = '找不到可用的麥克風裝置。';
      }
      if (onError) onError(msg);
    };

    rec.onend = () => {
      if (activeRec === rec) {
        activeRec = null;
        if (activeCallbacks?.onInterim) activeCallbacks.onInterim('');
        if (activeCallbacks?.onStatus) activeCallbacks.onStatus('idle');
        restoreButton();
        activeTarget = null;
        activeCallbacks = null;
      }
    };

    try {
      rec.start();
    } catch (err) {
      this.stop();
      if (onError) onError('無法啟動麥克風：' + (err?.message || err));
    }
  }
};
