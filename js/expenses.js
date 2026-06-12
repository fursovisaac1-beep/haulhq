/* ============================================================
   HaulHQ — Expenses view
   ============================================================ */

const expFilter = { q: '', cat: 'all', date: 'all' };

function expFiltered() {
  let arr = [...Store.state.expenses];
  if (expFilter.cat !== 'all') arr = arr.filter(e => e.category === expFilter.cat);
  if (expFilter.date !== 'all') {
    const r = Store.periodRange(expFilter.date);
    arr = arr.filter(e => e.date >= r.start && e.date <= r.end);
  }
  if (expFilter.q) {
    const q = expFilter.q.toLowerCase();
    arr = arr.filter(e => [(e.vendor || ''), (e.notes || ''), catById(e.category).label].some(f => f.toLowerCase().includes(q)));
  }
  return arr.sort((a, b) => b.date.localeCompare(a.date));
}

function expSetSearch(v) { expFilter.q = v; renderExpTable(); }
function expSetCat(v) { expFilter.cat = v; rerender(); }
function expSetDate(v) { expFilter.date = v; rerender(); }

function renderExpenses(el) {
  const catOpts = [`<option value="all">All Categories</option>`, ...CATEGORIES.map(c =>
    `<option value="${c.id}" ${expFilter.cat === c.id ? 'selected' : ''}>${c.label}</option>`)].join('');

  el.innerHTML = `
    <div class="page-head">
      <div class="ph-stats" id="expHeadStats"></div>
      <div class="ph-actions">
        <button class="btn btn-ghost" onclick="expExportCSV()">${icon('download')} CSV</button>
        <button class="btn btn-primary" onclick="expOpenForm()">${icon('plus')} Add Expense</button>
      </div>
    </div>
    <div class="filter-bar">
      <div class="search-box">${icon('search')}<input class="input" placeholder="Search vendor or notes…" value="${escAttr(expFilter.q)}" oninput="expSetSearch(this.value)" style="width:220px"></div>
      <select class="select input inline" style="width:auto" onchange="expSetCat(this.value)">${catOpts}</select>
      <select class="select input inline" style="width:auto;margin-left:auto" onchange="expSetDate(this.value)">
        ${[['all', 'All Time'], ['this_month', 'This Month'], ['last_month', 'Last Month'], ['this_quarter', 'This Quarter'], ['ytd', 'Year to Date']]
          .map(([v, l]) => `<option value="${v}" ${expFilter.date === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select>
    </div>
    <div class="grid grid-23">
      <div class="card"><div class="table-wrap" id="expTableWrap"></div></div>
      <div class="card" style="align-self:start">
        <div class="card-title">${icon('chart')} Breakdown <span class="right faint" id="expBreakLabel"></span></div>
        <div id="expBreakdown"></div>
      </div>
    </div>
  `;
  renderExpTable();
}

function renderExpTable() {
  const arr = expFiltered();
  const wrap = $('#expTableWrap');
  const total = arr.reduce((s, e) => s + num(e.amount), 0);

  const head = $('#expHeadStats');
  if (head) {
    const byCat = {};
    arr.forEach(e => byCat[e.category] = (byCat[e.category] || 0) + num(e.amount));
    const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
    head.innerHTML = `
      <div class="ph-stat"><div class="l">Entries</div><div class="v">${arr.length}</div></div>
      <div class="ph-stat"><div class="l">Total</div><div class="v" style="color:var(--red)">${fmtMoney0(total)}</div></div>
      <div class="ph-stat"><div class="l">Top Category</div><div class="v">${top ? catById(top[0]).label : '—'}</div></div>`;
  }

  /* side breakdown */
  const breakEl = $('#expBreakdown');
  if (breakEl) {
    const byCat = {};
    arr.forEach(e => byCat[e.category] = (byCat[e.category] || 0) + num(e.amount));
    const entries = Object.entries(byCat).map(([id, t]) => ({ cat: catById(id), total: t })).sort((a, b) => b.total - a.total);
    $('#expBreakLabel').textContent = fmtMoney0(total) + ' total';
    if (!entries.length) breakEl.innerHTML = '<div class="empty" style="padding:20px"><p>Nothing here yet</p></div>';
    else {
      const max = entries[0].total;
      breakEl.innerHTML = entries.map(x => `
        <div style="margin-bottom:11px">
          <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px">
            <span class="cat-pill"><span class="dot" style="background:${x.cat.color}"></span>${escapeHtml(x.cat.label)}</span>
            <span style="font-weight:700">${fmtMoney0(x.total)}</span>
          </div>
          <div class="progress" style="height:6px"><div style="width:${Math.max(2, x.total / max * 100)}%;background:${x.cat.color}"></div></div>
        </div>`).join('');
    }
  }

  if (arr.length === 0) {
    wrap.innerHTML = `<div class="empty">
      <div class="e-icon">${icon('receipt')}</div>
      <h3>No expenses found</h3>
      <p>${Store.state.expenses.length === 0 ? 'Track every dollar — fuel, insurance, repairs — so you know your true cost per mile.' : 'Try adjusting your filters.'}</p>
      <button class="btn btn-primary" onclick="expOpenForm()">${icon('plus')} Add Expense</button>
    </div>`;
    return;
  }

  const rows = arr.map(e => {
    const c = catById(e.category);
    const fuelInfo = e.category === 'fuel' && num(e.gallons) > 0
      ? `<div class="faint">${fmtNum(num(e.gallons), 1)} gal @ ${fmtMoney(num(e.pricePerGal))}${e.state ? ' · ' + escapeHtml(e.state) : ''}</div>` : '';
    return `<tr class="clickable" onclick="expOpenForm('${e.id}')">
      <td class="dim">${fmtDateShort(e.date)}</td>
      <td><span class="cat-pill"><span class="dot" style="background:${c.color}"></span>${escapeHtml(c.label)}</span>${fuelInfo}</td>
      <td>${escapeHtml(e.vendor || '—')}</td>
      <td class="faint" style="max-width:200px;overflow:hidden;text-overflow:ellipsis">${escapeHtml(e.notes || '')}</td>
      <td class="num strong">${fmtMoney(num(e.amount))}</td>
      <td class="actions-cell" onclick="event.stopPropagation()">
        <button class="row-btn" title="Edit" onclick="expOpenForm('${e.id}')">${icon('edit')}</button>
        <button class="row-btn danger" title="Delete" onclick="expDelete('${e.id}')">${icon('trash')}</button>
      </td>
    </tr>`;
  }).join('');

  wrap.innerHTML = `<table class="tbl">
    <thead><tr><th>Date</th><th>Category</th><th>Vendor</th><th>Notes</th><th class="num">Amount</th><th></th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function expDelete(id) {
  const e = Store.find('expenses', id);
  confirmDialog({
    title: 'Delete this expense?',
    message: `${catById(e?.category).label} — ${fmtMoney(num(e?.amount))} at ${e?.vendor || 'unknown vendor'}.`,
    onConfirm: () => { Store.remove('expenses', id); rerender(); toast('Expense deleted'); },
  });
}

/* ---------------- form ---------------- */
function expOpenForm(id, presetCat) {
  const e = id ? Store.find('expenses', id) : null;
  const v = (f, d = '') => e ? (e[f] ?? d) : d;
  const cat = e ? e.category : (presetCat || 'fuel');
  const catOpts = CATEGORIES.map(c => `<option value="${c.id}" ${cat === c.id ? 'selected' : ''}>${c.label}</option>`).join('');
  const pmOpts = PAYMENT_METHODS.map(p => `<option ${v('paymentMethod', 'Fuel Card') === p ? 'selected' : ''}>${p}</option>`).join('');

  openModal(`
    <div class="modal-body">
      <div class="form-grid">
        <div class="field"><label>Date</label><input class="input" type="date" id="ef_date" value="${escAttr(v('date', todayISO()))}"></div>
        <div class="field span-2"><label>Category</label><select class="select" id="ef_category" onchange="expCatChanged()">${catOpts}</select></div>
        <div class="field"><label>Amount ($)</label><input class="input" type="number" step="0.01" min="0" id="ef_amount" value="${escAttr(v('amount'))}"></div>
        <div class="field span-2"><label>Vendor / Where</label><input class="input" id="ef_vendor" list="vendorList" value="${escAttr(v('vendor'))}" placeholder="e.g. Love's #482"></div>
        <div class="field span-2"><label>Payment Method</label><select class="select" id="ef_paymentMethod">${pmOpts}</select></div>

        <div class="form-section" id="ef_fuelSection">Fuel Details</div>
        <div class="field fuel-only"><label>Gallons</label><input class="input" type="number" step="0.1" min="0" id="ef_gallons" value="${escAttr(v('gallons'))}" oninput="expFuelCalc()"></div>
        <div class="field fuel-only"><label>Price / Gal ($)</label><input class="input" type="number" step="0.001" min="0" id="ef_pricePerGal" value="${escAttr(v('pricePerGal'))}" oninput="expFuelCalc()"></div>
        <div class="field fuel-only"><label>State <span class="hint">for IFTA</span></label><input class="input" id="ef_state" list="stateList" maxlength="2" value="${escAttr(v('state'))}" placeholder="TX" style="text-transform:uppercase"></div>
        <div class="check-row fuel-only"><input type="checkbox" id="ef_fullTank" ${(e ? e.fullTank !== false : true) ? 'checked' : ''}><label for="ef_fullTank">Filled the tank <span class="hint">(needed for MPG)</span></label></div>

        <div class="field span-2"><label>Odometer <span class="hint">optional, powers MPG &amp; reminders</span></label><input class="input" type="number" min="0" id="ef_odometer" value="${escAttr(v('odometer'))}" placeholder="${fmtNum(Store.currentOdometer())}"></div>
        <div class="field span-2"><label>Notes</label><input class="input" id="ef_notes" value="${escAttr(v('notes'))}"></div>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="expSave('${id || ''}')">${icon('check')} ${e ? 'Save Changes' : 'Add Expense'}</button>
    </div>
  `, { wide: true, title: e ? 'Edit Expense' : (presetCat === 'fuel' ? 'New Fuel Stop' : 'New Expense') });

  expCatChanged();
}

function expCatChanged() {
  const isFuel = $('#ef_category').value === 'fuel';
  $$('.fuel-only').forEach(el => el.style.display = isFuel ? '' : 'none');
  $('#ef_fuelSection').style.display = isFuel ? '' : 'none';
}

function expFuelCalc() {
  const gal = num($('#ef_gallons').value);
  const ppg = num($('#ef_pricePerGal').value);
  if (gal > 0 && ppg > 0) $('#ef_amount').value = (Math.round(gal * ppg * 100) / 100).toFixed(2);
}

function expSave(id) {
  const get = f => $('#ef_' + f).value.trim();
  const amount = num(get('amount'));
  if (amount <= 0) { toast('Enter an amount', 'error'); return; }
  const category = $('#ef_category').value;
  const exp = {
    id: id || uid(),
    date: get('date') || todayISO(),
    category,
    vendor: get('vendor'),
    amount,
    paymentMethod: $('#ef_paymentMethod').value,
    odometer: num(get('odometer')),
    notes: get('notes'),
  };
  if (category === 'fuel') {
    exp.gallons = num(get('gallons'));
    exp.pricePerGal = num(get('pricePerGal'));
    exp.state = get('state').toUpperCase();
    exp.fullTank = $('#ef_fullTank').checked;
  }
  if (exp.odometer > num(Store.state.settings.odometer)) Store.state.settings.odometer = exp.odometer;
  Store.upsert('expenses', exp);
  closeModal();
  refreshDatalists();
  rerender();
  toast(id ? 'Expense updated' : catById(category).label + ' expense added', 'success');
}

function expExportCSV() {
  const rows = expFiltered().map(e => [
    e.date, catById(e.category).label, e.vendor || '', num(e.amount).toFixed(2), e.paymentMethod || '',
    e.gallons || '', e.pricePerGal || '', e.state || '', e.odometer || '', e.notes || '',
  ]);
  const csv = toCSV(['Date', 'Category', 'Vendor', 'Amount', 'PaymentMethod', 'Gallons', 'PricePerGal', 'State', 'Odometer', 'Notes'], rows);
  downloadFile('haulhq-expenses-' + todayISO() + '.csv', csv, 'text/csv');
  toast('Expenses exported to CSV', 'info');
}
