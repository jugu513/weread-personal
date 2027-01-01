/* 续读锚点判据（只读主程序 HTML，不改产品）。
   进度锚 = (章 ci, 段 pi, 段内字符 po)：排页时把首段在 po 处劈开，
   首屏首字就是上次读到的位置；data-pi 保留原段号，标注不漂。 */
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

const A = src.indexOf('function chapterHTML(ch,find,startAt){');
const B = src.indexOf('function locateFind(){', A);
if (A < 0 || B < 0) { console.error('找不到 chapterHTML（主程序结构变了？）'); process.exit(2); }
const sandbox = {
  esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'),
  applyAnnMarks: (s, pi) => s,
  highlightFindInHTML: (s) => s,
  markText: (s) => s,
  ic: () => '',
  console, Math, Number, String, Array, Object, JSON,
};
vm.createContext(sandbox);
vm.runInContext(src.slice(A, B) + '\nthis.__chapterHTML = chapterHTML;', sandbox);
const chapterHTML = sandbox.__chapterHTML;

const ch = { title: '第一章', content: '甲段内容一二三四五六。\n\n乙段内容七八九十。\n\n丙段内容十一十二。' };
const full = chapterHTML(ch, '', null);
ok('无锚点排全章', (full.match(/<p data-pi=/g) || []).length === 3 && full.includes('甲段内容一二三四五六。'));
const fromMid = chapterHTML(ch, '', { ci: 0, pi: 1, po: 4 });
ok('锚点从指定段与字符起排', fromMid.includes('<p data-pi="1">七八九十。</p>'), fromMid.slice(0, 140));
ok('锚点保留原段号', fromMid.includes('data-pi="1"') && fromMid.includes('data-pi="2"') && !fromMid.includes('data-pi="0"'));
ok('锚点前的段不渲染', !fromMid.includes('甲段内容'));
ok('越界 pi 退回章首', chapterHTML(ch, '', { ci: 0, pi: 99, po: 3 }) === full);
ok('po 超过段长被夹到段尾', !chapterHTML(ch, '', { ci: 0, pi: 1, po: 999 }).includes('七八九十'));

/* 源码契约：写入、恢复、重排、老数据回退 */
ok('persistPage 写 anchor 并同步 _anchorStart', /reader\._anchorStart=anchor;[\s\S]{0,200}b\.progress=\{[^}]*anchor\}/.test(src));
ok('buildPages 按 _anchorStart 排页', /chapterHTML\(ch,reader\.find\|\|'',_st\)/.test(src));
ok('openBook 读老进度 anchor', /const _a=b\.progress&&b\.progress\.anchor;/.test(src));
ok('切章清锚点', /reader\._anchorStart=null;/.test(src));
ok('进度条刷新不丢 anchor', /anchor:\(b\.progress&&b\.progress\.anchor\)/.test(src));
ok('Range 二分取字符偏移', /function charOffsetAtX\(p,bound\)/.test(src));

console.log('  ' + pass + ' pass / ' + fail + ' fail');
process.exit(fail ? 1 : 0);
