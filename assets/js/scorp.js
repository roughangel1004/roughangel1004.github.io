/* S-Corp vs LLC (Sole Proprietor) Tax Savings Calculator 2026 — pure math + UI binding
 *
 * 2026 federal figures:
 *  - Federal brackets & standard deduction: IRS Rev. Proc. 2025-32
 *  - FICA / SE tax: 15.3% = 12.4% Social Security (6.2% each side) on the first $184,500 of wages (SSA 2026) + 2.9% Medicare (1.45% each side) above
 *  - Additional Medicare 0.9% over $200,000 single/HoH or $250,000 MFJ (wages only for the employee side; S-corp distributions are not wages)
 *  - QBI deduction 20%: 2026 threshold $201,750 single/HoH, $403,500 MFJ; W-2 wages paid to the owner are excluded from QBI
 *  - 2026 minimum QBI deduction $400 when QBI is at least $1,000 (OBBBA §70105 / Rev. Proc. 2025-32 §2.12)
 *  - FUTA 6.0% on first $7,000 with up to 5.4% state credit → 0.6% net (not modelled; small)
 *  - California: $800 minimum franchise tax + 1.5% franchise tax on net income (first-year minimum tax waived for new corporations)
 * This is an estimate for education, not tax advice. Reasonable compensation must reflect what you would pay someone else to do the work.
 */
