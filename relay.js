/* 微信读书个人版 · 本机转发机（零依赖组件）
 * 用途：浏览器直连部分服务商时会被 CORS 预检拦截，本转发机把 /api/... 原样透传到 X-Relay-Target 指定站点。
 * 零依赖，Node.js 直接运行：node relay.js   （默认监听 127.0.0.1:8794）
 * 密钥由浏览器放在 Authorization 头里透传，本程序不记录、不落盘。
 */
'use strict';
const http = require('http');
const https = require('https');

const PORT = Number(process.env.WR_RELAY_PORT || 8794);
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, content-type, x-relay-target',
  'Access-Control-Max-Age': '86400'
};

function send(res, code, headers, body) {
  res.writeHead(code, Object.assign({}, headers || {}, CORS));
  res.end(body || '');
}

function handle(req, res) {
  if (req.method === 'OPTIONS') return send(res, 204, {}, '');
  if (req.url === '/health' || req.url === '/') {
    return send(res, 200, { 'Content-Type': 'text/plain; charset=utf-8' }, 'weread-relay ok port ' + PORT);
  }
  const rawTarget = String(req.headers['x-relay-target'] || '');
  if (!rawTarget) return send(res, 400, { 'Content-Type': 'text/plain; charset=utf-8' }, 'missing X-Relay-Target header');
  let target = rawTarget;
  if (!/^https?:\/\//i.test(target)) target = 'https://' + target;
  let u;
  try {
    u = new URL(target.replace(/\/+$/, '') + (req.url || '/'));
  } catch (e) {
    return send(res, 400, { 'Content-Type': 'text/plain; charset=utf-8' }, 'bad target');
  }
  const mod = u.protocol === 'https:' ? https : http;
  const headers = Object.assign({}, req.headers);
  delete headers['x-relay-target'];
  delete headers.host;
  delete headers['content-length']; // 让 Node 按实际管道长度设置，避免流式分块长度不一致
  const up = mod.request({
    protocol: u.protocol,
    hostname: u.hostname,
    port: u.port || undefined,
    path: u.pathname + u.search,
    method: req.method,
    headers: headers,
    rejectUnauthorized: false
  }, upRes => {
    // 上游可能自带 Access-Control-Allow-Origin，合并会变成重复头导致浏览器 CORS 失败。
    // 统一由本转发机重写 CORS 头：先剔除上游所有 CORS 相关头，再写入本机的单一允许源。
    const outHeaders = {};
    for (const k of Object.keys(upRes.headers || {})) {
      if (/^access-control-/i.test(k) || /^vary$/i.test(k)) continue;
      outHeaders[k] = upRes.headers[k];
    }
    try { res.writeHead(upRes.statusCode || 502, Object.assign(outHeaders, CORS)); } catch (e) {}
    upRes.pipe(res);
  });
  up.on('error', e => {
    try {
      if (!res.headersSent) res.writeHead(502, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, CORS));
      res.end('relay error: ' + e.message);
    } catch (_) {}
  });
  req.pipe(up);
}

const server = http.createServer(handle);
server.on('error', e => {
  if (e.code === 'EADDRINUSE') {
    console.error('[WARN] 端口 ' + PORT + ' 已被占用（可能转发机已在运行），无需重复启动。');
    process.exit(0);
  }
  console.error('[ERR] 转发机启动失败：' + e.message);
  process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => {
  console.log('[OK] 微信读书个人版本机转发机已启动：http://127.0.0.1:' + PORT + '/health');
  console.log('[OK] 仅监听回环地址，按 Ctrl+C 停止。');
});
