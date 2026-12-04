/* 大屏模式：一屏核心（在途/状态/风险）+ 一屏需求进度 */

const Screen = (function () {
  'use strict';

  const D = SCP_DATA;
  const SLIDE_MS = 12000;
  const ACTIVE = ['审批中', '已下单', '生产中', '在途', '部分到货'];
  const C = {
    accent: '#4c7dff',
    ok: '#2ad08a',
    warn: '#f0a93b',
    danger: '#ff5c5c'
  };
  const STATUS_COLOR = {
    '审批中': '#98a1b0',
    '已下单': '#4c7dff',
    '生产中': '#8f74ff',
    '在途': '#f0a93b',
    '部分到货': '#17b3a3',
    '已到货': '#2ad08a',
    '已关闭': '#5d6b82'
  };

  const nf = new Intl.NumberFormat('zh-CN');
  const today = D.fmtDate(D.TODAY);
  const pad2 = n => String(n).padStart(2, '0');

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const yuan = v => '¥' + nf.format(Math.round(v || 0));
  const amountOf = o => (Number(o.qty) || 0) * (Number(o.price) || 0);
  const isActive = o => ACTIVE.indexOf(o.status) >= 0;

  let materials = D.materials;
  let suppliers = D.suppliers;
  let matMap = {};
  function syncMasters(c) {
    materials = c && Array.isArray(c.materials) && c.materials.length ? c.materials : D.materials;
    suppliers = c && Array.isArray(c.suppliers) && c.suppliers.length ? c.suppliers : D.suppliers;
    matMap = {};
    materials.forEach(m => { matMap[m.sku] = m; });
  }
  syncMasters(null);
  const materialOf = sku => matMap[sku] || { sku, name: sku, category: '其他', leadTime: 0, stock: 0, safety: 0, transit: 0, dailyUsage: 0, unit: '件' };
  const coverage = m => (m.dailyUsage > 0 ? Math.floor((m.stock + m.transit) / m.dailyUsage) : 999);
  const toTime = str => new Date(String(str || '') + 'T00:00:00').getTime();
  function lateDays(o) {
    return Math.max(0, Math.round((toTime(today) - toTime(o.eta)) / 86400000));
  }
  const isLate = o => isActive(o) && o.eta && o.eta < today;
  const etas = o => (o.eta ? o.eta.slice(5).replace('-', '/') : '—');

  /* ---------- 需求进度 ---------- */
  const kindOf = d => (d && d.kind === '领用' ? '领用' : '采购');

  /* 领用单可能已经转出采购申请，进度要顺着申请单继续往下看 */
  function linkedOrder(d) {
    if (d.po) return ctx.orders.filter(o => o.po === d.po)[0] || null;
    const child = (ctx.demands || []).filter(x => x.sourceId === d.id)[0];
    return child && child.po ? (ctx.orders.filter(o => o.po === child.po)[0] || null) : null;
  }

  function demandProgress(d) {
    const kind = kindOf(d);
    const order = kind === '领用' ? linkedOrder(d) : (d.po ? ctx.orders.filter(o => o.po === d.po)[0] : null);
    const qty = Number(d.qty) || 0;
    const received = order ? Math.min(Number(order.received) || 0, qty) : 0;
    const pct = qty > 0 ? Math.min(100, Math.round((received / qty) * 100)) : 0;
    const eta = order ? order.eta : '';
    const remain = eta ? Math.round((toTime(eta) - toTime(today)) / 86400000) : null;
    if (kind === '领用') {
      let stage = '待核验';
      if (d.status === '已打回') stage = '已打回';
      else if (d.status === '已拒绝') stage = '已拒绝';
      else if (d.status === '已关闭') stage = '已关闭';
      else if (d.status === '已出库') stage = '已出库';
      else if (order) stage = '采购中';
      else if (d.status === '待采购') stage = '待采购';
      return { d, order, qty, received, pct, eta, remain, stage, kind };
    }
    let stage = '待审批';
    if (d.status === '已打回') stage = '已打回';
    else if (d.status === '已拒绝') stage = '已拒绝';
    else if (pct >= 100) stage = '已到货';
    else if (!order && d.status === '已关闭') stage = '已关闭';
    else if (order && eta && eta < today) stage = '已延期';
    else if (order) stage = '采购中';
    else if (d.status === '待复核') stage = '待复核';
    else if (d.status === '已审批') stage = '待下单';
    return { d, order, qty, received, pct, eta, remain, stage, kind };
  }

  const STAGE_RANK = { '已延期': 0, '采购中': 1, '待采购': 2, '待复核': 3, '待下单': 4, '待核验': 5, '待审批': 5, '已出库': 6, '已到货': 6, '已关闭': 7, '已打回': 8, '已拒绝': 9 };

  /* 已延期 rank=0，必须用 != null 判断，用 || 会把 0 吞成 9 */
  const stageRank = s => (STAGE_RANK[s] != null ? STAGE_RANK[s] : 9);

  function demandItems() {
    return (ctx.demands || []).map(demandProgress).sort((a, b) =>
      stageRank(a.stage) - stageRank(b.stage) ||
      (a.remain == null ? 9999 : a.remain) - (b.remain == null ? 9999 : b.remain));
  }

  function remainLabel(x) {
    if (x.stage === '已出库') return '已领用出库';
    if (x.stage === '待核验') return '待仓库核验库存';
    if (x.stage === '待采购') return '缺料已转采购申请';
    if (x.stage === '已到货') return '已完成';
    if (x.stage === '已关闭') return '已关闭';
    if (x.stage === '已打回') return '待修改后重提';
    if (x.stage === '已拒绝') return '已拒绝，需重新发起';
    if (x.stage === '待审批') return '待审批';
    if (x.stage === '待复核') return '紧急采购待复核';
    if (x.stage === '待下单') return '待下单';
    if (x.remain == null) return '待确认';
    if (x.remain < 0) return '超期 ' + (-x.remain) + ' 天';
    if (x.remain === 0) return '今天到货';
    return '还剩 ' + x.remain + ' 天';
  }

  let host = null;
  let ctx = null;
  let slides = [];
  let idx = 0;
  let timer = null;
  let clockTimer = null;
  let paused = false;

  function weightedOnTime() {
    const rated = suppliers.filter(s => s.status !== '暂停合作');
    const base = rated.length ? rated : suppliers;
    const amt = base.reduce((s, x) => s + x.amount, 0) || 1;
    return base.reduce((s, x) => s + x.onTime * x.amount, 0) / amt;
  }

  function kpiCard(label, value, unit, foot, tone) {
    return `<div class="sc-kpi">
      <span class="sc-kpi-label">${esc(label)}</span>
      <b class="sc-kpi-value ${tone || ''}">${value}${unit ? `<i>${esc(unit)}</i>` : ''}</b>
      <em class="sc-kpi-foot">${foot}</em>
    </div>`;
  }

  /* ---------- 各轮播页 ---------- */
  /* ---------- 核心页：在途、状态与风险 ---------- */
  function slideCore() {
    const orders = ctx.orders;
    const active = orders.filter(isActive);
    const late = orders.filter(isLate).sort((a, b) => lateDays(b) - lateDays(a));
    const stockRisk = materials.filter(m => coverage(m) < m.leadTime)
      .sort((a, b) => (coverage(a) - a.leadTime) - (coverage(b) - b.leadTime));
    const onTime = weightedOnTime();
    const activeAmt = active.reduce((s, o) => s + amountOf(o), 0);
    const lateAmt = late.reduce((s, o) => s + amountOf(o), 0);
    const total = orders.length;

    const statusRows = D.statuses.map(name => {
      const n = orders.filter(o => o.status === name).length;
      return { name, n, pct: total ? Math.round((n / total) * 100) : 0 };
    });
    const maxN = Math.max(1, ...statusRows.map(x => x.n));

    const lateRows = late.slice(0, 4).map(o => `
      <div class="sc-risk-row">
        <span class="sc-dot danger"></span>
        <div class="sc-risk-main">
          <strong>${esc(materialOf(o.sku).name)}</strong>
          <span>${esc(o.po)} · ${esc(o.supplier)}</span>
        </div>
        <div class="sc-risk-side">
          <b class="danger">逾期 ${lateDays(o)} 天</b>
          <em>${yuan(amountOf(o))}</em>
        </div>
      </div>`).join('');

    const stockRows = stockRisk.slice(0, 3).map(m => `
      <div class="sc-risk-row">
        <span class="sc-dot warn"></span>
        <div class="sc-risk-main">
          <strong>${esc(m.name)}</strong>
          <span>${esc(m.sku)} · 交期 ${m.leadTime} 天</span>
        </div>
        <div class="sc-risk-side">
          <b class="warn">可用 ${coverage(m)} 天</b>
          <em>在途 ${m.transit} ${esc(m.unit)}</em>
        </div>
      </div>`).join('');

    return `
      <div class="sc-kpi-row sc-kpi-4">
        ${kpiCard('在途订单', String(active.length), '单', `未交付金额 ${yuan(activeAmt)}`)}
        ${kpiCard('逾期未交付', String(late.length), '单', `涉及金额 ${yuan(lateAmt)}`, late.length ? 'danger' : '')}
        ${kpiCard('断料风险物料', String(stockRisk.length), '项', '可用覆盖低于采购交期', stockRisk.length ? 'warn' : '')}
        ${kpiCard('供应商准时率', onTime.toFixed(1), '%', `按采购额加权 · ${suppliers.length} 家`)}
      </div>
      <div class="sc-core">
        <div class="sc-panel">
          <div class="sc-panel-head">
            <h3>订单状态</h3>
            <span>共 ${total} 单 · 未交付 ${active.length} 单</span>
          </div>
          <div class="sc-status">
            ${statusRows.map(x => `
              <div class="sc-status-row">
                <span class="sc-status-k">${esc(x.name)}</span>
                <span class="sc-status-bar"><i style="width:${Math.round((x.n / maxN) * 100)}%;background:${STATUS_COLOR[x.name]}"></i></span>
                <b>${x.n}</b>
                <em>${x.pct}%</em>
              </div>`).join('')}
          </div>
        </div>
        <div class="sc-panel">
          <div class="sc-panel-head">
            <h3><span class="sc-dot danger"></span>需要盯的风险</h3>
            <span>逾期 ${late.length} 单 · 断料 ${stockRisk.length} 项</span>
          </div>
          <div class="sc-rows">
            ${lateRows}${stockRows}
            ${!late.length && !stockRisk.length ? '<div class="sc-empty">暂无逾期与断料风险</div>' : ''}
          </div>
          ${late.length > 4 || stockRisk.length > 3 ? '<div class="sc-risk-more">按紧急程度各取前几条 · 完整清单见风险预警</div>' : ''}
        </div>
      </div>`;
  }

  /* ---------- 需求视角轮播页 ---------- */
  const STAGE_STEPS = ['待审批', '待下单', '采购中', '已到货'];
  /* 领用走另一条路：仓库先核验库存，不够才转采购申请 */
  const REQUIRE_STEPS = ['待核验', '待采购', '采购中', '已出库'];

  function stageIndex(stage, kind) {
    if (stage === '已打回' || stage === '已拒绝' || stage === '已关闭') return -1;
    if (kind === '领用') {
      if (stage === '已出库') return 3;
      if (stage === '采购中') return 2;
      if (stage === '待采购') return 1;
      return 0;
    }
    if (stage === '已到货') return 3;
    if (stage === '采购中' || stage === '已延期') return 2;
    if (stage === '待下单') return 1;
    return 0;
  }

  /* 四段式阶段步骤：走过为绿、当前为蓝（延期转红）、未到为灰 */
  function stageBar(x) {
    const steps = x.kind === '领用' ? REQUIRE_STEPS : STAGE_STEPS;
    const cur = stageIndex(x.stage, x.kind);
    const late = x.stage === '已延期';
    return steps.map((name, i) => {
      const cls = i < cur ? 'done' : i === cur ? (late ? 'cur late' : 'cur') : '';
      const line = i ? `<span class="sc-stage-line ${i <= cur ? 'done' : ''}"></span>` : '';
      return `${line}<span class="sc-stage-item ${cls}"><i></i>${esc(name)}</span>`;
    }).join('');
  }

  function slideDemand() {
    const items = demandItems();
    const open = items.filter(x => x.stage !== '已到货' && x.stage !== '已出库' && x.stage !== '已关闭' && x.stage !== '已打回' && x.stage !== '已拒绝');
    const late = items.filter(x => x.stage === '已延期');
    const returned = items.filter(x => x.stage === '已打回');
    const waiting = items.filter(x => ['待下单', '待审批', '待复核', '待核验', '待采购'].indexOf(x.stage) >= 0);
    const done = items.filter(x => x.stage === '已到货' || x.stage === '已出库');
    const remaining = open.filter(x => x.remain != null && x.remain >= 0);
    const avg = remaining.length ? Math.round(remaining.reduce((s, x) => s + x.remain, 0) / remaining.length) : 0;
    const due30 = remaining.filter(x => x.remain <= 30).length;

    /* 主列表：左侧物料与需求，中间阶段步骤条，右侧大字剩余天数 */
    const rows = open.slice(0, 7).map(x => {
      const d = x.d;
      const m = materialOf(d.sku);
      const tone = x.stage === '已延期' ? 'danger' : x.remain != null && x.remain <= 7 ? 'warn' : '';
      const side = x.eta ? '预计 ' + esc(x.eta.slice(5)) : (x.kind === '领用' ? '仓库未出库' : '尚未下单');
      return `<div class="sc-step-row">
        <div class="sc-step-main">
          <strong>${esc(m.name)}</strong>
          <span>${esc(d.id)} · ${esc(d.requester || '—')} · ${esc(d.project || '未分配')}</span>
        </div>
        <div class="sc-stage">${stageBar(x)}</div>
        <div class="sc-step-side">
          <b class="${tone}">${esc(remainLabel(x))}</b>
          <em>${side}</em>
        </div>
      </div>`;
    }).join('');

    /* 右栏：阶段分布 + 最近到货，把下方空白填满 */
    const DIST_META = {
      '待核验': '#8b93a7', '待采购': C.warn, '待审批': '#8b93a7', '待复核': C.danger, '待下单': C.warn,
      '采购中': C.accent, '已延期': C.danger, '已出库': C.ok, '已到货': C.ok,
      '已打回': C.warn, '已拒绝': C.danger, '已关闭': '#5d6b82'
    };
    const dist = Object.keys(DIST_META)
      .map(name => ({ name, n: items.filter(x => x.stage === name).length, color: DIST_META[name] }))
      .filter(x => x.n > 0);
    const distMax = Math.max(1, ...dist.map(x => x.n));
    const distRows = dist.map(x => `<div class="sc-dist-row">
        <span class="sc-dist-k">${x.name}</span>
        <span class="sc-dist-bar"><i style="width:${Math.round((x.n / distMax) * 100)}%;background:${x.color}"></i></span>
        <b>${x.n}</b>
      </div>`).join('') || '<div class="sc-empty">暂无需求</div>';

    /* 到货排期：按预计到货日从早到晚（含已超期未到），让右栏信息更完整 */
    const scheduled = items.filter(x => x.eta && x.stage !== '已到货' && x.stage !== '已出库' && x.stage !== '已关闭' && x.stage !== '已打回' && x.stage !== '已拒绝')
      .sort((a, b) => a.eta.localeCompare(b.eta))
      .slice(0, 4);
    const nextRows = scheduled.map(x => {
      const tone = x.remain < 0 ? 'danger' : x.remain <= 7 ? 'warn' : '';
      return `<div class="sc-next-row">
        <div class="sc-next-main">
          <strong>${esc(materialOf(x.d.sku).name)}</strong>
          <em>预计 ${esc(x.eta.slice(5).replace('-', '/'))}</em>
        </div>
        <b class="${tone}">${esc(remainLabel(x))}</b>
      </div>`;
    }).join('') || '<div class="sc-empty">暂无到货排期</div>';

    return `
      <div class="sc-kpi-row">
        ${kpiCard('未完成需求', String(open.length), '项', `共 ${items.length} 项 · ${waiting.length} 项待处理${returned.length ? ' · ' + returned.length + ' 项被打回' : ''}`)}
        ${kpiCard('平均剩余天数', String(avg), '天', '按未到货需求计算', avg <= 7 && remaining.length ? 'warn' : '')}
        ${kpiCard('30 天内到货', String(due30), '项', '已关联采购订单')}
        ${kpiCard('已延期', String(late.length), '项', '已超预计到货日期', late.length ? 'danger' : '')}
        ${kpiCard('已完成', String(done.length), '项', `含已出库领用 · 完成率 ${items.length ? Math.round((done.length / items.length) * 100) : 0}%`)}
      </div>
      <div class="sc-demand-wrap">
        <div class="sc-panel">
          <div class="sc-panel-head">
            <h3>需求走到哪一步</h3>
            <span>领用由仓库核验出库，缺料转采购申请 · 采购随订单推进</span>
          </div>
          <div class="sc-steps">${rows || '<div class="sc-empty">暂无未完成需求</div>'}</div>
          ${open.length > 7 ? `<div class="sc-step-more">另有 ${open.length - 7} 项未完成需求，详见需求台账</div>` : ''}
        </div>
        <div class="sc-panel sc-demand-side">
          <div class="sc-side-block">
            <div class="sc-side-h">阶段分布</div>
            ${distRows}
          </div>
          <div class="sc-side-block">
            <div class="sc-side-h">到货排期</div>
            ${nextRows}
          </div>
        </div>
      </div>`;
  }

  /* 只保留两屏：订单核心 + 需求进度；需求方仅看需求进度 */
  function defineSlides() {
    const core = { name: '订单核心', html: slideCore };
    const demand = { name: '需求进度', html: slideDemand };
    if (ctx.user && ctx.user.role === 'requester') return [demand];
    return [core, demand];
  }

  /* ---------- 外壳与轮播控制 ---------- */
  function shell() {
    const user = ctx.user;
    const role = D.ROLES[user.role];
    return `
      <div class="sc-screen">
        <header class="sc-head">
          <div class="sc-brand">
            <span class="sc-logo">SC</span>
            <div class="sc-brand-text">
              <h2>供应链与采购进度看板</h2>
              <p>具身智能 · 内部数据统筹 · ${esc(user.title || role.label)}</p>
            </div>
          </div>
          <div class="sc-head-right">
            <div class="sc-clock">
              <b id="sc-time">--:--:--</b>
              <span id="sc-date">—</span>
            </div>
            <div class="sc-user">
              <span class="sc-avatar">${esc(user.name.slice(0, 1))}</span>
              <div><strong>${esc(user.name)}</strong><em>${esc(role.label)}</em></div>
            </div>
            <button class="sc-exit" id="sc-exit" type="button">退出大屏</button>
          </div>
        </header>

        <div class="sc-progress"><i id="sc-bar"></i></div>
        <main class="sc-body" id="sc-body"></main>
        <footer class="sc-foot">
          <div class="sc-dots" id="sc-dots">
            ${slides.map((s, i) => `<button type="button" data-idx="${i}" title="${esc(s.name)}"><span></span></button>`).join('')}
          </div>
          <div class="sc-foot-meta">
            <button class="sc-pause" id="sc-pause" type="button">${paused ? '继续' : '暂停'}</button>
            <span id="sc-slide-name">${esc(slides[0].name)}</span>
            <span>数据更新 ${esc(ctx.updated || today)} · 每 ${SLIDE_MS / 1000} 秒轮播 · ${esc(ctx.source)}</span>
          </div>
        </footer>
      </div>`;
  }

  function tickClock() {
    if (!host) return;
    const now = new Date();
    const time = host.querySelector('#sc-time');
    const date = host.querySelector('#sc-date');
    if (!time || !date) return;
    time.textContent = `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
    const week = '日一二三四五六'[now.getDay()];
    date.textContent = `${D.fmtDate(now)} 星期${week}`;
  }

  function restartBar() {
    const bar = host && host.querySelector('#sc-bar');
    if (!bar) return;
    bar.style.animation = 'none';
    void bar.offsetWidth;
    bar.style.animation = `scBar ${SLIDE_MS}ms linear forwards`;
    bar.style.animationPlayState = paused ? 'paused' : 'running';
  }

  function schedule() {
    clearTimeout(timer);
    if (paused || slides.length < 2) return;
    timer = setTimeout(() => show(idx + 1), SLIDE_MS);
  }

  function show(i) {
    if (!host) return;
    idx = (i + slides.length) % slides.length;
    const body = host.querySelector('#sc-body');
    body.innerHTML = slides[idx].html();
    body.classList.remove('in');
    void body.offsetWidth;
    body.classList.add('in');

    Array.prototype.forEach.call(host.querySelectorAll('#sc-dots button'), (b, k) => {
      b.classList.toggle('active', k === idx);
    });
    const nameEl = host.querySelector('#sc-slide-name');
    if (nameEl) nameEl.textContent = slides[idx].name;

    restartBar();
    schedule();
    if (slides[idx].mount) slides[idx].mount();
  }

  function setPaused(value) {
    paused = value;
    const btn = host && host.querySelector('#sc-pause');
    const bar = host && host.querySelector('#sc-bar');
    if (btn) btn.textContent = paused ? '继续' : '暂停';
    if (bar) bar.style.animationPlayState = paused ? 'paused' : 'running';
    if (paused) clearTimeout(timer);
    else schedule();
  }

  function bind() {
    host.querySelector('#sc-exit').addEventListener('click', () => { location.hash = '#/overview'; });
    host.querySelector('#sc-pause').addEventListener('click', () => setPaused(!paused));
    host.querySelector('#sc-dots').addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      setPaused(false);
      show(Number(btn.dataset.idx));
    });
  }

  /* ---------- 对外接口 ---------- */
  function start(el, context) {
    stop();
    host = el;
    ctx = context;
    syncMasters(context);
    slides = defineSlides();
    idx = 0;
    paused = false;
    host.innerHTML = shell();
    bind();
    show(0);
    clockTimer = setInterval(tickClock, 1000);
    tickClock();

    document.addEventListener('keydown', onKeydown);
  }

  function onKeydown(e) {
    if (!host) return;
    if (e.key === 'Escape') location.hash = '#/overview';
    if (e.key === 'ArrowRight') show(idx + 1);
    if (e.key === 'ArrowLeft') show(idx - 1);
    if (e.key === ' ') { e.preventDefault(); setPaused(!paused); }
  }

  function stop() {
    clearTimeout(timer);
    clearInterval(clockTimer);
    timer = null;
    clockTimer = null;
    host = null;
    ctx = null;
    slides = [];
    document.removeEventListener('keydown', onKeydown);
  }

  function resize() {
    if (!host || !slides.length) return;
    if (slides[idx] && slides[idx].mount) slides[idx].mount();
  }

  return { start, stop, resize };
})();
