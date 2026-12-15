// 顾客点餐端：原生 ES 模块，无构建、无外链资源
const app = document.getElementById('app');

const state = {
  token: '',
  table: null,
  menu: [],
  cart: new Map(),
  keyword: '',
  activeCategory: null,
  // 带桌台链接进来的：没有选台这一步，所以不显示回选台的返回键
  scanned: false
};

const money = (n) => `¥${Number(n || 0).toFixed(2)}`;
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function toast(text, ms = 1800) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

async function api(path, options = {}) {
  const headers = Object.assign({}, options.headers || {});
  if (state.token) headers['X-Table-Token'] = state.token;
  if (options.body) headers['Content-Type'] = 'application/json';
  const res = await fetch(path, { ...options, headers });
  let payload = null;
  try { payload = await res.json(); } catch { /* ignore */ }
  if (!res.ok || !payload || payload.code !== 0) {
    throw new Error((payload && payload.message) || `请求失败(${res.status})`);
  }
  return payload.data;
}

// ---------- 桌台 ----------
function readTokenFromUrl() {
  const params = new URLSearchParams(location.search);
  const token = params.get('tableToken');
  if (token) {
    localStorage.setItem('dcb.tableToken', token);
    history.replaceState(null, '', location.pathname + location.hash);
    return { token, fromUrl: true };
  }
  return { token: localStorage.getItem('dcb.tableToken') || '', fromUrl: false };
}

async function loadSession() {
  if (!state.token) return false;
  try {
    state.table = await api('/api/customer/session');
    return true;
  } catch {
    state.token = '';
    localStorage.removeItem('dcb.tableToken');
    return false;
  }
}

// ---------- 购物车 ----------
function cartKey(dishId, skuId, flavor, spicy) {
  return [dishId, skuId || 0, flavor || '', spicy || ''].join('|');
}

function cartTotal() {
  let amount = 0;
  let count = 0;
  for (const line of state.cart.values()) {
    amount += line.price * line.quantity;
    count += line.quantity;
  }
  return { amount: Math.round(amount * 100) / 100, count };
}

// ---------- 页面 ----------
function renderEntry() {
  app.innerHTML = `
    <div class="topbar">
      <h1>${esc(state.shopName || '点菜宝')}</h1>
      <div class="sub">本机点餐 · 请先选择桌台</div>
    </div>
    <div class="entry">
      <h2>选择您的桌台</h2>
      <p>点一下桌台卡片就能开始点单；<br>下单后后厨和前台在这台电脑上就能看到。</p>
      <div class="table-grid" id="tableGrid"><div class="muted">正在读取桌台…</div></div>
    </div>`;

  api('/api/customer/tables').then((tables) => {
    const grid = document.getElementById('tableGrid');
    if (!tables.length) {
      grid.innerHTML = '<div class="muted">还没有配置桌台，请先到管理端添加。</div>';
      return;
    }
    grid.innerHTML = tables.map((t) => `
      <div class="table-card ${t.status === 'FREE' ? '' : 'busy'}" data-token="${esc(t.tableToken)}">
        <b>${esc(t.tableNo)}</b>
        <span>${esc(t.area || '')} ${t.capacity ? t.capacity + '人' : ''}</span>
      </div>`).join('');
    grid.addEventListener('click', async (e) => {
      const card = e.target.closest('.table-card');
      if (!card) return;
      state.token = card.dataset.token;
      localStorage.setItem('dcb.tableToken', state.token);
      if (await loadSession()) {
        state.cart.clear();
        state.menu = [];
        location.hash = '#/menu';
      }
    });
  }).catch((err) => {
    document.getElementById('tableGrid').innerHTML = `<div class="muted">${esc(err.message)}</div>`;
  });
}

