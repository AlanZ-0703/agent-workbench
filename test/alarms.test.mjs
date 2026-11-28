import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnoseAlarm } from '../agents/alarms.mjs';

const cases = [
  ['OHF 匹配热状态', 'ATV320 OHF', 'drive-hot', 'supported', 'FA377302'],
  ['OCF 匹配电流记录', 'ATV320 OCF', 'drive-current', 'supported', 'FA354561'],
  ['USF 匹配输入记录', 'ATV320 USF', 'drive-voltage', 'supported', 'FAQ000224208'],
  ['PHF 匹配缺相记录', 'ATV320 PHF', 'drive-phase', 'supported', 'FA367472'],
  ['小写代码', 'atv320 ohf', 'drive-hot', 'supported', 'FA377302'],
  ['中文标点', 'ATV320：OHF，怎么理解？', 'drive-hot', 'supported', 'FA377302'],
  ['重复代码去重', 'ATV320 OHF / OHF', 'drive-hot', 'supported', 'FA377302'],
  ['设备记录可提供型号', 'OCF', 'drive-current', 'supported', 'FA354561'],
  ['缺少遥测', 'ATV320 OHF', 'drive-missing', 'needs_info', 'FA377302'],
  ['遥测平稳', 'ATV320 OHF', 'drive-normal', 'needs_info', 'FA377302'],
  ['没有设备记录仍提供资料', 'ATV320 PHF', '', 'needs_info', 'FA367472'],
  ['输入与记录冲突', 'ATV320 OHF', 'drive-conflict', 'conflict', 'FA377302'],
  ['逆向输入与记录冲突', 'ATV320 OCF', 'drive-hot', 'conflict', 'FA354561'],
  ['不支持的型号', 'ATV630 OHF', '', 'unsupported'],
  ['模拟设备型号不支持', 'OHF', 'drive-other', 'unsupported'],
  ['型号冲突', 'ATV630 OHF', 'drive-hot', 'unsupported'],
  ['未知代码', 'ATV320 OCB', '', 'needs_info'],
  ['多个代码需澄清', 'ATV320 OHF USF', 'drive-hot', 'needs_info'],
  ['型号缺失', 'OHF', '', 'needs_info'],
  ['设备记录不存在', 'ATV320 OHF', 'constructor', 'needs_info'],
];

for (const [name, query, scenario, status, citation] of cases) {
  test(name, () => {
    const result = diagnoseAlarm(query, scenario);
    assert.equal(result.status, status);
    assert.ok(result.trace.length >= 2);
    if (citation) assert.match(result.citations[0].url, new RegExp(citation));
    else assert.equal(result.citations, undefined);
    if (status === 'conflict') assert.equal(result.facts, undefined);
  });
}
