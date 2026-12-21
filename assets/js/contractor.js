/* Contractor vs W-2 True Hourly Rate Calculator 2026 — pure math + UI binding
 *
 * 2026 figures:
 *  - Employee FICA 7.65% (6.2% Social Security up to the $184,500 wage base + 1.45% Medicare); employer matches it
 *  - Self-employed pay 15.3% (12.4% Social Security on 92.35% of net profit up to $184,500 + 2.9% Medicare)
 *  - Additional Medicare 0.9% over $200,000 (single/HoH) or $250,000 (MFJ)
 *  - Wage base $184,500: SSA 2026 COLA fact sheet; rates: IRS Pub 15 (2026), Schedule SE
 * The calculator solves for the 1099 revenue that leaves you with the same after-FICA cash as the W-2 salary,
 * funds your own health insurance, retirement and other benefits, and covers business overhead and unpaid time.
 */
(function () {
  'use strict';
  var SHC = (window.SHC = window.SHC || {});
  var R = SHC.round2;
  var fmt = SHC.fmt;

  var CV = {
    YEAR: 2026,
    SS_WAGE_BASE: 184500,
    SE_FACTOR: 0.9235,
    SS_EMP: 0.062,
    MED_EMP: 0.0145,
    SS_SE: 0.124,
    MED_SE: 0.029,
    ADDL_RATE: 0.009,
    ADDL_THRESHOLD: { single: 200000, hoh: 200000, mfj: 250000 },
    WEEKS: 52
  };

  function addlThreshold(filing) { return CV.ADDL_THRESHOLD[filing] || CV.ADDL_THRESHOLD.single; }

  CV.employeeFica = function (salary, filing) {
    var s = Math.max(0, salary);
    var ss = CV.SS_EMP * Math.min(s, CV.SS_WAGE_BASE);
    var med = CV.MED_EMP * s;
    var addl = CV.ADDL_RATE * Math.max(0, s - addlThreshold(filing));
    return { ss: R(ss), med: R(med), addl: R(addl), total: R(ss + med + addl) };
  };

  CV.employerFica = function (salary) {
    var s = Math.max(0, salary);
    var ss = CV.SS_EMP * Math.min(s, CV.SS_WAGE_BASE);
    var med = CV.MED_EMP * s;
    return { ss: R(ss), med: R(med), total: R(ss + med) };
  };

  CV.seTax = function (profit, filing) {
    var p = Math.max(0, profit);
    if (p < 400) return 0;
    var base = p * CV.SE_FACTOR;
    var ss = CV.SS_SE * Math.min(base, CV.SS_WAGE_BASE);
    var med = CV.MED_SE * base;
    var addl = CV.ADDL_RATE * Math.max(0, base - addlThreshold(filing));
    return R(ss + med + addl);
  };

  /* Solve P - seTax(P) = target via bisection */
  function solveNetProfit(target, filing) {
    var lo = 0, hi = Math.max(1000, target * 3 + 100000);
    for (var i = 0; i < 90; i++) {
      var mid = (lo + hi) / 2;
      if (mid - CV.seTax(mid, filing) < target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /* Solve S - employeeFica(S) = target */
  function solveW2Salary(target, filing) {
    var lo = 0, hi = Math.max(1000, target * 2 + 100000);
    for (var i = 0; i < 90; i++) {
      var mid = (lo + hi) / 2;
      if (mid - CV.employeeFica(mid, filing).total < target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  CV.calc = function (input) {
    var salary = SHC.toNumber(input.salary, NaN);
    var health = SHC.toNumber(input.health, 0);
    var matchPct = SHC.toNumber(input.matchPct, 0);
    var other = SHC.toNumber(input.otherBenefits, 0);
    var hours = SHC.toNumber(input.hoursPerWeek, NaN);
    var ptoDays = SHC.toNumber(input.ptoDays, 0);
    var holidays = SHC.toNumber(input.holidays, 0);
    var unpaidWeeks = SHC.toNumber(input.unpaidWeeks, 0);
    var billablePct = SHC.toNumber(input.billablePct, NaN);
    var overheadPct = SHC.toNumber(input.overheadPct, 0);
    var yourRateIn = input.yourRate === '' || input.yourRate === null || input.yourRate === undefined ? null : SHC.toNumber(input.yourRate, NaN);
    var filing = input.filing || 'single';
    var res = { ok: true, errors: [], warnings: [] };

    if (isNaN(salary) || salary < 0) res.errors.push('Enter the W-2 salary you are comparing with (must be $0 or more).');
    else if (salary > 2000000) res.errors.push('Salaries above $2,000,000 are outside this calculator’s range.');
    if (isNaN(health) || health < 0) res.errors.push('Health insurance value cannot be negative.');
    if (isNaN(matchPct) || matchPct < 0 || matchPct > 25) res.errors.push('401(k) match must be between 0% and 25% of salary.');
    if (isNaN(other) || other < 0) res.errors.push('Other benefits cannot be negative.');
    if (isNaN(hours) || hours < 1 || hours > 80) res.errors.push('Enter work hours per week between 1 and 80.');
    if (isNaN(ptoDays) || ptoDays < 0 || ptoDays > 100) res.errors.push('Paid time off must be between 0 and 100 days.');
    if (isNaN(holidays) || holidays < 0 || holidays > 60) res.errors.push('Paid holidays must be between 0 and 60 days.');
    if (isNaN(unpaidWeeks) || unpaidWeeks < 0 || unpaidWeeks > 30) res.errors.push('Unpaid weeks off must be between 0 and 30.');
    if (isNaN(billablePct) || billablePct < 10 || billablePct > 100) res.errors.push('Billable time must be between 10% and 100% of working hours.');
    if (isNaN(overheadPct) || overheadPct < 0 || overheadPct > 50) res.errors.push('Business overhead must be between 0% and 50% of revenue.');
    if (yourRateIn !== null && (isNaN(yourRateIn) || yourRateIn < 0 || yourRateIn > 5000)) res.errors.push('Your 1099 hourly rate must be between $0 and $5,000 — or leave it blank.');
    if (isFinite(hours) && (ptoDays + holidays) / 5 >= CV.WEEKS) res.errors.push('Paid time off and holidays cannot add up to a full year.');
    if (isFinite(unpaidWeeks) && unpaidWeeks >= CV.WEEKS) res.errors.push('Unpaid weeks off must be less than 52.');

    res.salary = isFinite(salary) ? salary : 0;
    res.health = isFinite(health) ? health : 0;
    res.matchPct = isFinite(matchPct) ? matchPct : 0;
    res.otherBenefits = isFinite(other) ? other : 0;
    res.hoursPerWeek = isFinite(hours) ? hours : 40;
    res.ptoDays = isFinite(ptoDays) ? ptoDays : 0;
    res.holidays = isFinite(holidays) ? holidays : 0;
    res.unpaidWeeks = isFinite(unpaidWeeks) ? unpaidWeeks : 0;
    res.billablePct = isFinite(billablePct) ? billablePct : 80;
    res.overheadPct = isFinite(overheadPct) ? overheadPct : 0;
    res.yourRate = yourRateIn;
    res.filing = filing;
    if (res.errors.length) { res.ok = false; return res; }

    var eFica = CV.employeeFica(res.salary, filing);
    var erFica = CV.employerFica(res.salary);
    var matchAmt = R(res.salary * res.matchPct / 100);
    var packageValue = R(res.salary + erFica.total + res.health + matchAmt + res.otherBenefits);
    var paidDaysOff = res.ptoDays + res.holidays;
    var w2Weeks = CV.WEEKS - paidDaysOff / 5;
    var w2Hours = res.hoursPerWeek * w2Weeks;
    var w2Hourly = w2Hours > 0 ? packageValue / w2Hours : 0;

    /* Contractor side */
    var targetCash = R(res.salary - eFica.total);
    var netProfitNeeded = solveNetProfit(targetCash, filing);
    var seTax = CV.seTax(netProfitNeeded, filing);
    var selfBenefits = R(res.health + matchAmt + res.otherBenefits);
    var overheadR = res.overheadPct / 100;
    var requiredRevenue = (netProfitNeeded + selfBenefits) / (1 - overheadR);
    var overheadDollars = R(requiredRevenue * overheadR);
    var contractorWeeks = CV.WEEKS - res.unpaidWeeks;
    var billableHours = contractorWeeks * res.hoursPerWeek * (res.billablePct / 100);
    var requiredRate = billableHours > 0 ? requiredRevenue / billableHours : 0;
    var ratePremium = requiredRate - w2Hourly;
    var premiumPct = w2Hourly > 0 ? ratePremium / w2Hourly * 100 : 0;
    var w2PaidHourly = res.salary / w2Hours;
    var w2TakeHomeHourly = targetCash / w2Hours;

    res.employeeFica = eFica.total;
    res.employeeFicaSS = eFica.ss; res.employeeFicaMed = eFica.med; res.employeeFicaAddl = eFica.addl;
    res.employerFica = erFica.total;
    res.matchAmt = matchAmt;
    res.packageValue = packageValue;
    res.w2Hours = w2Hours;
    res.w2Hourly = w2Hourly;
    res.w2PaidHourly = w2PaidHourly;
    res.w2TakeHomeHourly = w2TakeHomeHourly;
    res.targetCash = targetCash;
    res.netProfitNeeded = R(netProfitNeeded);
    res.seTax = seTax;
    res.selfBenefits = selfBenefits;
    res.overheadDollars = overheadDollars;
    res.requiredRevenue = R(requiredRevenue);
    res.contractorWeeks = contractorWeeks;
    res.billableHours = billableHours;
    res.requiredRate = R(requiredRate);
    res.ratePremium = R(ratePremium);
    res.premiumPct = premiumPct;

    if (res.yourRate !== null && res.yourRate > 0) {
      var revenue = res.yourRate * billableHours;
      var profitAt = revenue * (1 - overheadR) - selfBenefits;
      if (profitAt > 0) {
        var seAt = CV.seTax(profitAt, filing);
        var cashAt = profitAt - seAt;
        var equivSalary = solveW2Salary(cashAt, filing);
        res.yourRevenue = R(revenue);
        res.yourProfit = R(profitAt);
        res.yourSeTax = seAt;
        res.yourCash = R(cashAt);
        res.equivalentSalary = R(equivSalary);
        res.salaryDiff = R(equivSalary - res.salary);
      } else {
        res.yourRevenue = R(revenue);
        res.yourProfit = R(profitAt);
        res.yourSeTax = 0;
        res.yourCash = R(profitAt);
        res.equivalentSalary = 0;
        res.salaryDiff = R(-res.salary);
        res.warnings.push('At $' + fmt.num(res.yourRate, 2) + '/hr, revenue of ' + fmt.usd(revenue, 0) + ' does not cover your self-funded benefits and overhead — this rate is below the W-2 equivalent.');
      }
    } else {
      res.yourRevenue = null; res.equivalentSalary = null; res.salaryDiff = null;
    }

    if (res.overheadPct === 0) {
      res.warnings.push('You set business overhead to 0%. Real freelancers spend 5%–15% of revenue on software, equipment, accounting, insurance and marketing — enter your estimate under ‘Advanced’.');
    }
    if (res.billablePct === 100) {
      res.warnings.push('100% billable time assumes every working hour is invoiced. Marketing, invoicing, admin and learning are unpaid — most independent contractors bill 70%–85% of their hours.');
    }
    if (res.unpaidWeeks === 0) {
      res.warnings.push('You entered 0 unpaid weeks off. Independent contractors are not paid for vacation, sick days or public holidays — count at least 3–5 weeks.');
    }
    if (res.salary > CV.SS_WAGE_BASE) {
      res.warnings.push('Salaries above the $184,500 Social Security wage base: the 6.2% Social Security part stops at the cap, so the extra payroll cost of a higher salary is only the 1.45% Medicare part.');
    }
    if (res.premiumPct > 60) {
      res.warnings.push('A ' + fmt.num(res.premiumPct, 0) + '% premium is high — check that your billable-hours percentage and unpaid weeks are realistic, not overly conservative.');
    }
    if (res.yourRate !== null && res.yourRate > 0 && res.equivalentSalary !== null) {
      if (res.salaryDiff < 0) res.warnings.push('At $' + fmt.num(res.yourRate, 2) + '/hr your 1099 income equals about ' + fmt.usd(res.equivalentSalary, 0) + ' of W-2 salary — ' + fmt.usd(Math.abs(res.salaryDiff), 0) + ' less than the ' + fmt.usd(res.salary, 0) + ' W-2 offer. Raise your rate to at least ' + fmt.usd(res.requiredRate, 2) + '/hr or negotiate benefits.');
      else res.warnings.push('At $' + fmt.num(res.yourRate, 2) + '/hr your 1099 income equals about ' + fmt.usd(res.equivalentSalary, 0) + ' of W-2 salary — ' + fmt.usd(res.salaryDiff, 0) + ' more than the ' + fmt.usd(res.salary, 0) + ' W-2 offer.');
    }
    return res;
  };

  /* ---------- UI ---------- */
  function init() {
    var root = document.getElementById('cv-tool');
    if (!root) return;
    var $ = function (id) { return document.getElementById(id); };
    var els = {
      salary: $('cv-salary'), health: $('cv-health'), match: $('cv-match'), other: $('cv-other'),
      hours: $('cv-hours'), pto: $('cv-pto'), holidays: $('cv-holidays'), unpaid: $('cv-unpaid-weeks'),
      billable: $('cv-billable'), overhead: $('cv-overhead'), rate: $('cv-rate'), filing: $('cv-filing'),
      alerts: $('cv-out-alerts'), hero: $('cv-out-hero'), stats: $('cv-out-stats'),
      breakdown: $('cv-out-breakdown'), compare: $('cv-out-compare')
    };
    function readInput() {
      return {
        salary: els.salary.value, health: els.health.value, matchPct: els.match.value, otherBenefits: els.other.value,
        hoursPerWeek: els.hours.value, ptoDays: els.pto.value, holidays: els.holidays.value,
        unpaidWeeks: els.unpaid.value, billablePct: els.billable.value, overheadPct: els.overhead.value,
        yourRate: els.rate.value, filing: els.filing.value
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
        els.hero.innerHTML = '<p class="result-label">1099 hourly rate to match this W-2</p><p class="result-value">—</p><p class="result-sub">Fix the inputs above to see the contractor rate you need.</p>';
        els.stats.innerHTML = ''; els.breakdown.innerHTML = ''; els.compare.innerHTML = '';
        return;
      }

      els.hero.innerHTML =
        '<p class="result-label">1099 hourly rate that matches this W-2 package</p>' +
        '<p class="result-value">' + fmt.usd(res.requiredRate, 2) + '<span class="unit">/hr</span></p>' +
        '<p class="result-sub">Bill <strong>' + fmt.usd(res.requiredRate, 2) + '/hr</strong> × ' + fmt.int(res.billableHours) + ' billable hours = <strong>' + fmt.usd(res.requiredRevenue, 0) + '</strong> of 1099 revenue.<br>' +
        'The W-2 job is worth <strong>' + fmt.usd(res.w2Hourly, 2) + '/hr</strong> of total compensation over ' + fmt.int(res.w2Hours) + ' worked hours — the 1099 rate carries a <strong>' + fmt.num(res.premiumPct, 0) + '% premium</strong> (' + fmt.usd(res.ratePremium, 2) + '/hr).</p>';

      var b = '';
      b += row('W-2 salary', fmt.usd(res.salary, 0), '', fmt.usd(res.w2PaidHourly, 2) + ' per worked hour');
      b += row('Employer FICA (6.2% + 1.45%)', '+ ' + fmt.usd(res.employerFica, 0), '', '6.2% up to the $184,500 Social Security wage base');
      b += row('Employer health insurance', '+ ' + fmt.usd(res.health, 0));
      b += row('401(k) match (' + fmt.num(res.matchPct, 1) + '%)', '+ ' + fmt.usd(res.matchAmt, 0));
      b += row('Other benefits', '+ ' + fmt.usd(res.otherBenefits, 0));
      b += row('Total W-2 package value', fmt.usd(res.packageValue, 0), '', fmt.int(res.w2Hours) + ' hours worked (after ' + fmt.int(res.ptoDays + res.holidays) + ' paid days off)', 'total');
      b += row('Your take-home after employee FICA', fmt.usd(res.targetCash, 0), '', 'the cash a contractor must replace');
      b += row('1099 net profit needed before SE tax', fmt.usd(res.netProfitNeeded, 0), '', 'profit − ' + fmt.usd(res.seTax, 0) + ' SE tax = ' + fmt.usd(res.targetCash, 0));
      b += row('Self-funded health, retirement, benefits', '+ ' + fmt.usd(res.selfBenefits, 0), '', 'what the employer used to pay');
      b += row('Business overhead (' + fmt.num(res.overheadPct, 0) + '%)', '+ ' + fmt.usd(res.overheadDollars, 0), '', 'software, equipment, accounting, insurance, marketing');
      b += row('1099 revenue required', fmt.usd(res.requiredRevenue, 0), '', 'billable hours: ' + fmt.int(res.billableHours) + ' (' + fmt.num(res.contractorWeeks, 0) + ' weeks × ' + fmt.num(res.hoursPerWeek, 0) + ' hr × ' + fmt.num(res.billablePct, 0) + '%)', 'total');
      b += row('Required 1099 hourly rate', fmt.usd(res.requiredRate, 2) + '/hr', '', 'vs. W-2 effective ' + fmt.usd(res.w2Hourly, 2) + '/hr', 'total');
      els.breakdown.innerHTML = b;

      var s = '';
      s += stat('Required 1099 rate', fmt.usd(res.requiredRate, 2) + '/hr', 'to match the W-2 package', true);
      s += stat('W-2 effective hourly', fmt.usd(res.w2Hourly, 2) + '/hr', 'package ÷ ' + fmt.int(res.w2Hours) + ' worked hours');
      s += stat('Billable hours per year', fmt.int(res.billableHours), fmt.num(res.contractorWeeks, 0) + ' weeks × ' + fmt.num(res.hoursPerWeek, 0) + ' hr × ' + fmt.num(res.billablePct, 0) + '%');
      s += stat('Revenue needed', fmt.usd(res.requiredRevenue, 0), 'covers profit + benefits + overhead');
      s += stat('1099 premium', fmt.num(res.premiumPct, 0) + '%', fmt.usd(res.ratePremium, 2) + '/hr more than the W-2 rate');
      if (res.equivalentSalary !== null) {
        s += stat('Your $' + fmt.num(res.yourRate, 2) + '/hr rate equals', fmt.usd(res.equivalentSalary, 0), 'W-2 salary equivalent');
      } else {
        s += stat('Self-employment tax', fmt.usd(res.seTax, 0), '15.3% on 92.35% of ' + fmt.usd(res.netProfitNeeded, 0));
      }
      els.stats.innerHTML = s;

      var c = '';
      c += callout('info', '<strong>Why the 1099 rate is higher:</strong> you pay both halves of Social Security and Medicare (' + fmt.usd(res.seTax, 0) + ' on ' + fmt.usd(res.netProfitNeeded, 0) + ' of profit vs. ' + fmt.usd(res.employeeFica, 0) + ' withheld from the W-2 salary), you fund ' + fmt.usd(res.selfBenefits, 0) + ' of health insurance, retirement and benefits yourself, you get ' + fmt.num(res.unpaidWeeks, 0) + ' unpaid weeks a year, and only ' + fmt.num(res.billablePct, 0) + '% of your working hours are billable.');
      if (res.equivalentSalary !== null) {
        var diffTxt = res.salaryDiff >= 0 ? fmt.usd(res.salaryDiff, 0) + ' more than' : fmt.usd(Math.abs(res.salaryDiff), 0) + ' less than';
        c += callout(res.salaryDiff >= 0 ? 'info' : 'warn', '<strong>Your rate check:</strong> $' + fmt.num(res.yourRate, 2) + '/hr × ' + fmt.int(res.billableHours) + ' billable hours = ' + fmt.usd(res.yourRevenue, 0) + ' of revenue, about ' + fmt.usd(res.yourCash, 0) + ' after SE tax and benefits. That is equivalent to a W-2 salary of <strong>' + fmt.usd(res.equivalentSalary, 0) + '</strong> — ' + diffTxt + ' the ' + fmt.usd(res.salary, 0) + ' W-2 offer.');
      } else {
        c += callout('info', '<strong>Quick shortcut:</strong> as a rule of thumb, a 1099 rate needs to be roughly 25%–40% higher than the W-2 hourly rate to match the same total package. Enter your own 1099 rate under ‘Advanced’ to see the W-2 salary it equals.');
      }
      els.compare.innerHTML = c;
    }

    function update() {
      var res = CV.calc(readInput());
      render(res);
      window.__lastContractorResult = res;
    }

    root.addEventListener('input', update);
    root.addEventListener('change', update);
    var reset = document.getElementById('cv-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        els.salary.value = '100000'; els.health.value = '7000'; els.match.value = '4'; els.other.value = '1000';
        els.hours.value = '40'; els.pto.value = '15'; els.holidays.value = '10'; els.unpaid.value = '4';
        els.billable.value = '80'; els.overhead.value = '10'; els.rate.value = ''; els.filing.value = 'single';
        update();
      });
    }
    update();
  }

  SHC.CONTRACTOR = CV;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
