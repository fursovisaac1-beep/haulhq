/* ============================================================
   HaulHQ — Loads & Revenue view
   ============================================================ */

const loadsFilter = { q: '', status: 'all', date: 'all', sort: 'date', dir: -1 };

function loadsFiltered() {
  let arr = [...Store.state.loads];
  if (loadsFilter.status !== 'all') arr = arr.filter(l => l.status === loadsFilter.status);
  if (loadsFilter.date !== 'all') {
    const r = Store.periodRange(loadsFilter.date);
    arr = arr.filter(l => { const d = Store.loadDate(l); return d >= r.start && d <= r.end; });
  }
  if (loadsFilter.q) {
    const q = loadsFilter.q.toLowerCase();
    arr = arr.filter(l => [l.broker, l.refNum, l.originCity, l.originState, l.destCity, l.destState, l.notes]
      .some(f => (f || '').toLowerCase().includes(q)));
  }
  const dir = loadsFilter.dir;
  const key = loadsFilter.sort;
  arr.sort((a, b) => {
    let va, vb;
    switch (key) {
      case 'date': va = Store.loadDate(a); vb = Store.loadDate(b); return va.localeCompare(vb) * dir;
      case 'broker': va = (a.broker || ''); vb = (b.broker || ''); return va.localeCompare(vb) * dir;
      case 'miles': va = Store.loadMiles(a); vb = Store.loadMiles(b); return (va - vb) * dir;
      case 'rate': va = Store.loadGross(a); vb = Store.loadGross(b); return (va - vb) * dir;
      case 'net': va = Store.loadNet(a); vb = Store.loadNet(b); return (va - vb) * dir;
      case 'rpm': va = Store.loadMiles(a) ? Store.loadNet(a) / Store.loadMiles(a) : 0; vb = Store.loadMiles(b) ? Store.loadNet(b) / Store.loadMiles(b) : 0; return (va - vb) * dir;
      default: return 0;
    }
  });
  return arr;
}

function loadsSetSearch(v) { loadsFilter.q = v; renderLoadsTable(); }
function loadsSetStatusFilter(v) { loadsFilter.status = v; rerender(); }
function loadsSetDateFilter(v) { loadsFilter.date = v; rerender(); }
function loadsSort(col) {
  if (loadsFilter.sort === col) loadsFilter.dir *= -1;
  else { loadsFilter.sort = col; loadsFilter.dir = -1; }
  renderLoadsTable();
}