function dishCard(dish) {
  const lines = [...state.cart.values()].filter((l) => l.dishId === dish.id);
  const qty = lines.reduce((s, l) => s + l.quantity, 0);
  const thumb = dish.imageUrl
    ? `<img class="thumb" src="${esc(dish.imageUrl)}" alt="${esc(dish.name)}">`
    : `<div class="thumb">暂无图片</div>`;
  const needChoose = dish.skus.length > 0 || dish.spicyOptions.length > 0 || dish.flavorOptions.length > 0;
  const soldOut = dish.soldOut || dish.stock === 0;

  let action;
  if (soldOut) action = '<span class="soldout">已售罄</span>';
  else if (needChoose) action = `<button class="choose" data-choose="${dish.id}">${qty ? '已选 ' + qty : '选规格'}</button>`;
  else if (qty > 0) {
    action = `<div class="stepper">
      <button class="minus" data-minus="${dish.id}">−</button>
      <span class="qty">${qty}</span>
      <button data-plus="${dish.id}">+</button></div>`;
  } else {
    action = `<div class="stepper"><button data-plus="${dish.id}">+</button></div>`;
  }

  const priceText = dish.skus.length
    ? `<span class="price">${money(Math.min(...dish.skus.map((s) => s.price)))}<small>起</small></span>`
    : `<span class="price">${money(dish.price)}<small>/${esc(dish.unit || '份')}</small></span>`;

  return `<div class="dish">
    ${thumb}
    <div class="info">
      <div class="name">${esc(dish.name)}${dish.isRecommend ? '<span class="badge">招牌</span>' : ''}</div>
      ${dish.description ? `<div class="desc">${esc(dish.description)}</div>` : ''}
      <div class="foot">${priceText}${action}</div>
    </div>
  </div>`;
}

function renderMenu() {
  if (!state.table) {
    location.hash = '#/entry';
    return;
  }
  app.innerHTML = `
    <div class="topbar">
      <div class="row">
        <div class="left">
          ${state.scanned ? '' : '<a class="pill back" href="#/entry" id="switchTable">‹ 返回</a>'}
          <div>
            <h1>${esc(state.shopName || '点菜宝')}</h1>
            <div class="sub">${esc(state.table.area || '')} · ${esc(state.table.tableNo)} 桌</div>
          </div>
        </div>
        <a class="pill" href="#/orders">我的订单</a>
      </div>
    </div>
    <div class="search"><input id="searchInput" type="search" placeholder="搜菜名，比如「鱼」" value="${esc(state.keyword)}"></div>
    <div class="menu-wrap">
      <div class="rail" id="rail"></div>
      <div class="dishes" id="dishes"></div>
    </div>
    <div class="cartbar">
      <div class="sum" id="cartSum" role="button" tabindex="0"><b id="cartAmount">¥0.00</b><span id="cartCount">未选菜</span></div>
      <button class="submit" id="submitBtn" disabled>去下单</button>
    </div>`;

  const rail = document.getElementById('rail');
  rail.innerHTML = state.menu.map((c) => `
    <button data-cat="${c.id}" class="${state.activeCategory === c.id ? 'on' : ''}">${esc(c.name)}</button>`).join('');

  rail.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-cat]');
    if (!btn) return;
    state.activeCategory = Number(btn.dataset.cat);
    renderDishList();
    [...rail.children].forEach((b) => b.classList.toggle('on', Number(b.dataset.cat) === state.activeCategory));
  });

  document.getElementById('searchInput').addEventListener('input', (e) => {
    state.keyword = e.target.value.trim();
    renderDishList();
  });

  if (!state.activeCategory && state.menu.length) state.activeCategory = state.menu[0].id;
  renderDishList();
  updateCartBar();

  document.getElementById('submitBtn').addEventListener('click', submitOrder);
  // 点合计展开已选清单，可以在里面减数量、整行删除
  const cartSum = document.getElementById('cartSum');
  if (cartSum) {
    cartSum.addEventListener('click', openCartSheet);
    cartSum.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') openCartSheet(); });
  }

  // 返回：清掉当前桌的凭证和购物车，回到选台页重新选
  const backBtn = document.getElementById('switchTable');
  if (backBtn) backBtn.addEventListener('click', (e) => {
    if (state.cart.size && !confirm('返回会清空当前已选的菜，确定要返回吗？')) {
      e.preventDefault();
      return;
    }
    state.token = '';
    state.table = null;
    state.cart.clear();
    state.menu = [];
    localStorage.removeItem('dcb.tableToken');
  });
}

