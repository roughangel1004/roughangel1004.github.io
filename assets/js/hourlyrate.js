/* Freelance Hourly Rate & Project Pricing Calculator — pure math + UI binding
 * Formula (all figures annual unless noted):
 *   Gross profit needed = Target take-home pay ÷ (1 − tax rate)
 *   Revenue to bill     = Gross profit needed + business expenses
 *   Billable hours      = billable hours per week × weeks worked per year
 *   Hourly rate         = Revenue to bill ÷ billable hours
 *   Day rate (8 h)      = Hourly rate × 8
 *   Project quote       = Hourly rate × project hours × (1 + scope cushion %)
 * The tax rate is a single effective rate on profit (federal + state + self-employment tax combined).
 */
(function () {
  'use strict';
  var SHC = (window.SHC = window.SHC || {});
  var R = SHC.round2;
  var fmt = SHC.fmt;

  var HR = {};

  HR.calc = function (input) {
    var target = SHC.toNumber(input.target);
    var taxPct = SHC.toNumber(input.taxPct, NaN);
    var expenses = SHC.toNumber(input.expenses, 0);
    var hoursWeek = SHC.toNumber(input.hoursWeek);
    var weeksYear = SHC.toNumber(input.weeksYear);
    var cushionPct = SHC.toNumber(input.cushionPct, 0);
    var projectHours = SHC.toNumber(input.projectHours, 0);
    var currentRate = (input.currentRate === '' || input.currentRate === null || input.currentRate === undefined)
      ? null : SHC.toNumber(input.currentRate, NaN);
    if (currentRate !== null && (!isFinite(currentRate) || currentRate <= 0)) currentRate = null;

    var res = {
      ok: true, errors: [], warnings: [],
      target: target, taxPct: taxPct, expenses: expenses, hoursWeek: hoursWeek, weeksYear: weeksYear,
      cushionPct: cushionPct, projectHours: projectHours, currentRate: currentRate
    };

    if (!isFinite(target) || target <= 0) res.errors.push('Enter a target annual take-home pay above $0.');
    if (!isFinite(taxPct) || taxPct < 0 || taxPct >= 100) res.errors.push('Enter an effective tax rate between 0% and 99%.');
    if (!isFinite(expenses) || expenses < 0) res.errors.push('Business expenses cannot be negative.');
    if (!isFinite(hoursWeek) || hoursWeek <= 0 || hoursWeek > 168) res.errors.push('Enter billable hours per week between 1 and 168.');
    if (!isFinite(weeksYear) || weeksYear <= 0 || weeksYear > 52) res.errors.push('Enter weeks worked per year between 1 and 52.');
    if (!isFinite(cushionPct) || cushionPct < 0 || cushionPct > 200) res.errors.push('Scope cushion must be between 0% and 200%.');
    if (!isFinite(projectHours) || projectHours < 0) res.errors.push('Project hours cannot be negative.');

    if (res.errors.length) {
      res.ok = false;
      return res;
    }

    var tax = taxPct / 100;
    res.grossProfit = target / (1 - tax);
    res.taxAmount = res.grossProfit - target;
    res.revenue = res.grossProfit + expenses;
    res.annualHours = hoursWeek * weeksYear;
    res.hourly = res.revenue / res.annualHours;
    res.dayRate = res.hourly * 8;
    res.halfDayRate = res.hourly * 4;
    res.weekRevenue = res.hourly * hoursWeek;
    res.monthRevenue = res.revenue / 12;
    res.monthlyNet = target / 12;
    res.floorHourly = res.annualHours > 0 ? expenses / res.annualHours : 0;
    res.projectBase = res.hourly * projectHours;
    res.projectQuote = res.projectBase * (1 + cushionPct / 100);
    res.projectCushion = res.projectQuote - res.projectBase;

    /* round the hourly rate up to the next $5 for a practical sticker price */
    res.niceHourly = Math.ceil(res.hourly / 5 - 1e-9) * 5;
    res.niceRevenue = res.niceHourly * res.annualHours;
    res.niceProfit = res.niceRevenue - expenses;
    res.niceTax = Math.max(0, res.niceProfit) * tax;
    res.niceNet = res.niceProfit - res.niceTax;

    if (currentRate !== null) {
      res.current = {
        rate: currentRate,
        revenue: currentRate * res.annualHours,
        profit: currentRate * res.annualHours - expenses,
        tax: Math.max(0, currentRate * res.annualHours - expenses) * tax,
        net: (currentRate * res.annualHours - expenses) - Math.max(0, currentRate * res.annualHours - expenses) * tax,
        gap: 0
      };
      res.current.gap = target - res.current.net; /* positive = short of the target */
    } else {
      res.current = null;
    }

    if (taxPct === 0) {
      res.warnings.push('With a 0% tax rate the calculator ignores income tax and self-employment tax. Most US freelancers should use their combined effective rate — estimate it with the 1099 tax calculator.');
    }
    if (hoursWeek > 40) {
      res.warnings.push('You entered more than 40 billable hours a week. Billable hours exclude admin, sales calls and invoicing, so most freelancers bill 20–30 hours in a 40-hour week.');
    }
    if (res.hourly < res.floorHourly * 2 && expenses > 0) {
      res.warnings.push('Your expenses alone need ' + fmt.usd(res.floorHourly) + ' per billable hour — check that the target pay, hours and expenses look right.');
    }

    return res;
  };

  /* ---------- UI ---------- */
  function init() {
    var root = document.getElementById('hr-tool');
    if (!root) return;
    var $ = function (id) { return document.getElementById(id); };
    var els = {
      target: $('hr-target'), tax: $('hr-tax'), expenses: $('hr-expenses'), hours: $('hr-hours'),
      weeks: $('hr-weeks'), cushion: $('hr-cushion'), project: $('hr-project'), current: $('hr-current'),
      alerts: $('hr-out-alerts'), hero: $('hr-out-hero'), breakdown: $('hr-out-breakdown'),
      stats: $('hr-out-stats'), ladder: $('hr-out-ladder'), compare: $('hr-out-compare')
    };

    function readInput() {
      return {
        target: els.target.value, taxPct: els.tax.value, expenses: els.expenses.value,
        hoursWeek: els.hours.value, weeksYear: els.weeks.value, cushionPct: els.cushion.value,
        projectHours: els.project.value, currentRate: els.current.value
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
      if (!res.ok) {
        res.errors.forEach(function (e) { alerts += callout('error', e); });
        els.alerts.innerHTML = alerts;
        els.hero.innerHTML = '<p class="result-label">Minimum hourly rate</p><p class="result-value">—</p><p class="result-sub">Fix the highlighted fields to see your rate.</p>';
        els.breakdown.innerHTML = ''; els.stats.innerHTML = ''; els.ladder.innerHTML = ''; els.compare.innerHTML = '';
        return;
      }
      res.warnings.forEach(function (w) { alerts += callout('warn', w); });
      els.alerts.innerHTML = alerts;

      var hoursText = fmt.num(res.hoursWeek, 1) + ' billable h/wk × ' + fmt.num(res.weeksYear, 1) + ' weeks = ' + fmt.int(res.annualHours) + ' hours';
      els.hero.innerHTML =
        '<p class="result-label">Minimum hourly rate</p>' +
        '<p class="result-value">' + fmt.usd(res.hourly) + ' <span class="unit">/hr</span></p>' +
        '<p class="result-sub">Charge this to take home <strong>' + fmt.usd(res.target) + '</strong> a year after a <strong>' + fmt.pct(res.taxPct) + '</strong> tax rate and <strong>' + fmt.usd(res.expenses) + '</strong> in expenses · ' + hoursText + '</p>';

      var b = '';
      b += row('Target take-home pay (after tax)', fmt.usd(res.target), '', 'What you want to keep per year');
      b += row('Tax on profit (' + fmt.pct(res.taxPct) + ' effective)', fmt.usd(res.taxAmount), '', 'Gross profit needed: ' + fmt.usd(res.grossProfit));
      b += row('Gross profit needed', fmt.usd(res.grossProfit), '', 'Take-home ÷ (1 − ' + fmt.pct(res.taxPct) + ')');
      b += row('Business expenses', fmt.usd(res.expenses), '', 'Software, insurance, equipment, fees');
      b += row('Revenue to bill', fmt.usd(res.revenue), '', '', 'total');
      b += row('Billable hours per year', fmt.int(res.annualHours), '', fmt.num(res.hoursWeek, 1) + ' h/wk × ' + fmt.num(res.weeksYear, 1) + ' weeks');
      b += row('Minimum hourly rate', fmt.usd(res.hourly) + '/hr', '', fmt.usd(res.revenue) + ' ÷ ' + fmt.int(res.annualHours) + ' hours', 'total');
      els.breakdown.innerHTML = b;

      var s = '';
      s += stat('Day rate (8 hours)', fmt.usd(res.dayRate), fmt.usd(res.hourly) + ' × 8', true);
      s += stat('2-week sprint (10 days)', fmt.usd(res.dayRate * 10), 'at 8 billable hours a day');
      s += stat('Week revenue', fmt.usd(res.weekRevenue), fmt.num(res.hoursWeek, 1) + ' billable hours');
      s += stat('Month revenue needed', fmt.usd(res.monthRevenue), fmt.usd(res.monthlyNet) + ' take-home per month');
      s += stat('Project quote · ' + fmt.num(res.projectHours, 1) + ' h + ' + fmt.num(res.cushionPct, 1) + '% cushion', fmt.usd(res.projectQuote), 'base ' + fmt.usd(res.projectBase) + ' + cushion ' + fmt.usd(res.projectCushion), true);
      s += stat('Round-up rate ' + fmt.usd(res.niceHourly) + '/hr', fmt.usd(res.niceNet) + ' take-home', fmt.usd(res.niceRevenue) + ' billed — ' + fmt.usd(res.niceNet - res.target) + ' vs target');
      els.stats.innerHTML = s;

      var ladder = [
        ['Half day (4 billable hours)', res.halfDayRate],
        ['Full day (8 hours)', res.dayRate],
        ['Week (' + fmt.num(res.hoursWeek, 1) + ' billable hours)', res.weekRevenue],
        ['Month (revenue needed ÷ 12)', res.monthRevenue],
        ['Year (revenue to bill)', res.revenue],
        ['Project — ' + fmt.num(res.projectHours, 1) + ' hours, no cushion', res.projectBase],
        ['Project — with ' + fmt.num(res.cushionPct, 1) + '% scope cushion', res.projectQuote]
      ];
      els.ladder.innerHTML =
        '<table class="mini-table"><thead><tr><th>Rate card</th><th>Price</th></tr></thead><tbody>' +
        ladder.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + fmt.usd(r[1]) + '</td></tr>'; }).join('') +
        '</tbody></table>';

      if (res.current) {
        var cur = res.current;
        var short = cur.gap > 0;
        var txt = 'At <strong>' + fmt.usd(cur.rate) + '/hr</strong> you bill ' + fmt.usd(cur.revenue) + ' a year → ' + fmt.usd(cur.profit) + ' profit → ' + fmt.usd(cur.tax) + ' tax → take-home <strong>' + fmt.usd(cur.net) + '</strong>. ' +
          (short ? 'That is ' + fmt.usd(cur.gap) + ' short of your ' + fmt.usd(res.target) + ' target. Raise your rate to at least <strong>' + fmt.usd(res.hourly) + '/hr</strong>.' : 'That is ' + fmt.usd(-cur.gap) + ' above your ' + fmt.usd(res.target) + ' target — your minimum rate is <strong>' + fmt.usd(res.hourly) + '/hr</strong>.');
        els.compare.innerHTML = callout(short ? 'warn' : 'info', txt);
      } else {
        els.compare.innerHTML = '';
      }
    }

    function update() {
      var res = HR.calc(readInput());
      render(res);
      window.__lastHrResult = res;
    }

    root.addEventListener('input', update);
    root.addEventListener('change', update);
    var reset = document.getElementById('hr-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        els.target.value = '60000';
        els.tax.value = '25';
        els.expenses.value = '4800';
        els.hours.value = '25';
        els.weeks.value = '46';
        els.cushion.value = '10';
        els.project.value = '20';
        els.current.value = '';
        update();
      });
    }
    update();
  }

  SHC.HR = HR;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
