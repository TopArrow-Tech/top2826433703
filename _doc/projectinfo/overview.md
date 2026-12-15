# 项目总览

## 标识

- 应用 ID：diancaibao
- 显示名：点菜宝
- 运行时（php / node / python / electron）：node（express 未使用，纯内置 http）
- 入口：`server/main.js`（`entry.main`），健康检查 `/__health`

## 技术栈

- 语言 / 运行时：Node.js 24（`node:http`、`node:sqlite`、`node:crypto`），零第三方依赖，不用 npm install
- 数据库（只用 SQLite）：`node:sqlite` 的 `DatabaseSync`，文件位于 `TOPARROW_DATA_DIR/diancaibao.db`
- 前端：原生 HTML + CSS + 原生 JS（hash 路由），无构建步骤、无 CDN、无框架
- 认证：scrypt 密码哈希 + HMAC-SHA256 自签令牌（令牌密钥首次启动随机生成，存在库里的 `app_meta.token_secret`）
- 初始化：首次启动由 `server/bootstrap.js` 把三个账号的密码设成固定初始口令 `Admin@123`（改 `bootstrap.js` 里的 `DEFAULT_PASSWORD` 即可换），`/api/admin/init` 只负责首次填门店名称
- 初始口令提示：`app_meta.pwd_is_default` 为 `1` 时，登录页直接显示初始密码，后台右下角常驻一条「建议改掉」提醒；任一账号改过密码后标记清零，提示消失
- 图片上传：写入 `TOPARROW_DATA_DIR/upload/dish/`，对外经 `/upload/…` 读取
- 导出：自写 xlsx 生成器（zip store + inlineStr），不依赖第三方库
- 小票：58mm 打印样式，浏览器直接打印

## 目录结构

```text
./
├── manifest.json          # 顶箭清单（node / sqlite / entry.main）
├── icon.png               # 应用图标 512×512
├── public/                # 三个前端：启动页 + 顾客端 + 管理端
│   ├── index.html         # 启动页：顾客端 / 管理端入口
│   ├── customer/          # 顾客点餐（选桌、菜单、购物车、订单）
│   └── admin/             # 门店后台（看板、订单、菜品、分类、桌台、审计、小票）
├── server/
│   ├── main.js            # HTTP 入口：健康检查、静态资源、路由分发
│   ├── auth.js            # 登录、令牌、权限点
│   ├── db.js              # 建库、种子数据、密码散列
│   ├── db/schema.sql      # 表结构（由原 Flyway V1 + V3 合并）
│   ├── db/seed.sql        # 62 道菜 / 9 分类 / 8 桌台 / 3 账号
│   ├── api/customer.js    # 顾客端接口
│   ├── api/admin.js       # 管理端接口（含导出、上传、小票）
│   ├── reset-password.js  # 命令行重置后台密码（忘记密码时用，不动业务数据）
│   └── lib/               # util（时间金额错误码）、orders（状态机）、xlsx
├── data/                  # 运行时数据目录（TOPARROW_DATA_DIR），不打包
└── _doc/                  # 方案、变更记录、发布规范
```

## 功能模块

| 模块 | 说明 | 关键路径 |
| --- | --- | --- |
| 启动页 | 顾客端 / 管理端两个入口 | `public/index.html` |
| 顾客点餐 | 选桌、分类菜单、规格弹层、购物车、下单、加菜、订单进度、取消 | `public/customer/`、`server/api/customer.js` |
| 门店看板 | 今日实收、订单数、待接单、桌台状态、热销、最近订单 | `public/admin/app.js`、`GET /api/admin/dashboard` |
| 订单管理 | 状态流转（待接单→已接单→制作中→已上齐→已结账）、退菜、结账、小票、导出 | `server/lib/orders.js`、`server/api/admin.js` |
| 菜品管理 | 增改、双规格、售罄、上下架、图片上传、批量改价、分页 | `public/admin/app.js`、`/api/admin/dishes` |
| 分类 / 桌台 | 分类排序；桌台增删改、点餐链接、标记空闲 | `/api/admin/categories`、`/api/admin/tables` |
| 审计日志 | 改价、退菜、导出、结账等关键动作留痕（仅 OWNER 可见） | `/api/admin/audit` |

## 业务口径（与原 Java 版一致）

- 订单状态：PENDING 待接单 / CONFIRMED 已接单 / PREPARING 制作中 / SERVED 已上齐 / COMPLETED 已结账 / CANCELLED 已取消；终态不可流转、不可退菜。
- 错误码：1001 参数、1002 未登录、1003 无权限、1004 不存在、1006 登录失败、2001 菜品不可用、2002 桌台不可用、3001 订单不存在、3002 状态非法、3003 重复提交、3004 购物车为空、5000 系统错误。
- 角色：OWNER 全部；MANAGER 统计/分类/菜品/桌台/订单读写 + 导出；STAFF 只读 + 接单上菜结账，看不到审计。
- 结账时若该桌还有活跃加菜单，桌台保持「已点餐」不释放。

## 注意事项

- 本应用在本机顶箭上运行，不部署到云或其它服务器。
- 资源全部本地化：没有 CDN、没有外部字体、没有联网请求（除访问自身的 `127.0.0.1`）。
- 只监听 `127.0.0.1:${TOPARROW_APP_PORT}`；数据只写 `TOPARROW_DATA_DIR`。
- 桌台点餐链接使用当前访问地址生成，只在同一台电脑上打开有效；手机扫码需要按「局域网功能」单独立项。
- 固定初始口令：三个账号第一次都是 `Admin@123`（见 `server/bootstrap.js` 的 `DEFAULT_PASSWORD`），登录页直接写明；首次启动只让填门店名称。登录后右下角会常驻「建议改掉」提醒，任一账号改过密码后自动消失。
- 这条是产品决定：发布检查里「包里不带账号密码」原本要求首启设置密码，现在按用户要求改成固定初始口令，需在发布说明里提醒「首次登录后请修改密码」。
- 忘记密码：跑 `server/reset-password.js 新密码`，只改密码不动业务数据。
- 店名存在 `app_meta.shop_name`，看板与小票都读它，可用环境变量 `APP_SHOP_NAME` 覆盖。
- 语言：目前只做中文单语，未接 `TOPARROW_LANG`；要做双语时再把界面文字抽到语言文件。