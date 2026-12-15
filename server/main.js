'use strict';

// 点菜宝 · Node 服务入口
// 端口、语言、可写目录都由平台通过环境变量注入，代码里不写死。

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const { DATA_DIR, UPLOAD_DIR, DB_FILE } = require('./db');
require('./bootstrap');
const { sendJson, failRes, ApiError } = require('./lib/util');
const customerApi = require('./api/customer');
const adminApi = require('./api/admin');

const APP_ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(APP_ROOT, 'public');
const PORT = Number(process.env.TOPARROW_APP_PORT || 7788);
const HOST = '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

function sendFile(res, filePath, cacheSeconds) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': cacheSeconds ? `public, max-age=${cacheSeconds}` : 'no-cache'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

// 解析 public 下的静态文件，挡住 ../ 越界
function resolveIn(dir, urlPath) {
  let rel = decodeURIComponent(urlPath.split('?')[0]);
  if (rel.endsWith('/')) rel += 'index.html';
  const target = path.normalize(path.join(dir, rel));
  if (!target.startsWith(dir + path.sep) && target !== dir) return null;
  return target;
}

async function handleApi(req, res, url, method) {
  try {
    let handled = await customerApi.handle(req, res, url, method);
    if (handled === false) handled = await adminApi.handle(req, res, url, method);
    if (handled === false) {
      sendJson(res, 404, { code: 1004, message: '接口不存在', data: null });
    }
  } catch (err) {
    failRes(res, err);
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = url.pathname;
  const method = req.method || 'GET';

  // 平台健康检查
  if (pathname === '/__health') {
    sendJson(res, 200, {
      ok: true,
      app: 'diancaibao',
      dataDir: DATA_DIR,
      db: fs.existsSync(DB_FILE)
    });
    return;
  }

  if (pathname.startsWith('/api/')) {
    await handleApi(req, res, url, method);
    return;
  }

  // 菜品图片：只从 TOPARROW_DATA_DIR 里读
  if (pathname.startsWith('/upload/')) {
    const file = resolveIn(UPLOAD_DIR, pathname.replace('/upload/', ''));
    if (!file) {
      res.writeHead(403).end();
      return;
    }
    sendFile(res, file, 2592000);
    return;
  }

  // 应用图标放在应用根目录（打包与平台都用它），启动页也引这张
  if (pathname === '/icon.png' || pathname === '/favicon.ico') {
    sendFile(res, path.join(APP_ROOT, 'icon.png'), 3600);
    return;
  }

  if (method !== 'GET' && method !== 'HEAD') {
    sendJson(res, 405, { code: 1001, message: '方法不允许', data: null });
    return;
  }

  // 两个前端都是 hash 路由，目录请求都回到各自的 index.html
  if (pathname === '/admin' || pathname === '/admin/') {
    sendFile(res, path.join(PUBLIC_DIR, 'admin', 'index.html'));
    return;
  }
  if (pathname === '/customer' || pathname === '/customer/') {
    sendFile(res, path.join(PUBLIC_DIR, 'customer', 'index.html'));
    return;
  }

  const file = resolveIn(PUBLIC_DIR, pathname === '/' ? '/index.html' : pathname);
  if (!file) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }
  sendFile(res, file);
});

server.listen(PORT, HOST, () => {
  console.log(`[diancaibao] http://${HOST}:${PORT}`);
  console.log(`[diancaibao] data dir: ${DATA_DIR}`);
});