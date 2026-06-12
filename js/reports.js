/* ============================================================
   HaulHQ — Reports: P&L, Broker Scoreboard, Tax Estimator
   ============================================================ */

const repState = { tab: 'pl', year: new Date().getFullYear(), gran: 'month' };

function repSetTab(t) { repState.tab = t; rerender(); }
function repSetYear(y) { repState.year = parseInt(y, 10); rerender(); }
function repSetGran(g) { repState.gran = g; rerender(); }
function repPrint() { window.print(); }

function repYears() {
  const ys = new Set([new Date().getFullYear()]);
  Store.state.loads.forEach(l => { const d = Store.loadDate(l); if (d) ys.add(parseInt(d.slice(0, 4), 10)); });
  Store.state.expenses.forEach(e => { if (e.date) ys.add(parseInt(e.date.slice(0, 4), 10)); });
  return [...ys].filter(y => y > 2000).sort().reverse();
}

function renderReports(el) {
  el.innerHTML = `
    <div class="tabs">
      <button class="tab ${repState.tab === 'pl' ? 'active' : ''}" onclick="repSetTab('pl')">Profit &amp; Loss</button>
      <button class="tab ${repState.tab === 'brokers' ? 'active' : ''}" onclick="repSetTab('brokers')">Broker Scoreboard</button>
      <button class="tab ${repState.tab === 'tax' ? 'active' : ''}" onclick="repSetTab('tax')">Tax Estimator</button>
    </div>
    <div id="repBody"></div>
  `;
  const body = $('#repBody');
  if (repState.tab === 'pl') renderPL(body);
  else if (repState.tab === 'brokers') renderBrokers(body);
  else renderTax(body);
}

/* ---------------- P&L ---------------- */
function plPeriods() {
  const y = repState.year;
  const lastDay = (yy, mm) => new Date(yy, mm + 1, 0).getDate();
  if (repState.gran === 'month') {
    return Array.from({ length: 12 }, (_, m) => ({
      label: MONTHS_SHORT[m],
      start: y + '-' + String(m + 1).padStart(2, '0') + '-01',
      end: y + '-' + String(m + 1).padStart(2, '0') + '-' + String(lastDay(y, m)).padStart(2, '0'),
    }));
  }
  if (repState.gran === 'quarter') {
    return [1, 2, 3, 4].map(q => { const r = Store.quarterRange(y, q); return { label: 'Q' + q, ...r }; });
  }
  return [{ label: String(y), start: y + '-01-01', end: y + '-12-31' }];
}

