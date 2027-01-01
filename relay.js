/* 微信读书个人版 · 本机服务（零依赖组件）
 * 一个进程做四件事：
 *   1. 静态托管：用 http://127.0.0.1:8794 打开主程序，避开 file:// 下 IndexedDB 被禁的问题
 *   2. AI 请求代发：/?to=<完整地址> 转发到服务商，绕开浏览器 CORS
 *   3. 数据备份：/api/data/snapshot 等键落到 data/ 目录，原子写 + 保留上一份 .bak
 *   4. 健康检查：/health 与 /api/boot，供启动器和页面探测
 * 零依赖，Node.js 直接运行：node relay.js [--open]
 * 只监听 127.0.0.1；密钥由浏览器放在 Authorization 头里透传，本程序不记录、不落盘。
 * 代理默认只允许公网 https/http 目标，拒绝 localhost 与内网地址（防本机服务被当成内网跳板）。
 *
 * 访问控制（v3）：
 *   - Host 必须是 127.0.0.1:<port> / localhost:<port>（挡 DNS rebinding）；
 *   - 带 Origin 的请求只接受本机同源与 file://（Origin: null），跨站一律 403；
 *   - 数据读写与代理接口要带 X-WR-Token（启动时随机生成，写 data/.relay-token，
 *     并由 /api/boot 交给同源页面）。其它网页因此读不到快照，也不能拿它当代理。
 */
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const dns = require('dns');
const net = require('net');
const crypto = require('crypto');
const { exec } = require('child_process');

const VERSION = '3.0';
const PORT = Number(process.env.WR_RELAY_PORT || 8794);
const HOST = '127.0.0.1';
const ROOT = __dirname;
const DATA_DIR = path.resolve(process.env.WR_DATA_DIR || path.join(ROOT, 'data'));
const ALLOW_LOCAL_TARGET = process.env.WR_RELAY_ALLOW_LOCAL === '1';
const MAX_DATA_BODY = 32 * 1024 * 1024;
const DATA_KEYS = new Set(['snapshot', 'library', 'marks', 'chats', 'settings']);
const OPEN_BROWSER = process.argv.includes('--open') || process.env.WR_OPEN === '1';
const TOKEN_FILE = path.join(DATA_DIR, '.relay-token');
const TOKEN = crypto.randomBytes(16).toString('hex');

const CORS = {
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, content-type, x-relay-target, x-wr-token',
  'Access-Control-Max-Age': '86400'
};

function baseHeaders(extra) {
  return Object.assign({ 'X-Content-Type-Options': 'nosniff' }, extra || {}, CORS);
}
function send(res, code, headers, body) {
  const h = baseHeaders(headers);
  if (body == null) body = '';
  h['Content-Length'] = Buffer.byteLength(body);
  res.writeHead(code, h);
  res.end(body);
}
function sendJSON(res, code, obj) {
  send(res, code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, JSON.stringify(obj));
}

/* ---------- 访问控制 ---------- */
function allowedOriginValue(origin) {
  if (origin == null || origin === '') return '';
  const o = String(origin).toLowerCase();
  if (o === 'null') return 'null';
  if (o === 'http://127.0.0.1:' + PORT || o === 'http://localhost:' + PORT) return o;
  return null;
}
function gate(req, res) {
  const host = String(req.headers.host || '').toLowerCase();
  if (host !== ('127.0.0.1:' + PORT) && host !== ('localhost:' + PORT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('forbidden host');
    return false;
  }
  const origin = req.headers.origin;
  if (origin !== undefined) {
    const o = allowedOriginValue(origin);
    if (o === null) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('forbidden origin');
      return false;
    }
    if (o) {
      res.setHeader('Access-Control-Allow-Origin', o);
      res.setHeader('Vary', 'Origin');
    }
  }
  return true;
}
function hasToken(req) {
  const t = String(req.headers['x-wr-token'] || '');
  if (t.length !== TOKEN.length) return false;
  try { return crypto.timingSafeEqual(Buffer.from(t), Buffer.from(TOKEN)); } catch (e) { return false; }
}
function requireToken(req, res) {
  if (hasToken(req)) return true;
  sendJSON(res, 401, { ok: false, error: 'token required' });
  return false;
}

