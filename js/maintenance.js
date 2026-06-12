/* ============================================================
   HaulHQ — Maintenance view (reminders + service history)
   ============================================================ */

function renderMaintenance(el) {
  const due = Store.maintenanceDue();
  const odo = Store.currentOdometer();
  const history = [...Store.state.maintenance].sort((a, b) => b.date.localeCompare(a.date));
  const ytdCost = history.filter(m => m.date >= Store.periodRange('ytd').start).reduce((s, m) => s + num(m.cost), 0);

  const remCards = due.map(d => {
    const r = d.reminder;
    let progressPct = 0, detail = '';
    if (num(r.intervalMiles) > 0) {
      const used = odo - num(r.lastOdometer);
      progressPct = Math.min(100, Math.max(0, used / num(r.intervalMiles) * 100));
      detail = d.milesLeft <= 0
        ? `<b style="color:var(--red)">${fmtNum(-d.milesLeft)} mi overdue</b>`
        : `${fmtNum(d.milesLeft)} mi to go`;
    } else if (num(r.intervalMonths) > 0 && r.lastDate) {
      const totalDays = num(r.intervalMonths) * 30.4;
      progressPct = Math.min(100, Math.max(0, (totalDays - d.daysLeft) / totalDays * 100));
      detail = d.daysLeft <= 0
        ? `<b style="color:var(--red)">${-d.daysLeft} days overdue</b>`
        : `${d.daysLeft} days to go`;
    }
    const barCls = d.status === 'overdue' ? 'red' : d.status === 'soon' ? 'amber' : 'green';
    const badge = d.status === 'overdue' ? '<span class="badge danger">Overdue</span>'
      : d.status === 'soon' ? '<span class="badge warn">Due soon</span>'
      : '<span class="badge ok">On track</span>';
    const sub = [
      num(r.intervalMiles) > 0 ? 'every ' + fmtNum(num(r.intervalMiles)) + ' mi' : '',
      num(r.intervalMonths) > 0 ? 'every ' + num(r.intervalMonths) + ' mo' : '',
    ].filter(Boolean).join(' · ');
    return `<div class="card rem-card">
      <div class="rem-head">
        <div class="rh-icon">${icon('wrench')}</div>
        <div><div class="rh-name">${escapeHtml(r.name)}</div><div class="rh-sub">${sub || 'no interval set'}</div></div>
        <div class="rh-actions">
          <button class="row-btn" title="Edit" onclick="remOpenForm('${r.id}')">${icon('edit')}</button>
          <button class="row-btn danger" title="Delete" onclick="remDelete('${r.id}')">${icon('trash')}</button>
        </div>
      </div>
      <div class="progress ${barCls}"><div style="width:${progressPct}%"></div></div>
      <div class="rem-foot">
        <span>${detail}</span>
        ${badge}
      </div>
      <button class="btn btn-ghost btn-sm" style="width:100%;margin-top:12px" onclick="remMarkDone('${r.id}')">${icon('check')} Mark Done / Log Service</button>
    </div>`;
  }).join('');

  const histRows = history.map(mn => `<tr class="clickable" onclick="mntOpenForm('${mn.id}')">
    <td class="dim">${fmtDateShort(mn.date)}</td>
    <td class="strong">${escapeHtml(mn.type || 'Service')}</td>
    <td>${escapeHtml(mn.vendor || '—')}</td>
    <td class="num dim">${num(mn.odometer) ? fmtNum(num(mn.odometer)) : '—'}</td>
    <td class="faint" style="max-width:220px;overflow:hidden;text-overflow:ellipsis">${escapeHtml(mn.notes || '')}</td>
    <td class="num strong">${fmtMoney(num(mn.cost))}</td>
    <td class="actions-cell" onclick="event.stopPropagation()">
      <button class="row-btn" title="Edit" onclick="mntOpenForm('${mn.id}')">${icon('edit')}</button>
      <button class="row-btn danger" title="Delete" onclick="mntDelete('${mn.id}')">${icon('trash')}</button>
    </td>
  </tr>`).join('');

  el.innerHTML = `
    <div class="page-head">
      <div class="ph-stats">
        <div class="ph-stat"><div class="l">Current Odometer</div><div class="v">${fmtNum(odo)} mi</div></div>
        <div class="ph-stat"><div class="l">Services Logged</div><div class="v">${history.length}</div></div>
        <div class="ph-stat"><div class="l">Maintenance YTD</div><div class="v">${fmtMoney0(ytdCost)}</div></div>
      </div>
      <div class="ph-actions">
        <button class="btn btn-ghost" onclick="mntUpdateOdo()">${icon('route')} Update Odometer</button>
        <button class="btn btn-ghost" onclick="remOpenForm()">${icon('clock')} Add Reminder</button>
        <button class="btn btn-primary" onclick="mntOpenForm()">${icon('plus')} Log Service</button>
      </div>
    </div>

    ${due.length === 0 ? `<div class="card"><div class="empty" style="padding:30px">
        <div class="e-icon">${icon('clock')}</div>
        <h3>No reminders yet</h3>
        <p>Set up reminders for oil changes, tire rotations, and DOT inspections — HaulHQ tracks your odometer and warns you before they're due.</p>
        <button class="btn btn-primary" onclick="remOpenForm()">${icon('plus')} Add First Reminder</button>
      </div></div>`
      : `<div class="grid grid-3">${remCards}</div>`}

    <div class="card mt">
      <div class="card-title">${icon('wrench')} Service History</div>
      <div class="table-wrap">
        ${history.length === 0 ? `<div class="empty" style="padding:26px"><p>No services logged yet. Keeping records here builds your truck's resale story and backs up tax deductions.</p></div>`
          : `<table class="tbl">
              <thead><tr><th>Date</th><th>Service</th><th>Shop</th><th class="num">Odometer</th><th>Notes</th><th class="num">Cost</th><th></th></tr></thead>
              <tbody>${histRows}</tbody>
            </table>`}
      </div>
    </div>
  `;
}

function mntUpdateOdo() {
  openModal(`
    <div class="modal-body">
      <div class="field"><label>Current Odometer (miles)</label>
        <input class="input" type="number" min="0" id="odo_value" value="${Store.currentOdometer()}">
        <span class="hint" style="margin-top:6px;display:block">Also updated automatically whenever you log fuel or service with an odometer reading.</span>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="mntSaveOdo()">${icon('check')} Save</button>
    </div>`, { title: 'Update Odometer' });
}

function mntSaveOdo() {
  Store.state.settings.odometer = num($('#odo_value').value);
  Store.save();
  closeModal();
  rerender();
  toast('Odometer updated');
}

/* ---------------- service form ---------------- */
function mntOpenForm(id, opts = {}) {
  const mn = id ? Store.find('maintenance', id) : null;
  const v = (f, d = '') => mn ? (mn[f] ?? d) : (opts[f] ?? d);
  const typeOpts = SERVICE_TYPES.map(t => `<option ${v('type', 'Oil Change') === t ? 'selected' : ''}>${t}</option>`).join('');

  openModal(`
    <div class="modal-body">
      <div class="form-grid" style="grid-template-columns:repeat(2,1fr)">
        <div class="field"><label>Date</label><input class="input" type="date" id="mf_date" value="${escAttr(v('date', todayISO()))}"></div>
        <div class="field"><label>Service Type</label><select class="select" id="mf_type">${typeOpts}</select></div>
        <div class="field"><label>Odometer</label><input class="input" type="number" min="0" id="mf_odometer" value="${escAttr(v('odometer', Store.currentOdometer() || ''))}"></div>
        <div class="field"><label>Cost ($)</label><input class="input" type="number" step="0.01" min="0" id="mf_cost" value="${escAttr(v('cost'))}"></div>
        <div class="field span-2"><label>Shop / Vendor</label><input class="input" id="mf_vendor" list="vendorList" value="${escAttr(v('vendor'))}" placeholder="e.g. Speedco"></div>
        <div class="field span-2"><label>Notes</label><input class="input" id="mf_notes" value="${escAttr(v('notes'))}" placeholder="What was done, parts used…"></div>
        ${!mn ? `<div class="check-row span-2" style="padding-top:4px"><input type="checkbox" id="mf_alsoExpense" checked><label for="mf_alsoExpense">Also record as a Maintenance expense</label></div>` : ''}
        <input type="hidden" id="mf_remId" value="${escAttr(opts.remId || '')}">
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="mntSave('${id || ''}')">${icon('check')} ${mn ? 'Save Changes' : 'Log Service'}</button>
    </div>`, { title: mn ? 'Edit Service' : 'Log Service' });
}

function mntSave(id) {
  const get = f => $('#mf_' + f).value.trim();
  const mn = {
    id: id || uid(),
    date: get('date') || todayISO(),
    type: $('#mf_type').value,
    odometer: num(get('odometer')),
    cost: num(get('cost')),
    vendor: get('vendor'),
    notes: get('notes'),
  };
  if (mn.odometer > num(Store.state.settings.odometer)) Store.state.settings.odometer = mn.odometer;
  Store.upsert('maintenance', mn);

  /* optionally mirror as expense */
  const alsoExp = $('#mf_alsoExpense');
  if (!id && alsoExp && alsoExp.checked && mn.cost > 0) {
    Store.upsert('expenses', {
      id: uid(), date: mn.date, category: mn.type === 'Tires' ? 'tires' : 'maintenance',
      vendor: mn.vendor, amount: mn.cost, paymentMethod: 'Credit Card',
      odometer: mn.odometer, notes: mn.type + (mn.notes ? ' — ' + mn.notes : ''),
    });
  }

  /* update linked reminder */
  const remId = $('#mf_remId') ? $('#mf_remId').value : '';
  if (remId) {
    const r = Store.find('reminders', remId);
    if (r) {
      r.lastDate = mn.date;
      if (mn.odometer > 0) r.lastOdometer = mn.odometer;
      Store.save();
    }
  }

  closeModal();
  refreshDatalists();
  rerender();
  toast(id ? 'Service updated' : 'Service logged' + (remId ? ' — reminder reset' : ''), 'success');
}

function mntDelete(id) {
  confirmDialog({
    title: 'Delete this service record?',
    message: 'The linked expense (if any) will stay in your expenses.',
    onConfirm: () => { Store.remove('maintenance', id); rerender(); toast('Service record deleted'); },
  });
}

/* ---------------- reminders ---------------- */
function remOpenForm(id) {
  const r = id ? Store.find('reminders', id) : null;
  const v = (f, d = '') => r ? (r[f] ?? d) : d;
  openModal(`
    <div class="modal-body">
      <div class="form-grid" style="grid-template-columns:repeat(2,1fr)">
        <div class="field span-2"><label>What needs doing?</label><input class="input" id="rf_name" value="${escAttr(v('name'))}" placeholder="e.g. Oil Change, DOT Inspection"></div>
        <div class="field"><label>Every X Miles <span class="hint">0 = off</span></label><input class="input" type="number" min="0" id="rf_intervalMiles" value="${escAttr(v('intervalMiles'))}" placeholder="7000"></div>
        <div class="field"><label>Every X Months <span class="hint">0 = off</span></label><input class="input" type="number" min="0" id="rf_intervalMonths" value="${escAttr(v('intervalMonths'))}" placeholder="12"></div>
        <div class="field"><label>Last Done — Odometer</label><input class="input" type="number" min="0" id="rf_lastOdometer" value="${escAttr(v('lastOdometer', Store.currentOdometer() || ''))}"></div>
        <div class="field"><label>Last Done — Date</label><input class="input" type="date" id="rf_lastDate" value="${escAttr(v('lastDate'))}"></div>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="remSave('${id || ''}')">${icon('check')} ${r ? 'Save Changes' : 'Add Reminder'}</button>
    </div>`, { title: r ? 'Edit Reminder' : 'New Maintenance Reminder' });
}

function remSave(id) {
  const name = $('#rf_name').value.trim();
  if (!name) { toast('Give the reminder a name', 'error'); return; }
  Store.upsert('reminders', {
    id: id || uid(),
    name,
    intervalMiles: num($('#rf_intervalMiles').value),
    intervalMonths: num($('#rf_intervalMonths').value),
    lastOdometer: num($('#rf_lastOdometer').value),
    lastDate: $('#rf_lastDate').value,
  });
  closeModal();
  rerender();
  toast(id ? 'Reminder updated' : 'Reminder added');
}

function remDelete(id) {
  confirmDialog({
    title: 'Delete this reminder?',
    message: 'Service history stays — only the reminder goes away.',
    onConfirm: () => { Store.remove('reminders', id); rerender(); toast('Reminder deleted'); },
  });
}

function remMarkDone(id) {
  const r = Store.find('reminders', id);
  if (!r) return;
  const guess = SERVICE_TYPES.find(t => r.name.toLowerCase().includes(t.toLowerCase().split(' ')[0]));
  mntOpenForm(null, { remId: id, type: guess || 'Other', notes: r.name });
}
