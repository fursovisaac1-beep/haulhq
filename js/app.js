/* ============================================================
   HaulHQ — app controller: routing, theme, init
   ============================================================ */

const VIEWS = {
  dashboard: { title: 'Dashboard', render: renderDashboard },
  loads: { title: 'Loads & Revenue', render: renderLoads },
  expenses: { title: 'Expenses', render: renderExpenses },
  fuel: { title: 'Fuel & IFTA', render: renderFuel },
  maintenance: { title: 'Maintenance', render: renderMaintenance },
  reports: { title: 'Reports & Taxes', render: renderReports },
  calculators: { title: 'Calculators', render: renderCalculators },
  settings: { title: 'Settings & Data', render: renderSettings },
};

let currentView = 'dashboard';

function navigate(id) {
  if (!VIEWS[id]) id = 'dashboard';
  currentView = id;
  $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === id));
  $('#pageTitle').textContent = VIEWS[id].title;
  const container = $('#view');
  container.innerHTML = '';
  container.style.animation = 'none';
  void container.offsetHeight; /* restart entry animation */
  container.style.animation = '';
  VIEWS[id].render(container);
  toggleSidebar(false);
  window.scrollTo({ top: 0 });
}

function rerender() {
  const container = $('#view');
  VIEWS[currentView].render(container);
  updateSidebarFooter();
}

/* ---------- sidebar (mobile) ---------- */
function toggleSidebar(force) {
  const sb = $('#sidebar');
  const open = force !== undefined ? force : !sb.classList.contains('open');
  sb.classList.toggle('open', open);
  document.body.classList.toggle('sidebar-open', open);
}

/* ---------- theme ---------- */
function applyTheme() {
  const t = Store.state.settings.theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', t);
  const btn = $('#themeBtn');
  if (btn) btn.innerHTML = icon(t === 'dark' ? 'sun' : 'moon');
}

function toggleTheme() {
  Store.state.settings.theme = Store.state.settings.theme === 'light' ? 'dark' : 'light';
  Store.save();
  applyTheme();
}

/* ---------- quick add ---------- */
function quickAddToggle(e) {
  e.stopPropagation();
  $('#quickAddMenu').classList.toggle('open');
}

function quickAdd(what) {
  $('#quickAddMenu').classList.remove('open');
  if (!Store.state.meta.initialized) { Store.state.meta.initialized = true; Store.save(); }
  if (what === 'load') loadsOpenForm();
  else if (what === 'fuel') expOpenForm(null, 'fuel');
  else if (what === 'expense') expOpenForm(null, 'misc');
  else if (what === 'service') mntOpenForm();
}

document.addEventListener('click', () => {
  const menu = $('#quickAddMenu');
  if (menu) menu.classList.remove('open');
});

/* ---------- datalists ---------- */
function refreshDatalists() {
  $('#stateList').innerHTML = US_STATES.map(s => `<option value="${s}">`).join('');
  $('#brokerList').innerHTML = Store.brokers().map(b => `<option value="${escAttr(b)}">`).join('');
  $('#vendorList').innerHTML = Store.vendors().map(v => `<option value="${escAttr(v)}">`).join('');
}

/* ---------- sidebar footer: this month at a glance ---------- */
function updateSidebarFooter() {
  const el = $('#sidebarFooter');
  if (!el) return;
  if (!Store.state.meta.initialized) { el.innerHTML = ''; return; }
  const r = Store.periodRange('this_month');
  const m = Store.metrics(r.start, r.end);
  el.innerHTML = `
    <div class="sf-card">
      <div class="sf-label">Profit This Month</div>
      <div class="sf-value" style="color:${m.profit >= 0 ? 'var(--green)' : 'var(--red)'}">${fmtMoney0(m.profit)}</div>
      <div class="sf-sub">${fmtMoney0(m.revenue)} in · ${fmtMoney0(m.expenses)} out</div>
    </div>`;
}

/* ---------- keyboard shortcuts ---------- */
document.addEventListener('keydown', e => {
  if (e.target.matches('input, select, textarea')) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if ($('#modalRoot').children.length) return;
  if (e.key === 'l') loadsOpenForm();
  else if (e.key === 'e') expOpenForm(null, 'misc');
  else if (e.key === 'f') expOpenForm(null, 'fuel');
});

/* ---------- boot ---------- */
Store.load();
applyTheme();
hydrateIcons();
refreshDatalists();
updateSidebarFooter();
navigate('dashboard');
