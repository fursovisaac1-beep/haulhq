/* ============================================================
   HaulHQ — data store: state, persistence, business math
   ============================================================ */

const STORAGE_KEY = 'haulhq_data_v1';

const CATEGORIES = [
  { id: 'fuel',            label: 'Fuel',                  color: '#ff9d3f', icon: 'fuel' },
  { id: 'def',             label: 'DEF',                   color: '#38bdf8', icon: 'drop' },
  { id: 'insurance',       label: 'Insurance',             color: '#818cf8', icon: 'shield' },
  { id: 'truck_payment',   label: 'Truck Payment',         color: '#f472b6', icon: 'truck' },
  { id: 'trailer_payment', label: 'Trailer Payment',       color: '#e879f9', icon: 'truck' },
  { id: 'maintenance',     label: 'Maintenance & Repairs', color: '#fb7185', icon: 'wrench' },
  { id: 'tires',           label: 'Tires',                 color: '#fbbf24', icon: 'target' },
  { id: 'tolls_scales',    label: 'Tolls & Scales',        color: '#34d399', icon: 'route' },
  { id: 'permits',         label: 'Permits & Licenses',    color: '#a3e635', icon: 'file' },
  { id: 'ifta',            label: 'IFTA / Fuel Tax',       color: '#facc15', icon: 'file' },
  { id: 'loadboards',      label: 'Load Boards & Software',color: '#60a5fa', icon: 'zap' },
  { id: 'factoring',       label: 'Factoring Fees',        color: '#c084fc', icon: 'dollar' },
  { id: 'phone',           label: 'Phone & Internet',      color: '#2dd4bf', icon: 'zap' },
  { id: 'meals',           label: 'Meals & Lodging',       color: '#fda4af', icon: 'mapPin' },
  { id: 'equipment',       label: 'Equipment & Supplies',  color: '#94a3b8', icon: 'wrench' },
  { id: 'office',          label: 'Office & Admin',        color: '#9ca3af', icon: 'file' },
  { id: 'professional',    label: 'Legal & Professional',  color: '#7dd3fc', icon: 'briefcase' },
  { id: 'misc',            label: 'Miscellaneous',         color: '#6b7280', icon: 'info' },
];

function catById(id) { return CATEGORIES.find(c => c.id === id) || CATEGORIES[CATEGORIES.length - 1]; }

const STATUSES = [
  { id: 'booked',    label: 'Booked' },
  { id: 'transit',   label: 'In Transit' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'invoiced',  label: 'Invoiced' },
  { id: 'paid',      label: 'Paid' },
];
const REVENUE_STATUSES = ['delivered', 'invoiced', 'paid'];

function statusLabel(id) { return (STATUSES.find(s => s.id === id) || {}).label || id; }

const PAYMENT_METHODS = ['Fuel Card', 'Credit Card', 'Debit Card', 'Cash', 'Check / ACH'];

const SERVICE_TYPES = ['Oil Change', 'PM Service', 'Tires', 'Brakes', 'DOT Inspection', 'Transmission', 'Coolant / Fluids', 'Electrical', 'Suspension', 'Repair', 'Other'];

