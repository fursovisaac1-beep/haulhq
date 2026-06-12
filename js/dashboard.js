/* ============================================================
   HaulHQ — Dashboard view
   ============================================================ */

let dashPeriod = 'this_month';

function dashSetPeriod(v) {
  dashPeriod = v;
  rerender();
}

function deltaBadge(cur, prev, invert = false) {
  if (prev === null || prev === undefined || prev === 0 || !isFinite(prev)) return '';
  const pct = (cur - prev) / Math.abs(prev) * 100;
  if (!isFinite(pct)) return '';
  const up = pct >= 0;
  const good = invert ? !up : up;
  const cls = Math.abs(pct) < 0.5 ? 'flat' : good ? 'up' : 'down';
  const arrow = Math.abs(pct) < 0.5 ? '' : icon(up ? 'arrowUp' : 'arrowDown');
  return `<span class="delta ${cls}">${arrow}${fmtNum(Math.abs(pct), 0)}%</span>`;
}

function renderDashboard(el) {
  if (!Store.state.meta.initialized) { renderWelcome(el); return; }

  const range = Store.periodRange(dashPeriod);
  const m = Store.metrics(range.start, range.end);
  const prev = Store.prevRange(dashPeriod);
  const pm = prev ? Store.metrics(prev.start, prev.end) : null;
  const st = Store.state.settings;

  const periodOpts = [
    ['this_month', 'This Month'], ['last_month', 'Last Month'], ['this_quarter', 'This Quarter'],
    ['ytd', 'Year to Date'], ['last12', 'Last 12 Months'], ['all', 'All Time'],
  ].map(([v, l]) => `<option value="${v}" ${dashPeriod === v ? 'selected' : ''}>${l}</option>`).join('');

  /* goals (shown for month periods) */
  let goalsHtml = '';
  if ((dashPeriod === 'this_month' || dashPeriod === 'last_month') && (num(st.monthlyRevenueGoal) > 0 || num(st.monthlyProfitGoal) > 0)) {
    const rows = [];
    if (num(st.monthlyRevenueGoal) > 0) {
      const p = Math.min(100, m.revenue / num(st.monthlyRevenueGoal) * 100);
      rows.push(`<div class="goal-row"><div class="g-head"><span class="g-name">${icon('target')} Revenue Goal</span><span class="g-val">${fmtMoney0(m.revenue)} / ${fmtMoney0(num(st.monthlyRevenueGoal))}</span></div><div class="progress ${p >= 100 ? 'green' : ''}"><div style="width:${p}%"></div></div></div>`);
    }
    if (num(st.monthlyProfitGoal) > 0) {
      const p = Math.min(100, Math.max(0, m.profit / num(st.monthlyProfitGoal) * 100));
      rows.push(`<div class="goal-row"><div class="g-head"><span class="g-name">${icon('flame')} Profit Goal</span><span class="g-val">${fmtMoney0(m.profit)} / ${fmtMoney0(num(st.monthlyProfitGoal))}</span></div><div class="progress ${p >= 100 ? 'green' : 'amber'}"><div style="width:${p}%"></div></div></div>`);
    }
    goalsHtml = `<div class="card mt">${rows.join('')}</div>`;
  }

  /* unpaid invoices */
  const unpaid = Store.unpaidLoads();
  const unpaidTotal = unpaid.reduce((s, u) => s + u.net, 0);
  const unpaidHtml = unpaid.length === 0
    ? `<div class="empty" style="padding:24px 10px"><p>No outstanding invoices. Everything's collected. 🤝</p></div>`
    : unpaid.slice(0, 6).map(u => {
      const l = u.load;
      const cls = u.days > 30 ? 'danger' : u.days > 15 ? 'warn' : 'ok';
      return `<div class="list-row">
        <div class="lr-icon" style="background:var(--blue-soft);color:var(--blue)">${icon('clock')}</div>
        <div class="lr-body">
          <div class="lr-title">${escapeHtml(l.broker || 'Unknown')} · ${escapeHtml(l.refNum || '')}</div>
          <div class="lr-sub">${escapeHtml(l.originCity)}, ${escapeHtml(l.originState)} → ${escapeHtml(l.destCity)}, ${escapeHtml(l.destState)}</div>
        </div>
        <div class="lr-right">
          <div class="lr-amount">${fmtMoney0(u.net)}</div>
          <span class="badge ${cls}" style="margin-top:2px">${u.days}d out</span>
        </div>
      </div>`;
    }).join('');

  /* maintenance alerts */
  const due = Store.maintenanceDue().filter(d => d.status !== 'ok');
  const dueHtml = Store.state.reminders.length === 0
    ? `<div class="empty" style="padding:24px 10px"><p>No maintenance reminders set up yet.</p><button class="btn btn-ghost btn-sm" onclick="navigate('maintenance')">Set up reminders</button></div>`
    : due.length === 0
      ? `<div class="empty" style="padding:24px 10px"><p style="color:var(--green)">✓ All maintenance up to date</p></div>`
      : due.slice(0, 5).map(d => {
        const r = d.reminder;
        const what = d.milesLeft !== null && d.milesLeft <= (d.daysLeft === null ? Infinity : d.daysLeft * 100)
          ? (d.milesLeft <= 0 ? fmtNum(-d.milesLeft) + ' mi overdue' : fmtNum(d.milesLeft) + ' mi left')
          : (d.daysLeft <= 0 ? (-d.daysLeft) + ' days overdue' : d.daysLeft + ' days left');
        return `<div class="list-row">
          <div class="lr-icon" style="background:${d.status === 'overdue' ? 'var(--red-soft)' : 'var(--amber-soft)'};color:${d.status === 'overdue' ? 'var(--red)' : 'var(--amber)'}">${icon('wrench')}</div>
          <div class="lr-body"><div class="lr-title">${escapeHtml(r.name)}</div><div class="lr-sub">${what}</div></div>
          <div class="lr-right"><span class="badge ${d.status === 'overdue' ? 'danger' : 'warn'}">${d.status === 'overdue' ? 'Overdue' : 'Due soon'}</span></div>
        </div>`;
      }).join('');

  /* recent activity */
  const recentLoads = Store.state.loads
    .filter(l => REVENUE_STATUSES.includes(l.status))
    .map(l => ({ date: Store.loadDate(l), type: 'load', title: (l.broker || 'Load') + ' · ' + (l.refNum || ''), sub: l.originCity + ', ' + l.originState + ' → ' + l.destCity + ', ' + l.destState, amount: Store.loadNet(l) }));
  const recentExp = Store.state.expenses
    .map(e => ({ date: e.date, type: 'exp', title: catById(e.category).label, sub: e.vendor || '', amount: -num(e.amount) }));
  const recent = [...recentLoads, ...recentExp].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  const recentHtml = recent.length === 0
    ? `<div class="empty" style="padding:24px 10px"><p>No activity yet — add your first load or expense.</p></div>`
    : recent.map(r => `<div class="list-row">
        <div class="lr-icon" style="background:${r.amount >= 0 ? 'var(--green-soft)' : 'var(--bg-4)'};color:${r.amount >= 0 ? 'var(--green)' : 'var(--text-dim)'}">${icon(r.type === 'load' ? 'truck' : 'receipt')}</div>
        <div class="lr-body"><div class="lr-title">${escapeHtml(r.title)}</div><div class="lr-sub">${escapeHtml(r.sub)}</div></div>
        <div class="lr-right"><div class="lr-amount" style="color:${r.amount >= 0 ? 'var(--green)' : 'var(--text)'}">${r.amount >= 0 ? '+' : '−'}${fmtMoney0(Math.abs(r.amount))}</div><div class="lr-meta">${fmtDateShort(r.date)}</div></div>
      </div>`).join('');

  const mpg = Store.avgMPG();

  el.innerHTML = `
    <div class="filter-bar">
      <select class="select input inline" onchange="dashSetPeriod(this.value)" style="width:auto;font-weight:700">${periodOpts}</select>
      ${Store.state.meta.demo ? `<span class="badge warn">${icon('info')} Sample data — clear it in Settings when ready</span>` : ''}
      <div style="margin-left:auto" class="faint hide-sm">${escapeHtml(st.businessName || '')}</div>
    </div>

    <div class="grid grid-4">
      <div class="card kpi">
        <div class="kpi-accent" style="background:var(--green)"></div>
        <div class="kpi-label">${icon('dollar')} Net Revenue</div>
        <div class="kpi-value">${fmtMoney0(m.revenue)}</div>
        <div class="kpi-sub">${pm ? deltaBadge(m.revenue, pm.revenue) : ''}<span>${m.loadCount} load${m.loadCount === 1 ? '' : 's'} delivered</span></div>
      </div>
      <div class="card kpi">
        <div class="kpi-accent" style="background:var(--red)"></div>
        <div class="kpi-label">${icon('receipt')} Expenses</div>
        <div class="kpi-value">${fmtMoney0(m.expenses)}</div>
        <div class="kpi-sub">${pm ? deltaBadge(m.expenses, pm.expenses, true) : ''}<span>${fmtMoney0(m.fuelCost)} fuel</span></div>
      </div>
      <div class="card kpi">
        <div class="kpi-accent" style="background:${m.profit >= 0 ? 'var(--accent)' : 'var(--red)'}"></div>
        <div class="kpi-label">${icon('flame')} Net Profit</div>
        <div class="kpi-value" style="color:${m.profit >= 0 ? 'inherit' : 'var(--red)'}">${fmtMoney0(m.profit)}</div>
        <div class="kpi-sub">${pm ? deltaBadge(m.profit, pm.profit) : ''}<span>${m.margin !== null ? fmtNum(m.margin, 0) + '% margin' : '—'}</span></div>
      </div>
      <div class="card kpi">
        <div class="kpi-accent" style="background:var(--blue)"></div>
        <div class="kpi-label">${icon('route')} Profit / Mile</div>
        <div class="kpi-value">${m.ppm !== null ? '$' + fmtNum(m.ppm, 2) : '—'}</div>
        <div class="kpi-sub"><span>${m.rpmAll !== null ? '$' + fmtNum(m.rpmAll, 2) + '/mi revenue' : ''}</span><span>${m.cpm !== null ? '$' + fmtNum(m.cpm, 2) + '/mi cost' : ''}</span></div>
      </div>
    </div>

    ${goalsHtml}

    <div class="card stat-strip mt">
      <div class="stat-cell"><div class="s-label">Total Miles</div><div class="s-value">${fmtNum(m.totalMiles)}</div><div class="s-sub">${fmtNum(m.loadedMiles)} loaded · ${fmtNum(m.deadheadMiles)} DH</div></div>
      <div class="stat-cell"><div class="s-label">Deadhead</div><div class="s-value">${m.deadheadPct !== null ? fmtNum(m.deadheadPct, 1) + '%' : '—'}</div><div class="s-sub">of all miles</div></div>
      <div class="stat-cell"><div class="s-label">Rate / Loaded Mi</div><div class="s-value">${m.rpmLoaded !== null ? '$' + fmtNum(m.rpmLoaded, 2) : '—'}</div><div class="s-sub">gross on loaded miles</div></div>
      <div class="stat-cell"><div class="s-label">Avg Load</div><div class="s-value">${m.avgLoad !== null ? fmtMoney0(m.avgLoad) : '—'}</div><div class="s-sub">net per load</div></div>
      <div class="stat-cell"><div class="s-label">Truck MPG</div><div class="s-value">${mpg ? fmtNum(mpg, 1) : '—'}</div><div class="s-sub">from fuel log</div></div>
      <div class="stat-cell"><div class="s-label">Odometer</div><div class="s-value">${fmtNum(Store.currentOdometer())}</div><div class="s-sub">current reading</div></div>
    </div>

    <div class="grid grid-23 mt">
      <div class="card">
        <div class="card-title">${icon('chart')} Revenue vs Expenses — Last 12 Months</div>
        <div id="dashBarChart"></div>
      </div>
      <div class="card">
        <div class="card-title">${icon('receipt')} Where the Money Goes <span class="right faint">${range.label}</span></div>
        <div id="dashDonut"></div>
      </div>
    </div>

    <div class="grid grid-32 mt">
      <div class="card">
        <div class="card-title">${icon('chart')} Profit by Month</div>
        <div id="dashProfitLine"></div>
      </div>
      <div class="card">
        <div class="card-title">${icon('clock')} Waiting on Payment <span class="right" style="color:var(--blue);font-weight:800">${fmtMoney0(unpaidTotal)}</span></div>
        ${unpaidHtml}
        ${unpaid.length > 6 ? `<div style="text-align:center;margin-top:10px"><button class="btn btn-ghost btn-sm" onclick="navigate('loads')">View all ${unpaid.length}</button></div>` : ''}
      </div>
      <div class="card">
        <div class="card-title">${icon('wrench')} Maintenance Alerts</div>
        ${dueHtml}
      </div>
    </div>

    <div class="card mt">
      <div class="card-title">${icon('zap')} Recent Activity</div>
      ${recentHtml}
    </div>
  `;

  /* charts */
  const series = Store.monthlySeries(12);
  Charts.bars($('#dashBarChart'), {
    labels: series.map(s => s.label),
    series: [
      { name: 'Revenue', color: '#2fbf71', values: series.map(s => s.revenue) },
      { name: 'Expenses', color: '#f0506e', values: series.map(s => s.expenses) },
    ],
  });

  const cats = Store.expensesByCategory(range.start, range.end);
  Charts.donut($('#dashDonut'), {
    slices: cats.map(c => ({ label: c.cat.label, value: c.total, color: c.cat.color })),
    centerLabel: 'TOTAL SPENT',
    centerValue: fmtCompact(m.expenses),
  });

  Charts.line($('#dashProfitLine'), {
    labels: series.map(s => s.label),
    values: series.map(s => s.profit),
    color: '#ff7a18',
    name: 'Profit',
  });
}

