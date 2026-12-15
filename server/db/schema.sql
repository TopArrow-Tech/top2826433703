-- 点菜宝 · SQLite 建表（对应原 H2/MySQL V1 + V3）
-- 时间统一由应用写入本地时间字符串，默认值仅作兜底。
-- 本文件只有 CREATE TABLE / CREATE INDEX 语句：不含任何用户数据，也不是数据库导出。
-- 首次启动由 server/db.js 在 TOPARROW_DATA_DIR 下执行。

CREATE TABLE IF NOT EXISTS app_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS category (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  sort_no    INTEGER NOT NULL DEFAULT 0,
  status     INTEGER NOT NULL DEFAULT 1,
  created_at TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  deleted    INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT uk_category_name UNIQUE (name, deleted)
);

CREATE TABLE IF NOT EXISTS dish (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id    INTEGER NOT NULL,
  name           TEXT    NOT NULL,
  description    TEXT,
  price          REAL    NOT NULL DEFAULT 0,
  image_url      TEXT,
  unit           TEXT,
  stock          INTEGER,
  spicy_level    INTEGER NOT NULL DEFAULT 0,
  spicy_options  TEXT,
  flavor_options TEXT,
  is_recommend   INTEGER NOT NULL DEFAULT 0,
  status         INTEGER NOT NULL DEFAULT 1,
  sold_out       INTEGER NOT NULL DEFAULT 0,
  sort_no        INTEGER NOT NULL DEFAULT 0,
  version        INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  deleted        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_dish_category ON dish (category_id, status, sort_no);
CREATE INDEX IF NOT EXISTS idx_dish_name ON dish (name);

CREATE TABLE IF NOT EXISTS dish_sku (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  dish_id    INTEGER NOT NULL,
  spec_name  TEXT    NOT NULL,
  price      REAL    NOT NULL,
  unit       TEXT,
  stock      INTEGER,
  sort_no    INTEGER NOT NULL DEFAULT 0,
  status     INTEGER NOT NULL DEFAULT 1,
  created_at TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  deleted    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sku_dish ON dish_sku (dish_id, status, sort_no);

CREATE TABLE IF NOT EXISTS dining_table (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  table_no   TEXT    NOT NULL,
  area       TEXT,
  capacity   INTEGER,
  status     TEXT    NOT NULL DEFAULT 'FREE',
  qr_token   TEXT    NOT NULL,
  sort_no    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  deleted    INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT uk_table_no UNIQUE (table_no, deleted),
  CONSTRAINT uk_qr_token UNIQUE (qr_token)
);

CREATE TABLE IF NOT EXISTS orders (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no        TEXT    NOT NULL,
  table_id        INTEGER NOT NULL,
  table_no        TEXT    NOT NULL,
  status          TEXT    NOT NULL DEFAULT 'PENDING',
  total_amount    REAL    NOT NULL DEFAULT 0,
  item_count      INTEGER NOT NULL DEFAULT 0,
  remark          TEXT,
  customer_phone  TEXT,
  cancel_reason   TEXT,
  paid_at         TEXT,
  paid_amount     REAL,
  parent_order_no TEXT,
  is_add_on       INTEGER NOT NULL DEFAULT 0,
  source          TEXT    NOT NULL DEFAULT 'CUSTOMER',
  confirmed_at    TEXT,
  completed_at    TEXT,
  idempotency_key TEXT,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  deleted         INTEGER NOT NULL DEFAULT 0,
  version         INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT uk_order_no UNIQUE (order_no)
);
CREATE INDEX IF NOT EXISTS idx_order_table ON orders (table_id, status);
CREATE INDEX IF NOT EXISTS idx_order_created ON orders (created_at);
CREATE INDEX IF NOT EXISTS idx_order_status_created ON orders (status, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS uk_order_idem ON orders (table_id, idempotency_key);

CREATE TABLE IF NOT EXISTS order_item (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id     INTEGER NOT NULL,
  dish_id      INTEGER NOT NULL,
  dish_name    TEXT    NOT NULL,
  dish_price   REAL    NOT NULL,
  sku_id       INTEGER,
  sku_name     TEXT,
  image_url    TEXT,
  unit         TEXT,
  quantity     INTEGER NOT NULL,
  amount       REAL    NOT NULL,
  remark       TEXT,
  flavor       TEXT,
  returned_qty INTEGER NOT NULL DEFAULT 0,
  version      INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_item_order ON order_item (order_id);
CREATE INDEX IF NOT EXISTS idx_item_dish ON order_item (dish_id);

CREATE TABLE IF NOT EXISTS admin_user (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT    NOT NULL,
  password      TEXT    NOT NULL,
  real_name     TEXT,
  role          TEXT    NOT NULL DEFAULT 'STAFF',
  status        INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  deleted       INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT uk_admin_username UNIQUE (username, deleted)
);

CREATE TABLE IF NOT EXISTS order_status_log (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id      INTEGER NOT NULL,
  from_status   TEXT,
  to_status     TEXT    NOT NULL,
  operator_type TEXT    NOT NULL,
  operator_id   INTEGER,
  remark        TEXT,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_log_order ON order_status_log (order_id, created_at);

CREATE TABLE IF NOT EXISTS audit_log (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  operator_id  INTEGER,
  operator     TEXT,
  action       TEXT    NOT NULL,
  target_type  TEXT,
  target_id    TEXT,
  before_value TEXT,
  after_value  TEXT,
  remark       TEXT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_log (action, created_at);