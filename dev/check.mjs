#!/usr/bin/env node
/* 交付前自检：版本号、内嵌服务脚本、HTML/TXT 一致、文档引用与校验和。
 * 用法：node dev/check.mjs
 * 退出码 0 全部通过；1 有失败项。零依赖，Node 18+。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0;
const fails = [];
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fails.push(name + (detail ? ' — ' + detail : '')); console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
}
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(ROOT, rel)); }
function sha256(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
function md5(buf) { return crypto.createHash('md5').update(buf).digest('hex'); }

console.log('微信读书个人版 · 自检');

/* 1. 主程序文件名与版本 */
const htmlFiles = fs.readdirSync(ROOT).filter(f => /^微信读书个人版-v\d+\.\d+\.\d+\.html$/.test(f));
ok('仓库根只有一份主程序 HTML', htmlFiles.length === 1, htmlFiles.join(', '));
if (htmlFiles.length !== 1) { report(); }
const htmlName = htmlFiles[0];
const version = htmlName.match(/v(\d+\.\d+\.\d+)\.html$/)[1];
const txtName = htmlName.replace(/\.html$/, '.txt');
const html = read(htmlName);
console.log('  版本 ' + version + ' · ' + htmlName);

/* 2. HTML 与 TXT 完全一致 */
ok('同名 TXT 存在', exists(txtName), txtName);
if (exists(txtName)) {
  const txt = read(txtName);
  ok('HTML 与 TXT 内容一致', txt === html, 'TXT ' + Buffer.byteLength(txt) + ' / HTML ' + Buffer.byteLength(html));
}
ok('APP_VERSION 与文件名一致', html.includes("const APP_VERSION='" + version + "';"));

/* 3. 内嵌 RELAY_JS 与 relay.js 一致 */
const relay = read('relay.js');
const m = html.match(/const RELAY_JS=("(?:[^"\\]|\\.)*");/s);
ok('HTML 内嵌 RELAY_JS', !!m);
if (m) {
  let embedded = '';
  try { embedded = JSON.parse(m[1]); } catch (e) { embedded = ''; }
  ok('内嵌 RELAY_JS 与 relay.js 一致', embedded === relay,
    embedded ? '长度 ' + [...embedded].length + ' / ' + [...relay].length : '无法解析字面量');
}
ok('relay.js 版本为 3.x', /const VERSION = '3\.\d+';/.test(relay));
ok('relay.js 首选当前版本 HTML', relay.includes("'" + htmlName + "'"));

