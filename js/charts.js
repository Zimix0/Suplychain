/* 轻量图表：全部基于原生 SVG，无第三方依赖 */

const Charts = (function () {
  const NS = 'http://www.w3.org/2000/svg';
  const GRID = '#eef0f4';
  const LABEL = '#98a1b0';

  function el(name, attrs) {
    const node = document.createElementNS(NS, name);
    for (const key in attrs) {
      if (attrs[key] !== undefined && attrs[key] !== null) node.setAttribute(key, attrs[key]);
    }
    return node;
  }

  function clear(host) {
    while (host.firstChild) host.removeChild(host.firstChild);
  }

  function niceMax(value) {
    if (!value || value <= 0) return 10;
    const exp = Math.pow(10, Math.floor(Math.log10(value)));
    const f = value / exp;
    const step = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return step * exp;
  }

  function root(width, height) {
    const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', height });
    svg.style.display = 'block';
    return svg;
  }

  function text(x, y, content, attrs) {
    const t = el('text', Object.assign({ x, y, fill: LABEL, 'font-size': 11 }, attrs || {}));
    t.textContent = content;
    return t;
  }

  /* 折线 + 面积图：采购金额趋势 */
  function line(host, opts) {
    clear(host);
    const width = host.clientWidth || 560;
    const height = opts.height || 220;
    const pad = { t: 14, r: 16, b: 26, l: 46 };
    const values = opts.values;
    const labels = opts.labels;
    const color = opts.color || '#2f5bea';
    const grid = opts.grid || GRID;
    const labelColor = opts.labelColor || LABEL;
    const max = niceMax(Math.max.apply(null, values.concat([1])) * 1.12);
    const innerW = width - pad.l - pad.r;
    const innerH = height - pad.t - pad.b;

    const x = i => pad.l + (values.length <= 1 ? innerW / 2 : (innerW * i) / (values.length - 1));
    const y = v => pad.t + innerH - (Math.min(v, max) / max) * innerH;

    const svg = root(width, height);

    for (let i = 0; i <= 4; i++) {
      const gy = pad.t + (innerH * i) / 4;
      svg.appendChild(el('line', { x1: pad.l, x2: width - pad.r, y1: gy, y2: gy, stroke: grid, 'stroke-width': 1 }));
      const val = max - (max * i) / 4;
      svg.appendChild(text(pad.l - 8, gy + 4, opts.axisFormat ? opts.axisFormat(val) : Math.round(val), { 'text-anchor': 'end', fill: labelColor }));
    }

    const gid = 'area' + Math.random().toString(36).slice(2, 8);
    const defs = el('defs');
    const grad = el('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
    grad.appendChild(el('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': 0.20 }));
    grad.appendChild(el('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': 0 }));
    defs.appendChild(grad);
    svg.appendChild(defs);

    const points = values.map((v, i) => [x(i), y(v)]);
    const linePath = points.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L${x(values.length - 1).toFixed(1)} ${pad.t + innerH} L${x(0).toFixed(1)} ${pad.t + innerH} Z`;

    svg.appendChild(el('path', { d: areaPath, fill: `url(#${gid})` }));
    svg.appendChild(el('path', {
      d: linePath, fill: 'none', stroke: color, 'stroke-width': 2,
      'stroke-linejoin': 'round', 'stroke-linecap': 'round'
    }));

    points.forEach((p, i) => {
      const dot = el('circle', { cx: p[0], cy: p[1], r: 3.2, fill: opts.dotFill || '#fff', stroke: color, 'stroke-width': 2 });
      const tip = el('title');
      tip.textContent = `${labels[i]}：${opts.tooltip ? opts.tooltip(values[i]) : values[i]}`;
      dot.appendChild(tip);
      svg.appendChild(dot);
    });

    labels.forEach((label, i) => {
      svg.appendChild(text(x(i), height - 6, label, { 'text-anchor': 'middle', fill: labelColor }));
    });

    host.appendChild(svg);
  }

  /* 纵向柱状图 */
  function bars(host, opts) {
    clear(host);
    const width = host.clientWidth || 480;
    const height = opts.height || 220;
    const pad = { t: 16, r: 10, b: 30, l: 46 };
    const values = opts.values;
    const labels = opts.labels;
    const color = opts.color || '#2f5bea';
    const grid = opts.grid || GRID;
    const labelColor = opts.labelColor || LABEL;
    const max = niceMax(Math.max.apply(null, values.concat([1])) * 1.1);
    const innerW = width - pad.l - pad.r;
    const innerH = height - pad.t - pad.b;
    const slot = innerW / values.length;
    const barW = Math.min(34, slot * 0.52);

    const svg = root(width, height);

    for (let i = 0; i <= 3; i++) {
      const gy = pad.t + (innerH * i) / 3;
      svg.appendChild(el('line', { x1: pad.l, x2: width - pad.r, y1: gy, y2: gy, stroke: grid, 'stroke-width': 1 }));
      const val = max - (max * i) / 3;
      svg.appendChild(text(pad.l - 8, gy + 4, opts.axisFormat ? opts.axisFormat(val) : Math.round(val), { 'text-anchor': 'end', fill: labelColor }));
    }

    values.forEach((v, i) => {
      const barH = Math.max(2, (Math.min(v, max) / max) * innerH);
      const cx = pad.l + slot * i + slot / 2;
      const rect = el('rect', {
        x: cx - barW / 2, y: pad.t + innerH - barH, width: barW, height: barH,
        rx: 4, fill: opts.colors ? opts.colors[i] : color
      });
      const tip = el('title');
      tip.textContent = `${labels[i]}：${opts.tooltip ? opts.tooltip(v) : v}`;
      rect.appendChild(tip);
      svg.appendChild(rect);

      const label = labels[i].length > 6 ? labels[i].slice(0, 5) + '…' : labels[i];
      const t = text(cx, height - 8, label, { 'text-anchor': 'middle', fill: labelColor });
      const ltip = el('title');
      ltip.textContent = labels[i];
      t.appendChild(ltip);
      svg.appendChild(t);
    });

    host.appendChild(svg);
  }

  /* 环形图 */
  function donut(host, opts) {
    clear(host);
    const size = opts.size || 158;
    const thickness = opts.thickness || 15;
    const r = size / 2 - thickness / 2 - 2;
    const c = size / 2;
    const total = opts.items.reduce((s, it) => s + it.value, 0) || 1;
    const circumference = 2 * Math.PI * r;

    const svg = root(size, size);
    svg.style.width = size + 'px';
    svg.style.height = size + 'px';

    svg.appendChild(el('circle', {
      cx: c, cy: c, r, fill: 'none', stroke: opts.track || '#f2f4f8', 'stroke-width': thickness
    }));

    let offset = 0;
    opts.items.forEach(it => {
      const len = (it.value / total) * circumference;
      if (len > 0) {
        const arc = el('circle', {
          cx: c, cy: c, r, fill: 'none',
          stroke: it.color, 'stroke-width': thickness,
          'stroke-dasharray': `${Math.max(len - 2, 0.6)} ${circumference}`,
          'stroke-dashoffset': -offset,
          transform: `rotate(-90 ${c} ${c})`
        });
        const tip = el('title');
        tip.textContent = `${it.label}：${it.value}`;
        arc.appendChild(tip);
        svg.appendChild(arc);
      }
      offset += len;
    });

    svg.appendChild(text(c, c - 2, String(opts.centerValue != null ? opts.centerValue : total), {
      'text-anchor': 'middle', fill: opts.centerColor || '#1b2230', 'font-size': 18, 'font-weight': 650
    }));
    svg.appendChild(text(c, c + 16, opts.centerLabel || '总数', {
      'text-anchor': 'middle', fill: opts.labelColor || LABEL, 'font-size': 11
    }));

    host.appendChild(svg);
  }

  return { line, bars, donut };
})();