/* ---------- 静态文件 ---------- */
function findHtml() {
  const preferred = ['微信读书个人版-v1.0.4.html', '微信读书个人版.html', 'index.html'];
  for (const name of preferred) {
    const p = path.join(ROOT, name);
    if (fs.existsSync(p)) return p;
  }
  try {
    const list = fs.readdirSync(ROOT).filter(f => /\.html?$/i.test(f));
    const named = list.find(f => /^微信读书个人版/.test(f));
    if (named) return path.join(ROOT, named);
    if (list.length) return path.join(ROOT, list[0]);
  } catch (e) {}
  return null;
}
function serveHtml(res) {
  const file = findHtml();
  if (!file) return send(res, 404, { 'Content-Type': 'text/plain; charset=utf-8' }, '未找到主程序 HTML：请把 relay.js 和主程序 HTML 放在同一目录。');
  let buf;
  try { buf = fs.readFileSync(file); }
  catch (e) { return send(res, 500, { 'Content-Type': 'text/plain; charset=utf-8' }, '读取主程序失败：' + e.message); }
  const h = baseHeaders({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  h['Content-Length'] = buf.length;
  res.writeHead(200, h);
  res.end(buf);
}

/* ---------- 数据备份 ---------- */
function dataFile(key) { return path.join(DATA_DIR, key + '.json'); }
function ensureDataDir() { fs.mkdirSync(DATA_DIR, { recursive: true }); }
function bootLog(stage, msg) {
  try {
    const dir = path.join(DATA_DIR, 'logs');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'boot.log');
    const line = new Date().toISOString() + ' [' + stage + '] ' + msg + '\n';
    if (fs.existsSync(file) && fs.statSync(file).size > 200000) fs.writeFileSync(file, '', 'utf8');
    fs.appendFileSync(file, line, 'utf8');
  } catch (e) {}
}
function writeDataMarker() {
  fs.writeFileSync(path.join(DATA_DIR, '.wr-data'),
    JSON.stringify({ app: 'weread-personal', kind: 'data', version: VERSION }, null, 2) + '\n', 'utf8');
}
function probeDataDir() {
  ensureDataDir();
  writeDataMarker();
  const probe = path.join(DATA_DIR, '.probe-' + process.pid);
  fs.writeFileSync(probe, 'ok', 'utf8');
  fs.unlinkSync(probe);
  bootLog('probe', 'data dir writable: ' + DATA_DIR);
}
function writeTokenFile() {
  ensureDataDir();
  fs.writeFileSync(TOKEN_FILE, TOKEN + '\n', { encoding: 'utf8', mode: 0o600 });
  try { fs.chmodSync(TOKEN_FILE, 0o600); } catch (e) {}
}
function listData() {
  const out = {};
  try {
    for (const key of DATA_KEYS) {
      const f = dataFile(key);
      try { const st = fs.statSync(f); out[key] = { bytes: st.size, savedAt: st.mtimeMs }; } catch (e) {}
    }
  } catch (e) {}
  return out;
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0, done = false;
    req.on('data', c => {
      if (done) return;
      size += c.length;
      if (size > limit) { done = true; const err = new Error('body too large'); err.code = 'E_TOO_LARGE'; reject(err); return; }
      chunks.push(c);
    });
    req.on('end', () => { if (!done) { done = true; resolve(Buffer.concat(chunks).toString('utf8')); } });
    req.on('error', e => { if (!done) { done = true; reject(e); } });
  });
}
function atomicWrite(file, text) {
  ensureDataDir();
  const tmp = file + '.tmp-' + process.pid + '-' + Date.now();
  fs.writeFileSync(tmp, text, 'utf8');
  try {
    if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak');
    fs.renameSync(tmp, file);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (_) {}
    throw e;
  }
}