/* 4. 访问控制链路 */
ok('relay.js 有网关与令牌校验', relay.includes('function gate(req, res)') && relay.includes('function requireToken(req, res)') && relay.includes("x-wr-token"));
ok('relay.js 的 /api/boot 下发令牌', /\/api\/boot[\s\S]{0,400}token: TOKEN/.test(relay));
ok('页面探测服务时记录令牌', html.includes('svc.token=String(j.token||\'\')'));
ok('页面数据请求带令牌', html.includes('function svcAuth(h)') && html.includes("o['X-WR-Token']=svc.token"));
ok('页面代理请求走 svcAuth', /function svcProxyFetch[\s\S]{0,300}svcAuth\(/.test(html));
ok('页面恢复/镜像/清空都带令牌',
  /api\/data\/snapshot'\),\{cache:'no-store',headers:svcAuth\(\)\}/.test(html) &&
  /method:'PUT',headers:svcAuth\(\{'Content-Type':'application\/json'\}\)/.test(html) &&
  /method:'DELETE',headers:svcAuth\(\)/.test(html));

/* 5. relay.js 语法 */
try {
  const tmp = path.join(os.tmpdir(), 'wr-check-relay-' + process.pid + '.js');
  fs.writeFileSync(tmp, relay, 'utf8');
  execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
  fs.unlinkSync(tmp);
  ok('relay.js 语法通过 node --check', true);
} catch (e) {
  ok('relay.js 语法通过 node --check', false, String(e.stderr || e.message).slice(0, 120));
}

/* 5b. 页面脚本语法 */
try {
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  if (!scripts.length) throw new Error('页面里没有 script');
  const tmp = path.join(os.tmpdir(), 'wr-check-page-' + process.pid + '.js');
  fs.writeFileSync(tmp, scripts.join('\n;\n'), 'utf8');
  execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
  fs.unlinkSync(tmp);
  ok('页面脚本语法通过 node --check', true);
} catch (e) {
  ok('页面脚本语法通过 node --check', false, String(e.stderr || e.message).slice(0, 120));
}

/* 6. 文档与配置引用 */
const readme = read('README.md');
const faq = read('docs/FAQ.md');
const htmlMd5 = md5(Buffer.from(html, 'utf8'));
const assetBase = 'weread-personal-v' + version;
ok('README 引用当前 HTML 文件名', readme.includes(htmlName));
ok('README 引用当前三个资产名',
  readme.includes(assetBase + '.html') && readme.includes(assetBase + '.zip') && readme.includes(assetBase + '-Windows-Green-Portable-Tauri.zip'));
ok('README 的 MD5 与成品一致', readme.includes(htmlMd5), '实际 ' + htmlMd5);
ok('README 声明内置免费模型可能失效', /随时可能失效/.test(readme) && /换成自己的服务商和密钥/.test(readme));
ok('FAQ 引用当前版本', faq.includes(htmlName) && faq.includes('certutil -hashfile ' + assetBase + '.zip'));
ok('FAQ 声明内置免费模型可能失效', /随时可能|彻底不能用/.test(faq) && /换成自己的服务商和密钥/.test(faq));
ok('FAQ 说明本机服务令牌', /\.relay-token/.test(faq));
const conf = JSON.parse(read('desktop/tauri/tauri.conf.json'));
ok('tauri.conf.json 版本与成品一致', conf.version === version, '配置 ' + conf.version);
ok('桌面壳 README 引用当前 HTML 文件名', read('desktop/tauri/README.md').includes(htmlName));
ok('桌面包 README 声明免费模型可能失效', /随时可能限流/.test(read('desktop/tauri/pkg/README.md')));
ok('桌面包使用说明放到 V' + version, read('desktop/tauri/pkg/使用说明.md').includes('V' + version));
if (exists('desktop/tauri/dist/index.html')) {
  ok('desktop/tauri/dist/index.html 与成品一致', read('desktop/tauri/dist/index.html') === html);
}

/* 7. 校验和文件（dist 不入库，存在才核） */
const sumsName = 'SHA256SUMS.txt';
const map = new Map();
if (exists(sumsName)) {
  const lines = read(sumsName).trim().split(/\r?\n/).filter(Boolean);
  for (const l of lines) {
    const mm = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(l.trim());
    if (mm) map.set(mm[2], mm[1]);
  }
  const expected = [assetBase + '.html', assetBase + '.zip', assetBase + '-Windows-Green-Portable-Tauri.zip'];
  for (const name of expected) ok('SHA256SUMS 含 ' + name, map.has(name));
  for (const [name, hash] of map) {
    ok('SHA256SUMS 文件名与当前版本一致：' + name, name.startsWith(assetBase));
    if (exists(path.join('dist', name))) {
      ok('dist/' + name + ' 的 SHA256 匹配', sha256(path.join('dist', name)) === hash);
    }
  }
} else {
  console.log('  skip 根目录无 SHA256SUMS.txt（发布资产时生成）');
}

/* 8. 发版一致性：页面指纹、行数/字节、dist 资产与版本 */
const htmlBuf = fs.readFileSync(path.join(ROOT, htmlName));
const htmlSha256 = crypto.createHash('sha256').update(htmlBuf).digest('hex');
const htmlLines = htmlBuf.toString('utf8').split('\n').length - 1;
const htmlBytes = htmlBuf.length;
console.log('  成品 ' + htmlLines + ' 行 / ' + htmlBytes + ' 字节 · SHA256 ' + htmlSha256);
ok('README 的 MD5 与成品一致', readme.includes('主程序 MD5：`' + htmlMd5 + '`'), '实际 ' + htmlMd5);
ok('桌面包 README 版本与成品一致', read('desktop/tauri/pkg/README.md').includes('V' + version), '版本 ' + version);
const distDir = path.join(ROOT, 'dist');
const expectedDist = [assetBase + '.html', assetBase + '.zip', assetBase + '-Windows-Green-Portable-Tauri.zip', 'SHA256SUMS.txt'];
if (exists('dist')) {
  const actualDist = fs.readdirSync(distDir).filter((f) => fs.statSync(path.join(distDir, f)).isFile()).sort();
  ok('dist 无清单外旧文件', actualDist.every((f) => expectedDist.includes(f)), actualDist.filter((f) => !expectedDist.includes(f)).join(', '));
  if (exists('dist/SHA256SUMS.txt')) {
    ok('dist/SHA256SUMS.txt 与根 SHA256SUMS.txt 一致', read('dist/SHA256SUMS.txt') === read('SHA256SUMS.txt'));
  }
  ok('SHA256SUMS 含页面 SHA256', map.get(assetBase + '.html') === htmlSha256, '实算 ' + htmlSha256);
  const distHtml = path.join(distDir, assetBase + '.html');
  ok('dist/' + assetBase + '.html 与成品一致', fs.existsSync(distHtml) && sha256(distHtml) === htmlSha256);
}

/* 9. 续读锚点回归 */
for (const [name, rel] of [['续读锚点回归', 'dev/tool/tests/anchor.test.mjs'],
                          ['备份 zip 与合并回归', 'dev/tool/tests/backup-merge.test.mjs'],
                          ['导入解析与数据目录回归', 'dev/tool/tests/import-relay.test.mjs']]) {
  try {
    const out = execFileSync(process.execPath, [path.join(ROOT, rel)], { encoding: 'utf8', stdio: 'pipe' });
    ok(name + '通过', true, out.trim().split('\n').pop());
  } catch (e) {
    ok(name + '通过', false, String(e.stdout || e.stderr || e.message).trim().split('\n').slice(-3).join(' | '));
  }
}

report();

function report() {
  console.log('');
  if (fails.length) {
    console.log('结果：' + pass + ' 通过，' + fails.length + ' 失败');
    for (const f of fails) console.log('  - ' + f);
    process.exit(1);
  }
  console.log('结果：' + pass + ' 通过，0 失败');
  process.exit(0);
}
