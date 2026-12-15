'use strict';

// 订单领域逻辑：建单、状态机、退菜、小票。所有状态变更只走 transition()。

const { db } = require('../db');
const {
  nowStr, round2, fail, statusText, toInt
} = require('./util');

const ALLOWED = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['SERVED'],
  SERVED: ['COMPLETED']
};

const ACTIVE = ['PENDING', 'CONFIRMED', 'PREPARING', 'SERVED'];

// ---------- 审计 ----------
function audit(operator, action, targetType, targetId, beforeValue, afterValue, remark) {
  db.prepare(
    `INSERT INTO audit_log (operator_id, operator, action, target_type, target_id,
       before_value, after_value, remark, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    operator ? operator.uid : null,
    operator ? (operator.name || operator.username) : 'system',
    action, targetType, targetId == null ? null : String(targetId),
    beforeValue == null ? null : String(beforeValue),
    afterValue == null ? null : String(afterValue),
    remark == null ? null : String(remark),
    nowStr()
  );
}

// ---------- 桌台 ----------
function getTableByToken(token) {
  if (!token) return null;
  return db.prepare('SELECT * FROM dining_table WHERE qr_token = ? AND deleted = 0').get(String(token));
}

function hasOtherActiveOrder(tableId, excludeOrderId) {
  const row = db.prepare(
    `SELECT COUNT(*) AS n FROM orders
     WHERE table_id = ? AND deleted = 0 AND status IN ('PENDING','CONFIRMED','PREPARING','SERVED')
       AND id <> ?`
  ).get(tableId, excludeOrderId == null ? -1 : excludeOrderId);
  return row.n === 0;
}

function setTableStatus(tableId, status) {
  db.prepare('UPDATE dining_table SET status = ?, updated_at = ? WHERE id = ?').run(status, nowStr(), tableId);
}

// ---------- 订单号 ----------
function nextOrderNo() {
  const d = new Date();
  const p = (n, w = 2) => String(n).padStart(w, '0');
  for (let i = 0; i < 20; i += 1) {
    const no = `DC${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}` +
      `${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${p(Math.floor(Math.random() * 1000), 3)}`;
    const exists = db.prepare('SELECT 1 FROM orders WHERE order_no = ?').get(no);
    if (!exists) return no;
  }
  fail('SYSTEM_ERROR', '订单号生成失败，请重试');
  return null;
}

// ---------- 建单 ----------
function createOrder({ table, items, remark, idempotencyKey, customerPhone }) {
  if (!Array.isArray(items) || items.length === 0) fail('CART_EMPTY');
  if (!table) fail('TABLE_UNAVAILABLE');

  if (idempotencyKey) {
    const dup = db.prepare(
      'SELECT order_no FROM orders WHERE table_id = ? AND idempotency_key = ? AND deleted = 0'
    ).get(table.id, idempotencyKey);
    if (dup) return getOrder(dup.order_no);
  }

  // 同桌已有进行中订单 → 本单标记为加菜
  const parent = db.prepare(
    `SELECT order_no FROM orders WHERE table_id = ? AND deleted = 0
       AND status IN ('PENDING','CONFIRMED','PREPARING','SERVED')
     ORDER BY id DESC LIMIT 1`
  ).get(table.id);

  const lines = [];
  let total = 0;
  let count = 0;

  for (const raw of items) {
    const qty = toInt(raw.quantity, 0);
    if (qty <= 0) fail('PARAM_INVALID', '菜品数量必须大于 0');

    const dish = db.prepare('SELECT * FROM dish WHERE id = ? AND deleted = 0').get(toInt(raw.dishId));
    if (!dish) fail('DISH_UNAVAILABLE');
    if (dish.status !== 1 || dish.sold_out === 1) fail('DISH_UNAVAILABLE', `「${dish.name}」已售罄或下架`);

    let price = dish.price;
    let sku = null;
    if (raw.skuId) {
      sku = db.prepare('SELECT * FROM dish_sku WHERE id = ? AND dish_id = ? AND deleted = 0')
        .get(toInt(raw.skuId), dish.id);
      if (!sku || sku.status !== 1) fail('DISH_UNAVAILABLE', `「${dish.name}」该规格不可售`);
      price = sku.price;
      if (sku.stock != null && sku.stock < qty) fail('DISH_UNAVAILABLE', `「${dish.name}」库存不足`);
    } else if (dish.stock != null && dish.stock < qty) {
      fail('DISH_UNAVAILABLE', `「${dish.name}」库存不足`);
    }

    const amount = round2(price * qty);
    total = round2(total + amount);
    count += qty;
    // 辣度和口味合成一条「口味」文案，订单、抽屉、小票都读这一个字段
    const flavorText = [String(raw.spicy || '').trim(), String(raw.flavor || '').trim()]
      .filter(Boolean).join(' / ') || null;
    lines.push({
      dishId: dish.id,
      dishName: dish.name,
      dishPrice: round2(price),
      skuId: sku ? sku.id : null,
      skuName: sku ? sku.spec_name : null,
      imageUrl: dish.image_url,
      unit: sku && sku.unit ? sku.unit : dish.unit,
      quantity: qty,
      amount,
      remark: String(raw.remark || '').trim() || null,
      flavor: flavorText
    });
  }

  const orderNo = nextOrderNo();
  const ts = nowStr();
  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO orders (order_no, table_id, table_no, status, total_amount, item_count,
         remark, customer_phone, parent_order_no, is_add_on, source, idempotency_key, created_at, updated_at)
       VALUES (?, ?, ?, 'PENDING', ?, ?, ?, ?, ?, ?, 'CUSTOMER', ?, ?, ?)`
    ).run(
      orderNo, table.id, table.table_no, total, count,
      remark || null, customerPhone || null,
      parent ? parent.order_no : null, parent ? 1 : 0,
      idempotencyKey || null, ts, ts
    );

    const orderId = db.prepare('SELECT id FROM orders WHERE order_no = ?').get(orderNo).id;
    const insertItem = db.prepare(
      `INSERT INTO order_item (order_id, dish_id, dish_name, dish_price, sku_id, sku_name,
         image_url, unit, quantity, amount, remark, flavor, returned_qty, version, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`
    );
    for (const line of lines) {
      insertItem.run(
        orderId, line.dishId, line.dishName, line.dishPrice, line.skuId, line.skuName,
        line.imageUrl, line.unit, line.quantity, line.amount, line.remark, line.flavor, ts
      );
      if (line.skuId) {
        db.prepare('UPDATE dish_sku SET stock = stock - ? WHERE id = ? AND stock IS NOT NULL')
          .run(line.quantity, line.skuId);
      } else {
        db.prepare('UPDATE dish SET stock = stock - ? WHERE id = ? AND stock IS NOT NULL')
          .run(line.quantity, line.dishId);
      }
    }

    db.prepare(
      `INSERT INTO order_status_log (order_id, from_status, to_status, operator_type, operator_id, remark, created_at)
       VALUES (?, NULL, 'PENDING', 'CUSTOMER', NULL, ?, ?)`
    ).run(orderId, '顾客下单', ts);

    setTableStatus(table.id, 'ORDERED');
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getOrder(orderNo);
}

// ---------- 查询 ----------
function mapItem(row) {
  return {
    id: row.id,
    dishId: row.dish_id,
    dishName: row.dish_name,
    dishPrice: round2(row.dish_price),
    skuId: row.sku_id,
    skuName: row.sku_name,
    imageUrl: row.image_url,
    unit: row.unit,
    quantity: row.quantity,
    amount: round2(row.amount),
    remark: row.remark,
    flavor: row.flavor,
    returnedQty: row.returned_qty,
    soldOut: false
  };
}

function refundInfo(orderId) {
  const rows = db.prepare(
    `SELECT a.remark, a.after_value FROM audit_log a
       JOIN order_item i ON a.target_id = CAST(i.id AS TEXT)
      WHERE a.action = 'ORDER_RETURN_DISH' AND i.order_id = ?
      ORDER BY a.id`
  ).all(orderId);
  const refund = db.prepare(
    `SELECT COALESCE(SUM(returned_qty * dish_price), 0) AS amount FROM order_item WHERE order_id = ?`
  ).get(orderId).amount;
  return {
    refundAmount: round2(refund),
    refundRemark: rows.map((r) => r.remark).filter(Boolean).join('；')
  };
}

function getOrder(orderNo) {
  const order = db.prepare('SELECT * FROM orders WHERE order_no = ? AND deleted = 0').get(String(orderNo));
  if (!order) fail('ORDER_NOT_FOUND');
  const items = db.prepare('SELECT * FROM order_item WHERE order_id = ? ORDER BY id').all(order.id);
  const timeline = db.prepare(
    'SELECT * FROM order_status_log WHERE order_id = ? ORDER BY id'
  ).all(order.id);
  const { refundAmount, refundRemark } = refundInfo(order.id);
  const pendingMinutes = order.status === 'PENDING'
    ? Math.floor((Date.now() - new Date(order.created_at.replace(' ', 'T')).getTime()) / 60000)
    : 0;

  return {
    id: order.id,
    orderNo: order.order_no,
    tableId: order.table_id,
    tableNo: order.table_no,
    status: order.status,
    statusText: statusText(order.status),
    totalAmount: round2(order.total_amount),
    paidAmount: order.paid_amount == null ? null : round2(order.paid_amount),
    itemCount: order.item_count,
    remark: order.remark,
    cancelReason: order.cancel_reason,
    isAddOn: order.is_add_on === 1,
    parentOrderNo: order.parent_order_no,
    createdAt: order.created_at,
    confirmedAt: order.confirmed_at,
    completedAt: order.completed_at,
    pendingMinutes,
    refundAmount,
    refundRemark,
    items: items.map(mapItem),
    // 同桌订单组：母单 + 未结的加菜单，结账时一起结
    group: groupSummary(order),
    timeline: timeline.map((t) => ({
      fromStatus: t.from_status,
      toStatus: t.to_status,
      toStatusText: statusText(t.to_status),
      operatorType: t.operator_type,
      operatorId: t.operator_id,
      remark: t.remark,
      createdAt: t.created_at
    }))
  };
}

function listOrders({ status, tableNo, dateFrom, dateTo, page = 1, size = 20 }) {
  const where = ['deleted = 0'];
  const args = [];
  if (status) {
    where.push('status = ?');
    args.push(status);
  }
  if (tableNo) {
    where.push('table_no LIKE ?');
    args.push(`%${tableNo}%`);
  }
  if (dateFrom) {
    where.push('created_at >= ?');
    args.push(`${dateFrom} 00:00:00`);
  }
  if (dateTo) {
    where.push('created_at < ?');
    const d = new Date(`${dateTo}T00:00:00`);
    d.setDate(d.getDate() + 1);
    const p = (n) => String(n).padStart(2, '0');
    args.push(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} 00:00:00`);
  }

  const whereSql = where.join(' AND ');
  const total = db.prepare(`SELECT COUNT(*) AS n FROM orders WHERE ${whereSql}`).get(...args).n;
  const limit = Math.min(Math.max(toInt(size, 20), 1), 200);
  const offset = (Math.max(toInt(page, 1), 1) - 1) * limit;
  const rows = db.prepare(
    `SELECT * FROM orders WHERE ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`
  ).all(...args, limit, offset);

  return {
    total,
    page: Math.max(toInt(page, 1), 1),
    size: limit,
    records: rows.map((o) => ({
      id: o.id,
      orderNo: o.order_no,
      tableNo: o.table_no,
      tableId: o.table_id,
      status: o.status,
      statusText: statusText(o.status),
      totalAmount: round2(o.total_amount),
      paidAmount: o.paid_amount == null ? null : round2(o.paid_amount),
      itemCount: o.item_count,
      remark: o.remark,
      isAddOn: o.is_add_on === 1,
      parentOrderNo: o.parent_order_no,
      createdAt: o.created_at,
      pendingMinutes: o.status === 'PENDING'
        ? Math.floor((Date.now() - new Date(o.created_at.replace(' ', 'T')).getTime()) / 60000)
        : 0
    }))
  };
}

function tableOrders(tableId) {
  const rows = db.prepare(
    `SELECT * FROM orders WHERE table_id = ? AND deleted = 0 ORDER BY id DESC LIMIT 30`
  ).all(tableId);
  return rows.map((o) => ({
    orderNo: o.order_no,
    status: o.status,
    statusText: statusText(o.status),
    totalAmount: round2(o.total_amount),
    itemCount: o.item_count,
    isAddOn: o.is_add_on === 1,
    createdAt: o.created_at
  }));
}

// ---------- 状态机 ----------
// ---------- 同桌订单组（母单 + 加菜单） ----------
// 同一张桌子的母单和它的加菜单算一组，结账、小票都按整组处理。
function rootOf(order) {
  if (!order) return null;
  if (!order.parent_order_no) return order;
  const root = db.prepare('SELECT * FROM orders WHERE order_no = ? AND deleted = 0').get(order.parent_order_no);
  return root || order;
}

function groupOf(order) {
  const root = rootOf(order);
  if (!root) return [];
  const rows = db.prepare(
    `SELECT * FROM orders
      WHERE deleted = 0 AND (id = ? OR parent_order_no = ?)
        AND status IN ('PENDING','CONFIRMED','PREPARING','SERVED')
      ORDER BY id`
  ).all(root.id, root.order_no);
  return rows.length ? rows : [root];
}

function groupSummary(order) {
  const rows = groupOf(order);
  const ids = rows.map((r) => r.id);
  if (!ids.length) return { rootNo: order.order_no, count: 0, totalAmount: 0, orders: [] };
  const marks = ids.map(() => '?').join(',');
  const totals = db.prepare(
    `SELECT order_id, COALESCE(SUM(returned_qty * dish_price), 0) AS refund FROM order_item
      WHERE order_id IN (${marks}) GROUP BY order_id`
  ).all(...ids);
  const refundMap = new Map(totals.map((t) => [t.order_id, t.refund]));
  return {
    rootNo: rootOf(order).order_no,
    count: rows.length,
    totalAmount: round2(rows.reduce((s, r) => s + r.total_amount, 0)),
    orders: rows.map((r) => ({
      orderNo: r.order_no,
      status: r.status,
      statusText: statusText(r.status),
      isAddOn: r.is_add_on === 1,
      totalAmount: round2(r.total_amount),
      refundAmount: round2(refundMap.get(r.id) || 0)
    }))
  };
}

// ---------- 结账（整桌合并） ----------
function settleGroup(orderNo, { paidAmount, remark, operatorType, operatorId }) {
  const order = db.prepare('SELECT * FROM orders WHERE order_no = ? AND deleted = 0').get(String(orderNo));
  if (!order) fail('ORDER_NOT_FOUND');
  const root = rootOf(order);
  const rows = groupOf(order);
  const targets = rows.filter((r) => r.status !== 'COMPLETED');

  const notServed = targets.filter((r) => r.status !== 'SERVED');
  if (notServed.length) {
    fail('ORDER_STATUS_ILLEGAL',
      `同桌还有 ${notServed.map((r) => r.order_no).join('、')} 没上齐，先点「已上齐」再结账`);
  }
  if (!targets.length) fail('ORDER_STATUS_ILLEGAL', '这一桌的订单都已经结过账了');

  const groupTotal = round2(targets.reduce((s, r) => s + r.total_amount, 0));
  const paid = paidAmount == null || paidAmount === '' ? groupTotal : round2(Number(paidAmount));
  if (paid < 0) fail('PARAM_INVALID', '实收金额不能为负数');

  const ts = nowStr();
  // 实收记在母单上（母单不在这批里就记第一单），加菜单记 0，合计口径不乱
  const paidTarget = targets.some((t) => t.id === root.id) ? root.id : targets[0].id;
  db.exec('BEGIN');
  try {
    targets.forEach((row) => {
      const amount = row.id === paidTarget ? paid : 0;
      db.prepare(
        `UPDATE orders SET status = 'COMPLETED', updated_at = ?, completed_at = ?, paid_at = ?,
           paid_amount = ?, version = version + 1 WHERE id = ?`
      ).run(ts, ts, ts, amount, row.id);
      db.prepare(
        `INSERT INTO order_status_log (order_id, from_status, to_status, operator_type, operator_id, remark, created_at)
         VALUES (?, ?, 'COMPLETED', ?, ?, ?, ?)`
      ).run(row.id, row.status, operatorType, operatorId == null ? null : operatorId,
        targets.length > 1 ? `同桌合并结账（${targets.length} 单）` : (remark || null), ts);
    });
    setTableStatus(root.table_id, 'FREE');
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    orderNo: root.order_no,
    settled: targets.map((t) => t.order_no),
    merged: targets.length > 1,
    groupTotal,
    paidAmount: paid
  };
}

function transition(orderNo, target, operatorType, operatorId, remark, paidAmount) {
  const order = db.prepare('SELECT * FROM orders WHERE order_no = ? AND deleted = 0').get(String(orderNo));
  if (!order) fail('ORDER_NOT_FOUND');

  const allowed = ALLOWED[order.status] || [];
  if (!allowed.includes(target)) {
    fail('ORDER_STATUS_ILLEGAL',
      `订单当前状态 ${statusText(order.status)} 不允许流转到 ${statusText(target)}`);
  }
  if (paidAmount != null && Number(paidAmount) < 0) fail('PARAM_INVALID', '实收金额不能为负数');

  const ts = nowStr();
  const sets = ['status = ?', 'updated_at = ?', 'version = version + 1'];
  const args = [target, ts];

  if (target === 'CONFIRMED') {
    sets.push('confirmed_at = ?');
    args.push(ts);
  }
  if (target === 'COMPLETED') {
    sets.push('completed_at = ?', 'paid_at = ?', 'paid_amount = ?');
    args.push(ts, ts, paidAmount == null ? order.total_amount : round2(paidAmount));
  }
  if (target === 'CANCELLED') {
    sets.push('cancel_reason = ?');
    args.push(remark || null);
  }
  args.push(order.id);

  db.exec('BEGIN');
  try {
    db.prepare(`UPDATE orders SET ${sets.join(', ')} WHERE id = ? AND status = ?`)
      .run(...args, order.status);

    if (target === 'CANCELLED') {
      const items = db.prepare('SELECT * FROM order_item WHERE order_id = ?').all(order.id);
      for (const item of items) {
        const qty = item.quantity - (item.returned_qty || 0);
        if (qty <= 0) continue;
        if (item.sku_id) {
          db.prepare('UPDATE dish_sku SET stock = stock + ? WHERE id = ? AND stock IS NOT NULL').run(qty, item.sku_id);
        } else {
          db.prepare('UPDATE dish SET stock = stock + ? WHERE id = ? AND stock IS NOT NULL').run(qty, item.dish_id);
        }
      }
      if (hasOtherActiveOrder(order.table_id, order.id)) setTableStatus(order.table_id, 'FREE');
    } else if (target === 'CONFIRMED') {
      setTableStatus(order.table_id, 'ORDERED');
    } else if (target === 'COMPLETED') {
      if (hasOtherActiveOrder(order.table_id, order.id)) setTableStatus(order.table_id, 'CHECKOUT');
    }

    db.prepare(
      `INSERT INTO order_status_log (order_id, from_status, to_status, operator_type, operator_id, remark, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(order.id, order.status, target, operatorType, operatorId == null ? null : operatorId, remark || null, ts);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getOrder(orderNo);
}

// ---------- 退菜 ----------
function returnDish(orderNo, itemId, quantity, reason, operator) {
  const qty = toInt(quantity, 0);
  if (qty <= 0) fail('PARAM_INVALID', '退菜数量必须大于 0');

  const order = db.prepare('SELECT * FROM orders WHERE order_no = ? AND deleted = 0').get(String(orderNo));
  if (!order) fail('ORDER_NOT_FOUND', `订单不存在：${orderNo}`);
  if (order.status === 'COMPLETED' || order.status === 'CANCELLED') {
    fail('ORDER_STATUS_ILLEGAL', '终态订单不可退菜，请走冲正流程');
  }

  const item = db.prepare('SELECT * FROM order_item WHERE id = ? AND order_id = ?').get(toInt(itemId), order.id);
  if (!item) fail('NOT_FOUND', '明细行不属于该订单');

  const returned = item.returned_qty || 0;
  if (returned + qty > item.quantity) {
    fail('ORDER_STATUS_ILLEGAL',
      `退菜数量超过可退数量（已点 ${item.quantity}，已退 ${returned}，本次申请 ${qty}）`);
  }

  const refund = round2(item.dish_price * qty);
  const ts = nowStr();

  db.exec('BEGIN');
  try {
    const r = db.prepare(
      `UPDATE order_item SET returned_qty = returned_qty + ?, version = version + 1
       WHERE id = ? AND order_id = ? AND returned_qty + ? <= quantity`
    ).run(qty, item.id, order.id, qty);
    if (r.changes === 0) {
      db.exec('ROLLBACK');
      fail('ORDER_STATUS_ILLEGAL', '该行已被并发退菜，请刷新后重试');
    }

    db.prepare(
      `UPDATE orders SET total_amount = total_amount - ?, item_count = item_count - ?, updated_at = ?
       WHERE id = ?`
    ).run(refund, qty, ts, order.id);

    if (item.sku_id) {
      db.prepare('UPDATE dish_sku SET stock = stock + ? WHERE id = ? AND stock IS NOT NULL').run(qty, item.sku_id);
    } else {
      db.prepare('UPDATE dish SET stock = stock + ? WHERE id = ? AND stock IS NOT NULL').run(qty, item.dish_id);
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* 已回滚 */ }
    throw err;
  }

  audit(operator, 'ORDER_RETURN_DISH', 'ORDER_ITEM', item.id,
    `qty=${item.quantity},returned=${returned}`,
    `returned=${returned + qty},refund=${refund.toFixed(2)}`,
    `${item.dish_name} / ${reason || '未填写原因'}`);

  return getOrder(orderNo);
}

// ---------- 小票 ----------
// 同桌的母单和加菜单合成一张小票：菜按单排列，金额按整桌合计。
function receipt(orderNo, shopName) {
  const base = getOrder(orderNo);
  const row = db.prepare('SELECT * FROM orders WHERE order_no = ? AND deleted = 0').get(String(orderNo));
  const root = rootOf(row) || row;
  const siblings = db.prepare(
    `SELECT * FROM orders WHERE deleted = 0 AND (id = ? OR parent_order_no = ?) ORDER BY id`
  ).all(root.id, root.order_no);

  const groups = siblings.map((r) => {
    const items = db.prepare('SELECT * FROM order_item WHERE order_id = ? ORDER BY id').all(r.id);
    return {
      orderNo: r.order_no,
      isAddOn: r.is_add_on === 1,
      status: r.status,
      statusText: statusText(r.status),
      totalAmount: round2(r.total_amount),
      paidAmount: r.paid_amount == null ? null : round2(r.paid_amount),
      refundAmount: refundInfo(r.id).refundAmount,
      items: items.map(mapItem)
    };
  });

  const items = [];
  groups.forEach((g) => {
    g.items.forEach((i) => {
      items.push({
        orderNo: g.orderNo,
        isAddOn: g.isAddOn,
        dishName: i.dishName,
        specText: [i.skuName, i.flavor].filter(Boolean).join('/'),
        remark: i.remark,
        quantity: i.quantity,
        returnedQty: i.returnedQty,
        dishPrice: i.dishPrice,
        amount: i.amount
      });
    });
  });

  const paidList = groups.map((g) => g.paidAmount).filter((v) => v != null);
  return {
    shopName: shopName || '我的餐厅',
    orderNo: groups.length > 1 ? root.order_no : base.orderNo,
    mergedNos: groups.length > 1 ? groups.filter((g) => g.orderNo !== root.order_no).map((g) => g.orderNo) : [],
    tableNo: base.tableNo,
    createdAt: base.createdAt,
    statusText: base.statusText,
    items,
    groups: groups.map((g) => ({
      orderNo: g.orderNo, isAddOn: g.isAddOn, statusText: g.statusText,
      totalAmount: g.totalAmount, itemCount: g.items.length
    })),
    merged: groups.length > 1,
    totalAmount: round2(groups.reduce((s, g) => s + g.totalAmount, 0)),
    paidAmount: paidList.length ? round2(paidList.reduce((s, v) => s + v, 0)) : null,
    refundAmount: round2(groups.reduce((s, g) => s + g.refundAmount, 0)),
    refundRemark: base.refundRemark,
    remark: base.remark,
    isAddOn: base.isAddOn,
    parentOrderNo: base.parentOrderNo,
    printedAt: nowStr(),
    itemCount: items.reduce((s, i) => s + i.quantity, 0)
  };
}

module.exports = {
  audit, getTableByToken, createOrder, getOrder, listOrders, tableOrders,
  transition, settleGroup, groupSummary, returnDish, receipt, setTableStatus, ACTIVE
};