function renderDishList() {
  const box = document.getElementById('dishes');
  if (!box) return;
  const kw = state.keyword;
  let html = '';

  for (const cat of state.menu) {
    if (!kw && cat.id !== state.activeCategory) continue;
    const dishes = cat.dishes.filter((d) => !kw || d.name.includes(kw) || (d.description || '').includes(kw));
    if (!dishes.length) continue;
    html += `<div class="cat-title">${esc(cat.name)}</div>`;
    html += dishes.map(dishCard).join('');
  }

  box.innerHTML = html || '<div class="empty">没有找到相关菜品</div>';
}

function findDish(id) {
  for (const cat of state.menu) {
    const hit = cat.dishes.find((d) => d.id === id);
    if (hit) return hit;
  }
  return null;
}

function addSimple(dish, delta) {
  const key = cartKey(dish.id, null, '', '');
  const line = state.cart.get(key);
  if (delta > 0) {
    if (line) line.quantity += 1;
    else state.cart.set(key, { dishId: dish.id, skuId: null, name: dish.name, price: dish.price, quantity: 1, flavor: '', spicy: '', unit: dish.unit });
  } else if (line) {
    line.quantity -= 1;
    if (line.quantity <= 0) state.cart.delete(key);
  }
  renderDishList();
  updateCartBar();
}

function openChooseSheet(dish) {
  let skuId = dish.skus.length ? dish.skus[0].id : null;
  let spicy = dish.spicyOptions.length ? dish.spicyOptions[0] : '';
  let flavor = dish.flavorOptions.length ? dish.flavorOptions[0] : '';
  let quantity = 1;

  const mask = document.createElement('div');
  mask.className = 'sheet-mask';
  mask.innerHTML = `<div class="sheet">
    <h3>${esc(dish.name)}</h3>
    <div class="muted">${esc(dish.description || '')}</div>
    ${dish.skus.length ? `<div class="opt-group"><b>规格</b><div class="chips" data-group="sku">
      ${dish.skus.map((s) => `<button class="chip ${s.id === skuId ? 'on' : ''}" data-sku="${s.id}" data-price="${s.price}">${esc(s.specName)} ${money(s.price)}</button>`).join('')}
    </div></div>` : ''}
    ${dish.spicyOptions.length ? `<div class="opt-group"><b>辣度</b><div class="chips" data-group="spicy">
      ${dish.spicyOptions.map((s) => `<button class="chip ${s === spicy ? 'on' : ''}" data-spicy="${esc(s)}">${esc(s)}</button>`).join('')}
    </div></div>` : ''}
    ${dish.flavorOptions.length ? `<div class="opt-group"><b>口味</b><div class="chips" data-group="flavor">
      ${dish.flavorOptions.map((s) => `<button class="chip ${s === flavor ? 'on' : ''}" data-flavor="${esc(s)}">${esc(s)}</button>`).join('')}
    </div></div>` : ''}
    <div class="opt-group"><b>备注</b><input type="text" id="lineRemark" placeholder="比如：不要香菜"></div>
    <div class="row-between">
      <div class="stepper">
        <button class="minus" id="minusBtn">−</button><span class="qty" id="sheetQty">1</span><button id="plusBtn">+</button>
      </div>
      <div class="price" id="sheetPrice">${money(dish.price)}</div>
    </div>
    <button class="btn-primary" id="addBtn">加入购物车</button>
  </div>`;

  const currentPrice = () => {
    if (skuId) {
      const sku = dish.skus.find((s) => s.id === skuId);
      return sku ? sku.price : dish.price;
    }
    return dish.price;
  };
  const refresh = () => {
    mask.querySelector('#sheetQty').textContent = quantity;
    mask.querySelector('#sheetPrice').textContent = money(currentPrice() * quantity);
  };

  mask.addEventListener('click', (e) => {
    if (e.target === mask) mask.remove();
    const chip = e.target.closest('.chip');
    if (chip) {
      const group = chip.parentElement.dataset.group;
      [...chip.parentElement.children].forEach((c) => c.classList.toggle('on', c === chip));
      if (group === 'sku') skuId = Number(chip.dataset.sku);
      if (group === 'spicy') spicy = chip.dataset.spicy;
      if (group === 'flavor') flavor = chip.dataset.flavor;
      refresh();
      return;
    }
    if (e.target.id === 'minusBtn') { quantity = Math.max(1, quantity - 1); refresh(); }
    if (e.target.id === 'plusBtn') { quantity += 1; refresh(); }
    if (e.target.id === 'addBtn') {
      const remark = mask.querySelector('#lineRemark').value.trim();
      const key = cartKey(dish.id, skuId, flavor, spicy);
      const line = state.cart.get(key);
      const skuName = skuId ? ((dish.skus.find((s) => s.id === skuId) || {}).specName || '') : '';
      if (line) {
        line.quantity += quantity;
        if (remark) line.remark = remark;
      } else {
        state.cart.set(key, {
          dishId: dish.id, skuId, skuName, name: dish.name, price: currentPrice(),
          quantity, flavor, spicy, remark, unit: dish.unit
        });
      }
      mask.remove();
      renderDishList();
      updateCartBar();
    }
  });

  document.body.appendChild(mask);
  refresh();
}

