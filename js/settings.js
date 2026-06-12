/* ============================================================
   HaulHQ — Settings & Data view
   ============================================================ */

function renderSettings(el) {
  const s = Store.state.settings;
  const counts = {
    loads: Store.state.loads.length,
    expenses: Store.state.expenses.length,
    maintenance: Store.state.maintenance.length,
  };

  el.innerHTML = `
    <div class="grid grid-2">
      <div class="card">
        <div class="card-title">${icon('briefcase')} Business Profile</div>
        <div class="form-grid" style="grid-template-columns:repeat(2,1fr)">
          <div class="field span-2"><label>Business Name</label><input class="input" id="st_businessName" value="${escAttr(s.businessName)}" placeholder="e.g. Smith Hotshot LLC"></div>
          <div class="field span-2"><label>Owner / Driver</label><input class="input" id="st_ownerName" value="${escAttr(s.ownerName)}" placeholder="Your name"></div>
          <div class="field"><label>Truck</label><input class="input" id="st_truck" value="${escAttr(s.truck)}" placeholder="2022 RAM 3500 DRW"></div>
          <div class="field"><label>Trailer</label><input class="input" id="st_trailer" value="${escAttr(s.trailer)}" placeholder="40' Gooseneck"></div>
          <div class="field"><label>Current Odometer</label><input class="input" type="number" min="0" id="st_odometer" value="${escAttr(s.odometer)}"></div>
          <div class="field"><label>Fuel Tank (gal)</label><input class="input" type="number" min="0" id="st_fuelTank" value="${escAttr(s.fuelTank)}"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">${icon('settings')} Defaults &amp; Goals</div>
        <div class="form-grid" style="grid-template-columns:repeat(2,1fr)">
          <div class="field"><label>Factoring Fee (%)</label><input class="input" type="number" step="0.1" min="0" id="st_factoringPct" value="${escAttr(s.factoringPct)}"></div>
          <div class="field"><label>Est. Income Tax Rate (%) <span class="hint">for tax estimator</span></label><input class="input" type="number" step="1" min="0" id="st_taxRate" value="${escAttr(s.taxRate)}"></div>
          <div class="field"><label>Monthly Revenue Goal ($)</label><input class="input" type="number" step="100" min="0" id="st_monthlyRevenueGoal" value="${escAttr(s.monthlyRevenueGoal)}"></div>
          <div class="field"><label>Monthly Profit Goal ($)</label><input class="input" type="number" step="100" min="0" id="st_monthlyProfitGoal" value="${escAttr(s.monthlyProfitGoal)}"></div>
        </div>
        <div class="divider"></div>
        <div class="field"><label>Appearance</label>
          <div class="chips" style="margin-top:4px">
            <button class="chip ${s.theme !== 'light' ? 'active' : ''}" onclick="setTheme('dark')">🌙 Dark</button>
            <button class="chip ${s.theme === 'light' ? 'active' : ''}" onclick="setTheme('light')">☀️ Light</button>
          </div>
        </div>
        <button class="btn btn-primary mt" style="width:100%" onclick="setSave()">${icon('check')} Save Settings</button>
      </div>
    </div>

    <div class="grid grid-2 mt">
      <div class="card">
        <div class="card-title">${icon('database')} Your Data</div>
        <p class="muted" style="font-size:13px;margin-bottom:14px">
          Everything is stored <b>on this device only</b> — ${counts.loads} loads, ${counts.expenses} expenses, ${counts.maintenance} service records.
          Back it up regularly (especially before clearing your browser data) and move it between devices with the backup file.
        </p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn btn-primary" onclick="setExportJSON()">${icon('download')} Download Backup</button>
          <label class="btn btn-ghost" style="cursor:pointer">${icon('upload')} Restore Backup<input type="file" accept=".json,application/json" style="display:none" onchange="setImportJSON(event)"></label>
          <button class="btn btn-ghost" onclick="loadsExportCSV()">${icon('file')} Loads CSV</button>
          <button class="btn btn-ghost" onclick="expExportCSV()">${icon('file')} Expenses CSV</button>
        </div>
        <div class="note mt">${icon('info')}<span>CSV files open straight in Excel or Google Sheets — perfect for handing to a tax preparer at year end.</span></div>
      </div>

      <div class="card">
        <div class="card-title" style="color:var(--red)">${icon('alert')} Danger Zone</div>
        ${Store.state.meta.demo ? `
          <p class="muted" style="font-size:13px;margin-bottom:12px">You're currently viewing <b>sample data</b>. Clear it out when you're ready to track the real business.</p>
          <button class="btn btn-danger" onclick="setClearAll()">${icon('trash')} Clear Sample Data &amp; Start Fresh</button>
        ` : `
          <p class="muted" style="font-size:13px;margin-bottom:12px">Wipe everything and start over. Download a backup first — this cannot be undone.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button class="btn btn-ghost" onclick="setLoadDemo()">${icon('zap')} Replace with Sample Data</button>
            <button class="btn btn-danger" onclick="setClearAll()">${icon('trash')} Erase All Data</button>
          </div>
        `}
      </div>
    </div>

    <div class="card mt" style="text-align:center">
      <div style="font-weight:800;font-size:15px">Haul<span style="color:var(--accent)">HQ</span> <span class="faint" style="font-weight:600">· Hotshot Edition · v1.0</span></div>
      <p class="faint" style="font-size:12px;margin-top:4px">Built for owner-operators. Works offline. Your data never leaves this device.</p>
    </div>
  `;
}

