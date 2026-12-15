-- ============================================================
-- 点菜宝 · 初始菜单数据（示例内容，不是数据库导出）
-- 只有 category / admin_user / dining_table / dish / dish_sku 的 INSERT，
-- 不含任何订单、会员、账号密码或使用记录；账号密码留空，首次启动由使用者设置。
-- 数据源：《用户实拍菜单解析版 · 菜品数据清单》
-- 62 道菜 / 64 条价格行 / 9 个菜单板块；双规格菜品为独立 dish_sku 行
-- 价格均为清单印刷值；3 条待门店确认项按文档现值录入
-- 菜品图片：本次未提供可裁切实拍图，image_url 全部为 NULL（字段已预留）
-- ============================================================

-- 9 个菜单板块
INSERT INTO category (id, name, sort_no, status, deleted) VALUES (1, '行走江湖 · 招牌绝技', 1, 1, 0);
INSERT INTO category (id, name, sort_no, status, deleted) VALUES (2, '麻辣经典 · 爆款传奇', 2, 1, 0);
INSERT INTO category (id, name, sort_no, status, deleted) VALUES (3, '好吃好味 · 六大人气', 3, 1, 0);
INSERT INTO category (id, name, sort_no, status, deleted) VALUES (4, '畅销热卖 · 十大必点菜', 4, 1, 0);
INSERT INTO category (id, name, sort_no, status, deleted) VALUES (5, '私房菜 · 至味美食', 5, 1, 0);
INSERT INTO category (id, name, sort_no, status, deleted) VALUES (6, '小菜园 · 蔬香四溢', 6, 1, 0);
INSERT INTO category (id, name, sort_no, status, deleted) VALUES (7, '凉菜 · 别光喝酒来点凉菜', 7, 1, 0);
INSERT INTO category (id, name, sort_no, status, deleted) VALUES (8, '风味小吃 · 甄选汤煲', 8, 1, 0);
INSERT INTO category (id, name, sort_no, status, deleted) VALUES (9, '主食 · 来点主食不怕饿', 9, 1, 0);

-- 后台账号，三个角色。password 留空：首次启动由使用者在「初始化」页设置，
-- 包里不预置任何密码或密码哈希。三个账号先用同一个初始密码，登录后可各自修改。
INSERT INTO admin_user (id, username, password, real_name, role, status, deleted) VALUES (1, 'admin', '', '店长', 'OWNER', 1, 0);
INSERT INTO admin_user (id, username, password, real_name, role, status, deleted) VALUES (2, 'manager', '', '主管', 'MANAGER', 1, 0);
INSERT INTO admin_user (id, username, password, real_name, role, status, deleted) VALUES (3, 'staff', '', '服务员', 'STAFF', 1, 0);

-- 桌台 8 张：A01-A04 大厅、B01-B02 包间、C01-C02 露台；qr_token 为随机 24 字节 Base64URL
INSERT INTO dining_table (id, table_no, area, capacity, status, qr_token, sort_no, deleted) VALUES (1, 'A01', '大厅', 4, 'FREE', 'EZn-dD02av-cJcmp2QVh8dYo-wH6p1ma', 1, 0);
INSERT INTO dining_table (id, table_no, area, capacity, status, qr_token, sort_no, deleted) VALUES (2, 'A02', '大厅', 4, 'FREE', 'WDDBrJooYzUx-XRTbFqMDzeCtnWDUrEv', 2, 0);
INSERT INTO dining_table (id, table_no, area, capacity, status, qr_token, sort_no, deleted) VALUES (3, 'A03', '大厅', 2, 'FREE', 'k1W9oHnrXzCUsD7n6pC9LyDcLxaZQSw1', 3, 0);
INSERT INTO dining_table (id, table_no, area, capacity, status, qr_token, sort_no, deleted) VALUES (4, 'A04', '大厅', 6, 'FREE', 'He4qiXWF9gzJ6q6ks7DWL-Fnyf-A7JgO', 4, 0);
INSERT INTO dining_table (id, table_no, area, capacity, status, qr_token, sort_no, deleted) VALUES (5, 'B01', '包间', 8, 'FREE', 'pDm_dNiKqVOmzpD3TA0Zk1QKkDfktaBJ', 5, 0);
INSERT INTO dining_table (id, table_no, area, capacity, status, qr_token, sort_no, deleted) VALUES (6, 'B02', '包间', 10, 'FREE', 'wN9F5I9Ib98RdZ7AZcQmlbgFbNPqsQ7g', 6, 0);
INSERT INTO dining_table (id, table_no, area, capacity, status, qr_token, sort_no, deleted) VALUES (7, 'C01', '露台', 4, 'FREE', 'hbVGd5qNR7OuywZD1FaSCjW-Z_yD-l4Y', 7, 0);
INSERT INTO dining_table (id, table_no, area, capacity, status, qr_token, sort_no, deleted) VALUES (8, 'C02', '露台', 4, 'FREE', '8rjtQ8uwou4oHzyJAPUHhqTxsxwVx90J', 8, 0);

