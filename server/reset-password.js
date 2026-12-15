// 忘记后台密码时，在命令行重置三个账号的密码。
// 用法（在应用根目录）：
//   <node> server/reset-password.js 新密码
// 数据目录与运行中的应用一致：读 TOPARROW_DATA_DIR，没设置则用应用根下的 data。
// 只改密码，不动菜单、订单等业务数据。

const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./auth');

const pwd = process.argv[2] || '';
if (pwd.length < 8) {
  console.error('新密码至少 8 位。用法：node server/reset-password.js 新密码');
  process.exit(1);
}

const dataDir = process.env.TOPARROW_DATA_DIR || path.join(__dirname, '..', 'data');
const file = path.join(dataDir, 'diancaibao.db');

let db;
try {
  db = new DatabaseSync(file);
} catch (err) {
  console.error(`打不开数据库：${file}`);
  console.error('请先让应用启动过一次，或确认 TOPARROW_DATA_DIR 指向数据目录。');
  process.exit(1);
}

const rows = db.prepare('SELECT username FROM admin_user WHERE deleted = 0').all();
if (!rows.length) {
  console.error('库里没有账号，先启动一次应用完成初始化。');
  process.exit(1);
}

const hash = hashPassword(pwd);
const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
db.prepare('UPDATE admin_user SET password = ?, updated_at = ? WHERE deleted = 0').run(hash, now);
db.prepare("INSERT INTO app_meta(key, value) VALUES('password_ready', '1') ON CONFLICT(key) DO UPDATE SET value = '1'").run();
// 手动重置过就不再算初始口令，登录页不会再显示默认密码
db.prepare("INSERT INTO app_meta(key, value) VALUES('pwd_is_default', '0') ON CONFLICT(key) DO UPDATE SET value = '0'").run();

console.log(`已重置 ${rows.map((r) => r.username).join('、')} 的密码。`);
console.log('登录后请在后台左下角「修改密码」换回自己的密码。');