/* 2026 IRS Standard Mileage Deduction & Gig-Driver Net Profit Calculator — pure math + UI binding
 *
 * 2026 rates (verified against IRS sources, Dec 2026):
 *  - Business: 72.5 cents/mile for Jan 1 – Jun 30, 2026 (Notice 2026-10, IR-2025-128)
 *  - Business: 76.0 cents/mile for Jul 1 – Dec 31, 2026 (Announcement 2026-11, IRB 2026-29; up 3.5¢ due to fuel prices)
 *  - Medical / moving: 20.5¢ → 23.5¢ at Jul 1, 2026; charitable: 14¢ (fixed by statute)
 *  - SE tax: 15.3% (12.4% Social Security on 92.35% of net profit up to the $184,500 wage base; 2.9% Medicare, no cap)
 *  - Additional Medicare: 0.9% over $200,000 (single/HoH) or $250,000 (MFJ)
 *  - Wage base $184,500 — SSA 2026 COLA fact sheet
 */
(function () {
  'use strict';
  var SHC = (window.SHC = window.SHC || {});
  var R = SHC.round2;
  var fmt = SHC.fmt;

  var MM = {
    H1_RATE: 0.725,          // Jan 1 – Jun 30, 2026
    H2_RATE: 0.76,           // Jul 1 – Dec 31, 2026
    MED_H1: 0.205, MED_H2: 0.235, CHARITY: 0.14,
    SS_WAGE_BASE: 184500,
    SE_FACTOR: 0.9235,
    SS_RATE: 0.124,
    MEDICARE_RATE: 0.029,
    ADDL_RATE: 0.009,
    ADDL_THRESHOLD: { single: 200000, hoh: 200000, mfj: 250000 },
    MAX_MILES: 500000,
    MAX_RATE_PCT: 60
  };

  function addlThreshold(filing) {
    return MM.ADDL_THRESHOLD[filing] || MM.ADDL_THRESHOLD.single;
  }

  /* Self-employment tax on a Schedule C net profit, given W-2 wages that already used part of the SS wage base. */
  MM.seTax = function (netProfit, w2Wages, filing) {
    var profit = Math.max(0, netProfit);
    if (profit < 400) return { seTax: 0, seBase: 0, ssTax: 0, medicare: 0, addl: 0 };
    var seBase = profit * MM.SE_FACTOR;
    var room = Math.max(0, MM.SS_WAGE_BASE - Math.max(0, w2Wages || 0));
    var ssTax = MM.SS_RATE * Math.min(seBase, room);
    var medicare = MM.MEDICARE_RATE * seBase;
    var addlBase = Math.max(0, Math.max(0, w2Wages || 0) + seBase - addlThreshold(filing));
    var addl = MM.ADDL_RATE * addlBase;
    return { seTax: R(ssTax + medicare + addl), seBase: R(seBase), ssTax: R(ssTax), medicare: R(medicare), addl: R(addl) };
  };

  MM.calc = function (input) {
    var milesH1 = SHC.toNumber(input.milesH1, NaN);
    var milesH2 = SHC.toNumber(input.milesH2, NaN);
    var gross = SHC.toNumber(input.grossEarnings, NaN);
    var other = SHC.toNumber(input.otherExpenses, 0);
    var ratePct = SHC.toNumber(input.marginalRate, NaN);
    var w2 = SHC.toNumber(input.w2Wages, 0);
    var filing = input.filing || 'single';
    var res = { ok: true, errors: [], warnings: [] };

    if (isNaN(milesH1) || milesH1 < 0) res.errors.push('Enter the business miles driven January 1 – June 30, 2026 (0 if none).');
    else if (milesH1 > MM.MAX_MILES) res.errors.push('Miles for January–June are capped at ' + fmt.int(MM.MAX_MILES) + '.');
    if (isNaN(milesH2) || milesH2 < 0) res.errors.push('Enter the business miles driven July 1 – December 31, 2026 (0 if none).');
    else if (milesH2 > MM.MAX_MILES) res.errors.push('Miles for July–December are capped at ' + fmt.int(MM.MAX_MILES) + '.');
    if (isNaN(gross) || gross < 0) res.errors.push('Enter your gross gig or business earnings for 2026 (0 if none).');
    else if (gross > 5000000) res.errors.push('Gross earnings are capped at $5,000,000 in this calculator.');
    if (isNaN(other) || other < 0) res.errors.push('Other business expenses cannot be negative.');
    else if (other > 2000000) res.errors.push('Other expenses are capped at $2,000,000.');
    if (isNaN(ratePct) || ratePct < 0 || ratePct > MM.MAX_RATE_PCT) res.errors.push('Enter a marginal income tax rate between 0% and ' + MM.MAX_RATE_PCT + '%.');
    if (isNaN(w2) || w2 < 0) res.errors.push('W-2 wages cannot be negative.');

    res.milesH1 = isFinite(milesH1) ? milesH1 : 0;
    res.milesH2 = isFinite(milesH2) ? milesH2 : 0;
    res.gross = isFinite(gross) ? gross : 0;
    res.other = isFinite(other) ? other : 0;
    res.ratePct = isFinite(ratePct) ? ratePct : 0;
    res.w2Wages = isFinite(w2) ? w2 : 0;
    res.filing = filing;
    if (res.errors.length) { res.ok = false; return res; }

    var h1 = res.milesH1, h2 = res.milesH2;
    var dedH1 = R(h1 * MM.H1_RATE);
    var dedH2 = R(h2 * MM.H2_RATE);
    var totalMiles = h1 + h2;
    var totalDeduction = R(dedH1 + dedH2);
    var avgRate = totalMiles > 0 ? totalDeduction / totalMiles : 0;

    var netProfit = R(res.gross - res.other - totalDeduction);
    var netProfitBeforeMileage = R(res.gross - res.other);
    var se = MM.seTax(netProfit, res.w2Wages, filing);
    var seNoDed = MM.seTax(netProfitBeforeMileage, res.w2Wages, filing);
    var seTaxSavings = R(seNoDed.seTax - se.seTax);
    var incomeTaxSavings = R(totalDeduction * res.ratePct / 100);
    var totalTaxSavings = R(seTaxSavings + incomeTaxSavings);

    var incomeTaxOnProfit = R(Math.max(0, netProfit) * res.ratePct / 100);
    var afterTaxProfit = R(Math.max(0, netProfit) - se.seTax - incomeTaxOnProfit);
    var midyearBoost = R(h2 * (MM.H2_RATE - MM.H1_RATE));
    var allYearAtH1 = R(totalMiles * MM.H1_RATE);
    var deductionShare = res.gross > 0 ? totalDeduction / res.gross * 100 : 0;
    var costPerDollar = totalMiles > 0 ? netProfit / totalMiles : 0;

    res.dedH1 = dedH1; res.dedH2 = dedH2;
    res.totalMiles = totalMiles; res.totalDeduction = totalDeduction;
    res.avgRate = avgRate; res.avgRatePct = avgRate * 100;
    res.netProfit = netProfit; res.netProfitBeforeMileage = netProfitBeforeMileage;
    res.seBase = se.seBase; res.ssTax = se.ssTax; res.medicareTax = se.medicare; res.addlMedicare = se.addl;
    res.seTax = se.seTax; res.seTaxNoDeduction = seNoDed.seTax;
    res.seTaxSavings = seTaxSavings; res.incomeTaxSavings = incomeTaxSavings; res.totalTaxSavings = totalTaxSavings;
    res.incomeTaxOnProfit = incomeTaxOnProfit; res.afterTaxProfit = afterTaxProfit;
    res.midyearBoost = midyearBoost; res.allYearAtH1 = allYearAtH1;
    res.deductionShare = deductionShare; res.costPerDollar = costPerDollar;

    if (netProfit < 0) {
      res.warnings.push('Your mileage deduction and other expenses are larger than your earnings, so the business shows a <strong>$' + fmt.num(Math.abs(netProfit)) + ' loss</strong>. A loss reduces income tax, but the self-employment tax is $0 — and a loss can only offset other income if you have a profit motive and keep good records.');
    }
    if (totalMiles === 0) {
      res.warnings.push('You entered 0 business miles — add your 2026 business miles (rideshare, delivery, client visits, errands) to see the deduction.');
    }
    if (res.w2Wages > MM.SS_WAGE_BASE) {
      res.warnings.push('Your W-2 wages already exceed the $184,500 Social Security wage base, so only the 2.9% Medicare part applies to your self-employment profit.');
    }
    if (res.gross > 0 && deductionShare > 100) {
      res.warnings.push('Your mileage deduction is larger than your gross earnings — double-check your miles or split of business vs. personal driving.');
    }
    return res;
  };

  /* ---------- UI ---------- */
  function init() {
    var root = document.getElementById('mm-tool');
    if (!root) return;
    var $ = function (id) { return document.getElementById(id); };
    var els = {
      h1: $('mm-miles-h1'), h2: $('mm-miles-h2'), gross: $('mm-gross'), other: $('mm-other'),
      rate: $('mm-rate'), w2: $('mm-w2'), filing: $('mm-filing'),
      alerts: $('mm-out-alerts'), hero: $('mm-out-hero'), stats: $('mm-out-stats'),
      breakdown: $('mm-out-breakdown'), compare: $('mm-out-compare')
    };
    var rateButtons = Array.prototype.slice.call(root.querySelectorAll('[data-rate-preset]'));

    function markRate(value) {
      rateButtons.forEach(function (b) {
        var v = Number(b.getAttribute('data-rate-preset'));
        b.setAttribute('aria-pressed', Math.abs(v - value) < 1e-9 ? 'true' : 'false');
      });
    }
    function readInput() {
      return {
        milesH1: els.h1.value, milesH2: els.h2.value, grossEarnings: els.gross.value,
        otherExpenses: els.other.value, marginalRate: els.rate.value, w2Wages: els.w2.value,
        filing: els.filing ? els.filing.value : 'single'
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
    function cents(v) { return fmt.num(v * 100, 1) + '¢'; }

    function render(res) {
      var alerts = '';
      res.errors.forEach(function (e) { alerts += callout('error', e); });
      res.warnings.forEach(function (w) { alerts += callout('warn', w); });
      els.alerts.innerHTML = alerts;

      if (!res.ok) {
        els.hero.innerHTML = '<p class="result-label">2026 mileage deduction</p><p class="result-value">—</p><p class="result-sub">Fix the inputs above to see your deduction and net profit.</p>';
        els.stats.innerHTML = ''; els.breakdown.innerHTML = ''; els.compare.innerHTML = '';
        return;
      }

      els.hero.innerHTML =
        '<p class="result-label">Your 2026 IRS mileage deduction</p>' +
        '<p class="result-value">' + fmt.usd(res.totalDeduction, 2) + '</p>' +
        '<p class="result-sub">' + fmt.int(res.totalMiles) + ' business miles at an average <strong>' + fmt.num(res.avgRatePct, 1) + '¢/mile</strong> — ' +
        fmt.usd(res.dedH1) + ' at 72.5¢ (Jan–Jun) + ' + fmt.usd(res.dedH2) + ' at 76¢ (Jul–Dec).<br>Net profit on Schedule C: <strong>' + fmt.usd(res.netProfit) + '</strong> · estimated tax saved: <strong>' + fmt.usd(res.totalTaxSavings) + '</strong></p>';

      var b = '';
      b += row('Jan 1 – Jun 30, 2026 miles', fmt.int(res.milesH1) + ' mi', '', '72.5¢ per mile (Notice 2026-10)');
      b += row('Mileage deduction · Jan–Jun', fmt.usd(res.dedH1), '', fmt.int(res.milesH1) + ' × $0.725');
      b += row('Jul 1 – Dec 31, 2026 miles', fmt.int(res.milesH2) + ' mi', '', '76¢ per mile (Announcement 2026-11)');
      b += row('Mileage deduction · Jul–Dec', fmt.usd(res.dedH2), '', fmt.int(res.milesH2) + ' × $0.76');
      b += row('Total 2026 mileage deduction', fmt.usd(res.totalDeduction), '', fmt.int(res.totalMiles) + ' mi · avg ' + fmt.num(res.avgRatePct, 1) + '¢/mi');
      b += row('Gross business / gig earnings', fmt.usd(res.gross));
      b += row('Other business expenses', '− ' + fmt.usd(res.other), 'minus', 'phone, supplies, platform fees — everything except vehicle costs');
      b += row('Net profit (Schedule C)', fmt.usd(res.netProfit), '', 'earnings − other expenses − mileage deduction', 'total');
      els.breakdown.innerHTML = b;

      var s = '';
      s += stat('Jan–Jun deduction', fmt.usd(res.dedH1), fmt.int(res.milesH1) + ' mi × 72.5¢');
      s += stat('Jul–Dec deduction', fmt.usd(res.dedH2), fmt.int(res.milesH2) + ' mi × 76¢');
      s += stat('Self-employment tax', fmt.usd(res.seTax), '15.3% on 92.35% of net profit', true);
      s += stat('Estimated tax saved by the deduction', fmt.usd(res.totalTaxSavings), fmt.usd(res.seTaxSavings) + ' SE tax + ' + fmt.usd(res.incomeTaxSavings) + ' income tax');
      s += stat('Take-home after estimated taxes', fmt.usd(res.afterTaxProfit), 'net profit − SE tax − income tax at ' + fmt.num(res.ratePct, 0) + '%');
      s += stat('Deduction as % of earnings', fmt.pct(res.deductionShare, 1), fmt.usd(res.totalDeduction) + ' of ' + fmt.usd(res.gross) + ' gross');
      els.stats.innerHTML = s;

      var c = '';
      c += callout('info', '<strong>2026 midyear rate change:</strong> the IRS raised the business mileage rate from 72.5¢ to <strong>76¢</strong> for miles driven on or after July 1, 2026 (Announcement 2026-11). On your ' + fmt.int(res.milesH2) + ' Jul–Dec miles that is <strong>' + fmt.usd(res.midyearBoost) + '</strong> more than if the 72.5¢ rate had applied all year (all-year at 72.5¢: ' + fmt.usd(res.allYearAtH1) + ').');
      if (res.seTax > 0) {
        c += callout('info', 'Self-employment tax detail: Social Security ' + fmt.usd(res.ssTax) + ' (12.4% on ' + fmt.usd(Math.min(res.seBase, MM.SS_WAGE_BASE)) + ') + Medicare ' + fmt.usd(res.medicareTax) + ' (2.9%)' + (res.addlMedicare > 0 ? ' + Additional Medicare ' + fmt.usd(res.addlMedicare) + ' (0.9%)' : '') + '. Half of SE tax (' + fmt.usd(R(res.seTax / 2)) + ') is deductible on your return.');
      }
      if (res.totalMiles > 0) {
        c += callout('info', 'Keeping the records: log date, destination, business purpose and odometer start/end for every trip. Without a written log, a 2026 deduction of ' + fmt.usd(res.totalDeduction) + ' is at risk on audit — a mileage app or spreadsheet costs $0.');
      }
      els.compare.innerHTML = c;
    }

    function update() {
      var res = MM.calc(readInput());
      render(res);
      window.__lastMileageResult = res;
    }

    root.addEventListener('input', function (e) {
      if (e.target === els.rate) markRate(SHC.toNumber(els.rate.value, NaN));
      update();
    });
    root.addEventListener('change', update);
    rateButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var v = Number(btn.getAttribute('data-rate-preset'));
        els.rate.value = String(v);
        markRate(v);
        update();
      });
    });
    var reset = document.getElementById('mm-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        els.h1.value = '6000'; els.h2.value = '6000'; els.gross.value = '30000'; els.other.value = '1500';
        els.rate.value = '22'; els.w2.value = '0'; if (els.filing) els.filing.value = 'single';
        markRate(22); update();
      });
    }
    markRate(SHC.toNumber(els.rate.value, NaN));
    update();
  }

  SHC.MILEAGE = MM;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