-- 菜品 62 道
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (1, 1, '沸腾水煮鱼', 68.00, '例', 2, '微辣,中辣,特辣', NULL, '麻辣；清江无利草鱼，当天活鱼现杀，贵阳优选辣椒、金阳花椒，一遍用油', 1, 1, 0, 1, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (2, 1, '杨梅柠檬茶', 9.00, '杯', 0, NULL, NULL, '解辣神器，酸甜冰饮', 0, 1, 0, 2, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (3, 1, '老坛酸菜鱼／鲜椒大麻鱼', 68.00, '例', 1, '微辣,中辣,特辣', '老坛酸菜,鲜椒大麻', '酸辣／鲜椒大麻，口味可选', 1, 1, 0, 3, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (4, 2, '铁锅毛血旺', 68.00, '例', 2, '微辣,中辣,特辣', NULL, '油汤煮制，热辣美味、口口鲜香', 1, 1, 0, 4, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (5, 2, '麻辣小龙虾', 58.00, '份', 2, '微辣,中辣,特辣', NULL, '鲜爽麻辣，吮指回味；大小份可选', 1, 1, 0, 5, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (6, 3, '江湖爆腰花', 58.00, '例', 0, NULL, NULL, '重口爆炒，红亮油润；菜单未标辣度', 0, 1, 0, 6, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (7, 3, '小炒肥肠', 48.00, '例', 0, NULL, NULL, '旺火爆炒，配芹菜辣椒；菜单未标辣度', 0, 1, 0, 7, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (8, 3, '大盘酸辣鸡胗', 38.00, '例', 1, '微辣,中辣,特辣', NULL, '酸辣开胃', 0, 1, 0, 8, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (9, 3, '臊子麻婆豆腐', 18.00, '例', 2, '微辣,中辣,特辣', NULL, '麻辣，砂锅盛装', 0, 1, 0, 9, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (10, 3, '江湖土豆丝', 19.00, '例', 0, NULL, NULL, '干香爽口；菜单未标辣度', 0, 1, 0, 10, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (11, 3, '爆炒莲白菜', 19.00, '例', 0, NULL, NULL, '清爽解腻；菜单未标辣度', 0, 1, 0, 11, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (12, 4, '牛蛙', 68.00, '份', 0, '不辣,微辣,中辣,特辣', '仔姜,麻辣,泡椒', '三种口味可选：仔姜、麻辣、泡椒', 1, 1, 0, 12, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (13, 4, '江湖香辣蟹', 78.00, '例', 0, NULL, NULL, '香辣干香；菜单原印时价，已由用户确认定价 78 元/例', 1, 1, 0, 13, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (14, 4, '芽菜回锅肉', 39.00, '例', 0, NULL, NULL, '咸香下饭；菜单未标辣度', 0, 1, 0, 14, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (15, 4, '吸溜耙鸡爪子', 48.00, '例', 2, '微辣,中辣,特辣', NULL, '软糯麻辣', 0, 1, 0, 15, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (16, 4, '重口味大片黄喉', 58.00, '例', 3, '不辣,微辣,中辣,特辣', NULL, '重口麻辣', 1, 1, 0, 16, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (17, 4, '农家土鸡煲', 48.00, '小份', 0, NULL, NULL, '汤煲类，鲜香；大小份可选', 1, 1, 0, 17, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (18, 4, '手抓辣子鸡', 48.00, '例', 2, '微辣,中辣,特辣', NULL, '干香麻辣', 1, 1, 0, 18, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (19, 4, '小炒黄牛肉', 48.00, '例', 0, NULL, NULL, '红亮快炒；菜单未标辣度', 1, 1, 0, 19, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (20, 4, '干锅鸭头', 48.00, '例', 1, '微辣,中辣,特辣', NULL, '麻辣干锅', 0, 1, 0, 20, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (21, 4, '桥头三嫩', 48.00, '例', 0, NULL, NULL, '快炒杂烩；菜单未标辣度', 0, 1, 0, 21, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (22, 4, '私家脆肚', 48.00, '例', 0, NULL, NULL, '爽脆，配辣椒炒制；菜单未标辣度', 0, 1, 0, 22, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (23, 4, '满盆土豆片', 22.00, '例', 0, NULL, NULL, '家常；菜单未标辣度', 0, 1, 0, 23, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (24, 5, '霸王炒牛骨', 88.00, '例', 0, NULL, NULL, '酱红油亮，铁盘盛装；菜单未标辣度', 1, 1, 0, 24, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (25, 5, '仔姜牛肉丝', 58.00, '例', 2, '微辣,中辣,特辣', NULL, '仔姜香辣', 0, 1, 0, 25, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (26, 5, '婆婆盆盆虾', 58.00, '例', 0, NULL, NULL, '红汤浸虾；菜单未标辣度', 0, 1, 0, 26, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (27, 5, '风吹酒鬼油边', 58.00, '例', 1, '微辣,中辣,特辣', NULL, '干香下饭，配大量红辣椒', 0, 1, 0, 27, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (28, 5, '鲜椒霸王肘子', 68.00, '例', 2, '微辣,中辣,特辣', NULL, '鲜椒调味，软烂入味；带畅销热卖标', 1, 1, 0, 28, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (29, 5, '江湖鲜椒鸡', 58.00, '例', 2, '微辣,中辣,特辣', NULL, '重油重香，青红鲜椒', 0, 1, 0, 29, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (30, 5, '鲜椒大麻牛肉', 68.00, '例', 3, '不辣,微辣,中辣,特辣', NULL, '麻味突出，铺满花椒', 0, 1, 0, 30, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (31, 5, '满盆牛肚', 58.00, '例', 2, '微辣,中辣,特辣', NULL, '红汤重口；带畅销热卖标', 0, 1, 0, 31, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (32, 5, '菠萝咕噜肉', 38.00, '例', 0, NULL, NULL, '酸甜口', 0, 1, 0, 32, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (33, 5, '农家一碗香', 32.00, '例', 0, NULL, NULL, '荤素混炒，家常', 0, 1, 0, 33, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (34, 5, '火爆猪肝', 32.00, '例', 0, NULL, NULL, '爆炒重口；菜单未标辣度', 0, 1, 0, 34, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (35, 5, '腊肉炒青笋', 38.00, '例', 0, NULL, NULL, '清爽油润', 0, 1, 0, 35, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (36, 6, '干锅有机菜花', 28.00, '例', 0, NULL, NULL, '干锅香辣；菜单未标辣度', 0, 1, 0, 36, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (37, 6, '湘味臭豆腐', 24.00, '例', 1, NULL, NULL, '蒜末辣椒浇头，湘味香辣', 0, 1, 0, 37, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (38, 6, '干煸豆角', 28.00, '例', 0, NULL, NULL, '干煸，配辣椒碎', 0, 1, 0, 38, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (39, 6, '清炒红薯叶', 32.00, '例', 0, NULL, NULL, '清炒，配蒜片', 0, 1, 0, 39, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (40, 6, '空心菜', 32.00, '例', 0, NULL, '清炒,蒜蓉', '两种做法可选：清炒、蒜蓉', 0, 1, 0, 40, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (41, 6, '蒜蓉茼蒿', 28.00, '例', 0, NULL, NULL, '蒜蓉清炒', 0, 1, 0, 41, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (42, 7, '口水鸡', 32.00, '例', 2, '微辣,中辣,特辣', NULL, '红油凉拌，麻辣', 0, 1, 0, 42, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (43, 7, '红油耳丝', 32.00, '例', 0, NULL, NULL, '红油凉拌；菜单数字被压印，暂按同排 32 元/例，待门店确认', 0, 1, 0, 43, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (44, 7, '夫妻肺片', 32.00, '例', 2, '微辣,中辣,特辣', NULL, '红油麻辣', 0, 1, 0, 44, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (45, 7, '蜜汁花蚬子', 18.00, '份', 0, NULL, NULL, '蜜汁甜口，配蒜蓉鲜椒；菜单未印全单位，按份录入待确认', 0, 1, 0, 45, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (46, 7, '擂椒皮蛋', 24.00, '例', 2, '微辣,中辣,特辣', NULL, '擂椒香辣', 0, 1, 0, 46, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (47, 7, '皮蛋豆腐', 18.00, '例', 0, NULL, NULL, '凉拌清淡', 0, 1, 0, 47, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (48, 7, '酸辣海带花生', 18.00, '份', 1, '微辣,中辣,特辣', NULL, '酸辣；菜单未印全单位，按份录入待确认', 0, 1, 0, 48, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (49, 7, '拍黄瓜', 14.00, '例', 0, NULL, NULL, '清爽解腻', 0, 1, 0, 49, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (50, 8, '解辣冰杨梅', 10.00, '份', 0, NULL, NULL, '冰镇酸甜，解辣；菜单未印规格，按份录入', 1, 1, 0, 50, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (51, 8, '手工冰粉', 9.00, '碗', 0, NULL, NULL, '红糖冰粉，解辣', 0, 1, 0, 51, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (52, 8, '老妈兔头', 14.00, '个', 2, '微辣,中辣,特辣', NULL, '麻辣卤味', 1, 1, 0, 52, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (53, 8, '来个梨', 12.00, '例', 0, NULL, NULL, '冰糖炖梨，甜润', 0, 1, 0, 53, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (54, 8, '红糖锅盔', 18.00, '例', 0, NULL, NULL, '红糖甜口', 0, 1, 0, 54, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (55, 8, '爆浆糍粑', 19.00, '例', 0, NULL, NULL, '软糯甜口', 0, 1, 0, 55, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (56, 8, '冷吃鸭头', 7.00, '个', 2, '微辣,中辣,特辣', NULL, '冷吃麻辣；另见 14 元/个 小标，按 7 元/个 录入待确认', 0, 1, 0, 56, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (57, 9, '牛肉小面', 14.00, '碗', 1, '微辣,中辣,特辣', NULL, '红汤牛肉面', 1, 1, 0, 57, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (58, 9, '肉酱芽菜拌面', 14.00, '份', 0, NULL, NULL, '干拌，肉酱芽菜；菜单未印规格，按份录入', 0, 1, 0, 58, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (59, 9, '豌杂小面', 14.00, '碗', 1, '微辣,中辣,特辣', NULL, '豌豆杂酱面', 0, 1, 0, 59, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (60, 9, '人间烟火炒饭', 14.00, '份', 0, NULL, NULL, '家常炒饭；菜单未印规格，按份录入', 0, 1, 0, 60, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (61, 9, '五常大米饭', 3.00, '碗', 0, NULL, NULL, '白米饭', 0, 1, 0, 61, 0, 0);
INSERT INTO dish (id, category_id, name, price, unit, spicy_level, spicy_options, flavor_options, description, is_recommend, status, sold_out, sort_no, version, deleted) VALUES (62, 9, '肉汤泡饭', 29.00, '份', 0, NULL, NULL, '汤泡饭；菜单未印规格，按份录入', 0, 1, 0, 62, 0, 0);

-- 双规格菜品：麻辣小龙虾 小份 58 / 大份 78；农家土鸡煲 小份 48 / 大份 88
INSERT INTO dish_sku (id, dish_id, spec_name, price, unit, stock, sort_no, status, deleted) VALUES (1, 5, '小份', 58.00, '份', NULL, 1, 1, 0);
INSERT INTO dish_sku (id, dish_id, spec_name, price, unit, stock, sort_no, status, deleted) VALUES (2, 5, '大份', 78.00, '份', NULL, 2, 1, 0);
INSERT INTO dish_sku (id, dish_id, spec_name, price, unit, stock, sort_no, status, deleted) VALUES (3, 17, '小份', 48.00, '小份', NULL, 1, 1, 0);
INSERT INTO dish_sku (id, dish_id, spec_name, price, unit, stock, sort_no, status, deleted) VALUES (4, 17, '大份', 88.00, '大份', NULL, 2, 1, 0);

-- 数据核对：菜品 62 道，价格行 64 条（62 道单规格 + 双规格各多 1 条）
