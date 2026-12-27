/**
 * qimen-engine.js - 時家奇門（轉盤拆補法）排盤核心
 * 支援瀏覽器端搭配 lunar-javascript (window.Solar) 自動計算節氣與四柱干支，
 * 亦支援直接傳入干支與節氣進行自動化單元測試。
 */

const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const JIAZI = Array.from({ length: 60 }, (_, i) => STEMS[i % 10] + BRANCHES[i % 12]);

// 洛書九宮基礎資料（中五宮寄坤二宮）
export const PALACE_META = {
  1: { name: '坎一宮', element: '水', baseStar: '天蓬', baseDoor: '休門', dir: '正北' },
  2: { name: '坤二宮', element: '土', baseStar: '天芮', baseDoor: '死門', dir: '西南' },
  3: { name: '震三宮', element: '木', baseStar: '天沖', baseDoor: '傷門', dir: '正東' },
  4: { name: '巽四宮', element: '木', baseStar: '天輔', baseDoor: '杜門', dir: '東南' },
  5: { name: '中五宮', element: '土', baseStar: '天禽', baseDoor: '', dir: '中宮' },
  6: { name: '乾六宮', element: '金', baseStar: '天心', baseDoor: '開門', dir: '西北' },
  7: { name: '兌七宮', element: '金', baseStar: '天柱', baseDoor: '驚門', dir: '正西' },
  8: { name: '艮八宮', element: '土', baseStar: '天任', baseDoor: '生門', dir: '東北' },
  9: { name: '離九宮', element: '火', baseStar: '天英', baseDoor: '景門', dir: '正南' }
};

// 外八宮順時針環繞順序（轉盤用）
const RING = [1, 8, 3, 4, 9, 2, 7, 6];
const RING_STARS = RING.map(p => PALACE_META[p].baseStar);
const RING_DOORS = RING.map(p => PALACE_META[p].baseDoor);
const EIGHT_GODS = ['值符', '騰蛇', '太陰', '六合', '白虎', '玄武', '九地', '九天'];
const SANQI_LIUYI = ['戊', '己', '庚', '辛', '壬', '癸', '丁', '丙', '乙'];
const XUN_HEADS = [
  { name: '甲子', liuyi: '戊', kong: [6] },          // 戌亥空 -> 乾6
  { name: '甲戌', liuyi: '己', kong: [2, 7] },       // 申酉空 -> 坤2兌7
  { name: '甲申', liuyi: '庚', kong: [9, 2] },       // 午未空 -> 離9坤2
  { name: '甲午', liuyi: '辛', kong: [4] },          // 辰巳空 -> 巽4
  { name: '甲辰', liuyi: '壬', kong: [8, 3] },       // 寅卯空 -> 艮8震3
  { name: '甲寅', liuyi: '癸', kong: [1, 8] }        // 子丑空 -> 坎1艮8
];

// 24 節氣拆補法陰陽遁局數表 [上元, 中元, 下元]
const JIEQI_JU = {
  '冬至': { yang: true, ju: [1, 7, 4] }, '小寒': { yang: true, ju: [2, 8, 5] }, '大寒': { yang: true, ju: [3, 9, 6] },
  '立春': { yang: true, ju: [8, 5, 2] }, '雨水': { yang: true, ju: [9, 6, 3] }, '驚蟄': { yang: true, ju: [1, 7, 4] },
  '惊蛰': { yang: true, ju: [1, 7, 4] }, '春分': { yang: true, ju: [3, 9, 6] }, '清明': { yang: true, ju: [4, 1, 7] },
  '穀雨': { yang: true, ju: [5, 2, 8] }, '谷雨': { yang: true, ju: [5, 2, 8] }, '立夏': { yang: true, ju: [4, 1, 7] },
  '小滿': { yang: true, ju: [5, 2, 8] }, '小满': { yang: true, ju: [5, 2, 8] }, '芒種': { yang: true, ju: [6, 3, 9] },
  '芒种': { yang: true, ju: [6, 3, 9] },
  '夏至': { yang: false, ju: [9, 3, 6] }, '小暑': { yang: false, ju: [8, 2, 5] }, '大暑': { yang: false, ju: [7, 1, 4] },
  '立秋': { yang: false, ju: [2, 5, 8] }, '處暑': { yang: false, ju: [1, 4, 7] }, '处暑': { yang: false, ju: [1, 4, 7] },
  '白露': { yang: false, ju: [9, 3, 6] }, '秋分': { yang: false, ju: [7, 1, 4] }, '寒露': { yang: false, ju: [6, 9, 3] },
  '霜降': { yang: false, ju: [5, 8, 2] }, '立冬': { yang: false, ju: [6, 9, 3] }, '小雪': { yang: false, ju: [5, 8, 2] },
  '大雪': { yang: false, ju: [4, 7, 1] }
};