function renderPL(el) {
  const periods = plPeriods();
  const yearOpts = repYears().map(y => `<option ${repState.year === y ? 'selected' : ''}>${y}</option>`).join('');

  /* build column data */
  const cols = periods.map(p => {
    const loads = Store.loadsIn(p.start, p.end);
    const exps = Store.expensesIn(p.start, p.end);
    const lineHaul = loads.reduce((s, l) => s + num(l.rate), 0);
    const accessorial = loads.reduce((s, l) => s + num(l.detention) + num(l.otherPay), 0);
    const lbFees = loads.reduce((s, l) => s + num(l.loadboardFee), 0);
    const facFees = loads.reduce((s, l) => s + num(l.factoringFee), 0);
    const byCat = {};
    exps.forEach(e => byCat[e.category] = (byCat[e.category] || 0) + num(e.amount));
    const expTotal = exps.reduce((s, e) => s + num(e.amount), 0);
    const netRev = lineHaul + accessorial - lbFees - facFees;
    return { lineHaul, accessorial, lbFees, facFees, netRev, byCat, expTotal, profit: netRev - expTotal };
  });
  const totals = cols.reduce((t, c) => {
    t.lineHaul += c.lineHaul; t.accessorial += c.accessorial; t.lbFees += c.lbFees; t.facFees += c.facFees;
    t.netRev += c.netRev; t.expTotal += c.expTotal; t.profit += c.profit;
    Object.entries(c.byCat).forEach(([k, v]) => t.byCat[k] = (t.byCat[k] || 0) + v);
    return t;
  }, { lineHaul: 0, accessorial: 0, lbFees: 0, facFees: 0, netRev: 0, expTotal: 0, profit: 0, byCat: {} });

  const showTotal = periods.length > 1;
  const cell = v => `<td class="num">${v === 0 ? '<span class="faint">—</span>' : fmtMoney0(v)}</td>`;
  const cellNeg = v => `<td class="num">${v === 0 ? '<span class="faint">—</span>' : '(' + fmtMoney0(v).replace('$', '$') + ')'}</td>`;
  const row = (label, vals, total, { indent = false, neg = false, strong = false } = {}) =>
    `<tr class="${strong ? 'pl-total' : ''}"><td class="${indent ? 'indent' : strong ? 'strong' : ''}">${label}</td>${vals.map(neg ? cellNeg : cell).join('')}${showTotal ? (neg ? cellNeg(total) : cell(total)) : ''}</tr>`;

  const usedCats = CATEGORIES.filter(c => (totals.byCat[c.id] || 0) > 0);
  const catRows = usedCats.map(c =>
    row(`<span class="cat-pill"><span class="dot" style="background:${c.color}"></span>${c.label}</span>`,
      cols.map(x => x.byCat[c.id] || 0), totals.byCat[c.id] || 0, { indent: false })).join('');

  el.innerHTML = `
    <div class="filter-bar no-print">
      <select class="select input inline" style="width:auto" onchange="repSetYear(this.value)">${yearOpts}</select>
      <div class="chips">
        ${[['month', 'Monthly'], ['quarter', 'Quarterly'], ['year', 'Annual']].map(([v, l]) =>
          `<button class="chip ${repState.gran === v ? 'active' : ''}" onclick="repSetGran('${v}')">${l}</button>`).join('')}
      </div>
      <div style="margin-left:auto;display:flex;gap:9px">
        <button class="btn btn-ghost" onclick="repExportPL()">${icon('download')} CSV</button>
        <button class="btn btn-ghost" onclick="repPrint()">${icon('print')} Print</button>
      </div>
    </div>
    <div class="card">
      <div class="card-title">${icon('file')} Profit &amp; Loss — ${repState.year} <span class="right faint">${escapeHtml(Store.state.settings.businessName || '')}</span></div>
      <div class="table-wrap">
        <table class="tbl pl-table">
          <thead><tr><th style="min-width:180px"></th>${periods.map(p => `<th class="num">${p.label}</th>`).join('')}${showTotal ? '<th class="num">Total</th>' : ''}</tr></thead>
          <tbody>
            <tr class="pl-section"><td colspan="${periods.length + (showTotal ? 2 : 1)}">Revenue</td></tr>
            ${row('Line haul', cols.map(c => c.lineHaul), totals.lineHaul)}
            ${row('Detention &amp; other pay', cols.map(c => c.accessorial), totals.accessorial)}
            ${row('Load board fees', cols.map(c => -0 + c.lbFees), totals.lbFees, { neg: true })}
            ${row('Factoring fees', cols.map(c => c.facFees), totals.facFees, { neg: true })}
            ${row('Net revenue', cols.map(c => c.netRev), totals.netRev, { strong: true })}
            <tr class="pl-section"><td colspan="${periods.length + (showTotal ? 2 : 1)}">Operating Expenses</td></tr>
            ${catRows || `<tr><td class="faint" colspan="${periods.length + (showTotal ? 2 : 1)}">No expenses recorded</td></tr>`}
            ${row('Total expenses', cols.map(c => c.expTotal), totals.expTotal, { strong: true })}
            <tr class="pl-section"><td colspan="${periods.length + (showTotal ? 2 : 1)}">Bottom Line</td></tr>
            <tr class="pl-total"><td class="strong">Net profit</td>
              ${cols.map(c => `<td class="num ${c.profit >= 0 ? 'pos' : 'neg'}">${fmtMoney0(c.profit)}</td>`).join('')}
              ${showTotal ? `<td class="num ${totals.profit >= 0 ? 'pos' : 'neg'}">${fmtMoney0(totals.profit)}</td>` : ''}
            </tr>
            <tr><td class="indent">Margin</td>
              ${cols.map(c => `<td class="num dim">${c.netRev > 0 ? fmtNum(c.profit / c.netRev * 100, 0) + '%' : '—'}</td>`).join('')}
              ${showTotal ? `<td class="num dim">${totals.netRev > 0 ? fmtNum(totals.profit / totals.netRev * 100, 0) + '%' : '—'}</td>` : ''}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function repExportPL() {
  const periods = plPeriods();
  const header = ['Line item', ...periods.map(p => p.label)];
  const rows = [];
  const cols = periods.map(p => {
    const loads = Store.loadsIn(p.start, p.end);
    const exps = Store.expensesIn(p.start, p.end);
    return { loads, exps };
  });
  rows.push(['Line haul', ...cols.map(c => c.loads.reduce((s, l) => s + num(l.rate), 0).toFixed(2))]);
  rows.push(['Detention & other pay', ...cols.map(c => c.loads.reduce((s, l) => s + num(l.detention) + num(l.otherPay), 0).toFixed(2))]);
  rows.push(['Load board fees', ...cols.map(c => (-c.loads.reduce((s, l) => s + num(l.loadboardFee), 0)).toFixed(2))]);
  rows.push(['Factoring fees', ...cols.map(c => (-c.loads.reduce((s, l) => s + num(l.factoringFee), 0)).toFixed(2))]);
  CATEGORIES.forEach(cat => {
    const vals = cols.map(c => c.exps.filter(e => e.category === cat.id).reduce((s, e) => s + num(e.amount), 0));
    if (vals.some(v => v > 0)) rows.push([cat.label, ...vals.map(v => (-v).toFixed(2))]);
  });
  rows.push(['Net profit', ...cols.map(c => {
    const rev = c.loads.reduce((s, l) => s + Store.loadNet(l), 0);
    const ex = c.exps.reduce((s, e) => s + num(e.amount), 0);
    return (rev - ex).toFixed(2);
  })]);
  downloadFile('haulhq-pnl-' + repState.year + '.csv', toCSV(header, rows), 'text/csv');
  toast('P&L exported', 'info');
}

/* ---------------- broker scoreboard ---------------- */
function renderBrokers(el) {
  const stats = Store.brokerStats();
  if (stats.length === 0) {
    el.innerHTML = `<div class="card"><div class="empty">
      <div class="e-icon">${icon('briefcase')}</div>
      <h3>No broker history yet</h3>
      <p>As you deliver loads, HaulHQ scores every broker — who pays best per mile, who pays fastest, and who still owes you.</p>
    </div></div>`;
    return;
  }
  const best = stats.reduce((a, b) => (b.rpm || 0) > (a.rpm || 0) ? b : a, stats[0]);
  const fastest = stats.filter(s => s.avgPay !== null).sort((a, b) => a.avgPay - b.avgPay)[0];

  const rows = stats.map(b => `<tr>
    <td class="strong">${escapeHtml(b.name)}</td>
    <td class="num">${b.loads}</td>
    <td class="num">${fmtMoney0(b.gross)}</td>
    <td class="num strong">${fmtMoney0(b.net)}</td>
    <td class="num">${fmtNum(b.miles)}</td>
    <td class="num">${b.rpm !== null ? '$' + fmtNum(b.rpm, 2) : '—'}</td>
    <td class="num">${b.avgPay !== null ? fmtNum(b.avgPay, 0) + 'd' : '<span class="faint">—</span>'}</td>
    <td class="num">${b.unpaid > 0 ? `<span class="neg">${fmtMoney0(b.unpaid)}</span>` : '<span class="faint">—</span>'}</td>
  </tr>`).join('');

  el.innerHTML = `
    <div class="grid grid-3">
      <div class="card kpi"><div class="kpi-label">${icon('briefcase')} Brokers Worked</div><div class="kpi-value">${stats.length}</div></div>
      <div class="card kpi"><div class="kpi-label">${icon('dollar')} Best Rate</div><div class="kpi-value" style="font-size:22px">${escapeHtml(best.name)}</div><div class="kpi-sub">$${fmtNum(best.rpm || 0, 2)}/mi gross average</div></div>
      <div class="card kpi"><div class="kpi-label">${icon('zap')} Fastest Payer</div><div class="kpi-value" style="font-size:22px">${fastest ? escapeHtml(fastest.name) : '—'}</div><div class="kpi-sub">${fastest ? 'pays in ~' + fmtNum(fastest.avgPay, 0) + ' days' : 'no paid loads yet'}</div></div>
    </div>
    <div class="card mt">
      <div class="card-title">${icon('briefcase')} Broker Scoreboard <span class="right faint">all time</span></div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>Broker</th><th class="num">Loads</th><th class="num">Gross</th><th class="num">Net</th><th class="num">Miles</th><th class="num">$/mi</th><th class="num">Avg Pay</th><th class="num">Owes You</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
}

