'use strict';

// 首次启动把三个账号的密码设成固定的初始口令，让装上就能直接登录。
// 只在新库上做一次：已有密码的库不动，避免把用户改过的口令覆盖掉。

const { db, meta, setMeta } = require('./db');
const { hashPassword } = require('./lib/util');

// 登录页会直接显示这个口令，改这里即可
const DEFAULT_PASSWORD = 'Admin@123';

function applyDefaultPassword() {
  if (meta('password_ready') === '1') return false;
  const empty = db.prepare("SELECT COUNT(*) AS n FROM admin_user WHERE deleted = 0 AND password = ''").get().n;
  if (!empty) return false;
  db.prepare("UPDATE admin_user SET password = ?, updated_at = datetime('now','localtime') WHERE deleted = 0 AND password = ''")
    .run(hashPassword(DEFAULT_PASSWORD));
  setMeta('password_ready', '1');
  setMeta('pwd_is_default', '1');
  return true;
}

applyDefaultPassword();

module.exports = { DEFAULT_PASSWORD, applyDefaultPassword };