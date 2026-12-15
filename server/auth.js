'use strict';

// 登录、令牌与权限点。密码用 node:crypto 的 scrypt，令牌用 HMAC-SHA256 自签。

const crypto = require('node:crypto');
const { db, meta, setMeta } = require('./db');
const { ApiError, fail, hashPassword, verifyPassword } = require('./lib/util');

// 密钥只在首次启动时随机生成并落库，之后一直复用
function secret() {
  if (process.env.APP_JWT_SECRET) return process.env.APP_JWT_SECRET;
  let s = meta('token_secret');
  if (!s) {
    s = crypto.randomBytes(32).toString('hex');
    setMeta('token_secret', s);
  }
  return s;
}

const TTL_SECONDS = 8 * 3600;

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return `${body}.${mac}`;
}

function verifyToken(token) {
  if (!token) return null;
  const [body, mac] = String(token).split('.');
  if (!body || !mac) return null;
  const expect = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  if (expect.length !== mac.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(expect), Buffer.from(mac))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

const PERMS = {
  OWNER: ['*'],
  MANAGER: [
    'stats:read', 'category:read', 'category:write', 'dish:read', 'dish:write',
    'table:read', 'table:write', 'order:read', 'order:operate', 'order:export'
  ],
  STAFF: ['stats:read', 'category:read', 'dish:read', 'table:read', 'order:read', 'order:operate']
};

const ROLE_TEXT = { OWNER: '店长', MANAGER: '主管', STAFF: '服务员' };

function hasPerm(role, perm) {
  const list = PERMS[role] || [];
  return list.includes('*') || list.includes(perm);
}

function login(username, password) {
  const user = db.prepare(
    'SELECT * FROM admin_user WHERE username = ? AND status = 1 AND deleted = 0'
  ).get(String(username || '').trim());
  if (!user || !verifyPassword(password, user.password)) {
    throw new ApiError('LOGIN_FAILED');
  }
  const now = new Date();
  db.prepare('UPDATE admin_user SET last_login_at = ?, updated_at = ? WHERE id = ?')
    .run(now.toISOString().slice(0, 19).replace('T', ' '), now.toISOString().slice(0, 19).replace('T', ' '), user.id);

  const payload = {
    uid: user.id,
    username: user.username,
    name: user.real_name || user.username,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + TTL_SECONDS
  };
  const token = sign(payload);
  return {
    token,
    expiresIn: TTL_SECONDS,
    user: {
      id: user.id,
      username: user.username,
      name: payload.name,
      role: user.role,
      roleText: ROLE_TEXT[user.role] || user.role,
      perms: PERMS[user.role] || [],
      pwdDefault: meta('pwd_is_default') === '1'
    }
  };
}

function currentUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : header;
  return verifyToken(token);
}

function requireAuth(req) {
  const user = currentUser(req);
  if (!user) fail('UNAUTHORIZED');
  return user;
}

function requirePerm(req, perm) {
  const user = requireAuth(req);
  if (!hasPerm(user.role, perm)) fail('FORBIDDEN');
  return user;
}

module.exports = { hashPassword, verifyPassword, login, currentUser, requireAuth, requirePerm, hasPerm, ROLE_TEXT };