function updateCartBar() {
  const { amount, count } = cartTotal();
  const amountEl = document.getElementById('cartAmount');
  if (!amountEl) return;
  amountEl.textContent = money(amount);
  document.getElementById('cartCount').textContent = count ? `共 ${count} 份 · 点这里可删改` : '未选菜';
  document.getElementById('submitBtn').disabled = count === 0;
}

// 已选清单：可以加/减数量，也能整行删掉（加了规格的菜也能删）
function openCartSheet() {
  if (!state.cart.size) return toast('还没选菜');
  const mask = document.createElement('div');
  mask.className = 'sheet-mask';

  const lineText = (l) => [l.skuName, l.spicy, l.flavor, l.remark].filter(Boolean).join(' · ');

  const paint = () => {
    const lines = [...state.cart.entries()];
    mask.innerHTML = `<div class="sheet cart-sheet">
      <div class="cart-head">
        <h3>已选菜品</h3>
        <button class="btn-ghost" id="clearCart">清空</button>
      </div>
      ${lines.map(([key, l]) => `<div class="cart-line" data-key="${esc(key)}">
        <div class="info">
          <div class="name">${esc(l.name)}</div>
          ${lineText(l) ? `<div class="muted">${esc(lineText(l))}</div>` : ''}
          <div class="cart-price">${money(l.price * l.quantity)}</div>
        </div>
        <div class="cart-ops">
          <div class="stepper">
            <button class="minus" data-minus>−</button><span class="qty">${l.quantity}</span><button data-plus>+</button>
          </div>
          <button class="del" data-del>删除</button>
        </div>
      </div>`).join('')}
      <button class="btn-primary" id="closeCart">继续点菜</button>
    </div>`;
  };

  mask.addEventListener('click', (e) => {
    if (e.target === mask) return mask.remove();
    if (e.target.id === 'closeCart') return mask.remove();
    if (e.target.id === 'clearCart') {
      if (!confirm('清空已选的全部菜品？')) return;
      state.cart.clear();
      mask.remove();
      renderDishList();
      updateCartBar();
      return;
    }
    const row = e.target.closest('[data-key]');
    if (!row) return;
    const key = row.dataset.key;
    const line = state.cart.get(key);
    if (!line) return;
    if (e.target.closest('[data-minus]')) {
      line.quantity -= 1;
      if (line.quantity <= 0) state.cart.delete(key);
    } else if (e.target.closest('[data-plus]')) {
      line.quantity += 1;
    } else if (e.target.closest('[data-del]')) {
      state.cart.delete(key);
    } else {
      return;
    }
    renderDishList();
    updateCartBar();
    if (!state.cart.size) mask.remove();
    else paint();
  });

  document.body.appendChild(mask);
  paint();
}

