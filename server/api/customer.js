'use strict';

// 顾客端接口：全部凭扫码得到的桌台凭证 X-Table-Token 识别桌台。

const { db } = require('../db');
const { fail, ok, readJson } = require('../lib/util');
const orders = require('../lib/orders');

function requireTable(req) {
  const token = req.headers['x-table-token'];
  const table = orders.getTableByToken(token);
  if (!table) fail('TABLE_UNAVAILABLE', '桌台凭证无效，请回到选台页重新选桌');
  return table;
}

function splitList(text) {
  return String(text || '').split(',').map((s) => s.trim()).filter(Boolean);
}

function menu() {
  const categories = db.prepare(
    'SELECT * FROM category WHERE deleted = 0 AND status = 1 ORDER BY sort_no, id'
  ).all();
  const dishes = db.prepare(
    'SELECT * FROM dish WHERE deleted = 0 AND status = 1 ORDER BY sort_no, id'
  ).all();
  const skus = db.prepare('SELECT * FROM dish_sku WHERE deleted = 0 AND status = 1 ORDER BY sort_no, id').all();

  const byDish = new Map();
  for (const s of skus) {
    if (!byDish.has(s.dish_id)) byDish.set(s.dish_id, []);
    byDish.get(s.dish_id).push({
      id: s.id,
      specName: s.spec_name,
      price: s.price,
      unit: s.unit,
      stock: s.stock
    });
  }

  return categories.map((c) => ({
    id: c.id,
    name: c.name,
    dishes: dishes.filter((d) => d.category_id === c.id).map((d) => ({
      id: d.id,
      name: d.name,
      description: d.description,
      price: d.price,
      imageUrl: d.image_url,
      unit: d.unit,
      spicyLevel: d.spicy_level,
      spicyOptions: splitList(d.spicy_options),
      flavorOptions: splitList(d.flavor_options),
      isRecommend: d.is_recommend === 1,
      soldOut: d.sold_out === 1 || d.status !== 1,
      skus: byDish.get(d.id) || []
    }))
  })).filter((c) => c.dishes.length > 0);
}

async function handle(req, res, url, method) {
  const path = url.pathname;

  // 门店名称：顾客端页头用它替代应用名，设置过就用店名
  if (path === '/api/shop' && method === 'GET') {
    const row = db.prepare("SELECT value FROM app_meta WHERE key = 'shop_name'").get();
    return ok(res, { shopName: (row && row.value) || '' });
  }

  // 手动选桌：列出可用桌台（不暴露 qr_token 之外的敏感信息）
  if (path === '/api/customer/tables' && method === 'GET') {
    const rows = db.prepare(
      'SELECT table_no, area, capacity, status, qr_token FROM dining_table WHERE deleted = 0 ORDER BY sort_no, id'
    ).all();
    return ok(res, rows.map((t) => ({
      tableNo: t.table_no,
      area: t.area,
      capacity: t.capacity,
      status: t.status,
      tableToken: t.qr_token
    })));
  }

  if (path === '/api/customer/session' && method === 'GET') {
    const table = requireTable(req);
    return ok(res, {
      tableId: table.id,
      tableNo: table.table_no,
      area: table.area,
      status: table.status
    });
  }

  if (path === '/api/customer/menu' && method === 'GET') {
    requireTable(req);
    return ok(res, menu());
  }

  if (path === '/api/customer/orders' && method === 'POST') {
    const table = requireTable(req);
    const body = await readJson(req);
    const created = orders.createOrder({
      table,
      items: body.items,
      remark: body.remark,
      customerPhone: body.customerPhone,
      idempotencyKey: req.headers['idempotency-key'] || null
    });
    return ok(res, created);
  }

  if (path === '/api/customer/orders' && method === 'GET') {
    const table = requireTable(req);
    return ok(res, orders.tableOrders(table.id));
  }

  const m = path.match(/^\/api\/customer\/orders\/([^/]+)$/);
  if (m && method === 'GET') {
    const table = requireTable(req);
    const order = orders.getOrder(decodeURIComponent(m[1]));
    if (order.tableId !== table.id) fail('ORDER_NOT_FOUND');
    return ok(res, order);
  }

  const c = path.match(/^\/api\/customer\/orders\/([^/]+)\/cancel$/);
  if (c && method === 'POST') {
    const table = requireTable(req);
    const order = orders.getOrder(decodeURIComponent(c[1]));
    if (order.tableId !== table.id) fail('ORDER_NOT_FOUND');

    // 顾客只能取消未接单、且未发生退菜的订单
    if (order.status !== 'PENDING') {
      fail('ORDER_STATUS_ILLEGAL', '商家已接单，请联系服务员处理');
    }
    if (order.refundAmount > 0) {
      fail('ORDER_STATUS_ILLEGAL', '订单已有退菜记录，请联系服务员处理');
    }
    const body = await readJson(req).catch(() => ({}));
    const cancelled = orders.transition(order.orderNo, 'CANCELLED', 'CUSTOMER', null,
      body.reason || '顾客自助取消');
    return ok(res, cancelled);
  }

  return false;
}

module.exports = { handle };