// 門迫（八門克落宮）
const MEN_PO = {
  '休門': [9], '生門': [1], '傷門': [2, 8], '杜門': [2, 8],
  '景門': [6, 7], '死門': [1], '驚門': [3, 4], '開門': [3, 4]
};

// 六儀擊刑（天干落宮）
const JI_XING = { '戊': 3, '己': 2, '庚': 8, '辛': 9, '壬': 4, '癸': 4 };

// 十干入墓（天干落宮）
const RU_MU = { '乙': 6, '丙': 6, '戊': 6, '丁': 8, '己': 8, '庚': 8, '辛': 4, '壬': 4, '癸': 2 };

// 時支馬星
function getMaXingPalace(hourBranch) {
  if (['申', '子', '辰'].includes(hourBranch)) return 8; // 寅 -> 艮8
  if (['寅', '午', '戌'].includes(hourBranch)) return 2; // 申 -> 坤2
  if (['巳', '酉', '丑'].includes(hourBranch)) return 6; // 亥 -> 乾6
  return 4; // 亥卯未 -> 巳 -> 巽4
}

/**
 * 依據公曆 Date 物件起時家奇門轉盤拆補局（需在瀏覽器載入 lunar-javascript）
 */
export function castQimenFromDate(dateObj) {
  if (typeof window === 'undefined' || !window.Solar) {
    throw new Error('缺少 lunar-javascript (window.Solar)，無法自動轉換農曆干支與節氣');
  }
  const solar = window.Solar.fromYmdHms(
    dateObj.getFullYear(),
    dateObj.getMonth() + 1,
    dateObj.getDate(),
    dateObj.getHours(),
    dateObj.getMinutes(),
    0
  );
  const lunar = solar.getLunar();
  const bazi = lunar.getEightChar();
  const prevJieQi = lunar.getPrevJieQi(true);
  const jieQiName = prevJieQi ? prevJieQi.getName() : '冬至';

  return castQimenCore({
    yearGZ: bazi.getYear(),
    monthGZ: bazi.getMonth(),
    dayGZ: bazi.getDay(),
    hourGZ: bazi.getTime(),
    jieQi: jieQiName,
    isoTime: dateObj.toISOString()
  });
}

/**
 * 核心純函數：傳入四柱干支與當前節氣，計算完整時家奇門轉盤拆補局
 */