async function submitOrder() {
  const { count } = cartTotal();
  if (!count) return;
  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  btn.textContent = '提交中…';

  const items = [...state.cart.values()].map((l) => ({
    dishId: l.dishId,
    skuId: l.skuId,
    quantity: l.quantity,
    spicy: l.spicy,
    flavor: l.flavor,
    remark: l.remark
  }));

  try {
    const order = await api('/api/customer/orders', {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ items, remark: '' })
    });
    state.cart.clear();
    toast('下单成功，等待商家接单');
    location.hash = `#/order/${order.orderNo}`;
  } catch (err) {
    toast(err.message, 2600);
    btn.disabled = false;
    btn.textContent = '去下单';
  }
}

async function renderOrders() {
  app.innerHTML = `
    <div class="topbar"><div class="row">
      <div class="left">
        <a class="pill back" href="#/menu">‹ 返回</a>
        <div><h1>我的订单</h1><div class="sub">${esc(state.table ? state.table.tableNo + ' 桌' : '')}</div></div>
      </div>
      <a class="pill" href="#/menu">继续点菜</a>
    </div></div>
    <div class="page" id="orderList"><div class="muted">加载中…</div></div>`;

  try {
    const list = await api('/api/customer/orders');
    const box = document.getElementById('orderList');
    if (!list.length) {
      box.innerHTML = '<div class="empty">这一桌还没有订单</div>';
      return;
    }
    box.innerHTML = list.map((o) => `
      <a class="card" href="#/order/${encodeURIComponent(o.orderNo)}">
        <div class="head">
          <b>${esc(o.orderNo)}</b>
          <span class="tag ${o.status}">${esc(o.statusText)}</span>
        </div>
        <div class="muted" style="margin-top:8px">${esc(o.createdAt)} · ${o.itemCount} 份${o.isAddOn ? ' · 加菜单' : ''}</div>
        <div class="price" style="margin-top:6px">${money(o.totalAmount)}</div>
      </a>`).join('');
  } catch (err) {
    document.getElementById('orderList').innerHTML = `<div class="empty">${esc(err.message)}</div>`;
  }
}

async function renderOrderDetail(orderNo) {
  app.innerHTML = `
    <div class="topbar"><div class="row">
      <div class="left">
        <a class="pill back" href="#/orders">‹ 返回</a>
        <div><h1>订单详情</h1><div class="sub">${esc(orderNo)}</div></div>
      </div>
      <a class="pill" href="#/menu">继续点菜</a>
    </div></div>
    <div class="page" id="detail"><div class="muted">加载中…</div></div>`;

  try {
    const o = await api(`/api/customer/orders/${encodeURIComponent(orderNo)}`);
    const active = o.status !== 'COMPLETED' && o.status !== 'CANCELLED';
    document.getElementById('detail').innerHTML = `
      <div class="card">
        <div class="head"><b>${esc(o.tableNo)} 桌</b><span class="tag ${o.status}">${esc(o.statusText)}</span></div>
        <div class="muted" style="margin-top:6px">${esc(o.createdAt)}${o.isAddOn ? ' · 加菜单（母单 ' + esc(o.parentOrderNo || '') + '）' : ''}</div>
        <div style="margin-top:12px">
          ${o.items.map((i) => `<div class="item-line">
            <span>${esc(i.dishName)}${i.skuName ? '（' + esc(i.skuName) + '）' : ''}${i.flavor ? ' / ' + esc(i.flavor) : ''}
              ${i.remark ? `<span class="muted">备注：${esc(i.remark)}</span>` : ''}
              ${i.returnedQty ? `<span class="muted">已退${i.returnedQty}</span>` : ''}</span>
            <span>×${i.quantity} <b>${money(i.amount)}</b></span>
          </div>`).join('')}
        </div>
        <div class="item-line" style="margin-top:6px;border-top:1px solid var(--line);border-bottom:none;padding-top:12px">
          <span>合计</span><span class="price">${money(o.totalAmount)}</span>
        </div>
        ${o.paidAmount != null ? `<div class="item-line"><span>实收</span><span>${money(o.paidAmount)}</span></div>` : ''}
        ${o.remark ? `<div class="muted" style="margin-top:8px">备注：${esc(o.remark)}</div>` : ''}
      </div>

      <div class="card">
        <b style="font-size:14px">订单进度</b>
        <ul class="timeline">
          ${o.timeline.map((t) => `<li class="done">${esc(t.toStatusText)} · ${esc(t.createdAt)}${t.remark ? ' · ' + esc(t.remark) : ''}</li>`).join('')}
        </ul>
      </div>

      ${o.status === 'PENDING' && !o.refundAmount ? `<button class="btn-ghost" id="cancelBtn" style="width:100%">取消订单</button>` : ''}
      ${active ? '<a class="btn-primary" style="display:block;text-align:center" href="#/menu">再加点菜</a>' : ''}`;

    const cancelBtn = document.getElementById('cancelBtn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', async () => {
        if (!confirm('确定取消这一单吗？')) return;
        try {
          await api(`/api/customer/orders/${encodeURIComponent(orderNo)}/cancel`, {
            method: 'POST',
            body: JSON.stringify({ reason: '顾客自助取消' })
          });
          toast('已取消');
          renderOrderDetail(orderNo);
        } catch (err) {
          toast(err.message);
        }
      });
    }
  } catch (err) {
    document.getElementById('detail').innerHTML = `<div class="empty">${esc(err.message)}</div>`;
  }
}

