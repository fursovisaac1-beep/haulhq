/* ============================================================
   HaulHQ — Calculators: load profit analyzer & break-even
   ============================================================ */

function calcDefaults() {
  /* pull real numbers from the last 90 days of data where possible */
  const end = todayISO();
  const start = addDaysISO(end, -90);
  const m = Store.metrics(start, end);
  const mpg = Store.avgMPG() || 9.5;

  const fuelRecent = Store.state.expenses.filter(e => e.category === 'fuel' && num(e.pricePerGal) > 0).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const dieselPrice = fuelRecent.length ? fuelRecent.reduce((s, e) => s + num(e.pricePerGal), 0) / fuelRecent.length : 3.85;

  /* non-fuel operating cost per mile from real data */
  let otherCpm = 0.55;
  if (m.cpm !== null && m.fuelCpm !== null && m.totalMiles > 500) {
    otherCpm = Math.max(0.1, m.cpm - m.fuelCpm);
  }

  /* fixed monthly costs from recurring categories, avg of last 3 months */
  const fixedCats = ['insurance', 'truck_payment', 'trailer_payment', 'loadboards', 'phone'];
  const threeMoAgo = addDaysISO(end, -91);
  const fixedSpend = Store.state.expenses.filter(e => fixedCats.includes(e.category) && e.date >= threeMoAgo).reduce((s, e) => s + num(e.amount), 0);
  const monthlyFixed = fixedSpend > 0 ? fixedSpend / 3 : 2600;

  const rpm = m.rpmAll !== null && m.totalMiles > 500 ? m.rpmAll : 2.1;
  const varCpm = (m.fuelCpm !== null && m.totalMiles > 500 ? m.fuelCpm : dieselPrice / mpg) + 0.18; // fuel + wear estimate

  return { mpg, dieselPrice, otherCpm, monthlyFixed, rpm, varCpm, hasData: m.totalMiles > 500 };
}

function renderCalculators(el) {
  const d = calcDefaults();
  const st = Store.state.settings;

  el.innerHTML = `
    ${d.hasData ? `<div class="note" style="margin-bottom:16px">${icon('zap')}<span>Defaults below are pulled from <b>your actual numbers</b> over the last 90 days — your real MPG, fuel prices, and operating costs. Adjust anything to play out a scenario.</span></div>` : ''}

    <div class="grid grid-2">
      <!-- ============ LOAD PROFIT ANALYZER ============ -->
      <div class="card">
        <div class="card-title">${icon('calculator')} Should I Take This Load?</div>
        <div class="form-grid" style="grid-template-columns:repeat(2,1fr)">
          <div class="field"><label>Rate Offered ($)</label><input class="input" type="number" step="1" min="0" id="cl_rate" value="1450" oninput="calcLoadRecalc()"></div>
          <div class="field"><label>Loaded Miles</label><input class="input" type="number" step="1" min="0" id="cl_loaded" value="520" oninput="calcLoadRecalc()"></div>
          <div class="field"><label>Deadhead Miles</label><input class="input" type="number" step="1" min="0" id="cl_deadhead" value="60" oninput="calcLoadRecalc()"></div>
          <div class="field"><label>Diesel ($/gal)</label><input class="input" type="number" step="0.01" min="0" id="cl_diesel" value="${d.dieselPrice.toFixed(2)}" oninput="calcLoadRecalc()"></div>
          <div class="field"><label>Truck MPG</label><input class="input" type="number" step="0.1" min="1" id="cl_mpg" value="${d.mpg.toFixed(1)}" oninput="calcLoadRecalc()"></div>
          <div class="field"><label>Other Costs ($/mi) <span class="hint">maint, ins, payments</span></label><input class="input" type="number" step="0.01" min="0" id="cl_othercpm" value="${d.otherCpm.toFixed(2)}" oninput="calcLoadRecalc()"></div>
          <div class="check-row" style="padding-top:8px"><input type="checkbox" id="cl_factored" checked onchange="calcLoadRecalc()"><label for="cl_factored">Factoring fee (${fmtNum(num(st.factoringPct), 1)}%)</label></div>
          <div class="field"><label>Load Board Fee ($)</label><input class="input" type="number" step="1" min="0" id="cl_lbfee" value="0" oninput="calcLoadRecalc()"></div>
        </div>
        <div class="divider"></div>
        <div style="text-align:center;margin-bottom:14px" id="cl_verdict"></div>
        <div class="result-grid" id="cl_results"></div>
      </div>

      <!-- ============ BREAK-EVEN ============ -->
      <div class="card" style="align-self:start">
        <div class="card-title">${icon('target')} Monthly Break-Even</div>
        <div class="form-grid" style="grid-template-columns:repeat(2,1fr)">
          <div class="field"><label>Fixed Costs / Month ($) <span class="hint">payments, insurance, subs</span></label><input class="input" type="number" step="10" min="0" id="be_fixed" value="${Math.round(d.monthlyFixed)}" oninput="calcBERecalc()"></div>
          <div class="field"><label>Variable Cost ($/mi) <span class="hint">fuel + wear</span></label><input class="input" type="number" step="0.01" min="0" id="be_varcpm" value="${d.varCpm.toFixed(2)}" oninput="calcBERecalc()"></div>
          <div class="field"><label>Avg Net Rate ($/mi)</label><input class="input" type="number" step="0.01" min="0" id="be_rpm" value="${d.rpm.toFixed(2)}" oninput="calcBERecalc()"></div>
          <div class="field"><label>Target Profit / Month ($)</label><input class="input" type="number" step="100" min="0" id="be_target" value="${num(st.monthlyProfitGoal) || 6000}" oninput="calcBERecalc()"></div>
        </div>
        <div class="divider"></div>
        <div class="result-grid" id="be_results" style="grid-template-columns:repeat(2,1fr)"></div>
        <div class="note mt">${icon('info')}<span>Every mile above break-even earns your margin per mile; every mile below it costs you. Know this number before you negotiate.</span></div>
      </div>
    </div>
  `;

  calcLoadRecalc();
  calcBERecalc();
}