/* ---------------- tax estimator ---------------- */
function renderTax(el) {
  const y = new Date().getFullYear();
  const m = Store.metrics(y + '-01-01', todayISO());
  const profit = Math.max(0, m.profit);
  const taxRate = num(Store.state.settings.taxRate);

  const seBase = profit * 0.9235;
  const seTax = seBase * 0.153;
  const incomeTaxable = Math.max(0, profit - seTax / 2);
  const incomeTax = incomeTaxable * taxRate / 100;
  const totalTax = seTax + incomeTax;
  const quarterly = totalTax / 4;
  const effRate = profit > 0 ? totalTax / profit * 100 : 0;

  const dueDates = [
    ['Q1 (Jan–Mar)', 'April 15'], ['Q2 (Apr–May)', 'June 15'],
    ['Q3 (Jun–Aug)', 'September 15'], ['Q4 (Sep–Dec)', 'January 15'],
  ];

  el.innerHTML = `
    <div class="grid grid-23">
      <div class="card">
        <div class="card-title">${icon('calculator')} ${y} Self-Employment Tax Estimate</div>
        <div class="result-grid" style="grid-template-columns:repeat(2,1fr)">
          <div class="result-cell"><div class="r-l">Net Profit YTD</div><div class="r-v">${fmtMoney0(m.profit)}</div><div class="r-s">revenue ${fmtMoney0(m.revenue)} − expenses ${fmtMoney0(m.expenses)}</div></div>
          <div class="result-cell"><div class="r-l">Self-Employment Tax</div><div class="r-v">${fmtMoney0(seTax)}</div><div class="r-s">15.3% of ${fmtMoney0(seBase)} (92.35% of profit)</div></div>
          <div class="result-cell"><div class="r-l">Est. Income Tax</div><div class="r-v">${fmtMoney0(incomeTax)}</div><div class="r-s">at ${fmtNum(taxRate, 0)}% — adjust in Settings</div></div>
          <div class="result-cell hl"><div class="r-l">Total Est. Tax YTD</div><div class="r-v">${fmtMoney0(totalTax)}</div><div class="r-s">≈ ${fmtNum(effRate, 0)}% effective rate</div></div>
        </div>
        <div class="divider"></div>
        <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
          <div class="ph-stat"><div class="l">Set Aside Per Quarter</div><div class="v" style="color:var(--accent)">${fmtMoney0(quarterly)}</div></div>
          <div class="ph-stat"><div class="l">Per Month</div><div class="v">${fmtMoney0(totalTax / Math.max(1, new Date().getMonth() + 1))}</div></div>
          <div class="ph-stat"><div class="l">Rule of Thumb</div><div class="v">${fmtNum(Math.max(20, Math.ceil(effRate / 5) * 5), 0)}% of profit</div></div>
        </div>
        <div class="note mt">${icon('info')}<span>A planning estimate, not tax advice. It ignores deductions like per-diem, depreciation (often huge for a truck), QBI, and your filing status. A trucking-savvy CPA usually saves owner-operators far more than they cost.</span></div>
      </div>

      <div class="card" style="align-self:start">
        <div class="card-title">${icon('calendar')} Quarterly Due Dates</div>
        ${dueDates.map(([q, d]) => `<div class="list-row">
          <div class="lr-icon" style="background:var(--accent-soft);color:var(--accent)">${icon('calendar')}</div>
          <div class="lr-body"><div class="lr-title">${q}</div><div class="lr-sub">IRS Form 1040-ES</div></div>
          <div class="lr-right"><div class="lr-amount">${d}</div></div>
        </div>`).join('')}
        <div class="note mt">${icon('zap')}<span>Open a separate savings account and move <b>${fmtNum(Math.max(20, Math.ceil(effRate / 5) * 5), 0)}%</b> of every settlement into it. Tax day stops being scary.</span></div>
      </div>
    </div>
  `;
}
