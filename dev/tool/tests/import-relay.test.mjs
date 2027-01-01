/* 导入解析与数据目录判据（只读主程序与 relay.js）。
   首章版权页按命中数剥离，正文前目录区按重复短章跳过；
   本机服务启动前写 .wr-data 标记与写探针，分阶段记 logs/boot.log。 */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const htmlName = fs.readdirSync(ROOT).filter((f) => /^微信读书个人版-v\d+\.\d+\.\d+\.html$/.test(f))[0];
const src = fs.readFileSync(path.join(ROOT, htmlName), 'utf8');
const relay = fs.readFileSync(path.join(ROOT, 'relay.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

/* 1. 导入解析：抽 stripCopyrightHead / dropTocHead / splitTxt */
const A = src.indexOf('/* 首章版权页剥离');
const B = src.indexOf('function splitTxtRaw(', A);
if (A < 0 || B < 0) { console.error('找不到导入解析段（主程序结构变了？）'); process.exit(2); }
const sb = { console, Math, Number, String, Array, Object, JSON, Set, RegExp };
vm.createContext(sb);
vm.runInContext(src.slice(A, B) + '\nthis.__api={stripCopyrightHead,dropTocHead};', sb);
const { stripCopyrightHead, dropTocHead } = sb.__api;

const COPY = {
  title: '第一章 初见',
  content: ['版权所有，翻印必究', 'ISBN 978-7-0000-0000-0', '字数：120 千字', '开本：710×1000', '定价：39.00 元', '第一章 初见', '正文第一段。', '正文第二段。'].join('\n'),
};
const stripped = stripCopyrightHead([COPY]);
ok('版权页被剥离', stripped[0].content === '第一章 初见\n正文第一段。\n正文第二段。');
const PLAIN = { title: '第一章 初见', content: '正文第一段。\n正文第二段。' };
ok('无版权页原样返回', stripCopyrightHead([PLAIN])[0] === PLAIN);
const ONE = { title: '第一章', content: '版权所有\n正文第一段。\n正文第二段。' };
ok('仅命中一项不剥', stripCopyrightHead([ONE])[0] === ONE);
const ALLCOPY = { title: '第一章', content: '版权所有\nISBN 123\n字数 100\n定价 20' };
ok('剥完不留空章时原样返回', stripCopyrightHead([ALLCOPY])[0] === ALLCOPY);

const TOC = [
  { title: '第一章 初见', content: '1' },
  { title: '第二章 风起', content: '12' },
  { title: '第三章 雨落', content: '25' },
  { title: '第一章 初见', content: '正文第一段。' },
  { title: '第二章 风起', content: '正文第二段。' },
  { title: '第三章 雨落', content: '正文第三段。' },
];
const dropped = dropTocHead(TOC);
ok('正文前目录区跳过', dropped.length === 3 && dropped[0].content === '正文第一段。');
const NO_TOC = [
  { title: '第一章 初见', content: '很短的正文' },
  { title: '第二章 风起', content: '正文第二段。' },
  { title: '第三章 雨落', content: '正文第三段。' },
  { title: '第四章 云散', content: '正文第四段。' },
];
ok('无重复标题不误删', dropTocHead(NO_TOC) === NO_TOC);
ok('Worker 依赖包含三个新函数', /splitTxtRaw,stripCopyrightHead,dropTocHead/.test(src));

/* 2. relay.js 数据目录标记与写探针 */
ok('写 .wr-data 标记', /'\.wr-data'[\s\S]{0,180}kind: 'data'/.test(relay));
ok('启动前写探针', /function probeDataDir\(\)/.test(relay) && /try \{ probeDataDir\(\); writeTokenFile\(\); \}/.test(relay));
ok('分阶段记 boot.log', /function bootLog\(stage, msg\)/.test(relay) && /bootLog\('probe'/.test(relay)
  && /bootLog\('start'/.test(relay) && /bootLog\('listen'/.test(relay));
ok('不可写提示移文件夹', /把整个文件夹移到可写位置/.test(relay));
const m = src.match(/const RELAY_JS=("(?:[^"\\]|\\.)*");/s);
ok('内嵌 RELAY_JS 与 relay.js 一致', !!m && JSON.parse(m[1]) === relay);

console.log('  ' + pass + ' pass / ' + fail + ' fail');
process.exit(fail ? 1 : 0);