// ---------- 路由 ----------
function route() {
  const hash = location.hash.replace(/^#/, '') || '/menu';
  // 带桌台链接进来的没有选台这一步，误点到选台页就直接回菜单
  if (state.scanned && hash === '/entry' && state.table) {
    location.hash = '#/menu';
    return;
  }
  if (hash === '/entry') return renderEntry();
  if (hash === '/orders') return renderOrders();
  const m = hash.match(/^\/order\/(.+)$/);
  if (m) return renderOrderDetail(decodeURIComponent(m[1]));

  if (!state.table) {
    location.hash = '#/entry';
    return;
  }
  if (!state.menu.length) {
    api('/api/customer/menu').then((menu) => {
      state.menu = menu;
      if (menu.length) state.activeCategory = menu[0].id;
      renderMenu();
    }).catch((err) => {
      app.innerHTML = `<div class="empty">${esc(err.message)}</div>`;
    });
    return;
  }
  renderMenu();
}

app.addEventListener('click', (e) => {
  const plus = e.target.closest('[data-plus]');
  if (plus) return addSimple(findDish(Number(plus.dataset.plus)), 1);
  const minus = e.target.closest('[data-minus]');
  if (minus) return addSimple(findDish(Number(minus.dataset.minus)), -1);
  const choose = e.target.closest('[data-choose]');
  if (choose) {
    const dish = findDish(Number(choose.dataset.choose));
    if (dish) openChooseSheet(dish);
  }
});

async function boot() {
  const parsed = readTokenFromUrl();
  state.token = parsed.token;
  state.scanned = parsed.fromUrl;
  // 门店名称：设置过店名就用店名当页头，没设置过才显示应用名
  try {
    const shop = await api('/api/shop');
    state.shopName = shop.shopName || '';
    if (state.shopName) document.title = state.shopName + ' · 点餐';
  } catch { /* 取不到就用应用名 */ }
  const okSession = await loadSession();
  window.addEventListener('hashchange', route);

  if (!okSession) {
    state.token = '';
    location.hash = '#/entry';
    route();
    return;
  }

  // 带桌台链接进来的（带 tableToken）直接进菜单；
  // 其余情况每次都先停在选台页，桌台由顾客自己确认，避免拿错桌下单。
  const plain = !location.hash || location.hash === '#' || location.hash === '#/' || location.hash === '#/menu';
  if (parsed.fromUrl && plain) location.hash = '#/menu';
  else if (!parsed.fromUrl && plain) location.hash = '#/entry';
  route();
}

boot();