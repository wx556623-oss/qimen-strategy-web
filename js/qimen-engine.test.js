import assert from 'node:assert/strict';
import { castQimenCore } from './qimen-engine.js';

const testCases = [
  {
    name: '冬至上元陽遁一局・甲子日甲子時（伏吟標準局）',
    input: { yearGZ: '丙午', monthGZ: '庚子', dayGZ: '甲子', hourGZ: '甲子', jieQi: '冬至' },
    expect: { isYang: true, juNum: 1, zhifu: '天蓬', zhishi: '休門', p1Door: '休門', p1God: '值符', p1Tian: '戊', p1Di: '戊' }
  },
  {
    name: '夏至上元陰遁九局・甲子日乙丑時',
    input: { yearGZ: '丙午', monthGZ: '甲午', dayGZ: '甲子', hourGZ: '乙丑', jieQi: '夏至' },
    expect: { isYang: false, juNum: 9, zhifu: '天英', zhishi: '景門' }
  },
  {
    name: '立春上元陽遁八局・己卯日丙寅時',
    input: { yearGZ: '丙午', monthGZ: '庚寅', dayGZ: '己卯', hourGZ: '丙寅', jieQi: '立春' },
    expect: { isYang: true, juNum: 8 }
  },
  {
    name: '秋分中元陰遁一局・甲申日壬申時',
    input: { yearGZ: '丙午', monthGZ: '丁酉', dayGZ: '甲申', hourGZ: '壬申', jieQi: '秋分' },
    expect: { isYang: false, juNum: 1 }
  },
  {
    name: '清明中元陽遁一局・癸酉日甲寅時',
    input: { yearGZ: '丙午', monthGZ: '壬辰', dayGZ: '癸酉', hourGZ: '甲寅', jieQi: '清明' },
    expect: { isYang: true, juNum: 1 }
  },
  {
    name: '清明下元陽遁七局・甲戌日甲戌時',
    input: { yearGZ: '丙午', monthGZ: '壬辰', dayGZ: '甲戌', hourGZ: '甲戌', jieQi: '清明' },
    expect: { isYang: true, juNum: 7 }
  },
  {
    name: '寒露中元陰遁九局・戊子日丁巳時（馬星乾六）',
    input: { yearGZ: '丙午', monthGZ: '戊戌', dayGZ: '戊子', hourGZ: '丁巳', jieQi: '寒露' },
    expect: { isYang: false, juNum: 9, maPalace: '6' }
  },
  {
    name: '驚蟄簡體輸入兼容（惊蛰中元陽遁七局・己巳日庚午時）',
    input: { yearGZ: '丙午', monthGZ: '辛卯', dayGZ: '己巳', hourGZ: '庚午', jieQi: '惊蛰' },
    expect: { isYang: true, juNum: 7, maPalace: '2' }
  },
  {
    name: '大雪上元陰遁四局・乙未日壬午時（馬星坤二）',
    input: { yearGZ: '丙午', monthGZ: '庚子', dayGZ: '乙未', hourGZ: '壬午', jieQi: '大雪' },
    expect: { isYang: false, juNum: 4, maPalace: '2' }
  },
  {
    name: '中五宮值符天禽寄坤二宮驗證（冬至上元陽遁一局・甲子日甲辰時）',
    input: { yearGZ: '丙午', monthGZ: '庚子', dayGZ: '甲子', hourGZ: '甲辰', jieQi: '冬至' },
    expect: { isYang: true, juNum: 1, zhifu: '天禽', zhishi: '死門' }
  }
];

for (const tc of testCases) {
  const res = castQimenCore(tc.input);
  assert.equal(res.meta.isYang, tc.expect.isYang, `${tc.name} 陰陽遁不符`);
  assert.equal(res.meta.juNum, tc.expect.juNum, `${tc.name} 局數不符`);
  if (tc.expect.zhifu) assert.equal(res.meta.zhifu, tc.expect.zhifu, `${tc.name} 值符不符`);
  if (tc.expect.zhishi) assert.equal(res.meta.zhishi, tc.expect.zhishi, `${tc.name} 值使不符`);
  if (tc.expect.p1Door) assert.equal(res.palaces['1'].door, tc.expect.p1Door, `${tc.name} 坎宮門不符`);
  if (tc.expect.p1God) assert.equal(res.palaces['1'].god, tc.expect.p1God, `${tc.name} 坎宮神不符`);
  if (tc.expect.p1Tian) assert.equal(res.palaces['1'].tianGan.split('/')[0], tc.expect.p1Tian, `${tc.name} 坎宮天干不符`);
  if (tc.expect.p1Di) assert.equal(res.palaces['1'].diGan.split('/')[0], tc.expect.p1Di, `${tc.name} 坎宮地干不符`);
  if (tc.expect.maPalace) assert.ok(res.palaces[tc.expect.maPalace].flags.includes('馬星'), `${tc.name} 馬星宮位不符`);

  const outer = [1, 2, 3, 4, 6, 7, 8, 9];
  const doors = new Set(outer.map((p) => res.palaces[String(p)].door));
  const gods = new Set(outer.map((p) => res.palaces[String(p)].god));
  const stars = new Set(outer.map((p) => res.palaces[String(p)].star));
  assert.equal(doors.size, 8, `${tc.name} 八門不齊全`);
  assert.equal(gods.size, 8, `${tc.name} 八神不齊全`);
  assert.equal(stars.size, 8, `${tc.name} 九星不齊全`);
  assert.equal(res.palaces['5'].star, '天禽(寄坤)', `${tc.name} 中五宮應標示寄坤`);
  console.log(`PASS: ${tc.name} -> ${res.ganzhi_info} | 值符:${res.meta.zhifu} 值使:${res.meta.zhishi}`);
}

console.log(`\n全部 ${testCases.length} 組標準奇門排盤測資通過！`);
