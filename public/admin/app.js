// 管理端：原生 ES 模块，无构建、无外链资源
const app = document.getElementById('app');

const state = {
  token: localStorage.getItem('dcb.adminToken') || '',
  user: JSON.parse(localStorage.getItem('dcb.adminUser') || 'null'),
  shopName: localStorage.getItem('dcb.shopName') || '',
  categories: [],
  pendingPrint: null
};

// 店名优先：设置过门店名称，界面上的应用名就换成店名
const brandName = () => state.shopName || '点菜宝';

function applyBrand(name) {
  if (name) {
    state.shopName = name;
    localStorage.setItem('dcb.shopName', name);
  }
  const el = document.querySelector('.brand');
  if (el) el.innerHTML = esc(brandName()) + '<small>门店管理后台</small>';
  document.title = brandName() + ' · 管理后台';
}

async function loadBrand() {
  if (state.shopName) return state.shopName;
  try {
    const d = await api('/api/shop');
    applyBrand(d.shopName || '');
  } catch { /* 取不到就用应用名 */ }
  return state.shopName;
}

const money = (n) => `¥${Number(n || 0).toFixed(2)}`;
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function toast(text, ms = 2000) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

async function api(path, options = {}) {
  const headers = Object.assign({}, options.headers || {});
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  if (options.body && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const res = await fetch(path, { ...options, headers });
  let payload = null;
  try { payload = await res.json(); } catch { /* ignore */ }
  if (res.status === 401 && path !== '/api/admin/login') {
    logout();
    throw new Error('登录已失效，请重新登录');
  }
  if (!res.ok || !payload || payload.code !== 0) {
    throw new Error((payload && payload.message) || `请求失败(${res.status})`);
  }
  return payload.data;
}

function logout() {
  state.token = '';
  state.user = null;
  localStorage.removeItem('dcb.adminToken');
  localStorage.removeItem('dcb.adminUser');
  location.hash = '#/login';
}

// ---------- 抽屉 ----------
function openDrawer(html, onMount) {
  closeDrawer();
  const mask = document.createElement('div');
  mask.className = 'drawer-mask';
  mask.id = 'drawerMask';
  mask.innerHTML = `<div class="drawer" id="drawerBody">${html}</div>`;
  mask.addEventListener('click', (e) => { if (e.target === mask) closeDrawer(); });
  document.body.appendChild(mask);
  const close = mask.querySelector('[data-close]');
  if (close) close.addEventListener('click', closeDrawer);
  if (onMount) onMount(mask.querySelector('#drawerBody'));
}

function closeDrawer() {
  const old = document.getElementById('drawerMask');
  if (old) old.remove();
}

// ---------- 框架 ----------
const NAV = [
  { key: 'dashboard', label: '营业看板' },
  { key: 'orders', label: '订单管理' },
  { key: 'dishes', label: '菜品管理' },
  { key: 'categories', label: '分类管理' },
  { key: 'tables', label: '桌台管理' },
  { key: 'audit', label: '审计日志' }
];

function shell(activeKey, content) {
  const nav = NAV.filter((n) => n.key !== 'audit' || (state.user && state.user.role === 'OWNER'));
  app.innerHTML = `
    <div class="layout">
      <aside class="sidebar">
        <div class="brand">${esc(brandName())}<small>门店管理后台</small></div>
        ${nav.map((n) => `<a href="#/${n.key}" class="${n.key === activeKey ? 'on' : ''}">${n.label}</a>`).join('')}
        <div class="foot">
          ${esc(state.user ? state.user.name : '')}${state.user && state.user.name !== state.user.roleText ? ' · ' + esc(state.user.roleText) : ''}<br>
          <a href="javascript:void 0" id="pwdLink" style="color:#e2a49e">修改密码</a>
          <a href="javascript:void 0" id="logoutLink" style="color:#e2a49e">退出登录</a>
        </div>
      </aside>
      <main class="main">${content}</main>
    </div>`;
  const out = document.getElementById('logoutLink');
  if (out) out.addEventListener('click', logout);
  const pwd = document.getElementById('pwdLink');
  if (pwd) pwd.addEventListener('click', openChangePassword);
  document.title = brandName() + ' · 管理后台';
  if (!state.shopName) loadBrand();
  syncPwdTip();
}

// 还在用初始密码时，页面右上角挂一条提醒（固定定位，换页面也不会被冲掉）
function syncPwdTip() {
  const old = document.getElementById('pwdTip');
  if (old) old.remove();
  if (!state.user || !state.user.pwdDefault) return;
  const tip = document.createElement('div');
  tip.id = 'pwdTip';
  tip.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:50;max-width:300px;padding:10px 12px;border-radius:8px;background:#fff4e5;color:#8a5300;font-size:13px;box-shadow:0 6px 18px rgba(0,0,0,.08)';
  tip.innerHTML = '现在还是初始密码，谁拿到这台电脑都能进。<a href="javascript:void 0" id="pwdTipLink" style="color:#c2410c;font-weight:600">马上改掉</a>';
  document.body.appendChild(tip);
  const link = document.getElementById('pwdTipLink');
  if (link) link.addEventListener('click', openChangePassword);
}

// 改自己的密码：三个角色都能改，改完立刻生效
function openChangePassword() {
  openDrawer(`
    <div class="drawer-head"><div><h3>修改密码</h3><div class="muted">账号 ${esc(state.user ? state.user.username : '')}</div></div>
      <button class="close" data-close>×</button></div>
    <div class="field"><label>原密码</label><input id="oldPwd" type="password" autocomplete="current-password"></div>
    <div class="field"><label>新密码（至少 8 位）</label><input id="newPwd" type="password" autocomplete="new-password"></div>
    <div class="field"><label>再输一次</label><input id="newPwd2" type="password" autocomplete="new-password"></div>
    <button class="btn primary" id="savePwd" style="width:100%;margin-top:10px">保存</button>`, (box) => {
    box.querySelector('#savePwd').addEventListener('click', async () => {
      const oldPassword = box.querySelector('#oldPwd').value;
      const newPassword = box.querySelector('#newPwd').value;
      const again = box.querySelector('#newPwd2').value;
      if (newPassword.length < 8) return toast('新密码至少 8 位');
      if (newPassword !== again) return toast('两次输入的新密码不一致');
      try {
        await api('/api/admin/password', { method: 'POST', body: JSON.stringify({ oldPassword, newPassword }) });
        if (state.user) state.user.pwdDefault = false;
        localStorage.setItem('dcb.adminUser', JSON.stringify(state.user || {}));
        closeDrawer();
        toast('密码已更新');
        syncPwdTip();
      } catch (err) { toast(err.message, 2600); }
    });
  });
}

// ---------- 登录 / 首次初始化 ----------
function enterAdmin(data) {
  state.token = data.token;
  state.user = data.user;
  localStorage.setItem('dcb.adminToken', data.token);
  localStorage.setItem('dcb.adminUser', JSON.stringify(data.user));
  location.hash = '#/dashboard';
}

function renderSetup(init) {
  app.innerHTML = `
    <div class="login-wrap">
      <div class="login-card">
        <h1>点菜宝</h1>
        <div class="sub">第一次使用，给门店起个名字</div>
        <div class="field"><label>门店名称（小票和看板会显示）</label><input id="shopName" maxlength="40" placeholder="比如：老李家常菜"></div>
        <button class="btn primary" id="setupBtn" style="width:100%;padding:11px">开始使用</button>
        <div class="hint">账号 admin，初始密码 ${esc(init.defaultPassword || 'Admin@123')}；manager（主管）、staff（服务员）用同一个密码。登录后可在左下角各自修改。</div>
      </div>
    </div>`;

  const submit = async () => {
    const shopName = document.getElementById('shopName').value.trim();
    if (!shopName) return toast('先填个门店名称');
    const btn = document.getElementById('setupBtn');
    btn.disabled = true;
    btn.textContent = '保存中…';
    try {
      const res = await api('/api/admin/init', { method: 'POST', body: JSON.stringify({ shopName }) });
      applyBrand((res && res.shopName) || shopName);
      toast('门店名称已保存，用初始密码登录吧', 2600);
      renderLogin();
    } catch (err) {
      toast(err.message, 2600);
      btn.disabled = false;
      btn.textContent = '开始使用';
    }
  };
  document.getElementById('setupBtn').addEventListener('click', submit);
  document.getElementById('shopName').addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
}

async function renderLogin() {
  let init = { needSetup: false, defaultPassword: '' };
  try {
    init = await api('/api/admin/init');
  } catch { /* 拿不到就当正常登录页 */ }
  if (init.needSetup) return renderSetup(init);
  if (init.shopName) applyBrand(init.shopName);
  const pwdLine = init.defaultPassword
    ? `<b>初始密码</b>：<b>${esc(init.defaultPassword)}</b>（三个账号通用，登录后请到左下角改成自己的）`
    : '<b>密码</b>：第一次使用时的初始密码，或你自己改过的那个，三个账号各自独立';

  app.innerHTML = `
    <div class="login-wrap">
      <div class="login-card">
        <h1>${esc(brandName())}</h1>
        <div class="sub">门店管理后台</div>
        <div class="field"><label>账号</label><input id="username" autocomplete="username" value="admin" placeholder="请输入账号"></div>
        <div class="field"><label>密码</label><input id="password" type="password" autocomplete="current-password" placeholder="请输入密码"></div>
        <button class="btn primary" id="loginBtn" style="width:100%;padding:11px">登录</button>
        <div class="hint">
          <b>账号</b>：admin（店长）· manager（主管）· staff（服务员）<br>
          ${pwdLine}<br>
          忘记密码：在应用目录运行 <b>reset-password.js</b> 重置，只改密码，不动订单。
        </div>
      </div>
    </div>`;

  const submit = async () => {
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    if (!username || !password) return toast('请输入账号和密码');
    const btn = document.getElementById('loginBtn');
    btn.disabled = true;
    btn.textContent = '登录中…';
    try {
      const data = await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ username, password }) });
      enterAdmin(data);
    } catch (err) {
      toast(err.message);
      // 口令被清空过的库（比如从开发版升上来）会在这里自动回到设置页
      const st = await api('/api/admin/init').catch(() => null);
      if (st && st.needSetup) { renderSetup(st); return; }
      btn.disabled = false;
      btn.textContent = '登录';
    }
  };
  document.getElementById('loginBtn').addEventListener('click', submit);
  document.getElementById('password').addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
}

