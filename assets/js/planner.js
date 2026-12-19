/* Side-Hustle Monthly Goal Planner — pure math + UI binding
 * Turns a monthly income goal into the sales and traffic you need:
 *   sales/month   = ceil(goal / average order value)
 *   visitors/month = ceil(sales/month / (conversion rate / 100))
 *     (assumes a 30-day month)
 */
(function () {
  'use strict';
  var SHC = (window.SHC = window.SHC || {});
  var fmt = SHC.fmt;

  var PL = { DAYS_PER_MONTH: 30 };

  PL.calc = function (input) {
    var goal = SHC.toNumber(input.goal);
    var aov = SHC.toNumber(input.aov);
    var conv = SHC.toNumber(input.convRate);
    var currency = input.currency === 'KRW' ? 'KRW' : 'USD';
    var currentVisitors = (input.currentVisitors === '' || input.currentVisitors === null || input.currentVisitors === undefined)
      ? null : SHC.toNumber(input.currentVisitors, NaN);
    if (currentVisitors !== null && (!isFinite(currentVisitors) || currentVisitors < 0)) currentVisitors = null;

    var res = { ok: true, errors: [], warnings: [], goal: goal, aov: aov, convRate: conv, currency: currency, currentVisitors: currentVisitors };

    if (!isFinite(goal) || goal <= 0) { res.ok = false; res.errors.push('Enter a monthly income goal above 0.'); return res; }
    if (!isFinite(aov) || aov <= 0) { res.ok = false; res.errors.push('Enter an average order value above 0.'); return res; }
    if (!isFinite(conv) || conv <= 0 || conv > 100) { res.ok = false; res.errors.push('Enter a conversion rate between 0.01% and 100%.'); return res; }

    res.salesMonth = Math.max(1, Math.ceil(goal / aov - 1e-9));
    res.salesDay = res.salesMonth / PL.DAYS_PER_MONTH;
    res.salesWeek = res.salesMonth / (PL.DAYS_PER_MONTH / 7);
    res.visitorsMonth = Math.max(1, Math.ceil(res.salesMonth / (conv / 100) - 1e-9));
    res.visitorsDay = res.visitorsMonth / PL.DAYS_PER_MONTH;
    res.visitorsWeek = res.visitorsMonth / (PL.DAYS_PER_MONTH / 7);
    res.visitorsYear = res.visitorsMonth * 12;
    res.revenueCheck = res.salesMonth * aov;

    /* what-if levers */
    var visConvUp = Math.ceil(res.salesMonth / ((conv * 1.5) / 100) - 1e-9);
    var salesAovUp = Math.max(1, Math.ceil(goal / (aov * 1.25) - 1e-9));
    var visAovUp = Math.ceil(salesAovUp / (conv / 100) - 1e-9);
    var visBoth = Math.ceil(salesAovUp / ((conv * 1.5) / 100) - 1e-9);
    res.levers = {
      convUp: { label: 'Conversion +50%', visitorsDay: visConvUp / 30, visitorsMonth: visConvUp },
      aovUp: { label: 'Order value +25%', visitorsDay: visAovUp / 30, visitorsMonth: visAovUp, salesMonth: salesAovUp },
      both: { label: 'Both together', visitorsDay: visBoth / 30, visitorsMonth: visBoth, salesMonth: salesAovUp }
    };

    if (currentVisitors !== null) {
      res.projectedMonthly = currentVisitors * PL.DAYS_PER_MONTH * (conv / 100) * aov;
      res.pctOfGoal = (res.projectedMonthly / goal) * 100;
      res.gap = Math.max(0, goal - res.projectedMonthly);
      res.extraVisitorsDay = Math.max(0, res.visitorsDay - currentVisitors);
    }

    if (conv > 10) {
      res.warnings.push('A ' + fmt.num(conv, 1) + '% conversion rate is unusually high for cold traffic (1–3% is typical). Double-check that number.');
    }
    return res;
  };

  /* ---------- UI ---------- */
  function init() {
    var root = document.getElementById('pl-tool');
    if (!root) return;
    var $ = function (id) { return document.getElementById(id); };
    var els = {
      goal: $('pl-goal'), aov: $('pl-aov'), conv: $('pl-conv'), current: $('pl-current'),
      alerts: $('pl-out-alerts'), hero: $('pl-out-hero'), stats: $('pl-out-stats'),
      formula: $('pl-out-formula'), levers: $('pl-out-levers'), currentOut: $('pl-out-current')
    };

    function selectedCurrency() {
      var checked = root.querySelector('input[name="pl-currency"]:checked');
      return checked && checked.value === 'KRW' ? 'KRW' : 'USD';
    }
    function readInput() {
      return { goal: els.goal.value, aov: els.aov.value, convRate: els.conv.value, currency: selectedCurrency(), currentVisitors: els.current.value };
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
      var symbol = res.currency === 'KRW' ? '₩' : '$';
      root.querySelectorAll('[data-cur]').forEach(function (el) { el.textContent = symbol; });

      var alerts = '';
      res.errors.forEach(function (e) { alerts += callout('error', e); });
      res.warnings.forEach(function (w) { alerts += callout('warn', w); });
      els.alerts.innerHTML = alerts;

      if (!res.ok) {
        els.hero.innerHTML = '<p class="result-label">Sales per month needed</p><p class="result-value">—</p><p class="result-sub">Fill in the three core numbers to see your plan.</p>';
        els.stats.innerHTML = ''; els.formula.innerHTML = ''; els.levers.innerHTML = ''; els.currentOut.innerHTML = '';
        return;
      }

      els.hero.innerHTML =
        '<p class="result-label">Sales per month needed</p>' +
        '<p class="result-value">' + fmt.int(res.salesMonth) + '<span class="unit"> sales</span></p>' +
        '<p class="result-sub">≈ <strong>' + fmt.num(res.salesDay, 1) + ' sales/day</strong> · ad traffic needed: <strong>' + fmt.int(res.visitorsMonth) + ' visitors/month</strong></p>';

      var s = '';
      s += stat('Visitors per month', fmt.int(res.visitorsMonth), 'at ' + fmt.pct(res.convRate, 2) + ' conversion', true);
      s += stat('Visitors per day', fmt.int(Math.ceil(res.visitorsDay)), 'about ' + fmt.int(res.visitorsWeek) + ' per week');
      s += stat('Sales per week', fmt.num(res.salesWeek, 1), 'to hit ' + fmt.money(res.goal, res.currency) + ' / month');
      s += stat('Revenue from ' + fmt.int(res.salesMonth) + ' sales', fmt.money(res.revenueCheck, res.currency), 'at ' + fmt.money(res.aov, res.currency) + ' average order');
      els.stats.innerHTML = s;

      els.formula.innerHTML =
        '<div class="callout info">' + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>' +
        '<p>' + fmt.money(res.goal, res.currency) + ' ÷ ' + fmt.money(res.aov, res.currency) + ' = <strong>' + fmt.int(res.salesMonth) + ' sales/month</strong> &nbsp;→&nbsp; ' +
        fmt.int(res.salesMonth) + ' ÷ ' + fmt.pct(res.convRate, 2) + ' = <strong>' + fmt.int(res.visitorsMonth) + ' visitors/month</strong> → ' +
        fmt.int(Math.ceil(res.visitorsDay)) + ' visitors/day.</p></div>';

      var lv = '';
      lv += stat(res.levers.convUp.label, fmt.int(Math.ceil(res.levers.convUp.visitorsDay)) + ' / day', fmt.int(res.levers.convUp.visitorsMonth) + ' visitors/month');
      lv += stat(res.levers.aovUp.label, fmt.int(Math.ceil(res.levers.aovUp.visitorsDay)) + ' / day', fmt.int(res.levers.aovUp.visitorsMonth) + ' visitors/month · ' + fmt.int(res.levers.aovUp.salesMonth) + ' sales');
      lv += stat(res.levers.both.label, fmt.int(Math.ceil(res.levers.both.visitorsDay)) + ' / day', fmt.int(res.levers.both.visitorsMonth) + ' visitors/month');
      els.levers.innerHTML = '<div class="stat-grid">' + lv + '</div>';

      if (res.currentVisitors !== null) {
        var extra = res.gap > 0
          ? 'You need about <strong>' + fmt.int(Math.ceil(res.extraVisitorsDay)) + ' more visitors/day</strong> to close the gap — or use one of the levers above.'
          : 'You are already at or above your goal at this traffic level. 🎉';
        els.currentOut.innerHTML =
          '<div class="callout info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg><p>' +
          'At <strong>' + fmt.int(res.currentVisitors) + ' visitors/day</strong> you would earn about <strong>' + fmt.money(res.projectedMonthly, res.currency) + ' / month</strong> (' + fmt.pct(res.pctOfGoal, 0) + ' of your goal). ' + extra + '</p></div>';
      } else {
        els.currentOut.innerHTML = '';
      }
    }

    function update() {
      var res = PL.calc(readInput());
      render(res);
      window.__lastPlResult = res;
    }

    root.addEventListener('input', update);
    root.addEventListener('change', update);
    var reset = document.getElementById('pl-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        els.goal.value = '1000';
        els.aov.value = '25';
        els.conv.value = '2';
        els.current.value = '';
        var radio = root.querySelector('input[name="pl-currency"][value="USD"]');
        if (radio) radio.checked = true;
        update();
      });
    }
    update();
  }

  SHC.PL = PL;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