export function castQimenCore({ yearGZ, monthGZ, dayGZ, hourGZ, jieQi, isoTime = '' }) {
  const jqData = JIEQI_JU[jieQi];
  if (!jqData) throw new Error('不支援的節氣名稱: ' + jieQi);

  const dayIdx = JIAZI.indexOf(dayGZ);
  const hourIdx = JIAZI.indexOf(hourGZ);
  if (dayIdx === -1 || hourIdx === -1) throw new Error('無效的日柱或時柱干支');

  // 拆補法：依日干支所屬符頭決定上/中/下元 (0..4 上元, 5..9 中元, 10..14 下元)
  const yuanIdx = Math.floor((dayIdx % 15) / 5);
  const yuanNames = ['上元', '中元', '下元'];
  const isYang = jqData.yang;
  const juNum = jqData.ju[yuanIdx];

  // 1. 排地盤三奇六儀
  const diPan = {};
  for (let i = 0; i < 9; i++) {
    const p = isYang
      ? ((juNum - 1 + i) % 9) + 1
      : (((juNum - 1 - i) % 9) + 9) % 9 + 1;
    diPan[p] = SANQI_LIUYI[i];
  }

  // 2. 定旬首、值符、值使
  const xunIdx = Math.floor(hourIdx / 10);
  const xunInfo = XUN_HEADS[xunIdx];
  const xunPalace = Number(Object.keys(diPan).find(p => diPan[p] === xunInfo.liuyi));
  const xunRingPalace = xunPalace === 5 ? 2 : xunPalace;
  const zhifuStar = PALACE_META[xunPalace].baseStar; // 若在中五宮為天禽（寄坤二宮天芮）
  const zhifuRingStar = PALACE_META[xunRingPalace].baseStar;
  const zhishiDoor = PALACE_META[xunRingPalace].baseDoor;

  // 3. 值符隨時干轉動（決定九星與天盤干）
  const hourGan = hourGZ[0] === '甲' ? xunInfo.liuyi : hourGZ[0];
  const rawHourGanPalace = Number(Object.keys(diPan).find(p => diPan[p] === hourGan));
  const hourGanRingPalace = rawHourGanPalace === 5 ? 2 : rawHourGanPalace;

  const startStarRingIdx = RING_STARS.indexOf(zhifuRingStar);
  const targetRingIdx = RING.indexOf(hourGanRingPalace);

  const tianStars = {};
  const tianPan = {};
  const tianPanJi = {}; // 中五宮天干寄於天芮星所落宮

  for (let i = 0; i < 8; i++) {
    const destPalace = RING[(targetRingIdx + i) % 8];
    const srcRingIdx = (startStarRingIdx + i) % 8;
    const srcPalace = RING[srcRingIdx];
    const starName = RING_STARS[srcRingIdx];
    tianStars[destPalace] = starName === '天芮' ? '天芮(禽)' : starName;
    tianPan[destPalace] = diPan[srcPalace];
    if (srcPalace === 2) {
      tianPanJi[destPalace] = diPan[5];
    }
  }

  // 4. 值使隨時宮轉動（決定八門）
  const steps = hourIdx % 10;
  const rawZhishiPalace = isYang
    ? ((xunPalace - 1 + steps) % 9) + 1
    : (((xunPalace - 1 - steps) % 9) + 9) % 9 + 1;
  const zhishiRingPalace = rawZhishiPalace === 5 ? 2 : rawZhishiPalace;
  const startDoorRingIdx = RING_DOORS.indexOf(zhishiDoor);
  const targetDoorRingIdx = RING.indexOf(zhishiRingPalace);

  const doors = {};
  for (let i = 0; i < 8; i++) {
    const destPalace = RING[(targetDoorRingIdx + i) % 8];
    doors[destPalace] = RING_DOORS[(startDoorRingIdx + i) % 8];
  }

  // 5. 排八神（陽順陰逆，小值符隨大值符）
  const gods = {};
  for (let i = 0; i < 8; i++) {
    const destIdx = isYang
      ? (targetRingIdx + i) % 8
      : (((targetRingIdx - i) % 8) + 8) % 8;
    gods[RING[destIdx]] = EIGHT_GODS[i];
  }

  // 6. 彙整九宮與特殊警訊
  const maPalace = getMaXingPalace(hourGZ[1]);
  const dayGan = dayGZ[0] === '甲' ? XUN_HEADS[Math.floor(dayIdx / 10)].liuyi : dayGZ[0];
  const palaces = {};
  const keySymbols = [];

  for (let p = 1; p <= 9; p++) {
    const flags = [];
    const tg = p === 5 ? '' : tianPan[p];
    const dg = diPan[p];
    const dr = p === 5 ? '' : doors[p];
    const st = p === 5 ? '天禽(寄坤)' : tianStars[p];
    const gd = p === 5 ? '' : gods[p];

    if (p !== 5) {
      if (tg === dayGan || tianPanJi[p] === dayGan) { flags.push('日干'); keySymbols.push('日干落' + PALACE_META[p].name[0]); }
      if (tg === hourGan || tianPanJi[p] === hourGan) { flags.push('時干'); }
      if (xunInfo.kong.includes(p)) { flags.push('空亡'); }
      if (maPalace === p) { flags.push('馬星'); }
      if (JI_XING[tg] === p) { flags.push('擊刑'); keySymbols.push(tg + '擊刑'); }
      if (RU_MU[tg] === p) { flags.push('入墓'); }
      if (MEN_PO[dr] && MEN_PO[dr].includes(p)) { flags.push('門迫'); keySymbols.push(dr + '門迫'); }
    }

    palaces[String(p)] = {
      palace: p,
      name: PALACE_META[p].name,
      dir: PALACE_META[p].dir,
      element: PALACE_META[p].element,
      tianGan: tg + (tianPanJi[p] ? '/' + tianPanJi[p] : ''),
      diGan: dg + (p === 2 ? '/' + diPan[5] : ''),
      star: st,
      door: dr,
      god: gd,
      flags
    };
  }

  const dunLabel = (isYang ? '陽遁' : '陰遁') + juNum + '局';
  return {
    meta: {
      isoTime,
      yearGZ, monthGZ, dayGZ, hourGZ,
      jieQi,
      yuan: yuanNames[yuanIdx],
      isYang,
      juNum,
      xunHead: xunInfo.name + xunInfo.liuyi,
      zhifu: zhifuStar,
      zhishi: zhishiDoor,
      dayGan,
      hourGan
    },
    ganzhi_info: `${yearGZ}年 ${monthGZ}月 ${dayGZ}日 ${hourGZ}時｜${jieQi}${yuanNames[yuanIdx]} ${dunLabel}`,
    zhifu_zhishi: `${zhifuStar} / ${zhishiDoor}`,
    key_symbols: Array.from(new Set(keySymbols.concat([zhifuStar, zhishiDoor]))).join(','),
    palaces
  };
}