/* ---------- 代理 ---------- */
const hostCache = new Map();
function ipIsPrivate(ip) {
  if (net.isIPv4(ip)) {
    const p = ip.split('.').map(Number);
    if (p[0] === 10 || p[0] === 127 || p[0] === 0) return true;
    if (p[0] === 169 && p[1] === 254) return true;
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
    if (p[0] === 192 && p[1] === 168) return true;
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
    return false;
  }
  const s = ip.toLowerCase();
  if (s === '::1' || s === '::') return true;
  if (/^f[cd][0-9a-f]{2}:/.test(s)) return true;   /* fc00::/7 */
  if (/^fe[89ab][0-9a-f]:/.test(s)) return true;   /* fe80::/10 */
  if (s.startsWith('::ffff:')) return ipIsPrivate(s.slice(7));
  return false;
}
async function assertSafeTarget(u) {
  if (!/^https?:$/.test(u.protocol)) throw new Error('只支持 http/https');
  if (u.username || u.password) throw new Error('目标地址不允许携带账号密码');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (ALLOW_LOCAL_TARGET) return null;
  const cached = hostCache.get(host);
  if (cached && cached.exp > Date.now()) {
    if (!cached.ok) throw new Error(cached.msg);
    return cached.pin || null;
  }
  const fail = msg => { hostCache.set(host, { ok: false, msg, exp: Date.now() + 60000 }); throw new Error(msg); };
  if (/^localhost$/i.test(host)) fail('拒绝代理到 localhost（本机服务不充当中转跳板）');
  if (net.isIP(host)) {
    if (ipIsPrivate(host)) fail('拒绝代理到内网地址');
    return { address: host, family: net.isIPv6(host) ? 6 : 4 };
  }
  let addrs;
  try { addrs = await dns.promises.lookup(host, { all: true }); }
  catch (e) { fail('域名解析失败：' + host); }
  if (!addrs || !addrs.length) fail('域名解析失败：' + host);
  if (addrs.some(a => ipIsPrivate(a.address))) fail('拒绝代理到内网地址：' + host);
  const pin = { address: addrs[0].address, family: addrs[0].family };
  hostCache.set(host, { ok: true, exp: Date.now() + 60000, pin });
  return pin;
}
function proxyRequest(req, res, targetUrl) {
  let u;
  try { u = new URL(targetUrl); }
  catch (e) { return send(res, 400, { 'Content-Type': 'text/plain; charset=utf-8' }, 'bad target'); }
  assertSafeTarget(u).then(pin => {
    const mod = u.protocol === 'https:' ? https : http;
    const host = u.hostname.replace(/^\[|\]$/g, '');
    const headers = Object.assign({}, req.headers);
    delete headers['x-relay-target'];
    delete headers['x-wr-token'];
    delete headers['host'];
    delete headers['content-length'];
    delete headers['origin'];
    delete headers['referer'];
    const up = mod.request({
      protocol: u.protocol,
      hostname: host,
      port: u.port || undefined,
      path: u.pathname + u.search,
      method: req.method,
      headers: headers,
      timeout: 180000,
      lookup: pin ? (h, o, cb) => cb(null, pin.address, pin.family) : undefined
    }, upRes => {
      const outHeaders = {};
      for (const k of Object.keys(upRes.headers || {})) {
        if (/^access-control-/i.test(k) || /^vary$/i.test(k)) continue;
        if (/^(connection|keep-alive|transfer-encoding|upgrade|proxy-)/i.test(k)) continue;
        outHeaders[k] = upRes.headers[k];
      }
      try { res.writeHead(upRes.statusCode || 502, baseHeaders(outHeaders)); } catch (e) {}
      upRes.pipe(res);
    });
    up.on('timeout', () => { up.destroy(new Error('上游超时')); });
    up.on('error', e => {
      try {
        if (!res.headersSent) send(res, 502, { 'Content-Type': 'text/plain; charset=utf-8' }, 'relay error: ' + e.message);
        else res.end();
      } catch (_) {}
    });
    req.pipe(up);
  }).catch(e => {
    send(res, 403, { 'Content-Type': 'text/plain; charset=utf-8' }, 'relay blocked: ' + e.message);
  });
}