/* ---------------- welcome / first run ---------------- */
function renderWelcome(el) {
  el.innerHTML = `
    <div class="hero">
      <div class="h-logo">${icon('truck')}</div>
      <h1>Welcome to Haul<span>HQ</span></h1>
      <p>The business command center built for hotshot haulers. Track every load, every gallon, and every dollar — and always know exactly what your truck earns per mile.</p>
      <div class="h-actions">
        <button class="btn btn-primary" onclick="welcomeDemo()" style="padding:12px 26px;font-size:14.5px">${icon('zap')} Explore with Sample Data</button>
        <button class="btn btn-ghost" onclick="welcomeFresh()" style="padding:12px 26px;font-size:14.5px">${icon('plus')} Start Fresh</button>
      </div>
      <div class="h-features">
        <div class="h-feature">${icon('truck')}<div class="f-t">Loads & Invoicing</div><div class="f-d">Track every load from booked to paid, with rate-per-mile math done for you.</div></div>
        <div class="h-feature">${icon('fuel')}<div class="f-t">Fuel, MPG & IFTA</div><div class="f-d">Log fuel stops, watch your real MPG, and get quarterly IFTA summaries.</div></div>
        <div class="h-feature">${icon('chart')}<div class="f-t">P&L & Tax Estimates</div><div class="f-d">Real profit & loss statements and quarterly tax estimates, no spreadsheet needed.</div></div>
        <div class="h-feature">${icon('calculator')}<div class="f-t">"Should I take it?"</div><div class="f-d">Punch in a load offer and instantly see real profit using your actual costs.</div></div>
      </div>
      <p style="margin-top:30px;margin-bottom:0;font-size:12px" class="faint">Your data lives 100% on this device. Nothing is uploaded anywhere. Back it up anytime from Settings.</p>
    </div>
  `;
}

function welcomeDemo() {
  Store.loadDemoData();
  dashPeriod = 'ytd'; /* open on the full picture */
  applyTheme();
  rerender();
  toast('Sample data loaded — explore around! Clear it anytime in Settings.', 'info');
}

function welcomeFresh() {
  Store.state.meta.initialized = true;
  Store.save();
  rerender();
  toast('You\'re all set. Add your first load to get rolling!', 'success');
}