/* ---------------- store ---------------- */
const Store = {
  state: null,

  defaults() {
    return {
      meta: { initialized: false, demo: false, createdAt: todayISO() },
      settings: {
        businessName: '', ownerName: '',
        truck: '', trailer: '',
        odometer: 0, fuelTank: 34,
        factoringPct: 3, taxRate: 12,
        monthlyRevenueGoal: 0, monthlyProfitGoal: 0,
        theme: 'dark',
      },
      loads: [],
      expenses: [],
      maintenance: [],
      reminders: [],
    };
  },

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.state = Object.assign(this.defaults(), parsed);
        this.state.settings = Object.assign(this.defaults().settings, parsed.settings || {});
        this.state.meta = Object.assign(this.defaults().meta, parsed.meta || {});
        return;
      }
    } catch (e) { console.error('Failed to load data', e); }
    this.state = this.defaults();
  },

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (e) {
      console.error(e);
      toast('Could not save data — storage may be full', 'error');
    }
  },

  /* ---------- generic CRUD ---------- */
  upsert(collection, obj) {
    const arr = this.state[collection];
    const i = arr.findIndex(x => x.id === obj.id);
    if (i >= 0) arr[i] = obj; else { obj.id = obj.id || uid(); arr.push(obj); }
    this.save();
    return obj;
  },

  remove(collection, id) {
    this.state[collection] = this.state[collection].filter(x => x.id !== id);
    this.save();
  },

  find(collection, id) {
    return this.state[collection].find(x => x.id === id);
  },

  /* ---------- load helpers ---------- */
  loadGross(l) { return num(l.rate) + num(l.detention) + num(l.otherPay); },
  loadFees(l) { return num(l.loadboardFee) + num(l.factoringFee); },
  loadNet(l) { return this.loadGross(l) - this.loadFees(l); },
  loadMiles(l) { return num(l.loadedMiles) + num(l.deadheadMiles); },
  loadDate(l) { return l.deliveryDate || l.pickupDate || ''; },

  brokers() {
    return [...new Set(this.state.loads.map(l => (l.broker || '').trim()).filter(Boolean))].sort();
  },

  vendors() {
    return [...new Set(this.state.expenses.map(e => (e.vendor || '').trim()).filter(Boolean))].sort();
  },

  currentOdometer() {
    let odo = num(this.state.settings.odometer);
    this.state.expenses.forEach(e => { if (num(e.odometer) > odo) odo = num(e.odometer); });
    this.state.maintenance.forEach(m => { if (num(m.odometer) > odo) odo = num(m.odometer); });
    return odo;
  },

  /* ---------- periods ---------- */
  periodRange(id) {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    const today = todayISO();
    const mk = (yy, mm, dd) => yy + '-' + String(mm + 1).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
    const lastDay = (yy, mm) => new Date(yy, mm + 1, 0).getDate();
    switch (id) {
      case 'this_month': return { start: mk(y, m, 1), end: mk(y, m, lastDay(y, m)), label: 'This Month' };
      case 'last_month': {
        const ly = m === 0 ? y - 1 : y, lm = m === 0 ? 11 : m - 1;
        return { start: mk(ly, lm, 1), end: mk(ly, lm, lastDay(ly, lm)), label: 'Last Month' };
      }
      case 'this_quarter': {
        const q = Math.floor(m / 3) * 3;
        return { start: mk(y, q, 1), end: mk(y, q + 2, lastDay(y, q + 2)), label: 'This Quarter' };
      }
      case 'ytd': return { start: mk(y, 0, 1), end: today, label: 'Year to Date' };
      case 'last12': {
        const d = new Date(y, m - 11, 1);
        return { start: dateToISO(d), end: today, label: 'Last 12 Months' };
      }
      case 'all': default: return { start: '0000-01-01', end: '9999-12-31', label: 'All Time' };
    }
  },

  prevRange(id) {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    const mk = (yy, mm, dd) => yy + '-' + String(mm + 1).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
    const lastDay = (yy, mm) => new Date(yy, mm + 1, 0).getDate();
    switch (id) {
      case 'this_month': {
        /* compare month-to-date against the same day span of last month */
        const ly = m === 0 ? y - 1 : y, lm = m === 0 ? 11 : m - 1;
        const dd = Math.min(now.getDate(), lastDay(ly, lm));
        return { start: mk(ly, lm, 1), end: mk(ly, lm, dd) };
      }
      case 'last_month': {
        const d = new Date(y, m - 2, 1);
        return { start: dateToISO(d), end: mk(d.getFullYear(), d.getMonth(), lastDay(d.getFullYear(), d.getMonth())) };
      }
      case 'this_quarter': {
        const q = Math.floor(m / 3) * 3;
        const d = new Date(y, q - 3, 1);
        const eq = new Date(y, q, 0);
        return { start: dateToISO(d), end: dateToISO(eq) };
      }
      case 'ytd': return { start: (y - 1) + '-01-01', end: (y - 1) + todayISO().slice(4) };
      default: return null;
    }
  },

  /* ---------- core metrics ---------- */
  loadsIn(start, end, statuses = REVENUE_STATUSES) {
    return this.state.loads.filter(l => {
      const d = this.loadDate(l);
      return d >= start && d <= end && statuses.includes(l.status);
    });
  },

  expensesIn(start, end) {
    return this.state.expenses.filter(e => e.date >= start && e.date <= end);
  },

  metrics(start, end) {
    const loads = this.loadsIn(start, end);
    const exps = this.expensesIn(start, end);
    const gross = loads.reduce((s, l) => s + this.loadGross(l), 0);
    const fees = loads.reduce((s, l) => s + this.loadFees(l), 0);
    const revenue = gross - fees;
    const expenses = exps.reduce((s, e) => s + num(e.amount), 0);
    const profit = revenue - expenses;
    const loadedMiles = loads.reduce((s, l) => s + num(l.loadedMiles), 0);
    const deadheadMiles = loads.reduce((s, l) => s + num(l.deadheadMiles), 0);
    const totalMiles = loadedMiles + deadheadMiles;
    const fuelCost = exps.filter(e => e.category === 'fuel' || e.category === 'def').reduce((s, e) => s + num(e.amount), 0);
    return {
      gross, fees, revenue, expenses, profit,
      margin: revenue > 0 ? profit / revenue * 100 : null,
      loadedMiles, deadheadMiles, totalMiles,
      deadheadPct: totalMiles > 0 ? deadheadMiles / totalMiles * 100 : null,
      rpmAll: totalMiles > 0 ? revenue / totalMiles : null,
      rpmLoaded: loadedMiles > 0 ? gross / loadedMiles : null,
      cpm: totalMiles > 0 ? expenses / totalMiles : null,
      ppm: totalMiles > 0 ? profit / totalMiles : null,
      fuelCpm: totalMiles > 0 ? fuelCost / totalMiles : null,
      fuelCost,
      loadCount: loads.length,
      avgLoad: loads.length ? revenue / loads.length : null,
    };
  },

  monthlySeries(n = 12) {
    const out = [];
    const now = new Date();
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      const start = key + '-01';
      const end = key + '-' + String(new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()).padStart(2, '0');
      const m = this.metrics(start, end);
      out.push({ key, label: monthLabel(key), revenue: m.revenue, expenses: m.expenses, profit: m.profit });
    }
    return out;
  },

  expensesByCategory(start, end) {
    const map = {};
    this.expensesIn(start, end).forEach(e => {
      map[e.category] = (map[e.category] || 0) + num(e.amount);
    });
    // factoring + loadboard fees from loads count as cost of revenue — show separately
    return Object.entries(map)
      .map(([id, total]) => ({ cat: catById(id), total }))
      .sort((a, b) => b.total - a.total);
  },

  /* ---------- invoices / receivables ---------- */
  unpaidLoads() {
    const today = todayISO();
    return this.state.loads
      .filter(l => l.status === 'delivered' || l.status === 'invoiced')
      .map(l => ({
        load: l,
        net: this.loadNet(l),
        days: daysBetween(l.invoiceDate || l.deliveryDate || l.pickupDate || today, today),
      }))
      .sort((a, b) => b.days - a.days);
  },

  /* ---------- fuel & MPG ---------- */
  fuelEntries() {
    return this.state.expenses
      .filter(e => e.category === 'fuel' && num(e.gallons) > 0)
      .sort((a, b) => (a.date + (a.odometer || 0)).localeCompare(b.date + (b.odometer || 0)) || num(a.odometer) - num(b.odometer));
  },

  mpgHistory() {
    const fills = this.fuelEntries().filter(e => num(e.odometer) > 0).sort((a, b) => num(a.odometer) - num(b.odometer));
    const out = [];
    for (let i = 1; i < fills.length; i++) {
      const prev = fills[i - 1], cur = fills[i];
      const miles = num(cur.odometer) - num(prev.odometer);
      const gal = num(cur.gallons);
      if (miles > 10 && miles < 2500 && gal > 0 && cur.fullTank !== false) {
        out.push({ id: cur.id, date: cur.date, miles, gallons: gal, mpg: miles / gal });
      }
    }
    return out;
  },

  avgMPG() {
    const h = this.mpgHistory();
    if (!h.length) return null;
    const miles = h.reduce((s, x) => s + x.miles, 0);
    const gal = h.reduce((s, x) => s + x.gallons, 0);
    return gal > 0 ? miles / gal : null;
  },

  /* ---------- brokers ---------- */
  brokerStats() {
    const map = {};
    this.state.loads.forEach(l => {
      if (!REVENUE_STATUSES.includes(l.status) && l.status !== 'transit' && l.status !== 'booked') return;
      const name = (l.broker || 'Unknown').trim() || 'Unknown';
      if (!map[name]) map[name] = { name, loads: 0, gross: 0, net: 0, miles: 0, payDays: [], unpaid: 0 };
      const b = map[name];
      if (REVENUE_STATUSES.includes(l.status)) {
        b.loads++;
        b.gross += this.loadGross(l);
        b.net += this.loadNet(l);
        b.miles += this.loadMiles(l);
        if (l.status === 'paid' && l.paidDate && l.deliveryDate) b.payDays.push(daysBetween(l.deliveryDate, l.paidDate));
        if (l.status !== 'paid') b.unpaid += this.loadNet(l);
      }
    });
    return Object.values(map)
      .filter(b => b.loads > 0)
      .map(b => ({
        ...b,
        rpm: b.miles > 0 ? b.gross / b.miles : null,
        avgPay: b.payDays.length ? b.payDays.reduce((s, x) => s + x, 0) / b.payDays.length : null,
      }))
      .sort((a, b) => b.net - a.net);
  },

  /* ---------- IFTA ---------- */
  quarterRange(year, q) {
    const sm = (q - 1) * 3;
    const start = year + '-' + String(sm + 1).padStart(2, '0') + '-01';
    const endD = new Date(year, sm + 3, 0);
    return { start, end: dateToISO(endD) };
  },

  iftaSummary(year, q) {
    const { start, end } = this.quarterRange(year, q);
    const fuel = this.state.expenses.filter(e => e.category === 'fuel' && e.date >= start && e.date <= end);
    const byState = {};
    fuel.forEach(e => {
      const st = (e.state || '??').toUpperCase();
      if (!byState[st]) byState[st] = { state: st, gallons: 0, amount: 0, stops: 0 };
      byState[st].gallons += num(e.gallons);
      byState[st].amount += num(e.amount);
      byState[st].stops++;
    });
    const loads = this.loadsIn(start, end);
    const miles = loads.reduce((s, l) => s + this.loadMiles(l), 0);
    const gallons = fuel.reduce((s, e) => s + num(e.gallons), 0);
    return {
      states: Object.values(byState).sort((a, b) => b.gallons - a.gallons),
      totalMiles: miles,
      totalGallons: gallons,
      mpg: gallons > 0 ? miles / gallons : null,
    };
  },

  /* ---------- maintenance ---------- */
  maintenanceDue() {
    const odo = this.currentOdometer();
    const today = todayISO();
    return this.state.reminders.map(r => {
      let milesLeft = null, daysLeft = null;
      if (num(r.intervalMiles) > 0 && num(r.lastOdometer) >= 0) {
        milesLeft = num(r.lastOdometer) + num(r.intervalMiles) - odo;
      }
      if (num(r.intervalMonths) > 0 && r.lastDate) {
        const due = parseISO(r.lastDate);
        due.setMonth(due.getMonth() + num(r.intervalMonths));
        daysLeft = daysBetween(today, dateToISO(due));
      }
      let status = 'ok';
      if ((milesLeft !== null && milesLeft <= 0) || (daysLeft !== null && daysLeft <= 0)) status = 'overdue';
      else if ((milesLeft !== null && milesLeft <= 500) || (daysLeft !== null && daysLeft <= 14)) status = 'soon';
      return { reminder: r, milesLeft, daysLeft, status };
    }).sort((a, b) => {
      const rank = { overdue: 0, soon: 1, ok: 2 };
      return rank[a.status] - rank[b.status];
    });
  },

  /* ---------- export / import ---------- */
  exportJSON() {
    return JSON.stringify({ app: 'HaulHQ', version: 1, exportedAt: new Date().toISOString(), data: this.state }, null, 2);
  },

  importJSON(text) {
    const parsed = JSON.parse(text);
    const data = parsed.data || parsed;
    if (!Array.isArray(data.loads) || !Array.isArray(data.expenses)) throw new Error('Not a valid HaulHQ backup file');
    this.state = Object.assign(this.defaults(), data);
    this.state.meta.initialized = true;
    this.save();
  },

  clearAll() {
    this.state = this.defaults();
    this.state.meta.initialized = true;
    this.save();
  },

  /* ============================================================
     DEMO DATA — realistic 5–6 months of hotshot activity
     ============================================================ */
  loadDemoData() {
    const s = this.defaults();
    s.meta = { initialized: true, demo: true, createdAt: todayISO() };
    s.settings = Object.assign(s.settings, {
      businessName: 'Sample Hotshot Co.', ownerName: 'Demo Driver',
      truck: '2022 RAM 3500 Laramie DRW', trailer: "2021 PJ 40' Gooseneck",
      factoringPct: 3, taxRate: 12, fuelTank: 60,
      monthlyRevenueGoal: 16000, monthlyProfitGoal: 7000,
      theme: this.state ? this.state.settings.theme : 'dark',
    });

    let seed = 42;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const pick = arr => arr[Math.floor(rnd() * arr.length)];
    const between = (a, b) => a + rnd() * (b - a);

    const LANES = [
      ['Dallas', 'TX', 'Oklahoma City', 'OK', 210], ['Houston', 'TX', 'San Antonio', 'TX', 197],
      ['Dallas', 'TX', 'Houston', 'TX', 239], ['Fort Worth', 'TX', 'Lubbock', 'TX', 280],
      ['Dallas', 'TX', 'Little Rock', 'AR', 320], ['Houston', 'TX', 'New Orleans', 'LA', 348],
      ['San Antonio', 'TX', 'El Paso', 'TX', 552], ['Dallas', 'TX', 'Memphis', 'TN', 452],
      ['Oklahoma City', 'OK', 'Wichita', 'KS', 160], ['Dallas', 'TX', 'Atlanta', 'GA', 781],
      ['Oklahoma City', 'OK', 'Denver', 'CO', 681], ['Houston', 'TX', 'Baton Rouge', 'LA', 271],
      ['Dallas', 'TX', 'Phoenix', 'AZ', 887], ['Austin', 'TX', 'Dallas', 'TX', 195],
      ['Shreveport', 'LA', 'Dallas', 'TX', 188], ['Tulsa', 'OK', 'Kansas City', 'MO', 248],
    ];
    const BROKERS = ['TQL', 'C.H. Robinson', 'Sunbelt Logistics', 'Echo Global', 'Landstar', 'JB Hunt 360', 'Coyote Logistics', 'Arrive Logistics'];
    const TRUCK_STOPS = ["Love's", 'Pilot', 'Flying J', 'TA Petro', "Casey's"];

    const today = parseISO(todayISO());
    const startDate = new Date(today); startDate.setDate(startDate.getDate() - 162);
    let odo = 82400;
    let milesSinceFill = 0;
    let lastOilOdo = 81200;
    let refNum = 1041;

    let cursor = new Date(startDate);
    while (cursor <= today) {
      const iso = dateToISO(cursor);
      const ageDays = Math.round((today - cursor) / 86400000);

      // a load roughly every 2–3 days
      if (rnd() < 0.42) {
        const lane = pick(LANES);
        const loadedMiles = Math.round(lane[4] * between(0.96, 1.06));
        const deadheadMiles = Math.round(loadedMiles * between(0.07, 0.2));
        const rpm = loadedMiles < 260 ? between(2.4, 3.3) : loadedMiles < 500 ? between(2.0, 2.7) : between(1.75, 2.35);
        const rate = Math.round(loadedMiles * rpm / 5) * 5;
        const detention = rnd() < 0.12 ? Math.round(between(50, 150)) : 0;
        const transitDays = loadedMiles > 500 ? 1 : 0;
        const deliveryDate = addDaysISO(iso, transitDays);
        const factored = rnd() < 0.85;
        const factoringFee = factored ? Math.round((rate + detention) * 0.03 * 100) / 100 : 0;
        const loadboardFee = rnd() < 0.25 ? 40 : 0;

        let status, paidDate = null, invoiceDate = null;
        if (ageDays > 40) { status = 'paid'; invoiceDate = addDaysISO(deliveryDate, 1); paidDate = addDaysISO(deliveryDate, Math.round(between(18, 35))); }
        else if (ageDays > 26) { status = rnd() < 0.7 ? 'paid' : 'invoiced'; invoiceDate = addDaysISO(deliveryDate, 1); if (status === 'paid') paidDate = addDaysISO(deliveryDate, Math.round(between(15, 25))); }
        else if (ageDays > 5) { status = rnd() < 0.5 ? 'invoiced' : 'delivered'; if (status === 'invoiced') invoiceDate = addDaysISO(deliveryDate, 1); }
        else if (ageDays > 1) { status = 'delivered'; }
        else { status = 'transit'; }

        s.loads.push({
          id: uid() + refNum, refNum: 'HS-' + refNum++, broker: pick(BROKERS),
          pickupDate: iso, deliveryDate, originCity: lane[0], originState: lane[1],
          destCity: lane[2], destState: lane[3], loadedMiles, deadheadMiles,
          rate, detention, otherPay: 0, loadboardFee, factored, factoringFee,
          status, invoiceDate, paidDate, notes: '',
        });

        // fuel stops generated from miles driven
        const tripMiles = loadedMiles + deadheadMiles;
        milesSinceFill += tripMiles;
        odo += tripMiles;
        while (milesSinceFill > 420) {
          const mpgFill = between(8.3, 10.3); // varies with wind, load weight, terrain
          const gal = Math.min(between(38, 58), milesSinceFill / mpgFill);
          const price = between(3.39, 4.05);
          const fillMiles = Math.round(gal * mpgFill);
          milesSinceFill -= fillMiles;
          s.expenses.push({
            id: uid() + Math.floor(rnd() * 9999), date: deliveryDate, category: 'fuel',
            vendor: pick(TRUCK_STOPS), amount: Math.round(gal * price * 100) / 100,
            paymentMethod: 'Fuel Card', gallons: Math.round(gal * 10) / 10,
            pricePerGal: Math.round(price * 100) / 100,
            state: rnd() < 0.6 ? lane[3] : lane[1],
            odometer: Math.round(odo - milesSinceFill), fullTank: true, notes: '',
          });
        }

        // occasional trip costs
        if (rnd() < 0.2) s.expenses.push({ id: uid() + 'tl', date: iso, category: 'tolls_scales', vendor: 'Toll road', amount: Math.round(between(8, 42)), paymentMethod: 'Credit Card', notes: '' });
        if (rnd() < 0.18) s.expenses.push({ id: uid() + 'sc', date: iso, category: 'tolls_scales', vendor: 'CAT Scale', amount: 14.5, paymentMethod: 'Cash', notes: 'Scale ticket' });
        if (rnd() < 0.22) s.expenses.push({ id: uid() + 'ml', date: iso, category: 'meals', vendor: pick(TRUCK_STOPS), amount: Math.round(between(14, 38)), paymentMethod: 'Debit Card', notes: '' });
        if (loadedMiles > 600 && rnd() < 0.5) s.expenses.push({ id: uid() + 'ht', date: iso, category: 'meals', vendor: 'Motel 6', amount: Math.round(between(72, 118)), paymentMethod: 'Credit Card', notes: 'Overnight' });

        // oil change every ~7k miles
        if (odo - lastOilOdo > 7000) {
          lastOilOdo = odo;
          const cost = Math.round(between(280, 350));
          s.maintenance.push({ id: uid() + 'oc', date: deliveryDate, odometer: odo, type: 'Oil Change', vendor: 'Speedco', cost, notes: 'Full synthetic + filters' });
          s.expenses.push({ id: uid() + 'oce', date: deliveryDate, category: 'maintenance', vendor: 'Speedco', amount: cost, paymentMethod: 'Credit Card', odometer: odo, notes: 'Oil change' });
        }
      }

      // monthly recurring on specific days of month
      const dom = cursor.getDate();
      const recur = (day, category, vendor, amount) => {
        if (dom === day) s.expenses.push({ id: uid() + category + dom, date: iso, category, vendor, amount, paymentMethod: 'Check / ACH', notes: 'Monthly' });
      };
      recur(1, 'insurance', 'Progressive Commercial', 843);
      recur(5, 'truck_payment', 'Ally Financial', 1135);
      recur(10, 'trailer_payment', 'Sheffield Financial', 412);
      recur(3, 'loadboards', 'DAT One', 134);
      recur(3, 'loadboards', 'Truckstop.com', 45);
      recur(7, 'loadboards', 'Motive ELD', 38);
      recur(15, 'phone', 'Verizon', 96);

      cursor.setDate(cursor.getDate() + 1);
    }

    // a few one-off items
    const mid = addDaysISO(dateToISO(startDate), 30);
    s.expenses.push({ id: uid() + 'tr', date: mid, category: 'tires', vendor: 'Discount Tire', amount: 1184, paymentMethod: 'Credit Card', notes: '4 trailer tires' });
    s.expenses.push({ id: uid() + 'eq', date: addDaysISO(mid, 12), category: 'equipment', vendor: 'Harbor Freight', amount: 218, paymentMethod: 'Credit Card', notes: 'Chains, binders, straps' });
    s.expenses.push({ id: uid() + 'dot', date: addDaysISO(mid, 20), category: 'permits', vendor: 'DOT Inspection Station', amount: 125, paymentMethod: 'Cash', notes: 'Annual DOT inspection' });
    s.maintenance.push({ id: uid() + 'dotm', date: addDaysISO(mid, 20), odometer: 88200, type: 'DOT Inspection', vendor: 'DOT Inspection Station', cost: 125, notes: 'Passed — annual' });
    s.expenses.push({ id: uid() + 'cpa', date: addDaysISO(mid, 45), category: 'professional', vendor: 'H&R Block', amount: 350, paymentMethod: 'Check / ACH', notes: 'Quarterly bookkeeping' });

    s.settings.odometer = odo;
    s.reminders = [
      { id: uid() + 'r1', name: 'Oil Change', intervalMiles: 7000, intervalMonths: 0, lastDate: '', lastOdometer: lastOilOdo },
      { id: uid() + 'r2', name: 'Tire Rotation', intervalMiles: 15000, intervalMonths: 0, lastDate: '', lastOdometer: odo - 11200 },
      { id: uid() + 'r3', name: 'DOT Annual Inspection', intervalMiles: 0, intervalMonths: 12, lastDate: addDaysISO(mid, 20), lastOdometer: 0 },
      { id: uid() + 'r4', name: 'Coolant Flush', intervalMiles: 30000, intervalMonths: 0, lastDate: '', lastOdometer: odo - 9000 },
    ];

    this.state = s;
    this.save();
  },
};
