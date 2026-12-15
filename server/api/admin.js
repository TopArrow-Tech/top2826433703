'use strict';

// 管理端接口：登录、看板、分类、菜品、桌台、订单、审计、导出。

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { db, UPLOAD_DIR, meta, setMeta } = require('../db');
const { DEFAULT_PASSWORD } = require('../bootstrap');
const { login, requireAuth, requirePerm, hasPerm, ROLE_TEXT } = require('../auth');
const {
  ok, fail, readJson, nowStr, round2, toInt, statusText, randomToken, hashPassword, verifyPassword
} = require('../lib/util');
const orders = require('../lib/orders');
const { buildXlsx } = require('../lib/xlsx');

// 店名跟着数据走：首次启动时由使用者填，默认中性名字，包里不写死任何店名。
function shopName() {
  return process.env.APP_SHOP_NAME || meta('shop_name') || '我的餐厅';
}

function splitList(text) {
  return String(text || '').split(',').map((s) => s.trim()).filter(Boolean);
}

function joinList(value) {
  if (Array.isArray(value)) return value.map((s) => String(s).trim()).filter(Boolean).join(',');
  return value == null ? null : String(value).trim() || null;
}

// ---------- 看板 ----------
function dashboard() {
  const today = nowStr().slice(0, 10);
  const todayOrders = db.prepare(
    'SELECT COUNT(*) AS n FROM orders WHERE deleted = 0 AND created_at >= ?'
  ).get(`${today} 00:00:00`).n;

  const revenue = db.prepare(
    `SELECT COALESCE(SUM(paid_amount), 0) AS amount, COUNT(*) AS n FROM orders
     WHERE deleted = 0 AND status = 'COMPLETED' AND paid_at >= ?`
  ).get(`${today} 00:00:00`);

  const pending = db.prepare(
    "SELECT COUNT(*) AS n FROM orders WHERE deleted = 0 AND status = 'PENDING'"
  ).get().n;

  const active = db.prepare(
    `SELECT COUNT(*) AS n FROM orders WHERE deleted = 0 AND status IN ('CONFIRMED','PREPARING','SERVED')`
  ).get().n;

  const tables = db.prepare(
    'SELECT status, COUNT(*) AS n FROM dining_table WHERE deleted = 0 GROUP BY status'
  ).all();

  const topDishes = db.prepare(
    `SELECT i.dish_name AS name, SUM(i.quantity - i.returned_qty) AS qty, SUM(i.amount) AS amount
       FROM order_item i JOIN orders o ON o.id = i.order_id
      WHERE o.deleted = 0 AND o.status <> 'CANCELLED' AND o.created_at >= ?
      GROUP BY i.dish_name ORDER BY qty DESC LIMIT 5`
  ).all(`${today} 00:00:00`);

  const recent = db.prepare(
    'SELECT order_no, table_no, status, total_amount, created_at FROM orders WHERE deleted = 0 ORDER BY id DESC LIMIT 8'
  ).all();

  return {
    shopName: shopName(),
    todayOrderCount: todayOrders,
    todayRevenue: round2(revenue.amount),
    todayPaidCount: revenue.n,
    pendingCount: pending,
    activeCount: active,
    tableSummary: {
      free: (tables.find((t) => t.status === 'FREE') || { n: 0 }).n,
      ordered: (tables.find((t) => t.status === 'ORDERED') || { n: 0 }).n,
      checkout: (tables.find((t) => t.status === 'CHECKOUT') || { n: 0 }).n
    },
    topDishes: topDishes.map((d) => ({ name: d.name, qty: d.qty, amount: round2(d.amount) })),
    recentOrders: recent.map((o) => ({
      orderNo: o.order_no,
      tableNo: o.table_no,
      status: o.status,
      statusText: statusText(o.status),
      totalAmount: round2(o.total_amount),
      createdAt: o.created_at
    }))
  };
}