function setSave() {
  const s = Store.state.settings;
  s.businessName = $('#st_businessName').value.trim();
  s.ownerName = $('#st_ownerName').value.trim();
  s.truck = $('#st_truck').value.trim();
  s.trailer = $('#st_trailer').value.trim();
  s.odometer = num($('#st_odometer').value);
  s.fuelTank = num($('#st_fuelTank').value);
  s.factoringPct = num($('#st_factoringPct').value);
  s.taxRate = num($('#st_taxRate').value);
  s.monthlyRevenueGoal = num($('#st_monthlyRevenueGoal').value);
  s.monthlyProfitGoal = num($('#st_monthlyProfitGoal').value);
  Store.save();
  updateSidebarFooter();
  toast('Settings saved');
}

function setTheme(t) {
  Store.state.settings.theme = t;
  Store.save();
  applyTheme();
  rerender();
}

function setExportJSON() {
  downloadFile('haulhq-backup-' + todayISO() + '.json', Store.exportJSON(), 'application/json');
  toast('Backup downloaded — keep it somewhere safe', 'info');
}

function setImportJSON(ev) {
  const file = ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const text = reader.result;
      // validate before committing
      JSON.parse(text);
      confirmDialog({
        title: 'Restore from backup?',
        message: 'This replaces ALL current data with the backup file. Current data will be lost unless you backed it up.',
        confirmText: 'Restore',
        onConfirm: () => {
          try {
            Store.importJSON(text);
            applyTheme();
            rerender();
            updateSidebarFooter();
            toast('Backup restored successfully', 'success');
          } catch (e) {
            toast('Restore failed: ' + e.message, 'error');
          }
        },
      });
    } catch (e) {
      toast('That file isn\'t a valid HaulHQ backup', 'error');
    }
  };
  reader.readAsText(file);
  ev.target.value = '';
}

function setLoadDemo() {
  confirmDialog({
    title: 'Load sample data?',
    message: 'This replaces your current data with 5+ months of realistic sample activity. Back up first if you have real data.',
    confirmText: 'Load Samples',
    danger: false,
    onConfirm: () => {
      Store.loadDemoData();
      dashPeriod = 'ytd';
      applyTheme();
      rerender();
      updateSidebarFooter();
      toast('Sample data loaded', 'info');
    },
  });
}

function setClearAll() {
  confirmDialog({
    title: 'Erase everything?',
    message: 'All loads, expenses, fuel logs, and service records will be permanently deleted from this device.',
    confirmText: 'Erase All Data',
    onConfirm: () => {
      Store.clearAll();
      rerender();
      updateSidebarFooter();
      toast('All data cleared — fresh start', 'info');
    },
  });
}