(function () {
  'use strict';
  var SHC = (window.SHC = window.SHC || {});
  var R = SHC.round2;
  var fmt = SHC.fmt;

  var SC = {
    YEAR: 2026,
    SS_WAGE_BASE: 184500,
    SE_FACTOR: 0.9235,
    SS_RATE: 0.124,
    MEDICARE_RATE: 0.029,
    ADDL_RATE: 0.009,
    FED: {
      single: [[0, 0.10], [12400, 0.12], [50400, 0.22], [105700, 0.24], [201775, 0.32], [256225, 0.35], [640600, 0.37]],
      mfj: [[0, 0.10], [24800, 0.12], [100800, 0.22], [211400, 0.24], [403550, 0.32], [512450, 0.35], [768700, 0.37]],
      hoh: [[0, 0.10], [17700, 0.12], [67450, 0.22], [105700, 0.24], [201750, 0.32], [256200, 0.35], [640600, 0.37]]
    },
    STD: { single: 16100, mfj: 32200, hoh: 24150 },
    ADDL_THRESHOLD: { single: 200000, hoh: 200000, mfj: 250000 },
    QBI_THRESHOLD: { single: 201750, hoh: 201750, mfj: 403500 },
    QBI_MIN_DEDUCTION: 400,
    QBI_MIN_QBI: 1000,
    MAX_PROFIT: 5000000
  };

  function bracketTax(taxable, filing) {
    var br = SC.FED[filing] || SC.FED.single;
    var tax = 0;
    for (var i = 0; i < br.length; i++) {
      var lo = br[i][0], r = br[i][1];
      var hi = i + 1 < br.length ? br[i + 1][0] : Infinity;
      if (taxable > lo) tax += (Math.min(taxable, hi) - lo) * r;
    }
    return tax;
  }
  function stdDed(filing) { return SC.STD[filing] || SC.STD.single; }
  function addlThreshold(filing) { return SC.ADDL_THRESHOLD[filing] || SC.ADDL_THRESHOLD.single; }
  function qbiThreshold(filing) { return SC.QBI_THRESHOLD[filing] || SC.QBI_THRESHOLD.single; }

  function qbiDeduction(qbi, taxableBeforeQBI) {
    var limit = 0.2 * taxableBeforeQBI;
    var ded = Math.min(0.2 * qbi, limit);
    if (qbi >= SC.QBI_MIN_QBI) ded = Math.max(ded, Math.min(SC.QBI_MIN_DEDUCTION, qbi, limit));
    return R(Math.max(0, ded));
  }

  /* LLC / sole proprietor */
  SC.llcTax = function (profit, filing) {
    var seBase = profit * SC.SE_FACTOR;
    var ss = SC.SS_RATE * Math.min(seBase, SC.SS_WAGE_BASE);
    var med = SC.MEDICARE_RATE * seBase;
    var addl = SC.ADDL_RATE * Math.max(0, seBase - addlThreshold(filing));
    var seTax = R(ss + med + addl);
    var halfSE = R(seTax / 2);
    var qbi = R(Math.max(0, profit - halfSE));
    var agi = R(profit - halfSE);
    var taxableBefore = R(Math.max(0, agi - stdDed(filing)));
    var qbiDed = qbiDeduction(qbi, taxableBefore);
    var taxable = R(Math.max(0, taxableBefore - qbiDed));
    var fedTax = R(bracketTax(taxable, filing));
    return {
      seTax: seTax, ss: R(ss), med: R(med), addl: R(addl), halfSE: halfSE, agi: agi,
      qbi: qbi, qbiDed: qbiDed, taxableBefore: taxableBefore, taxable: taxable, fedTax: fedTax,
      totalTax: R(seTax + fedTax), qbiAbove: taxableBefore > qbiThreshold(filing)
    };
  };

  /* S corporation with W-2 salary paid to the owner */
  SC.scorpTax = function (profit, salary, filing) {
    var s = Math.min(Math.max(0, salary), profit);
    var employerSS = 0.062 * Math.min(s, SC.SS_WAGE_BASE);
    var employerMed = 0.0145 * s;
    var employerFICA = R(employerSS + employerMed);
    var employeeSS = employerSS;
    var employeeMed = employerMed;
    var addlMed = SC.ADDL_RATE * Math.max(0, s - addlThreshold(filing));
    var employeeFICA = R(employeeSS + employeeMed + addlMed);
    var ficaTotal = R(employerFICA + employeeFICA);
    var passThrough = R(Math.max(0, profit - s - employerFICA));
    var totalIncome = R(s + passThrough);
    var taxableBefore = R(Math.max(0, totalIncome - stdDed(filing)));
    var qbiDed = qbiDeduction(passThrough, taxableBefore);
    var taxable = R(Math.max(0, taxableBefore - qbiDed));
    var fedTax = R(bracketTax(taxable, filing));
    return {
      salary: s, employerFICA: employerFICA, employeeFICA: employeeFICA, ficaTotal: ficaTotal,
      passThrough: passThrough, qbi: passThrough, qbiDed: qbiDed, taxableBefore: taxableBefore,
      taxable: taxable, fedTax: fedTax, totalTax: R(ficaTotal + fedTax), qbiAbove: taxableBefore > qbiThreshold(filing)
    };
  };

  SC.calc = function (input) {
    var profit = SHC.toNumber(input.profit, NaN);
    var salary = SHC.toNumber(input.salary, NaN);
    var filing = input.filing || 'single';
    var adminCosts = SHC.toNumber(input.annualAdminCosts, 0);
    var stateFees = SHC.toNumber(input.stateFees, 0);
    var res = { ok: true, errors: [], warnings: [] };

    if (isNaN(profit) || profit <= 0) res.errors.push('Enter your business net profit before owner pay (must be above $0).');
    else if (profit > SC.MAX_PROFIT) res.errors.push('Profits above $5,000,000 are outside this calculator’s range.');
    if (isNaN(salary) || salary < 0) res.errors.push('Enter the reasonable W-2 salary you would pay yourself (must be $0 or more).');
    else if (isFinite(profit) && salary > profit) res.errors.push('W-2 salary cannot exceed the business net profit (' + fmt.usd(profit) + '). Lower the salary or check the profit.');
    if (isNaN(adminCosts) || adminCosts < 0) res.errors.push('Annual S-corp running costs cannot be negative.');
    else if (adminCosts > 100000) res.errors.push('Annual S-corp running costs above $100,000 are outside this calculator’s range.');
    if (isNaN(stateFees) || stateFees < 0) res.errors.push('State S-corp fees cannot be negative.');
    else if (stateFees > 500000) res.errors.push('State S-corp fees above $500,000 are outside this calculator’s range.');

    res.profit = isFinite(profit) ? profit : 0;
    res.salary = isFinite(salary) ? salary : 0;
    res.filing = filing;
    res.adminCosts = isFinite(adminCosts) ? adminCosts : 0;
    res.stateFees = isFinite(stateFees) ? stateFees : 0;
    if (res.errors.length) { res.ok = false; return res; }

    var llc = SC.llcTax(res.profit, filing);
    var corp = SC.scorpTax(res.profit, res.salary, filing);
    var extraCosts = R(res.adminCosts + res.stateFees);
    var llcTotal = R(llc.totalTax);
    var corpTotal = R(corp.totalTax + extraCosts);
    var savings = R(llcTotal - corpTotal);
    var payrollSavings = R(llc.seTax - corp.ficaTotal);
    var incomeTaxChange = R(corp.fedTax - llc.fedTax);
    var salaryRatio = res.profit > 0 ? res.salary / res.profit * 100 : 0;

    /* Break-even profit with this salary and cost level: always search (in $1,000 steps, at or
       above the salary) for the lowest profit where the S-corp total cost beats the LLC tax. */
    var breakEven = null;
    for (var p = Math.max(20000, Math.ceil(Math.max(res.salary, 20000) / 1000) * 1000); p <= 1000000; p += 1000) {
      var l2 = SC.llcTax(p, filing);
      var c2 = SC.scorpTax(p, Math.min(res.salary, p), filing);
      if (l2.totalTax - (c2.totalTax + extraCosts) > 0) { breakEven = p; break; }
    }

    res.llc = llc;
    res.corp = corp;
    res.extraCosts = extraCosts;
    res.llcTotal = llcTotal;
    res.corpTotal = corpTotal;
    res.savings = savings;
    res.payrollSavings = payrollSavings;
    res.incomeTaxChange = incomeTaxChange;
    res.salaryRatio = salaryRatio;
    res.breakEven = breakEven;
    res.effectiveRateLLC = llcTotal / res.profit * 100;
    res.effectiveRateSCorp = corpTotal / res.profit * 100;

    if (res.salaryRatio < 30 && res.salary > 0) {
      res.warnings.push('Your salary is only ' + fmt.num(res.salaryRatio, 0) + '% of profit. The IRS requires <strong>reasonable compensation</strong> — what you would pay someone else to do the same work. A salary set too low to save payroll tax is the #1 audit trigger for S-corps, and the IRS can reclassify distributions as wages plus penalties.');
    }
    if (res.salary < 40000 && res.profit > 100000) {
      res.warnings.push('A $' + fmt.int(res.salary) + ' salary on $' + fmt.int(res.profit) + ' of profit is hard to defend as reasonable compensation for a business this profitable. Raise the salary (often 40%–60% of profit for service businesses) before relying on the S-corp saving.');
    }
    if (savings < 0) {
      res.warnings.push('At this profit level the S-corporation costs <strong>' + fmt.usd(Math.abs(savings), 0) + ' more per year</strong> than an LLC, after ' + fmt.usd(extraCosts, 0) + ' of running costs and the lost QBI deduction.' + (breakEven ? ' With this salary, the S-corp breaks even at about ' + fmt.usd(breakEven, 0) + ' of profit.' : ''));
    }
    if (res.profit < 60000 && savings >= 0) {
      res.warnings.push('Below roughly $50,000–$60,000 of profit, the payroll-tax saving is usually eaten by accounting and payroll costs. Treat a close call as a reason to wait until profit is steadier.');
    }
    if (llc.qbiAbove || corp.qbiAbove) {
      res.warnings.push('Taxable income is above the 2026 QBI threshold ($201,750 single/HoH, $403,500 MFJ). The 20% QBI deduction shown is an upper limit — above the threshold it can be limited by W-2 wages or the SSTB rules. A high S-corp salary also lowers QBI, which is already reflected in the comparison.');
    }
    if (res.stateFees === 0) {
      res.warnings.push('Did you count state fees? California S-corps pay an <strong>$800 minimum franchise tax</strong> each year (waived for the first year for new corporations) plus 1.5% of net income above $800; some states and cities add more. Enter them under ‘Advanced’ so the comparison is fair.');
    }
    if (res.profit > 150000 && res.salary > 0 && res.salary < SC.SS_WAGE_BASE) {
      res.warnings.push('Distributions above your salary are not subject to payroll tax, but at higher income the 3.8% net investment income tax and additional Medicare tax can apply — ask a CPA to model your full return.');
    }
    return res;
  };

  /* ---------- UI ---------- */
  function init() {
    var root = document.getElementById('sc-tool');
    if (!root) return;
    var $ = function (id) { return document.getElementById(id); };
    var els = {
      profit: $('sc-profit'), salary: $('sc-salary'), filing: $('sc-filing'),
      admin: $('sc-admin'), stateFees: $('sc-state-fees'),
      alerts: $('sc-out-alerts'), hero: $('sc-out-hero'), stats: $('sc-out-stats'),
      breakdown: $('sc-out-breakdown'), compare: $('sc-out-compare')
    };
    function readInput() {
      return {
        profit: els.profit.value, salary: els.salary.value, filing: els.filing.value,
        annualAdminCosts: els.admin.value, stateFees: els.stateFees.value
      };
    }
    function row(k, v, cls, small, extraClass) {
      return '<li' + (extraClass ? ' class="' + extraClass + '"' : '') + '><span class="k">' + k + (small ? '<small>' + small + '</small>' : '') + '</span><span class="v ' + (cls || '') + '">' + v + '</span></li>';
    }
    function stat(k, v, s, accent) {
      return '<div class="stat' + (accent ? ' accent' : '') + '"><p class="k">' + k + '</p><p class="v">' + v + '</p>' + (s ? '<p class="s">' + s + '</p>' : '') + '</div>';
    }
    function callout(type, html) {
      var icons = {
        error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>',
        warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
        info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>'
      };
      return '<div class="callout ' + type + '">' + icons[type] + '<p>' + html + '</p></div>';
    }

    function render(res) {
      var alerts = '';
      res.errors.forEach(function (e) { alerts += callout('error', e); });
      res.warnings.forEach(function (w) { alerts += callout('warn', w); });
      els.alerts.innerHTML = alerts;

      if (!res.ok) {
        els.hero.innerHTML = '<p class="result-label">Estimated S-corp saving</p><p class="result-value">—</p><p class="result-sub">Fix the inputs above to compare an LLC with an S-corporation.</p>';
        els.stats.innerHTML = ''; els.breakdown.innerHTML = ''; els.compare.innerHTML = '';
        return;
      }

      var better = res.savings > 0;
      els.hero.innerHTML =
        '<p class="result-label">' + (better ? 'Estimated annual S-corp tax saving' : 'S-corp costs extra at this profit level') + '</p>' +
        '<p class="result-value">' + (better ? '' : '−') + fmt.usd(Math.abs(res.savings), 0) + '<span class="unit">/yr</span></p>' +
        '<p class="result-sub">LLC / sole proprietor total: <strong>' + fmt.usd(res.llcTotal, 0) + '</strong> · S-corp total: <strong>' + fmt.usd(res.corpTotal, 0) + '</strong><br>' +
        'Payroll tax saved ' + fmt.usd(res.payrollSavings, 0) + ' − extra federal income tax ' + fmt.usd(res.incomeTaxChange, 0) + ' − running costs ' + fmt.usd(res.extraCosts, 0) + (better && res.breakEven ? '<br>Break-even with this salary: about <strong>' + fmt.usd(res.breakEven, 0) + '</strong> of profit' : '') + '</p>';

      var b = '';
      b += row('Business net profit (before owner pay)', fmt.usd(res.profit));
      b += row('LLC: self-employment tax', fmt.usd(res.llc.seTax), '', '15.3% on 92.35% of profit · SS ' + fmt.usd(res.llc.ss) + ' + Medicare ' + fmt.usd(res.llc.med) + (res.llc.addl > 0 ? ' + 0.9% ' + fmt.usd(res.llc.addl) : ''));
      b += row('LLC: half SE tax deduction', '− ' + fmt.usd(res.llc.halfSE), 'minus');
      b += row('LLC: QBI deduction (20%)', '− ' + fmt.usd(res.llc.qbiDed), 'minus', '20% of ' + fmt.usd(res.llc.qbi));
      b += row('LLC: federal income tax', fmt.usd(res.llc.fedTax), '', 'taxable income ' + fmt.usd(res.llc.taxable));
      b += row('LLC total tax', fmt.usd(res.llcTotal), '', fmt.num(res.effectiveRateLLC, 1) + '% of profit', 'total');
      b += row('S-corp: W-2 salary', fmt.usd(res.corp.salary), '', fmt.num(res.salaryRatio, 1) + '% of profit — must be reasonable compensation');
      b += row('S-corp: employer FICA', fmt.usd(res.corp.employerFICA), '', '6.2% Social Security + 1.45% Medicare');
      b += row('S-corp: employee FICA', fmt.usd(res.corp.employeeFICA), '', 'withheld from your paycheck');
      b += row('S-corp: pass-through income', fmt.usd(res.corp.passThrough), '', 'profit − salary − employer FICA');
      b += row('S-corp: QBI deduction (20%)', '− ' + fmt.usd(res.corp.qbiDed), 'minus', 'W-2 salary is not QBI');
      b += row('S-corp: federal income tax', fmt.usd(res.corp.fedTax), '', 'taxable income ' + fmt.usd(res.corp.taxable));
      b += row('S-corp: running costs', '− ' + fmt.usd(res.extraCosts, 0), 'minus', 'payroll + tax prep + state fees');
      b += row('S-corp total cost', fmt.usd(res.corpTotal), '', fmt.num(res.effectiveRateSCorp, 1) + '% of profit', 'total');
      b += row(better ? 'S-corp saves' : 'S-corp costs extra', (better ? '+' : '−') + fmt.usd(Math.abs(res.savings), 0) + '/yr', '', '', 'total');
      els.breakdown.innerHTML = b;

      var s = '';
      s += stat('LLC total tax', fmt.usd(res.llcTotal, 0), fmt.num(res.effectiveRateLLC, 1) + '% of profit', true);
      s += stat('S-corp total cost', fmt.usd(res.corpTotal, 0), fmt.num(res.effectiveRateSCorp, 1) + '% of profit');
      s += stat('Payroll tax saved', fmt.usd(res.payrollSavings, 0), fmt.usd(res.llc.seTax, 0) + ' SE → ' + fmt.usd(res.corp.ficaTotal, 0) + ' FICA');
      s += stat('Extra income tax', fmt.usd(res.incomeTaxChange, 0), 'less QBI deduction on salary');
      s += stat('Running costs', fmt.usd(res.extraCosts, 0), 'payroll + tax prep + state fees');
      s += stat('Break-even profit', res.breakEven ? fmt.usd(res.breakEven, 0) : 'over $1M', 'with this salary & cost level');
      els.stats.innerHTML = s;

      var t = '<div class="panel-title" style="margin-top:22px"><h3>Side-by-side comparison</h3></div>' +
        '<div style="overflow-x:auto"><table><thead><tr><th>2026 federal estimate</th><th class="num">LLC / sole prop</th><th class="num">S-corp</th><th class="num">Difference</th></tr></thead><tbody>' +
        '<tr><td>Payroll tax (SE tax vs FICA)</td><td class="num">' + fmt.usd(res.llc.seTax, 0) + '</td><td class="num">' + fmt.usd(res.corp.ficaTotal, 0) + '</td><td class="num">' + (res.payrollSavings >= 0 ? '−' : '+') + fmt.usd(Math.abs(res.payrollSavings), 0) + '</td></tr>' +
        '<tr><td>QBI deduction</td><td class="num">' + fmt.usd(res.llc.qbiDed, 0) + '</td><td class="num">' + fmt.usd(res.corp.qbiDed, 0) + '</td><td class="num">' + fmt.usd(res.corp.qbiDed - res.llc.qbiDed, 0) + '</td></tr>' +
        '<tr><td>Federal income tax</td><td class="num">' + fmt.usd(res.llc.fedTax, 0) + '</td><td class="num">' + fmt.usd(res.corp.fedTax, 0) + '</td><td class="num">+' + fmt.usd(res.incomeTaxChange, 0) + '</td></tr>' +
        '<tr><td>Running costs (annual)</td><td class="num">$0</td><td class="num">' + fmt.usd(res.extraCosts, 0) + '</td><td class="num">+' + fmt.usd(res.extraCosts, 0) + '</td></tr>' +
        '<tr><td><strong>Total annual cost</strong></td><td class="num"><strong>' + fmt.usd(res.llcTotal, 0) + '</strong></td><td class="num"><strong>' + fmt.usd(res.corpTotal, 0) + '</strong></td><td class="num"><strong>' + (res.savings >= 0 ? '−' : '+') + fmt.usd(Math.abs(res.savings), 0) + '</strong></td></tr>' +
        '</tbody></table></div>';
      els.compare.innerHTML = t;
    }

    function update() {
      var res = SC.calc(readInput());
      render(res);
      window.__lastScorpResult = res;
    }

    root.addEventListener('input', update);
    root.addEventListener('change', update);
    var reset = document.getElementById('sc-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        els.profit.value = '120000'; els.salary.value = '60000'; els.filing.value = 'single';
        els.admin.value = '1500'; els.stateFees.value = '0';
        update();
      });
    }
    update();
  }

  SHC.SCORP = SC;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