// ---------- 分类 ----------
function listCategories() {
  const rows = db.prepare('SELECT * FROM category WHERE deleted = 0 ORDER BY sort_no, id').all();
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    sortNo: c.sort_no,
    status: c.status,
    dishCount: db.prepare('SELECT COUNT(*) AS n FROM dish WHERE category_id = ? AND deleted = 0').get(c.id).n
  }));
}

async function saveCategory(body, id) {
  const name = String(body.name || '').trim();
  if (!name) fail('PARAM_INVALID', '分类名称不能为空');

  const dup = db.prepare('SELECT id FROM category WHERE name = ? AND deleted = 0 AND id <> ?')
    .get(name, id || -1);
  if (dup) fail('PARAM_INVALID', '分类名称已存在');

  if (id) {
    const before = db.prepare('SELECT * FROM category WHERE id = ? AND deleted = 0').get(id);
    if (!before) fail('NOT_FOUND');
    db.prepare('UPDATE category SET name = ?, sort_no = ?, status = ?, updated_at = ? WHERE id = ?')
      .run(name, body.sortNo == null ? before.sort_no : toInt(body.sortNo), body.status == null ? before.status : toInt(body.status), nowStr(), id);
    return { id };
  }

  const maxSort = db.prepare('SELECT COALESCE(MAX(sort_no), 0) AS n FROM category WHERE deleted = 0').get().n;
  const r = db.prepare('INSERT INTO category (name, sort_no, status, created_at, updated_at) VALUES (?, ?, 1, ?, ?)')
    .run(name, body.sortNo == null ? maxSort + 1 : toInt(body.sortNo), nowStr(), nowStr());
  return { id: Number(r.lastInsertRowid) };
}

// ---------- 菜品 ----------
function dishRow(d, categoryName) {
  const skus = db.prepare('SELECT * FROM dish_sku WHERE dish_id = ? AND deleted = 0 ORDER BY sort_no, id').all(d.id);
  return {
    id: d.id,
    categoryId: d.category_id,
    categoryName,
    name: d.name,
    description: d.description,
    price: round2(d.price),
    imageUrl: d.image_url,
    unit: d.unit,
    stock: d.stock,
    spicyLevel: d.spicy_level,
    spicyOptions: splitList(d.spicy_options),
    flavorOptions: splitList(d.flavor_options),
    isRecommend: d.is_recommend === 1,
    status: d.status,
    soldOut: d.sold_out === 1,
    sortNo: d.sort_no,
    skus: skus.map((s) => ({
      id: s.id,
      specName: s.spec_name,
      price: round2(s.price),
      unit: s.unit,
      stock: s.stock,
      sortNo: s.sort_no,
      status: s.status
    }))
  };
}

function listDishes({ keyword, categoryId, status, page = 1, size = 20 }) {
  const where = ['d.deleted = 0'];
  const args = [];
  if (keyword) {
    where.push('d.name LIKE ?');
    args.push(`%${keyword}%`);
  }
  if (categoryId) {
    where.push('d.category_id = ?');
    args.push(toInt(categoryId));
  }
  if (status !== undefined && status !== '' && status !== null) {
    where.push('d.status = ?');
    args.push(toInt(status));
  }
  const whereSql = where.join(' AND ');
  const total = db.prepare(`SELECT COUNT(*) AS n FROM dish d WHERE ${whereSql}`).get(...args).n;
  const limit = Math.min(Math.max(toInt(size, 20), 1), 200);
  const offset = (Math.max(toInt(page, 1), 1) - 1) * limit;
  const rows = db.prepare(
    `SELECT d.*, c.name AS category_name FROM dish d
       LEFT JOIN category c ON c.id = d.category_id
      WHERE ${whereSql} ORDER BY d.sort_no, d.id LIMIT ? OFFSET ?`
  ).all(...args, limit, offset);

  return {
    total,
    page: Math.max(toInt(page, 1), 1),
    size: limit,
    records: rows.map((d) => dishRow(d, d.category_name))
  };
}