// ---------- 看板 ----------
async function renderDashboard() {
  shell('dashboard', '<div class="muted">加载中…</div>');
  try {
    const d = await api('/api/admin/dashboard');
    const main = document.querySelector('.main');
    main.innerHTML = `
      <div class="page-head">
        <div><h2>营业看板</h2><div class="sub">${esc(d.shopName)} · 数据更新于刚刚</div></div>
        <div class="actions"><a class="btn" href="#/orders">查看全部订单</a></div>
      </div>
      <div class="grid-stat">
        <div class="stat"><div class="label">今日营业实收</div><div class="value">${money(d.todayRevenue)}<small>${d.todayPaidCount} 单已结账</small></div></div>
        <div class="stat"><div class="label">今日订单</div><div class="value">${d.todayOrderCount}<small>单</small></div></div>
        <div class="stat accent"><div class="label">待接单</div><div class="value">${d.pendingCount}<small>单</small></div></div>
        <div class="stat"><div class="label">进行中</div><div class="value">${d.activeCount}<small>单</small></div></div>
      </div>
      <div class="card" style="margin-bottom:16px">
        <b>桌台状态</b>
        <div class="muted" style="margin-top:6px">空闲 ${d.tableSummary.free} 桌 · 已点餐 ${d.tableSummary.ordered} 桌 · 待清台 ${d.tableSummary.checkout} 桌</div>
      </div>
      <div style="display:grid;grid-template-columns:1.2fr 1fr;gap:16px" class="dash-grid">
        <div class="card">
          <b>今日热销</b>
          <table style="margin-top:10px">
            <thead><tr><th>菜品</th><th class="num">份数</th><th class="num">金额</th></tr></thead>
            <tbody>
              ${d.topDishes.length ? d.topDishes.map((x) => `<tr><td>${esc(x.name)}</td><td class="num">${x.qty}</td><td class="num">${money(x.amount)}</td></tr>`).join('')
                : '<tr><td colspan="3" class="empty">今天还没有销量</td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="card">
          <b>最近订单</b>
          <table style="margin-top:10px">
            <thead><tr><th>桌台</th><th>状态</th><th class="num">金额</th></tr></thead>
            <tbody>
              ${d.recentOrders.length ? d.recentOrders.map((o) => `<tr>
                <td><a href="#/orders?no=${encodeURIComponent(o.orderNo)}">${esc(o.tableNo)}</a></td>
                <td><span class="tag ${o.status}">${esc(o.statusText)}</span></td>
                <td class="num">${money(o.totalAmount)}</td></tr>`).join('')
                : '<tr><td colspan="3" class="empty">还没有订单</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;
  } catch (err) {
    document.querySelector('.main').innerHTML = `<div class="empty">${esc(err.message)}</div>`;
  }
}

// ---------- 分类 ----------
async function renderCategories() {
  shell('categories', `
    <div class="page-head">
      <div><h2>分类管理</h2><div class="sub">菜单左侧的板块顺序，按排序号升序展示</div></div>
      <div class="actions"><button class="btn primary" id="addCat">新增分类</button></div>
    </div>
    <div class="card" id="catTable"><div class="muted">加载中…</div></div>`);

  const load = async () => {
    state.categories = await api('/api/admin/categories');
    document.getElementById('catTable').innerHTML = `
      <table>
        <thead><tr><th>排序</th><th>名称</th><th class="num">菜品数</th><th>状态</th><th style="width:150px">操作</th></tr></thead>
        <tbody>
          ${state.categories.map((c) => `<tr>
            <td>${c.sortNo}</td>
            <td>${esc(c.name)}</td>
            <td class="num">${c.dishCount}</td>
            <td>${c.status ? '<span class="tag FREE">启用</span>' : '<span class="tag CANCELLED">停用</span>'}</td>
            <td>
              <button class="btn sm" data-edit="${c.id}">编辑</button>
              <button class="btn sm danger" data-del="${c.id}">删除</button>
            </td></tr>`).join('')}
        </tbody>
      </table>`;
  };

  const openEditor = (cat) => {
    openDrawer(`
      <div class="drawer-head"><div><h3>${cat ? '编辑分类' : '新增分类'}</h3><div class="muted">名称重复会保存失败</div></div>
        <button class="close" data-close>×</button></div>
      <div class="field"><label>分类名称</label><input id="catName" value="${esc(cat ? cat.name : '')}" placeholder="例如：招牌热菜"></div>
      <div class="row2">
        <div class="field"><label>排序号</label><input id="catSort" type="number" value="${cat ? cat.sortNo : state.categories.length + 1}"></div>
        <div class="field"><label>状态</label><select id="catStatus">
          <option value="1" ${!cat || cat.status ? 'selected' : ''}>启用</option>
          <option value="0" ${cat && !cat.status ? 'selected' : ''}>停用</option>
        </select></div>
      </div>
      <button class="btn primary" id="saveCat" style="width:100%;margin-top:8px">保存</button>`, (box) => {
      box.querySelector('#saveCat').addEventListener('click', async () => {
        const body = {
          name: box.querySelector('#catName').value.trim(),
          sortNo: Number(box.querySelector('#catSort').value),
          status: Number(box.querySelector('#catStatus').value)
        };
        try {
          if (cat) await api(`/api/admin/categories/${cat.id}`, { method: 'PUT', body: JSON.stringify(body) });
          else await api('/api/admin/categories', { method: 'POST', body: JSON.stringify(body) });
          closeDrawer();
          toast('已保存');
          load();
        } catch (err) { toast(err.message); }
      });
    });
  };

  document.getElementById('addCat').addEventListener('click', () => openEditor(null));
  document.getElementById('catTable').addEventListener('click', async (e) => {
    const edit = e.target.closest('[data-edit]');
    if (edit) return openEditor(state.categories.find((c) => c.id === Number(edit.dataset.edit)));
    const del = e.target.closest('[data-del]');
    if (del && confirm('确定删除这个分类吗？')) {
      try {
        await api(`/api/admin/categories/${del.dataset.del}`, { method: 'DELETE' });
        toast('已删除');
        load();
      } catch (err) { toast(err.message, 2600); }
    }
  });

  load().catch((err) => { document.getElementById('catTable').innerHTML = `<div class="empty">${esc(err.message)}</div>`; });
}

// ---------- 菜品 ----------
const dishFilters = { keyword: '', categoryId: '', status: '', page: 1, size: 20 };

async function renderDishes() {
  shell('dishes', `
    <div class="page-head">
      <div><h2>菜品管理</h2><div class="sub">支持上传图片、双规格、售罄与批量改价</div></div>
      <div class="actions">
        <button class="btn" id="batchPrice">批量改价</button>
        <button class="btn primary" id="addDish">新增菜品</button>
      </div>
    </div>
    <div class="filters">
      <input id="kw" placeholder="搜菜名" value="${esc(dishFilters.keyword)}">
      <select id="catSel"><option value="">全部分类</option></select>
      <select id="statusSel">
        <option value="">全部状态</option>
        <option value="1">上架</option>
        <option value="0">下架</option>
      </select>
      <button class="btn" id="searchBtn">查询</button>
    </div>
    <div class="card" id="dishTable"><div class="muted">加载中…</div></div>`);

  const catSel = document.getElementById('catSel');
  state.categories = state.categories.length ? state.categories : await api('/api/admin/categories');
  catSel.innerHTML = '<option value="">全部分类</option>' + state.categories
    .map((c) => `<option value="${c.id}" ${String(dishFilters.categoryId) === String(c.id) ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  document.getElementById('statusSel').value = dishFilters.status;

  const load = async () => {
    const qs = new URLSearchParams({
      keyword: dishFilters.keyword, categoryId: dishFilters.categoryId,
      status: dishFilters.status, page: dishFilters.page, size: dishFilters.size
    });
    const data = await api(`/api/admin/dishes?${qs}`);
    document.getElementById('dishTable').innerHTML = `
      <table>
        <thead><tr>
          <th style="width:36px"><input type="checkbox" id="checkAll"></th>
          <th style="width:64px">图片</th><th>菜品</th><th>分类</th>
          <th class="num">价格</th><th class="num">库存</th><th>状态</th><th style="width:210px">操作</th>
        </tr></thead>
        <tbody>
          ${data.records.map((d) => `<tr>
            <td><input type="checkbox" class="row-check" value="${d.id}"></td>
            <td>${d.imageUrl ? `<img class="thumb" src="${esc(d.imageUrl)}">` : '<div class="thumb placeholder">无图</div>'}</td>
            <td><b>${esc(d.name)}</b>${d.skus.length ? `<div class="muted">${d.skus.map((s) => esc(s.specName) + money(s.price)).join(' / ')}</div>` : ''}</td>
            <td class="muted">${esc(d.categoryName || '')}</td>
            <td class="num price">${money(d.price)}</td>
            <td class="num">${d.stock == null ? '—' : d.stock}</td>
            <td>
              <span class="tag ${d.status ? 'FREE' : 'CANCELLED'}">${d.status ? '上架' : '下架'}</span>
              ${d.soldOut ? '<span class="tag PENDING">售罄</span>' : ''}
            </td>
            <td>
              <button class="btn sm" data-edit="${d.id}">编辑</button>
              <button class="btn sm" data-toggle="${d.id}" data-status="${d.status}">${d.status ? '下架' : '上架'}</button>
              <button class="btn sm" data-soldout="${d.id}" data-sold="${d.soldOut ? 1 : 0}">${d.soldOut ? '恢复' : '售罄'}</button>
            </td></tr>`).join('')}
        </tbody>
      </table>
      <div class="pager">
        <span class="muted">共 ${data.total} 道菜 · 第 ${data.page} / ${Math.max(1, Math.ceil(data.total / dishFilters.size))} 页</span>
        <span class="pager-btns">
          <button class="btn sm" data-page="${data.page - 1}" ${data.page <= 1 ? 'disabled' : ''}>上一页</button>
          <button class="btn sm" data-page="${data.page + 1}" ${data.page * dishFilters.size >= data.total ? 'disabled' : ''}>下一页</button>
        </span>
      </div>`;

    const checkAll = document.getElementById('checkAll');
    checkAll.addEventListener('change', () => {
      document.querySelectorAll('.row-check').forEach((c) => { c.checked = checkAll.checked; });
    });
  };

  document.getElementById('dishTable').addEventListener('click', (e) => {
    const pageBtn = e.target.closest('[data-page]');
    if (!pageBtn || pageBtn.disabled) return;
    dishFilters.page = Number(pageBtn.dataset.page);
    load().catch((err) => toast(err.message, 2600));
  });

  const openEditor = (dish) => {
    const skus = dish ? dish.skus.slice() : [];
    openDrawer(`
      <div class="drawer-head"><div><h3>${dish ? '编辑菜品' : '新增菜品'}</h3><div class="muted">图片可上传，也可直接填路径</div></div>
        <button class="close" data-close>×</button></div>
      <div class="row2">
        <div class="field"><label>菜品名称</label><input id="dName" value="${esc(dish ? dish.name : '')}"></div>
        <div class="field"><label>分类</label><select id="dCat">
          ${state.categories.map((c) => `<option value="${c.id}" ${dish && dish.categoryId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
        </select></div>
      </div>
      <div class="row2">
        <div class="field"><label>价格（元）</label><input id="dPrice" type="number" step="0.01" value="${dish ? dish.price : ''}"></div>
        <div class="field"><label>单位</label><input id="dUnit" value="${esc(dish ? dish.unit || '' : '')}" placeholder="例 / 份 / 杯"></div>
      </div>
      <div class="field"><label>描述</label><textarea id="dDesc" rows="2">${esc(dish ? dish.description || '' : '')}</textarea></div>
      <div class="row2">
        <div class="field"><label>辣度等级（0-3）</label><input id="dSpicy" type="number" min="0" max="3" value="${dish ? dish.spicyLevel : 0}"></div>
        <div class="field"><label>库存（留空表示不限）</label><input id="dStock" type="number" value="${dish && dish.stock != null ? dish.stock : ''}"></div>
      </div>
      <div class="field"><label>辣度选项（逗号分隔）</label><input id="dSpicyOpt" value="${esc(dish ? dish.spicyOptions.join(',') : '')}" placeholder="微辣,中辣,特辣"></div>
      <div class="field"><label>口味选项（逗号分隔）</label><input id="dFlavor" value="${esc(dish ? dish.flavorOptions.join(',') : '')}" placeholder="老坛酸菜,鲜椒大麻"></div>
      <div class="field"><label><input type="checkbox" id="dRecommend" ${dish && dish.isRecommend ? 'checked' : ''}> 设为招牌推荐</label></div>

      <div class="section-title">菜品图片</div>
      <div class="upload-row">
        ${dish && dish.imageUrl ? `<img class="img-preview" id="imgPreview" src="${esc(dish.imageUrl)}">` : '<img class="img-preview" id="imgPreview" style="display:none">'}
        <div style="flex:1">
          <input id="dImage" value="${esc(dish ? dish.imageUrl || '' : '')}" placeholder="点下面按钮上传本地图片，或填 /upload/… 路径">
          <div style="margin-top:8px"><input type="file" id="fileInput" accept="image/png,image/jpeg,image/webp,image/gif"></div>
        </div>
      </div>

      <div class="section-title">规格（多规格时价格以规格为准；留空表示单规格）</div>
      <div id="skuList"></div>
      <button class="btn sm" id="addSku">+ 增加规格</button>

      <button class="btn primary" id="saveDish" style="width:100%;margin-top:18px">保存</button>`, (box) => {
      const renderSkus = () => {
        box.querySelector('#skuList').innerHTML = skus.map((s, i) => `
          <div class="sku-row">
            <input placeholder="规格名，如 大份" value="${esc(s.specName)}" data-sku-name="${i}">
            <input type="number" step="0.01" placeholder="价格" value="${s.price}" data-sku-price="${i}">
            <input placeholder="单位" value="${esc(s.unit || '')}" data-sku-unit="${i}">
            <button class="btn sm danger" data-sku-del="${i}">×</button>
          </div>`).join('');
      };
      renderSkus();

      box.querySelector('#addSku').addEventListener('click', () => { skus.push({ specName: '', price: '', unit: '' }); renderSkus(); });
      box.querySelector('#skuList').addEventListener('input', (e) => {
        const t = e.target;
        if (t.dataset.skuName != null) skus[Number(t.dataset.skuName)].specName = t.value;
        if (t.dataset.skuPrice != null) skus[Number(t.dataset.skuPrice)].price = t.value;
        if (t.dataset.skuUnit != null) skus[Number(t.dataset.skuUnit)].unit = t.value;
      });
      box.querySelector('#skuList').addEventListener('click', (e) => {
        const del = e.target.closest('[data-sku-del]');
        if (del) { skus.splice(Number(del.dataset.skuDel), 1); renderSkus(); }
      });

      box.querySelector('#fileInput').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) return toast('图片不能超过 5MB');
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const res = await api('/api/admin/dishes/upload-image', {
              method: 'POST',
              body: JSON.stringify({ filename: file.name, data: reader.result })
            });
            box.querySelector('#dImage').value = res.path;
            const preview = box.querySelector('#imgPreview');
            preview.src = res.path;
            preview.style.display = '';
            toast('图片已上传');
          } catch (err) { toast(err.message); }
        };
        reader.readAsDataURL(file);
      });

      box.querySelector('#saveDish').addEventListener('click', async () => {
        const body = {
          name: box.querySelector('#dName').value.trim(),
          categoryId: Number(box.querySelector('#dCat').value),
          price: Number(box.querySelector('#dPrice').value || 0),
          unit: box.querySelector('#dUnit').value.trim(),
          description: box.querySelector('#dDesc').value.trim(),
          spicyLevel: Number(box.querySelector('#dSpicy').value || 0),
          stock: box.querySelector('#dStock').value === '' ? null : Number(box.querySelector('#dStock').value),
          spicyOptions: box.querySelector('#dSpicyOpt').value,
          flavorOptions: box.querySelector('#dFlavor').value,
          isRecommend: box.querySelector('#dRecommend').checked,
          imageUrl: box.querySelector('#dImage').value.trim(),
          skus: skus.filter((s) => String(s.specName || '').trim()).map((s) => ({
            specName: String(s.specName).trim(),
            price: Number(s.price || 0),
            unit: s.unit || ''
          }))
        };
        try {
          if (dish) await api(`/api/admin/dishes/${dish.id}`, { method: 'PUT', body: JSON.stringify(body) });
          else await api('/api/admin/dishes', { method: 'POST', body: JSON.stringify(body) });
          closeDrawer();
          toast('已保存');
          load();
        } catch (err) { toast(err.message, 2600); }
      });
    });
  };

  document.getElementById('addDish').addEventListener('click', () => openEditor(null));
  document.getElementById('searchBtn').addEventListener('click', () => {
    dishFilters.keyword = document.getElementById('kw').value.trim();
    dishFilters.categoryId = catSel.value;
    dishFilters.status = document.getElementById('statusSel').value;
    dishFilters.page = 1;
    load().catch((err) => toast(err.message));
  });

  document.getElementById('batchPrice').addEventListener('click', () => {
    const ids = [...document.querySelectorAll('.row-check:checked')].map((c) => Number(c.value));
    if (!ids.length) return toast('先在列表里勾选要改价的菜');
    openDrawer(`
      <div class="drawer-head"><div><h3>批量改价</h3><div class="muted">已选 ${ids.length} 道菜</div></div>
        <button class="close" data-close>×</button></div>
      <div class="field"><label>方式</label><select id="bpMode">
        <option value="set">统一改为此价</option>
        <option value="percent">按原价百分比调整</option>
      </select></div>
      <div class="field"><label>数值</label><input id="bpValue" type="number" step="0.01" placeholder="统一价填 68；百分比填 90 表示九折"></div>
      <button class="btn primary" id="bpSave" style="width:100%">确认改价</button>`, (box) => {
      box.querySelector('#bpSave').addEventListener('click', async () => {
        try {
          const res = await api('/api/admin/dishes/batch-price', {
            method: 'POST',
            body: JSON.stringify({
              ids,
              mode: box.querySelector('#bpMode').value,
              value: Number(box.querySelector('#bpValue').value)
            })
          });
          closeDrawer();
          toast(`已更新 ${res.changed} 道菜`);
          load();
        } catch (err) { toast(err.message); }
      });
    });
  });

  document.getElementById('dishTable').addEventListener('click', async (e) => {
    const edit = e.target.closest('[data-edit]');
    if (edit) {
      try {
        const list = await api(`/api/admin/dishes?keyword=&page=1&size=200`);
        const dish = list.records.find((d) => d.id === Number(edit.dataset.edit));
        if (dish) openEditor(dish);
      } catch (err) { toast(err.message); }
      return;
    }
    const toggle = e.target.closest('[data-toggle]');
    if (toggle) {
      try {
        await api(`/api/admin/dishes/${toggle.dataset.toggle}/status`, {
          method: 'POST', body: JSON.stringify({ status: Number(toggle.dataset.status) ? 0 : 1 })
        });
        load();
      } catch (err) { toast(err.message); }
      return;
    }
    const sold = e.target.closest('[data-soldout]');
    if (sold) {
      try {
        await api(`/api/admin/dishes/${sold.dataset.soldout}/soldout`, {
          method: 'POST', body: JSON.stringify({ soldOut: sold.dataset.sold ? 0 : 1 })
        });
        load();
      } catch (err) { toast(err.message); }
    }
  });

  load().catch((err) => { document.getElementById('dishTable').innerHTML = `<div class="empty">${esc(err.message)}</div>`; });
}

// ---------- 桌台 ----------
async function renderTables() {
  shell('tables', `
    <div class="page-head">
      <div><h2>桌台管理</h2><div class="sub">每张桌台有独立的点餐链接，复制后在顾客端打开即定位到这一桌</div></div>
      <div class="actions"><button class="btn primary" id="addTable">新增桌台</button></div>
    </div>
    <div class="table-grid" id="tableGrid"><div class="muted">加载中…</div></div>`);

  let tables = [];

  const load = async () => {
    tables = await api('/api/admin/tables');
    document.getElementById('tableGrid').innerHTML = tables.map((t) => `
      <div class="table-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start">
          <div><div class="no">${esc(t.tableNo)}</div><div class="meta">${esc(t.area || '未分区')} · ${t.capacity || '—'} 人</div></div>
          <span class="tag ${t.status}">${{ FREE: '空闲', ORDERED: '已点餐', CHECKOUT: '待清台' }[t.status] || t.status}</span>
        </div>
        ${t.activeOrder ? `<div class="meta">进行中：${esc(t.activeOrder.order_no)}</div>` : ''}
        <div class="menu-url">${esc(t.menuUrl)}</div>
        <div class="ops">
          <button class="btn sm" data-edit="${t.id}">编辑</button>
          <button class="btn sm" data-copy="${esc(t.menuUrl)}">复制点餐链接</button>
          ${t.status !== 'FREE' ? `<button class="btn sm" data-free="${t.id}">标记空闲</button>` : ''}
          <button class="btn sm danger" data-del="${t.id}">删除</button>
        </div>
      </div>`).join('');
  };

  const openEditor = (table) => {
    openDrawer(`
      <div class="drawer-head"><div><h3>${table ? '编辑桌台' : '新增桌台'}</h3></div><button class="close" data-close>×</button></div>
      <div class="field"><label>桌号</label><input id="tNo" value="${esc(table ? table.tableNo : '')}" placeholder="A01"></div>
      <div class="row2">
        <div class="field"><label>区域</label><input id="tArea" value="${esc(table ? table.area || '' : '')}" placeholder="大厅 / 包间 / 露台"></div>
        <div class="field"><label>座位数</label><input id="tCap" type="number" value="${table && table.capacity ? table.capacity : ''}"></div>
      </div>
      <button class="btn primary" id="saveTable" style="width:100%;margin-top:8px">保存</button>`, (box) => {
      box.querySelector('#saveTable').addEventListener('click', async () => {
        const body = {
          tableNo: box.querySelector('#tNo').value.trim(),
          area: box.querySelector('#tArea').value.trim(),
          capacity: box.querySelector('#tCap').value === '' ? null : Number(box.querySelector('#tCap').value)
        };
        try {
          if (table) await api(`/api/admin/tables/${table.id}`, { method: 'PUT', body: JSON.stringify(body) });
          else await api('/api/admin/tables', { method: 'POST', body: JSON.stringify(body) });
          closeDrawer();
          toast('已保存');
          load();
        } catch (err) { toast(err.message); }
      });
    });
  };

  document.getElementById('addTable').addEventListener('click', () => openEditor(null));
  document.getElementById('tableGrid').addEventListener('click', async (e) => {
    const edit = e.target.closest('[data-edit]');
    if (edit) return openEditor(tables.find((t) => t.id === Number(edit.dataset.edit)));

    const copy = e.target.closest('[data-copy]');
    if (copy) {
      try { await navigator.clipboard.writeText(copy.dataset.copy); toast('已复制点餐链接'); }
      catch { toast(copy.dataset.copy, 4000); }
      return;
    }
    const free = e.target.closest('[data-free]');
    if (free) {
      try {
        await api(`/api/admin/tables/${free.dataset.free}/status`, { method: 'POST', body: JSON.stringify({ status: 'FREE' }) });
        load();
      } catch (err) { toast(err.message); }
      return;
    }
    const del = e.target.closest('[data-del]');
    if (del && confirm('确定删除这张桌台吗？')) {
      try {
        await api(`/api/admin/tables/${del.dataset.del}`, { method: 'DELETE' });
        load();
      } catch (err) { toast(err.message); }
    }
  });

  load().catch((err) => { document.getElementById('tableGrid').innerHTML = `<div class="empty">${esc(err.message)}</div>`; });
}

// ---------- 订单 ----------
const orderFilters = { status: '', tableNo: '', dateFrom: '', dateTo: '', page: 1, size: 20 };

function receiptHtml(r) {
  const line = (a, b) => `<div class="line"><span>${esc(a)}</span><span>${esc(b)}</span></div>`;
  return `<div class="receipt-paper">
    <h4>${esc(r.shopName)}</h4>
    <div class="center">${r.merged ? '结账单（含加菜）' : (r.isAddOn ? '加菜单' : '点餐单')}</div>
    <div class="sep"></div>
    ${line('单号', r.orderNo)}
    ${r.mergedNos && r.mergedNos.length ? `<div class="item">含加菜单：${r.mergedNos.map(esc).join(' ')}</div>` : ''}
    ${line('桌台', r.tableNo)}
    ${line('时间', r.createdAt.slice(0, 16))}
    ${line('状态', r.statusText)}
    <div class="sep"></div>
    ${r.items.map((i) => `<div class="item">
      <div>${esc(i.dishName)}${i.isAddOn ? '（加菜）' : ''}${i.returnedQty ? ' [退' + i.returnedQty + ']' : ''}</div>
      <div class="line"><span>${esc(i.specText || '')} ×${i.quantity}</span><span>${Number(i.amount).toFixed(2)}</span></div>
      ${i.remark ? `<div class="item-remark">备注：${esc(i.remark)}</div>` : ''}
    </div>`).join('')}
    <div class="sep"></div>
    ${line('合计', Number(r.totalAmount).toFixed(2))}
    ${line('实收', r.paidAmount == null ? '未结账' : Number(r.paidAmount).toFixed(2))}
    ${r.refundAmount > 0 ? line('退款', '-' + Number(r.refundAmount).toFixed(2)) : ''}
    ${r.refundRemark ? `<div class="item">退款备注：${esc(r.refundRemark)}</div>` : ''}
    ${r.remark ? `<div class="item">备注：${esc(r.remark)}</div>` : ''}
    <div class="sep"></div>
    <div class="center">共 ${r.itemCount} 份${r.merged ? ' · ' + r.groups.length + ' 单合并' : ''} · 打印于 ${r.printedAt.slice(11, 16)}</div>
  </div>`;
}

async function printReceipt(orderNo) {
  try {
    const r = await api(`/api/admin/orders/${encodeURIComponent(orderNo)}/receipt`);
    const win = window.open('', '_blank', 'width=420,height=640');
    if (!win) return toast('浏览器拦截了弹窗，请允许本站弹窗后重试', 3000);
    win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>小票 ${esc(orderNo)}</title>
      <link rel="stylesheet" href="/admin/style.css"></head><body class="receipt-page">${receiptHtml(r)}</body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
  } catch (err) { toast(err.message); }
}

async function exportOrders() {
  const qs = new URLSearchParams({
    status: orderFilters.status, tableNo: orderFilters.tableNo,
    dateFrom: orderFilters.dateFrom, dateTo: orderFilters.dateTo
  });
  try {
    const res = await fetch(`/api/admin/orders/export?${qs}`, { headers: { Authorization: `Bearer ${state.token}` } });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || '导出失败');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `订单导出-${orderFilters.dateFrom || '全部'}_${orderFilters.dateTo || '全部'}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    toast(`已导出 ${res.headers.get('X-Export-Order-Count') || 0} 单`);
  } catch (err) { toast(err.message, 2600); }
}

async function renderOrders(prefillNo) {
  shell('orders', `
    <div class="page-head">
      <div><h2>订单管理</h2><div class="sub">状态流转、退菜、结账、打印小票与导出</div></div>
      <div class="actions">
        <button class="btn" id="exportBtn">导出 Excel</button>
        <button class="btn primary" id="refreshBtn">刷新</button>
      </div>
    </div>
    <div class="filters">
      <select id="fStatus">
        <option value="">全部状态</option>
        <option value="PENDING">待接单</option>
        <option value="CONFIRMED">已接单</option>
        <option value="PREPARING">制作中</option>
        <option value="SERVED">已上齐</option>
        <option value="COMPLETED">已结账</option>
        <option value="CANCELLED">已取消</option>
      </select>
      <input id="fTable" placeholder="桌号" value="${esc(orderFilters.tableNo)}" style="width:110px">
      <input id="fFrom" type="date" value="${esc(orderFilters.dateFrom)}">
      <input id="fTo" type="date" value="${esc(orderFilters.dateTo)}">
      <button class="btn" id="filterBtn">查询</button>
    </div>
    <div class="card" id="orderTable"><div class="muted">加载中…</div></div>`);

  document.getElementById('fStatus').value = orderFilters.status;

  const load = async () => {
    const qs = new URLSearchParams({
      status: orderFilters.status, tableNo: orderFilters.tableNo,
      dateFrom: orderFilters.dateFrom, dateTo: orderFilters.dateTo,
      page: orderFilters.page, size: orderFilters.size
    });
    const data = await api(`/api/admin/orders?${qs}`);
    document.getElementById('orderTable').innerHTML = `
      <table>
        <thead><tr><th>订单号</th><th>桌台</th><th>下单时间</th><th class="num">份数</th><th class="num">金额</th><th>状态</th><th style="width:170px">操作</th></tr></thead>
        <tbody>
          ${data.records.length ? data.records.map((o) => `<tr>
            <td><a href="javascript:void 0" data-detail="${esc(o.orderNo)}"><b>${esc(o.orderNo)}</b></a>
              ${o.isAddOn ? '<span class="tag">加菜</span>' : ''}</td>
            <td>${esc(o.tableNo)}</td>
            <td class="muted">${esc(o.createdAt)}</td>
            <td class="num">${o.itemCount}</td>
            <td class="num price">${money(o.totalAmount)}</td>
            <td><span class="tag ${o.status}">${esc(o.statusText)}</span>
              ${o.status === 'PENDING' && o.pendingMinutes >= 5 ? '<span class="tag PENDING">超时' + o.pendingMinutes + '分</span>' : ''}</td>
            <td>
              <button class="btn sm" data-detail="${esc(o.orderNo)}">详情</button>
              <button class="btn sm" data-print="${esc(o.orderNo)}">小票</button>
            </td></tr>`).join('') : '<tr><td colspan="7" class="empty">没有符合条件的订单</td></tr>'}
        </tbody>
      </table>
      <div class="muted" style="margin-top:12px">共 ${data.total} 单</div>`;
  };

  const openDetail = async (orderNo) => {
    try {
      const o = await api(`/api/admin/orders/${encodeURIComponent(orderNo)}`);
      const g = o.group || { count: 1, totalAmount: o.totalAmount, orders: [] };
      const actions = [];
      if (o.status === 'PENDING') actions.push(['confirm', '接单'], ['cancel', '取消订单']);
      if (o.status === 'CONFIRMED') actions.push(['prepare', '开始制作'], ['cancel', '取消订单']);
      if (o.status === 'PREPARING') actions.push(['serve', '已上齐']);
      if (o.status === 'SERVED') actions.push(['complete', g.count > 1 ? '合并结账' : '结账']);

      openDrawer(`
        <div class="drawer-head">
          <div><h3>${esc(o.orderNo)}</h3><div class="muted">${esc(o.tableNo)} 桌 · ${esc(o.createdAt)}${o.isAddOn ? ' · 加菜单（母单 ' + esc(o.parentOrderNo) + '）' : ''}</div></div>
          <button class="close" data-close>×</button>
        </div>
        <div class="order-block">
          ${o.items.map((i) => `<div class="line">
            <span>${esc(i.dishName)}${i.skuName ? '（' + esc(i.skuName) + '）' : ''}${i.flavor ? ' / ' + esc(i.flavor) : ''}
              ${i.remark ? `<span class="muted">备注：${esc(i.remark)}</span>` : ''}
              ${i.returnedQty ? `<span class="muted">已退${i.returnedQty}</span>` : ''}</span>
            <span>×${i.quantity} <b>${money(i.amount)}</b>
              ${(o.status !== 'COMPLETED' && o.status !== 'CANCELLED') ? `<button class="btn link" data-return="${i.id}" data-max="${i.quantity - i.returnedQty}">退菜</button>` : ''}
            </span>
          </div>`).join('')}
          <div class="line" style="border-top:1px solid var(--line);padding-top:10px;margin-top:6px">
            <b>${g.count > 1 ? '本单应收' : '应收'}</b><b class="price">${money(o.totalAmount)}</b></div>
          ${o.paidAmount != null ? `<div class="line"><span>实收</span><span>${money(o.paidAmount)}</span></div>` : ''}
          ${o.refundAmount > 0 ? `<div class="line"><span>退款</span><span>-${money(o.refundAmount)}</span></div>` : ''}
          ${o.remark ? `<div class="line"><span>备注</span><span>${esc(o.remark)}</span></div>` : ''}
        </div>

        ${g.count > 1 ? `<div class="section-title">同桌订单（结账时合并）</div>
        <div class="order-block">
          ${g.orders.map((x) => `<div class="line">
            <span>${esc(x.orderNo)}${x.isAddOn ? ' <span class="tag">加菜</span>' : ''} <span class="muted">${esc(x.statusText)}</span></span>
            <span>${money(x.totalAmount)}</span></div>`).join('')}
          <div class="line" style="border-top:1px solid var(--line);padding-top:8px">
            <b>整桌应收</b><b class="price">${money(g.totalAmount)}</b></div>
        </div>` : ''}

        <div class="action-bar">
          ${actions.map(([act, label]) => `<button class="btn ${act === 'complete' ? 'primary' : ''} ${act === 'cancel' ? 'danger' : ''}" data-act="${act}">${label}</button>`).join('')}
          <button class="btn" data-print="${esc(o.orderNo)}">打印小票</button>
        </div>

        <div class="section-title">订单进度</div>
        <ul class="timeline">
          ${o.timeline.map((t) => `<li>${esc(t.toStatusText)} · ${esc(t.createdAt)}${t.remark ? ' · ' + esc(t.remark) : ''}</li>`).join('')}
        </ul>`);

      const drawer = document.getElementById('drawerBody');
      drawer.addEventListener('click', async (e) => {
        const act = e.target.closest('[data-act]');
        if (act) {
          const name = act.dataset.act;
          let body = {};
          if (name === 'complete') {
            const payTotal = g.count > 1 ? g.totalAmount : o.totalAmount;
            const tip = g.count > 1
              ? `同桌 ${g.count} 单合并结账，应收合计 ${payTotal}\n实收金额`
              : `实收金额（应收 ${payTotal}）`;
            const input = prompt(tip, String(payTotal));
            if (input === null) return;
            body = { paidAmount: input === '' ? null : Number(input) };
          }
          if (name === 'cancel') {
            const reason = prompt('取消原因', '顾客取消');
            if (reason === null) return;
            body = { remark: reason || '商家取消' };
          }
          try {
            await api(`/api/admin/orders/${encodeURIComponent(o.orderNo)}/${name}`, {
              method: 'POST', body: JSON.stringify(body)
            });
            toast('操作成功');
            closeDrawer();
            load();
          } catch (err) { toast(err.message, 2600); }
          return;
        }

        const ret = e.target.closest('[data-return]');
        if (ret) {
          const qty = prompt('退几份？', '1');
          if (qty === null) return;
          const reason = prompt('退菜原因', '顾客退菜') || '顾客退菜';
          try {
            await api(`/api/admin/orders/${encodeURIComponent(o.orderNo)}/return-dish`, {
              method: 'POST',
              body: JSON.stringify({ itemId: Number(ret.dataset.return), quantity: Number(qty), reason })
            });
            toast('已退菜');
            closeDrawer();
            openDetail(o.orderNo);
            load();
          } catch (err) { toast(err.message, 2600); }
          return;
        }

        const pr = e.target.closest('[data-print]');
        if (pr) printReceipt(pr.dataset.print);
      });
    } catch (err) { toast(err.message); }
  };

  document.getElementById('filterBtn').addEventListener('click', () => {
    orderFilters.status = document.getElementById('fStatus').value;
    orderFilters.tableNo = document.getElementById('fTable').value.trim();
    orderFilters.dateFrom = document.getElementById('fFrom').value;
    orderFilters.dateTo = document.getElementById('fTo').value;
    orderFilters.page = 1;
    load().catch((err) => toast(err.message));
  });
  document.getElementById('refreshBtn').addEventListener('click', () => load().catch((err) => toast(err.message)));
  document.getElementById('exportBtn').addEventListener('click', exportOrders);
  document.getElementById('orderTable').addEventListener('click', (e) => {
    const d = e.target.closest('[data-detail]');
    if (d) return openDetail(d.dataset.detail);
    const p = e.target.closest('[data-print]');
    if (p) printReceipt(p.dataset.print);
  });

  await load();
  if (prefillNo) openDetail(prefillNo);
}

// ---------- 审计 ----------
async function renderAudit() {
  shell('audit', `
    <div class="page-head"><div><h2>审计日志</h2><div class="sub">改价、退菜、导出、结账等关键动作都会留痕</div></div></div>
    <div class="card" id="auditTable"><div class="muted">加载中…</div></div>`);
  try {
    const data = await api('/api/admin/audit?size=100');
    document.getElementById('auditTable').innerHTML = `
      <table>
        <thead><tr><th>时间</th><th>操作人</th><th>动作</th><th>对象</th><th>变更</th><th>备注</th></tr></thead>
        <tbody>
          ${data.records.length ? data.records.map((a) => `<tr>
            <td class="muted">${esc(a.createdAt)}</td>
            <td>${esc(a.operator || '')}</td>
            <td>${esc(a.action)}</td>
            <td class="muted">${esc(a.targetType || '')} ${esc(a.targetId || '')}</td>
            <td class="muted">${esc(a.beforeValue || '')}${a.beforeValue && a.afterValue ? ' → ' : ''}${esc(a.afterValue || '')}</td>
            <td class="muted">${esc(a.remark || '')}</td></tr>`).join('') : '<tr><td colspan="6" class="empty">还没有审计记录</td></tr>'}
        </tbody>
      </table>
      <div class="muted" style="margin-top:12px">共 ${data.total} 条</div>`;
  } catch (err) {
    document.getElementById('auditTable').innerHTML = `<div class="empty">${esc(err.message)}</div>`;
  }
}

// ---------- 小票预览页 ----------
async function renderReceiptPage(orderNo) {
  app.innerHTML = '<div class="receipt-page"><div class="muted">加载中…</div></div>';
  try {
    const r = await api(`/api/admin/orders/${encodeURIComponent(orderNo)}/receipt`);
    app.innerHTML = `<div class="receipt-page">
      <div class="receipt-toolbar" style="text-align:center;margin-bottom:14px">
        <button class="btn primary" id="printBtn">打印小票</button>
        <a class="btn" href="#/orders" style="margin-left:8px">返回订单</a>
      </div>
      ${receiptHtml(r)}</div>`;
    document.getElementById('printBtn').addEventListener('click', () => window.print());
  } catch (err) {
    app.innerHTML = `<div class="receipt-page"><div class="empty">${esc(err.message)}</div></div>`;
  }
}

// ---------- 路由 ----------
function route() {
  const raw = location.hash.replace(/^#/, '') || '/dashboard';
  const [pathPart, queryPart] = raw.split('?');
  const query = new URLSearchParams(queryPart || '');

  if (pathPart === '/login') return renderLogin();
  if (!state.token) {
    location.hash = '#/login';
    return;
  }

  const receipt = pathPart.match(/^\/receipt\/(.+)$/);
  if (receipt) return renderReceiptPage(decodeURIComponent(receipt[1]));

  switch (pathPart) {
    case '/dashboard': return renderDashboard();
    case '/categories': return renderCategories();
    case '/dishes': return renderDishes();
    case '/tables': return renderTables();
    case '/orders': return renderOrders(query.get('no'));
    case '/audit': return renderAudit();
    default:
      location.hash = '#/dashboard';
  }
}

window.addEventListener('hashchange', route);
route();