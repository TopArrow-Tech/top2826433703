'use strict';

// SQLite 访问层：库文件只落在 TOPARROW_DATA_DIR，首次启动建表并写入种子数据。

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { nowStr } = require('./lib/util');

const APP_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = process.env.TOPARROW_DATA_DIR || path.join(APP_ROOT, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'upload', 'dish');
const DB_FILE = path.join(DATA_DIR, 'diancaibao.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA synchronous = NORMAL;');

function meta(key) {
  const row = db.prepare('SELECT value FROM app_meta WHERE key = ?').get(key);
  return row ? row.value : null;
}

function setMeta(key, value) {
  db.prepare('INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, String(value));
}

function migrate() {
  db.exec(fs.readFileSync(path.join(__dirname, 'db', 'schema.sql'), 'utf8'));

  if (!meta('seed_version')) {
    const seedSql = fs.readFileSync(path.join(__dirname, 'db', 'seed.sql'), 'utf8');
    db.exec('BEGIN');
    try {
      db.exec(seedSql);
      setMeta('seed_version', '1');
      setMeta('seeded_at', nowStr());
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    console.log('[diancaibao] 初始库已创建：62 道菜 / 9 个分类 / 8 张桌台 / 3 个账号（密码待设置）');
  }

  // 包里不带默认密码：首次启动由使用者在「初始化」页设置。
  // 早期开发版把演示密码写进过库，这里一并清掉，避免旧库带着口令被打包。
  if (!meta('password_ready')) {
    const legacy = db.prepare("SELECT COUNT(*) AS n FROM admin_user WHERE password LIKE '$2%'").get().n;
    if (legacy > 0) db.prepare("UPDATE admin_user SET password = ''").run();
    const hasPassword = db.prepare("SELECT COUNT(*) AS n FROM admin_user WHERE password <> ''").get().n;
    setMeta('password_ready', hasPassword > 0 ? '1' : '0');
  }
}

migrate();

module.exports = { db, DB_FILE, DATA_DIR, UPLOAD_DIR, meta, setMeta };