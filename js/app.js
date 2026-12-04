/* 供应链与采购看板 · 交互与视图 */

(function () {
  'use strict';

  const D = SCP_DATA;
  const TODAY = D.TODAY;
  const STORE_KEY = 'scp.orders.v1';
  const ACTIVE = ['审批中', '已下单', '生产中', '在途', '部分到货'];

  const STATUS_COLOR = {
    '审批中': '#98a1b0',
    '已下单': '#2f5bea',
    '生产中': '#7c5cff',
    '在途': '#e8a13a',
    '部分到货': '#0f9d8f',
    '已到货': '#2fa84f',
    '已关闭': '#cbd2dd'
  };
  const STATUS_TONE = {
    '审批中': 'b-gray',
    '已下单': 'b-blue',
    '生产中': 'b-purple',
    '在途': 'b-amber',
    '部分到货': 'b-teal',
    '已到货': 'b-green',
    '已关闭': 'b-gray'
  };
  const DEMAND_TONE = {
    '待核验': 'b-amber',
    '待采购': 'b-purple',
    '已出库': 'b-green',
    '待审批': 'b-amber',
    '已审批': 'b-blue',
    '已转订单': 'b-green',
    '已打回': 'b-purple',
    '已拒绝': 'b-red',
    '已关闭': 'b-gray'
  };
  const PRIORITY_TONE = { '高': 'b-red', '中': 'b-amber', '低': 'b-gray' };
  const VIEW_META = {
    overview: { title: '总览', desc: '关键指标、资金节奏与交付风险一屏掌握' },
    orders: { title: '采购订单', desc: '订单执行、到货进度与逾期跟踪' },
    demands: { title: '需求管理', desc: '需求提交、台账管理、审批转单与滚动计划' },
    supply: { title: '备货计划', desc: '按需求方滚动计划测算缺口，提前下单补库' },
    suppliers: { title: '供应商', desc: '交付表现、质量与采购集中度' },
    inventory: { title: '物料库存', desc: '安全库存、在途数量与断料风险' },
    risks: { title: '风险预警', desc: '延期、缺料、单一来源等异常汇总' },
    data: { title: '数据管理', desc: '导入订单数据、导出结果、重置示例' },
    settings: { title: '系统设置', desc: '项目主数据、账号与角色、权限矩阵与平台参数' },
    screen: { title: '大屏模式', desc: '采购进度与风险轮播，面向需求方' }
  };

  const state = { view: 'overview', status: '全部', demandKind: '全部', demandStatus: '全部', purchaseType: '全部', demandQ: '', demandView: 'ledger', planMonth: '全部', invView: 'ledger', safetyBuffer: 50, q: '', issueFrom: '', issueTo: '', issueDept: '全部', issueProject: '全部', issueQ: '', source: '示例数据', updated: '', userId: 'u-zhou', settingsTab: 'projects' };
  const USER_KEY = 'scp.user.v1';
  try {
    state.userId = localStorage.getItem(USER_KEY) || D.USERS[0].id;
  } catch (e) { /* 本地存储不可用时使用默认账号 */ }

  /* ---------------- 基础工具 ---------------- */
  const nf = new Intl.NumberFormat('zh-CN');
  const pad2 = n => String(n).padStart(2, '0');
  const todayStr = D.fmtDate(TODAY);
  const yuan = v => '¥' + nf.format(Math.round(v || 0));
  const wanText = v => (v / 10000).toFixed(1) + ' 万';
  const sum = (arr, fn) => arr.reduce((s, x) => s + (fn ? fn(x) : x), 0);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  function toDate(str) {
    const p = String(str || '').split('-').map(Number);
    return new Date(p[0] || 1970, (p[1] || 1) - 1, p[2] || 1);
  }
  function diffDays(from, to) {
    return Math.round((toDate(to) - toDate(from)) / 86400000);
  }
  const daysAgo = n => D.dayShift(-n);

  const DEMAND_KEY = 'scp.demands.v1';
  const SUPPLIER_KEY = 'scp.suppliers.v1';
  const MATERIAL_KEY = 'scp.materials.v1';
  const SOURCE_KEY = 'scp.sources.v1';
  const PLAN_KEY = 'scp.plans.v1';
  const PROJECT_KEY = 'scp.projects.v1';
  const USERS_KEY = 'scp.users.v1';
  const RECEIPT_KEY = 'scp.receipts.v1';

  function loadList(key, seed) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length) return arr;
      }
    } catch (e) { /* 本地存储不可用时退化为示例数据 */ }
    return seed.map(x => Object.assign({}, x));
  }
  function storeList(key, list) {
    try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) { /* ignore */ }
  }

  let suppliers = loadList(SUPPLIER_KEY, D.suppliers);
  let materials = loadList(MATERIAL_KEY, D.materials);
  let demands = loadList(DEMAND_KEY, D.demands);
  let sources = loadList(SOURCE_KEY, D.sources);
  let plans = loadList(PLAN_KEY, D.plans);
  let users = loadList(USERS_KEY, D.USERS);
  let projects = loadList(PROJECT_KEY, D.projects);
  let receipts = loadList(RECEIPT_KEY, D.receipts);

  let matMap = {};
  function rebuildMatMap() {
    matMap = {};
    materials.forEach(m => { matMap[m.sku] = m; });
  }
  rebuildMatMap();

  function materialOf(sku) {
    return matMap[sku] || { sku, name: sku, category: '其他', unit: '件', supplier: '', leadTime: 30, price: 0 };
  }

  function addDays(dateStr, n) {
    const d = toDate(dateStr || todayStr);
    d.setDate(d.getDate() + (Number(n) || 0));
    return D.fmtDate(d);
  }

  /* ---------------- 订单数据 ---------------- */
  let orders = loadOrders();

  function loadOrders() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length) {
          state.source = '本地录入';
          return arr;
        }
      }
    } catch (e) { /* 本地存储不可用时退化为示例数据 */ }
    return D.orders.map(o => Object.assign({}, o));
  }

  function persist() {
    storeList(STORE_KEY, orders);
    syncQueue('orders');
  }
  function persistDemands() {
    storeList(DEMAND_KEY, demands);
    syncQueue('demands');
  }
  function persistSuppliers() {
    storeList(SUPPLIER_KEY, suppliers);
    syncQueue('suppliers');
  }
  function persistMaterials() {
    storeList(MATERIAL_KEY, materials);
    syncQueue('materials');
  }
  function persistSources() {
    storeList(SOURCE_KEY, sources);
    syncQueue('sources');
  }
  function persistPlans() {
    storeList(PLAN_KEY, plans);
    syncQueue('plans');
  }
  function persistUsers() {
    storeList(USERS_KEY, users);
    syncQueue('users');
  }
  function persistProjects() {
    storeList(PROJECT_KEY, projects);
    syncQueue('projects');
  }
  function persistReceipts() {
    storeList(RECEIPT_KEY, receipts);
    syncQueue('receipts');
  }

  /* ---------------- 内网共享同步 ----------------
   * 由 serve.py 提供 /api/*：打开页面时拉取共享库，改动按记录增量写回
   * 用 file:// 或纯静态服务打开时接口不可用，自动退回本机 localStorage
   */
  const SYNC = { on: false, snap: {}, timer: 0, pending: {} };
  const SYNC_FIELDS = { orders: 'po', demands: 'id', suppliers: 'name', materials: 'sku', plans: 'id', projects: 'id', users: 'id', receipts: 'id' };
  const SYNC_NAMES = ['orders', 'demands', 'suppliers', 'materials', 'sources', 'plans', 'projects', 'users', 'receipts'];

  function syncGet(name) {
    return name === 'orders' ? orders : name === 'demands' ? demands : name === 'suppliers' ? suppliers
      : name === 'materials' ? materials : name === 'sources' ? sources : name === 'plans' ? plans
        : name === 'projects' ? projects : name === 'receipts' ? receipts : users;
  }
  function syncSet(name, list) {
    if (name === 'orders') orders = list;
    else if (name === 'demands') demands = list;
    else if (name === 'suppliers') suppliers = list;
    else if (name === 'materials') materials = list;
    else if (name === 'sources') sources = list;
    else if (name === 'plans') plans = list;
    else if (name === 'projects') projects = list;
    else if (name === 'receipts') receipts = list;
    else users = list;
  }
  function syncKey(name, item) {
    return name === 'sources'
      ? String(item.sku || '') + '|' + String(item.supplier || '')
      : String(item[SYNC_FIELDS[name]] || '');
  }
  function syncSnap(name) {
    const map = {};
    syncGet(name).forEach(x => { map[syncKey(name, x)] = JSON.stringify(x); });
    SYNC.snap[name] = map;
  }
  function syncQueue(name) {
    if (!SYNC.on) return;
    SYNC.pending[name] = 1;
    clearTimeout(SYNC.timer);
    SYNC.timer = setTimeout(() => {
      Object.keys(SYNC.pending).forEach(n => { delete SYNC.pending[n]; syncFlush(n); });
    }, 120);
  }
  function syncFlush(name) {
    const list = syncGet(name);
    const snap = SYNC.snap[name] || {};
    const next = {}, ups = [], del = [];
    list.forEach(x => {
      const k = syncKey(name, x), sig = JSON.stringify(x);
      next[k] = sig;
      if (snap[k] !== sig) ups.push(x);
    });
    Object.keys(snap).forEach(k => { if (!(k in next)) del.push(k); });
    SYNC.snap[name] = next;
    if (!ups.length && !del.length) return;
    const base = 'api/collection/' + name;
    const post = (url, body) => fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    Promise.all([
      ups.length ? post(base + '/item', { items: ups }) : null,
      del.length ? post(base + '/delete', { keys: del }) : null
    ]).then(() => {
      state.source = '共享数据';
      state.updated = todayStr;
      const src = document.getElementById('data-source');
      if (src) src.textContent = state.source;
      const upd = document.getElementById('data-updated');
      if (upd) upd.textContent = state.updated;
    }).catch(() => {
      SYNC.on = false;
      state.source = '本机暂存';
      const src = document.getElementById('data-source');
      if (src) src.textContent = state.source;
      toast('共享服务不可用，改动已暂存本机', true);
    });
  }
  function syncFlushAll() {
    if (!SYNC.on) return;
    SYNC_NAMES.forEach(name => syncFlush(name));
  }
  /* 定时 / 回到页面时拉取一次，避免多人协作时看到过期数据 */
  async function syncPull() {
    if (!SYNC.on || SYNC.timer) return;
    const modal = document.getElementById('modal-root');
    if (modal && modal.innerHTML) return;
    const active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
    let payload;
    try {
      const res = await fetch('api/state', { cache: 'no-store' });
      if (!res.ok) return;
      payload = await res.json();
    } catch (e) {
      return;
    }
    let changed = false;
    SYNC_NAMES.forEach(name => {
      const items = payload.cols && payload.cols[name] && payload.cols[name].items;
      /* 服务端为空时视为尚未初始化，不用空数组盖掉本机数据 */
      if (!Array.isArray(items) || !items.length) return;
      if (JSON.stringify(items) === JSON.stringify(syncGet(name))) return;
      syncSet(name, items);
      syncSnap(name);
      changed = true;
    });
    if (!changed) return;
    rebuildMatMap();
    state.updated = todayStr;
    render();
  }
  /* 打开页面时同步一次；共享库为空则把本机数据作为初始数据集推上去 */
  async function syncBoot() {
    let payload;
    try {
      const res = await fetch('api/state', { cache: 'no-store' });
      if (!res.ok) return;
      payload = await res.json();
    } catch (e) {
      return;
    }
    SYNC.on = true;
    const cols = payload.cols || {};
    SYNC_NAMES.forEach(name => {
      const items = cols[name] && cols[name].items;
      if (Array.isArray(items) && items.length) {
        syncSet(name, items);
        syncSnap(name);
      } else if (syncGet(name).length) {
        SYNC.snap[name] = {};
        syncFlush(name);
      } else {
        syncSnap(name);
      }
    });
    rebuildMatMap();
    /* 共享库里的旧记录可能没有发起人字段：拉取后补齐并写回一次 */
    if (fillDemandInitiators()) syncFlush('demands');
    state.source = '共享数据';
    state.updated = todayStr;
    render();
  }

  /* ---------------- 用户与权限 ---------------- */
  const NAV_ITEMS = [
    { view: 'overview', label: '总览', icon: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1.4"/><rect x="11" y="3" width="6" height="6" rx="1.4"/><rect x="3" y="11" width="6" height="6" rx="1.4"/><rect x="11" y="11" width="6" height="6" rx="1.4"/></svg>' },
    { view: 'orders', label: '采购订单', icon: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2.5h7.5L16 6v11.5H5z"/><path d="M12 2.5V6h4"/><path d="M7.5 10h6M7.5 13.5h6"/></svg>' },
    { view: 'demands', label: '需求管理', badge: 'demand', icon: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3.2h10v14.3H5z"/><path d="M7.4 3.2V1.8h5.2v1.4"/><path d="m7.4 10.4 1.6 1.6 3.2-3.2"/><path d="M7.4 14.4h5.2"/></svg>' },
    { view: 'supply', label: '备货计划', icon: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.6 17 6v8l-7 3.4L3 14V6z"/><path d="M3 6l7 3.4L17 6M10 9.4v8"/></svg>' },
    { view: 'suppliers', label: '供应商', icon: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 17V7l4-2v12"/><path d="M7 17V9l5 2.5V17"/><path d="M12 17v-4l5 2v2"/><path d="M2 17h16"/></svg>' },
    { view: 'inventory', label: '物料库存', icon: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6.5 10 3l7 3.5v7L10 17l-7-3.5z"/><path d="M3 6.5 10 10l7-3.5M10 10v7"/></svg>' },
    { view: 'risks', label: '风险预警', badge: true, icon: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3.2 17.4 16H2.6z"/><path d="M10 7.6v4"/><circle cx="10" cy="14" r=".9" fill="currentColor" stroke="none"/></svg>' },
    { view: 'data', label: '数据管理', icon: '<svg viewBox="0 0 20 20" aria-hidden="true"><ellipse cx="10" cy="5" rx="6.5" ry="2.5"/><path d="M3.5 5v10c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5V5"/><path d="M3.5 10c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5"/></svg>' },
    { view: 'settings', label: '系统设置', icon: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="2.6"/><path d="M10 2.4v2.2M10 15.4v2.2M2.4 10h2.2M15.4 10h2.2M4.6 4.6l1.6 1.6M13.8 13.8l1.6 1.6M15.4 4.6l-1.6 1.6M6.2 13.8l-1.6 1.6"/></svg>' }
  ];

  function currentUser() {
    const list = activeUsers();
    return list.filter(u => u.id === state.userId)[0] || list[0] || D.USERS[0];
  }
  function activeUsers() {
    return users.filter(u => u.active !== false);
  }
  /* 兼容历史数据：发起人字段（initiatedBy）是后加的，旧单与共享库里可能没有
   * 补货 / 集中由仓库发起，紧急由供应链初审发起，零星与领用视为需求人本人发起；
   * 新建单据在 openDemandForm / 批量录入 / 缺料转采购处直接写入当前账号。 */
  function fillDemandInitiators() {
    const nameOf = role => (users.filter(u => u.role === role)[0] || {}).name || '';
    const warehouseName = nameOf('warehouse');
    const scmName = nameOf('scm');
    let changed = 0;
    demands.forEach(d => {
      if (d.initiatedBy) return;
      const t = purchaseTypeOf(d);
      const byWarehouse = t === '补货采购' || t === '集中采购';
      const byScm = t === '紧急采购';
      d.initiatedBy = byScm ? scmName : byWarehouse ? (warehouseName || d.requester || '') : (d.requester || '');
      d.initiatedRole = byScm ? 'scm' : byWarehouse ? 'warehouse' : 'requester';
      changed++;
    });
    return changed;
  }
  /* 发起人岗位的中文名，用于台账展示 */
  function initiatorText(d) {
    if (!d || !d.initiatedBy) return '发起人未登记';
    const role = d.initiatedRole && D.ROLES[d.initiatedRole] ? D.ROLES[d.initiatedRole].label : '';
    return '发起 ' + d.initiatedBy + (role ? ' · ' + role : '');
  }
  function roleMeta() {
    return D.ROLES[currentUser().role] || D.ROLES.admin;
  }
  function can(view) {
    return roleMeta().pages.indexOf(view) >= 0;
  }
  function isAdmin() {
    return currentUser().role === 'admin';
  }
  function isBuyer() {
    return currentUser().role === 'buyer';
  }
  function isRequester() {
    return currentUser().role === 'requester';
  }
  function scopeOrders() {
    const user = currentUser();
    return perms().orderView === 'own' ? orders.filter(o => o.buyer === user.name) : orders;
  }
  /* 需求范围：需求方看本人、仓库看领用与自己发起的采购、采购看采购申请，供应链与管理员看全部 */
  function scopeDemands() {
    const user = currentUser();
    if (user.role === 'requester') return demands.filter(d => d.requester === user.name);
    if (user.role === 'warehouse') return demands.filter(d => kindOf(d) === '领用'
      || (kindOf(d) === '采购' && (d.initiatedBy === user.name || (!d.initiatedBy && d.requester === user.name))));
    if (user.role === 'buyer') return demands.filter(d => kindOf(d) === '采购');
    return demands;
  }

  /* 需求分两类：需求方发起「领用」，仓库核验库存后才有「采购申请」
   * 早期数据没有 kind 字段，一律按采购需求处理 */
  function kindOf(d) {
    return d && d.kind === '领用' ? '领用' : '采购';
  }
  function isWarehouse() {
    return currentUser().role === 'warehouse';
  }
  function demandKind() {
    const k = state.demandKind;
    if (k === '领用' || k === '采购') return k;
    /* 原料仓库只处理领用、采购只处理采购申请，默认不混入另一种 */
    if (isWarehouse()) return '领用';
    if (isBuyer()) return '采购';
    return '';
  }
  /* 各类身份只看与自己相关的需求类型页签：仓库两个都看（领用核验 + 自己发起的补货） */
  function demandKindTabs() {
    if (isBuyer()) return DEMAND_KINDS.filter(k => k[0] !== '领用');
    return DEMAND_KINDS;
  }
  function demandStatusesOf(kind) {
    return kind === '领用' ? D.requisitionStatuses : D.purchaseStatuses;
  }
  /* 默认需求类型：需求方默认领用（采购申请走「＋ 采购申请」单独入口），其余岗位默认采购 */
  function defaultDemandKind() {
    return isRequester() ? '领用' : '采购';
  }
  function nextDemandNo(kind) {
    const prefix = kind === '领用' ? 'LN' : 'PR';
    const nums = demands.filter(d => kindOf(d) === kind)
      .map(d => Number(String(d.id).split('-').pop())).filter(n => Number.isFinite(n));
    return prefix + '-' + TODAY.getFullYear() + '-' + ((nums.length ? Math.max.apply(null, nums) : (kind === '领用' ? 300 : 200)) + 1);
  }
  function homeView() {
    if (can('overview')) return 'overview';
    if (can('demands')) return 'demands';
    return 'overview';
  }

  /* 录入与维护权限：全部来自 data.js 的 ROLE_PERMS（all / own / ''），
   * 这里只做布尔化，供各视图判断按钮与动作是否可用 */
  function perms() {
    const caps = D.ROLE_PERMS[currentUser().role] || D.ROLE_PERMS.requester;
    const on = key => !!caps[key];
    return {
      orderView: caps.orderView || '',
      orderEdit: on('orderEdit'),
      receiptEdit: on('receiptEdit'),
      stockReplenish: on('stockReplenish'),
      /* 紧急采购的第二道：初审通过后由管理员终审复核 */
      emergencyApprove: on('emergencyApprove'),
      demandSubmit: on('demandSubmit'),
      demandPurchase: on('demandPurchase'),
      /* 需求方也能提需求，具体范围由 canEditDemand() 限定 */
      demandEdit: on('demandSubmit') || on('demandPurchase'),
      /* 原料仓库只做库存核验与出库，不参与采购审批 */
      demandInspect: on('demandInspect'),
      demandApprove: on('demandApprove'),
      demandConvert: on('demandConvert'),
      demandDelete: on('demandDelete'),
      /* 需求计划由需求方按月提报，采购可代录；备货测算对采购侧角色开放 */
      planEdit: on('planEdit'),
      supplierEdit: on('supplierEdit'),
      materialEdit: on('materialEdit'),
      dataAdmin: on('dataAdmin'),
      projectAdmin: on('projectAdmin'),
      userAdmin: on('userAdmin'),
      reset: on('dataAdmin')
    };
  }

  /* 采购侧待办只统计「采购申请」，领用单不进采购审批队列 */
  const pendingDemands = () => scopeDemands().filter(d => kindOf(d) === '采购' && d.status === '待审批');
  /* 仓库待办：等待核验库存的领用需求 */
  const pendingRequisitions = () => scopeDemands().filter(d => kindOf(d) === '领用' && d.status === '待核验');

  /* 领用：需求方仅可改本人「待核验 / 已打回」且尚未转出采购申请的单
   * 采购：需求方可改本人发起且尚未审批完成的零星 / 紧急单，其余由采购侧维护 */
  function canEditDemand(d) {
    const user = currentUser();
    if (!perms().demandEdit) return false;
    if (!d) return true;
    const kind = kindOf(d);
    if (user.role !== 'requester') {
      return kind === '领用' ? (d.status === '待核验' || d.status === '已打回') : true;
    }
    if (d.requester !== user.name || d.po) return false;
    if (kind === '领用') return (d.status === '待核验' || d.status === '已打回') && !d.purchaseDemandId;
    return d.status === '已打回' || (d.status === '待审批' && d.initiatedBy === user.name);
  }

  /* 需求方可维护本人计划，采购侧可代录与调整 */
  function canEditPlan(p) {
    const user = currentUser();
    if (!perms().planEdit) return false;
    if (user.role !== 'requester') return true;
    return !!p && p.requester === user.name;
  }

  /* 需求部门取自账号 title（如「机器人研发部 · 需求方」） */
  function userDept(user) {
    const u = user || currentUser();
    if (u.dept) return u.dept;
    return String(u.title || '').split('·')[0].trim();
  }
  function demandLate(d) {
    return ['已关闭', '已转订单', '已拒绝', '已出库'].indexOf(d.status) < 0 && d.needBy && d.needBy < todayStr;
  }

  /* 长文本截断，用于表格里显示审批意见摘要 */
  function clipText(s, n) {
    const t = String(s || '');
    return t.length > n ? t.slice(0, n) + '…' : t;
  }

  /* 需求进度：由需求单与关联采购订单推算预计完成时间（台账列与大屏共用）
   * 领用单的进度由「仓库核验 → 出库 / 缺料转采购」决定，采购单沿用审批流 */
  function demandProgress(d) {
    const order = d.po ? orders.filter(o => o.po === d.po)[0] : null;
    const qty = Number(d.qty) || 0;
    const received = order ? Math.min(Number(order.received) || 0, qty) : 0;
    const pct = qty > 0 ? Math.min(100, Math.round((received / qty) * 100)) : 0;
    const eta = order ? order.eta : '';
    const remain = eta ? diffDays(todayStr, eta) : null;
    if (kindOf(d) === '领用') {
      let stage = '待核验';
      if (d.status === '已打回') stage = '已打回';
      else if (d.status === '已拒绝') stage = '已拒绝';
      else if (d.status === '已关闭') stage = '已关闭';
      else if (d.status === '已出库') stage = '已出库';
      else if (d.status === '待采购') stage = '待采购';
      return { d, order, qty, received, pct, eta, remain, stage };
    }
    let stage = '待审批';
    if (d.status === '已打回') stage = '已打回';
    else if (d.status === '已拒绝') stage = '已拒绝';
    else if (pct >= 100) stage = '已到货';
    else if (!order && d.status === '已关闭') stage = '已关闭';
    else if (order && eta && eta < todayStr) stage = '已延期';
    else if (order) stage = '采购中';
    else if (d.status === '待复核') stage = '待复核';
    else if (d.status === '已审批') stage = '待下单';
    return { d, order, qty, received, pct, eta, remain, stage };
  }

  function remainText(p) {
    if (p.stage === '已出库') return '已领用出库';
    if (p.stage === '待核验') return '待仓库核验库存';
    if (p.stage === '待采购') return '缺料已转采购申请';
    if (p.stage === '已到货') return '已完成';
    if (p.stage === '已关闭') return '已关闭';
    if (p.stage === '已打回') return '待修改后重提';
    if (p.stage === '已拒绝') return '已拒绝，需重新发起';
    if (p.stage === '待审批') return '待审批';
    if (p.stage === '待复核') return '紧急采购待管理员复核';
    if (p.stage === '待下单') return '待下单';
    if (p.remain == null) return '待确认';
    if (p.remain < 0) return '超期 ' + (-p.remain) + ' 天';
    if (p.remain === 0) return '今天到货';
    return '还剩 ' + p.remain + ' 天';
  }

  const amountOf = o => (Number(o.qty) || 0) * (Number(o.price) || 0);
  const isActive = o => ACTIVE.indexOf(o.status) >= 0;
  const lateDays = o => diffDays(o.eta, todayStr);
  const isLate = o => isActive(o) && o.eta && o.eta < todayStr;

  /* ---------------- 收货批次与价格 ----------------
   * 订单金额始终按下单锁价计算；验收批次记录本批数量与本批结算单价，
   * 实际到货金额 = Σ(数量 × 本批单价)，差额即采购价差。
   */
  const orderOfPo = po => orders.filter(o => o.po === po)[0];
  /* 合格入库 / 让步接收 计入到货与库存，不合格退换只留记录 */
  const countedReceipt = r => r && r.result !== '不合格退换';

  function receiptsOf(po) {
    return receipts.filter(r => r.po === po).slice().sort((a, b) =>
      (a.date === b.date ? String(a.id).localeCompare(String(b.id)) : (a.date < b.date ? -1 : 1)));
  }
  function receiptStats(po) {
    const rows = receiptsOf(po).filter(countedReceipt);
    const qty = sum(rows, r => Number(r.qty) || 0);
    const amt = sum(rows, r => (Number(r.qty) || 0) * (Number(r.price) || 0));
    const lock = Number((orderOfPo(po) || {}).price) || 0;
    return { rows, qty, amt, avg: qty ? amt / qty : 0, diff: amt - qty * lock };
  }
  const signYuan = v => (v > 0 ? '+' : v < 0 ? '−' : '') + yuan(Math.abs(v));

  /* 批次成本：库存金额 = Σ(各批次剩余 × 本批结算价)，不用物料参考价算
   * 批次剩余 = 入库量 − 已出库（receipt.issued）；早期出库没记批次的，用库存差额按
   * 先进先出从最早批次匀掉；反过来库存比批次多出来的部分是期初无批次库存，按参考价计 */
  function batchLots(sku) {
    const m = materialOf(sku);
    const stock = Math.max(0, Number(m.stock) || 0);
    const lots = receipts
      .filter(r => r.sku === sku && countedReceipt(r))
      .map(r => {
        const o = orderOfPo(r.po) || {};
        const qty = Math.max(0, Number(r.qty) || 0);
        return {
          id: r.id, po: r.po, date: r.date, result: r.result || '合格入库',
          supplier: o.supplier || m.supplier || '',
          qty, issued: Math.max(0, Number(r.issued) || 0),
          price: Number(r.price) || Number(m.price) || 0
        };
      })
      .filter(l => l.qty > 0)
      .sort((a, b) => (a.date === b.date
        ? String(a.id).localeCompare(String(b.id)) : (a.date < b.date ? -1 : 1)));
    lots.forEach(l => { l.remain = Math.max(0, l.qty - Math.min(l.issued, l.qty)); });
    let covered = sum(lots, l => l.remain);
    if (covered > stock) {
      let over = covered - stock;
      lots.forEach(l => {
        if (over <= 0) return;
        const cut = Math.min(l.remain, over);
        l.remain -= cut;
        over -= cut;
      });
      covered = stock;
    }
    const openingQty = Math.max(0, stock - covered);
    const openingPrice = Number(m.price) || 0;
    const batchValue = sum(lots, l => l.remain * l.price);
    const openingValue = openingQty * openingPrice;
    const totalQty = covered + openingQty;
    const totalValue = batchValue + openingValue;
    return {
      lots: lots.filter(l => l.remain > 0),
      covered, openingQty, openingPrice, batchValue, openingValue,
      totalQty, totalValue, avgPrice: totalQty ? totalValue / totalQty : 0
    };
  }
  const stockValueOf = m => batchLots(m.sku).totalValue;
  /* 按先进先出把出库量分配到批次（期初无批次部分排在最后，按参考价结转） */
  function fifoAllocate(sku, qty) {
    const v = batchLots(sku);
    let left = Math.max(0, Number(qty) || 0);
    const picks = v.lots.map(l => {
      const take = Math.min(l.remain, left);
      left -= take;
      return { id: l.id, date: l.date, price: l.price, qty: take, remain: l.remain };
    }).filter(x => x.qty > 0);
    if (left > 0 && v.openingQty > 0) {
      const take = Math.min(v.openingQty, left);
      left -= take;
      if (take > 0) picks.push({ id: '期初库存', date: '—', price: v.openingPrice, qty: take, remain: v.openingQty, opening: true });
    }
    return { picks, rest: left };
  }

  function nextReceiptNo() {
    const nums = receipts.map(r => Number(String(r.id).split('-').pop())).filter(n => Number.isFinite(n));
    return 'RCV-' + TODAY.getFullYear() + '-' + String((nums.length ? Math.max.apply(null, nums) : 0) + 1).padStart(3, '0');
  }

  /* 价格记录：有收货批次的按本批结算价，未到货订单按下单锁价；审批中的订单不算成交 */
  function priceHistory(sku) {
    const hasBatch = {};
    receipts.forEach(r => { if (r.sku === sku) hasBatch[r.po] = 1; });
    const rows = [];
    receipts.filter(r => r.sku === sku && r.result !== '不合格退换').forEach(r => {
      rows.push({ date: r.date, price: Number(r.price) || 0, qty: Number(r.qty) || 0, po: r.po, kind: '收货', id: r.id });
    });
    orders.filter(o => o.sku === sku && !hasBatch[o.po] && o.status !== '审批中').forEach(o => {
      rows.push({ date: o.orderDate, price: Number(o.price) || 0, qty: Number(o.qty) || 0, po: o.po, kind: '下单', id: o.po });
    });
    return rows.filter(r => r.price > 0).sort((a, b) =>
      (a.date === b.date ? String(b.id).localeCompare(String(a.id)) : (a.date < b.date ? 1 : -1)));
  }
  function priceTrend(sku) {
    const rows = priceHistory(sku);
    const last = rows[0] || null;
    const prev = rows[1] || null;
    const qty = sum(rows, r => r.qty);
    const amt = sum(rows, r => r.qty * r.price);
    return {
      rows, last, prev, avg: qty ? amt / qty : 0,
      chg: last && prev && prev.price ? (last.price - prev.price) / prev.price : 0
    };
  }

  function lateOrders() {
    return scopeOrders().filter(isLate).sort((a, b) => lateDays(b) - lateDays(a));
  }
  function longLeadOrders() {
    return scopeOrders().filter(o => isActive(o) && materialOf(o.sku).leadTime >= 60)
      .sort((a, b) => materialOf(b.sku).leadTime - materialOf(a.sku).leadTime);
  }
  function riskCount() {
    if (isBuyer()) return lateOrders().length + longLeadOrders().length;
    return lateOrders().length + stockRiskList().length;
  }
  function coverage(m) {
    const daily = dailyOf(m);
    return daily > 0 ? Math.floor((m.stock + m.transit) / daily) : 999;
  }

  /* 消耗速度与安全库存：日均 = 近 30 天消耗量 / 30，建议安全库存 = 日均 × 交期 × 缓冲比例 */
  const DEFAULT_BUFFER = 50;
  function consume30Of(m) {
    const raw = Number(m.consume30);
    if (Number.isFinite(raw) && raw >= 0) return raw;
    return Math.round((Number(m.dailyUsage) || 0) * 30);
  }
  function dailyOf(m) {
    const c = consume30Of(m);
    if (c > 0) return Math.round((c / 30) * 100) / 100;
    return Number(m.dailyUsage) || 0;
  }
  function bufferOf() {
    const b = Number(state.safetyBuffer);
    return b > 0 ? b : DEFAULT_BUFFER;
  }
  function safetySuggest(m) {
    const daily = dailyOf(m);
    const lead = Number(m.leadTime) || 0;
    const buffer = bufferOf();
    const suggest = daily > 0 && lead > 0 ? Math.max(1, Math.ceil(daily * lead * buffer / 100)) : 0;
    const reorder = daily > 0 ? Math.ceil(daily * lead + suggest) : 0;
    return { daily, lead, buffer, suggest, reorder, consume30: consume30Of(m) };
  }
  const shortageList = () => materials.filter(m => m.stock < m.safety);
  const stockRiskList = () => materials.filter(m => coverage(m) < m.leadTime)
    .sort((a, b) => (coverage(a) - a.leadTime) - (coverage(b) - b.leadTime));

  /* ---------------- 需求计划与备货测算 ---------------- */
  const monthLabel = m => String(m || '').slice(5).replace(/^0/, '') + ' 月';
  const curMonth = () => todayStr.slice(0, 7);
  function monthAdd(base, n) {
    const d = toDate(base + '-01');
    d.setMonth(d.getMonth() + n);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
  }
  /* 从本月起的 n 个月，用于计划填报与备货窗口 */
  function monthList(n) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(monthAdd(curMonth(), i));
    return out;
  }
  const plannedQty = (sku, month) => plans.filter(p => p.sku === sku && p.month === month)
    .reduce((s, p) => s + (Number(p.qty) || 0), 0);

  /* 已进入采购流程且尚未到货的需求量（待审批不计，避免与计划重复占用）
   * 库存本身不按项目归属，这里只是把承诺量拆到项目维度做“软占用”，
   * 用于回答“池子里还剩多少、被谁占着”，不改动物料的库存归属 */
  function committedRows(sku) {
    return demands
      .filter(d => d.sku === sku && (d.status === '已审批' || d.status === '已转订单'))
      .map(d => {
        const o = d.po ? orders.filter(x => x.po === d.po)[0] : null;
        const got = o ? Math.min(Number(o.received) || 0, Number(d.qty) || 0) : 0;
        return { d, rest: Math.max(0, (Number(d.qty) || 0) - got) };
      })
      .filter(x => x.rest > 0);
  }
  function committedDemandQty(sku) {
    return committedRows(sku).reduce((s, x) => s + x.rest, 0);
  }
  /* 按项目聚合的占用明细；补货单没挂项目时归入“公共池补货” */
  function allocationsOf(sku) {
    const groups = {};
    committedRows(sku).forEach(x => {
      const key = projectLabelOf(x.d);
      const g = groups[key] || (groups[key] = { project: key, qty: 0, rows: [] });
      g.qty += x.rest;
      g.rows.push({
        id: x.d.id, qty: x.rest, needBy: x.d.needBy, status: x.d.status,
        type: purchaseTypeOf(x.d) || '领用'
      });
    });
    return Object.keys(groups).map(k => groups[k]).sort((a, b) => b.qty - a.qty);
  }
  /* 待核验的领用还没占用库存（仓库可能打回或现有库存不足），只作参考单列 */
  function pendingInspectRows(sku) {
    return demands.filter(d => d.sku === sku && kindOf(d) === '领用' && d.status === '待核验');
  }
  const projectLabelOf = d => d.project
    || (purchaseTypeOf(d) === '补货采购' ? '公共池补货' : '未分配项目');
  /* 订单的项目名从来源需求派生：补货单没挂项目时标为公共池补货，避免显示成空白 */
  function orderProjectLabel(o) {
    if (o.project) return o.project;
    const src = demands.filter(x => x.po && x.po === o.po)[0];
    return src ? projectLabelOf(src) : '—';
  }

  /* ---------------- 已出库流水（仓库发货台账） ----------------
   * 一行 = 一张领用单从某一批次出库的数量；出库成本仍按批次结转价，
   * 早期出库没登记批次的单行列出并标注，不计入金额小计。 */
  function issueRows() {
    const rows = [];
    demands.forEach(d => {
      const issued = Number(d.issuedQty) || 0;
      if (kindOf(d) !== '领用' || !(issued > 0)) return;
      const m = materialOf(d.sku);
      const base = {
        demandId: d.id, date: d.issuedAt || d.inspectedAt || '', sku: d.sku, name: m.name,
        unit: String(m.unit || '件').trim(), project: projectLabelOf(d),
        requester: d.requester || '', dept: d.dept || '',
        issuer: d.issuedBy || d.inspectedBy || '', note: d.inspectNote || ''
      };
      const batches = (d.issueBatches || []).filter(b => Number(b.qty) > 0);
      if (batches.length) {
        batches.forEach(b => {
          const qty = Number(b.qty) || 0;
          const price = Number(b.price) || 0;
          rows.push(Object.assign({}, base, {
            batch: b.id, batchDate: b.date || '', price, qty, amount: qty * price, priced: true
          }));
        });
      } else if (d.issueCost != null) {
        rows.push(Object.assign({}, base, {
          batch: '', price: Number(d.issueAvgPrice) || 0, qty: issued, amount: Number(d.issueCost) || 0, priced: true
        }));
      } else {
        rows.push(Object.assign({}, base, { batch: '', price: 0, qty: issued, amount: 0, priced: false }));
      }
    });
    return rows.sort((a, b) => (a.date === b.date
      ? String(b.demandId).localeCompare(String(a.demandId))
      : (a.date < b.date ? 1 : -1)));
  }
  function issueSummary(rows) {
    const list = rows || issueRows();
    const orders = {};
    list.forEach(r => { orders[r.demandId] = 1; });
    return {
      rows: list, qty: sum(list, r => r.qty), amount: sum(list, r => r.amount),
      batchRows: list.filter(r => r.batch).length,
      orderCount: Object.keys(orders).length,
      unpriced: list.filter(r => !r.priced).length
    };
  }
  function exportIssueCsv(rows, label) {
    const cols = ['出库日期', '领用单号', '项目', '物料编码', '物料名称', '出库批次', '结算单价', '出库数量', '单位', '出库金额', '申请人', '申请部门', '发放人', '备注'];
    const lines = [cols.join(',')];
    rows.forEach(r => {
      lines.push([
        r.date, r.demandId, r.project, r.sku, r.name, r.batch || '未登记批次',
        r.priced ? Math.round(r.price * 100) / 100 : '', r.qty, r.unit,
        r.priced ? Math.round(r.amount * 100) / 100 : '',
        r.requester, r.dept, r.issuer, r.note
      ].map(csvEscape).join(','));
    });
    download(`物料出库清单_${label || todayStr}.csv`, '\ufeff' + lines.join('\r\n'));
    toast(`已导出 ${rows.length} 条出库记录`);
  }

  /* ---------------- 打印单据（线下签字归档） ----------------
   * 出库单与到货验收单生成 A4 打印页，签字栏留空由经办人线下签署；
   * 每打印一次把时间与操作人追加到该记录的 printLog，随记录同步，作为凭证留痕。 */
  function nowStamp() {
    const d = new Date();
    return `${todayStr} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function printTrail(rec) {
    const log = rec && Array.isArray(rec.printLog) ? rec.printLog : [];
    if (!log.length) return '';
    const last = log[log.length - 1];
    return `已打印 ${log.length} 次 · ${String(last.at || '').slice(5, 16)} ${last.by || ''}`;
  }
  function recordPrint(rec, persistFn) {
    if (!Array.isArray(rec.printLog)) rec.printLog = [];
    rec.printLog.push({ at: nowStamp(), by: currentUser().name });
    persistFn();
    return rec.printLog;
  }
  /* 单据写进 body 下的 #print-root，打印时只显示这一块（见 styles.css @media print） */
  function printSheet(fileName, html) {
    let root = document.getElementById('print-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'print-root';
      document.body.appendChild(root);
    }
    root.innerHTML = `<div class="sheet">${html}</div>`;
    const oldTitle = document.title;
    document.title = fileName;
    const restore = () => { if (document.title === fileName) document.title = oldTitle; };
    window.addEventListener('afterprint', restore, { once: true });
    setTimeout(restore, 15000);
    try {
      window.print();
    } catch (err) {
      toast('当前浏览器不支持直接打印，请用浏览器菜单「打印」输出', true);
    }
  }
  function sheetHead(title, docNo) {
    return `<div class="sheet-head">
        <div>
          <div class="sheet-org">具身智能 · 供应链与采购</div>
          <h1 class="sheet-title">${esc(title)}</h1>
        </div>
        <table class="sheet-meta"><tbody>
          <tr><th>单据编号</th><td>${esc(docNo)}</td></tr>
          <tr><th>打印时间</th><td>${esc(nowStamp())}</td></tr>
          <tr><th>打印人</th><td>${esc(currentUser().name)}</td></tr>
        </tbody></table>
      </div>`;
  }
  function sheetInfo(pairs) {
    return `<div class="sheet-info">${pairs.map(p =>
      `<div class="sheet-cell"><span>${esc(p[0])}</span><b>${esc(p[1] == null || p[1] === '' ? '—' : p[1])}</b></div>`).join('')}</div>`;
  }
  function sheetSigns(items) {
    return `<div class="sheet-signs">${items.map(s =>
      `<div class="sheet-sign"><span>${esc(s.label)}</span>${s.name ? `<em>${esc(s.name)}</em>` : '<em>&nbsp;</em>'}<i></i></div>`).join('')}</div>
      <p class="sheet-date">签字日期：<i></i> 年 <i></i> 月 <i></i> 日</p>`;
  }
  /* 物料领用出库单：一张领用单一张单（多批次时逐批列明细），金额按批次结算价结转 */
  function issuePrintSheet(demandId) {
    const d = demands.filter(x => x.id === demandId)[0];
    if (!d) return '';
    const rows = issueRows().filter(r => r.demandId === demandId);
    if (!rows.length) return '';
    const m = materialOf(d.sku);
    const unit = String(m.unit || '件').trim();
    const first = rows[0];
    const totalQty = sum(rows, r => r.qty);
    const totalAmt = sum(rows, r => r.amount);
    const unpriced = rows.filter(r => !r.priced).length;
    const lineRows = rows.map((r, i) => `<tr>
        <td class="c">${i + 1}</td>
        <td class="mono">${esc(r.sku)}</td>
        <td>${esc(r.name)}</td>
        <td class="c">${esc(m.location || '—')}</td>
        <td class="c">${esc(r.batch || '未登记批次')}</td>
        <td class="c">${esc(r.batchDate || '—')}</td>
        <td class="num">${r.priced ? yuan(r.price) : '—'}</td>
        <td class="num">${nf.format(r.qty)}</td>
        <td class="num">${r.priced ? yuan(r.amount) : '—'}</td>
      </tr>`).join('');
    return `${sheetHead('物料领用出库单', d.id)}
      ${sheetInfo([
        ['领用单号', d.id], ['出库日期', first.date || '—'], ['项目', first.project],
        ['申请部门', first.dept || '—'], ['申请人', first.requester || '—'], ['仓库发放人', first.issuer || '—'],
        ['领用用途', d.note || '—'], ['库存核验说明', d.inspectNote || '—'], ['出库数量', `${nf.format(totalQty)} ${unit}`]
      ])}
      <table class="sheet-tbl">
        <thead><tr>
          <th class="c">序号</th><th>物料编码</th><th>物料名称</th><th class="c">库位</th>
          <th class="c">出库批次</th><th class="c">批次入库日</th><th class="num">结算单价</th><th class="num">数量</th><th class="num">金额</th>
        </tr></thead>
        <tbody>${lineRows}</tbody>
        <tfoot><tr>
          <td class="c" colspan="6">合计 ${rows.length} 个出库批次</td>
          <td class="num">数量 ${nf.format(totalQty)}</td>
          <td class="num" colspan="2">金额 ${yuan(totalAmt)}</td>
        </tr></tfoot>
      </table>
      ${sheetSigns([
        { label: '领用人签字', name: first.requester },
        { label: '仓库发放人签字', name: first.issuer },
        { label: '部门负责人签字', name: '' }
      ])}
      <p class="sheet-note">说明：本单为仓库出库凭证，一式两联（仓库留存 / 申请部门留存）。金额按出库批次结算价结转成本${unpriced ? `；其中 ${unpriced} 行标注「未登记批次」，成本待补录，未计入合计` : ''}。签字后作为账实核对与成本归集的原始凭证。</p>`;
  }
  /* 物料到货验收单：一个收货批次一张单，仓库 + 需求部门技术双人签认 */
  function receiptPrintSheet(receiptId) {
    const r = receipts.filter(x => x.id === receiptId)[0];
    if (!r) return '';
    const m = materialOf(r.sku);
    const unit = String(m.unit || '件').trim();
    const o = orderOfPo(r.po) || {};
    const qty = Number(r.qty) || 0;
    const price = Number(r.price) || 0;
    const amount = qty * price;
    const lock = Number(o.price) || 0;
    const diff = lock ? amount - qty * lock : 0;
    return `${sheetHead('物料到货验收单', r.id)}
      ${sheetInfo([
        ['订单号', r.po], ['供应商', o.supplier || '—'], ['验收日期', r.date || '—'],
        ['物料编码', r.sku], ['物料名称', m.name], ['库位', m.location || '—'],
        ['订购数量', o.qty ? `${nf.format(o.qty)} ${unit}` : '—'], ['本批数量', `${nf.format(qty)} ${unit}`], ['验收结论', r.result || '合格入库']
      ])}
      <table class="sheet-tbl">
        <thead><tr>
          <th>物料</th><th class="num">本批数量</th><th class="num">本批单价</th><th class="num">本批金额</th>
          <th class="num">订单锁价</th><th class="num">价差</th><th>结论</th>
        </tr></thead>
        <tbody><tr>
          <td>${esc(m.name)}<div class="sub">${esc(r.sku)} · 库位 ${esc(m.location || '—')}</div></td>
          <td class="num">${nf.format(qty)} ${esc(unit)}</td>
          <td class="num">${yuan(price)}</td>
          <td class="num">${yuan(amount)}</td>
          <td class="num">${lock ? yuan(lock) : '—'}</td>
          <td class="num">${lock && Math.abs(diff) > 0.5 ? signYuan(diff) : '—'}</td>
          <td>${esc(r.result || '合格入库')}</td>
        </tr></tbody>
      </table>
      ${sheetSigns([
        { label: '仓库验收人（实物 / 数量）签字', name: r.receiver || '' },
        { label: '技术验收人（规格 / 性能）签字', name: r.techReceiver ? `${r.techReceiver} · ${r.techDept || '需求部门'}` : '' },
        { label: '供应商送货人签字', name: '' }
      ])}
      <p class="sheet-note">验收备注：${esc(r.note || '无')}。说明：合格入库与让步接收计入到货数量与库存，不合格退换只留记录；价差 =（本批单价 − 订单锁价）× 本批数量，用于解释同一物料不同批次的结算差异。签字后作为入库与结算依据。</p>`;
  }

  /* 备货建议：净可用 = 库存 + 在途 − 已承诺需求 − 安全库存，逐月扣计划量
   * 建议下单日 = 首个出现缺口的月份首日 − 采购交期 − 7 天缓冲 */
  const SUPPLY_BUFFER = 7;
  function supplyRows() {
    const months = monthList(3);
    return materials.map(m => {
      const stock = Number(m.stock) || 0;
      const transit = Number(m.transit) || 0;
      const safety = Number(m.safety) || 0;
      const committed = committedDemandQty(m.sku);
      const base = stock + transit - committed - safety;
      let avail = base;
      const byMonth = months.map(mo => {
        const need = plannedQty(m.sku, mo);
        const before = avail;
        avail -= need;
        return { month: mo, need, gap: Math.max(0, need - before) };
      });
      const planTotal = byMonth.reduce((s, x) => s + x.need, 0);
      const shortage = Math.max(0, Math.ceil(planTotal - base));
      const hit = byMonth.filter(x => x.gap > 0)[0];
      const lead = (Number(m.leadTime) || 30) + SUPPLY_BUFFER;
      const orderBy = hit ? addDays(hit.month + '-01', -lead) : '';
      const late = !!orderBy && diffDays(todayStr, orderBy) < 0;
      const soon = !!orderBy && !late && diffDays(todayStr, orderBy) <= 30;
      return { m, stock, transit, safety, committed, base, byMonth, planTotal, shortage, orderBy, late, soon, hit };
    }).filter(r => r.planTotal > 0).sort((a, b) =>
      (b.late ? 1 : 0) - (a.late ? 1 : 0) || (b.soon ? 1 : 0) - (a.soon ? 1 : 0) || b.shortage - a.shortage);
  }
  /* 货源清单：一个物料可挂多个供应商，首选货源决定默认交期与协议价 */
  function sourcesOf(sku) {
    return sources.filter(s => s.sku === sku).slice().sort((a, b) =>
      (b.prefer ? 1 : 0) - (a.prefer ? 1 : 0) ||
      (Number(a.price) || 0) - (Number(b.price) || 0));
  }
  const sourceCount = sku => sourcesOf(sku).length;
  const primarySourceOf = sku => sourcesOf(sku)[0] || null;
  /* 首选货源回写物料主数据，保证订单默认值与库存页口径一致 */
  function syncMaterialFromSources(sku) {
    const m = matMap[sku];
    if (!m) return;
    const list = sourcesOf(sku);
    m.singleSource = list.length < 2;
    const primary = list[0];
    if (primary) {
      m.supplier = primary.supplier;
      if (Number(primary.leadTime) > 0) m.leadTime = Number(primary.leadTime);
      if (Number.isFinite(Number(primary.price))) m.price = Number(primary.price);
    }
    persistMaterials();
  }
  const singleSourceList = () => materials.filter(m => sourceCount(m.sku) < 2);

  /* 物料上的供应商 / 交期 / 单价即首选货源：保存后同步一条首选货源 */
  function applyMaterialPrimary(sku, data) {
    if (!data.supplier) return;
    let row = sources.filter(s => s.sku === sku && s.supplier === data.supplier)[0];
    if (!row) {
      row = { sku, supplier: data.supplier, prefer: true, price: data.price, leadTime: data.leadTime, vendorSku: '' };
      sources.push(row);
    }
    row.price = data.price;
    row.leadTime = data.leadTime;
    sources.forEach(s => { if (s !== row && s.sku === sku) s.prefer = false; });
    row.prefer = true;
    persistSources();
    syncMaterialFromSources(sku);
  }
  const supplierRiskList = () => suppliers.filter(s => s.status !== '暂停合作' && (s.level === 'C' || s.onTime < 82));

  /* ---------------- 小组件 ---------------- */
  function badge(text, tone) {
    return `<span class="badge ${tone || 'b-gray'}">${esc(text)}</span>`;
  }
  function bar(value, tone) {
    const w = Math.max(0, Math.min(100, value || 0));
    return `<span class="progress ${tone || ''}"><i style="width:${w.toFixed(0)}%"></i></span>`;
  }
  function rateColor(v) {
    return v >= 95 ? '#1a9d63' : v >= 87 ? '#2f5bea' : v >= 80 ? '#d98908' : '#d93838';
  }
  function hbar(items) {
    return `<div class="hbar-list">${items.map(it => `
      <div class="hbar-row">
        <span class="hbar-label" title="${esc(it.label)}">${esc(it.label)}</span>
        <span class="hbar-track"><i class="hbar-fill" style="width:${it.value}%;background:${it.color}"></i></span>
        <span class="hbar-val">${esc(it.text)}</span>
      </div>`).join('')}</div>`;
  }

  function categorySpend() {
    const map = {};
    scopeOrders().filter(o => o.orderDate >= daysAgo(89)).forEach(o => {
      const c = materialOf(o.sku).category || '其他';
      map[c] = (map[c] || 0) + amountOf(o);
    });
    return Object.keys(map).map(name => ({ name, value: map[name] })).sort((a, b) => b.value - a.value);
  }
  function orderBadge(o) {
    if (isLate(o)) {
      return `<span class="badge b-red">延期</span> <span class="badge b-gray">${esc(o.status)}</span>`;
    }
    return badge(o.status, STATUS_TONE[o.status]);
  }
  function emptyRow(cols, text) {
    return `<tr><td colspan="${cols}"><div class="empty">${esc(text)}</div></td></tr>`;
  }
  function listItems(items, emptyText) {
    if (!items.length) return `<div class="empty">${esc(emptyText)}</div>`;
    return `<div class="list">${items.join('')}</div>`;
  }
  function listItem(main, sub, side, sideSub, danger) {
    return `<div class="list-item">
      <div class="li-main"><strong>${esc(main)}</strong><span>${esc(sub)}</span></div>
      <div class="li-side"><b class="${danger ? 't-red' : ''}">${esc(side)}</b>${sideSub ? `<div class="sub">${esc(sideSub)}</div>` : ''}</div>
    </div>`;
  }

  /* ---------------- 总览 ---------------- */
  function kpiData() {
    const list = scopeOrders();
    const cur = list.filter(o => o.orderDate >= daysAgo(29));
    const prev = list.filter(o => o.orderDate >= daysAgo(59) && o.orderDate < daysAgo(29));
    const curAmt = sum(cur, amountOf);
    const prevAmt = sum(prev, amountOf);
    const open = list.filter(isActive);
    const late = lateOrders();
    const rated = suppliers.filter(s => s.status !== '暂停合作');
    const base = rated.length ? rated : suppliers;
    const weighted = sum(base, s => s.onTime * s.amount) / (sum(base, s => s.amount) || 1);
    return { curAmt, prevAmt, open, late, weighted };
  }

  function trendData() {
    const labels = [];
    const keys = [];
    const base = new Date(TODAY.getFullYear(), TODAY.getMonth(), 1);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      labels.push((d.getMonth() + 1) + '月');
      keys.push(D.fmtDate(d).slice(0, 7));
    }
    const values = keys.map(k => sum(scopeOrders().filter(o => o.orderDate.slice(0, 7) === k), amountOf));
    return { labels, values };
  }

  function renderOverview() {
    const buyer = isBuyer();
    const scope = scopeOrders();
    const k = kpiData();
    const delta = k.prevAmt > 0 ? ((k.curAmt - k.prevAmt) / k.prevAmt) * 100 : 0;
    const chipTone = delta > 0.5 ? 'chip-up' : delta < -0.5 ? 'chip-down' : 'chip-flat';
    const arrow = delta > 0.5 ? '↑' : delta < -0.5 ? '↓' : '→';
    const shortages = shortageList();
    const risks = stockRiskList();
    const longLead = longLeadOrders();
    const late = k.late;
    const lateAmt = sum(late, amountOf);

    const statusItems = D.statuses
      .map(s => ({ label: s, value: scope.filter(o => o.status === s).length, color: STATUS_COLOR[s] }))
      .filter(it => it.value > 0);

    const etas = scope.filter(o => isActive(o) && o.eta >= todayStr && diffDays(todayStr, o.eta) <= 30)
      .sort((a, b) => a.eta.localeCompare(b.eta));
    const totalOrders = statusItems.reduce((s, it) => s + it.value, 0);

    const cats = categorySpend();
    const catMax = cats.length ? cats[0].value : 1;

    return `
      <div class="kpi-grid">
        <div class="kpi">
          <div class="kpi-label">${buyer ? '我的近 30 天采购额' : '近 30 天采购额'}</div>
          <div class="kpi-value">¥${wanText(k.curAmt).replace(' 万', '')}<small>万</small></div>
          <div class="kpi-sub"><span class="chip ${chipTone}">${arrow} ${Math.abs(delta).toFixed(1)}%</span>较前 30 天</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">${buyer ? '我的在手订单' : '在手订单'}</div>
          <div class="kpi-value">¥${wanText(sum(k.open, amountOf)).replace(' 万', '')}<small>万</small></div>
          <div class="kpi-sub">${k.open.length} 单执行中 · 逾期 ${late.length} 单</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">${buyer ? '我的逾期订单' : '逾期未交付'}</div>
          <div class="kpi-value ${late.length ? 't-red' : ''}">${late.length}<small>单</small></div>
          <div class="kpi-sub">涉及金额 ${yuan(lateAmt)}</div>
        </div>
        ${buyer ? `<div class="kpi">
          <div class="kpi-label">我的长交期订单</div>
          <div class="kpi-value">${longLead.length}<small>单</small></div>
          <div class="kpi-sub"><span class="chip ${longLead.length ? 'chip-warn' : 'chip-up'}">交期 ≥ 60 天</span>需提前锁产能</div>
        </div>` : `<div class="kpi">
          <div class="kpi-label">缺料与断料风险</div>
          <div class="kpi-value">${shortages.length}<small>项缺料</small></div>
          <div class="kpi-sub"><span class="chip ${risks.length ? 'chip-warn' : 'chip-up'}">断料风险 ${risks.length} 项</span></div>
        </div>`}
        <div class="kpi">
          <div class="kpi-label">供应商准时交付率</div>
          <div class="kpi-value">${k.weighted.toFixed(1)}<small>%</small></div>
          <div class="kpi-sub">按采购额加权 · ${suppliers.length} 家</div>
        </div>
      </div>

      <div class="grid">
        <div class="card col-8">
          <div class="card-head">
            <div class="card-title">采购金额趋势</div>
            <div class="card-sub">近 6 个月 · 含税 · 当月为统计中</div>
          </div>
          <div id="chart-trend"></div>
        </div>

        <div class="card col-4">
          <div class="card-head">
            <div class="card-title">订单状态分布</div>
            <div class="card-sub">${totalOrders} 单</div>
          </div>
          <div class="donut-wrap">
            <div class="donut-svg" id="chart-status"></div>
            <div class="legend">
              ${statusItems.map(it => `
                <div class="legend-item">
                  <span class="legend-dot" style="background:${it.color}"></span>
                  <span>${esc(it.label)}</span>
                  <em>${it.value}</em>
                </div>`).join('')}
            </div>
          </div>
        </div>

        <div class="card col-6">
          <div class="card-head">
            <div class="card-title">品类采购金额</div>
            <div class="card-sub">近 90 天 · 按金额从高到低</div>
          </div>
          ${hbar(cats.map(c => ({
            label: c.name,
            value: Math.round((c.value / (catMax || 1)) * 100),
            text: Math.round(c.value / 10000) + ' 万',
            color: D.CATEGORY_COLOR[c.name] || '#8a94a6'
          })))}
        </div>

        <div class="card col-6">
          <div class="card-head">
            <div class="card-title">供应商准时交付率</div>
            <div class="card-sub">Top 8 · 按准时率</div>
          </div>
          ${hbar(suppliers.slice().sort((a, b) => b.onTime - a.onTime).slice(0, 8).map(s => ({
            label: s.name,
            value: s.onTime,
            text: s.onTime + '%',
            color: rateColor(s.onTime)
          })))}
        </div>

        <div class="card col-7">
          <div class="card-head">
            <div class="card-title">${buyer ? '我的逾期订单' : '逾期未交付订单'}</div>
            <div class="card-sub">共 ${late.length} 单 · 按逾期天数排序</div>
          </div>
          ${listItems(
            late.slice(0, 5).map(o => listItem(
              `${o.po} · ${materialOf(o.sku).name}`,
              `${o.supplier} · ${orderProjectLabel(o)} · 采购员 ${o.buyer || '—'}`,
              `逾期 ${lateDays(o)} 天`,
              yuan(amountOf(o)),
              true
            )),
            '暂无逾期订单'
          )}
        </div>

        <div class="card col-5">
          <div class="card-head">
            <div class="card-title">近 30 天到货计划</div>
            <div class="card-sub">${etas.length} 单待入库</div>
          </div>
          ${listItems(
            etas.slice(0, 5).map(o => listItem(
              `${o.po} · ${materialOf(o.sku).name}`,
              `${o.supplier} · 预计 ${o.eta}`,
              `剩 ${diffDays(todayStr, o.eta)} 天`,
              yuan(amountOf(o))
            )),
            '近 30 天暂无到货计划'
          )}
        </div>
      </div>`;
  }

  function mountOverview() {
    const trend = trendData();
    const host = document.getElementById('chart-trend');
    if (host) {
      Charts.line(host, {
        labels: trend.labels,
        values: trend.values,
        height: 232,
        axisFormat: v => Math.round(v / 10000),
        tooltip: v => wanText(v)
      });
    }

    const donutHost = document.getElementById('chart-status');
    if (donutHost) {
      const scope = scopeOrders();
      const items = D.statuses
        .map(s => ({ label: s, value: scope.filter(o => o.status === s).length, color: STATUS_COLOR[s] }))
        .filter(it => it.value > 0);
      Charts.donut(donutHost, {
        items,
        size: 150,
        centerValue: scope.length,
        centerLabel: '订单'
      });
    }
  }

  /* ---------------- 采购订单 ---------------- */
  function filteredOrders() {
    const q = state.q.trim().toLowerCase();
    return scopeOrders().filter(o => {
      if (state.status === '延期') {
        if (!isLate(o)) return false;
      } else if (state.status !== '全部' && o.status !== state.status) {
        return false;
      }
      if (!q) return true;
      const m = materialOf(o.sku);
      return [o.po, o.sku, m.name, o.supplier, o.project, o.buyer].join(' ').toLowerCase().indexOf(q) >= 0;
    }).sort((a, b) => b.orderDate.localeCompare(a.orderDate));
  }

  function orderRows(list) {
    if (!list.length) return emptyRow(9, '没有符合条件的订单');
    const editable = perms().orderEdit;
    return list.map(o => {
      const m = materialOf(o.sku);
      const late = isLate(o);
      const prog = o.qty ? Math.min(100, ((Number(o.received) || 0) / o.qty) * 100) : 0;
      const tone = late ? 'danger' : prog >= 100 ? 'ok' : '';
      const st = receiptStats(o.po);
      const canReceive = perms().receiptEdit && o.status !== '审批中' && o.status !== '已关闭'
        && (Number(o.received) || 0) < (Number(o.qty) || 0);
      return `<tr>
        <td>
          <span class="mono">${esc(o.po)}</span>
          ${o.note ? `<div class="sub" title="${esc(o.note)}">${esc(o.note)}</div>` : ''}
        </td>
        <td>
          <div class="cell-name">
            <span>${esc(m.name)}</span>
            <span class="sub">${esc(o.sku)} · ${esc(orderProjectLabel(o))}</span>
          </div>
        </td>
        <td>${esc(o.supplier)}<div class="sub">采购员 ${esc(o.buyer || '—')}</div></td>
        <td class="num">
          <div>${o.qty} <span class="sub">/ 到 ${Number(o.received) || 0}</span></div>
          <div style="margin-top:4px">${bar(prog, tone)}</div>
        </td>
        <td class="num strong">${yuan(amountOf(o))}
          ${st.qty ? `<div class="sub">实收 ${yuan(st.amt)}${Math.abs(st.diff) >= 0.5 ? ` · <span class="${st.diff > 0 ? 't-red' : 't-ok'}">价差 ${signYuan(st.diff)}</span>` : ''}</div>` : ''}
        </td>
        <td>${esc(o.orderDate)}</td>
        <td>
          ${late ? `<span class="t-red">${esc(o.eta)}</span><div class="sub t-red">逾期 ${lateDays(o)} 天</div>` : esc(o.eta)}
        </td>
        <td>${orderBadge(o)}</td>
        <td class="num actions">${canReceive ? `<button class="link-btn" data-act="receive-order" data-id="${esc(o.po)}">验收</button>` : ''}
          ${editable ? `<button class="link-btn" data-act="edit-order" data-id="${esc(o.po)}">编辑</button>` : ''}
          ${!canReceive && !editable ? '<span class="muted">—</span>' : ''}</td>
      </tr>`;
    }).join('');
  }

  function orderSummary(list) {
    return `<div class="summary-line">
      <span>数据范围 <b>${isBuyer() ? '本人负责的订单' : '全部订单'}</b></span>
      <span>共 <b>${list.length}</b> 单</span>
      <span>金额 <b>${yuan(sum(list, amountOf))}</b></span>
      <span>延期 <b class="${list.filter(isLate).length ? 't-red' : ''}">${list.filter(isLate).length}</b> 单</span>
      <span>未交付 <b>${list.filter(isActive).length}</b> 单</span>
    </div>`;
  }

  function renderOrders() {
    const list = filteredOrders();
    const tabs = ['全部', '延期'].concat(D.statuses);
    return `
      <div class="toolbar">
        <div class="tabs">
          ${tabs.map(t => `<button class="tab ${state.status === t ? 'active' : ''}" data-status="${esc(t)}">${esc(t)}</button>`).join('')}
        </div>
        <div class="search">
          <svg viewBox="0 0 20 20"><circle cx="9" cy="9" r="5.5"/><path d="m13.4 13.4 3.1 3.1"/></svg>
          <input id="order-search" type="search" placeholder="搜索订单号 / 物料 / 供应商" value="${esc(state.q)}" />
        </div>
        ${perms().orderEdit ? '<button class="btn btn-primary" id="btn-new-order">＋ 录入订单</button>' : ''}
        <button class="btn" id="btn-export">导出 CSV</button>
      </div>

      <div class="card">
        <div id="order-summary">${orderSummary(list)}</div>
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>订单号</th>
                <th>物料 / 项目</th>
                <th>供应商</th>
                <th class="num">数量 / 到货</th>
                <th class="num">金额</th>
                <th>下单日期</th>
                <th>预计到货</th>
                <th>状态</th>
                <th class="num">操作</th>
              </tr>
            </thead>
            <tbody id="orders-body">${orderRows(list)}</tbody>
          </table>
        </div>
      </div>`;
  }

  function refreshOrderTable() {
    const list = filteredOrders();
    const body = document.getElementById('orders-body');
    const summary = document.getElementById('order-summary');
    if (body) body.innerHTML = orderRows(list);
    if (summary) summary.innerHTML = orderSummary(list);
  }

  /* ---------------- 供应商 ---------------- */
  function renderSuppliers() {
    const editable = perms().supplierEdit;
    const rows = suppliers.slice().sort((a, b) => {
      const pa = a.status === '暂停合作' ? 1 : 0;
      const pb = b.status === '暂停合作' ? 1 : 0;
      return pa - pb || b.amount - a.amount;
    }).map(s => {
      const single = singleSourceList().filter(m => m.supplier === s.name).length;
      const tone = s.level === 'A' ? 'b-green' : s.level === 'B' ? 'b-blue' : 'b-red';
      const paused = s.status === '暂停合作';
      return `<tr class="${paused ? 'row-muted' : ''}">
        <td>
          <div class="cell-name">
            <span class="strong">${esc(s.name)}</span>
            <span class="sub">${esc(s.region || '—')} · 标准交期 ${s.leadTime} 天</span>
          </div>
        </td>
        <td>${badge(s.category, 'b-gray')}</td>
        <td>${badge(s.level + ' 级', tone)}</td>
        <td>
          <div style="display:flex;align-items:center;gap:8px">
            ${bar(s.onTime, s.onTime >= 90 ? 'ok' : s.onTime >= 82 ? 'warn' : 'danger')}
            <span class="${s.onTime < 82 ? 't-red' : ''}">${s.onTime}%</span>
          </div>
        </td>
        <td class="num">${Number(s.quality).toFixed(1)}%</td>
        <td class="num strong">${s.amount} 万</td>
        <td>${single ? badge(single + ' 项', 'b-amber') : '<span class="muted">—</span>'}</td>
        <td>${paused ? badge('暂停合作', 'b-gray') : badge('合作中', 'b-green')}</td>
        <td class="num actions">${editable ? `
          <button class="link-btn" data-act="edit-supplier" data-id="${esc(s.name)}">编辑</button>
          <button class="link-btn" data-act="toggle-supplier" data-id="${esc(s.name)}">${paused ? '恢复' : '停用'}</button>
          <button class="link-btn danger" data-act="delete-supplier" data-id="${esc(s.name)}">删除</button>` : '<span class="muted">—</span>'}</td>
      </tr>`;
    }).join('');

    const aCount = suppliers.filter(s => s.level === 'A').length;
    const activeCount = suppliers.filter(s => s.status !== '暂停合作').length;
    const riskCount = supplierRiskList().length;

    return `
      <div class="stat-line">
        <div>供应商总数<b>${suppliers.length}</b></div>
        <div>合作中<b>${activeCount}</b></div>
        <div>A 级供应商<b>${aCount}</b></div>
        <div>高风险供应商<b class="${riskCount ? 't-red' : ''}">${riskCount}</b></div>
        <div>单一来源物料<b>${singleSourceList().length}</b></div>
      </div>
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">供应商台账</div>
            <div class="card-sub">按本年采购额排序 · 准时率低于 82% 视为高风险${editable ? ' · 可录入、停用或删除' : ' · 仅查看'}</div>
          </div>
          ${editable ? '<button class="btn btn-primary" id="btn-new-supplier">＋ 录入供应商</button>' : ''}
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>供应商</th>
                <th>主要品类</th>
                <th>评级</th>
                <th>准时交付率</th>
                <th class="num">来料合格率</th>
                <th class="num">本年采购额</th>
                <th>单一来源物料</th>
                <th>合作状态</th>
                <th class="num">操作</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>`;
  }

  /* ---------------- 物料库存 ---------------- */
  function renderInventory() {
    const view = ['safety', 'sources', 'issue', 'records', 'receipt'].indexOf(state.invView) >= 0 ? state.invView : 'ledger';
    const edit = perms().materialEdit;
    const pending = pendingReceipts().length;
    const bar = `<div class="toolbar">
      <div class="tabs">
        <button class="tab ${view === 'ledger' ? 'active' : ''}" data-iview="ledger">库存台账</button>
        <button class="tab ${view === 'safety' ? 'active' : ''}" data-iview="safety">安全库存测算</button>
        <button class="tab ${view === 'sources' ? 'active' : ''}" data-iview="sources">货源清单</button>
        <button class="tab ${view === 'issue' ? 'active' : ''}" data-iview="issue">已出库清单</button>
        <button class="tab ${view === 'records' ? 'active' : ''}" data-iview="records">收货记录</button>
        ${perms().receiptEdit ? `<button class="tab ${view === 'receipt' ? 'active' : ''}" data-iview="receipt">到货验收${pending ? `（${pending}）` : ''}</button>` : ''}
      </div>
      ${edit ? '<button class="btn" id="btn-new-material" style="margin-left:auto">＋ 录入物料</button>' : '<span class="field-hint" style="margin-left:auto">物料主数据与安全库存由供应链侧维护</span>'}
    </div>`;
    const body = view === 'safety' ? renderSafetyStock()
      : view === 'sources' ? renderSources()
        : view === 'issue' ? renderIssueLedger()
          : view === 'records' ? renderReceiptRecords()
            : view === 'receipt' ? renderReceipts() : renderInventoryLedger();
    return bar + body;
  }

  /* ---------------- 备货计划（需求计划 × 库存 × 已承诺需求） ---------------- */
  function renderSupply() {
    const rows = supplyRows();
    const urgent = rows.filter(r => r.late).length;
    const planTotal = rows.reduce((s, r) => s + r.planTotal, 0);
    const gapTotal = rows.reduce((s, r) => s + r.shortage, 0);
    const orderEdit = perms().orderEdit;

    const body = rows.map(r => {
      const m = r.m;
      const stateBadge = !r.orderBy ? badge('库存可覆盖', 'b-green')
        : r.late ? badge('应立即下单', 'b-red') : r.soon ? badge('30 天内下单', 'b-amber') : badge('可按计划', 'b-gray');
      const planLines = r.byMonth.map(x => `<div class="sub">${esc(monthLabel(x.month))} ${x.need || 0}</div>`).join('');
      const alloc = allocationsOf(m.sku);
      const committedCell = r.committed
        ? `<button class="link-btn" data-act="alloc-detail" data-id="${esc(m.sku)}">${r.committed}</button><div class="sub">${alloc.length} 个项目</div>`
        : '<span class="muted">—</span>';
      return `<tr>
        <td>
          <div class="cell-name">
            <span class="strong">${esc(m.name)}</span>
            <span class="sub">${esc(m.sku)} · ${esc(m.supplier)} · 交期 ${m.leadTime} 天</span>
          </div>
        </td>
        <td>${r.stock} <span class="sub">/ 在途 ${r.transit} · 安全 ${r.safety}</span></td>
        <td class="num">${committedCell}</td>
        <td>${planLines}</td>
        <td class="num"><b class="${r.base < 0 ? 't-red' : ''}">${r.base}</b></td>
        <td class="num"><b class="${r.shortage ? 't-red' : ''}">${r.shortage || '—'}</b></td>
        <td>${r.orderBy ? `<span class="${r.late ? 't-red' : r.soon ? 't-warn' : ''}">${esc(r.orderBy)}</span>` : '<span class="muted">—</span>'}<div class="sub">${stateBadge}</div></td>
        <td class="num">${r.shortage ? `${r.shortage} <span class="sub">${esc(m.unit || '件')}</span>` : '—'}</td>
        <td class="num actions">${orderEdit && r.shortage ? `<button class="link-btn" data-act="supply-draft" data-id="${esc(m.sku)}">生成订单草稿</button>` : '<span class="muted">—</span>'}</td>
      </tr>`;
    }).join('');

    return `
      <div class="stat-line">
        <div>有计划物料<b>${rows.length}</b></div>
        <div>未来 3 个月计划量<b>${nf.format(planTotal)}</b></div>
        <div>需立即下单<b class="${urgent ? 't-red' : ''}">${urgent}</b></div>
        <div>缺口合计<b class="${gapTotal ? 't-warn' : ''}">${nf.format(gapTotal)}</b></div>
      </div>
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">备货建议（未来 3 个月）</div>
            <div class="card-sub">净可用 = 库存 + 在途 − 已承诺需求 − 安全库存；建议下单日 = 首个缺口月份首日 − 交期 − ${SUPPLY_BUFFER} 天缓冲</div>
          </div>
          <a class="link-btn" href="#/demands" style="white-space:nowrap;flex:0 0 auto">到需求管理提报 →</a>
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>物料</th>
                <th>现有 / 在途 / 安全</th>
                <th class="num">已承诺需求</th>
                <th>未来 3 个月计划</th>
                <th class="num">净可用</th>
                <th class="num">缺口</th>
                <th>建议下单日</th>
                <th class="num">建议采购量</th>
                <th class="num">操作</th>
              </tr>
            </thead>
            <tbody>${body || emptyRow(9, '暂无需求计划，需求方提报后这里会自动算出缺口与建议下单日')}</tbody>
          </table>
        </div>
        <p class="field-note" style="margin:12px 0 0">已承诺需求 = 已审批 / 已转订单但尚未到货的数量；建议采购量已含补足安全库存的部分，相邻月份缺口可合并成一单，减少零星采购。</p>
      </div>`;
  }

  function renderInventoryLedger() {
    const shortages = shortageList();
    const risks = stockRiskList();
    const edit = perms().materialEdit;
    const canReplenish = perms().stockReplenish;
    const noSafety = materials.filter(m => !(Number(m.safety) > 0)).length;
    const stockValue = sum(materials, m => stockValueOf(m));
    /* 已出库总价与库存金额同口径：出库数量 × 该批结算价，点开可导出明细清单 */
    const issue = issueSummary();

    const rows = materials.slice().sort((a, b) => {
      const ra = coverage(a) - a.leadTime;
      const rb = coverage(b) - b.leadTime;
      return ra - rb;
    }).map(m => {
      const cov = coverage(m);
      const risky = cov < m.leadTime;
      const low = m.stock < m.safety;
      const tone = risky ? 'danger' : low ? 'warn' : 'ok';
      const stateBadge = risky ? badge('断料风险', 'b-red')
        : !(Number(m.safety) > 0) ? badge('待设安全库存', 'b-gray')
          : low ? badge('低于安全库存', 'b-amber')
            : badge('正常', 'b-green');
      const alloc = allocationsOf(m.sku);
      const allocQty = alloc.reduce((s, g) => s + g.qty, 0);
      const avail = Math.max(0, (Number(m.stock) || 0) - allocQty);
      const pendingInspect = pendingInspectRows(m.sku).length;
      /* 库存金额 = Σ(批次剩余 × 该批结算价)，点开可看到每一批的结价与剩余 */
      const lot = batchLots(m.sku);
      const lotCount = lot.lots.length + (lot.openingQty > 0 ? 1 : 0);
      const valueCell = `<div class="strong"><button class="link-btn" data-act="batch-detail" data-id="${esc(m.sku)}">${yuan(lot.totalValue)}</button></div>
        <div class="sub">均价 ${lot.totalQty ? yuan(lot.avgPrice) : '—'} · ${lotCount} 批</div>`;
      return `<tr>
        <td>
          <div class="cell-name">
            <span class="strong">${esc(m.name)}</span>
            <span class="sub">${esc(m.sku)} · ${esc(m.supplier)} · ${esc(m.location)}</span>
          </div>
        </td>
        <td>${badge(m.category, 'b-gray')}</td>
        <td>
          <div>${m.stock} <span class="sub">/ 安全 ${Number(m.safety) > 0 ? m.safety : '未设定'} ${esc(m.unit)}</span></div>
          <div style="margin-top:4px">${Number(m.safety) > 0 ? bar((m.stock / m.safety) * 100, tone) : '<span class="sub">设定后显示覆盖比例</span>'}</div>
        </td>
        <td class="num">${m.transit || '—'}</td>
        <td class="num">
          ${allocQty ? `<button class="link-btn" data-act="alloc-detail" data-id="${esc(m.sku)}">${allocQty}</button>
            <div class="sub">${alloc.length} 个项目占用</div>` : '<span class="muted">—</span>'}
          <div class="sub">可用 <b class="${avail < (Number(m.safety) || 0) ? 't-warn' : ''}">${avail}</b></div>
          ${pendingInspect ? `<div class="sub">另有 ${pendingInspect} 条待核验</div>` : ''}
        </td>
        <td><b class="${risky ? 't-red' : ''}">${cov} 天</b></td>
        <td class="num">${m.leadTime} 天</td>
        <td class="num">${valueCell}
          <div style="margin-top:4px"><button class="link-btn" data-act="price-trend" data-id="${esc(m.sku)}">价走势</button></div>
        </td>
        <td>${stateBadge}</td>
        <td class="num actions">
          <button class="link-btn" data-act="set-safety" data-id="${esc(m.sku)}">设定安全库存</button>
          ${canReplenish && (low || risky) ? `<button class="link-btn" data-act="replenish-material" data-id="${esc(m.sku)}">补货申请</button>` : ''}
          ${edit ? `<button class="link-btn" data-act="edit-material" data-id="${esc(m.sku)}">编辑</button>` : ''}
        </td>
      </tr>`;
    }).join('');

    return `
      <div class="stat-line">
        <div>物料种类<b>${materials.length}</b></div>
        <div>库存总价值<b>${yuan(stockValue)}</b></div>
        <div>已出库总价<b>${yuan(issue.amount)}</b></div>
        <div>低于安全库存<b class="${shortages.length ? 't-warn' : ''}">${shortages.length}</b></div>
        <div>断料风险<b class="${risks.length ? 't-red' : ''}">${risks.length}</b></div>
        <div>安全库存待设定<b class="${noSafety ? 't-warn' : ''}">${noSafety}</b></div>
        <div>单一来源<b>${singleSourceList().length}</b></div>
      </div>
      <div class="card">
        <div class="card-head">
          <div class="card-title">物料库存与覆盖天数</div>
          <div class="card-sub">库存是物料级公共池，不按项目归属；「项目占用」只列出已审批 / 已转订单但尚未到货的承诺量，可用 = 库存 − 占用；库存金额 = Σ(各批次剩余 × 该批结算价)，点金额看批次明细；已出库总价按出库批次结算价结转，明细见「已出库清单」页签</div>
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>物料</th>
                <th>类别</th>
                <th>库存 / 安全库存</th>
                <th class="num">在途</th>
                <th class="num">项目占用 / 可用</th>
                <th>可用覆盖</th>
                <th class="num">采购交期</th>
                <th class="num">库存金额 / 加权均价</th>
                <th>状态</th>
                <th class="num">操作</th>
              </tr>
            </thead>
            <tbody>${rows || emptyRow(10, '暂无物料，先录入库存物品')}</tbody>
          </table>
        </div>
      </div>`;
  }

  /* ---------------- 到货验收（收货批次） ---------------- */
  function pendingReceipts() {
    return orders.filter(o => o.status !== '审批中' && o.status !== '已关闭'
      && (Number(o.received) || 0) < (Number(o.qty) || 0))
      .sort((a, b) => String(a.eta || '9999-99-99').localeCompare(String(b.eta || '9999-99-99')));
  }

  /* 收货记录（批次台账）本月统计：本月验收批次与价差 */
  function receiptMonthStats() {
    const month = todayStr.slice(0, 7);
    const monthRows = receipts.filter(r => String(r.date || '').slice(0, 7) === month);
    const monthDiff = sum(monthRows.filter(countedReceipt), r => {
      const o = orderOfPo(r.po);
      const lock = o ? Number(o.price) || 0 : Number(r.price) || 0;
      return (Number(r.qty) || 0) * ((Number(r.price) || 0) - lock);
    });
    return { monthRows, monthDiff };
  }

  /* 到货验收：只处理待验收订单，收货记录已独立成页签 */
  function renderReceipts() {
    const pending = pendingReceipts();
    const can = perms().receiptEdit;
    const pendingQty = sum(pending, o => Math.max(0, (Number(o.qty) || 0) - (Number(o.received) || 0)));
    const lateN = pending.filter(o => o.eta && o.eta < todayStr).length;

    const pendingRows = pending.map(o => {
      const m = materialOf(o.sku);
      const remain = Math.max(0, (Number(o.qty) || 0) - (Number(o.received) || 0));
      const late = o.eta && o.eta < todayStr;
      return `<tr>
        <td><span class="mono">${esc(o.po)}</span><div class="sub">采购员 ${esc(o.buyer || '—')}</div></td>
        <td>
          <div class="cell-name">
            <span>${esc(m.name)}</span>
            <span class="sub">${esc(o.sku)} · ${esc(orderProjectLabel(o))}</span>
          </div>
        </td>
        <td>${esc(o.supplier)}</td>
        <td class="num">${o.qty} <span class="sub">/ 已收 ${Number(o.received) || 0} · 待收 <b>${remain}</b></span></td>
        <td class="num">${yuan(o.price)}</td>
        <td>${late ? `<span class="t-red">${esc(o.eta)}</span><div class="sub t-red">逾期 ${lateDays(o)} 天</div>` : esc(o.eta || '—')}</td>
        <td class="num">${can ? `<button class="link-btn" data-act="receive-order" data-id="${esc(o.po)}">验收</button>` : '<span class="muted">—</span>'}</td>
      </tr>`;
    }).join('');

    return `
      <div class="stat-line">
        <div>待验收订单<b class="${pending.length ? 't-warn' : ''}">${pending.length}</b></div>
        <div>待收数量<b>${pendingQty}</b></div>
        <div>逾期未到<b class="${lateN ? 't-red' : ''}">${lateN}</b></div>
      </div>
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">待验收订单</div>
            <div class="card-sub">已下单但未收满的订单；验收时登记本批数量与本批结算单价，不影响订单锁价。历史批次与签字凭证见「收货记录」页签</div>
          </div>
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>订单号</th>
                <th>物料 / 项目</th>
                <th>供应商</th>
                <th class="num">数量 / 到货</th>
                <th class="num">订单锁价</th>
                <th>预计到货</th>
                <th class="num">操作</th>
              </tr>
            </thead>
            <tbody>${pendingRows || emptyRow(7, '暂无待验收订单')}</tbody>
          </table>
        </div>
      </div>`;
  }

  /* 收货记录：按批次倒序，每个收货批次一张可打印签字的验收凭证 */
  function renderReceiptRecords() {
    const { monthRows, monthDiff } = receiptMonthStats();
    const noTech = receipts.filter(r => !r.techReceiver).length;
    const recRows = receipts.slice().sort((a, b) => (a.date === b.date
      ? String(b.id).localeCompare(String(a.id)) : (a.date < b.date ? 1 : -1)))
      .slice(0, 30).map(r => {
        const o = orderOfPo(r.po);
        const lock = o ? Number(o.price) || 0 : 0;
        const diff = ((Number(r.price) || 0) - lock) * (Number(r.qty) || 0);
        const tone = r.result === '不合格退换' ? 'b-red' : r.result === '让步接收' ? 'b-amber' : 'b-green';
        /* 本批剩余 = 入库量 − 已出库（历史出库未登记批次的已按先进先出匀扣） */
        const lot = countedReceipt(r) ? batchLots(r.sku).lots.filter(l => l.id === r.id)[0] : null;
        const issuedN = lot ? Math.max(0, (Number(r.qty) || 0) - lot.remain) : 0;
        const restSub = lot ? `<div class="sub">已出 ${issuedN} · 剩 <b>${lot.remain}</b></div>` : '';
        const trail = printTrail(r);
        return `<tr class="${countedReceipt(r) ? '' : 'row-muted'}">
          <td class="mono">${esc(r.id)}</td>
          <td>${esc(r.po)}<div class="sub">${esc(materialOf(r.sku).name)}</div></td>
          <td class="num">${r.qty}${restSub}</td>
          <td class="num">${yuan(r.price)}</td>
          <td class="num">${lock ? yuan(lock) : '—'}</td>
          <td class="num ${diff > 0.5 ? 't-red' : diff < -0.5 ? 't-ok' : ''}">${lock && Math.abs(diff) > 0.5 ? signYuan(diff) : '—'}</td>
          <td>${esc(r.date)}</td>
          <td>${esc(r.receiver || '—')}<div class="sub">仓库实物验收</div></td>
          <td>${r.techReceiver
            ? `${esc(r.techReceiver)}<div class="sub">${esc(r.techDept || '需求部门')} · 技术验收</div>`
            : '<span class="t-warn">未登记技术验收</span><div class="sub">历史批次，早于双人验收规则</div>'}</td>
          <td>${badge(r.result || '合格入库', tone)}${r.note ? `<div class="sub" title="${esc(r.note)}">${esc(r.note)}</div>` : ''}</td>
          <td class="actions"><button class="link-btn" data-act="print-receipt" data-id="${esc(r.id)}">打印验收单</button>${trail ? `<div class="sub">${esc(trail)}</div>` : ''}</td>
        </tr>`;
      }).join('');

    return `
      <div class="stat-line">
        <div>本月验收批次<b>${monthRows.length}</b></div>
        <div>本月价差<b class="${monthDiff > 0 ? 't-red' : monthDiff < 0 ? 't-ok' : ''}">${monthDiff ? signYuan(monthDiff) : '—'}</b></div>
        <div>累计收货批次<b>${receipts.length}</b></div>
        <div>未登记技术验收<b class="${noTech ? 't-warn' : ''}">${noTech}</b></div>
      </div>
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">收货记录</div>
            <div class="card-sub">最近 ${Math.min(30, receipts.length)} 条批次 · 验收至少两人（仓库实物验收 + 需求部门技术验收）· 价差 =（本批单价 − 订单锁价）× 本批数量；剩余 = 入库量 − 已出库</div>
          </div>
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>批次号</th>
                <th>订单 / 物料</th>
                <th class="num">本批数量</th>
                <th class="num">本批单价</th>
                <th class="num">订单锁价</th>
                <th class="num">价差</th>
                <th>验收日期</th>
                <th>验收人（仓库）</th>
                <th>技术验收 / 需求部门</th>
                <th>结论 / 说明</th>
                <th>凭证（签字归档）</th>
              </tr>
            </thead>
            <tbody>${recRows || emptyRow(11, '暂无收货记录')}</tbody>
          </table>
        </div>
        <p class="field-note" style="margin:12px 0 0">
          合格入库与让步接收计入到货数量、增加库存并冲减在途；不合格退换只留记录。订单金额始终按下单锁价计算，批次差价汇总为采购价差，用于对比同一物料不同时间的补货成本。库存按批次计价，出库时从选定批次结转成本。验收必须两人到场：仓库验实物与数量，需求部门技术验收人验规格与性能（技术不通过选「不合格退换」，有条件接收选「让步接收」）。每批可「打印验收单」生成带仓库 / 技术双人签字栏的 A4 凭证，签字后归档；打印时间与打印人记录在收货批次上。
        </p>
      </div>`;
  }

  function renderSafetyStock() {
    const edit = perms().materialEdit;
    const buffer = bufferOf();
    const items = materials.map(m => ({ m, s: safetySuggest(m) }))
      .sort((a, b) => ((b.s.suggest - (Number(b.m.safety) || 0)) - (a.s.suggest - (Number(a.m.safety) || 0))) || b.s.lead - a.s.lead);
    const up = items.filter(x => x.s.suggest > (Number(x.m.safety) || 0)).length;
    const down = items.filter(x => x.s.suggest < (Number(x.m.safety) || 0)).length;
    const flat = items.filter(x => x.s.suggest === (Number(x.m.safety) || 0)).length;
    const noData = items.filter(x => !(x.s.consume30 > 0)).length;

    const rows = items.map(({ m, s }) => {
      const unit = m.unit || '件';
      const has = Number(m.safety) > 0;
      const diff = s.suggest - (Number(m.safety) || 0);
      const diffBadge = !(s.consume30 > 0) ? badge('待补消耗量', 'b-gray')
        : diff > 0 ? badge('↑ +' + diff, 'b-amber')
          : diff < 0 ? badge('↓ ' + diff, 'b-blue')
            : badge('持平', 'b-gray');
      return `<tr>
        <td>
          <div class="cell-name">
            <span class="strong">${esc(m.name)}</span>
            <span class="sub">${esc(m.sku)} · ${esc(m.supplier || '未指定供应商')}</span>
          </div>
        </td>
        <td class="num">${s.consume30 || '—'} <span class="sub">${esc(unit)}</span></td>
        <td class="num">${s.consume30 > 0 ? s.daily.toFixed(2) : '—'} <span class="sub">${esc(unit)}/天</span></td>
        <td class="num">${s.lead} 天</td>
        <td>${has ? m.safety + ' ' + esc(unit) : '<span class="muted">未设定</span>'}
          <div class="sub">${m.safetyUpdated ? '上次设定 ' + esc(m.safetyUpdated) : '示例值 · 待复核'}</div>
        </td>
        <td>${s.suggest ? s.suggest + ' ' + esc(unit) : '—'} ${diffBadge}</td>
        <td class="num">${s.reorder || '—'}</td>
        <td class="num actions">
          <button class="link-btn" data-act="set-safety" data-id="${esc(m.sku)}">${has ? '调整' : '设定'}</button>
          ${edit ? `<button class="link-btn" data-act="edit-material" data-id="${esc(m.sku)}">编辑</button>` : ''}
        </td>
      </tr>`;
    }).join('');

    return `
      <div class="stat-line">
        <div>建议上调<b class="${up ? 't-warn' : ''}">${up}</b></div>
        <div>建议下调<b>${down}</b></div>
        <div>与现有一致<b>${flat}</b></div>
        <div>待补充消耗量<b class="${noData ? 't-warn' : ''}">${noData}</b></div>
      </div>
      <div class="toolbar" style="margin-top:-4px">
        <span class="field-hint">缓冲比例</span>
        <div class="tabs">${[30, 50, 70].map(b => `<button class="tab ${buffer === b ? 'active' : ''}" data-buffer="${b}">${b}%</button>`).join('')}</div>
        <span class="field-hint" style="margin-left:auto">建议安全库存 = 日均消耗 × 采购交期 × ${buffer}%</span>
      </div>
      <div class="card">
        <div class="card-head">
          <div class="card-title">安全库存测算</div>
          <div class="card-sub">日均 = 近 30 天消耗量 ÷ 30；建议补货点 = 日均 × 交期 + 安全库存</div>
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>物料</th>
                <th class="num">近 30 天消耗</th>
                <th class="num">日均消耗</th>
                <th class="num">采购交期</th>
                <th>当前安全库存</th>
                <th>建议安全库存</th>
                <th class="num">建议补货点</th>
                <th class="num">操作</th>
              </tr>
            </thead>
            <tbody>${rows || emptyRow(8, '暂无物料，先录入库存物品')}</tbody>
          </table>
        </div>
      </div>
      <p class="field-note" style="margin-top:12px">
        消耗量来自物料录入的「近 30 天消耗量」，改变缓冲比例时建议值会同步变化；设定后记录调整时间与原因，便于复核。
      </p>`;
  }

  /* 货源清单：一个物料可挂多个供应商，标「首选」的用于带出默认交期与协议价 */
  function renderSources() {
    const edit = perms().materialEdit;
    const multi = materials.filter(m => sourceCount(m.sku) > 1).length;
    const single = singleSourceList().length;
    const noSource = materials.filter(m => sourceCount(m.sku) === 0).length;

    const list = materials.slice().sort((a, b) =>
      sourceCount(a.sku) - sourceCount(b.sku) || String(a.sku).localeCompare(String(b.sku)));

    const rows = list.map(m => {
      const srcs = sourcesOf(m.sku);
      const matCell = `<td rowspan="${srcs.length || 1}" class="src-mat">
        <div class="cell-name">
          <span class="strong">${esc(m.name)}</span>
          <span class="sub">${esc(m.sku)} · ${esc(m.unit || '件')}${srcs.length > 1 ? ' · ' + srcs.length + ' 家货源' : ''}</span>
        </div>
      </td>`;

      if (!srcs.length) {
        return `<tr class="src-start">
          ${matCell}
          <td colspan="5"><span class="muted">尚未备案货源，录入订单时无法带出默认供应商</span></td>
          <td class="num actions">${edit ? `<button class="link-btn" data-act="add-source" data-id="${esc(m.sku)}">添加货源</button>` : '<span class="muted">—</span>'}</td>
        </tr>`;
      }

      const base = Number(srcs[0].price) || 0;
      return srcs.map((s, i) => {
        const price = Number(s.price) || 0;
        const diff = price - base;
        const diffText = i === 0 ? '<span class="muted">—</span>'
          : diff > 0 ? `<span class="t-warn">+${yuan(diff)}</span>`
            : diff < 0 ? `<span class="t-ok">-${yuan(Math.abs(diff))}</span>` : '<span class="muted">持平</span>';
        const acts = [];
        if (edit) {
          if (!s.prefer) acts.push(`<button class="link-btn" data-act="prefer-source" data-id="${esc(m.sku)}" data-sup="${esc(s.supplier)}">设为首选</button>`);
          acts.push(`<button class="link-btn" data-act="edit-source" data-id="${esc(m.sku)}" data-sup="${esc(s.supplier)}">编辑</button>`);
          acts.push(`<button class="link-btn danger" data-act="delete-source" data-id="${esc(m.sku)}" data-sup="${esc(s.supplier)}">删除</button>`);
        }
        return `<tr class="${i === 0 ? 'src-start' : ''}">
          ${i === 0 ? matCell : ''}
          <td>
            <div class="cell-name">
              <span>${esc(s.supplier)}</span>
              <span class="sub">供应商料号 ${esc(s.vendorSku || '—')}</span>
            </div>
          </td>
          <td>${s.prefer ? badge('首选', 'b-blue') : badge('备选', 'b-gray')}${srcs.length === 1 ? badge('唯一货源', 'b-red') : ''}</td>
          <td class="num">${Number(s.leadTime) || 0} 天</td>
          <td class="num">${yuan(price)}</td>
          <td class="num">${diffText}</td>
          <td class="num actions">${acts.length ? acts.join('') : '<span class="muted">—</span>'}</td>
        </tr>`;
      }).join('');
    }).join('');

    return `
      <div class="stat-line">
        <div>货源条目<b>${sources.length}</b></div>
        <div>多源物料<b class="t-ok">${multi}</b></div>
        <div>单一来源<b class="${single ? 't-warn' : ''}">${single}</b></div>
        <div>未备案货源<b class="${noSource ? 't-red' : ''}">${noSource}</b></div>
      </div>
      <div class="toolbar" style="margin-top:-4px">
        <span class="field-hint">同一个物料可挂多家供应商；首选货源决定订单默认供应商、交期与协议价</span>
        ${edit ? '<button class="btn" id="btn-new-source" style="margin-left:auto">＋ 添加货源</button>' : ''}
      </div>
      <div class="card">
        <div class="card-head">
          <div class="card-title">物料货源清单</div>
          <div class="card-sub">只有 1 家货源即为单一来源风险；换源前可对比协议价与交期</div>
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>物料</th>
                <th>供应商 / 料号</th>
                <th>定位</th>
                <th class="num">采购交期</th>
                <th class="num">协议价</th>
                <th class="num">较首选</th>
                <th class="num">操作</th>
              </tr>
            </thead>
            <tbody>${rows || emptyRow(7, '暂无物料，先到库存台账录入库存物品')}</tbody>
          </table>
        </div>
      </div>`;
  }

  /* ---------------- 风险预警 ---------------- */
  function renderRisks() {
    const late = lateOrders();

    /* 采购执行：只看本人负责的订单风险 */
    if (isBuyer()) {
      const scope = scopeOrders();
      const longLead = longLeadOrders();
      const mine = {};
      scope.forEach(o => { mine[o.supplier] = true; });
      const mySuppRisk = supplierRiskList().filter(s => mine[s.name]);
      const openList = scope.filter(isActive);

      return `
        <div class="kpi-grid">
          <div class="kpi">
            <div class="kpi-label">我的逾期订单</div>
            <div class="kpi-value ${late.length ? 't-red' : ''}">${late.length}<small>单</small></div>
            <div class="kpi-sub">合计 ${yuan(sum(late, amountOf))}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">我的长交期订单</div>
            <div class="kpi-value ${longLead.length ? 't-warn' : ''}">${longLead.length}<small>单</small></div>
            <div class="kpi-sub">交期 ≥ 60 天，需提前锁产能</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">我的供应商风险</div>
            <div class="kpi-value ${mySuppRisk.length ? 't-warn' : ''}">${mySuppRisk.length}<small>家</small></div>
            <div class="kpi-sub">C 级或准时率低于 82%</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">我的在途金额</div>
            <div class="kpi-value">¥${wanText(sum(openList, amountOf)).replace(' 万', '')}<small>万</small></div>
            <div class="kpi-sub">${openList.length} 单执行中</div>
          </div>
        </div>

        <div class="grid">
          <div class="card col-6">
            <div class="card-head">
              <div class="card-title">我的延期订单</div>
              <div class="card-sub">${late.length} 单</div>
            </div>
            ${listItems(late.map(o => listItem(
              `${o.po} · ${materialOf(o.sku).name}`,
              `${o.supplier} · 预计 ${o.eta}${o.note ? ' · ' + o.note : ''}`,
              `逾期 ${lateDays(o)} 天`,
              yuan(amountOf(o)),
              true
            )), '暂无逾期订单')}
          </div>
          <div class="card col-6">
            <div class="card-head">
              <div class="card-title">我的长交期在途订单</div>
              <div class="card-sub">${longLead.length} 单</div>
            </div>
            ${listItems(longLead.map(o => listItem(
              `${o.po} · ${materialOf(o.sku).name}`,
              `${o.supplier} · 预计 ${o.eta}`,
              `交期 ${materialOf(o.sku).leadTime} 天`,
              o.status
            )), '暂无长交期订单')}
          </div>
          <div class="card col-12">
            <div class="card-head">
              <div class="card-title">我的供应商风险</div>
              <div class="card-sub">${mySuppRisk.length} 家</div>
            </div>
            ${listItems(mySuppRisk.map(s => listItem(
              s.name,
              `${s.category} · 标准交期 ${s.leadTime} 天`,
              `准时 ${s.onTime}%`,
              `${s.level} 级 · 合格率 ${s.quality}%`,
              true
            )), '暂无高风险供应商')}
          </div>
        </div>`;
    }

    const risks = stockRiskList();
    const single = singleSourceList();
    const suppRisk = supplierRiskList();

    const lateHtml = listItems(late.map(o => listItem(
      `${o.po} · ${materialOf(o.sku).name}`,
      `${o.supplier} · 预计 ${o.eta}${o.note ? ' · ' + o.note : ''}`,
      `逾期 ${lateDays(o)} 天`,
      yuan(amountOf(o)),
      true
    )), '暂无逾期订单');

    const stockHtml = listItems(risks.map(m => listItem(
      `${m.name}`,
      `${m.sku} · ${m.supplier} · 交期 ${m.leadTime} 天`,
      `覆盖 ${coverage(m)} 天`,
      `在途 ${m.transit} ${m.unit}`,
      true
    )), '暂无断料风险');

    const suppHtml = listItems(suppRisk.map(s => listItem(
      s.name,
      `${s.category} · 标准交期 ${s.leadTime} 天`,
      `准时 ${s.onTime}%`,
      `${s.level} 级 · 合格率 ${s.quality}%`,
      true
    )), '暂无高风险供应商');

    const singleHtml = listItems(single.map(m => listItem(
      m.name,
      `${m.sku} · 唯一供应：${m.supplier}`,
      `交期 ${m.leadTime} 天`,
      `库存 ${m.stock} ${m.unit}`
    )), '暂无单一来源物料');

    return `
      <div class="kpi-grid">
        <div class="kpi">
          <div class="kpi-label">延期未交付</div>
          <div class="kpi-value ${late.length ? 't-red' : ''}">${late.length}<small>单</small></div>
          <div class="kpi-sub">合计 ${yuan(sum(late, amountOf))}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">断料风险物料</div>
          <div class="kpi-value ${risks.length ? 't-red' : ''}">${risks.length}<small>项</small></div>
          <div class="kpi-sub">可用覆盖低于采购交期</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">单一来源物料</div>
          <div class="kpi-value">${single.length}<small>项</small></div>
          <div class="kpi-sub">建议推进第二供应商导入</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">高风险供应商</div>
          <div class="kpi-value ${suppRisk.length ? 't-warn' : ''}">${suppRisk.length}<small>家</small></div>
          <div class="kpi-sub">C 级或准时率低于 82%</div>
        </div>
      </div>

      <div class="grid">
        <div class="card col-6">
          <div class="card-head">
            <div class="card-title">延期未交付订单</div>
            <div class="card-sub">${late.length} 单</div>
          </div>
          ${lateHtml}
        </div>
        <div class="card col-6">
          <div class="card-head">
            <div class="card-title">断料风险</div>
            <div class="card-sub">${risks.length} 项物料</div>
          </div>
          ${stockHtml}
        </div>
        <div class="card col-6">
          <div class="card-head">
            <div class="card-title">高风险供应商</div>
            <div class="card-sub">${suppRisk.length} 家</div>
          </div>
          ${suppHtml}
        </div>
        <div class="card col-6">
          <div class="card-head">
            <div class="card-title">单一来源物料</div>
            <div class="card-sub">${single.length} 项</div>
          </div>
          ${singleHtml}
        </div>
      </div>`;
  }

  /* ---------------- 数据管理 ---------------- */
  const CSV_COLS = ['订单号', '物料编码', '供应商', '数量', '已到货数量', '单价', '下单日期', '预计到货', '状态', '项目', '采购员', '备注'];

  function csvEscape(v) {
    const s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  function toCSV(list) {
    const lines = [CSV_COLS.join(',')];
    list.forEach(o => {
      lines.push([
        o.po, o.sku, o.supplier, o.qty, o.received, o.price, o.orderDate,
        o.eta, o.status, o.project, o.buyer, o.note
      ].map(csvEscape).join(','));
    });
    return '\ufeff' + lines.join('\r\n');
  }
  function download(name, content) {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else { quoted = false; }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        quoted = true;
      } else if (ch === ',') {
        row.push(field); field = '';
      } else if (ch === '\n') {
        row.push(field); rows.push(row); row = []; field = '';
      } else if (ch !== '\r') {
        field += ch;
      }
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim() !== ''));
  }

  function normalizeDate(v) {
    const s = String(v || '').trim();
    if (!s) return '';
    const p = s.replace(/[./]/g, '-').split('-');
    if (p.length < 3) return s;
    return `${p[0]}-${pad2(Number(p[1]))}-${pad2(Number(p[2]))}`;
  }

  function buildOrdersFromCSV(text) {
    const rows = parseCSV(text);
    if (!rows.length) throw new Error('文件内容为空');
    const header = rows[0].map(h => String(h).replace(/^\uFEFF/, '').trim());
    const col = name => header.indexOf(name);
    ['订单号', '物料编码', '供应商', '数量', '单价'].forEach(name => {
      if (col(name) < 0) throw new Error(`缺少必填列「${name}」`);
    });
    const list = [];
    rows.slice(1).forEach(r => {
      const get = name => {
        const i = col(name);
        return i >= 0 ? String(r[i] == null ? '' : r[i]).trim() : '';
      };
      if (!get('订单号')) return;
      const qty = Number(get('数量'));
      const price = Number(get('单价'));
      const status = get('状态');
      list.push({
        po: get('订单号'),
        sku: get('物料编码'),
        supplier: get('供应商'),
        qty: Number.isFinite(qty) ? qty : 0,
        received: Number(get('已到货数量')) || 0,
        price: Number.isFinite(price) ? price : 0,
        orderDate: normalizeDate(get('下单日期')),
        eta: normalizeDate(get('预计到货')),
        status: D.statuses.indexOf(status) >= 0 ? status : '已下单',
        project: get('项目'),
        buyer: get('采购员'),
        note: get('备注')
      });
    });
    if (!list.length) throw new Error('未解析到有效订单行');
    return list;
  }

  const PAGES = [['overview', '总览'], ['orders', '采购订单'], ['demands', '需求管理'], ['supply', '备货计划'], ['suppliers', '供应商'], ['inventory', '物料库存'], ['risks', '风险预警'], ['data', '数据管理'], ['settings', '系统设置']];

  function renderData() {
    return `
      <div class="grid">
        <div class="card col-7">
          <div class="card-head">
            <div class="card-title">导入采购订单</div>
            <div class="card-sub">CSV 格式 · 导入后覆盖当前订单数据</div>
          </div>
          <div class="upload-box">
            <strong>选择从采购平台导出的 CSV 文件</strong>
            <div>必填列：订单号、物料编码、供应商、数量、单价；其余列可缺省</div>
            <label class="btn btn-primary" for="csv-file">选择文件</label>
            <input type="file" id="csv-file" accept=".csv,text/csv" />
          </div>
          <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn" id="btn-template">下载模板</button>
            <button class="btn" id="btn-export">导出当前订单</button>
            <button class="btn" id="btn-new-order">录入订单</button>
            <button class="btn" id="btn-new-demand">录入采购需求</button>
            <button class="btn" id="btn-new-supplier">录入供应商</button>
            <button class="btn" id="btn-new-material">录入物料</button>
            <button class="btn btn-danger" id="btn-reset">重置为示例数据</button>
          </div>
          <p class="field-note" style="margin-top:14px">
            订单、需求、需求计划、供应商、物料均可在页面内录入与修改。用 <code>./serve.sh</code> 在内网启动时，数据写入服务器 data/store.json，需求方与采购看到同一份数据；接口不可用时自动退回本机浏览器存储。
            物料录入时填写「近 30 天消耗量」，即可在物料库存页测算并设定安全库存；一个物料可在「货源清单」里挂多家供应商。
          </p>
        </div>

        <div class="card col-5">
          <div class="card-head">
            <div class="card-title">当前数据</div>
            <div class="card-sub">${esc(state.source)}</div>
          </div>
          <div class="stat-line">
            <div>采购订单<b>${orders.length}</b></div>
            <div>领用需求<b>${demands.filter(d => kindOf(d) === '领用').length}</b></div>
            <div>采购申请<b>${demands.filter(d => kindOf(d) === '采购').length}</b></div>
            <div>需求计划<b>${plans.length}</b></div>
            <div>供应商<b>${suppliers.length}</b></div>
            <div>物料<b>${materials.length}</b></div>
            <div>货源<b>${sources.length}</b></div>
            <div>收货批次<b>${receipts.length}</b></div>
          </div>
          <div class="field-note">
            <p style="margin:0 0 8px">字段说明</p>
            <div><code>订单号</code> 唯一标识，如 PO-2026-1041</div>
            <div><code>物料编码</code> 需与物料主数据一致，未匹配时按“其他”品类统计</div>
            <div><code>数量 / 已到货数量</code> 用于计算到货进度</div>
            <div><code>近 30 天消耗量</code> 物料页录入，日均 = 消耗量 ÷ 30</div>
            <div><code>安全库存</code> 日均 × 交期 × 缓冲比例（默认 50%）建议后设定</div>
            <div><code>货源清单</code> 物料 × 供应商，一个物料可备案多家；首选决定默认供应商与交期</div>
            <div><code>单价</code> 含税单价（元），下单即锁价，不再允许直接修改</div>
            <div><code>本批结算价</code> 验收时登记，同一订单分批到货可按实际价格结算，差额记采购价差，订单锁价不变</div>
            <div><code>采购类型</code> ${D.purchaseTypes.join(' / ')}；补货由仓库按库存缺口发起，紧急采购需两级审核</div>
            <div><code>职责分离</code> 验收只由仓库执行且验收人不能是该单采购员；采购不改库存、不发起补货；补货需求不能由采购代录</div>
            <div><code>状态</code> ${D.statuses.join(' / ')}</div>
            <div><code>日期</code> 支持 2026-11-04 或 2026/11/4</div>
          </div>
        </div>

        <div class="card col-12">
          <div class="card-head">
            <div class="card-title">平台配置</div>
            <div class="card-sub">项目、账号与角色、权限矩阵的维护入口在「系统设置」</div>
          </div>
          <p class="field-note" style="margin:0 0 12px">
            本页只做数据层面的操作（导入、导出、重置）；人员与项目的维护、以及每个角色能做什么，请到系统设置。
          </p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <a class="btn btn-primary" href="#/settings">打开系统设置</a>
          </div>
        </div>
      </div>`;
  }

  /* ---------------- 系统设置（仅管理员） ----------------
   * 项目主数据、账号与角色、权限矩阵、平台状态；
   * 业务动作仍受 perms() 控制，这里只负责「谁能做什么」的配置展示与维护 */
  const SETTINGS_TABS = [['projects', '项目'], ['accounts', '账号与角色'], ['perms', '权限矩阵'], ['system', '系统状态']];
  const ROLE_KEYS = ['admin', 'scm', 'buyer', 'warehouse', 'requester'];

  function projectRefs(name) {
    const o = orders.filter(x => x.project === name).length;
    const d = demands.filter(x => x.project === name).length;
    const p = plans.filter(x => x.project === name).length;
    return { o, d, p, total: o + d + p };
  }

  /* 项目改名后同步已引用记录，避免台账里出现两个旧名字 */
  function renameProject(from, to) {
    let n = 0;
    const move = list => list.forEach(x => { if (x.project === from) { x.project = to; n++; } });
    move(orders); move(demands); move(plans);
    if (n) { persist(); persistDemands(); persistPlans(); }
    return n;
  }

  /* 账号改名后同步需求人 / 采购员字段，保留历史单据归属 */
  function renameUser(from, to) {
    let n = 0;
    orders.forEach(o => { if (o.buyer === from) { o.buyer = to; n++; } });
    demands.forEach(d => { if (d.requester === from) { d.requester = to; n++; } });
    plans.forEach(p => { if (p.requester === from) { p.requester = to; n++; } });
    if (n) { persist(); persistDemands(); persistPlans(); }
    return n;
  }

  function settingsProjects() {
    const rows = projects.slice().sort((a, b) => String(a.id).localeCompare(String(b.id))).map(p => {
      const refs = projectRefs(p.name);
      return `<tr>
        <td><span class="mono">${esc(p.id)}</span><div class="sub">${esc(p.createdAt || '—')}</div></td>
        <td><div class="cell-name"><span class="strong">${esc(p.name)}</span><span class="sub">${esc(p.note || '—')}</span></div></td>
        <td>${esc(p.owner || '—')}<div class="sub">${esc(p.dept || '—')}</div></td>
        <td>${badge(p.status || '进行中', p.status === '已结项' ? 'b-gray' : p.status === '已暂停' ? 'b-amber' : 'b-green')}</td>
        <td class="num">${refs.d} / ${refs.o} / ${refs.p}</td>
        <td class="num actions">
          <button class="link-btn" data-act="edit-project" data-id="${esc(p.id)}">编辑</button>
          <button class="link-btn danger" data-act="delete-project" data-id="${esc(p.id)}">删除</button>
        </td>
      </tr>`;
    }).join('');

    return `
      <div class="table-wrap">
        <table class="tbl">
          <thead>
            <tr><th>项目编号</th><th>项目名称</th><th>负责人 / 部门</th><th>状态</th><th class="num">需求 / 订单 / 计划</th><th class="num">操作</th></tr>
          </thead>
          <tbody>${rows || emptyRow(6, '暂无项目，点右上角「新增项目」建一个')}</tbody>
        </table>
      </div>
      <p class="field-note" style="margin-top:12px">
        项目是需求、采购订单与备货计划的归属维度；改名会同步更新已引用记录，仍被引用的项目不允许删除。
      </p>`;
  }

  function roleTone(role) {
    return role === 'admin' ? 'b-purple' : role === 'scm' ? 'b-green' : role === 'buyer' ? 'b-blue' : role === 'warehouse' ? 'b-teal' : 'b-gray';
  }

  function settingsAccounts() {
    const rows = users.map(u => {
      const meta = D.ROLES[u.role] || { label: u.role };
      const disabled = u.active === false;
      const self = u.id === currentUser().id;
      return `<tr class="${disabled ? 'row-muted' : ''}">
        <td><div class="cell-name"><span class="strong">${esc(u.name)}</span><span class="sub">${esc(u.title || '—')}</span></div></td>
        <td><span class="mono">${esc(u.id)}</span></td>
        <td>${esc(userDept(u) || '—')}</td>
        <td>${badge(meta.label, roleTone(u.role))}</td>
        <td>${disabled ? badge('已停用', 'b-gray') : badge('启用', 'b-green')}</td>
        <td class="num actions">
          <button class="link-btn" data-act="edit-user" data-id="${esc(u.id)}">编辑</button>
          ${self ? '<span class="muted">当前账号</span>'
            : `<button class="link-btn ${disabled ? '' : 'danger'}" data-act="toggle-user" data-id="${esc(u.id)}">${disabled ? '启用' : '停用'}</button>`}
        </td>
      </tr>`;
    }).join('');

    return `
      <div class="table-wrap">
        <table class="tbl">
          <thead>
            <tr><th>姓名 / 职务</th><th>登录账号</th><th>部门</th><th>角色</th><th>状态</th><th class="num">操作</th></tr>
          </thead>
          <tbody>${rows || emptyRow(6, '暂无账号')}</tbody>
        </table>
      </div>
      <div class="role-legend">
        ${ROLE_KEYS.map(k => `<div><b>${esc(D.ROLES[k].label)}</b><span>${esc(D.ROLES[k].desc)}</span></div>`).join('')}
      </div>
      <p class="field-note" style="margin-top:12px">
        停用账号后该人不在此切换列表中，但历史领用、订单与计划仍保留其姓名；账号改名会同步更新需求人与采购员字段。
      </p>`;
  }

  function settingsPerms() {
    const pageRows = ROLE_KEYS.map(key => {
      const r = D.ROLES[key];
      return `<tr>
        <td><strong>${esc(r.label)}</strong>${currentUser().role === key ? ' ' + badge('当前', 'b-blue') : ''}</td>
        <td class="sub">${esc(r.desc)}</td>
        ${PAGES.map(p => `<td>${r.pages.indexOf(p[0]) >= 0 ? '<span class="perm-yes">✓</span>' : '<span class="perm-no">—</span>'}</td>`).join('')}
      </tr>`;
    }).join('');

    const capRows = D.PERMISSION_GROUPS.map(g => `<tr class="perm-group"><td colspan="${ROLE_KEYS.length + 1}">${esc(g.group)}</td></tr>`
      + g.rows.map(([key, label]) => `<tr>
          <td>${esc(label)}</td>
          ${ROLE_KEYS.map(role => {
            const v = (D.ROLE_PERMS[role] || {})[key];
            return `<td>${v === 'all' ? '<span class="perm-yes">✓ 全部</span>' : v === 'own' ? '<span class="perm-yes">仅本人</span>' : '<span class="perm-no">—</span>'}</td>`;
          }).join('')}
        </tr>`).join('')).join('');

    return `
      <div class="card-title" style="margin-bottom:8px">可访问页面</div>
      <div class="table-wrap">
        <table class="tbl perm-table">
          <thead><tr><th>角色</th><th>职责说明</th>${PAGES.map(p => `<th>${esc(p[1])}</th>`).join('')}</tr></thead>
          <tbody>${pageRows}</tbody>
        </table>
      </div>
      <div class="card-title" style="margin:18px 0 8px">可执行操作</div>
      <div class="table-wrap">
        <table class="tbl perm-table">
          <thead><tr><th>操作能力</th>${ROLE_KEYS.map(k => `<th>${esc(D.ROLES[k].label)}</th>`).join('')}</tr></thead>
          <tbody>${capRows}</tbody>
        </table>
      </div>
      <p class="field-note" style="margin-top:12px">
        「仅本人」指数据范围受限于自己：采购只看本人负责的订单，需求方只看本人领用与计划。矩阵在 data.js 的 ROLE_PERMS 中维护。
        <br />职责隔离：验收只由仓库执行且验收人不能是该单采购员；补货需求只能由仓库按库存缺口发起（采购 / 供应链不自造补货）；审批人不能是该单需求人；紧急采购需供应链初审 + 管理员终审复核。
      </p>`;
  }

  function settingsSystem() {
    const counts = [
      ['采购订单', orders.length], ['领用需求', demands.filter(d => kindOf(d) === '领用').length],
      ['采购申请', demands.filter(d => kindOf(d) === '采购').length], ['需求计划', plans.length],
      ['供应商', suppliers.length], ['物料', materials.length], ['货源', sources.length],
      ['项目', projects.length], ['账号', users.length], ['收货批次', receipts.length]
    ];
    return `
      <div class="stat-line">
        ${counts.map(([label, n]) => `<div>${esc(label)}<b>${n}</b></div>`).join('')}
      </div>
      <div class="table-wrap" style="margin-top:14px">
        <table class="tbl">
          <thead><tr><th>运行参数</th><th>当前值</th></tr></thead>
          <tbody>
            <tr><td>数据来源</td><td>${esc(state.source)}</td></tr>
            <tr><td>数据更新</td><td>${esc(state.updated || todayStr)}</td></tr>
            <tr><td>共享存储</td><td><span class="mono">data/store.json</span><span class="sub">（serve.py 提供 /api/state 与增量写入，接口不可用时退回浏览器本地存储）</span></td></tr>
            <tr><td>当前身份</td><td>${esc(currentUser().name)} · ${esc(roleMeta().label)}</td></tr>
            <tr><td>页面版本</td><td><span class="mono">2026-11-26</span></td></tr>
          </tbody>
        </table>
      </div>
      <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">
        <a class="btn btn-primary" href="#/data">数据管理（导入 / 导出 / 重置）</a>
        <button class="btn" id="btn-export-all">导出全部数据（JSON）</button>
      </div>
      <p class="field-note" style="margin-top:12px">
        删除数据、导入 CSV、重置示例都在数据管理页；项目与账号的增删改在本页完成，改动会同步写入共享库。
      </p>`;
  }

  function renderSettings() {
    const tab = state.settingsTab || 'projects';
    const meta = {
      projects: { title: '项目主数据', sub: '维护在研项目，需求 / 订单 / 计划按项目归集', action: '<button class="btn btn-primary" id="btn-new-project">＋ 新增项目</button>' },
      accounts: { title: '账号与角色', sub: '给每个人分配角色，决定其可见页面与可执行操作', action: '<button class="btn btn-primary" id="btn-new-user">＋ 新增账号</button>' },
      perms: { title: '权限矩阵', sub: '页面可见范围 + 操作能力，按五个角色对照', action: '' },
      system: { title: '系统状态', sub: '数据量、共享存储与平台版本', action: '' }
    }[tab] || { title: '系统设置', sub: '', action: '' };
    const body = tab === 'accounts' ? settingsAccounts() : tab === 'perms' ? settingsPerms() : tab === 'system' ? settingsSystem() : settingsProjects();
    const roleCount = users.reduce((acc, u) => { acc[u.role] = (acc[u.role] || 0) + 1; return acc; }, {});

    return `
      <div class="toolbar">
        <div class="tabs">
          ${SETTINGS_TABS.map(([key, label]) => `<button class="tab ${tab === key ? 'active' : ''}" data-stab="${key}">${label}</button>`).join('')}
        </div>
        <span class="sub" style="margin-left:auto">${ROLE_KEYS.map(k => `${esc(D.ROLES[k].label)} ${roleCount[k] || 0}`).join(' · ')}</span>
      </div>
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">${esc(meta.title)}</div>
            <div class="card-sub">${esc(meta.sub)}</div>
          </div>
          ${meta.action}
        </div>
        ${body}
      </div>`;
  }

  /* ---------------- 项目 / 账号录入弹窗 ---------------- */
  function nextProjectId() {
    const nums = projects.map(p => Number(String(p.id).split('-').pop())).filter(n => Number.isFinite(n));
    const next = (nums.length ? Math.max.apply(null, nums) : 0) + 1;
    return 'PJ-' + ('00' + next).slice(-3);
  }

  function openProjectForm(project) {
    const isNew = !project;
    const base = project || { id: nextProjectId(), name: '', owner: '', dept: '', status: '进行中', note: '' };
    openModal({
      title: isNew ? '新增项目' : '编辑项目 · ' + base.id,
      sub: isNew ? '项目建好后，需求、采购订单与备货计划都能选到它' : '改名会同步更新已引用该项目的需求 / 订单 / 计划',
      submitText: isNew ? '创建项目' : '保存',
      body: `<div class="form-grid">
        ${field('项目编号', inputHtml('id', base.id, { readonly: true }), isNew ? '按序自动生成' : '编号不可修改')}
        ${field('项目名称', inputHtml('name', base.name, { placeholder: '如 H2 人形机器人' }))}
        ${field('负责人', inputHtml('owner', base.owner, { placeholder: '如 赵敏' }))}
        ${field('归属部门', inputHtml('dept', base.dept, { placeholder: '如 机器人研发部' }))}
        ${field('项目状态', selectHtml('status', D.projectStatuses, base.status))}
        ${field('备注', inputHtml('note', base.note, { placeholder: '选填' }), '', 'wide')}
      </div>`,
      onSubmit(fd) {
        const name = fv(fd, 'name');
        if (!name) return '请填写项目名称';
        if (projects.some(x => x.name === name && x.id !== base.id)) return '项目名称已存在';
        const patch = { name, owner: fv(fd, 'owner'), dept: fv(fd, 'dept'), status: fv(fd, 'status'), note: fv(fd, 'note') };
        const target = projects.filter(x => x.id === base.id)[0];
        if (!target) {
          projects.unshift(Object.assign({ id: base.id, createdAt: todayStr }, patch));
          persistProjects();
          render();
          toast('已创建项目 ' + base.id + ' · ' + name);
          return '';
        }
        const oldName = target.name;
        Object.assign(target, patch);
        persistProjects();
        const moved = oldName !== name ? renameProject(oldName, name) : 0;
        render();
        toast(moved ? `项目已改名，并同步更新 ${moved} 条引用` : '项目已保存');
        return '';
      }
    });
  }

  function nextUserId() {
    let id;
    do { id = 'u-' + Math.random().toString(36).slice(2, 6); } while (users.some(u => u.id === id));
    return id;
  }

  function openUserForm(user) {
    const isNew = !user;
    const base = user || { id: nextUserId(), name: '', role: 'requester', title: '', dept: '', active: true };
    const roleOptions = ROLE_KEYS.map(k => ({ value: k, text: D.ROLES[k].label + ' · ' + D.ROLES[k].desc }));
    openModal({
      title: isNew ? '新增账号' : '编辑账号 · ' + base.name,
      sub: isNew ? '账号建好后可被指派需求人 / 采购员，并出现在右上角切换列表' : '改名会同步更新需求人 / 采购员字段；角色决定可见页面与可执行操作',
      submitText: isNew ? '创建账号' : '保存',
      body: `<div class="form-grid">
        ${field('姓名', inputHtml('name', base.name, { placeholder: '如 吴迪' }))}
        ${field('登录账号', inputHtml('id', base.id, { readonly: true }), '系统自动生成')}
        ${field('部门', inputHtml('dept', base.dept || userDept(base), { placeholder: '如 采购部' }))}
        ${field('角色', selectHtml('role', roleOptions, base.role), '页面可见范围与操作能力由角色决定')}
        ${field('职务说明', inputHtml('title', base.title, { placeholder: '如 采购执行' }), '显示在账号列表与切换列表，选填')}
        ${field('账号状态', selectHtml('active', [{ value: '1', text: '启用' }, { value: '0', text: '停用' }], base.active === false ? '0' : '1'))}
      </div>`,
      onSubmit(fd) {
        const name = fv(fd, 'name');
        if (!name) return '请填写姓名';
        if (users.some(x => x.name === name && x.id !== base.id)) return '姓名已存在，请加区分（如 吴迪-采购）';
        const role = fv(fd, 'role');
        if (!D.ROLES[role]) return '请选择角色';
        const isSelf = !isNew && base.id === currentUser().id;
        if (isSelf && role !== base.role) return '不能修改当前登录账号的角色，请用其他管理员账号调整';
        if (isSelf && fv(fd, 'active') === '0') return '不能停用当前登录账号';
        const patch = {
          name, role, dept: fv(fd, 'dept'), title: fv(fd, 'title'),
          active: fv(fd, 'active') !== '0'
        };
        const target = users.filter(x => x.id === base.id)[0];
        if (!target) {
          users.push(Object.assign({ id: base.id }, patch));
          persistUsers();
          render();
          toast('已创建账号 ' + name + ' · ' + D.ROLES[role].label);
          return '';
        }
        const oldName = target.name;
        Object.assign(target, patch);
        persistUsers();
        const moved = oldName !== name ? renameUser(oldName, name) : 0;
        render();
        toast(moved ? `账号已保存，并同步更新 ${moved} 条单据归属` : '账号已保存');
        return '';
      }
    });
  }

  /* ---------------- 需求管理（录入 + 台账） ---------------- */
  /* 台账先按需求类型分组（领用 / 采购申请），再按该类型的状态筛选 */
  const DEMAND_KINDS = [['', '全部需求'], ['领用', '领用需求'], ['采购', '采购申请']];
  const DEMAND_RANK = { '待核验': 0, '待审批': 0, '待采购': 1, '已打回': 2, '待复核': 3, '已审批': 4, '已转订单': 5, '已出库': 6, '已拒绝': 7, '已关闭': 8 };
  /* 采购需求四类：颜色用于台账与审批弹窗的视觉区分，紧急采购走两级审核 */
  const PURCHASE_TYPE_TONE = { '补货采购': 'b-teal', '零星采购': 'b-gray', '集中采购': 'b-blue', '紧急采购': 'b-red' };
  const purchaseTypeOf = d => (kindOf(d) === '采购'
    ? (D.purchaseTypes.indexOf(d.purchaseType) >= 0 ? d.purchaseType : '零星采购')
    : '');
  const isEmergency = d => purchaseTypeOf(d) === '紧急采购';

  function filteredDemands() {
    const q = state.demandQ.trim().toLowerCase();
    const kind = demandKind();
    return scopeDemands()
      .filter(d => !kind || kindOf(d) === kind)
      .filter(d => state.demandStatus === '全部' || d.status === state.demandStatus)
      .filter(d => state.purchaseType === '全部' || purchaseTypeOf(d) === state.purchaseType)
      .filter(d => !q || [d.id, d.requester, d.dept, d.project, d.po, d.sku, d.initiatedBy, materialOf(d.sku).name]
        .some(v => String(v || '').toLowerCase().indexOf(q) >= 0))
      .slice()
      .sort((a, b) => rankOf(a.status) - rankOf(b.status) || String(a.needBy).localeCompare(String(b.needBy)));
  }
  const rankOf = status => (DEMAND_RANK[status] != null ? DEMAND_RANK[status] : 9);

  function demandRows(list, showOps) {
    if (!list.length) return emptyRow(showOps ? 9 : 8, '暂无符合条件的需求，点右上角「提交领用」发起一条');
    const P = perms();
    /* 批次内只在首行显示「整批审批」，避免同批多行重复入口 */
    const firstOfGroup = {};
    const pendingGroup = {};
    list.forEach(d => {
      if (!d.group) return;
      if (!firstOfGroup[d.group]) firstOfGroup[d.group] = d.id;
      /* 紧急采购需逐单看事由，不进整批审批 */
      if (d.status === '待审批' && !isEmergency(d)) pendingGroup[d.group] = 1;
    });
    return list.map(d => {
      const kind = kindOf(d);
      const pType = purchaseTypeOf(d);
      const late = demandLate(d);
      const m = materialOf(d.sku);
      const p = demandProgress(d);
      const isSelf = currentUser().role === 'requester';
      const acts = [];
      if (kind === '领用') {
        /* 领用单不进采购审批：先由仓库核验库存，缺料时系统自动开采购申请 */
        if (P.demandInspect && d.status === '待核验') {
          acts.push(`<button class="link-btn" data-act="inspect-demand" data-id="${esc(d.id)}">库存核验</button>`);
          acts.push(`<button class="link-btn" data-act="return-requisition" data-id="${esc(d.id)}">打回 / 拒绝</button>`);
        }
      } else {
        /* 审批不再直接通过：打开审批弹窗，可选通过 / 打回修改 / 拒绝
         * 紧急采购初审通过后进入「待复核」，需管理员终审；整批审批不适用于紧急单 */
        if (P.demandApprove && d.status === '待审批') acts.push(`<button class="link-btn" data-act="review-demand" data-id="${esc(d.id)}">${isEmergency(d) ? '初审' : '审批'}</button>`);
        if (P.emergencyApprove && d.status === '待复核') acts.push(`<button class="link-btn" data-act="review-emergency" data-id="${esc(d.id)}">复核</button>`);
        if (P.demandApprove && d.group && firstOfGroup[d.group] === d.id && pendingGroup[d.group]) acts.push(`<button class="link-btn" data-act="review-batch" data-id="${esc(d.group)}">整批审批</button>`);
        if (P.orderEdit && d.status === '已审批') acts.push(`<button class="link-btn" data-act="convert-demand" data-id="${esc(d.id)}">转订单</button>`);
        if (P.demandApprove && (d.status === '已审批' || d.status === '已打回')) acts.push(`<button class="link-btn" data-act="close-demand" data-id="${esc(d.id)}">关闭</button>`);
      }
      if (canEditDemand(d)) {
        const editLabel = isSelf ? (d.status === '已打回' ? '修改并重提' : '修改') : '编辑';
        acts.push(`<button class="link-btn" data-act="edit-demand" data-id="${esc(d.id)}">${editLabel}</button>`);
      }
      /* 需求方可撤回自己尚未被受理（或被退回）的需求；仓库可撤回自己刚发起的补货申请 */
      const me = currentUser();
      const canWithdraw = (isSelf && canEditDemand(d))
        || (me.role === 'warehouse' && kind === '采购' && d.initiatedBy === me.name && d.status === '待审批');
      const hasChild = !!(d.purchaseDemandId && demands.some(x => x.id === d.purchaseDemandId));
      if (P.demandDelete && !d.po && !hasChild) acts.push(`<button class="link-btn danger" data-act="delete-demand" data-id="${esc(d.id)}">删除</button>`);
      else if (canWithdraw) acts.push(`<button class="link-btn danger" data-act="delete-demand" data-id="${esc(d.id)}">撤回</button>`);
      const reviewSub = d.reviewNote
        ? `<div class="sub review-note" title="${esc((d.reviewer || '审批') + ' · ' + (d.reviewedAt || '') + (d.reviewDecision ? ' · ' + d.reviewDecision : '') + '：' + d.reviewNote)}">${esc(d.reviewer || '审批')}${d.reviewDecision ? ' · ' + esc(d.reviewDecision) : ''}：${esc(clipText(d.reviewNote, 12))}</div>`
        : '';
      const issueSub = kind === '领用' && d.issuedQty != null
        ? `<div class="sub">已领 ${d.issuedQty}${d.issueCost != null ? ' · 成本 ' + yuan(d.issueCost) : ''}${d.purchaseQty ? ' · 转采购 ' + d.purchaseQty : ''}</div>`
          + (d.issueCost != null && d.issuedQty
            ? `<div class="sub">出库均价 ${yuan(d.issueAvgPrice || (d.issueCost / d.issuedQty))}${d.issueBatches && d.issueBatches.length > 1 ? ' · ' + d.issueBatches.length + ' 个批次' : ''}</div>`
            : '')
        : '';
      /* 带订单的需求：显示本单最近一批的技术验收人（需求部门）*/ 
      const techRcv = d.po
        ? receipts.filter(r => r.po === d.po && countedReceipt(r) && r.techReceiver).slice(-1)[0]
        : null;
      const linkSub = kind === '领用' && d.purchaseDemandId
        ? `<div class="sub">采购申请 ${esc(d.purchaseDemandId)}</div>`
        : (kind === '采购' && d.sourceId ? `<div class="sub">来自领用 ${esc(d.sourceId)}</div>` : '');
      return `<tr>
        <td>
          <span class="mono">${esc(d.id)}</span> ${badge(kind === '领用' ? '领用' : '采购', kind === '领用' ? 'b-teal' : 'b-blue')}${pType ? ' ' + badge(pType, PURCHASE_TYPE_TONE[pType] || 'b-gray') : ''}
          <div class="sub">${d.group ? '批次 ' + esc(d.group) : (d.po ? '订单 ' + esc(d.po) : '提出 ' + esc(d.createdAt || '—'))}</div>
          ${linkSub}
        </td>
        <td>
          <div class="cell-name">
            <span>${esc(m.name)}</span>
            <span class="sub">${esc(d.sku)} · ${esc(projectLabelOf(d))}</span>
          </div>
        </td>
        <td>${esc(d.requester || '—')}<div class="sub">${esc(d.dept || '—')}</div>${kind === '采购' && d.initiatedBy && d.initiatedBy !== d.requester
          ? `<div class="sub">${esc(initiatorText(d))}</div>` : ''}</td>
        <td class="num">${d.qty} <span class="sub">${esc(m.unit || '件')}</span>${issueSub}</td>
        <td>${late ? `<span class="t-red">${esc(d.needBy)}</span><div class="sub t-red">已超期望日期</div>` : esc(d.needBy)}</td>
        <td>${p.eta ? esc(p.eta) : '<span class="muted">—</span>'}<div class="sub ${p.stage === '已延期' ? 't-red' : ''}">${esc(remainText(p))}</div>${techRcv ? `<div class="sub">技术验收 ${esc(techRcv.techReceiver)} · ${esc(techRcv.techDept || '需求部门')}</div>` : ''}</td>
        <td>${badge(d.priority || '中', PRIORITY_TONE[d.priority] || 'b-gray')}</td>
        <td>${badge(d.status, DEMAND_TONE[d.status] || 'b-gray')}${reviewSub}</td>
        ${showOps ? `<td class="num actions">${acts.length ? acts.join('') : '<span class="muted">—</span>'}</td>` : ''}
      </tr>`;
    }).join('');
  }

  /* 需求台账：类型分组 + 状态筛选 + 全文搜索 + 行内核验 / 审批 / 转单 / 关闭 / 删除
   * 领用单（LN）先由仓库核验库存，缺料才自动生成采购申请（PR），采购只受理 PR */
  function renderDemandTable() {
    const kind = demandKind();
    const scoped = scopeDemands();
    const all = scoped.filter(d => !kind || kindOf(d) === kind);
    const list = filteredDemands();
    const P = perms();
    const showOps = P.demandApprove || P.emergencyApprove || P.orderEdit || P.demandEdit || P.demandDelete || P.demandInspect || P.stockReplenish;
    const counts = {};
    D.demandStatuses.forEach(s => { counts[s] = all.filter(d => d.status === s).length; });
    const statusTabs = ['全部'].concat(kind ? demandStatusesOf(kind) : D.demandStatuses);
    const kindTabs = demandKindTabs();
    const kindCounts = {};
    DEMAND_KINDS.forEach(k => {
      kindCounts[k[0]] = k[0] ? scoped.filter(d => kindOf(d) === k[0]).length : scoped.length;
    });
    const subText = kind === '领用'
      ? '需求方提交领用 → 仓库核验库存 → 有货出库 / 缺料转采购申请'
      : kind === '采购'
        ? '补货 / 集中（仓库发起）/ 零星（需求方或采购提）/ 紧急（两级审核）→ 审批 → 转订单 → 关闭'
        : '领用需求（LN）先查库存，缺料部分转采购申请（PR），PR 再走审批与下单';
    /* 采购需求四类只对采购申请展示；领用单不分采购类型 */
    const typeChips = kind === '领用' ? '' : `<div class="toolbar sub">
        <div class="tabs">
          ${['全部'].concat(D.purchaseTypes).map(t => `<button class="tab ${state.purchaseType === t ? 'active' : ''}" data-ptype="${esc(t)}">${esc(t)} ${t === '全部' ? all.filter(d => kindOf(d) === '采购').length : all.filter(d => purchaseTypeOf(d) === t).length}</button>`).join('')}
        </div>
      </div>`;

    return `
      <div class="toolbar">
        <div class="tabs">
          ${kindTabs.map(k => `<button class="tab ${demandKind() === k[0] ? 'active' : ''}" data-dkind="${esc(k[0] || '全部')}">${esc(k[1])} ${kindCounts[k[0]]}</button>`).join('')}
        </div>
        <div class="search" style="margin-left:auto">
          <svg viewBox="0 0 20 20"><circle cx="9" cy="9" r="5.5"/><path d="m13.4 13.4 3.1 3.1"/></svg>
          <input id="demand-search" type="search" placeholder="搜索编号 / 物料 / 需求人 / 发起人 / 项目" value="${esc(state.demandQ)}" style="width:250px" />
        </div>
        ${P.demandEdit ? `<button class="btn" id="btn-new-demand-batch">${isRequester() ? '＋ 批量领用' : '＋ 物料表 / BOM'}</button>` : ''}
        ${P.stockReplenish && !P.demandEdit ? `<button class="btn btn-primary" id="btn-replenish">＋ 发起补货 / 集中采购</button>` : ''}
        ${isRequester() ? `<button class="btn" id="btn-new-purchase">＋ 采购申请</button>` : ''}
        ${P.demandEdit ? `<button class="btn btn-primary" id="btn-new-demand">${isRequester() ? '＋ 提交领用' : '＋ 录入采购需求'}</button>` : ''}
      </div>
      ${typeChips}
      <div class="toolbar sub">
        <div class="tabs">
          ${statusTabs.map(t => `<button class="tab ${state.demandStatus === t ? 'active' : ''}" data-dstatus="${esc(t)}">${esc(t)}${t === '全部' ? ' ' + all.length : ' ' + (counts[t] || 0)}</button>`).join('')}
        </div>
      </div>
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">需求台账</div>
            <div class="card-sub">共 <b id="demand-count">${list.length}</b> 条在册 · ${esc(subText)}</div>
          </div>
          <a class="link-btn" href="#/screen" style="white-space:nowrap;flex:0 0 auto">进度与风险到大屏查看 →</a>
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>需求编号</th>
                <th>物料 / 项目</th>
                <th>需求人</th>
                <th class="num">数量</th>
                <th>期望日期</th>
                <th>预计到货 / 剩余</th>
                <th>优先级</th>
                <th>状态</th>
                ${showOps ? '<th class="num">操作</th>' : ''}
              </tr>
            </thead>
            <tbody id="demand-tbody">${demandRows(list, showOps)}</tbody>
          </table>
        </div>
      </div>`;
  }

  /* 只刷新表格与计数，避免搜索时输入框失焦 */
  function refreshDemandTable() {
    const P = perms();
    const showOps = P.demandApprove || P.emergencyApprove || P.orderEdit || P.demandEdit || P.demandDelete || P.demandInspect || P.stockReplenish;
    const list = filteredDemands();
    const body = document.getElementById('demand-tbody');
    const count = document.getElementById('demand-count');
    if (body) body.innerHTML = demandRows(list, showOps);
    if (count) count.textContent = list.length;
  }

  function renderDemands() {
    const planView = state.demandView === 'plan';
    const tabs = `<div class="toolbar">
      <div class="tabs">
        <button class="tab ${planView ? '' : 'active'}" data-dview="ledger">${isRequester() ? '我的需求' : (isWarehouse() ? '领用核验与补货' : '需求台账')}</button>
        ${perms().planEdit ? `<button class="tab ${planView ? 'active' : ''}" data-dview="plan">需求计划</button>` : ''}
      </div>
      <span class="field-hint" style="margin-left:auto">${planView ? '计划用于采购提前备货，不等于下单' : (isRequester() ? '提交领用或零星 / 紧急采购 → 仓库核验库存 / 供应链审批' : (isWarehouse() ? '核验领用库存并出库；补货 / 集中采购由仓库按缺口与计划发起' : '领用先查库存，缺料转采购申请后再审批下单'))}</span>
    </div>`;
    return tabs + (planView ? renderPlanTable() : renderDemandTable());
  }

  /* 需求计划台账：需求方仅看本人提报，采购侧看全部 */
  function visiblePlans() {
    const me = currentUser();
    return plans
      .filter(p => me.role !== 'requester' || p.requester === me.name)
      .filter(p => state.planMonth === '全部' || p.month === state.planMonth)
      .slice()
      .sort((a, b) => String(a.month).localeCompare(String(b.month))
        || String(a.sku).localeCompare(String(b.sku))
        || String(a.requester).localeCompare(String(b.requester)));
  }

  function planMonthChips() {
    const set = {};
    monthList(3).forEach(m => { set[m] = 1; });
    plans.forEach(p => { if (p.month) set[p.month] = 1; });
    return Object.keys(set).sort();
  }

  function renderPlanTable() {
    const me = currentUser();
    const list = visiblePlans();
    const all = plans.filter(p => me.role !== 'requester' || p.requester === me.name);
    const nextMonth = monthList(3)[1];
    const monthTotals = {};
    list.forEach(p => { monthTotals[p.month] = (monthTotals[p.month] || 0) + (Number(p.qty) || 0); });
    const total = sum(list, p => Number(p.qty) || 0);
    const skuCount = Object.keys(list.reduce((o, p) => { o[p.sku] = 1; return o; }, {})).length;
    const whoCount = Object.keys(list.reduce((o, p) => { o[p.requester] = 1; return o; }, {})).length;
    const nextFilled = all.some(p => p.month === nextMonth);

    const rows = list.map(p => {
      const m = materialOf(p.sku);
      const acts = canEditPlan(p)
        ? `<button class="link-btn" data-act="edit-plan" data-id="${esc(p.id)}">${me.role === 'requester' ? '修改' : '编辑'}</button>` +
          `<button class="link-btn danger" data-act="delete-plan" data-id="${esc(p.id)}">${me.role === 'requester' ? '撤回' : '删除'}</button>`
        : '<span class="muted">—</span>';
      return `<tr>
        <td><strong>${esc(p.month)}</strong></td>
        <td>
          <div class="cell-name">
            <span>${esc(m.name)}</span>
            <span class="sub">${esc(p.sku)} · ${esc(p.project || '未分配项目')}</span>
          </div>
        </td>
        <td class="num">${p.qty} <span class="sub">${esc(m.unit || '件')}</span></td>
        <td>${esc(p.requester)}<div class="sub">${esc(p.dept || '—')}</div></td>
        <td>${esc(p.updatedAt || '—')}<div class="sub">${esc([p.group, p.note].filter(Boolean).join(' · '))}</div></td>
        <td class="num actions">${acts}</td>
      </tr>`;
    }).join('');

    return `
      <div class="toolbar">
        <div class="tabs">
          <button class="tab ${state.planMonth === '全部' ? 'active' : ''}" data-pmonth="全部">全部</button>
          ${planMonthChips().map(mo => `<button class="tab ${state.planMonth === mo ? 'active' : ''}" data-pmonth="${esc(mo)}">${esc(monthLabel(mo))}${monthTotals[mo] ? ' ' + monthTotals[mo] : ''}</button>`).join('')}
        </div>
      </div>
      <div class="stat-line">
        <div>计划条目<b>${list.length}</b></div>
        <div>计划总量<b>${nf.format(total)}</b></div>
        <div>覆盖物料<b>${skuCount}</b></div>
        <div>覆盖需求方<b>${whoCount}</b></div>
        <div>${esc(monthLabel(nextMonth))}已提报<b class="${nextFilled ? '' : 't-warn'}">${nextFilled ? '是' : '否'}</b></div>
      </div>
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">需求计划（滚动预测）</div>
            <div class="card-sub">按「物料 × 需求月份」提报，供采购测算缺口与建议下单日；计划不触发下单，要货请到需求台账提交需求单</div>
          </div>
          ${perms().planEdit ? `<div class="head-actions">
            <button class="btn" id="btn-new-plan-batch">＋ 物料表 / BOM</button>
            <button class="btn btn-primary" id="btn-new-plan">＋ 填报计划</button>
          </div>` : ''}
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>需求月份</th>
                <th>物料 / 项目</th>
                <th class="num">计划数量</th>
                <th>需求人</th>
                <th>更新 / 备注</th>
                <th class="num">操作</th>
              </tr>
            </thead>
            <tbody>${rows || emptyRow(6, '暂无计划，点右上角「填报计划」按物料和月份提报')}</tbody>
          </table>
        </div>
      </div>`;
  }

  /* ---------------- 录入弹窗 ---------------- */
  let modalSubmit = null;

  function modalRoot() {
    let el = document.getElementById('modal-root');
    if (!el) {
      el = document.createElement('div');
      el.id = 'modal-root';
      document.body.appendChild(el);
    }
    return el;
  }

  function closeModal() {
    modalRoot().innerHTML = '';
    modalSubmit = null;
  }

  function openModal(opts) {
    const root = modalRoot();
    root.innerHTML = `<div class="modal-mask">
      <div class="modal" role="dialog" aria-modal="true" style="max-width:${opts.width || 780}px">
        <div class="modal-head">
          <div>
            <h3>${esc(opts.title)}</h3>
            ${opts.sub ? `<p>${esc(opts.sub)}</p>` : ''}
          </div>
          <button type="button" class="modal-x" data-close aria-label="关闭">×</button>
        </div>
        <form id="modal-form" class="modal-body" novalidate>${opts.body}</form>
        <div class="modal-foot">
          <span class="modal-error" id="modal-error"></span>
          <button type="button" class="btn" data-close>取消</button>
          <button type="submit" form="modal-form" class="btn btn-primary">${esc(opts.submitText || '保存')}</button>
        </div>
      </div>
    </div>`;

    modalSubmit = opts.onSubmit;
    root.querySelectorAll('[data-close]').forEach(btn => btn.addEventListener('click', closeModal));
    root.querySelector('.modal-mask').addEventListener('mousedown', e => {
      if (e.target.classList.contains('modal-mask')) closeModal();
    });
    root.querySelector('#modal-form').addEventListener('submit', e => {
      e.preventDefault();
      const err = modalSubmit(new FormData(e.target), root);
      if (err) root.querySelector('#modal-error').textContent = err;
      else closeModal();
    });
    if (opts.mounted) opts.mounted(root);
    const first = root.querySelector('.modal-body input, .modal-body select, .modal-body textarea');
    if (first) first.focus();
  }

  function field(label, inner, hint, cls) {
    return `<label class="field ${cls || ''}"><span class="field-label">${esc(label)}</span>${inner}${hint ? `<span class="field-hint">${hint}</span>` : ''}</label>`;
  }
  function inputHtml(name, value, o) {
    const a = o || {};
    return `<input class="input" id="f-${name}" name="${name}" type="${a.type || 'text'}" value="${esc(value)}"` +
      (a.min != null ? ` min="${a.min}"` : '') +
      (a.max != null ? ` max="${a.max}"` : '') +
      (a.step ? ` step="${a.step}"` : '') +
      (a.readonly ? ' readonly' : '') +
      (a.placeholder ? ` placeholder="${esc(a.placeholder)}"` : '') + ' />';
  }
  function selectHtml(name, options, value) {
    return `<select class="input" id="f-${name}" name="${name}">${options.map(o => {
      const v = typeof o === 'string' ? o : o.value;
      const t = typeof o === 'string' ? o : o.text;
      return `<option value="${esc(v)}" ${String(v) === String(value == null ? '' : value) ? 'selected' : ''}>${esc(t)}</option>`;
    }).join('')}</select>`;
  }
  const fv = (fd, key) => String(fd.get(key) == null ? '' : fd.get(key)).trim();
  function fnum(fd, key, fallback) {
    const raw = fv(fd, key);
    const n = Number(raw);
    return raw !== '' && Number.isFinite(n) ? n : fallback;
  }
  function materialOptions() {
    return materials.map(m => ({ value: m.sku, text: `${m.name} · ${m.sku}` }));
  }
  function fillSelect(sel, options, value) {
    if (!sel) return;
    sel.innerHTML = options.map(o => `<option value="${esc(o.value)}">${esc(o.text)}</option>`).join('');
    if (value != null) sel.value = value;
  }
  function projectOptions() {
    return [{ value: '', text: '未分配项目' }].concat(projects.map(p => ({ value: p.name, text: p.name })));
  }
  function nextNo(prefix, list, key, start) {
    const nums = list.map(x => Number(String(x[key]).split('-').pop())).filter(n => Number.isFinite(n));
    return prefix + '-' + TODAY.getFullYear() + '-' + ((nums.length ? Math.max.apply(null, nums) : start) + 1);
  }

  /* ---------------- 批量录入：物料表 / BOM ---------------- */

  /* 批次号：一次提交的多行物料 / BOM 共用，形如 BT-2026-001 */
  function nextBatchNo(list) {
    const nums = list.map(x => Number(String(x.group || '').split('-').pop())).filter(n => Number.isFinite(n));
    const next = (nums.length ? Math.max.apply(null, nums) : 0) + 1;
    return 'BT-' + TODAY.getFullYear() + '-' + String(next).padStart(3, '0');
  }

  function skuOptionsHtml() {
    return materialOptions().map(o => `<option value="${esc(o.value)}">${esc(o.text)}</option>`).join('');
  }

  function lineRowHtml() {
    return `<div class="line-row">
        <select class="input" data-lf="sku">${skuOptionsHtml()}</select>
        <input class="input" data-lf="per" type="number" min="0" step="0.1" value="1" disabled />
        <input class="input" data-lf="qty" type="number" min="1" value="1" />
        <button type="button" class="line-del" data-lf="del" title="删除该行">×</button>
      </div>`;
  }

  function lineEditorHtml(count) {
    const n = Math.max(1, Number(count) || 3);
    return `<div class="line-editor" id="line-editor">
        <div class="line-row line-head">
          <span>物料</span><span>单机用量</span><span>数量</span>
          <button type="button" class="line-add" id="btn-add-line" title="增加一行">＋</button>
        </div>
        ${Array.from({ length: n }, lineRowHtml).join('')}
      </div>
      <div class="field-hint" id="line-hint" style="margin-top:8px"></div>`;
  }

  /* 行编辑器：物料表模式填数量；BOM 模式填单机用量，数量 = 台数 × 单机用量 */
  function mountLineEditor(root) {
    const box = root.querySelector('#line-editor');
    if (!box) return null;
    const addBtn = root.querySelector('#btn-add-line');
    const hint = root.querySelector('#line-hint');
    const build = root.querySelector('#f-build');
    const buildField = build ? build.closest('.field') : null;
    const modeBtns = Array.from(root.querySelectorAll('[data-bmode]'));
    let mode = 'list';

    const rows = () => Array.from(box.querySelectorAll('.line-row:not(.line-head)'));
    function recalc() {
      if (mode !== 'bom') return;
      const n = Math.max(1, Number(build && build.value) || 1);
      rows().forEach(r => {
        const per = Number(r.querySelector('[data-lf="per"]').value) || 0;
        r.querySelector('[data-lf="qty"]').value = String(Math.ceil(per * n));
      });
    }
    function applyMode() {
      modeBtns.forEach(b => b.classList.toggle('active', b.dataset.bmode === mode));
      if (buildField) buildField.hidden = mode !== 'bom';
      if (hint) {
        hint.textContent = mode === 'bom'
          ? '数量 = 台数 × 单机用量，自动计算；同一物料只填一行'
          : '一行一个物料，数量为本次要货总量；同一物料只填一行';
      }
      rows().forEach(r => {
        const per = r.querySelector('[data-lf="per"]');
        const qty = r.querySelector('[data-lf="qty"]');
        per.disabled = mode !== 'bom';
        qty.readOnly = mode === 'bom';
      });
      recalc();
    }

    box.addEventListener('click', e => {
      if (!e.target.closest('[data-lf="del"]')) return;
      if (rows().length <= 1) return toast('至少保留一行', true);
      e.target.closest('.line-row').remove();
      recalc();
    });
    box.addEventListener('input', recalc);
    if (build) build.addEventListener('input', recalc);
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        const last = rows()[rows().length - 1];
        last.insertAdjacentHTML('afterend', lineRowHtml());
        applyMode();
      });
    }
    modeBtns.forEach(b => b.addEventListener('click', () => { mode = b.dataset.bmode; applyMode(); }));
    applyMode();

    return {
      read: () => rows().map(r => ({
        sku: r.querySelector('[data-lf="sku"]').value,
        per: Number(r.querySelector('[data-lf="per"]').value) || 0,
        qty: Math.round(Number(r.querySelector('[data-lf="qty"]').value) || 0)
      }))
    };
  }

  /* 读行数据并校验：物料必选、数量 > 0、同批次不允许重复物料 */
  function collectLines(ed) {
    if (!ed) return { error: '表单初始化失败，请关闭后重试' };
    const raw = ed.read();
    if (raw.some(l => l.sku && !(l.qty > 0))) return { error: '有物料行数量为 0，请补全或删除该行' };
    const lines = raw.filter(l => l.sku && l.qty > 0).map(l => ({ sku: l.sku, qty: l.qty, per: l.per }));
    if (!lines.length) return { error: '请至少填写一行物料及数量' };
    const seen = {};
    for (const l of lines) {
      if (seen[l.sku]) return { error: `物料「${materialOf(l.sku).name}」重复，请合并为一行` };
      seen[l.sku] = 1;
    }
    return { lines };
  }

  /* 订单录入 / 编辑 / 需求转订单 */
  function openOrderForm(order, demand, seed) {
    const isEdit = !!order;
    const base = order ? Object.assign({}, order) : {
      po: nextNo('PO', orders, 'po', 1000),
      sku: seed && seed.sku ? seed.sku : demand ? demand.sku : (materials[0] ? materials[0].sku : ''),
      supplier: '',
      qty: seed ? Math.max(1, Number(seed.qty) || 1) : demand ? demand.qty : 1,
      received: 0,
      price: 0,
      orderDate: todayStr,
      eta: '',
      status: '已下单',
      project: seed ? (seed.project || '') : demand ? demand.project : '',
      buyer: currentUser().name,
      note: seed ? (seed.note || '') : demand ? `来自需求 ${demand.id}` : ''
    };
    const activeSups = suppliers.filter(s => s.status !== '暂停合作');
    if (!isEdit) {
      const m = materialOf(base.sku);
      const primary = primarySourceOf(base.sku);
      base.price = primary ? Number(primary.price) || 0 : (m.price || 0);
      base.supplier = (primary && primary.supplier) || m.supplier
        || (activeSups[0] ? activeSups[0].name : (suppliers[0] ? suppliers[0].name : ''));
      base.eta = addDays(todayStr, (primary ? primary.leadTime : m.leadTime) || 30);
      if (seed && seed.eta) base.eta = seed.eta;
    }

    /* 供应商候选：优先取货源清单，无备案时退回全部合作中供应商 */
    function sourceOptions(sku, keep) {
      const list = sourcesOf(sku);
      const fallback = (activeSups.length ? activeSups : suppliers).map(s => ({ value: s.name, text: s.name }));
      const opts = list.length
        ? list.map(s => ({
          value: s.supplier,
          text: `${s.supplier} · ${s.prefer ? '首选 · ' : ''}${yuan(s.price)} · ${s.leadTime} 天`
        }))
        : fallback;
      if (keep && !opts.some(o => o.value === keep) && suppliers.some(s => s.name === keep)) {
        opts.push({ value: keep, text: keep + '（未备案货源）' });
      }
      return opts;
    }
    const srcsOfBase = sourcesOf(base.sku);
    /* 下单后单价锁定：要调价只能关闭本单后重新下单，避免历史单被改写 */
    const locked = isEdit && order.status !== '审批中';
    const hasBatches = isEdit && receiptsOf(base.po).length > 0;

    const body = `<div class="form-grid">
      ${field('订单号', inputHtml('po', base.po, { placeholder: 'PO-2026-1101' }))}
      ${field('采购员', selectHtml('buyer', activeUsers().map(u => ({ value: u.name, text: `${u.name} · ${D.ROLES[u.role].label}` })), base.buyer))}
      ${field('物料', selectHtml('sku', materialOptions().concat([{ value: '__new', text: '＋ 新增物料（手工填写）' }]), base.sku), '默认带出首选货源的交期与协议价')}
      ${field('供应商', selectHtml('supplier', sourceOptions(base.sku, base.supplier), base.supplier), srcsOfBase.length ? `只列该物料的 ${srcsOfBase.length} 家在册货源，价格与交期自动带出` : '该物料暂无货源备案，可选全部合作中供应商')}
      ${field('数量', inputHtml('qty', base.qty, { type: 'number', min: 1 }))}
      ${field('单价（元）', inputHtml('price', base.price, { type: 'number', min: 0, step: '0.01', readonly: locked }), locked ? `订单已是「${esc(base.status)}」，单价锁定；调价请关闭本单后重新下单` : '下单后单价锁定，后续补货涨价请新建订单')}
      ${field('已到货数量', inputHtml('received', base.received || 0, { type: 'number', min: 0, readonly: hasBatches }), hasBatches ? `已有 ${receiptsOf(base.po).length} 条收货批次，到货数量由验收自动维护` : '可补录历史到货，之后建议用「验收」登记')}
      ${field('状态', selectHtml('status', D.statuses, base.status))}
      ${field('下单日期', inputHtml('orderDate', base.orderDate, { type: 'date' }))}
      ${field('预计到货', inputHtml('eta', base.eta, { type: 'date' }), '留空时按物料交期自动推算')}
      ${field('项目', selectHtml('project', projectOptions(), base.project))}
      ${field('备注', inputHtml('note', base.note, { placeholder: '选填' }), '', 'wide')}
    </div>
    <div class="form-sub" id="new-material" hidden>
      <div class="form-sub-title">新增物料主数据</div>
      <div class="form-grid">
        ${field('物料编码', inputHtml('newSku', '', { placeholder: '如 JT-1009' }))}
        ${field('物料名称', inputHtml('newName', '', { placeholder: '如 谐波减速器 CSD-25' }))}
        ${field('品类', selectHtml('newCategory', D.categories, '其他'))}
        ${field('单位', inputHtml('newUnit', '件'))}
        ${field('采购交期（天）', inputHtml('newLead', 45, { type: 'number', min: 1 }))}
      </div>
    </div>`;

    openModal({
      title: isEdit ? '编辑采购订单' : (demand ? '需求转采购订单' : seed ? '备货建议转采购订单' : '录入采购订单'),
      sub: seed
        ? seed.note || '来自备货建议，数量已按缺口预填'
        : demand
          ? `需求 ${demand.id} · ${demand.requester} · ${demand.qty} ${materialOf(demand.sku).unit || '件'} · 期望 ${demand.needBy}`
          : '保存后立即计入总览、风险预警与大屏',
      submitText: isEdit ? '保存修改' : '录入订单',
      body,
      mounted: root => {
        const skuSel = root.querySelector('#f-sku');
        const supSel = root.querySelector('#f-supplier');
        const newBox = root.querySelector('#new-material');
        const priceInput = root.querySelector('#f-price');
        const etaInput = root.querySelector('#f-eta');
        const orderDateInput = root.querySelector('#f-orderDate');
        const refreshBySource = (sku, keep) => {
          const list = sourcesOf(sku);
          const primary = list[0];
          fillSelect(supSel, sourceOptions(sku, keep != null ? keep : (primary ? primary.supplier : '')),
            keep != null ? keep : (primary ? primary.supplier : ''));
          if (!primary) return;
          priceInput.value = primary.price;
          etaInput.value = addDays(orderDateInput.value || todayStr, primary.leadTime || 30);
        };
        skuSel.addEventListener('change', () => {
          const isNew = skuSel.value === '__new';
          newBox.hidden = !isNew;
          if (isNew) {
            fillSelect(supSel, (activeSups.length ? activeSups : suppliers).map(s => ({ value: s.name, text: s.name })), '');
            etaInput.value = '';
            priceInput.value = '';
            return;
          }
          refreshBySource(skuSel.value, null);
        });
        supSel.addEventListener('change', () => {
          const s = sourcesOf(skuSel.value).filter(x => x.supplier === supSel.value)[0];
          if (!s) return;
          priceInput.value = s.price;
          etaInput.value = addDays(orderDateInput.value || todayStr, s.leadTime || 30);
        });
      },
      onSubmit: (fd) => {
        const po = fv(fd, 'po');
        if (!po) return '请填写订单号';
        if (orders.some(o => o !== order && o.po === po)) return `订单号「${po}」已存在`;

        let sku = fv(fd, 'sku');
        let newMaterial = null;
        if (sku === '__new') {
          sku = fv(fd, 'newSku');
          const name = fv(fd, 'newName');
          if (!sku) return '请填写新物料编码';
          if (!name) return '请填写新物料名称';
          if (matMap[sku]) return `物料编码「${sku}」已存在，请直接选择`;
          newMaterial = {
            sku, name,
            category: fv(fd, 'newCategory') || '其他',
            unit: fv(fd, 'newUnit') || '件',
            stock: 0, safety: 0, transit: 0,
            leadTime: fnum(fd, 'newLead', 30),
            dailyUsage: 0,
            price: fnum(fd, 'price', 0),
            supplier: fv(fd, 'supplier'),
            location: '待分配'
          };
        } else if (!matMap[sku]) {
          return '请选择物料';
        }

        const supplier = fv(fd, 'supplier');
        if (!supplier) return '请选择供应商（可先在供应商页录入）';
        const srcs = sourcesOf(sku);
        if (srcs.length && !srcs.some(x => x.supplier === supplier) && !(isEdit && order.supplier === supplier)) {
          return `「${supplier}」不是该物料的在册货源，请先在货源清单添加`;
        }

        const qty = fnum(fd, 'qty', 0);
        if (!(qty > 0)) return '数量需大于 0';
        const price = fnum(fd, 'price', -1);
        if (price < 0) return '单价不能为负';
        if (locked && Math.abs(price - (Number(order.price) || 0)) > 0.004) {
          return `订单 ${order.po} 已离开审批阶段，单价锁定不能直接修改；如需调价请先关闭本单后重新下单`;
        }
        const received = hasBatches ? (Number(order.received) || 0) : Math.max(0, Math.min(fnum(fd, 'received', 0), qty));
        const orderDate = normalizeDate(fv(fd, 'orderDate')) || todayStr;

        if (newMaterial) {
          materials.push(newMaterial);
          rebuildMatMap();
          persistMaterials();
          sources.push({ sku, supplier, prefer: true, price, leadTime: newMaterial.leadTime, vendorSku: '' });
          persistSources();
        }

        let eta = normalizeDate(fv(fd, 'eta'));
        if (!eta) eta = addDays(orderDate, materialOf(sku).leadTime || 30);

        const data = {
          po, sku, supplier, qty, received, price, orderDate, eta,
          status: D.statuses.indexOf(fv(fd, 'status')) >= 0 ? fv(fd, 'status') : '已下单',
          project: fv(fd, 'project'),
          buyer: fv(fd, 'buyer') || currentUser().name,
          note: fv(fd, 'note')
        };

        if (order) Object.assign(order, data);
        else orders.unshift(data);
        persist();

        if (demand) {
          demand.status = '已转订单';
          demand.po = po;
          persistDemands();
        }
        state.updated = todayStr + ' ' + new Date().toTimeString().slice(0, 5);
        render();
        toast(order ? '订单已更新' : (demand ? `需求 ${demand.id} 已转为订单 ${po}` : `订单 ${po} 已录入`));
        return '';
      }
    });
  }

  /* 需求部门：优先取本订单直接关联的需求，其次同项目的需求；用于指定技术验收人 */
  function demandDeptOfOrder(o) {
    const linked = demands.filter(d => d.po && d.po === o.po)[0];
    if (linked && linked.dept) return linked.dept;
    const sameProject = demands.filter(d => d.project && o.project && d.project === o.project && d.dept)[0];
    return sameProject ? sameProject.dept : '';
  }
  /* 技术验收人只能从需求部门（需求方账号）里选，仓库 / 采购 / 供应链 / 管理员不能兼技术验收 */
  function techAcceptors(dept) {
    return activeUsers().filter(u => u.role === 'requester')
      .sort((a, b) => ((a.dept === dept ? 0 : 1) - (b.dept === dept ? 0 : 1)) || String(a.dept).localeCompare(String(b.dept)));
  }

  /* 到货验收：登记本批数量与本批结算单价，不改订单锁价；必须两人到场 */
  function openReceiptForm(order) {
    const o = order;
    /* 职责分离：订单经办人不能自己验收，到货验收只由仓库（管理员兜底）执行 */
    const me = currentUser();
    if (me.role === 'buyer' || String(o.buyer || '') === me.name) {
      return toast('不能验收本人经办的订单，请由仓库人员验收', true);
    }
    const m = materialOf(o.sku);
    const unit = m.unit || '件';
    const pending = Math.max(0, (Number(o.qty) || 0) - (Number(o.received) || 0));
    if (!pending) return toast('该订单已全部到货', true);
    const hist = receiptsOf(o.po);
    const last = hist.length ? hist[hist.length - 1] : null;
    /* 验收至少两人：仓库实物验收 + 需求部门技术验收 */
    const dept = demandDeptOfOrder(o);
    const techList = techAcceptors(dept);
    const techPool = techList.filter(u => !dept || u.dept === dept);
    const techDefault = (techPool[0] || techList[0] || {}).id || '';
    const receiverList = activeUsers().filter(u => u.role === 'warehouse' || u.role === 'admin');
    const base = {
      qty: pending,
      price: last ? (Number(last.price) || Number(o.price) || 0) : (Number(o.price) || 0),
      date: todayStr,
      receiver: me.id,
      techReceiver: techDefault,
      result: '合格入库',
      note: ''
    };

    const body = `<div class="stat-line">
        <div>订购数量<b>${o.qty} ${esc(unit)}</b></div>
        <div>已收<b>${Number(o.received) || 0}</b></div>
        <div>待收<b>${pending}</b></div>
        <div>订单锁价<b>${yuan(o.price)}</b></div>
        <div>上次结算价<b>${last ? yuan(last.price) : '—'}</b></div>
      </div>
      <div class="form-grid">
        ${field('本批数量', inputHtml('qty', base.qty, { type: 'number', min: 1, max: pending }), `不超过待收 ${pending} ${esc(unit)}`)}
        ${field('本批单价（元）', inputHtml('price', base.price, { type: 'number', min: 0, step: '0.01' }), `订单锁价为 ${yuan(o.price)}，按实际结算价填写`)}
        ${field('验收日期', inputHtml('date', base.date, { type: 'date' }))}
        ${field('验收人（仓库）', selectHtml('receiver', receiverList.map(u => ({ value: u.id, text: u.name + ' · ' + (D.ROLES[u.role] ? D.ROLES[u.role].label : u.role) })), base.receiver), '实物、数量、包装验收；不能是订单采购员')}
        ${field('技术验收人（需求部门）', selectHtml('techReceiver', techList.map(u => ({ value: u.id, text: u.name + ' · ' + u.dept })), base.techReceiver), techList.length
          ? `规格与性能验收，只能从需求部门选；本次需需求部门「${esc(dept || '未指定')}」`
          : '需求部门暂无账号，请先在系统设置里添加需求方账号')}
        ${field('验收结论', selectHtml('result', D.receiptResults, base.result))}
        ${field('备注 / 调价原因', inputHtml('note', base.note, { placeholder: '单价与锁价不一致时必填' }), '', 'wide')}
      </div>
      <div class="alert-line" style="margin:0 0 12px">
        <b>双人验收</b>
        <span>仓库验实物与数量，需求部门技术验收人验规格与性能，两人不能为同一人，也不能是订单采购员；技术不合格选「不合格退换」，有条件接收选「让步接收」。</span>
      </div>
      <p class="field-note" id="rcv-diff" style="margin:14px 0 0"></p>
      <p class="field-note" style="margin:8px 0 0">合格入库与让步接收会计入到货、增加库存并冲减在途；不合格退换只留记录。订单金额始终按下单锁价计算，本批实际结算金额与锁价的差额记为该单采购价差。</p>`;

    openModal({
      title: '到货验收 · ' + o.po,
      sub: `${m.name} · ${o.supplier} · 采购员 ${o.buyer || '—'}`,
      width: 760,
      body,
      submitText: '确认验收',
      mounted: root => {
        const q = root.querySelector('#f-qty');
        const p = root.querySelector('#f-price');
        const box = root.querySelector('#rcv-diff');
        const upd = () => {
          const n = Number(q.value) || 0;
          const pr = Number(p.value) || 0;
          const diff = (pr - (Number(o.price) || 0)) * n;
          box.innerHTML = `本批金额 <b>${yuan(n * pr)}</b> · 相对锁价差额 <b class="${diff > 0.5 ? 't-red' : diff < -0.5 ? 't-ok' : ''}">${diff ? signYuan(diff) : '¥0'}</b>`;
        };
        [q, p].forEach(el => { if (el) el.addEventListener('input', upd); });
        upd();
      },
      onSubmit: fd => {
        const n = fnum(fd, 'qty', 0);
        if (!(n > 0)) return '本批数量需大于 0';
        const price = fnum(fd, 'price', -1);
        if (price < 0) return '本批单价不能为负';
        const result = fv(fd, 'result') || '合格入库';
        const note = fv(fd, 'note');
        const counted = result !== '不合格退换';
        if (counted && n > pending) return `本批数量不能超过待收 ${pending} ${unit}`;
        if (Math.abs(price - (Number(o.price) || 0)) > 0.004 && !note) return ' 本批单价与订单锁价不一致，请在备注说明调价原因';
        /* 双人验收：仓库实物验收 + 需求部门技术验收，缺一不可 */
        const rcvUser = activeUsers().filter(u => u.id === fv(fd, 'receiver'))[0];
        if (!rcvUser) return '请选择仓库验收人';
        if (['warehouse', 'admin'].indexOf(rcvUser.role) < 0) return '仓库验收人只能是仓库或管理员';
        if (rcvUser.name === o.buyer) return '验收人不能是订单采购员，请由仓库或其他人员验收';
        const techUser = activeUsers().filter(u => u.id === fv(fd, 'techReceiver'))[0];
        if (!techUser) return '请选择需求部门技术验收人：到货验收至少两人，仓库 + 需求部门技术';
        if (techUser.role !== 'requester') return '技术验收人必须来自需求部门，仓库 / 采购 / 供应链 / 管理员不能兼技术验收';
        if (techUser.id === rcvUser.id || techUser.name === rcvUser.name) return '仓库验收人与技术验收人不能是同一人：验收至少两人';
        if (techUser.name === o.buyer) return '技术验收人不能是订单采购员';
        if (dept && techList.some(u => u.dept === dept) && techUser.dept !== dept) {
          return `技术验收人须来自需求部门「${dept}」，当前选的是「${techUser.dept || '未知部门'}」`;
        }

        receipts.push({
          id: nextReceiptNo(), po: o.po, sku: o.sku, qty: n, price, issued: 0,
          date: normalizeDate(fv(fd, 'date')) || todayStr,
          receiver: rcvUser.name,
          techReceiver: techUser.name,
          techDept: techUser.dept || '',
          result, note
        });
        if (counted) {
          const next = Math.min(Number(o.qty) || 0, (Number(o.received) || 0) + n);
          o.received = next;
          if (next >= (Number(o.qty) || 0)) o.status = '已到货';
          else if (next > 0) o.status = '部分到货';
          const mat = matMap[o.sku];
          if (mat) {
            mat.stock = (Number(mat.stock) || 0) + n;
            mat.transit = Math.max(0, (Number(mat.transit) || 0) - n);
            persistMaterials();
          }
          persist();
        }
        persistReceipts();
        state.updated = todayStr + ' ' + new Date().toTimeString().slice(0, 5);
        render();
        toast(`已验收 ${o.po} · 第 ${receiptsOf(o.po).length} 批 · ${n} ${unit} · 仓库 ${rcvUser.name} / 技术 ${techUser.name}（${techUser.dept || '需求部门'}）`);
        return '';
      }
    });
  }

  function priceChart(rows) {
    if (rows.length < 2) return '<p class="field-note">价格记录不足 2 次，暂不绘制走势图</p>';
    const list = rows.slice().reverse();
    const w = 700, h = 170, padX = 18, padY = 26;
    const ps = list.map(r => r.price);
    const max = Math.max.apply(null, ps);
    const min = Math.min.apply(null, ps);
    const span = max - min || 1;
    const px = i => padX + (w - padX * 2) * (i / (list.length - 1));
    const py = p => padY + (h - padY * 2) * (1 - (p - min) / span);
    const pts = list.map((r, i) => `${px(i).toFixed(1)},${py(r.price).toFixed(1)}`).join(' ');
    const dots = list.map((r, i) => `<circle cx="${px(i).toFixed(1)}" cy="${py(r.price).toFixed(1)}" r="3.2" fill="#2f5bea"></circle>`).join('');
    return `<div class="price-chart">
      <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-label="价格走势">
        <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="#eef1f6"></line>
        <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" stroke="#eef1f6"></line>
        <polyline points="${pts}" fill="none" stroke="#2f5bea" stroke-width="2"></polyline>
        ${dots}
      </svg>
      <div class="price-chart-labels">
        <span>${esc(list[0].date)}</span>
        <span>最高 ${yuan(max)}</span>
        <span>最低 ${yuan(min)}</span>
        <span>${esc(list[list.length - 1].date)}</span>
      </div>
    </div>`;
  }

  /* 物料价格走势：最近 8 次成交 / 下单价，标注相对上次的涨跌 */
  function openPriceTrend(sku) {
    const m = materialOf(sku);
    const t = priceTrend(sku);
    if (!t.rows.length) return toast('该物料暂无价格记录', true);
    const rows = t.rows.slice(0, 8);
    const body = `<div class="stat-line">
        <div>最近价格<b>${yuan(t.last.price)}</b></div>
        <div>上次价格<b>${t.prev ? yuan(t.prev.price) : '—'}</b></div>
        <div>涨跌<b class="${t.chg > 0 ? 't-red' : t.chg < 0 ? 't-ok' : ''}">${t.chg ? (t.chg > 0 ? '▲ ' : '▼ ') + (Math.abs(t.chg) * 100).toFixed(1) + '%' : '持平'}</b></div>
        <div>加权均价<b>${yuan(t.avg)}</b></div>
        <div>货源协议价<b>${sourcesOf(sku).map(s => yuan(s.price)).join(' / ') || '—'}</b></div>
      </div>
      ${priceChart(rows)}
      <div class="table-wrap" style="max-height:300px;overflow:auto">
        <table class="tbl">
          <thead><tr><th>日期</th><th>来源</th><th>单号</th><th class="num">数量</th><th class="num">单价</th><th class="num">较上次</th></tr></thead>
          <tbody>${rows.map((r, i) => {
            const pv = rows[i + 1];
            const d = pv && pv.price ? (r.price - pv.price) / pv.price : 0;
            return `<tr>
              <td>${esc(r.date)}</td>
              <td>${badge(r.kind === '收货' ? '收货结算' : '下单锁价', r.kind === '收货' ? 'b-green' : 'b-blue')}</td>
              <td class="mono">${r.kind === '收货' ? esc(r.id) : esc(r.po)}${r.kind === '收货' ? `<div class="sub">${esc(r.po)}</div>` : ''}</td>
              <td class="num">${r.qty}</td>
              <td class="num strong">${yuan(r.price)}</td>
              <td class="num ${d > 0 ? 't-red' : d < 0 ? 't-ok' : ''}">${d ? (d > 0 ? '+' : '−') + (Math.abs(d) * 100).toFixed(1) + '%' : '—'}</td>
            </tr>`;
          }).join('')}</tbody>
        </table>
      </div>
      <p class="field-note" style="margin:12px 0 0">价格来源：已验收批次按本批结算价，未到货订单按下单锁价，审批中的订单不计入；加权均价按记录数量加权。</p>`;

    openModal({
      title: '价格走势 · ' + m.name,
      sub: `${sku} · 最近 ${rows.length} 次价格记录`,
      width: 780,
      body,
      submitText: '关闭',
      onSubmit: () => ''
    });
  }

  /* 需求录入 / 编辑
   * 领用：需求方提交，状态固定「待核验」，仓库核验库存后出库或转采购申请
   * 采购：仓库缺料转来或采购侧代录，状态「待审批」，供应链审批后转订单
   */
  /* 采购类型可选项：按岗位收窄——补货 / 集中由仓库发起，需求方与采购只能提零星与紧急
   * 补货：库存低于安全库存或断料风险时由仓库发起
   * 零星：研发打样 / 试制的小批量，需求方可直接提
   * 集中：多个需求方沟通后由仓库汇总合单
   * 紧急：特事特办，需求方 / 仓库均可发起，供应链初审 + 管理员终审
   */
  function canMaintainType(t) {
    const role = currentUser().role;
    if (role === 'admin') return true;
    if (t === '补货采购' || t === '集中采购') return role === 'warehouse';
    return true;
  }
  function purchaseTypeOptions(demand) {
    const role = currentUser().role;
    const list = role === 'admin' ? D.purchaseTypes.slice()
      : role === 'warehouse' ? ['补货采购', '集中采购', '紧急采购']
        : ['零星采购', '紧急采购'];
    const keep = demand ? purchaseTypeOf(demand) : '';
    /* 编辑历史单：原类型在权限内则前置保留；不在权限内则只留原类型（锁定），避免保存时被静默改掉 */
    if (keep && list.indexOf(keep) < 0) return canMaintainType(keep) ? [keep].concat(list) : [keep];
    return list;
  }
  /* 历史单的采购类型是否由发起岗位锁定（当前身份无权改动） */
  function purchaseTypeLocked(demand) {
    if (!demand) return false;
    const t = purchaseTypeOf(demand);
    return !!t && !canMaintainType(t);
  }
  function defaultPurchaseType() {
    return currentUser().role === 'warehouse' ? '补货采购' : '零星采购';
  }
  /* 补货建议量：补足到安全库存，并覆盖一个采购交期的日均消耗 */
  function replenishQty(m) {
    const daily = dailyOf(m);
    const lead = Number(m.leadTime) || 0;
    const target = (Number(m.safety) || 0) + Math.ceil(daily * lead);
    const gap = target - (Number(m.stock) || 0) - (Number(m.transit) || 0);
    return Math.max(1, Math.ceil(gap));
  }

  function openDemandForm(demand, presetKind) {
    const isEdit = !!demand;
    if (isEdit && !canEditDemand(demand)) return toast('该需求已进入下一环节，如需调整请联系仓库或采购', true);
    const preset = presetKind && typeof presetKind === 'object' ? presetKind : null;
    const kind = demand ? kindOf(demand) : (preset && preset.kind ? preset.kind : (presetKind === '领用' ? '领用' : defaultDemandKind()));
    const isReq = kind === '领用';
    const resubmit = !!demand && demand.status === '已打回';
    const me = currentUser();
    const selfOnly = me.role === 'requester';
    const P = perms();
    const typeOptions = purchaseTypeOptions(demand);
    /* 编辑历史单时，补货 / 集中类型由仓库发起，当前身份只能改其他字段 */
    const lockedType = purchaseTypeLocked(demand);
    const base = demand ? Object.assign({}, demand) : {
      id: nextDemandNo(kind),
      sku: preset && preset.sku ? preset.sku : (materials[0] ? materials[0].sku : ''),
      qty: preset && preset.qty ? preset.qty : 1,
      project: preset && preset.project != null ? preset.project : (projects[0] ? projects[0].name : ''),
      requester: selfOnly ? me.name : (preset && preset.requester ? preset.requester : ''),
      dept: selfOnly ? userDept(me) : (preset && preset.dept ? preset.dept : ''),
      needBy: preset && preset.needBy ? preset.needBy : addDays(todayStr, 30),
      priority: preset && preset.priority ? preset.priority : '中',
      status: isReq ? '待核验' : '待审批',
      purchaseType: preset && preset.purchaseType ? preset.purchaseType : defaultPurchaseType(),
      note: preset && preset.note ? preset.note : ''
    };
    if (base.purchaseType && typeOptions.indexOf(base.purchaseType) < 0) base.purchaseType = typeOptions[0];
    const stock = materialOf(base.sku);

    const body = `${resubmit && demand.reviewNote ? `<div class="alert-line">
        <b>上轮被「${esc(demand.reviewDecision || '打回修改')}」</b>
        <span>${esc(demand.reviewer || (isReq ? '仓库' : '采购'))}：${esc(demand.reviewNote)}</span>
      </div>` : ''}<div class="form-grid">
      ${field(isReq ? '领用编号' : '采购申请编号', inputHtml('id', base.id, selfOnly ? { readonly: true } : {}), selfOnly ? '由系统按序生成' : '')}
      ${isReq ? '' : field('采购类型', lockedType
        ? inputHtml('purchaseType', base.purchaseType, { readonly: true })
        : selectHtml('purchaseType', typeOptions, base.purchaseType),
        lockedType ? '该类型由发起岗位确定，当前身份不可修改' : '零星 / 紧急可由需求方提；补货 / 集中由仓库发起')}
      ${field('物料', selectHtml('sku', materialOptions(), base.sku), isReq ? `当前库存 ${stock.stock || 0} ${stock.unit || '件'} · 安全库存 ${stock.safety || 0}，以仓库核验为准` : `当前库存 ${stock.stock || 0} ${stock.unit || '件'} · 安全库存 ${stock.safety || 0} · 在途 ${stock.transit || 0}`)}
      ${field('数量', inputHtml('qty', base.qty, { type: 'number', min: 1 }), isReq ? '库存不足的部分由仓库转采购申请' : '')}
      ${field('项目', selectHtml('project', projectOptions(), base.project), isReq ? '领用必须归集到项目，用于成本与研发费用追溯' : '除补货采购外必填；补货属公共池可留空')}
      ${field('需求人', inputHtml('requester', base.requester, selfOnly ? { readonly: true } : { placeholder: '如 赵敏' }), selfOnly ? '当前登录人，不可修改' : '代录时请填写实际需求人')}
      ${field('需求部门', inputHtml('dept', base.dept, selfOnly ? { readonly: true } : { placeholder: '如 机器人研发部' }))}
      ${field(isReq ? '期望领用' : '期望到货', inputHtml('needBy', base.needBy, { type: 'date' }))}
      ${field('优先级', selectHtml('priority', D.priorities, base.priority))}
      ${selfOnly ? '' : field('状态', selectHtml('status', demandStatusesOf(kind), base.status), '一般由核验 / 审批 / 出库动作更新，仅在需要纠正时手改')}
      ${field('备注', inputHtml('note', base.note, { placeholder: selfOnly ? '用途、型号或紧急说明（选填）' : '选填' }), '', 'wide')}
    </div>
    <p class="field-note" id="ptype-hint" style="margin:14px 0 0">${isReq
      ? (resubmit
        ? '保存后重新回到「待核验」，仓库会按最新数量再核一次库存。'
        : (selfOnly
          ? '提交后进入仓库待核验队列：有库存直接出库，不够的部分由仓库转成采购申请，采购只处理采购申请。'
          : '代录的领用需求同样由仓库核验库存后出库或转采购申请。'))
      : '补货 / 集中由仓库按库存缺口与月度计划发起；零星、紧急可由需求方直接提交（紧急需写清事由并走两级审核）。'}</p>`;

    openModal({
      title: isEdit
        ? (selfOnly ? (resubmit ? (isReq ? '修改并重提领用' : '修改并重提需求') : (isReq ? '修改我的领用' : '修改我的需求')) : (isReq ? '编辑领用需求' : '编辑采购申请'))
        : (isReq ? '提交领用需求' : '录入采购申请'),
      sub: isEdit
        ? (isReq ? '领用需求 · 由仓库核验库存后出库' : '采购申请 · 审批通过后转采购订单')
        : (isReq ? '需求方入口 · 提交后先查库存，有货直接出库'
          : (selfOnly ? '需求方入口 · 零星 / 紧急采购，提交后等待供应链审批' : '采购入口 · 录入后等待供应链审批')),
      submitText: isEdit ? (resubmit ? '重新提交' : '保存修改') : (isReq ? '提交领用' : (selfOnly ? '提交申请' : '录入申请')),
      body,
      mounted: root => {
        if (isReq || lockedType) return;
        const sel = root.querySelector('#f-purchaseType');
        const hint = root.querySelector('#ptype-hint');
        if (!sel || !hint) return;
        const paint = () => {
          const t = sel.value;
          hint.innerHTML = t === '紧急采购'
            ? '<b class="t-red">紧急采购需两级审核：</b>需求方 / 仓库均可发起 → 供应链初审 → 管理员终审复核，复核通过才能转订单；必须写明为何不能走常规流程。'
            : t === '补货采购'
              ? '补货采购由仓库按库存缺口发起，建议量已含补足安全库存与一个交期的用量；需求方如有缺口请先提领用，由仓库核验后转采购。'
              : t === '集中采购'
                ? '集中采购由仓库汇总多个需求方的需求后按月合单，降低单价与物流成本；需求方请提交零星采购或领用。'
                : '零星采购多为研发打样、试制的小批量需求，需求方可直接提交，单次量小、频次高。';
        };
        sel.addEventListener('change', paint);
        paint();
      },
      onSubmit: fd => {
        const id = fv(fd, 'id');
        if (!id) return '请填写需求编号';
        if (demands.some(x => x !== demand && x.id === id)) return `需求编号「${id}」已存在`;
        const sku = fv(fd, 'sku');
        if (!matMap[sku]) return '请选择物料';
        const qty = fnum(fd, 'qty', 0);
        if (!(qty > 0)) return '数量需大于 0';
        const requester = selfOnly ? me.name : fv(fd, 'requester');
        if (!requester) return '请填写需求人';
        const needBy = normalizeDate(fv(fd, 'needBy'));
        if (!needBy) return '请选择期望日期';
        const fallbackStatus = isReq ? '待核验' : '待审批';
        const picked = fv(fd, 'status');
        const note = fv(fd, 'note');
        const rawType = isReq ? '' : fv(fd, 'purchaseType');
        const purchaseType = isReq ? ''
          : (typeOptions.indexOf(rawType) >= 0 ? rawType : typeOptions[0]);
        if (!isReq && !(P.demandEdit || P.stockReplenish)) return '当前身份不能发起采购申请';
        /* 补货 / 集中只能由仓库发起（集中是汇总多个需求方后合单）；编辑历史单时类型锁定则放行 */
        const lockedKeep = lockedType && purchaseType === purchaseTypeOf(demand);
        if (!isReq && !canMaintainType(purchaseType) && !lockedKeep) {
          return '补货 / 集中采购由仓库按库存缺口或汇总计划发起，需求方 / 采购请走零星采购或紧急采购';
        }
        if (!isReq && purchaseType === '紧急采购' && !note) return '紧急采购必须写明特事特办的事由，说明为何不能走常规流程';
        if (lockedType && !lockedKeep) {
          return `${purchaseTypeOf(demand)}由仓库发起，当前身份只能修改数量 / 交期等字段`;
        }
        const project = fv(fd, 'project');
        if (!project && !(!isReq && purchaseType === '补货采购')) {
          return isReq
            ? '请选择项目：领用必须归集到项目，用于成本与研发费用追溯'
            : '请选择项目：除补货采购外，采购申请都要归集到项目（补货属公共池可留空）';
        }
        if (demand && !isReq && purchaseTypeOf(demand) !== purchaseType
          && ['待审批', '已打回'].indexOf(demand.status) < 0) return '已进入审批流程的采购申请不能改类型，请关闭后重新发起';

        const data = {
          kind, id, sku, name: materialOf(sku).name, qty,
          project,
          requester, dept: selfOnly ? userDept(me) : fv(fd, 'dept'),
          needBy,
          priority: D.priorities.indexOf(fv(fd, 'priority')) >= 0 ? fv(fd, 'priority') : '中',
          status: selfOnly
            ? (resubmit ? fallbackStatus : (demand ? demand.status : fallbackStatus))
            : (demandStatusesOf(kind).indexOf(picked) >= 0 ? picked : fallbackStatus),
          note,
          createdAt: demand ? demand.createdAt : todayStr,
          po: demand ? (demand.po || '') : '',
          /* 发起人 = 真正提交这张单的岗位；需求人是实际用料人，二者可能不同 */
          initiatedBy: demand ? (demand.initiatedBy || demand.requester || me.name) : me.name,
          initiatedRole: demand ? (demand.initiatedRole || 'requester') : me.role
        };
        if (!isReq) data.purchaseType = purchaseType;
        if (resubmit) {
          data.resubmittedAt = todayStr;
          data.resubmitCount = (Number(demand.resubmitCount) || 0) + 1;
        }
        if (demand) Object.assign(demand, data);
        else demands.unshift(data);
        /* 新建采购申请后切到采购页签，避免刚提交的单在当前筛选下看不见 */
        if (!demand && !isReq) { state.demandKind = '采购'; state.demandStatus = '全部'; }
        persistDemands();
        render();
        if (resubmit) toast(isReq ? `领用 ${id} 已修改并重新提交，等待仓库核验` : `需求 ${id} 已修改并重新提交，等待再次审批`);
        else toast(demand ? '需求已更新' : (isReq ? `领用 ${id} 已提交，等待仓库核验库存` : `采购申请 ${id} 已录入，等待审批`));
        return '';
      }
    });
  }

  /* ---------------- 需求审批：通过 / 打回修改 / 拒绝 ---------------- */

  const REVIEW_OPTIONS = [
    { label: '通过', status: '已审批', tone: 'ok', hint: '进入待下单，可转采购订单' },
    { label: '打回修改', status: '已打回', tone: 'warn', hint: '退回需求方修改后重提，重提后需再审批' },
    { label: '拒绝', status: '已拒绝', tone: 'danger', hint: '终态，需求方需重新发起需求' }
  ];
  /* 领用单由仓库核验，不存在「通过」一说：要么打回修改，要么拒绝 */
  const REQ_REVIEW_OPTIONS = [
    { label: '打回修改', status: '已打回', tone: 'warn', hint: '退回需求方改数量 / 型号后重提，重提后重新排队核验' },
    { label: '拒绝', status: '已拒绝', tone: 'danger', hint: '终态，需求方需重新发起领用' }
  ];
  const reviewOptionsFor = rows => (rows.length && kindOf(rows[0]) === '领用' ? REQ_REVIEW_OPTIONS : REVIEW_OPTIONS);

  function reviewLogHtml(d) {
    const log = Array.isArray(d.reviewLog) ? d.reviewLog : [];
    if (!log.length) return '';
    return `<div class="review-log">
      <h4>审批记录</h4>
      ${log.slice(-4).reverse().map(x => `<div><b>${esc(x.at || '')} · ${esc(x.by || '审批')} · ${esc(x.decision || '')}</b>${x.note ? '：' + esc(x.note) : ''}</div>`).join('')}
    </div>`;
  }

  /* 审批弹窗的事实区：单条看关键字段与交期风险，整批看逐行清单 */
  function reviewFactsHtml(rows) {
    if (rows.length > 1) {
      return `<div class="review-batch">
        <div class="review-batch-head"><b>批次 ${esc(rows[0].group || '—')}</b><span>共 ${rows.length} 条待审批需求，将统一给出同一结论与意见</span></div>
        ${rows.map(d => `<div class="review-batch-row">
          <span>${esc(materialOf(d.sku).name)}<em>${esc(d.sku)}</em></span>
          <span class="num">${d.qty} ${esc(materialOf(d.sku).unit || '件')}</span>
          <span>${esc(d.requester || '—')}</span>
          <span>期望 ${esc(d.needBy || '—')}</span>
        </div>`).join('')}
      </div>`;
    }
    const d = rows[0];
    const m = materialOf(d.sku);
    const late = demandLate(d);
    const lead = Number(m.leadTime) || 0;
    const left = diffDays(todayStr, d.needBy);
    const tight = left < lead;
    const isReq = kindOf(d) === '领用';
    return `<div class="review-facts">
      <div><span>${isReq ? '领用编号' : '需求编号'}</span><b class="mono">${esc(d.id)}</b></div>
      <div><span>物料</span><b>${esc(m.name)}</b><em>${esc(d.sku)}</em></div>
      ${isReq ? '' : `<div><span>采购类型</span><b>${esc(purchaseTypeOf(d))}</b><em>${isEmergency(d) ? '两级审核：初审 + 复核' : '常规审批'}</em></div>`}
      <div><span>数量</span><b>${d.qty} ${esc(m.unit || '件')}</b></div>
      <div><span>需求人</span><b>${esc(d.requester || '—')}</b><em>${esc(d.dept || '—')}</em></div>
      <div><span>项目</span><b>${esc(projectLabelOf(d))}</b></div>
      <div><span>${isReq ? '期望领用' : '期望到货'}</span><b class="${late ? 't-red' : ''}">${esc(d.needBy || '—')}</b><em class="${late ? 't-red' : ''}">${late ? '已超期望日期' : '还剩 ' + Math.max(0, left) + ' 天'}</em></div>
      <div><span>优先级</span><b>${esc(d.priority || '中')}</b></div>
      ${isReq
        ? `<div><span>当前库存</span><b>${Number(m.stock) || 0} ${esc(m.unit || '件')}</b><em>安全库存 ${Number(m.safety) || 0} · 在途 ${Number(m.transit) || 0}</em></div>`
        : `<div><span>标准交期</span><b>${lead} 天</b><em class="${tight ? 't-warn' : ''}">${tight ? '交期偏紧，建议确认或调整到货日' : '交期可满足'}</em></div>`}
    </div>
    ${d.note ? `<div class="review-note-box"><span>${isReq ? '领用备注' : '需求备注'}</span>${esc(d.note)}</div>` : ''}
    ${reviewLogHtml(d)}`;
  }

  /* 一个弹窗完成核验 / 审批 / 紧急采购复核：
   * 常规审批与领用核验单选通过 / 打回 / 拒绝；紧急采购初审通过自动转「待复核」，管理员复核。 */
  function openDemandReview(target, mode) {
    const emergencyMode = mode === 'emergency';
    const rows = Array.isArray(target) ? target : [target];
    if (!rows.length) return;
    const batch = rows.length > 1;
    const isReq = kindOf(rows[0]) === '领用';
    const options = reviewOptionsFor(rows);
    let decision = '';

    const body = `${reviewFactsHtml(rows)}
      <div class="field" style="margin-top:14px">
        <span class="field-label">${emergencyMode ? '复核结论' : (isReq ? '核验结论' : '审批结论')}<i class="req-mark">打回 / 拒绝需填写意见</i></span>
        <div class="review-opts" id="review-opts">
          ${options.map(o => `<button type="button" class="review-opt tone-${o.tone}" data-decision="${esc(o.label)}"><b>${esc(o.label)}</b><em>${esc(o.hint)}</em></button>`).join('')}
        </div>
      </div>
      <label class="field" style="margin-top:12px">
        <span class="field-label">${isReq ? '退回意见' : '审批意见'}</span>
        <textarea class="input review-textarea" id="f-note" name="note" rows="3" placeholder="${isReq ? '写清要改什么（数量 / 型号 / 用途），需求方改完会重新排队核验' : '通过可留空；打回请写清要改什么（到货日期 / 数量 / 型号）；拒绝请说明原因'}"></textarea>
      </label>`;

    openModal({
      title: emergencyMode ? '紧急采购终审 · 管理员复核' : (batch ? '整批审批需求' : (isReq ? '退单 · 领用需求' : '审批需求')),
      sub: emergencyMode
        ? `紧急采购 ${rows[0].id} · 供应链初审已通过，复核通过后才能转采购订单`
        : (batch ? `一次处理同批次的 ${rows.length} 条待审批需求` : (isReq ? '领用由仓库核验，不能直接通过；可打回修改或拒绝' : '通过、打回修改或拒绝，都会留下审批记录')),
      submitText: emergencyMode ? '提交复核' : (isReq ? '提交核验结论' : '提交审批'),
      width: 720,
      body,
      mounted: root => {
        const opts = Array.from(root.querySelectorAll('#review-opts .review-opt'));
        opts.forEach(btn => btn.addEventListener('click', () => {
          decision = btn.dataset.decision;
          opts.forEach(x => x.classList.toggle('active', x === btn));
          const opt = options.filter(o => o.label === decision)[0];
          root.querySelector('#f-note').placeholder = opt && opt.label === '通过'
            ? '可补充说明（选填）'
            : `${opt ? opt.hint : ''}，请写明具体原因（必填）`;
        }));
      },
      onSubmit: fd => {
        const opt = options.filter(o => o.label === decision)[0];
        if (!opt) return isReq ? '请先选择核验结论：打回修改 / 拒绝' : '请先选择审批结论：通过 / 打回修改 / 拒绝';
        const note = fv(fd, 'note');
        if (opt.label !== '通过' && !note) return '打回或拒绝时必须填写意见，需求方要知道改什么';
        const me = currentUser();
        rows.forEach(d => {
          /* 紧急采购：初审通过只是进入待复核，终审由管理员完成 */
          const toReview = !emergencyMode && opt.label === '通过' && !isReq && isEmergency(d);
          d.status = emergencyMode ? opt.status : (toReview ? '待复核' : opt.status);
          d.reviewNote = note;
          d.reviewDecision = emergencyMode ? '复核' + opt.label : (toReview ? '初审通过' : opt.label);
          d.reviewer = me.name;
          d.reviewedAt = todayStr;
          d.reviewLog = (Array.isArray(d.reviewLog) ? d.reviewLog : []).concat([{ at: todayStr, by: me.name, decision: emergencyMode ? '复核' + opt.label : (toReview ? '初审通过' : opt.label), note }]);
        });
        persistDemands();
        render();
        if (batch) toast(`批次 ${rows[0].group || ''} 共 ${rows.length} 条需求：${opt.label}`);
        else if (opt.label === '通过') toast(emergencyMode
          ? `紧急采购 ${rows[0].id} 复核通过，可转采购订单`
          : (isEmergency(rows[0]) && !isReq
            ? `紧急采购 ${rows[0].id} 已初审通过，待管理员终审复核`
            : `需求 ${rows[0].id} 已通过，可转采购订单`));
        else if (opt.label === '打回修改') toast(`${isReq ? '领用' : '需求'} ${rows[0].id} 已打回，等待 ${rows[0].requester || '需求方'} 修改后重提`);
        else toast(`${isReq ? '领用' : '需求'} ${rows[0].id} 已拒绝，需求方需重新发起`);
        return '';
      }
    });
  }

  /* 批量提交需求：一张物料表或一个 BOM，一次生成同批次的多条需求单
   * 需求方批量提交的同样是领用单，逐条由仓库核验库存 */
  function openDemandBatchForm() {
    const me = currentUser();
    const selfOnly = me.role === 'requester';
    const kind = defaultDemandKind();
    const isReq = kind === '领用';
    const typeOptions = purchaseTypeOptions();
    const base = {
      project: projects[0] ? projects[0].name : '',
      requester: selfOnly ? me.name : '',
      dept: selfOnly ? userDept(me) : '',
      needBy: addDays(todayStr, 30),
      priority: '中',
      purchaseType: defaultPurchaseType(),
      note: ''
    };
    let editor = null;

    const body = `<div class="tabs mode-tabs">
        <button type="button" class="tab active" data-bmode="list">物料表</button>
        <button type="button" class="tab" data-bmode="bom">BOM 表</button>
      </div>
      <div class="form-grid" style="margin-top:14px">
        ${isReq ? '' : field('采购类型', selectHtml('purchaseType', typeOptions, base.purchaseType), '紧急采购需写清事由并走两级审核')}
        ${field('项目', selectHtml('project', projectOptions(), base.project), isReq ? '领用必须归集到项目' : '除补货采购外必填；补货属公共池可留空')}
        ${field('期望到货', inputHtml('needBy', base.needBy, { type: 'date' }))}
        ${field('需求人', inputHtml('requester', base.requester, selfOnly ? { readonly: true } : { placeholder: '如 赵敏' }), selfOnly ? '当前登录人，不可修改' : '代录时请填写实际需求人')}
        ${field('需求部门', inputHtml('dept', base.dept, selfOnly ? { readonly: true } : { placeholder: '如 机器人研发部' }))}
        ${field('优先级', selectHtml('priority', D.priorities, base.priority))}
        ${field('整机台数', inputHtml('build', 1, { type: 'number', min: 1 }), '仅 BOM 模式使用：数量 = 台数 × 单机用量')}
        ${field('备注', inputHtml('note', base.note, { placeholder: selfOnly ? '用途、型号或紧急说明（选填）' : '选填' }), '', 'wide')}
      </div>
      <div class="form-sub-title" style="margin-top:18px">物料清单</div>
      ${lineEditorHtml(3)}
      <p class="field-note" style="margin:12px 0 0">${isReq
        ? '提交后按行拆成多张领用单，共用批次号；仓库逐条核验库存，缺料部分自动转采购申请。同一物料请勿重复出现。'
        : '提交后按行拆成多张采购申请，共用批次号，可在台账「整批审批」一次处理；同一物料请勿重复出现。'}</p>`;

    openModal({
      title: isReq ? '批量提交领用（物料表 / BOM）' : '批量录入采购申请（物料表 / BOM）',
      sub: isReq ? '需求方入口 · 一次提交多行，逐条核验库存' : '采购入口 · 一次录入多行物料，提交后等待审批',
      submitText: isReq ? '提交领用' : '录入申请',
      width: 880,
      body,
      mounted: root => { editor = mountLineEditor(root); },
      onSubmit: fd => {
        const got = collectLines(editor);
        if (got.error) return got.error;
        const needBy = normalizeDate(fv(fd, 'needBy'));
        if (!needBy) return '请选择期望到货日期';
        const requester = selfOnly ? me.name : fv(fd, 'requester');
        if (!requester) return '请填写需求人';
        const priority = fv(fd, 'priority');
        const note = fv(fd, 'note');
        const purchaseType = isReq ? ''
          : (typeOptions.indexOf(fv(fd, 'purchaseType')) >= 0 ? fv(fd, 'purchaseType') : typeOptions[0]);
        if (!isReq && purchaseType === '紧急采购') return '紧急采购需逐单说明事由，请用「录入采购需求」单独提交';
        const project = fv(fd, 'project');
        if (!project) return '请选择项目：批量需求需要归集到项目，才能做成本追溯与备货测算';
        const group = nextBatchNo(demands);
        got.lines.forEach(l => {
          const row = {
            kind,
            id: nextDemandNo(kind),
            sku: l.sku, name: materialOf(l.sku).name, qty: l.qty,
            project,
            requester, dept: selfOnly ? userDept(me) : fv(fd, 'dept'),
            needBy,
            priority: D.priorities.indexOf(priority) >= 0 ? priority : '中',
            status: isReq ? '待核验' : '待审批',
            note,
            createdAt: todayStr, po: '', group,
            initiatedBy: me.name, initiatedRole: me.role
          };
          if (!isReq) row.purchaseType = purchaseType;
          demands.unshift(row);
        });
        persistDemands();
        render();
        toast(`已提交 ${got.lines.length} 条${isReq ? '领用需求' : '采购申请'} · 批次 ${group}`);
        return '';
      }
    });
  }

  /* 库存核验：仓库确认实物库存，能出的先出库，不足部分自动转采购申请 */
  function openInspectForm(d) {
    if (!d) return;
    if (!perms().demandInspect) return toast('当前身份无库存核验权限', true);
    if (kindOf(d) !== '领用') return toast('采购申请不需要库存核验，请走审批', true);
    if (d.status !== '待核验') return toast(`领用 ${d.id} 当前为「${d.status}」，无需核验`, true);

    const m = materialOf(d.sku);
    const unit = m.unit || '件';
    const stock = Number(m.stock) || 0;
    const need = Number(d.qty) || 0;
    const maxIssue = Math.min(stock, need);
    const safety = Number(m.safety) || 0;
    const transit = Number(m.transit) || 0;

    /* 出库批次：默认先进先出，可手工指定；不同批次结算价不同 → 出库成本不同 */
    const lotInfo = batchLots(d.sku);
    const pool = lotInfo.lots.map(l => ({ id: l.id, date: l.date, remain: l.remain, price: l.price }))
      .concat(lotInfo.openingQty > 0
        ? [{ id: '期初库存', date: '—', remain: lotInfo.openingQty, price: lotInfo.openingPrice, opening: true }]
        : []);
    const allocTable = pool.length
      ? `<div class="review-batch" style="margin-top:14px">
          <div class="review-batch-head"><b>出库批次分配</b><span>默认先进先出，可手工指定；分配合计须等于本次出库数量，不同批次成本不同</span></div>
          <div class="alloc-lot-row lot-head"><span>批次</span><span class="num">入库日</span><span class="num">可用</span><span class="num">结算价</span><span class="num">本次出库</span></div>
          ${pool.map((l, i) => `<div class="alloc-lot-row">
            <span class="mono">${esc(l.id)}</span>
            <span class="num">${esc(l.date || '—')}</span>
            <span class="num">${l.remain}</span>
            <span class="num">${l.price ? yuan(l.price) : '—'}</span>
            <span class="num"><input class="input" id="f-alloc-${i}" name="alloc-${i}" type="number" min="0" max="${l.remain}" value="0" data-alloc="${i}" /></span>
          </div>`).join('')}
        </div>`
      : '<p class="field-note" style="margin-top:12px">当前没有可出库批次（库存为 0），本次出库只能填 0。</p>';

    const body = `<div class="review-facts">
      <div><span>领用编号</span><b class="mono">${esc(d.id)}</b></div>
      <div><span>物料</span><b>${esc(m.name)}</b><em>${esc(d.sku)}</em></div>
      <div><span>领用数量</span><b>${need} ${esc(unit)}</b></div>
      <div><span>需求人</span><b>${esc(d.requester || '—')}</b><em>${esc(d.dept || '—')}</em></div>
      <div><span>期望领用</span><b>${esc(d.needBy || '—')}</b></div>
      <div><span>当前库存</span><b>${stock} ${esc(unit)}</b><em>安全库存 ${safety}</em></div>
      <div><span>在途</span><b>${transit} ${esc(unit)}</b><em>在途不参与本次出库</em></div>
      <div><span>建议出库</span><b>${maxIssue} ${esc(unit)}</b><em>${maxIssue < need ? '缺口转采购申请' : '可整单出库'}</em></div>
    </div>
    ${d.note ? `<div class="review-note-box"><span>领用备注</span>${esc(d.note)}</div>` : ''}
    <div class="form-grid" style="margin-top:14px">
      ${field('本次出库数量', inputHtml('issue', maxIssue, { type: 'number', min: 0, max: maxIssue }), `可出 0–${maxIssue} ${unit}；填 0 表示无库存，全部转采购`)}
      ${field('核验备注', inputHtml('note', '', { placeholder: '如 库存仅 9 台，已全部出库，剩余 31 台转采购' }), '', 'wide')}
    </div>
    ${allocTable}
    <div class="alert-line" id="inspect-preview" style="margin-top:14px"></div>`;

    openModal({
      title: '库存核验 · ' + m.name,
      sub: `领用 ${d.id} · ${d.requester || ''} · 库存不足的部分自动转采购申请`,
      width: 720,
      submitText: '确认出库',
      body,
      mounted: root => {
        const input = root.querySelector('#f-issue');
        const box = root.querySelector('#inspect-preview');
        const allocInputs = Array.prototype.slice.call(root.querySelectorAll('[data-alloc]'));
        const readQ = () => {
          const raw = Number(input.value);
          return Math.max(0, Math.min(maxIssue, Number.isFinite(raw) ? Math.round(raw) : 0));
        };
        const readAlloc = () => allocInputs.map((el, i) => {
          const raw = Number(el.value);
          return { lot: pool[i], qty: Math.max(0, Number.isFinite(raw) ? Math.round(raw) : 0) };
        });
        /* 改出库数量 → 重新按先进先出预填批次；改批次 → 只重算成本 */
        const fillAlloc = q => {
          const picks = fifoAllocate(d.sku, q).picks;
          const map = {};
          picks.forEach(p => { map[p.id] = (map[p.id] || 0) + p.qty; });
          allocInputs.forEach((el, i) => { el.value = map[pool[i].id] || 0; });
        };
        const paint = () => {
          const q = readQ();
          const picks = readAlloc().filter(x => x.qty > 0);
          const allocQty = picks.reduce((s, x) => s + x.qty, 0);
          const cost = picks.reduce((s, x) => s + x.qty * (Number(x.lot.price) || 0), 0);
          const after = stock - q;
          const short = need - q;
          const avg = allocQty ? cost / allocQty : 0;
          const matched = allocQty === q && picks.length > 0;
          box.innerHTML = `<b>出库 ${q} ${esc(unit)}${q ? ' · 成本 ' + yuan(cost) + (avg ? ' · 加权单价 ' + yuan(avg) : '') : ''}${short > 0 ? ' · 转采购 ' + short + ' ' + esc(unit) : ' · 整单齐套'}</b>
            <span>${matched
              ? `出库后库存 ${after} ${esc(unit)}，库存金额 ${yuan(Math.max(0, lotInfo.totalValue - cost))}${safety && after < safety ? `，低于安全库存 ${safety}，建议后续补货` : ''}`
              : (q ? `批次分配合计 ${allocQty} ≠ 出库数量 ${q}，请调整批次数量` : '本次不出库，无需分配批次')}</span>`;
        };
        input.addEventListener('input', () => { fillAlloc(readQ()); paint(); });
        allocInputs.forEach(el => el.addEventListener('input', paint));
        fillAlloc(readQ());
        paint();
      },
      onSubmit: fd => {
        const q = fnum(fd, 'issue', -1);
        if (!(q >= 0)) return '请填写本次出库数量（可为 0）';
        if (q > maxIssue) return `出库数量不能超过可出数量 ${maxIssue} ${unit}`;
        const note = fv(fd, 'note');
        const short = need - q;
        const before = stock;

        /* 先把出库量分到批次（默认先进先出），成本 = Σ(本批出库量 × 本批结算价) */
        const picks = [];
        for (let i = 0; i < pool.length; i++) {
          const lot = pool[i];
          const raw = fnum(fd, 'alloc-' + i, 0);
          const n = Number.isFinite(raw) ? Math.round(raw) : 0;
          if (n < 0) return `批次 ${lot.id} 的分配数量不能为负`;
          if (n > lot.remain) return `批次 ${lot.id} 只剩 ${lot.remain} ${unit}，分配 ${n} 超出可用`;
          if (n > 0) picks.push({ id: lot.id, date: lot.date, qty: n, price: Number(lot.price) || 0, opening: !!lot.opening });
        }
        const allocQty = picks.reduce((s, x) => s + x.qty, 0);
        if (allocQty !== q) return `批次分配合计 ${allocQty} ${unit} ≠ 本次出库数量 ${q} ${unit}，请调整批次数量`;
        const cost = picks.reduce((s, x) => s + x.qty * x.price, 0);

        /* 批次台账记已出库量，后续库存金额 = Σ(剩余 × 本批价) */
        picks.filter(x => !x.opening).forEach(x => {
          const r = receipts.filter(y => y.id === x.id)[0];
          if (r) r.issued = (Number(r.issued) || 0) + x.qty;
        });
        persistReceipts();

        m.stock = Math.max(0, before - q);
        persistMaterials();

        d.issuedQty = q;
        d.issuedAt = todayStr;
        d.issuedBy = currentUser().name;
        d.inspectedAt = todayStr;
        d.stockAtCheck = before;
        d.stockAfter = m.stock;
        d.issueBatches = picks.map(x => ({ id: x.id, date: x.date, qty: x.qty, price: x.price }));
        d.issueCost = cost;
        d.issueAvgPrice = q ? cost / q : 0;
        d.inspectNote = note || (short > 0
          ? `库存 ${before}，已出库 ${q}，剩余 ${short} 转采购`
          : `库存充足，出库 ${q}`) + (q ? `；出库成本 ${yuan(cost)}（均价 ${yuan(cost / q)}）` : '');

        if (short > 0) {
          const prId = nextDemandNo('采购');
          /* 出库后仍低于安全库存或可用天数短于交期 → 补货；否则视为研发出样的零星需求 */
          const covAfter = coverage(m);
          const needRestock = (Number(m.stock) || 0) < (Number(m.safety) || 0) || covAfter < (Number(m.leadTime) || 0);
          demands.unshift({
            kind: '采购', purchaseType: needRestock ? '补货采购' : '零星采购',
            id: prId, sku: d.sku, name: materialOf(d.sku).name, qty: short,
            project: d.project, requester: d.requester, dept: d.dept, needBy: d.needBy,
            priority: d.priority || '中', status: '待审批',
            note: `由领用需求 ${d.id} 缺料转采购（核验库存 ${before}，已出库 ${q}${needRestock ? '，出库后低于安全库存' : ''}）`,
            createdAt: todayStr, po: '', sourceId: d.id,
            initiatedBy: currentUser().name, initiatedRole: currentUser().role
          });
          d.purchaseQty = short;
          d.purchaseDemandId = prId;
          d.status = '待采购';
        } else {
          d.status = '已出库';
        }

        persistDemands();
        render();
        toast(short > 0
          ? `领用 ${d.id}：出库 ${q} ${unit}，成本 ${yuan(cost)}，缺料 ${short} ${unit} 已转采购申请 ${d.purchaseDemandId}`
          : `领用 ${d.id} 已出库 ${q} ${unit}，成本 ${yuan(cost)}，库存剩余 ${m.stock} ${unit}`);
        return '';
      }
    });
  }

  /* 需求计划填报 / 编辑：需求方仅本人，采购侧可代录 */
  function openPlanForm(plan) {
    const isEdit = !!plan;
    if (isEdit && !canEditPlan(plan)) return toast('该计划不可修改', true);
    const me = currentUser();
    const selfOnly = me.role === 'requester';
    const months = monthList(7);
    const base = plan ? Object.assign({}, plan) : {
      id: nextNo('FC', plans, 'id', 200),
      sku: materials[0] ? materials[0].sku : '',
      month: months[1],
      qty: 1,
      project: projects[0] ? projects[0].name : '',
      requester: selfOnly ? me.name : '',
      dept: selfOnly ? userDept(me) : '',
      note: ''
    };
    if (months.indexOf(base.month) < 0) months.push(base.month);

    const body = `<div class="form-grid">
      ${field('计划编号', inputHtml('id', base.id, { readonly: true }), '按序生成，用于与需求单、订单对照')}
      ${field('物料', selectHtml('sku', materialOptions(), base.sku))}
      ${field('需求月份', selectHtml('month', months.map(m => ({ value: m, text: m + '（' + monthLabel(m) + '）' })), base.month), '这批物料计划到货、投产的月份')}
      ${field('计划数量', inputHtml('qty', base.qty, { type: 'number', min: 1 }))}
      ${field('项目', selectHtml('project', projectOptions(), base.project))}
      ${field('需求人', inputHtml('requester', base.requester, selfOnly ? { readonly: true } : { placeholder: '如 赵敏' }), selfOnly ? '当前登录人，不可修改' : '代录时请填写实际需求人')}
      ${field('需求部门', inputHtml('dept', base.dept, selfOnly ? { readonly: true } : { placeholder: '如 机器人研发部' }))}
      ${field('备注', inputHtml('note', base.note || '', { placeholder: '用途、批量节奏或不确定因素（选填）' }), '', 'wide')}
    </div>
    <p class="field-note" style="margin:14px 0 0">${selfOnly
      ? '计划用于采购提前备货与合单，不会自动下单；确定要货时请到「我的需求」提交需求单。每月更新一次即可，越接近实际越准。'
      : '采购代录计划同样需填写实际需求人与部门，写入后参与备货建议测算。'}</p>`;

    openModal({
      title: isEdit ? '修改需求计划' : '填报需求计划',
      sub: selfOnly ? '需求方入口 · 仅可维护本人计划' : '采购代录入口 · 代需求方提报月度计划',
      submitText: isEdit ? '保存修改' : '提交计划',
      body,
      onSubmit: fd => {
        const id = fv(fd, 'id');
        if (!id) return '计划编号生成失败，请重试';
        if (plans.some(x => x !== plan && x.id === id)) return `计划编号「${id}」已存在`;
        const sku = fv(fd, 'sku');
        if (!matMap[sku]) return '请选择物料';
        const month = fv(fd, 'month');
        if (!/^\d{4}-\d{2}$/.test(month)) return '请选择需求月份';
        const qty = fnum(fd, 'qty', 0);
        if (!(qty > 0)) return '计划数量需大于 0';
        const requester = selfOnly ? me.name : fv(fd, 'requester');
        if (!requester) return '请填写需求人';
        const dup = plans.some(x => x !== plan && x.sku === sku && x.month === month && x.requester === requester);
        if (dup) return `${materialOf(sku).name} 在 ${month} 已有 ${requester} 的计划，请直接修改那一条`;
        const data = {
          id, sku, month, qty,
          project: fv(fd, 'project'),
          requester, dept: selfOnly ? userDept(me) : fv(fd, 'dept'),
          note: fv(fd, 'note'),
          updatedAt: todayStr
        };
        if (plan) Object.assign(plan, data);
        else plans.unshift(data);
        persistPlans();
        render();
        toast(plan ? '计划已更新' : `计划 ${id} 已提交，采购将据此备货`);
        return '';
      }
    });
  }

  /* 批量填报计划：一张物料表或一个 BOM，按月一次提报多个物料 */
  function openPlanBatchForm() {
    const me = currentUser();
    const selfOnly = me.role === 'requester';
    const months = monthList(7);
    const base = {
      month: months[1],
      project: projects[0] ? projects[0].name : '',
      requester: selfOnly ? me.name : '',
      dept: selfOnly ? userDept(me) : '',
      note: ''
    };
    let editor = null;

    const body = `<div class="tabs mode-tabs">
        <button type="button" class="tab active" data-bmode="list">物料表</button>
        <button type="button" class="tab" data-bmode="bom">BOM 表</button>
      </div>
      <div class="form-grid" style="margin-top:14px">
        ${field('需求月份', selectHtml('month', months.map(m => ({ value: m, text: m + '（' + monthLabel(m) + '）' })), base.month), '这批物料计划投产 / 到货的月份')}
        ${field('项目', selectHtml('project', projectOptions(), base.project))}
        ${field('需求人', inputHtml('requester', base.requester, selfOnly ? { readonly: true } : { placeholder: '如 赵敏' }), selfOnly ? '当前登录人，不可修改' : '代录时请填写实际需求人')}
        ${field('需求部门', inputHtml('dept', base.dept, selfOnly ? { readonly: true } : { placeholder: '如 机器人研发部' }))}
        ${field('整机台数', inputHtml('build', 1, { type: 'number', min: 1 }), '仅 BOM 模式使用：数量 = 台数 × 单机用量')}
        ${field('备注', inputHtml('note', base.note, { placeholder: '用途、批量节奏或不确定因素（选填）' }), '', 'wide')}
      </div>
      <div class="form-sub-title" style="margin-top:18px">物料清单</div>
      ${lineEditorHtml(3)}
      <p class="field-note" style="margin:12px 0 0">一个物料 × 一个月只保留一条计划；已有计划的物料请到台账修改那一条。</p>`;

    openModal({
      title: selfOnly ? '批量提报计划（物料表 / BOM）' : '批量填报计划（物料表 / BOM）',
      sub: selfOnly ? '需求方入口 · 仅可维护本人计划' : '采购代录入口 · 代需求方提报月度计划',
      submitText: '提交计划',
      width: 880,
      body,
      mounted: root => { editor = mountLineEditor(root); },
      onSubmit: fd => {
        const got = collectLines(editor);
        if (got.error) return got.error;
        const month = fv(fd, 'month');
        if (!/^\d{4}-\d{2}$/.test(month)) return '请选择需求月份';
        const requester = selfOnly ? me.name : fv(fd, 'requester');
        if (!requester) return '请填写需求人';
        const conflict = got.lines.filter(l => plans.some(p => p.sku === l.sku && p.month === month && p.requester === requester))[0];
        if (conflict) return `${materialOf(conflict.sku).name} 在 ${month} 已有 ${requester} 的计划，请到台账修改那一条`;
        const group = nextBatchNo(plans);
        got.lines.forEach(l => {
          plans.unshift({
            id: nextNo('FC', plans, 'id', 200),
            sku: l.sku, month, qty: l.qty,
            project: fv(fd, 'project'),
            requester, dept: selfOnly ? userDept(me) : fv(fd, 'dept'),
            note: fv(fd, 'note'),
            updatedAt: todayStr, group
          });
        });
        persistPlans();
        render();
        toast(`已提报 ${got.lines.length} 条计划 · 批次 ${group}`);
        return '';
      }
    });
  }

  /* 供应商录入 / 编辑 */
  function openSupplierForm(supplier) {
    const isEdit = !!supplier;
    const base = supplier ? Object.assign({}, supplier) : {
      name: '',
      category: D.categories[0],
      level: 'B',
      status: '合作中',
      onTime: 90,
      quality: 98,
      amount: 0,
      leadTime: 30,
      region: ''
    };

    const body = `<div class="form-grid">
      ${field('供应商名称', inputHtml('name', base.name, { placeholder: '如 绿的谐波' }))}
      ${field('主要品类', selectHtml('category', D.categories, base.category))}
      ${field('评级', selectHtml('level', D.supplierLevels, base.level), 'C 级或准时率低于 82% 自动进入风险预警')}
      ${field('合作状态', selectHtml('status', D.supplierStatuses, base.status || '合作中'))}
      ${field('准时交付率（%）', inputHtml('onTime', base.onTime, { type: 'number', min: 0, max: 100, step: '0.1' }))}
      ${field('来料合格率（%）', inputHtml('quality', base.quality, { type: 'number', min: 0, max: 100, step: '0.1' }))}
      ${field('本年采购额（万）', inputHtml('amount', base.amount, { type: 'number', min: 0, step: '1' }))}
      ${field('标准交期（天）', inputHtml('leadTime', base.leadTime, { type: 'number', min: 1 }))}
      ${field('地区', inputHtml('region', base.region, { placeholder: '如 苏州' }))}
    </div>
    <p class="field-note" style="margin:14px 0 0">评级与准时率会参与总览准时交付率、风险预警与订单录入的供应商选项。</p>`;

    openModal({
      title: isEdit ? '编辑供应商' : '录入供应商',
      sub: isEdit ? '修改名称会同步更新引用该供应商的订单与物料' : '录入后即可在订单与需求中选择',
      submitText: isEdit ? '保存修改' : '录入供应商',
      body,
      onSubmit: fd => {
        const name = fv(fd, 'name');
        if (!name) return '请填写供应商名称';
        if (suppliers.some(x => x !== supplier && x.name === name)) return `供应商「${name}」已存在`;
        const onTime = fnum(fd, 'onTime', NaN);
        const quality = fnum(fd, 'quality', NaN);
        if (!(onTime >= 0 && onTime <= 100)) return '准时交付率需在 0–100 之间';
        if (!(quality >= 0 && quality <= 100)) return '来料合格率需在 0–100 之间';
        const leadTime = fnum(fd, 'leadTime', 0);
        if (!(leadTime > 0)) return '标准交期需大于 0';

        const data = {
          name,
          category: fv(fd, 'category'),
          level: D.supplierLevels.indexOf(fv(fd, 'level')) >= 0 ? fv(fd, 'level') : 'B',
          status: D.supplierStatuses.indexOf(fv(fd, 'status')) >= 0 ? fv(fd, 'status') : '合作中',
          onTime, quality,
          amount: fnum(fd, 'amount', 0),
          leadTime,
          region: fv(fd, 'region')
        };

        if (supplier) {
          const oldName = supplier.name;
          Object.assign(supplier, data);
          if (oldName !== name) {
            orders.forEach(o => { if (o.supplier === oldName) o.supplier = name; });
            materials.forEach(m => { if (m.supplier === oldName) m.supplier = name; });
            persist();
            persistMaterials();
          }
          persistSuppliers();
          toast(`供应商 ${name} 已更新`);
        } else {
          suppliers.push(data);
          persistSuppliers();
          toast(`供应商 ${name} 已录入`);
        }
        render();
        return '';
      }
    });
  }

  const findOrder = po => orders.filter(o => o.po === po)[0];
  const findDemand = id => demands.filter(d => d.id === id)[0];
  const findSupplier = name => suppliers.filter(s => s.name === name)[0];

  /* 物料库存物品录入 / 编辑 */
  function openMaterialForm(material) {
    const isEdit = !!material;
    const base = material ? Object.assign({}, material) : {
      sku: '', name: '', category: '其他', unit: '件',
      supplier: (suppliers.filter(s => s.status !== '暂停合作')[0] || suppliers[0] || {}).name || '',
      leadTime: 30, stock: 0, transit: 0, consume30: 0,
      price: 0, location: '待分配', singleSource: false
    };
    base.consume30 = isEdit ? consume30Of(material) : 0;
    const supOptions = [{ value: '', text: '未指定' }].concat(suppliers.map(s => ({ value: s.name, text: s.name })));

    const body = `<div class="form-grid">
      ${field('物料编码', isEdit
        ? `<input class="input" value="${esc(material.sku)}" disabled />`
        : inputHtml('sku', '', { placeholder: '如 JT-1009' }),
      isEdit ? '编码已关联订单，不可修改' : '唯一编码，建议沿用采购平台编码')}
      ${field('物料名称', inputHtml('name', base.name, { placeholder: '如 谐波减速器 CSD-25' }))}
      ${field('品类', selectHtml('category', D.categories, base.category))}
      ${field('单位', inputHtml('unit', base.unit))}
      ${field('供应商', selectHtml('supplier', supOptions, base.supplier), '作为首选货源，可在货源清单里补充其他供应商')}
      ${field('采购交期（天）', inputHtml('leadTime', base.leadTime, { type: 'number', min: 1 }), '首选货源的交期，影响安全库存与到货推算')}
      ${field('当前库存', inputHtml('stock', base.stock, { type: 'number', min: 0 }))}
      ${field('在途数量', inputHtml('transit', base.transit, { type: 'number', min: 0 }))}
      ${field('近 30 天消耗量', inputHtml('consume30', base.consume30, { type: 'number', min: 0 }), '用于算日均消耗与建议安全库存，暂未统计时填 0')}
      ${field('单价（元）', inputHtml('price', base.price, { type: 'number', min: 0, step: '0.01' }))}
      ${field('库位', inputHtml('location', base.location, { placeholder: '如 A1-03' }))}
    </div>
    <p class="field-note" style="margin:14px 0 0">安全库存不在录入时填写：先录入消耗量，再到「安全库存测算」按日均与交期测算后设定。单一来源由货源数量自动判定（只有 1 家货源即风险），可在「货源清单」增删供应商。</p>`;

    openModal({
      title: isEdit ? '编辑物料' : '录入库存物料',
      sub: isEdit ? '修改消耗量后，安全库存建议会同步变化' : '先录入库存物品，再测算安全库存',
      submitText: isEdit ? '保存修改' : '录入物料',
      body,
      onSubmit: fd => {
        const sku = isEdit ? material.sku : fv(fd, 'sku');
        if (!sku) return '请填写物料编码';
        if (!isEdit && matMap[sku]) return `物料编码「${sku}」已存在`;
        const name = fv(fd, 'name');
        if (!name) return '请填写物料名称';
        const leadTime = fnum(fd, 'leadTime', 0);
        if (!(leadTime > 0)) return '采购交期需大于 0';
        const stock = fnum(fd, 'stock', 0);
        if (!(stock >= 0)) return '当前库存不能为负';
        const transit = fnum(fd, 'transit', 0);
        if (!(transit >= 0)) return '在途数量不能为负';
        const consume30 = fnum(fd, 'consume30', 0);
        if (!(consume30 >= 0)) return '近 30 天消耗量不能为负';
        const price = fnum(fd, 'price', 0);
        if (!(price >= 0)) return '单价不能为负';

        const data = {
          sku, name,
          category: fv(fd, 'category') || '其他',
          unit: fv(fd, 'unit') || '件',
          supplier: fv(fd, 'supplier'),
          leadTime, stock, transit, consume30,
          dailyUsage: consume30 > 0 ? Math.round((consume30 / 30) * 100) / 100 : 0,
          price,
          location: fv(fd, 'location') || '待分配'
        };

        if (material) {
          Object.assign(material, data);
          persistMaterials();
          applyMaterialPrimary(sku, data);
          render();
          toast(`物料 ${name} 已更新`);
        } else {
          materials.push(Object.assign({ safety: 0, singleSource: true }, data));
          rebuildMatMap();
          persistMaterials();
          applyMaterialPrimary(sku, data);
          render();
          toast(`物料 ${name} 已录入，可在货源清单补充其他供应商`);
        }
        return '';
      }
    });
  }

  /* 货源录入 / 编辑：物料 × 供应商 */
  function openSourceForm(sku, source) {
    const isEdit = !!source;
    const base = source ? Object.assign({}, source) : {
      sku: sku || (materials[0] ? materials[0].sku : ''),
      supplier: '', prefer: true, price: 0, leadTime: 30, vendorSku: ''
    };
    if (!base.sku) return toast('请先录入库存物料', true);

    const optionsFor = (targetSku, current) => {
      const taken = sources.filter(s => s !== source && s.sku === targetSku).map(s => s.supplier);
      const list = suppliers.filter(s => taken.indexOf(s.name) < 0)
        .map(s => ({ value: s.name, text: s.name + (s.status === '暂停合作' ? '（暂停合作）' : '') }));
      if (current && !list.some(o => o.value === current)) {
        list.push({ value: current, text: current + '（当前值）' });
      }
      return list;
    };

    const body = `<div class="form-grid">
      ${field('物料', selectHtml('sku', materialOptions(), base.sku))}
      ${field('供应商', selectHtml('supplier', optionsFor(base.sku, base.supplier), base.supplier), '只列尚未备案到该物料的供应商')}
      ${field('定位', selectHtml('prefer', [{ value: '是', text: '首选（默认带出）' }, { value: '否', text: '备选' }], base.prefer ? '是' : '否'), '首选会回写物料的默认供应商、交期与单价')}
      ${field('采购交期（天）', inputHtml('leadTime', base.leadTime, { type: 'number', min: 1 }))}
      ${field('协议价（元）', inputHtml('price', base.price, { type: 'number', min: 0, step: '0.01' }))}
      ${field('供应商料号', inputHtml('vendorSku', base.vendorSku || '', { placeholder: '选填，供应商侧编码' }))}
    </div>
    <p class="field-note" style="margin:14px 0 0">同一个物料可备案多家供应商，换源前可对比协议价与交期；只有 1 家货源即视为单一来源风险。</p>`;

    openModal({
      title: isEdit ? '编辑货源 · ' + base.sku : '添加货源',
      sub: '物料 × 供应商，一条货源就是一个可选供货渠道',
      submitText: isEdit ? '保存修改' : '添加货源',
      body,
      mounted: root => {
        const skuSel = root.querySelector('#f-sku');
        const supSel = root.querySelector('#f-supplier');
        skuSel.addEventListener('change', () => {
          const opts = optionsFor(skuSel.value, '');
          fillSelect(supSel, opts, opts.length ? opts[0].value : '');
        });
      },
      onSubmit: fd => {
        const targetSku = fv(fd, 'sku');
        if (!matMap[targetSku]) return '请选择物料';
        const supplier = fv(fd, 'supplier');
        if (!supplier) return '请选择供应商（可先在供应商页录入）';
        if (sources.some(s => s !== source && s.sku === targetSku && s.supplier === supplier)) {
          return `供应商「${supplier}」已在该物料货源中`;
        }
        const leadTime = fnum(fd, 'leadTime', 0);
        if (!(leadTime > 0)) return '采购交期需大于 0';
        const price = fnum(fd, 'price', -1);
        if (price < 0) return '协议价不能为负';

        const data = {
          sku: targetSku,
          supplier,
          prefer: fv(fd, 'prefer') === '是',
          price,
          leadTime,
          vendorSku: fv(fd, 'vendorSku')
        };

        let row = source;
        if (row) Object.assign(row, data);
        else { row = Object.assign({}, data); sources.push(row); }

        /* 同一物料只保留一个首选 */
        if (row.prefer) {
          sources.forEach(s => { if (s !== row && s.sku === targetSku) s.prefer = false; });
        } else if (!sources.some(s => s !== row && s.sku === targetSku && s.prefer)) {
          row.prefer = true;
        }

        persistSources();
        syncMaterialFromSources(targetSku);
        render();
        toast(`已保存 ${targetSku} × ${supplier} 的货源`);
        return '';
      }
    });
  }

  /* 设定 / 调整安全库存（记录原因与时间） */
  function openSafetyForm(material) {
    if (!material) return;
    const s = safetySuggest(material);
    const unit = material.unit || '件';
    const has = Number(material.safety) > 0;
    const reasons = ['采用测算建议', '需求波动加大', '供应商交期不稳', '项目备料', '资金占用优化', '其他'];

    const body = `<div class="form-grid">
      ${field('安全库存', `<div class="input-row">${inputHtml('safety', has ? material.safety : s.suggest, { type: 'number', min: 0 })}<button type="button" class="link-btn" id="fill-suggest">用建议值 ${s.suggest}</button></div>`, `建议 ${s.suggest} ${unit} · 日均 ${s.daily.toFixed(2)} × 交期 ${s.lead} 天 × ${s.buffer}%`)}
      ${field('调整原因', selectHtml('reason', reasons, '采用测算建议'))}
      ${field('备注', inputHtml('note', '', { placeholder: '选填，如 H1 量产备料' }), '', 'wide')}
    </div>
    <p class="field-note" style="margin:14px 0 0">
      当前库存 ${material.stock} ${esc(unit)}，在途 ${material.transit || 0} ${esc(unit)}，建议补货点 ${s.reorder} ${esc(unit)}。
      设定后会在物料上记录调整时间与原因，便于复核。
    </p>`;

    openModal({
      title: (has ? '调整安全库存 · ' : '设定安全库存 · ') + material.name,
      sub: `日均消耗 ${s.daily.toFixed(2)} ${esc(unit)} · 采购交期 ${s.lead} 天 · 缓冲 ${s.buffer}%`,
      width: 560,
      submitText: '保存设定',
      body,
      mounted: root => {
        const btn = root.querySelector('#fill-suggest');
        if (btn) btn.addEventListener('click', () => {
          const input = root.querySelector('#f-safety');
          if (input) { input.value = s.suggest; input.focus(); }
        });
      },
      onSubmit: fd => {
        const safety = fnum(fd, 'safety', NaN);
        if (!(safety >= 0)) return '安全库存需为不小于 0 的数字';
        const reason = fv(fd, 'reason') || '手工调整';
        const note = fv(fd, 'note');
        material.safety = Math.round(safety);
        material.safetyNote = reason + (note ? ' · ' + note : '');
        material.safetyUpdated = todayStr;
        persistMaterials();
        render();
        toast(`${material.name} 安全库存已设为 ${material.safety} ${unit}`);
        return '';
      }
    });
  }

  /* 库存占用的项目明细：库存不挂项目，这里只解释“池子里还剩多少、被谁占着” */
  function openAllocDetail(sku) {
    const m = matMap[sku];
    if (!m) return;
    const unit = m.unit || '件';
    const stock = Number(m.stock) || 0;
    const alloc = allocationsOf(sku);
    const allocQty = alloc.reduce((s, g) => s + g.qty, 0);
    const avail = Math.max(0, stock - allocQty);
    const pending = pendingInspectRows(sku);
    const groups = alloc.length ? alloc.map(g => `<div class="review-batch">
        <div class="review-batch-head"><b>${esc(g.project)}</b><span>占用 ${g.qty} ${esc(unit)}</span></div>
        ${g.rows.map(r => `<div class="alloc-row">
          <span class="mono">${esc(r.id)}</span>
          <span>${esc(r.type)}</span>
          <span class="num">${r.qty} ${esc(unit)}</span>
          <span>期望 ${esc(r.needBy || '—')}</span>
          <span>${badge(r.status, DEMAND_TONE[r.status] || 'b-gray')}</span>
        </div>`).join('')}
      </div>`).join('') : '<p class="field-note">当前没有已审批 / 已转订单的承诺量，库存全部可用。</p>';

    const body = `<div class="stat-line">
        <div>现有库存<b>${stock} ${esc(unit)}</b></div>
        <div>项目占用<b>${allocQty}</b></div>
        <div>可用<b class="${avail < (Number(m.safety) || 0) ? 't-warn' : ''}">${avail} ${esc(unit)}</b></div>
        <div>待核验领用<b>${pending.length} 条</b></div>
      </div>
      <div style="margin-top:12px">${groups}</div>
      <p class="field-note" style="margin:14px 0 0">
        库存是物料级公共池，不按项目归属；这里的占用只算「已审批 / 已转订单但尚未到货」的承诺量，到货或出库后自动释放。
        待核验的领用单尚未占用库存（仓库可能打回或库存不足）。
      </p>`;

    openModal({
      title: '项目占用 · ' + m.name,
      sub: `${m.sku} · 库存 ${stock} ${unit} · 占用 ${allocQty} · 可用 ${avail}`,
      width: 660,
      submitText: '知道了',
      body,
      onSubmit: () => ''
    });
  }

  /* 批次成本明细：每一批的剩余量 × 该批结算价 = 该批库存金额，加起来就是库存总价 */
  function openBatchDetail(sku) {
    const m = matMap[sku];
    if (!m) return;
    const unit = m.unit || '件';
    const v = batchLots(sku);
    const rows = v.lots.map(l => `<div class="lot-row">
        <span class="mono">${esc(l.id)}</span>
        <span>${esc(l.date || '—')}<div class="sub">${esc(l.po || '无订单')}${l.supplier ? ' · ' + esc(l.supplier) : ''}</div></span>
        <span class="num">${l.qty}</span>
        <span class="num">${l.qty - l.remain}</span>
        <span class="num"><b>${l.remain}</b></span>
        <span class="num">${l.price ? yuan(l.price) : '—'}</span>
        <span class="num">${yuan(l.remain * l.price)}</span>
      </div>`).join('');
    const openRow = v.openingQty > 0 ? `<div class="lot-row">
        <span class="mono">期初</span>
        <span>无入库批次<div class="sub">按物料参考价计价</div></span>
        <span class="num">—</span>
        <span class="num">—</span>
        <span class="num"><b>${v.openingQty}</b></span>
        <span class="num">${v.openingPrice ? yuan(v.openingPrice) : '—'}</span>
        <span class="num">${yuan(v.openingValue)}</span>
      </div>` : '';
    const table = rows || openRow
      ? `<div class="review-batch">
          <div class="lot-row lot-head"><span>批次</span><span>入库日 / 来源</span><span class="num">入库</span><span class="num">已出</span><span class="num">剩余</span><span class="num">结算价</span><span class="num">金额</span></div>
          ${rows}${openRow}
        </div>`
      : '<p class="field-note">当前没有库存批次，库存为 0。</p>';

    const body = `<div class="stat-line">
        <div>库存数量<b>${v.totalQty} ${esc(unit)}</b></div>
        <div>库存金额<b>${yuan(v.totalValue)}</b></div>
        <div>加权均价<b>${v.totalQty ? yuan(v.avgPrice) : '—'}</b></div>
        <div>批次数<b>${v.lots.length + (v.openingQty > 0 ? 1 : 0)}</b></div>
      </div>
      <div style="margin-top:12px">${table}</div>
      <p class="field-note" style="margin:14px 0 0">
        库存金额 = Σ（各批次剩余 × 该批结算价），不按物料参考价统一计价；出库时按所选（默认先进先出）批次结转成本，不同批次出库成本不同。
        早期出库没有登记批次的，按先进先出从最早批次匀扣；库存多于批次剩余的部分视为「期初库存」，按参考价计价。
      </p>`;

    openModal({
      title: '库存批次与成本 · ' + m.name,
      sub: `${m.sku} · 库存 ${v.totalQty} ${unit} · 金额 ${yuan(v.totalValue)} · 均价 ${v.totalQty ? yuan(v.avgPrice) : '—'}`,
      width: 780,
      submitText: '知道了',
      body,
      onSubmit: () => ''
    });
  }

  /* 已出库清单（库存页签）：筛选条件只影响列表、统计与导出，不改账 */
  function issueFilter() {
    const from = state.issueFrom, to = state.issueTo;
    const dept = state.issueDept, project = state.issueProject;
    const q = String(state.issueQ || '').trim().toLowerCase();
    return issueRows().filter(r => {
      if (from && !(r.date && r.date >= from)) return false;
      if (to && !(r.date && r.date <= to)) return false;
      if (dept && dept !== '全部' && r.dept !== dept) return false;
      if (project && project !== '全部' && r.project !== project) return false;
      if (!q) return true;
      return [r.demandId, r.name, r.sku, r.requester, r.dept, r.project, r.batch, r.issuer]
        .join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  function issueExportLabel() {
    const from = state.issueFrom, to = state.issueTo;
    return from || to ? `${from || '最早'}至${to || todayStr}` : todayStr;
  }
  function issueStatItems(s) {
    return `<div>出库单<b>${s.orderCount}</b></div>
      <div>出库批次行<b>${s.rows.length}</b></div>
      <div>出库数量<b>${nf.format(s.qty)}</b></div>
      <div>已出库总价<b>${yuan(s.amount)}</b></div>
      <div>未登记成本<b class="${s.unpriced ? 't-warn' : ''}">${s.unpriced}</b></div>`;
  }
  function issueSubText(s) {
    return `按出库批次结算价结转成本：${s.orderCount} 张领用单 · ${s.rows.length} 行 · 合计 <b>${yuan(s.amount)}</b>`
      + (s.unpriced ? `；另有 ${s.unpriced} 条早期出库未登记批次与成本，金额未计入` : '');
  }
  function issueRowsHtml(rows) {
    const seen = {};
    return rows.map(r => {
      /* 一张领用单可能跨多个批次：单据按单打印，只在首行放入口 */
      const dup = !!seen[r.demandId];
      seen[r.demandId] = 1;
      const trail = dup ? '' : printTrail(demands.filter(x => x.id === r.demandId)[0]);
      return `<tr class="${r.priced ? '' : 'row-muted'}">
        <td>${esc(r.date || '—')}</td>
        <td><span class="mono">${esc(r.demandId)}</span><div class="sub">${esc(r.project)}</div></td>
        <td>
          <div class="cell-name">
            <span>${esc(r.name)}</span>
            <span class="sub">${esc(r.sku)}</span>
          </div>
        </td>
        <td>${r.batch
          ? `<span class="mono">${esc(r.batch)}</span><div class="sub">入库 ${esc(r.batchDate || '—')}</div>`
          : '<span class="t-warn">未登记批次</span><div class="sub">成本待补录</div>'}</td>
        <td class="num">${r.priced ? yuan(r.price) : '<span class="muted">—</span>'}</td>
        <td class="num">${r.qty} <span class="sub">${esc(r.unit)}</span></td>
        <td class="num"><b>${r.priced ? yuan(r.amount) : '<span class="muted">—</span>'}</b></td>
        <td>${esc(r.requester || '—')}<div class="sub">${esc(r.dept || '—')}</div></td>
        <td>${esc(r.issuer || '—')}</td>
        <td class="actions">${dup ? '' : `<button class="link-btn" data-act="print-issue" data-id="${esc(r.demandId)}">打印出库单</button>${trail ? `<div class="sub">${esc(trail)}</div>` : ''}`}</td>
      </tr>`;
    }).join('');
  }
  function issueFootHtml(s) {
    if (!s.rows.length) return '';
    return `<tr>
        <td colspan="5">合计 ${s.orderCount} 张领用单 · ${s.rows.length} 行出库记录</td>
        <td class="num"><b>${nf.format(s.qty)}</b></td>
        <td class="num"><b>${yuan(s.amount)}</b></td>
        <td colspan="3"></td>
      </tr>`;
  }
  function issueFilterOptions(list) {
    return Array.from(new Set(list.filter(Boolean))).sort();
  }
  function renderIssueLedger() {
    const all = issueRows();
    const depts = issueFilterOptions(all.map(r => r.dept));
    const projects = issueFilterOptions(all.map(r => r.project));
    const rows = issueFilter();
    const s = issueSummary(rows);
    const opt = (v, cur) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(v)}</option>`;
    return `
      <div class="stat-line" id="issue-stats">${issueStatItems(s)}</div>
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">已出库清单</div>
            <div class="card-sub" id="issue-sub">${issueSubText(s)}</div>
          </div>
          <button class="btn btn-primary" id="btn-issue-export" style="align-self:center;flex:0 0 auto"${s.rows.length ? '' : ' disabled'}>导出清单 CSV</button>
        </div>
        <div class="issue-filter">
          <label>开始日期<input class="input" type="date" id="issue-from" value="${esc(state.issueFrom)}" /></label>
          <label>结束日期<input class="input" type="date" id="issue-to" value="${esc(state.issueTo)}" /></label>
          <label>需求部门<select class="input" id="issue-dept">${opt('全部', state.issueDept)}${depts.map(d => opt(d, state.issueDept)).join('')}</select></label>
          <label>项目<select class="input" id="issue-project">${opt('全部', state.issueProject)}${projects.map(p => opt(p, state.issueProject)).join('')}</select></label>
          <label>关键字<input class="input" type="search" id="issue-search" placeholder="领用单 / 物料 / 申请人 / 发放人 / 批次" value="${esc(state.issueQ)}" /></label>
          <button class="btn" id="btn-issue-reset" style="margin-left:auto">重置筛选</button>
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>出库日期</th>
                <th>领用单 / 项目</th>
                <th>物料</th>
                <th>出库批次 / 入库日</th>
                <th class="num">结算单价</th>
                <th class="num">数量</th>
                <th class="num">金额</th>
                <th>申请人 / 部门</th>
                <th>发放人</th>
                <th>凭证（签字归档）</th>
              </tr>
            </thead>
            <tbody id="issue-tbody">${issueRowsHtml(rows) || emptyRow(10, '没有符合筛选条件的出库记录，调整日期或部门再试')}</tbody>
            <tfoot id="issue-tfoot">${issueFootHtml(s)}</tfoot>
          </table>
        </div>
        <p class="field-note" style="margin:12px 0 0">导出的 CSV 与当前筛选一致，含出库日期、领用单号、项目、物料、出库批次、结算单价、出库数量、出库金额、申请人、申请部门、发放人与备注，可直接用于财务对账。点「打印出库单」按领用单生成 A4 出库凭证，带领用人 / 发放人 / 部门负责人签字栏，签字后仓库归档；每次打印都会记录时间与打印人。</p>
      </div>`;
  }
  /* 筛选只刷新清单主体，保留搜索框焦点 */
  function refreshIssueTable() {
    const rows = issueFilter();
    const s = issueSummary(rows);
    const tbody = document.getElementById('issue-tbody');
    if (tbody) tbody.innerHTML = issueRowsHtml(rows) || emptyRow(10, '没有符合筛选条件的出库记录，调整日期或部门再试');
    const tfoot = document.getElementById('issue-tfoot');
    if (tfoot) tfoot.innerHTML = issueFootHtml(s);
    const stats = document.getElementById('issue-stats');
    if (stats) stats.innerHTML = issueStatItems(s);
    const sub = document.getElementById('issue-sub');
    if (sub) sub.innerHTML = issueSubText(s);
    const btn = document.getElementById('btn-issue-export');
    if (btn) btn.disabled = !s.rows.length;
  }

  function handleAction(act, id, ds) {
    const P = perms();
    if (act === 'alloc-detail') {
      openAllocDetail(id);
      return;
    }
    if (act === 'batch-detail') {
      openBatchDetail(id);
      return;
    }
    if (act === 'print-issue') {
      const d = demands.filter(x => x.id === id)[0];
      if (!d) return;
      const html = issuePrintSheet(id);
      if (!html) return toast('该领用单还没有出库记录，暂不能打印出库单', true);
      recordPrint(d, persistDemands);
      printSheet(`物料领用出库单_${id}`, html);
      refreshIssueTable();
      toast(`已生成出库单 ${id}，打印后请交领用人签字交付仓库归档`);
      return;
    }
    if (act === 'print-receipt') {
      const r = receipts.filter(x => x.id === id)[0];
      if (!r) return;
      const html = receiptPrintSheet(id);
      if (!html) return toast('未找到该验收批次，无法打印验收单', true);
      recordPrint(r, persistReceipts);
      printSheet(`物料到货验收单_${id}`, html);
      render();
      toast(`已生成验收单 ${id}，打印后请交仓库与技术验收人签字归档`);
      return;
    }
    if (act === 'edit-order') {
      if (!P.orderEdit) return toast('当前身份无订单编辑权限', true);
      const o = findOrder(id);
      if (o) openOrderForm(o);
    } else if (act === 'receive-order') {
      if (!P.receiptEdit) return toast('到货验收由仓库执行，当前身份无验收权限', true);
      if (currentUser().role === 'buyer') return toast('采购不能验收本人经办的订单，请由仓库验收', true);
      const o = findOrder(id);
      if (!o) return;
      if (o.status === '审批中') return toast('订单尚未下单，暂不能验收', true);
      if (o.status === '已关闭') return toast('订单已关闭，不能验收', true);
      if ((Number(o.received) || 0) >= (Number(o.qty) || 0)) return toast('该订单已全部到货', true);
      openReceiptForm(o);
    } else if (act === 'price-trend') {
      openPriceTrend(id);
    } else if (act === 'replenish-material') {
      if (!P.stockReplenish) return toast('补货申请由仓库按库存缺口发起', true);
      const m = matMap[id];
      if (!m) return;
      const cov = coverage(m);
      const lead = Number(m.leadTime) || 0;
      const why = [];
      if ((Number(m.stock) || 0) < (Number(m.safety) || 0)) why.push(`库存 ${m.stock} 低于安全库存 ${m.safety}`);
      if (cov < lead) why.push(`可用覆盖 ${cov} 天 < 交期 ${lead} 天`);
      const me = currentUser();
      openDemandForm(null, {
        kind: '采购',
        purchaseType: '补货采购',
        sku: m.sku,
        qty: replenishQty(m),
        project: '',
        requester: me.name,
        dept: userDept(me),
        needBy: addDays(todayStr, lead || 30),
        priority: cov < lead ? '高' : '中',
        note: why.length
          ? `补货申请：${why.join('，')}；建议补足到安全库存 + 一个交期用量`
          : '补货申请：按安全库存与交期用量测算'
      });
    } else if (act === 'edit-demand') {
      if (!P.demandEdit) return toast('当前身份无需求编辑权限', true);
      const d = findDemand(id);
      if (!d) return;
      if (!canEditDemand(d)) return toast('该需求已进入采购流程，如需调整请联系采购', true);
      openDemandForm(d);
    } else if (act === 'review-demand') {
      if (!P.demandApprove) return toast('当前身份无需求审批权限', true);
      const d = findDemand(id);
      if (!d) return;
      if (kindOf(d) === '领用') return toast('领用单由仓库核验库存，不需要采购审批', true);
      if (d.status !== '待审批') return toast(`需求 ${d.id} 当前为「${d.status}」，无需审批`, true);
      /* 审批人不能是发起人：自己发起自己批准等于无人把关（发起人缺失时退回需求人） */
      if ((d.initiatedBy || d.requester) === currentUser().name) {
        return toast(isEmergency(d)
          ? '不能审批本人发起的紧急采购，请转他人初审'
          : '不能审批本人发起的采购申请，请转他人审批', true);
      }
      openDemandReview(d);
    } else if (act === 'review-emergency') {
      if (!P.emergencyApprove) return toast('仅管理员可对紧急采购做终审复核', true);
      const d = findDemand(id);
      if (!d) return;
      if (!isEmergency(d)) return toast('该单不是紧急采购，无需复核', true);
      if (d.status !== '待复核') return toast(`该单当前为「${d.status}」，无需复核`, true);
      if ((d.initiatedBy || d.requester) === currentUser().name) return toast('不能复核本人发起的紧急采购，请另找人复核', true);
      openDemandReview(d, 'emergency');
    } else if (act === 'review-batch') {
      if (!P.demandApprove) return toast('当前身份无需求审批权限', true);
      const all = demands.filter(d => d.group === id && kindOf(d) === '采购' && d.status === '待审批');
      if (!all.length) return toast('该批次没有待审批的采购申请');
      /* 本人发起的行不能进批次审批，避免整批夹带自批 */
      const rows = all.filter(d => (d.initiatedBy || d.requester) !== currentUser().name);
      if (!rows.length) return toast('该批次均为你本人发起，不能自审自批', true);
      openDemandReview(rows);
    } else if (act === 'convert-demand') {
      if (!P.demandConvert) return toast('当前身份无转订单权限', true);
      const d = findDemand(id);
      if (!d) return;
      if (kindOf(d) === '领用') return toast('领用单不需要转订单，库存不足会自动生成采购申请', true);
      if (d.po) return toast(`该需求已转为订单 ${d.po}`, true);
      if (d.status !== '已审批') return toast('请先审批通过后再转采购订单', true);
      openOrderForm(null, d);
    } else if (act === 'close-demand') {
      if (!P.demandApprove) return toast('当前身份无需求关闭权限', true);
      const d = findDemand(id);
      if (!d) return;
      if (kindOf(d) === '领用') return toast('领用单无需关闭，出库或转采购后自动结束', true);
      if (d.status === '已转订单') return toast('已转订单的需求请通过订单流程处理', true);
      if (d.status === '已关闭') return toast('该需求已关闭', true);
      d.status = '已关闭';
      persistDemands();
      render();
      toast(`需求 ${d.id} 已关闭`);
    } else if (act === 'inspect-demand') {
      if (!P.demandInspect) return toast('当前身份无库存核验权限', true);
      openInspectForm(findDemand(id));
    } else if (act === 'return-requisition') {
      if (!P.demandInspect) return toast('当前身份无库存核验权限', true);
      const d = findDemand(id);
      if (!d) return;
      if (kindOf(d) !== '领用') return toast('该单不是领用需求', true);
      if (d.status !== '待核验') return toast(`领用 ${d.id} 当前为「${d.status}」，不能打回`, true);
      openDemandReview(d);
    } else if (act === 'delete-demand') {
      const d = findDemand(id);
      if (!d) return;
      const me = currentUser();
      const withdraw = (me.role === 'requester' && canEditDemand(d))
        || (me.role === 'warehouse' && kindOf(d) === '采购' && d.initiatedBy === me.name && d.status === '待审批');
      if (!P.demandDelete && !withdraw) return toast('仅管理员可删除需求', true);
      if (d.po) return toast(`需求 ${d.id} 已转订单 ${d.po}，不能删除`, true);
      if (d.purchaseDemandId && demands.some(x => x.id === d.purchaseDemandId)) return toast(`该领用已转采购申请 ${d.purchaseDemandId}，请到采购申请里处理`, true);
      if (withdraw && !window.confirm(`确定撤回需求「${d.id} · ${materialOf(d.sku).name}」？撤回后不可恢复。`)) return;
      if (!withdraw && !window.confirm(`确定删除需求「${d.id} · ${materialOf(d.sku).name}」？删除后不可恢复。`)) return;
      demands = demands.filter(x => x !== d);
      persistDemands();
      render();
      toast(`需求 ${d.id} 已${withdraw ? '撤回' : '删除'}`);
    } else if (act === 'edit-plan') {
      if (!P.planEdit) return toast('当前身份无需求计划编辑权限', true);
      const p = plans.filter(x => x.id === id)[0];
      if (!p) return;
      if (!canEditPlan(p)) return toast('该计划不属于当前账号', true);
      openPlanForm(p);
    } else if (act === 'delete-plan') {
      const p = plans.filter(x => x.id === id)[0];
      if (!p) return;
      if (!canEditPlan(p)) return toast('该计划不属于当前账号', true);
      const withdraw = currentUser().role === 'requester';
      const what = `${p.id} · ${materialOf(p.sku).name} · ${p.month}`;
      if (!window.confirm(withdraw ? `确定撤回计划「${what}」？` : `确定删除计划「${what}」？`)) return;
      plans = plans.filter(x => x !== p);
      persistPlans();
      render();
      toast(`计划 ${p.id} 已${withdraw ? '撤回' : '删除'}`);
    } else if (act === 'supply-draft') {
      if (!P.orderEdit) return toast('当前身份无订单录入权限', true);
      const row = supplyRows().filter(r => r.m.sku === id)[0];
      if (!row) return;
      const months = row.byMonth.filter(x => x.need).map(x => monthLabel(x.month)).join(' / ');
      const due = row.hit ? addDays(row.hit.month + '-01', -SUPPLY_BUFFER) : '';
      const eta = due && due > todayStr ? due : addDays(todayStr, Number(row.m.leadTime) || 30);
      openOrderForm(null, null, {
        sku: id,
        qty: row.shortage || 1,
        eta,
        note: `备货建议：${months} 计划 ${row.planTotal} ${row.m.unit || '件'}，缺口 ${row.shortage}`
      });
    } else if (act === 'edit-supplier') {
      if (!P.supplierEdit) return toast('当前身份无供应商维护权限', true);
      const s = findSupplier(id);
      if (s) openSupplierForm(s);
    } else if (act === 'toggle-supplier') {
      if (!P.supplierEdit) return toast('当前身份无供应商维护权限', true);
      const s = findSupplier(id);
      if (!s) return;
      s.status = s.status === '暂停合作' ? '合作中' : '暂停合作';
      persistSuppliers();
      render();
      toast(`${s.name} 已${s.status === '暂停合作' ? '停用' : '恢复合作'}`);
    } else if (act === 'delete-supplier') {
      if (!P.supplierEdit) return toast('当前身份无供应商维护权限', true);
      const s = findSupplier(id);
      if (!s) return;
      const used = orders.filter(o => o.supplier === s.name).length;
      const srcUsed = sources.filter(x => x.supplier === s.name).length;
      const msg = (used || srcUsed)
        ? `供应商「${s.name}」下还有 ${used} 笔订单、${srcUsed} 条货源（订单保留供应商名称，货源会一并删除）。确定删除？`
        : `确定删除供应商「${s.name}」？`;
      if (!window.confirm(msg)) return;
      suppliers = suppliers.filter(x => x !== s);
      persistSuppliers();
      if (srcUsed) {
        sources = sources.filter(x => x.supplier !== s.name);
        persistSources();
        materials.forEach(m => syncMaterialFromSources(m.sku));
      }
      render();
      toast(`已删除供应商 ${s.name}`);
    } else if (act === 'edit-material') {
      if (!P.materialEdit) return toast('当前身份无物料维护权限', true);
      const m = matMap[id];
      if (m) openMaterialForm(m);
    } else if (act === 'set-safety') {
      if (!P.materialEdit) return toast('当前身份无安全库存设定权限', true);
      openSafetyForm(matMap[id]);
    } else if (act === 'add-source') {
      if (!P.materialEdit) return toast('当前身份无货源维护权限', true);
      openSourceForm(id, null);
    } else if (act === 'edit-source') {
      if (!P.materialEdit) return toast('当前身份无货源维护权限', true);
      const row = sources.filter(s => s.sku === id && s.supplier === (ds && ds.sup))[0];
      if (row) openSourceForm(id, row);
    } else if (act === 'prefer-source') {
      if (!P.materialEdit) return toast('当前身份无货源维护权限', true);
      const row = sources.filter(s => s.sku === id && s.supplier === (ds && ds.sup))[0];
      if (!row) return;
      sources.forEach(s => { if (s.sku === id) s.prefer = s === row; });
      persistSources();
      syncMaterialFromSources(id);
      render();
      toast(`${id} 首选货源已切到 ${row.supplier}`);
    } else if (act === 'delete-source') {
      if (!P.materialEdit) return toast('当前身份无货源维护权限', true);
      const row = sources.filter(s => s.sku === id && s.supplier === (ds && ds.sup))[0];
      if (!row) return;
      const left = sourceCount(id) - 1;
      const msg = left === 0
        ? `这是 ${id} 的最后一条货源，删除后将无在册货源（视为单一来源风险）。确定删除？`
        : `确定删除 ${id} 的货源「${row.supplier}」？删除后剩 ${left} 家货源`;
      if (!window.confirm(msg)) return;
      sources = sources.filter(s => s !== row);
      if (left > 0 && !sources.some(s => s.sku === id && s.prefer)) {
        sources.filter(s => s.sku === id)[0].prefer = true;
      }
      persistSources();
      syncMaterialFromSources(id);
      render();
      toast(`已删除 ${id} 的货源 ${row.supplier}`);
    } else if (act === 'edit-project') {
      if (!P.projectAdmin) return toast('仅管理员可维护项目', true);
      const project = projects.filter(x => x.id === id)[0];
      if (project) openProjectForm(project);
    } else if (act === 'delete-project') {
      if (!P.projectAdmin) return toast('仅管理员可维护项目', true);
      const project = projects.filter(x => x.id === id)[0];
      if (!project) return;
      const refs = projectRefs(project.name);
      if (refs.total) {
        return toast(`项目「${project.name}」仍被 ${refs.d} 条需求、${refs.o} 条订单、${refs.p} 条计划引用，不能删除`, true);
      }
      if (!window.confirm(`确定删除项目「${project.name}」？`)) return;
      projects = projects.filter(x => x !== project);
      persistProjects();
      render();
      toast('已删除项目 ' + project.name);
    } else if (act === 'edit-user') {
      if (!P.userAdmin) return toast('仅管理员可维护账号', true);
      const user = users.filter(x => x.id === id)[0];
      if (user) openUserForm(user);
    } else if (act === 'toggle-user') {
      if (!P.userAdmin) return toast('仅管理员可维护账号', true);
      const user = users.filter(x => x.id === id)[0];
      if (!user) return;
      if (user.id === currentUser().id) return toast('不能停用当前登录账号', true);
      const next = user.active === false;
      if (next && user.role === 'admin' && users.filter(u => u.role === 'admin' && u.active !== false).length <= 1) {
        return toast('至少保留一个启用的管理员账号', true);
      }
      if (!next && !window.confirm(`停用「${user.name}」后，该账号将从切换列表消失，确定停用？`)) return;
      user.active = next;
      persistUsers();
      render();
      toast(`已${next ? '停用' : '启用'}账号 ${user.name}`);
    }
  }

  /* ---------------- 渲染与事件 ---------------- */
  const RENDERERS = {
    overview: renderOverview,
    orders: renderOrders,
    demands: renderDemands,
    supply: renderSupply,
    suppliers: renderSuppliers,
    inventory: renderInventory,
    risks: renderRisks,
    data: renderData,
    settings: renderSettings
  };

  function renderNav() {
    const risk = riskCount();
    const demandCount = isWarehouse()
      ? pendingRequisitions().length
      : isRequester()
        ? scopeDemands().filter(d => {
          const p = demandProgress(d);
          return p.stage !== '已到货' && p.stage !== '已出库' && p.stage !== '已关闭' && p.stage !== '已拒绝';
        }).length
        /* 采购的待办是「已审批待转订单」，不是待审批 */
        : isBuyer()
          ? scopeDemands().filter(d => kindOf(d) === '采购' && d.status === '已审批').length
          : pendingDemands().length;
    document.getElementById('nav').innerHTML = NAV_ITEMS.filter(it => can(it.view)).map(it => {
      const badgeCount = it.badge === 'demand' ? demandCount : it.badge ? risk : 0;
      const badgeId = it.badge === 'demand' ? 'demand-badge' : 'risk-badge';
      const label = it.view === 'demands'
        ? (isRequester() ? '我的领用' : (isWarehouse() ? '领用与补货' : (isBuyer() ? '采购申请' : it.label)))
        : it.label;
      return `<a class="nav-item ${state.view === it.view ? 'active' : ''}" href="#/${it.view}" data-view="${it.view}">
        ${it.icon}
        <span>${label}</span>
        ${it.badge ? `<em class="nav-badge" id="${badgeId}" style="display:${badgeCount ? 'inline-flex' : 'none'}">${badgeCount}</em>` : ''}
      </a>`;
    }).join('');
  }

  function applyChrome() {
    const meta = VIEW_META[state.view];
    const user = currentUser();
    const buyer = isBuyer();

    let title = meta.title;
    let desc = meta.desc;
    if (state.view === 'demands') {
      if (user.role === 'requester') {
        title = '我的领用';
        desc = '提交领用需求、跟踪仓库核验与出库进度，缺料部分会自动转采购';
      } else if (user.role === 'warehouse') {
        title = '领用核验与补货';
        desc = '核验领用需求的实物库存，有货出库、缺料转采购申请；库存低于安全库存可直接发起补货';
      } else if (buyer) {
        title = '采购申请';
        desc = '领用缺料自动转来的采购申请，审批通过后转采购订单';
      }
    } else if (buyer && state.view === 'orders') {
      title = '我的采购订单';
      desc = meta.desc + ' · 仅本人负责的订单';
    } else if (state.view === 'data') {
      title = '数据管理';
      desc = '数据库维护：CSV 导入、导出备份、重置示例（仅管理员）';
    }
    document.getElementById('page-title').textContent = title;
    document.getElementById('page-desc').textContent = desc;

    renderNav();

    document.getElementById('user-avatar').textContent = user.name.slice(0, 1);
    document.getElementById('user-name').textContent = user.name;
    document.getElementById('user-role').textContent = D.ROLES[user.role].label;

    /* 账号可在系统设置里增删停用，切换下拉每次渲染都重建 */
    const select = document.getElementById('user-switch');
    if (select) {
      select.innerHTML = activeUsers().map(u =>
        `<option value="${esc(u.id)}">${esc(u.name)} · ${esc(D.ROLES[u.role].label)}</option>`).join('');
      select.value = user.id;
    }

    document.getElementById('data-source').textContent = state.source;
    document.getElementById('data-updated').textContent = state.updated || todayStr;
    document.getElementById('today-label').textContent = todayStr;
  }

  function render() {
    if (state.view === 'screen') {
      document.body.classList.add('screen-mode');
      Screen.start(document.getElementById('view'), {
        user: currentUser(),
        orders: scopeOrders(),
        demands: scopeDemands(),
        suppliers: suppliers,
        materials: materials,
        source: state.source,
        updated: state.updated || todayStr
      });
      return;
    }

    document.body.classList.remove('screen-mode');
    Screen.stop();
    applyChrome();
    const view = document.getElementById('view');
    view.innerHTML = RENDERERS[state.view]();
    if (state.view === 'overview') mountOverview();
    window.scrollTo(0, 0);
  }

  function toast(msg, isError) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast show' + (isError ? ' error' : '');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { el.className = 'toast'; }, 2400);
  }

  function syncFromHash() {
    const key = location.hash.replace('#/', '').replace('#', '');
    if (key === 'screen') {
      state.view = 'screen';
      render();
      return;
    }
    const allowed = !!(VIEW_META[key] && can(key));
    state.view = allowed ? key : homeView();
    /* 无权访问的链接回写到可访问首页，避免地址栏与页面内容不一致 */
    if (!allowed && location.hash && location.hash !== '#/' + state.view) {
      location.hash = '#/' + state.view;
    }
    state.status = '全部';
    state.demandKind = '全部';
    state.demandStatus = '全部';
    state.purchaseType = '全部';
    state.q = '';
    render();
  }

  /* 事件委托 */
  document.getElementById('view').addEventListener('click', e => {
    const invTab = e.target.closest('[data-iview]');
    if (invTab) {
      state.invView = invTab.dataset.iview;
      render();
      return;
    }
    const dviewTab = e.target.closest('[data-dview]');
    if (dviewTab) {
      state.demandView = dviewTab.dataset.dview;
      state.planMonth = '全部';
      render();
      return;
    }
    const pmonthTab = e.target.closest('[data-pmonth]');
    if (pmonthTab) {
      state.planMonth = pmonthTab.dataset.pmonth;
      render();
      return;
    }
    const bufTab = e.target.closest('[data-buffer]');
    if (bufTab) {
      state.safetyBuffer = Number(bufTab.dataset.buffer) || 50;
      render();
      return;
    }
    const stab = e.target.closest('[data-stab]');
    if (stab) {
      state.settingsTab = stab.dataset.stab;
      render();
      return;
    }
    const dkindTab = e.target.closest('[data-dkind]');
    if (dkindTab) {
      const v = dkindTab.dataset.dkind;
      state.demandKind = v === '领用' || v === '采购' ? v : '全部';
      const statuses = ['全部'].concat(demandKind() ? demandStatusesOf(demandKind()) : D.demandStatuses);
      if (statuses.indexOf(state.demandStatus) < 0) state.demandStatus = '全部';
      if (dkindTab.dataset.dstatus) state.demandStatus = dkindTab.dataset.dstatus;
      state.purchaseType = '全部';
      render();
      return;
    }
    const ptypeTab = e.target.closest('[data-ptype]');
    if (ptypeTab) {
      const v = ptypeTab.dataset.ptype;
      state.purchaseType = D.purchaseTypes.indexOf(v) >= 0 ? v : '全部';
      render();
      return;
    }
    const dtab = e.target.closest('[data-dstatus]');
    if (dtab) {
      state.demandStatus = dtab.dataset.dstatus;
      render();
      return;
    }
    if (e.target.closest('#btn-issue-export')) {
      const rows = issueFilter();
      if (!rows.length) return toast('当前筛选没有出库记录', true);
      exportIssueCsv(rows, issueExportLabel());
      return;
    }
    if (e.target.closest('#btn-issue-reset')) {
      state.issueFrom = '';
      state.issueTo = '';
      state.issueDept = '全部';
      state.issueProject = '全部';
      state.issueQ = '';
      render();
      return;
    }
    const actBtn = e.target.closest('[data-act]');
    if (actBtn) {
      handleAction(actBtn.dataset.act, actBtn.dataset.id, actBtn.dataset);
      return;
    }
    if (e.target.closest('#btn-new-order')) {
      if (!perms().orderEdit) return toast('当前身份无订单录入权限', true);
      openOrderForm(null);
      return;
    }
    if (e.target.closest('#btn-new-demand-batch')) {
      if (!perms().demandEdit) return toast('当前身份无需求录入权限', true);
      openDemandBatchForm();
      return;
    }
    if (e.target.closest('#btn-new-demand')) {
      if (!perms().demandEdit) return toast('当前身份无需求录入权限', true);
      openDemandForm(null);
      return;
    }
    /* 需求方的零星 / 紧急采购入口：类型下拉只给零星与紧急，补货 / 集中仍归仓库 */
    if (e.target.closest('#btn-new-purchase')) {
      if (!perms().demandEdit) return toast('当前身份无需求录入权限', true);
      openDemandForm(null, { kind: '采购' });
      return;
    }
    if (e.target.closest('#btn-replenish')) {
      if (!perms().stockReplenish) return toast('补货 / 集中采购由仓库按库存缺口与计划发起', true);
      const me = currentUser();
      openDemandForm(null, {
        kind: '采购', purchaseType: '补货采购',
        requester: me.name, dept: userDept(me),
        needBy: addDays(todayStr, 30)
      });
      return;
    }
    if (e.target.closest('#btn-new-plan-batch')) {
      if (!perms().planEdit) return toast('当前身份无计划填报权限', true);
      openPlanBatchForm();
      return;
    }
    if (e.target.closest('#btn-new-plan')) {
      if (!perms().planEdit) return toast('当前身份无计划填报权限', true);
      openPlanForm(null);
      return;
    }
    if (e.target.closest('#btn-new-supplier')) {
      if (!perms().supplierEdit) return toast('当前身份无供应商录入权限', true);
      openSupplierForm(null);
      return;
    }
    if (e.target.closest('#btn-new-material')) {
      if (!perms().materialEdit) return toast('当前身份无物料维护权限', true);
      openMaterialForm(null);
      return;
    }
    if (e.target.closest('#btn-new-source')) {
      if (!perms().materialEdit) return toast('当前身份无货源维护权限', true);
      openSourceForm('', null);
      return;
    }
    if (e.target.closest('#btn-new-project')) {
      if (!perms().projectAdmin) return toast('仅管理员可维护项目', true);
      openProjectForm(null);
      return;
    }
    if (e.target.closest('#btn-new-user')) {
      if (!perms().userAdmin) return toast('仅管理员可维护账号', true);
      openUserForm(null);
      return;
    }
    if (e.target.closest('#btn-export-all')) {
      if (!perms().dataAdmin) return toast('仅管理员可导出全部数据', true);
      const payload = { exportedAt: todayStr, orders, demands, suppliers, materials, sources, plans, projects, users, receipts };
      download(`供应链全部数据_${todayStr}.json`, JSON.stringify(payload, null, 2));
      toast('已导出全部数据（JSON）');
      return;
    }
    const tab = e.target.closest('.tab');
    if (tab && tab.dataset.status) {
      state.status = tab.dataset.status;
      render();
      return;
    }
    if (e.target.closest('#btn-export')) {
      const list = scopeOrders();
      download(`采购订单_${todayStr}.csv`, toCSV(list));
      toast('已导出 ' + list.length + ' 条订单');
      return;
    }
    if (e.target.closest('#btn-template')) {
      download('采购订单导入模板.csv', toCSV([{
        po: 'PO-2026-1101', sku: 'JT-1001', supplier: '绿的谐波', qty: 100, received: 0,
        price: 3800, orderDate: todayStr, eta: D.dayShift(60), status: '已下单',
        project: 'H1 人形机器人', buyer: '陈晓', note: ''
      }]));
      toast('模板已下载');
      return;
    }
    if (e.target.closest('#btn-reset')) {
      if (!perms().reset) return toast('仅管理员可重置示例数据', true);
      [STORE_KEY, DEMAND_KEY, SUPPLIER_KEY, MATERIAL_KEY, SOURCE_KEY, PLAN_KEY, PROJECT_KEY, RECEIPT_KEY].forEach(k => {
        try { localStorage.removeItem(k); } catch (err) { /* ignore */ }
      });
      orders = D.orders.map(o => Object.assign({}, o));
      demands = D.demands.map(d => Object.assign({}, d));
      suppliers = D.suppliers.map(s => Object.assign({}, s));
      materials = D.materials.map(m => Object.assign({}, m));
      sources = D.sources.map(s => Object.assign({}, s));
      plans = D.plans.map(p => Object.assign({}, p));
      projects = D.projects.map(p => Object.assign({}, p));
      receipts = D.receipts.map(r => Object.assign({}, r));
      rebuildMatMap();
      state.source = '示例数据';
      state.updated = todayStr;
      syncFlushAll();
      render();
      toast('已重置订单、收货批次、需求、计划、供应商、物料、货源、项目为示例数据（账号保留）');
    }
  });

  document.getElementById('view').addEventListener('input', e => {
    if (e.target.id === 'order-search') {
      state.q = e.target.value;
      refreshOrderTable();
    } else if (e.target.id === 'demand-search') {
      state.demandQ = e.target.value;
      refreshDemandTable();
    } else if (e.target.id === 'issue-search') {
      state.issueQ = e.target.value;
      refreshIssueTable();
    }
  });

  document.getElementById('view').addEventListener('change', e => {
    const issueField = { 'issue-from': 'issueFrom', 'issue-to': 'issueTo', 'issue-dept': 'issueDept', 'issue-project': 'issueProject' }[e.target.id];
    if (issueField) {
      state[issueField] = e.target.value;
      refreshIssueTable();
      return;
    }
    if (e.target.id !== 'csv-file') return;
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const list = buildOrdersFromCSV(String(reader.result || ''));
        orders = list;
        state.source = 'CSV 导入';
        state.updated = todayStr + ' ' + new Date().toTimeString().slice(0, 5);
        persist();
        render();
        toast(`导入成功，共 ${list.length} 条订单`);
      } catch (err) {
        toast('导入失败：' + err.message, true);
        e.target.value = '';
      }
    };
    reader.onerror = () => toast('文件读取失败', true);
    reader.readAsText(file, 'utf-8');
  });

  window.addEventListener('hashchange', syncFromHash);

  document.addEventListener('keydown', e => {
    const root = document.getElementById('modal-root');
    if (e.key === 'Escape' && root && root.innerHTML) closeModal();
  });

  document.getElementById('user-switch').addEventListener('change', e => {
    state.userId = e.target.value;
    try { localStorage.setItem(USER_KEY, state.userId); } catch (err) { /* ignore */ }
    state.status = '全部';
    state.q = '';

    if (state.view !== 'screen' && !can(state.view)) {
      state.view = homeView();
      if (location.hash !== '#/' + state.view) location.hash = '#/' + state.view;
    }
    state.demandQ = '';
    state.demandKind = '全部';
    state.demandStatus = '全部';
    render();
    toast('已切换为 ' + currentUser().name + ' · ' + D.ROLES[currentUser().role].label);
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.view === 'overview') mountOverview();
      if (state.view === 'screen') Screen.resize();
    }, 180);
  });

  /* 本机旧数据同样补一次发起人，避免台账出现「未登记」 */
  if (fillDemandInitiators()) persistDemands();
  syncFromHash();
  /* 有共享服务时异步拉取服务端数据并重绘，不阻塞首屏 */
  syncBoot();
  setInterval(syncPull, 60000);
  window.addEventListener('focus', syncPull);
})();