function calcLoadRecalc() {
  const rate = num($('#cl_rate').value);
  const loaded = num($('#cl_loaded').value);
  const dh = num($('#cl_deadhead').value);
  const total = loaded + dh;
  const diesel = num($('#cl_diesel').value);
  const mpg = Math.max(1, num($('#cl_mpg').value));
  const otherCpm = num($('#cl_othercpm').value);
  const facPct = $('#cl_factored').checked ? num(Store.state.settings.factoringPct) : 0;
  const lbFee = num($('#cl_lbfee').value);

  const facFee = rate * facPct / 100;
  const fuelCost = total / mpg * diesel;
  const otherCost = total * otherCpm;
  const netRevenue = rate - facFee - lbFee;
  const profit = netRevenue - fuelCost - otherCost;
  const ppm = total > 0 ? profit / total : 0;
  const rpmAll = total > 0 ? rate / total : 0;
  const rpmLoaded = loaded > 0 ? rate / loaded : 0;

  let verdict, cls;
  if (total === 0 || rate === 0) { verdict = 'Enter the load details'; cls = 'thin'; }
  else if (ppm >= 0.9) { verdict = '🔥 Great load — book it'; cls = 'great'; }
  else if (ppm >= 0.5) { verdict = '👍 Decent — solid money'; cls = 'decent'; }
  else if (ppm >= 0.15) { verdict = '⚠️ Thin — negotiate up'; cls = 'thin'; }
  else { verdict = '🚫 Pass — you\'d barely cover costs'; cls = 'pass'; }

  $('#cl_verdict').innerHTML = `<span class="verdict ${cls}">${verdict}</span>`;
  $('#cl_results').innerHTML = `
    <div class="result-cell hl"><div class="r-l">Est. Profit</div><div class="r-v">${fmtMoney0(profit)}</div><div class="r-s">after all costs</div></div>
    <div class="result-cell"><div class="r-l">Profit / Mile</div><div class="r-v">$${fmtNum(ppm, 2)}</div><div class="r-s">all miles incl. deadhead</div></div>
    <div class="result-cell"><div class="r-l">Rate / Mile</div><div class="r-v">$${fmtNum(rpmAll, 2)}</div><div class="r-s">$${fmtNum(rpmLoaded, 2)} loaded only</div></div>
    <div class="result-cell"><div class="r-l">Fuel Cost</div><div class="r-v">${fmtMoney0(fuelCost)}</div><div class="r-s">${fmtNum(total / mpg, 1)} gal @ ${fmtMoney(diesel)}</div></div>
    <div class="result-cell"><div class="r-l">Operating Cost</div><div class="r-v">${fmtMoney0(otherCost)}</div><div class="r-s">$${fmtNum(otherCpm, 2)}/mi × ${fmtNum(total)} mi</div></div>
    <div class="result-cell"><div class="r-l">Fees</div><div class="r-v">${fmtMoney0(facFee + lbFee)}</div><div class="r-s">${facPct > 0 ? 'factoring ' + fmtMoney0(facFee) : 'no factoring'}</div></div>`;
}

function calcBERecalc() {
  const fixed = num($('#be_fixed').value);
  const varCpm = num($('#be_varcpm').value);
  const rpm = num($('#be_rpm').value);
  const target = num($('#be_target').value);
  const marginPerMile = rpm - varCpm;

  let beMiles = null, targetMiles = null;
  if (marginPerMile > 0) {
    beMiles = fixed / marginPerMile;
    targetMiles = (fixed + target) / marginPerMile;
  }

  $('#be_results').innerHTML = marginPerMile <= 0
    ? `<div class="result-cell" style="grid-column:span 2"><div class="r-l">Heads up</div><div class="r-v" style="color:var(--red);font-size:15px">Your rate per mile doesn't cover variable costs</div><div class="r-s">Raise rates or cut per-mile costs — more miles won't fix this.</div></div>`
    : `
    <div class="result-cell hl"><div class="r-l">Break-Even Miles</div><div class="r-v">${fmtNum(beMiles)}</div><div class="r-s">per month, ~${fmtNum(beMiles / 4.33)} / week</div></div>
    <div class="result-cell"><div class="r-l">Break-Even Revenue</div><div class="r-v">${fmtMoney0(beMiles * rpm)}</div><div class="r-s">per month</div></div>
    <div class="result-cell"><div class="r-l">Miles for ${fmtCompact(target)} Profit</div><div class="r-v">${fmtNum(targetMiles)}</div><div class="r-s">~${fmtNum(targetMiles / 4.33)} / week</div></div>
    <div class="result-cell"><div class="r-l">Margin / Mile</div><div class="r-v">$${fmtNum(marginPerMile, 2)}</div><div class="r-s">what each mile actually earns</div></div>`;
}
