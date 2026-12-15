'use strict';

const crypto = require('node:crypto');

// ---------- 时间 ----------
// 全库统一写本地时间字符串，避免 SQLite 的 CURRENT_TIMESTAMP 变成 UTC
function pad(n) {
  return String(n).padStart(2, '0');
}

function fmt(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
         `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function nowStr() {
  return fmt(new Date());
}

function dayStart(dateStr) {
  return `${dateStr} 00:00:00`;
}

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// ---------- 金额 ----------
// 库里存的是元，按分做四舍五入，避免浮点误差累积
function round2(n) {
  const v = Number(n) || 0;
  return Math.round(v * 100) / 100;
}

// ---------- 密码 ----------
// 平台没有 bcrypt，用 node:crypto 的 scrypt 加盐哈希
function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(plain, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hash] = parts;
  const calc = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  const a = Buffer.from(calc, 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------- 业务错误码（与原系统一致） ----------
const CODES = {
  OK: [0, 200, 'ok'],
  PARAM_INVALID: [1001, 400, '参数校验失败'],
  UNAUTHORIZED: [1002, 401, '未登录或登录已失效'],
  FORBIDDEN: [1003, 403, '无权限执行该操作'],
  NOT_FOUND: [1004, 404, '资源不存在'],
  TOO_MANY_REQUESTS: [1005, 429, '请求过于频繁，请稍后再试'],
  LOGIN_FAILED: [1006, 401, '用户名或密码错误'],
  DISH_UNAVAILABLE: [2001, 400, '菜品不存在或已下架'],
  TABLE_UNAVAILABLE: [2002, 400, '桌台不存在或已停用'],
  ORDER_NOT_FOUND: [3001, 400, '订单不存在'],
  ORDER_STATUS_ILLEGAL: [3002, 409, '订单当前状态不允许该操作'],
  DUPLICATE_SUBMIT: [3003, 409, '重复提交'],
  CART_EMPTY: [3004, 400, '购物车为空'],
  SYSTEM_ERROR: [5000, 500, '系统内部错误，请联系管理员']
};

class ApiError extends Error {
  constructor(key, message) {
    const [code, httpStatus, msg] = CODES[key] || CODES.SYSTEM_ERROR;
    super(message || msg);
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

function fail(key, message) {
  throw new ApiError(key, message);
}

// ---------- 响应 ----------
function sendJson(res, httpStatus, body) {
  const text = JSON.stringify(body);
  res.writeHead(httpStatus, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store'
  });
  res.end(text);
}

function ok(res, data) {
  sendJson(res, 200, { code: 0, message: 'ok', data: data === undefined ? null : data });
}

function failRes(res, err) {
  const code = err instanceof ApiError ? err.code : 5000;
  const httpStatus = err instanceof ApiError ? err.httpStatus : 500;
  const message = err instanceof ApiError ? err.message : '系统内部错误，请联系管理员';
  if (!(err instanceof ApiError)) console.error('[diancaibao]', err);
  sendJson(res, httpStatus, { code, message, data: null });
}

// ---------- 请求体 ----------
function readBody(req, limit = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new ApiError('PARAM_INVALID', '请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const buf = await readBody(req);
  if (!buf.length) return {};
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch {
    throw new ApiError('PARAM_INVALID', '请求体不是合法 JSON');
  }
}

// ---------- 通用 ----------
function statusText(status) {
  return {
    PENDING: '待接单',
    CONFIRMED: '已接单',
    PREPARING: '制作中',
    SERVED: '已上齐',
    COMPLETED: '已结账',
    CANCELLED: '已取消'
  }[status] || status;
}

function tableStatusText(status) {
  return { FREE: '空闲', ORDERED: '已点餐', CHECKOUT: '待清台' }[status] || status;
}

function randomToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function toInt(v, fallback = 0) {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}

module.exports = {
  nowStr, fmt, dayStart, addDays, round2,
  hashPassword, verifyPassword,
  ApiError, fail, CODES,
  sendJson, ok, failRes,
  readBody, readJson,
  statusText, tableStatusText, randomToken, toInt
};