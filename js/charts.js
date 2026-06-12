/* ============================================================
   HaulHQ — lightweight SVG chart engine (no dependencies)
   ============================================================ */

const Charts = {

  niceMax(v) {
    if (!isFinite(v) || v <= 0) return 100;
    const pow = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
      if (m * pow >= v) return m * pow;
    }
    return 10 * pow;
  },

  /* ---------- grouped bar chart ---------- */
  bars(el, { labels, series, height = 250, money = true }) {
    const W = 860, H = height, padL = 54, padR = 12, padT = 12, padB = 28;
    const innerW = W - padL - padR, innerH = H - padT - padB;
    const maxVal = Math.max(1, ...series.flatMap(s => s.values.map(v => v || 0)));
    const max = this.niceMax(maxVal * 1.08);
    const n = Math.max(1, labels.length);
    const groupW = innerW / n;
    const barW = Math.max(5, Math.min(26, (groupW - 12) / series.length));

    let svg = `<svg viewBox="0 0 ${W} ${H}" class="chart" preserveAspectRatio="xMidYMid meet">`;
    for (let i = 0; i <= 4; i++) {
      const y = padT + innerH - (innerH * i / 4);
      const v = max * i / 4;
      svg += `<line class="grid" x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}"/>`;
      svg += `<text class="tick" x="${padL - 8}" y="${y + 4}" text-anchor="end">${money ? fmtCompact(v) : fmtNum(v)}</text>`;
    }
    labels.forEach((lb, i) => {
      const gx = padL + groupW * i + groupW / 2;
      const totalW = barW * series.length + 4 * (series.length - 1);
      series.forEach((s, si) => {
        const v = s.values[i] || 0;
        const h = Math.max(0, innerH * v / max);
        const x = gx - totalW / 2 + si * (barW + 4);
        svg += `<rect x="${x.toFixed(1)}" y="${(padT + innerH - h).toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3.5" fill="${s.color}" opacity="0.92"><title>${escapeHtml(lb)} — ${escapeHtml(s.name)}: ${money ? fmtMoney(v) : fmtNum(v)}</title></rect>`;
      });
      const every = n > 14 ? Math.ceil(n / 12) : 1;
      if (i % every === 0) svg += `<text class="tick" x="${gx}" y="${H - 8}" text-anchor="middle">${escapeHtml(lb)}</text>`;
    });
    svg += '</svg>';

    el.innerHTML = `<div class="chart-legend">${series.map(s => `<span><i style="background:${s.color}"></i>${escapeHtml(s.name)}</span>`).join('')}</div>` + svg;
  },

  /* ---------- line / area chart ---------- */
  line(el, { labels, values, color = '#ff7a18', height = 230, money = true, name = '' }) {
    const W = 860, H = height, padL = 54, padR = 14, padT = 14, padB = 28;
    const innerW = W - padL - padR, innerH = H - padT - padB;
    const n = values.length;
    if (n === 0) { el.innerHTML = '<div class="empty"><p>No data yet</p></div>'; return; }

    const maxVal = Math.max(1, ...values);
    const minVal = Math.min(0, ...values);
    const max = this.niceMax(maxVal * 1.08);
    const min = minVal < 0 ? -this.niceMax(-minVal * 1.08) : 0;
    const range = max - min || 1;
    const xAt = i => padL + (n === 1 ? innerW / 2 : innerW * i / (n - 1));
    const yAt = v => padT + innerH - innerH * (v - min) / range;

    const gid = 'lg' + Math.floor(Math.random() * 1e6);
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="chart" preserveAspectRatio="xMidYMid meet">`;
    svg += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity="0.28"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>`;

    for (let i = 0; i <= 4; i++) {
      const v = min + range * i / 4;
      const y = yAt(v);
      svg += `<line class="grid" x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}"/>`;
      svg += `<text class="tick" x="${padL - 8}" y="${y + 4}" text-anchor="end">${money ? fmtCompact(v) : fmtNum(v, 1)}</text>`;
    }
    if (min < 0) {
      const y0 = yAt(0);
      svg += `<line x1="${padL}" y1="${y0}" x2="${W - padR}" y2="${y0}" stroke="${color}" stroke-opacity="0.35" stroke-dasharray="4 4"/>`;
    }

    const pts = values.map((v, i) => xAt(i).toFixed(1) + ',' + yAt(v).toFixed(1));
    svg += `<path d="M${pts.join('L')}L${xAt(n - 1).toFixed(1)},${yAt(Math.max(min, 0)).toFixed(1)}L${xAt(0).toFixed(1)},${yAt(Math.max(min, 0)).toFixed(1)}Z" fill="url(#${gid})"/>`;
    svg += `<path d="M${pts.join('L')}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;

    values.forEach((v, i) => {
      svg += `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(v).toFixed(1)}" r="3.2" fill="${color}"><title>${escapeHtml(labels[i] || '')}${name ? ' — ' + escapeHtml(name) : ''}: ${money ? fmtMoney(v) : fmtNum(v, 1)}</title></circle>`;
    });

    const every = Math.max(1, Math.ceil(n / 10));
    labels.forEach((lb, i) => {
      if (i % every === 0 || i === n - 1) {
        svg += `<text class="tick" x="${xAt(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${escapeHtml(lb)}</text>`;
      }
    });
    svg += '</svg>';
    el.innerHTML = svg;
  },

  /* ---------- donut ---------- */
  donut(el, { slices, centerLabel = '', centerValue = '', maxLegend = 9 }) {
    const total = slices.reduce((s, x) => s + x.value, 0);
    if (total <= 0) {
      el.innerHTML = `<div class="empty" style="padding:28px 10px"><p>No data for this period</p></div>`;
      return;
    }
    const size = 190, r = 72, cx = size / 2, cy = size / 2;
    const C = 2 * Math.PI * r;
    let acc = 0;
    let rings = '';
    const shown = slices.filter(s => s.value > 0);
    shown.forEach(s => {
      const frac = s.value / total;
      const len = frac * C;
      rings += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="22" stroke-dasharray="${Math.max(0, len - 2.5)} ${C - Math.max(0, len - 2.5)}" stroke-dashoffset="${-acc}" transform="rotate(-90 ${cx} ${cy})" stroke-linecap="butt"><title>${escapeHtml(s.label)}: ${fmtMoney(s.value)} (${fmtNum(frac * 100, 1)}%)</title></circle>`;
      acc += len;
    });

    const top = shown.slice(0, maxLegend);
    const rest = shown.slice(maxLegend);
    const restTotal = rest.reduce((s, x) => s + x.value, 0);
    let legend = top.map(s => `
      <div class="dl-row">
        <i style="background:${s.color}"></i>
        <span class="dl-name">${escapeHtml(s.label)}</span>
        <span class="dl-val">${fmtMoney0(s.value)}</span>
        <span class="dl-pct">${fmtNum(s.value / total * 100, 0)}%</span>
      </div>`).join('');
    if (rest.length) {
      legend += `<div class="dl-row"><i style="background:var(--text-faint)"></i><span class="dl-name">Other (${rest.length})</span><span class="dl-val">${fmtMoney0(restTotal)}</span><span class="dl-pct">${fmtNum(restTotal / total * 100, 0)}%</span></div>`;
    }

    el.innerHTML = `
      <div class="donut-wrap">
        <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" style="flex-shrink:0">
          ${rings}
          <text x="${cx}" y="${cy - 8}" text-anchor="middle" class="donut-center-label">${escapeHtml(centerLabel)}</text>
          <text x="${cx}" y="${cy + 14}" text-anchor="middle" class="donut-center-value">${escapeHtml(centerValue)}</text>
        </svg>
        <div class="donut-legend">${legend}</div>
      </div>`;
  },
};