async function saveDish(body, id) {
  const name = String(body.name || '').trim();
  if (!name) fail('PARAM_INVALID', '菜品名称不能为空');
  const categoryId = toInt(body.categoryId);
  const category = db.prepare('SELECT id FROM category WHERE id = ? AND deleted = 0').get(categoryId);
  if (!category) fail('PARAM_INVALID', '请选择有效分类');

  const price = round2(body.price);
  if (price < 0) fail('PARAM_INVALID', '价格不能为负');

  const fields = {
    category_id: categoryId,
    name,
    description: body.description || null,
    price,
    image_url: body.imageUrl || null,
    unit: body.unit || null,
    stock: body.stock == null || body.stock === '' ? null : toInt(body.stock),
    spicy_level: toInt(body.spicyLevel, 0),
    spicy_options: joinList(body.spicyOptions),
    flavor_options: joinList(body.flavorOptions),
    is_recommend: body.isRecommend ? 1 : 0,
    status: body.status == null ? 1 : toInt(body.status),
    sold_out: body.soldOut ? 1 : 0
  };

  let dishId = id;
  db.exec('BEGIN');
  try {
    if (id) {
      const before = db.prepare('SELECT * FROM dish WHERE id = ? AND deleted = 0').get(id);
      if (!before) fail('NOT_FOUND');
      db.prepare(
        `UPDATE dish SET category_id = ?, name = ?, description = ?, price = ?, image_url = ?,
           unit = ?, stock = ?, spicy_level = ?, spicy_options = ?, flavor_options = ?,
           is_recommend = ?, status = ?, sold_out = ?, updated_at = ?, version = version + 1
         WHERE id = ?`
      ).run(
        fields.category_id, fields.name, fields.description, fields.price, fields.image_url,
        fields.unit, fields.stock, fields.spicy_level, fields.spicy_options, fields.flavor_options,
        fields.is_recommend, fields.status, fields.sold_out, nowStr(), id
      );
      // 规格整组替换：先软删旧行，再插新行
      db.prepare('UPDATE dish_sku SET deleted = 1 WHERE dish_id = ?').run(id);
    } else {
      const maxSort = db.prepare('SELECT COALESCE(MAX(sort_no), 0) AS n FROM dish WHERE deleted = 0').get().n;
      const r = db.prepare(
        `INSERT INTO dish (category_id, name, description, price, image_url, unit, stock, spicy_level,
           spicy_options, flavor_options, is_recommend, status, sold_out, sort_no, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(
        fields.category_id, fields.name, fields.description, fields.price, fields.image_url,
        fields.unit, fields.stock, fields.spicy_level, fields.spicy_options, fields.flavor_options,
        fields.is_recommend, fields.status, fields.sold_out, maxSort + 1, nowStr(), nowStr()
      );
      dishId = Number(r.lastInsertRowid);
    }

    const skus = Array.isArray(body.skus) ? body.skus.filter((s) => String(s.specName || '').trim()) : [];
    const insertSku = db.prepare(
      `INSERT INTO dish_sku (dish_id, spec_name, price, unit, stock, sort_no, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
    );
    skus.forEach((s, i) => {
      insertSku.run(
        dishId, String(s.specName).trim(), round2(s.price),
        s.unit || null,
        s.stock == null || s.stock === '' ? null : toInt(s.stock),
        i + 1, nowStr(), nowStr()
      );
    });

    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    throw err;
  }

  const row = db.prepare('SELECT * FROM dish WHERE id = ?').get(dishId);
  return dishRow(row, null);
}

async function updateDishStatus(id, status) {
  const dish = db.prepare('SELECT * FROM dish WHERE id = ? AND deleted = 0').get(id);
  if (!dish) fail('NOT_FOUND');
  db.prepare('UPDATE dish SET status = ?, updated_at = ? WHERE id = ?').run(toInt(status), nowStr(), id);
  return { id, status: toInt(status) };
}

async function updateSoldOut(id, soldOut) {
  const dish = db.prepare('SELECT * FROM dish WHERE id = ? AND deleted = 0').get(id);
  if (!dish) fail('NOT_FOUND');
  db.prepare('UPDATE dish SET sold_out = ?, updated_at = ? WHERE id = ?').run(soldOut ? 1 : 0, nowStr(), id);
  return { id, soldOut: !!soldOut };
}

async function batchPrice(body) {
  const ids = Array.isArray(body.ids) ? body.ids.map((v) => toInt(v)).filter(Boolean) : [];
  if (ids.length === 0) fail('PARAM_INVALID', '请选择菜品');
  const mode = body.mode === 'percent' ? 'percent' : 'set';
  const value = Number(body.value);
  if (!Number.isFinite(value) || value <= 0) fail('PARAM_INVALID', '请填写有效价格或折扣比例');

  let changed = 0;
  db.exec('BEGIN');
  try {
    const update = db.prepare('UPDATE dish SET price = ?, updated_at = ?, version = version + 1 WHERE id = ? AND deleted = 0');
    for (const id of ids) {
      const d = db.prepare('SELECT price FROM dish WHERE id = ? AND deleted = 0').get(id);
      if (!d) continue;
      const next = mode === 'percent' ? round2(d.price * value / 100) : round2(value);
      update.run(next, nowStr(), id);
      changed += 1;
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    throw err;
  }
  return { changed };
}

const MAGIC = [
  { ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { ext: 'gif', test: (b) => b.slice(0, 4).toString() === 'GIF8' },
  { ext: 'webp', test: (b) => b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP' }
];

async function uploadImage(body) {
  const raw = String(body.data || '').replace(/^data:[^;]+;base64,/, '');
  if (!raw) fail('PARAM_INVALID', '没有收到图片数据');
  const buf = Buffer.from(raw, 'base64');
  if (buf.length === 0) fail('PARAM_INVALID', '图片内容为空');
  if (buf.length > 5 * 1024 * 1024) fail('PARAM_INVALID', '图片不能超过 5MB');

  const hit = MAGIC.find((m) => m.test(buf));
  if (!hit) fail('PARAM_INVALID', '只支持 jpg / png / webp / gif 格式');

  const filename = `${crypto.randomBytes(16).toString('hex')}.${hit.ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, filename), buf);
  return { path: `/upload/${filename}`, filename, size: buf.length };
}

// ---------- 桌台 ----------
function customerBase(req) {
  const host = req.headers.host || `127.0.0.1:${process.env.TOPARROW_APP_PORT || 7788}`;
  return `http://${host}`;
}

function listTables(req) {
  const base = customerBase(req);
  const rows = db.prepare('SELECT * FROM dining_table WHERE deleted = 0 ORDER BY sort_no, id').all();
  return rows.map((t) => ({
    id: t.id,
    tableNo: t.table_no,
    area: t.area,
    capacity: t.capacity,
    status: t.status,
    qrToken: t.qr_token,
    menuUrl: `${base}/customer/?tableToken=${t.qr_token}`,
    activeOrder: db.prepare(
      `SELECT order_no, status FROM orders WHERE table_id = ? AND deleted = 0
         AND status IN ('PENDING','CONFIRMED','PREPARING','SERVED') ORDER BY id DESC LIMIT 1`
    ).get(t.id) || null
  }));
}

async function saveTable(body, id) {
  const tableNo = String(body.tableNo || '').trim();
  if (!tableNo) fail('PARAM_INVALID', '桌号不能为空');
  const dup = db.prepare('SELECT id FROM dining_table WHERE table_no = ? AND deleted = 0 AND id <> ?')
    .get(tableNo, id || -1);
  if (dup) fail('PARAM_INVALID', '桌号已存在');

  if (id) {
    const before = db.prepare('SELECT * FROM dining_table WHERE id = ? AND deleted = 0').get(id);
    if (!before) fail('NOT_FOUND');
    db.prepare('UPDATE dining_table SET table_no = ?, area = ?, capacity = ?, updated_at = ? WHERE id = ?')
      .run(tableNo, body.area || null, body.capacity == null ? null : toInt(body.capacity), nowStr(), id);
    return { id };
  }

  const maxSort = db.prepare('SELECT COALESCE(MAX(sort_no), 0) AS n FROM dining_table WHERE deleted = 0').get().n;
  const r = db.prepare(
    `INSERT INTO dining_table (table_no, area, capacity, status, qr_token, sort_no, created_at, updated_at)
     VALUES (?, ?, ?, 'FREE', ?, ?, ?, ?)`
  ).run(tableNo, body.area || null, body.capacity == null ? null : toInt(body.capacity),
    randomToken(24), maxSort + 1, nowStr(), nowStr());
  return { id: Number(r.lastInsertRowid) };
}

// ---------- 导出 ----------
function exportOrders(query) {
  const list = orders.listOrders({ ...query, page: 1, size: 50000 });
  const rows = list.records.slice().sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));

  const detailMap = new Map();
  if (rows.length) {
    const ids = rows.map((r) => r.id);
    const placeholders = ids.map(() => '?').join(',');
    const items = db.prepare(
      `SELECT * FROM order_item WHERE order_id IN (${placeholders}) ORDER BY order_id, id`
    ).all(...ids);
    for (const it of items) {
      if (!detailMap.has(it.order_id)) detailMap.set(it.order_id, []);
      detailMap.get(it.order_id).push(it);
    }
  }

  const header = ['订单号', '桌台', '下单时间', '菜品明细', '总额', '实收', '状态', '加菜标记', '备注'];
  const body = rows.map((o) => {
    const items = detailMap.get(o.id) || [];
    const detail = items.map((i) => {
      const spec = [i.sku_name, i.flavor].filter(Boolean).join('/');
      const base = `${i.dish_name}${spec ? `(${spec})` : ''}×${i.quantity}`;
      return i.returned_qty > 0 ? `${base}[退${i.returned_qty}]` : base;
    }).join('；');
    return [
      o.orderNo, o.tableNo, o.createdAt, detail, o.totalAmount,
      o.paidAmount == null ? '' : o.paidAmount,
      o.statusText, o.isAddOn ? `加菜(${o.parentOrderNo})` : '',
      o.remark || ''
    ];
  });

  const totalAmount = round2(rows.reduce((s, o) => s + o.totalAmount, 0));
  const paidTotal = round2(rows.filter((o) => o.paidAmount != null).reduce((s, o) => s + o.paidAmount, 0));
  body.push([`合计（${rows.length} 单）`, '', '', '', totalAmount, paidTotal, '', '', '']);

  const noteRows = [
    ['导出时间', nowStr()],
    ['筛选状态', query.status || '全部'],
    ['筛选桌台', query.tableNo || '全部'],
    ['日期区间', `${query.dateFrom || '不限'} ~ ${query.dateTo || '不限'}`],
    ['订单数', rows.length],
    ['总额', totalAmount],
    ['实收合计', paidTotal],
    ['口径说明', '金额为下单时刻快照；未结账单的实收留空，不计入实收合计；退菜行在明细里标 [退N]']
  ];

  const buffer = buildXlsx([
    { name: '订单明细', rows: [header, ...body] },
    { name: '导出说明', rows: noteRows }
  ]);

  return { buffer, count: rows.length, totalAmount, paidTotal };
}

// ---------- 审计 ----------
function listAudit({ action, page = 1, size = 30 }) {
  const where = ['1 = 1'];
  const args = [];
  if (action) {
    where.push('action = ?');
    args.push(action);
  }
  const whereSql = where.join(' AND ');
  const total = db.prepare(`SELECT COUNT(*) AS n FROM audit_log WHERE ${whereSql}`).get(...args).n;
  const limit = Math.min(Math.max(toInt(size, 30), 1), 200);
  const offset = (Math.max(toInt(page, 1), 1) - 1) * limit;
  const rows = db.prepare(
    `SELECT * FROM audit_log WHERE ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`
  ).all(...args, limit, offset);
  return {
    total,
    page: Math.max(toInt(page, 1), 1),
    size: limit,
    records: rows.map((a) => ({
      id: a.id,
      operator: a.operator,
      action: a.action,
      targetType: a.target_type,
      targetId: a.target_id,
      beforeValue: a.before_value,
      afterValue: a.after_value,
      remark: a.remark,
      createdAt: a.created_at
    }))
  };
}

// ---------- 路由 ----------
async function handle(req, res, url, method) {
  const path = url.pathname;
  const q = url.searchParams;

  if (path === '/api/admin/init' && method === 'GET') {
    const pwdDefault = meta('pwd_is_default') === '1';
    return ok(res, {
      // 首次启动只补一个门店名称，密码已经是固定的初始口令
      needSetup: !meta('shop_name'),
      shopName: shopName(),
      defaultPassword: pwdDefault ? DEFAULT_PASSWORD : '',
      pwdDefault
    });
  }

  // 首次启动填门店名称。库里已经有名字就不再允许匿名改。
  if (path === '/api/admin/init' && method === 'POST') {
    if (meta('shop_name')) fail('PARAM_INVALID', '已经设置过门店名称了，可在后台修改');
    const body = await readJson(req);
    const name = String(body.shopName || '').trim();
    if (!name) fail('PARAM_INVALID', '请填写门店名称');
    setMeta('shop_name', name.slice(0, 40));
    return ok(res, { shopName: shopName() });
  }

  // 改自己的密码
  if (path === '/api/admin/password' && method === 'POST') {
    const user = requireAuth(req);
    const body = await readJson(req);
    const row = db.prepare('SELECT * FROM admin_user WHERE id = ? AND deleted = 0').get(user.uid);
    if (!row) fail('NOT_FOUND');
    if (!verifyPassword(String(body.oldPassword || ''), row.password)) {
      fail('PARAM_INVALID', '原密码不对');
    }
    const next = String(body.newPassword || '');
    if (next.length < 8) fail('PARAM_INVALID', '新密码至少 8 位');
    db.prepare('UPDATE admin_user SET password = ?, updated_at = ? WHERE id = ?')
      .run(hashPassword(next), nowStr(), user.uid);
    // 自己改过密码就不再是初始口令了
    if (meta('pwd_is_default') === '1') setMeta('pwd_is_default', '0');
    return ok(res, { changed: true });
  }

  if (path === '/api/admin/login' && method === 'POST') {
    const body = await readJson(req);
    return ok(res, login(body.username, body.password));
  }

  if (path === '/api/admin/me' && method === 'GET') {
    const user = requireAuth(req);
    return ok(res, {
      id: user.uid,
      username: user.username,
      name: user.name,
      role: user.role,
      roleText: ROLE_TEXT[user.role] || user.role
    });
  }

  if (path === '/api/admin/dashboard' && method === 'GET') {
    requirePerm(req, 'stats:read');
    return ok(res, dashboard());
  }

  // 分类
  if (path === '/api/admin/categories' && method === 'GET') {
    requirePerm(req, 'category:read');
    return ok(res, listCategories());
  }
  if (path === '/api/admin/categories' && method === 'POST') {
    requirePerm(req, 'category:write');
    return ok(res, await saveCategory(await readJson(req), null));
  }
  let m = path.match(/^\/api\/admin\/categories\/(\d+)$/);
  if (m && method === 'PUT') {
    requirePerm(req, 'category:write');
    return ok(res, await saveCategory(await readJson(req), Number(m[1])));
  }
  if (m && method === 'DELETE') {
    requirePerm(req, 'category:write');
    const id = Number(m[1]);
    const used = db.prepare('SELECT COUNT(*) AS n FROM dish WHERE category_id = ? AND deleted = 0').get(id).n;
    if (used > 0) fail('PARAM_INVALID', `该分类下还有 ${used} 道菜，先移走或删除菜品`);
    db.prepare('UPDATE category SET deleted = 1, updated_at = ? WHERE id = ?').run(nowStr(), id);
    return ok(res, { id });
  }
  if (path === '/api/admin/categories/sort' && method === 'POST') {
    requirePerm(req, 'category:write');
    const body = await readJson(req);
    const ids = Array.isArray(body.ids) ? body.ids : [];
    db.exec('BEGIN');
    try {
      ids.forEach((id, i) => {
        db.prepare('UPDATE category SET sort_no = ?, updated_at = ? WHERE id = ?').run(i + 1, nowStr(), toInt(id));
      });
      db.exec('COMMIT');
    } catch (err) {
      try { db.exec('ROLLBACK'); } catch { /* ignore */ }
      throw err;
    }
    return ok(res, { ids });
  }

  // 菜品
  if (path === '/api/admin/dishes' && method === 'GET') {
    requirePerm(req, 'dish:read');
    return ok(res, listDishes({
      keyword: q.get('keyword'),
      categoryId: q.get('categoryId'),
      status: q.get('status'),
      page: q.get('page'),
      size: q.get('size')
    }));
  }
  if (path === '/api/admin/dishes' && method === 'POST') {
    requirePerm(req, 'dish:write');
    return ok(res, await saveDish(await readJson(req), null));
  }
  m = path.match(/^\/api\/admin\/dishes\/(\d+)$/);
  if (m && method === 'PUT') {
    requirePerm(req, 'dish:write');
    return ok(res, await saveDish(await readJson(req), Number(m[1])));
  }
  if (m && method === 'DELETE') {
    requirePerm(req, 'dish:write');
    const id = Number(m[1]);
    db.prepare('UPDATE dish SET deleted = 1, updated_at = ? WHERE id = ?').run(nowStr(), id);
    db.prepare('UPDATE dish_sku SET deleted = 1 WHERE dish_id = ?').run(id);
    return ok(res, { id });
  }
  m = path.match(/^\/api\/admin\/dishes\/(\d+)\/status$/);
  if (m && method === 'POST') {
    requirePerm(req, 'dish:write');
    const body = await readJson(req);
    return ok(res, await updateDishStatus(Number(m[1]), body.status));
  }
  m = path.match(/^\/api\/admin\/dishes\/(\d+)\/soldout$/);
  if (m && method === 'POST') {
    requirePerm(req, 'dish:write');
    const body = await readJson(req);
    return ok(res, await updateSoldOut(Number(m[1]), body.soldOut));
  }
  if (path === '/api/admin/dishes/batch-price' && method === 'POST') {
    requirePerm(req, 'dish:write');
    return ok(res, await batchPrice(await readJson(req)));
  }
  if (path === '/api/admin/dishes/upload-image' && method === 'POST') {
    requirePerm(req, 'dish:write');
    return ok(res, await uploadImage(await readJson(req)));
  }

  // 桌台
  if (path === '/api/admin/tables' && method === 'GET') {
    requirePerm(req, 'table:read');
    return ok(res, listTables(req));
  }
  if (path === '/api/admin/tables' && method === 'POST') {
    requirePerm(req, 'table:write');
    return ok(res, await saveTable(await readJson(req), null));
  }
  m = path.match(/^\/api\/admin\/tables\/(\d+)$/);
  if (m && method === 'PUT') {
    requirePerm(req, 'table:write');
    return ok(res, await saveTable(await readJson(req), Number(m[1])));
  }
  if (m && method === 'DELETE') {
    requirePerm(req, 'table:write');
    const id = Number(m[1]);
    const active = db.prepare(
      `SELECT COUNT(*) AS n FROM orders WHERE table_id = ? AND deleted = 0
         AND status IN ('PENDING','CONFIRMED','PREPARING','SERVED')`
    ).get(id).n;
    if (active > 0) fail('PARAM_INVALID', '该桌台还有进行中订单，不能删除');
    db.prepare('UPDATE dining_table SET deleted = 1, updated_at = ? WHERE id = ?').run(nowStr(), id);
    return ok(res, { id });
  }
  m = path.match(/^\/api\/admin\/tables\/(\d+)\/status$/);
  if (m && method === 'POST') {
    requirePerm(req, 'table:write');
    const body = await readJson(req);
    const status = String(body.status || 'FREE').toUpperCase();
    if (!['FREE', 'ORDERED', 'CHECKOUT'].includes(status)) fail('PARAM_INVALID', '桌台状态不合法');
    orders.setTableStatus(Number(m[1]), status);
    return ok(res, { id: Number(m[1]), status });
  }

  // 订单
  if (path === '/api/admin/orders' && method === 'GET') {
    requirePerm(req, 'order:read');
    return ok(res, orders.listOrders({
      status: q.get('status'),
      tableNo: q.get('tableNo'),
      dateFrom: q.get('dateFrom'),
      dateTo: q.get('dateTo'),
      page: q.get('page'),
      size: q.get('size')
    }));
  }
  if (path === '/api/admin/orders/export' && method === 'GET') {
    const user = requirePerm(req, 'order:export');
    const result = exportOrders({
      status: q.get('status'),
      tableNo: q.get('tableNo'),
      dateFrom: q.get('dateFrom'),
      dateTo: q.get('dateTo')
    });
    orders.audit(user, 'ORDER_EXPORT', 'ORDER', null, null,
      `count=${result.count},amount=${result.totalAmount}`,
      `${q.get('dateFrom') || '不限'}~${q.get('dateTo') || '不限'} 状态=${q.get('status') || '全部'}`);

    const name = `订单导出-${q.get('dateFrom') || '不限'}_${q.get('dateTo') || '不限'}-${nowStr().replace(/[-: ]/g, '')}.xlsx`;
    res.writeHead(200, {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      'Content-Length': result.buffer.length,
      'X-Export-Order-Count': String(result.count)
    });
    res.end(result.buffer);
    return true;
  }

  m = path.match(/^\/api\/admin\/orders\/([^/]+)\/receipt$/);
  if (m && method === 'GET') {
    requirePerm(req, 'order:operate');
    return ok(res, orders.receipt(decodeURIComponent(m[1]), shopName()));
  }

  m = path.match(/^\/api\/admin\/orders\/([^/]+)\/(confirm|prepare|serve|complete|cancel)$/);
  if (m && method === 'POST') {
    const user = requirePerm(req, 'order:operate');
    const body = await readJson(req).catch(() => ({}));
    const map = { confirm: 'CONFIRMED', prepare: 'PREPARING', serve: 'SERVED', complete: 'COMPLETED', cancel: 'CANCELLED' };
    const target = map[m[2]];
    const paid = target === 'COMPLETED' ? (body.paidAmount == null || body.paidAmount === '' ? null : Number(body.paidAmount)) : null;
    // 结账走整桌合并：同一张桌的母单和加菜单一起结，实收记在母单上
    const result = target === 'COMPLETED'
      ? orders.settleGroup(decodeURIComponent(m[1]), {
        paidAmount: paid, remark: body.remark || null, operatorType: 'ADMIN', operatorId: user.uid
      })
      : orders.transition(decodeURIComponent(m[1]), target, 'ADMIN', user.uid, body.remark || null, paid);
    orders.audit(user, `ORDER_${target}`, 'ORDER', result.orderNo,
      null, target, result.merged ? `同桌合并结账：${result.settled.join('、')}` : (body.remark || null));
    return ok(res, result);
  }

  m = path.match(/^\/api\/admin\/orders\/([^/]+)\/return-dish$/);
  if (m && method === 'POST') {
    const user = requirePerm(req, 'order:operate');
    const body = await readJson(req);
    return ok(res, orders.returnDish(decodeURIComponent(m[1]), body.itemId, body.quantity, body.reason, user));
  }

  m = path.match(/^\/api\/admin\/orders\/([^/]+)$/);
  if (m && method === 'GET') {
    requirePerm(req, 'order:read');
    return ok(res, orders.getOrder(decodeURIComponent(m[1])));
  }

  // 审计
  if (path === '/api/admin/audit' && method === 'GET') {
    requirePerm(req, 'stats:read');
    if (requireAuth(req).role !== 'OWNER') fail('FORBIDDEN', '审计日志仅店长可查看');
    return ok(res, listAudit({ action: q.get('action'), page: q.get('page'), size: q.get('size') }));
  }

  return false;
}

module.exports = { handle, shopName };