function renderLoads(el) {
  const statusChips = [['all', 'All'], ...STATUSES.map(s => [s.id, s.label])]
    .map(([v, l]) => `<button class="chip ${loadsFilter.status === v ? 'active' : ''}" onclick="loadsSetStatusFilter('${v}')">${l}</button>`).join('');

  el.innerHTML = `
    <div class="page-head">
      <div class="ph-stats" id="loadsHeadStats"></div>
      <div class="ph-actions">
        <button class="btn btn-ghost" onclick="loadsExportCSV()">${icon('download')} CSV</button>
        <button class="btn btn-primary" onclick="loadsOpenForm()">${icon('plus')} Add Load</button>
      </div>
    </div>
    <div class="filter-bar">
      <div class="search-box">${icon('search')}<input class="input" placeholder="Search broker, ref, city…" value="${escAttr(loadsFilter.q)}" oninput="loadsSetSearch(this.value)" style="width:230px"></div>
      <div class="chips">${statusChips}</div>
      <select class="select input inline" style="width:auto;margin-left:auto" onchange="loadsSetDateFilter(this.value)">
        ${[['all', 'All Time'], ['this_month', 'This Month'], ['last_month', 'Last Month'], ['this_quarter', 'This Quarter'], ['ytd', 'Year to Date']]
          .map(([v, l]) => `<option value="${v}" ${loadsFilter.date === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select>
    </div>
    <div class="card"><div class="table-wrap" id="loadsTableWrap"></div></div>
  `;
  renderLoadsTable();
}

function renderLoadsTable() {
  const arr = loadsFiltered();
  const wrap = $('#loadsTableWrap');

  /* head stats reflect current filter */
  const revLoads = arr.filter(l => REVENUE_STATUSES.includes(l.status));
  const gross = revLoads.reduce((s, l) => s + Store.loadGross(l), 0);
  const net = revLoads.reduce((s, l) => s + Store.loadNet(l), 0);
  const miles = revLoads.reduce((s, l) => s + Store.loadMiles(l), 0);
  const headStats = $('#loadsHeadStats');
  if (headStats) headStats.innerHTML = `
    <div class="ph-stat"><div class="l">Loads</div><div class="v">${arr.length}</div></div>
    <div class="ph-stat"><div class="l">Gross</div><div class="v">${fmtMoney0(gross)}</div></div>
    <div class="ph-stat"><div class="l">Net</div><div class="v" style="color:var(--green)">${fmtMoney0(net)}</div></div>
    <div class="ph-stat"><div class="l">Net $/mi</div><div class="v">${miles > 0 ? '$' + fmtNum(net / miles, 2) : '—'}</div></div>`;

  if (arr.length === 0) {
    wrap.innerHTML = `<div class="empty">
      <div class="e-icon">${icon('truck')}</div>
      <h3>No loads found</h3>
      <p>${Store.state.loads.length === 0 ? 'Book your first load and start tracking revenue per mile.' : 'Try adjusting your filters.'}</p>
      <button class="btn btn-primary" onclick="loadsOpenForm()">${icon('plus')} Add Load</button>
    </div>`;
    return;
  }

  const arrow = col => loadsFilter.sort === col ? `<span class="sort-arrow">${loadsFilter.dir < 0 ? '▼' : '▲'}</span>` : '';
  const rows = arr.map(l => {
    const milesL = Store.loadMiles(l);
    const net = Store.loadNet(l);
    const rpm = milesL > 0 ? net / milesL : null;
    const next = nextStatus(l.status);
    return `<tr class="clickable" onclick="loadsOpenForm('${l.id}')">
      <td class="dim">${fmtDateShort(Store.loadDate(l))}<div class="faint">${escapeHtml(l.refNum || '')}</div></td>
      <td class="strong">${escapeHtml(l.broker || '—')}</td>
      <td><div class="lane">${icon('mapPin')}<span><span class="city">${escapeHtml(l.originCity)}</span> <span class="st">${escapeHtml(l.originState)}</span> → <span class="city">${escapeHtml(l.destCity)}</span> <span class="st">${escapeHtml(l.destState)}</span></span></div></td>
      <td class="num">${fmtNum(num(l.loadedMiles))}${num(l.deadheadMiles) > 0 ? `<div class="faint">+${fmtNum(num(l.deadheadMiles))} DH</div>` : ''}</td>
      <td class="num">${fmtMoney0(Store.loadGross(l))}</td>
      <td class="num strong">${fmtMoney0(net)}</td>
      <td class="num">${rpm !== null ? '$' + fmtNum(rpm, 2) : '—'}</td>
      <td><span class="badge ${l.status}"><span class="dot"></span>${statusLabel(l.status)}</span></td>
      <td class="actions-cell" onclick="event.stopPropagation()">
        ${next ? `<button class="row-btn success" title="Mark as ${statusLabel(next)}" onclick="loadsAdvance('${l.id}')">${icon(next === 'paid' ? 'dollar' : 'arrowRight')}</button>` : ''}
        <button class="row-btn" title="Edit" onclick="loadsOpenForm('${l.id}')">${icon('edit')}</button>
        <button class="row-btn danger" title="Delete" onclick="loadsDelete('${l.id}')">${icon('trash')}</button>
      </td>
    </tr>`;
  }).join('');

  wrap.innerHTML = `<table class="tbl">
    <thead><tr>
      <th class="sortable" onclick="loadsSort('date')">Date${arrow('date')}</th>
      <th class="sortable" onclick="loadsSort('broker')">Broker${arrow('broker')}</th>
      <th>Lane</th>
      <th class="num sortable" onclick="loadsSort('miles')">Miles${arrow('miles')}</th>
      <th class="num sortable" onclick="loadsSort('rate')">Gross${arrow('rate')}</th>
      <th class="num sortable" onclick="loadsSort('net')">Net${arrow('net')}</th>
      <th class="num sortable" onclick="loadsSort('rpm')">$/mi${arrow('rpm')}</th>
      <th>Status</th><th></th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function nextStatus(s) {
  const order = ['booked', 'transit', 'delivered', 'invoiced', 'paid'];
  const i = order.indexOf(s);
  return i >= 0 && i < order.length - 1 ? order[i + 1] : null;
}

function loadsAdvance(id) {
  const l = Store.find('loads', id);
  if (!l) return;
  const next = nextStatus(l.status);
  if (!next) return;
  l.status = next;
  if (next === 'delivered' && !l.deliveryDate) l.deliveryDate = todayISO();
  if (next === 'invoiced' && !l.invoiceDate) l.invoiceDate = todayISO();
  if (next === 'paid' && !l.paidDate) l.paidDate = todayISO();
  Store.save();
  rerender();
  toast(`Load ${l.refNum || ''} marked ${statusLabel(next)}`, 'success');
}

function loadsDelete(id) {
  const l = Store.find('loads', id);
  confirmDialog({
    title: 'Delete this load?',
    message: `${l?.broker || ''} ${l?.refNum || ''} — ${fmtMoney0(l ? Store.loadGross(l) : 0)}. This can't be undone.`,
    onConfirm: () => { Store.remove('loads', id); rerender(); toast('Load deleted'); },
  });
}

/* ---------------- form ---------------- */
function loadsOpenForm(id) {
  const l = id ? Store.find('loads', id) : null;
  const st = Store.state.settings;
  const v = (f, d = '') => l ? (l[f] ?? d) : d;
  const statusOpts = STATUSES.map(s => `<option value="${s.id}" ${v('status', 'booked') === s.id ? 'selected' : ''}>${s.label}</option>`).join('');

  openModal(`
    <div class="modal-body">
      <div class="form-grid">
        <div class="form-section">Load Details</div>
        <div class="field"><label>Ref #</label><input class="input" id="lf_refNum" value="${escAttr(v('refNum'))}" placeholder="e.g. HS-1042"></div>
        <div class="field span-2"><label>Broker / Customer</label><input class="input" id="lf_broker" list="brokerList" value="${escAttr(v('broker'))}" placeholder="e.g. TQL"></div>
        <div class="field"><label>Status</label><select class="select" id="lf_status" onchange="loadsFormStatusChanged()">${statusOpts}</select></div>

        <div class="field"><label>Pickup Date</label><input class="input" type="date" id="lf_pickupDate" value="${escAttr(v('pickupDate', todayISO()))}"></div>
        <div class="field"><label>Delivery Date</label><input class="input" type="date" id="lf_deliveryDate" value="${escAttr(v('deliveryDate'))}"></div>
        <div class="field"><label>Origin City</label><input class="input" id="lf_originCity" value="${escAttr(v('originCity'))}" placeholder="Dallas"></div>
        <div class="field" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div class="field"><label>State</label><input class="input" id="lf_originState" list="stateList" maxlength="2" value="${escAttr(v('originState'))}" placeholder="TX" style="text-transform:uppercase"></div>
          <div class="field"><label>Dest. State</label><input class="input" id="lf_destState" list="stateList" maxlength="2" value="${escAttr(v('destState'))}" placeholder="OK" style="text-transform:uppercase"></div>
        </div>
        <div class="field span-2"><label>Destination City</label><input class="input" id="lf_destCity" value="${escAttr(v('destCity'))}" placeholder="Oklahoma City"></div>
        <div class="field"><label>Loaded Miles</label><input class="input" type="number" min="0" id="lf_loadedMiles" value="${escAttr(v('loadedMiles'))}" oninput="loadsFormRecalc()"></div>
        <div class="field"><label>Deadhead Miles</label><input class="input" type="number" min="0" id="lf_deadheadMiles" value="${escAttr(v('deadheadMiles'))}" oninput="loadsFormRecalc()"></div>

        <div class="form-section">Money</div>
        <div class="field"><label>Rate ($)</label><input class="input" type="number" step="0.01" min="0" id="lf_rate" value="${escAttr(v('rate'))}" oninput="loadsFormFactoring();loadsFormRecalc()"></div>
        <div class="field"><label>Detention ($)</label><input class="input" type="number" step="0.01" min="0" id="lf_detention" value="${escAttr(v('detention'))}" oninput="loadsFormFactoring();loadsFormRecalc()"></div>
        <div class="field"><label>Other Pay ($) <span class="hint">lumper, TONU…</span></label><input class="input" type="number" step="0.01" min="0" id="lf_otherPay" value="${escAttr(v('otherPay'))}" oninput="loadsFormFactoring();loadsFormRecalc()"></div>
        <div class="field"><label>Load Board Fee ($)</label><input class="input" type="number" step="0.01" min="0" id="lf_loadboardFee" value="${escAttr(v('loadboardFee'))}" oninput="loadsFormRecalc()"></div>
        <div class="check-row"><input type="checkbox" id="lf_factored" ${(l ? l.factored : true) ? 'checked' : ''} onchange="loadsFormFactoring();loadsFormRecalc()"><label for="lf_factored">Factored (${fmtNum(num(st.factoringPct), 1)}%)</label></div>
        <div class="field"><label>Factoring Fee ($)</label><input class="input" type="number" step="0.01" min="0" id="lf_factoringFee" value="${escAttr(v('factoringFee'))}" oninput="loadsFormRecalc()"></div>
        <div class="field"><label>Invoice Date</label><input class="input" type="date" id="lf_invoiceDate" value="${escAttr(v('invoiceDate'))}"></div>
        <div class="field"><label>Paid Date</label><input class="input" type="date" id="lf_paidDate" value="${escAttr(v('paidDate'))}"></div>
        <div class="field span-4"><label>Notes</label><input class="input" id="lf_notes" value="${escAttr(v('notes'))}" placeholder="Anything worth remembering about this load…"></div>
      </div>
      <div class="calc-summary" id="lf_summary"></div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="loadsSave('${id || ''}')">${icon('check')} ${l ? 'Save Changes' : 'Add Load'}</button>
    </div>
  `, { wide: true, title: l ? 'Edit Load' : 'New Load' });

  loadsFormRecalc();
}

function loadsFormStatusChanged() {
  const s = $('#lf_status').value;
  if (s === 'paid' && !$('#lf_paidDate').value) $('#lf_paidDate').value = todayISO();
  if ((s === 'delivered' || s === 'invoiced' || s === 'paid') && !$('#lf_deliveryDate').value) $('#lf_deliveryDate').value = todayISO();
  if (s === 'invoiced' && !$('#lf_invoiceDate').value) $('#lf_invoiceDate').value = todayISO();
}

function loadsFormFactoring() {
  const factored = $('#lf_factored').checked;
  const gross = num($('#lf_rate').value) + num($('#lf_detention').value) + num($('#lf_otherPay').value);
  $('#lf_factoringFee').value = factored ? (Math.round(gross * num(Store.state.settings.factoringPct) / 100 * 100) / 100) : 0;
}

function loadsFormRecalc() {
  const gross = num($('#lf_rate').value) + num($('#lf_detention').value) + num($('#lf_otherPay').value);
  const fees = num($('#lf_loadboardFee').value) + num($('#lf_factoringFee').value);
  const net = gross - fees;
  const loaded = num($('#lf_loadedMiles').value);
  const total = loaded + num($('#lf_deadheadMiles').value);
  $('#lf_summary').innerHTML = `
    <div class="cs-item"><div class="l">Gross</div><div class="v">${fmtMoney(gross)}</div></div>
    <div class="cs-item"><div class="l">Fees</div><div class="v" style="color:var(--red)">−${fmtMoney(fees)}</div></div>
    <div class="cs-item"><div class="l">Net</div><div class="v" style="color:var(--green)">${fmtMoney(net)}</div></div>
    <div class="cs-item"><div class="l">$/Loaded Mi</div><div class="v">${loaded > 0 ? '$' + fmtNum(gross / loaded, 2) : '—'}</div></div>
    <div class="cs-item"><div class="l">Net $/All Mi</div><div class="v">${total > 0 ? '$' + fmtNum(net / total, 2) : '—'}</div></div>`;
}

function loadsSave(id) {
  const get = f => $('#lf_' + f).value.trim();
  if (!get('broker') && !get('rate')) { toast('Add at least a broker and a rate', 'error'); return; }
  const load = {
    id: id || uid(),
    refNum: get('refNum'), broker: get('broker'),
    status: $('#lf_status').value,
    pickupDate: get('pickupDate'), deliveryDate: get('deliveryDate'),
    originCity: get('originCity'), originState: get('originState').toUpperCase(),
    destCity: get('destCity'), destState: get('destState').toUpperCase(),
    loadedMiles: num(get('loadedMiles')), deadheadMiles: num(get('deadheadMiles')),
    rate: num(get('rate')), detention: num(get('detention')), otherPay: num(get('otherPay')),
    loadboardFee: num(get('loadboardFee')),
    factored: $('#lf_factored').checked,
    factoringFee: num(get('factoringFee')),
    invoiceDate: get('invoiceDate'), paidDate: get('paidDate'),
    notes: get('notes'),
  };
  if (load.status === 'paid' && !load.paidDate) load.paidDate = todayISO();
  Store.upsert('loads', load);
  closeModal();
  refreshDatalists();
  rerender();
  toast(id ? 'Load updated' : 'Load added — ' + fmtMoney0(Store.loadNet(load)) + ' net', 'success');
}

function loadsExportCSV() {
  const rows = loadsFiltered().map(l => [
    l.refNum, statusLabel(l.status), l.broker, l.pickupDate, l.deliveryDate,
    (l.originCity || '') + ', ' + (l.originState || ''), (l.destCity || '') + ', ' + (l.destState || ''),
    num(l.loadedMiles), num(l.deadheadMiles), num(l.rate), num(l.detention), num(l.otherPay),
    num(l.loadboardFee), num(l.factoringFee), Store.loadNet(l).toFixed(2), l.invoiceDate || '', l.paidDate || '', l.notes || '',
  ]);
  const csv = toCSV(['Ref', 'Status', 'Broker', 'Pickup', 'Delivered', 'Origin', 'Destination', 'LoadedMiles', 'DeadheadMiles', 'Rate', 'Detention', 'OtherPay', 'LoadBoardFee', 'FactoringFee', 'Net', 'InvoiceDate', 'PaidDate', 'Notes'], rows);
  downloadFile('haulhq-loads-' + todayISO() + '.csv', csv, 'text/csv');
  toast('Loads exported to CSV', 'info');
}
