/**
 * ics-export.js - 產生標準 iCalendar (.ics) 檔案，供手機／電腦一鍵加入行事曆提醒
 */

function escapeIcsText(str = '') {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatDateCompact(dateStr) {
  const clean = String(dateStr || '').replace(/[^0-9]/g, '');
  if (clean.length >= 8) return clean.slice(0, 8);
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

function addOneDayCompact(yyyymmdd) {
  const y = Number(yyyymmdd.slice(0, 4));
  const m = Number(yyyymmdd.slice(4, 6)) - 1;
  const d = Number(yyyymmdd.slice(6, 8));
  const dt = new Date(y, m, d + 1);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}`;
}

export function downloadRecordIcs({ record, dateStr, label = '追蹤覆盤' }) {
  const targetDate = formatDateCompact(dateStr || record.next_remind_date || record.predicted_timing_date);
  const endDate = addOneDayCompact(targetDate);
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const title = `【奇門${label}】${record.question_title || '未命名問事'}`;
  const desc = [
    `分類：${record.category || ''}`,
    `四柱局數：${record.ganzhi_info || ''}`,
    `值符值使：${record.zhifu_zhishi || ''}`,
    `關鍵符號：${record.key_symbols || ''}`,
    record.predicted_timing ? `推估應期：${record.predicted_timing}` : '',
    record.ai_summary ? `AI 結論：${record.ai_summary}` : '',
    record.question_detail ? `問事背景：${record.question_detail}` : ''
  ].filter(Boolean).join('\n');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Qimen Strategy DB//ZH-HANT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${record.record_id || Date.now()}-${label}@qimen-strategy`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART;VALUE=DATE:${targetDate}`,
    `DTEND;VALUE=DATE:${endDate}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `DESCRIPTION:${escapeIcsText(desc)}`,
    'BEGIN:VALARM',
    'TRIGGER:PT9H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `qimen_${targetDate}_${(record.record_id || 'event')}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
