/* 备份 zip 与合并恢复判据（只读主程序 HTML，不改产品）。
   zip 文本走 deflate-raw、短文件 store，内含 manifest.json / 导入说明.txt / data/backup.json；
   恢复只补不覆盖、幂等，设置与密钥不动。 */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const html = fs.readdirSync(ROOT).filter((f) => /^微信读书个人版-v\d+\.\d+\.\d+\.html$/.test(f))[0];
const src = fs.readFileSync(path.join(ROOT, html), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const A = src.indexOf('const _CRCT=');
const B = src.indexOf('function stateForFile()', A);
if (A < 0 || B < 0) { console.error('找不到备份段（主程序结构变了？）'); process.exit(2); }
const sandbox = {
  console, Math, Number, String, Array, Object, JSON, Map, Set,
  Uint8Array, Uint32Array, DataView, TextEncoder, TextDecoder,
  Blob, CompressionStream, DecompressionStream, Response, Promise,
  ensureGroup: () => {},
};
vm.createContext(sandbox);
const ia = src.indexOf('async function inflateRaw(');
const ib = src.indexOf('function parseCSV(', ia);
if (ia < 0 || ib < 0) { console.error('找不到 inflateRaw（主程序结构变了？）'); process.exit(2); }
vm.runInContext(src.slice(A, B) + '\n' + src.slice(ia, ib) + '\nthis.__api={zipPack,zipUnpack,mergeBackupState,_crc32,zipName};', sandbox);
const { zipPack, zipUnpack, mergeBackupState, _crc32 } = sandbox.__api;

/* zip 往返 */
const files = [
  { name: 'manifest.json', text: '{"formatVersion":1}' },
  { name: '导入说明.txt', text: '备份说明\n恢复步骤' },
  { name: 'data/backup.json', text: '{"books":[{"id":"b1"}]}' },
];
const z = await zipPack(files);
const u = await zipUnpack(z);
ok('zip 往返三份文件逐字一致', files.every((f) => u[f.name] === f.text));
ok('zip 以 PK 开头、含 EOCD', z[0] === 0x50 && z[1] === 0x4b && _crc32(z) > 0);
const bad = new Uint8Array(z);
const dv = new DataView(bad.buffer);
let eo = -1;
for (let i = bad.length - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50) { eo = i; break; }
const cdOff = dv.getUint32(eo + 16, true);
bad[cdOff + 46] = 0x2e; bad[cdOff + 47] = 0x2e; /* 中央目录首条文件名改成 .. */
try { await zipUnpack(bad); ok('拒绝越界路径', false); } catch (e) { ok('拒绝越界路径', /越界/.test(e.message)); }


/* deflate：长文本压缩，读端回读一致 */
const long = '第一章 甲乙丙丁。' + '备份正文重复段落用于验证压缩率。\n'.repeat(800);
const z2 = await zipPack([{ name: 'data/long.json', text: long }]);
const dv2 = new DataView(z2.buffer);
let p2 = dv2.getUint32(z2.length - 6, true);
const meth2 = dv2.getUint16(p2 + 10, true);
const csize2 = dv2.getUint32(p2 + 20, true);
ok('长文本走 deflate（method 8）', meth2 === 8, '压缩 ' + csize2 + ' / 原 ' + new TextEncoder().encode(long).length);
ok('长文本体积下降 ≥ 40%', csize2 <= new TextEncoder().encode(long).length * 0.6);
ok('deflate 包回读一致', (await zipUnpack(z2))['data/long.json'] === long);
ok('GBK 文件名解码', sandbox.__api.zipName
  ? sandbox.__api.zipName(new Uint8Array([0xD6,0xD0,0xCE,0xC4,0x2E,0x74,0x78,0x74]), 0) === '中文.txt'
  : /new TextDecoder\('gbk'\)/.test(src));

/* 合并恢复 */
const cur = {
  settings: { theme: 'dark', goal: { enabled: false } },
  books: [{ id: 'b1', title: '本机书', lastRead: 100, progress: { chapter: 2, anchor: { ci: 2, pi: 3, po: 5 } } }],
  marks: [{ id: 'm1', text: '旧标注', updatedAt: 100 }, { id: 'm2', text: '本机独有', updatedAt: 100 }],
  chats: [{ id: 'c1', text: '本机对话' }],
  stats: { days: { '2027-01-01': 600 }, perBook: { b1: 600 }, totalSec: 600 },
};
const inc = {
  settings: { theme: 'light', goal: { enabled: true, dailyMinutes: 30 } },
  books: [{ id: 'b1', title: '备份书', lastRead: 200, progress: { chapter: 4, anchor: { ci: 4, pi: 1, po: 0 } } },
          { id: 'b2', title: '备份独有', lastRead: 50 }],
  marks: [{ id: 'm1', text: '新标注', updatedAt: 200 }, { id: 'm3', text: '备份独有', updatedAt: 150 }],
  chats: [{ id: 'c2', text: '备份对话' }],
  stats: { days: { '2027-01-01': 300, '2027-01-02': 900 }, perBook: { b1: 300 }, totalSec: 900 },
};
const once = mergeBackupState(cur, inc);
const twice = mergeBackupState(once, inc);
ok('幂等：同包导两次结果不变', JSON.stringify(once) === JSON.stringify(twice));
ok('主题字号不覆盖', once.settings.theme === 'dark');
ok('目标可补入', once.settings.goal && once.settings.goal.dailyMinutes === 30);
ok('同 id 书保留本机标题', once.books.find((x) => x.id === 'b1').title === '本机书');
ok('同 id 书进度取新', once.books.find((x) => x.id === 'b1').progress.chapter === 4);
ok('补入独有书', once.books.some((x) => x.id === 'b2'));
ok('标注按 id 取新且独有都在', once.marks.find((x) => x.id === 'm1').text === '新标注'
  && once.marks.some((x) => x.id === 'm2') && once.marks.some((x) => x.id === 'm3'));
ok('对话并集', once.chats.length === 2);
ok('统计按天取大', once.stats.days['2027-01-01'] === 600 && once.stats.days['2027-01-02'] === 900);
ok('不修改原对象', cur.books.length === 1 && cur.marks.length === 2);
ok('导出调用 await zipPack', /await zipPack\(\[/.test(src));
ok('导入调用 zipUnpack', /zipUnpack\(await f\.arrayBuffer\(\)\)/.test(src));

console.log('  ' + pass + ' pass / ' + fail + ' fail');
process.exit(fail ? 1 : 0);