/* ---------- 路由 ---------- */
async function handle(req, res) {
  if (!gate(req, res)) return;
  if (req.method === 'OPTIONS') return send(res, 204, {}, '');
  const url = new URL(req.url, 'http://' + HOST + ':' + PORT);
  const pathname = url.pathname;

  if (pathname === '/health') {
    return sendJSON(res, 200, {
      ok: true, service: 'weread-personal', version: VERSION, port: PORT,
      html: findHtml() ? path.basename(findHtml()) : '', dataDir: DATA_DIR, data: listData()
    });
  }
  if (pathname === '/api/boot') {
    return sendJSON(res, 200, {
      ok: true, service: 'weread-personal', version: VERSION, dataDir: DATA_DIR, keys: Array.from(DATA_KEYS),
      snapshot: listData().snapshot || null, token: TOKEN
    });
  }
  if (pathname === '/api/data' && req.method === 'GET') {
    if (!requireToken(req, res)) return;
    return sendJSON(res, 200, { ok: true, dataDir: DATA_DIR, keys: listData() });
  }
  const m = /^\/api\/data\/([A-Za-z0-9_-]{1,32})$/.exec(pathname);
  if (m) {
    if (!requireToken(req, res)) return;
    const key = m[1];
    if (!DATA_KEYS.has(key)) return sendJSON(res, 400, { ok: false, error: 'key not allowed' });
    const file = dataFile(key);
    if (req.method === 'GET') {
      try {
        const text = fs.readFileSync(file, 'utf8');
        return send(res, 200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, text);
      } catch (e) { return sendJSON(res, 404, { ok: false, error: 'not found' }); }
    }
    if (req.method === 'PUT' || req.method === 'POST') {
      let body;
      try { body = await readBody(req, MAX_DATA_BODY); }
      catch (e) {
        if (e.code === 'E_TOO_LARGE') { sendJSON(res, 413, { ok: false, error: 'body too large' }); return req.destroy(); }
        return sendJSON(res, 400, { ok: false, error: e.message });
      }
      try { JSON.parse(body); } catch (e) { return sendJSON(res, 400, { ok: false, error: 'invalid JSON' }); }
      try {
        atomicWrite(file, body);
        return sendJSON(res, 200, { ok: true, key, bytes: Buffer.byteLength(body), savedAt: Date.now() });
      } catch (e) { return sendJSON(res, 500, { ok: false, error: e.message }); }
    }
    if (req.method === 'DELETE') {
      try { fs.unlinkSync(file); } catch (e) {}
      return sendJSON(res, 200, { ok: true });
    }
    return sendJSON(res, 405, { ok: false, error: 'method not allowed' });
  }

  /* AI 代理：新方式 /?to=<完整地址>，兼容旧方式 X-Relay-Target + 原路径。
     要求 X-WR-Token：其它网页拿不到令牌，也就不能把本机服务当公网代理用。 */
  const to = url.searchParams.get('to');
  const legacy = String(req.headers['x-relay-target'] || '');
  if (to || legacy) {
    if (!requireToken(req, res)) return;
    if (to) return proxyRequest(req, res, to);
    let origin = legacy;
    if (!/^https?:\/\//i.test(origin)) origin = 'https://' + origin;
    return proxyRequest(req, res, origin.replace(/\/+$/, '') + req.url);
  }

  if (pathname === '/' || pathname === '/index.html') return serveHtml(res);
  if (pathname === '/relay.js') {
    try {
      const src = fs.readFileSync(__filename);
      const h = baseHeaders({ 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': 'attachment; filename="relay.js"' });
      h['Content-Length'] = src.length;
      res.writeHead(200, h); res.end(src);
    } catch (e) { send(res, 500, {}, 'read self failed'); }
    return;
  }
  if (pathname === '/favicon.ico') return send(res, 204, {}, '');
  send(res, 404, { 'Content-Type': 'text/plain; charset=utf-8' }, 'not found');
}

/* ---------- 启动 ---------- */
function openBrowser(url) {
  const cmd = process.platform === 'win32' ? 'start "" "' + url + '"'
    : process.platform === 'darwin' ? 'open "' + url + '"'
    : 'xdg-open "' + url + '"';
  exec(cmd, () => {});
}
const server = http.createServer((req, res) => {
  handle(req, res).catch(e => {
    try { if (!res.headersSent) sendJSON(res, 500, { ok: false, error: e.message }); } catch (_) {}
  });
});
server.on('error', e => {
  if (e.code === 'EADDRINUSE') {
    http.get('http://' + HOST + ':' + PORT + '/health', r => {
      let b = ''; r.on('data', d => b += d); r.on('end', () => {
        if (/weread-personal/.test(b)) {
          console.log('[OK] 本机服务已在运行，无需重复启动：http://' + HOST + ':' + PORT + '/');
          if (OPEN_BROWSER) openBrowser('http://' + HOST + ':' + PORT + '/');
        } else {
          console.error('[WARN] 端口 ' + PORT + ' 已被其它程序占用，请关闭它或设置 WR_RELAY_PORT。');
        }
        process.exit(0);
      });
    }).on('error', () => { console.error('[WARN] 端口 ' + PORT + ' 已被占用；可能本机服务正在启动中。'); process.exit(0); });
    return;
  }
  console.error('[ERR] 本机服务启动失败：' + e.message);
  process.exit(1);
});
try { probeDataDir(); writeTokenFile(); }
catch (e) {
  console.error('[ERR] 数据目录不可写：' + e.message + '。把整个文件夹移到可写位置（例如 D 盘）后重试。');
  process.exit(1);
}
bootLog('start', 'relay ' + VERSION + ' on ' + HOST + ':' + PORT);
server.listen(PORT, HOST, () => {
  bootLog('listen', 'http://' + HOST + ':' + PORT + '/');
  const html = findHtml();
  console.log('[OK] 微信读书个人版本机服务已启动：http://' + HOST + ':' + PORT + '/');
  console.log('[OK] 主程序：' + (html ? path.basename(html) : '未找到（把 HTML 放到同目录）'));
  console.log('[OK] 数据目录：' + DATA_DIR);
  console.log('[OK] 仅监听回环地址，关掉窗口即停止。');
  if (OPEN_BROWSER) openBrowser('http://' + HOST + ':' + PORT + '/');
});
