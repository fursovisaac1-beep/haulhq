/* ============================================================
   HaulHQ — Fuel & IFTA view
   ============================================================ */

let fuelQuarter = null; // 'YYYY-Q'

function fuelSetQuarter(v) { fuelQuarter = v; rerender(); }

function currentQuarterKey() {
  const d = new Date();
  return d.getFullYear() + '-' + (Math.floor(d.getMonth() / 3) + 1);
}

function renderFuel(el) {
  const fills = Store.fuelEntries().slice().reverse(); // newest first
  const mpgHist = Store.mpgHistory();
  const avgMpg = Store.avgMPG();

  /* recent MPG = last 5 fill gaps */
  const recent = mpgHist.slice(-5);
  const recentMpg = recent.length ? recent.reduce((s, x) => s + x.miles, 0) / recent.reduce((s, x) => s + x.gallons, 0) : null;

  const ytd = Store.periodRange('ytd');
  const fuelYtd = Store.state.expenses.filter(e => e.category === 'fuel' && e.date >= ytd.start && e.date <= ytd.end);
  const spentYtd = fuelYtd.reduce((s, e) => s + num(e.amount), 0);
  const galYtd = fuelYtd.reduce((s, e) => s + num(e.gallons), 0);
  const m = Store.metrics(ytd.start, ytd.end);

  const tm = Store.periodRange('this_month');
  const fuelMonth = Store.state.expenses.filter(e => e.category === 'fuel' && e.date >= tm.start && e.date <= tm.end)
    .reduce((s, e) => s + num(e.amount), 0);

  /* quarter selector options: quarters that have data + current */
  const qSet = new Set([currentQuarterKey()]);
  Store.state.expenses.forEach(e => {
    if (e.category === 'fuel') {
      const d = parseISO(e.date);
      if (d) qSet.add(d.getFullYear() + '-' + (Math.floor(d.getMonth() / 3) + 1));
    }
  });
  if (!fuelQuarter || !qSet.has(fuelQuarter)) fuelQuarter = currentQuarterKey();
  const qOpts = [...qSet].sort().reverse().map(q => {
    const [y, qq] = q.split('-');
    return `<option value="${q}" ${fuelQuarter === q ? 'selected' : ''}>Q${qq} ${y}</option>`;
  }).join('');
  const [qy, qq] = fuelQuarter.split('-').map(Number);
  const ifta = Store.iftaSummary(qy, qq);

  /* fill log rows w/ computed mpg */
  const mpgById = {};
  mpgHist.forEach(h => mpgById[h.id] = h);
  const logRows = fills.slice(0, 60).map(e => {
    const h = mpgById[e.id];
    return `<tr class="clickable" onclick="expOpenForm('${e.id}')">
      <td class="dim">${fmtDateShort(e.date)}</td>
      <td>${escapeHtml(e.vendor || '—')}${e.state ? ` <span class="faint">· ${escapeHtml(e.state)}</span>` : ''}</td>
      <td class="num">${fmtNum(num(e.gallons), 1)}</td>
      <td class="num">${num(e.pricePerGal) ? fmtMoney(num(e.pricePerGal)) : '—'}</td>
      <td class="num strong">${fmtMoney(num(e.amount))}</td>
      <td class="num dim">${num(e.odometer) ? fmtNum(num(e.odometer)) : '—'}</td>
      <td class="num">${h ? `<span class="${h.mpg >= (avgMpg || 0) ? 'pos' : 'neg'}">${fmtNum(h.mpg, 1)}</span>` : '<span class="faint">—</span>'}</td>
      <td class="actions-cell" onclick="event.stopPropagation()">
        <button class="row-btn" title="Edit" onclick="expOpenForm('${e.id}')">${icon('edit')}</button>
        <button class="row-btn danger" title="Delete" onclick="expDelete('${e.id}')">${icon('trash')}</button>
      </td>
    </tr>`;
  }).join('');

  const iftaRows = ifta.states.map(s => `<tr>
    <td class="strong">${escapeHtml(s.state)}</td>
    <td class="num">${s.stops}</td>
    <td class="num">${fmtNum(s.gallons, 1)}</td>
    <td class="num strong">${fmtMoney(s.amount)}</td>
  </tr>`).join('');

  el.innerHTML = `
    <div class="page-head">
      <div class="ph-stats">
        <div class="ph-stat"><div class="l">Avg MPG</div><div class="v">${avgMpg ? fmtNum(avgMpg, 1) : '—'}</div></div>
        <div class="ph-stat"><div class="l">Recent MPG</div><div class="v" style="color:${recentMpg && avgMpg && recentMpg < avgMpg ? 'var(--red)' : 'var(--green)'}">${recentMpg ? fmtNum(recentMpg, 1) : '—'}</div></div>
        <div class="ph-stat"><div class="l">Fuel This Month</div><div class="v">${fmtMoney0(fuelMonth)}</div></div>
        <div class="ph-stat"><div class="l">Fuel YTD</div><div class="v">${fmtMoney0(spentYtd)}</div></div>
        <div class="ph-stat"><div class="l">Avg $/Gal YTD</div><div class="v">${galYtd > 0 ? fmtMoney(spentYtd / galYtd) : '—'}</div></div>
        <div class="ph-stat"><div class="l">Fuel ¢/Mi YTD</div><div class="v">${m.fuelCpm !== null ? '$' + fmtNum(m.fuelCpm, 2) : '—'}</div></div>
      </div>
      <div class="ph-actions">
        <button class="btn btn-primary" onclick="expOpenForm(null,'fuel')">${icon('plus')} Log Fuel Stop</button>
      </div>
    </div>

    <div class="card">
      <div class="card-title">${icon('chart')} MPG per Fill-Up ${avgMpg ? `<span class="right faint">lifetime avg ${fmtNum(avgMpg, 1)} mpg</span>` : ''}</div>
      <div id="mpgChart"></div>
    </div>

    <div class="grid grid-23 mt">
      <div class="card">
        <div class="card-title">${icon('fuel')} Fuel Log ${fills.length > 60 ? `<span class="right faint">latest 60 of ${fills.length}</span>` : ''}</div>
        <div class="table-wrap">
          ${fills.length === 0 ? `<div class="empty"><div class="e-icon">${icon('fuel')}</div><h3>No fuel stops yet</h3><p>Log fill-ups with gallons and odometer to unlock MPG tracking and IFTA summaries.</p><button class="btn btn-primary" onclick="expOpenForm(null,'fuel')">${icon('plus')} Log Fuel Stop</button></div>`
            : `<table class="tbl">
                <thead><tr><th>Date</th><th>Stop</th><th class="num">Gal</th><th class="num">$/Gal</th><th class="num">Total</th><th class="num">Odometer</th><th class="num">MPG</th><th></th></tr></thead>
                <tbody>${logRows}</tbody>
              </table>`}
        </div>
      </div>

      <div class="card" style="align-self:start">
        <div class="card-title">${icon('file')} IFTA Quarter Summary
          <span class="right"><select class="select input inline" style="width:auto;padding:5px 28px 5px 10px;font-size:12.5px" onchange="fuelSetQuarter(this.value)">${qOpts}</select></span>
        </div>
        ${ifta.states.length === 0 ? `<div class="empty" style="padding:22px"><p>No fuel purchases recorded this quarter. Add the state on each fuel stop to build this table.</p></div>` : `
          <div class="table-wrap" style="margin:0 -22px 12px;padding:0 22px">
            <table class="tbl">
              <thead><tr><th>State</th><th class="num">Stops</th><th class="num">Gallons</th><th class="num">Spent</th></tr></thead>
              <tbody>${iftaRows}</tbody>
              <tbody><tr style="border-top:2px solid var(--border-2)">
                <td class="strong">Total</td><td></td>
                <td class="num strong">${fmtNum(ifta.totalGallons, 1)}</td>
                <td class="num strong">${fmtMoney(ifta.states.reduce((s, x) => s + x.amount, 0))}</td>
              </tr></tbody>
            </table>
          </div>
          <div style="display:flex;gap:18px;margin-bottom:12px">
            <div class="ph-stat"><div class="l">Miles (quarter)</div><div class="v" style="font-size:16px">${fmtNum(ifta.totalMiles)}</div></div>
            <div class="ph-stat"><div class="l">Fleet MPG</div><div class="v" style="font-size:16px">${ifta.mpg ? fmtNum(ifta.mpg, 2) : '—'}</div></div>
          </div>`}
        <div class="note">${icon('info')}<span>This summarizes gallons <b>purchased</b> by state. Your IFTA return also needs miles <b>driven</b> per state — keep your ELD/GPS records for that. Always confirm with your tax preparer.</span></div>
      </div>
    </div>
  `;

  /* MPG chart */
  if (mpgHist.length >= 2) {
    const last = mpgHist.slice(-18);
    Charts.line($('#mpgChart'), {
      labels: last.map(h => fmtDateShort(h.date)),
      values: last.map(h => Math.round(h.mpg * 10) / 10),
      color: '#4d9fff',
      money: false,
      name: 'MPG',
    });
  } else {
    $('#mpgChart').innerHTML = `<div class="empty" style="padding:26px"><p>Log at least two full-tank fill-ups with odometer readings to see your MPG trend.</p></div>`;
  }
}
