/* Amazon KDP Royalty Calculator — pure math + UI binding
 * Rates modeled for Amazon.com (USD), checked Dec 2026:
 *  - 35% option: 35% x (list price - VAT); price $0.99–$200 (min rises with file size: <3MB $0.99, 3–10MB $1.99, >=10MB $2.99)
 *  - 70% option: 70% x (list price - VAT - delivery cost); price band $2.99–$12.99 (expanded from $9.99 on July 7, 2026)
 *  - Delivery cost: $0.15/MB, rounded to 2 decimals, minimum $0.01
 */
(function () {
  'use strict';
  var SHC = (window.SHC = window.SHC || {});
  var R = SHC.round2;
  var fmt = SHC.fmt;

  var KDP = {
    BAND70_MIN: 2.99,
    BAND70_MAX: 12.99,
    MAX_PRICE: 200,
    DELIVERY_PER_MB: 0.15,
    MIN_DELIVERY: 0.01,
    RATE_70: 0.7,
    RATE_35: 0.35
  };

  KDP.minPriceFor35 = function (sizeMB) {
    if (sizeMB < 3) return 0.99;
    if (sizeMB < 10) return 1.99;
    return 2.99;
  };

  KDP.calc = function (input) {
    var price = SHC.toNumber(input.price);
    var plan = Number(input.plan) === 35 ? 35 : 70;
    var sizeMB = SHC.toNumber(input.sizeMB, 0);
    if (!isFinite(sizeMB) || sizeMB < 0) sizeMB = 0;
    var goal = SHC.toNumber(input.goal, 0);
    if (!isFinite(goal) || goal < 0) goal = 0;
    var vat = SHC.toNumber(input.vat, 0);
    if (!isFinite(vat) || vat < 0) vat = 0;
    if (vat > 50) vat = 50;
    var shareIn = input.territoryShare;
    var territoryShare = (shareIn === '' || shareIn === null || shareIn === undefined) ? 100 : SHC.toNumber(shareIn, 100);
    if (!isFinite(territoryShare)) territoryShare = 100;
    territoryShare = Math.max(0, Math.min(100, territoryShare));
    var unitsMonth = (input.unitsMonth === '' || input.unitsMonth === null || input.unitsMonth === undefined)
      ? null : SHC.toNumber(input.unitsMonth, NaN);
    if (unitsMonth !== null && (!isFinite(unitsMonth) || unitsMonth < 0)) unitsMonth = null;

    var res = {
      ok: true, errors: [], warnings: [],
      price: price, plan: plan, sizeMB: sizeMB, goal: goal, vat: vat,
      territoryShare: territoryShare, unitsMonth: unitsMonth
    };

    if (!isFinite(price) || price <= 0) {
      res.ok = false;
      res.errors.push('Enter a list price above $0.');
      return res;
    }
    if (price > KDP.MAX_PRICE) {
      res.ok = false;
      res.errors.push('Amazon.com eBook list prices are capped at $' + KDP.MAX_PRICE + '.');
      return res;
    }

    var priceExVAT = vat > 0 ? price / (1 + vat / 100) : price;
    var deliveryCost = R(Math.max(KDP.MIN_DELIVERY, sizeMB * KDP.DELIVERY_PER_MB));
    var royalty70Raw = R(KDP.RATE_70 * (priceExVAT - deliveryCost));
    var royalty70 = Math.max(0, royalty70Raw);
    var royalty35 = R(KDP.RATE_35 * priceExVAT);
    var min35 = KDP.minPriceFor35(sizeMB);
    var eligible70 = price >= KDP.BAND70_MIN - 1e-9 && price <= KDP.BAND70_MAX + 1e-9;
    var eligible35 = price >= min35 - 1e-9 && price <= KDP.MAX_PRICE + 1e-9;
    var blended70 = R((territoryShare / 100) * royalty70 + (1 - territoryShare / 100) * royalty35);

    var perSale = 0;
    var usedPlan = plan;

    if (plan === 70) {
      if (eligible70) {
        if (royalty70Raw <= 0) {
          usedPlan = 70;
          perSale = 0;
          res.warnings.push('At this file size the delivery cost ($' + deliveryCost.toFixed(2) + ') wipes out the 70% royalty. Shrink the EPUB or switch to the 35% option ($' + royalty35.toFixed(2) + ' per sale).');
        } else {
          usedPlan = 70;
          perSale = blended70;
        }
      } else {
        usedPlan = 35;
        perSale = eligible35 ? royalty35 : 0;
        res.warnings.push('The 70% option is not available at $' + price.toFixed(2) + '. Amazon.com\'s 70% band is $2.99–$12.99, so this price earns the 35% royalty' + (eligible35 ? ' ($' + royalty35.toFixed(2) + ' per sale).' : ' — and it is below the 35% minimum too.'));
      }
      if (territoryShare < 100 && eligible70 && perSale > 0) {
        res.warnings.push('Blended royalty assumes ' + territoryShare + '% of buyers are in 70% territories; sales elsewhere pay the 35% rate.');
      }
    } else {
      usedPlan = 35;
      if (eligible35) {
        perSale = royalty35;
      } else {
        res.ok = false;
        res.errors.push('At $' + price.toFixed(2) + ', the 35% option needs a list price of at least $' + min35.toFixed(2) + ' for a ' + sizeMB.toFixed(2) + ' MB file (files under 3 MB start at $0.99, 3–10 MB at $1.99, 10 MB+ at $2.99).');
      }
    }

    res.priceExVAT = R(priceExVAT);
    res.deliveryCost = deliveryCost;
    res.royalty70 = royalty70;
    res.royalty35 = royalty35;
    res.blended70 = blended70;
    res.eligible70 = eligible70;
    res.eligible35 = eligible35;
    res.min35 = min35;
    res.usedPlan = usedPlan;
    res.perSale = perSale;
    res.effectiveRatePct = price > 0 ? (perSale / price) * 100 : 0;
    res.monthlySalesNeeded = (res.ok && goal > 0 && perSale > 0) ? Math.max(1, Math.ceil(goal / perSale - 1e-9)) : null;
    res.dailySalesNeeded = res.monthlySalesNeeded ? res.monthlySalesNeeded / 30 : null;
    res.projectedMonthly = (unitsMonth !== null) ? R(unitsMonth * perSale) : null;
    res.projectedAnnual = (res.projectedMonthly !== null) ? R(res.projectedMonthly * 12) : null;
    res.onePerDayMonthly = R(perSale * 30);
    res.compare = {
      opt35: {
        eligible: eligible35,
        perSale: eligible35 ? royalty35 : null,
        monthlySales: (eligible35 && goal > 0 && royalty35 > 0) ? Math.max(1, Math.ceil(goal / royalty35 - 1e-9)) : null
      },
      opt70: {
        eligible: eligible70,
        perSale: eligible70 ? blended70 : null,
        monthlySales: (eligible70 && goal > 0 && blended70 > 0) ? Math.max(1, Math.ceil(goal / blended70 - 1e-9)) : null
      }
    };
    return res;
  };

  /* ---------- UI ---------- */
  function init() {
    var root = document.getElementById('kdp-tool');
    if (!root) return;

    var $ = function (id) { return document.getElementById(id); };
    var els = {
      price: $('kdp-price'), size: $('kdp-size'), goal: $('kdp-goal'),
      vat: $('kdp-vat'), territory: $('kdp-territory'), units: $('kdp-units'),
      territoryField: $('kdp-territory-field'),
      alerts: $('kdp-out-alerts'), hero: $('kdp-out-hero'), breakdown: $('kdp-out-breakdown'),
      stats: $('kdp-out-stats'), compare: $('kdp-out-compare')
    };

    function selectedPlan() {
      var checked = root.querySelector('input[name="kdp-plan"]:checked');
      return checked ? Number(checked.value) : 70;
    }

    function readInput() {
      return {
        price: els.price.value,
        plan: selectedPlan(),
        sizeMB: els.size.value,
        goal: els.goal.value,
        vat: els.vat.value,
        territoryShare: els.territory.value,
        unitsMonth: els.units.value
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
      if (els.territoryField) els.territoryField.style.display = (selectedPlan() === 70) ? '' : 'none';

      var alerts = '';
      res.errors.forEach(function (e) { alerts += callout('error', e); });
      res.warnings.forEach(function (w) { alerts += callout('warn', w); });
      els.alerts.innerHTML = alerts;

      if (!res.ok) {
        els.hero.innerHTML = '<p class="result-label">Royalty per sale</p><p class="result-value">—</p><p class="result-sub">Fix the input above to see your royalty.</p>';
        els.breakdown.innerHTML = '';
        els.stats.innerHTML = '';
        els.compare.innerHTML = '';
        return;
      }

      var planLabel = res.usedPlan === 70 ? '70% option' : '35% option';
      els.hero.innerHTML =
        '<p class="result-label">Royalty per sale · ' + planLabel + '</p>' +
        '<p class="result-value">' + fmt.usd(res.perSale) + '</p>' +
        '<p class="result-sub">Effective rate <strong>' + fmt.pct(res.effectiveRatePct) + '</strong> of your $' + res.price.toFixed(2) + ' list price</p>';

      /* breakdown */
      var b = '';
      b += row('List price', fmt.usd(res.price));
      if (res.vat > 0) {
        b += row('VAT removed (' + fmt.num(res.vat, 2) + '%)', fmt.usd(-(res.price - res.priceExVAT)), 'minus', 'Royalty is paid on the price excluding VAT');
      }
      if (res.usedPlan === 70) {
        b += row('Delivery cost', fmt.usd(-res.deliveryCost), 'minus', fmt.num(res.sizeMB, 2) + ' MB × $0.15/MB (min $0.01)');
        b += row('Royalty base', fmt.usd(R(res.priceExVAT - res.deliveryCost)));
        b += row('70% of royalty base', fmt.usd(res.royalty70));
        if (res.territoryShare < 100) {
          b += row('Territory blend', fmt.usd(res.blended70), '', res.territoryShare + '% at 70% · ' + (100 - res.territoryShare) + '% at 35% (' + fmt.usd(res.royalty35) + ')');
        }
      } else {
        b += row('35% of list price' + (res.vat > 0 ? ' excl. VAT' : ''), fmt.usd(res.royalty35));
      }
      b += row('Royalty per sale', fmt.usd(res.perSale), '', '', 'total');
      els.breakdown.innerHTML = b;

      /* stats */
      var s = '';
      if (res.monthlySalesNeeded !== null) {
        s += stat('Sales / month for ' + fmt.usd(res.goal, 0) + ' goal', fmt.int(res.monthlySalesNeeded), 'copies to sell each month', true);
        s += stat('Sales / day needed', fmt.num(res.dailySalesNeeded, 1), 'over a 30-day month');
      }
      if (res.unitsMonth !== null) {
        s += stat('Monthly royalty at ' + fmt.int(res.unitsMonth) + ' sales', fmt.usd(res.projectedMonthly), res.unitsMonth + ' copies × ' + fmt.usd(res.perSale));
        s += stat('Yearly royalty at that pace', fmt.usd(res.projectedAnnual), '12 months');
      } else {
        s += stat('1 sale per day earns', fmt.usd(res.onePerDayMonthly), 'per month · ' + fmt.usd(R(res.perSale * 365)) + ' per year');
        s += stat('To reach ' + fmt.usd(res.goal, 0) + ' in a year', res.perSale > 0 ? fmt.int(Math.ceil(res.goal * 12 / res.perSale - 1e-9)) : '—', 'copies per year');
      }
      els.stats.innerHTML = s;

      /* compare table */
      function cmpRow(label, opt, chosen) {
        var cls = chosen ? ' class="best"' : '';
        var per = opt.perSale !== null ? fmt.usd(opt.perSale) : '—';
        var elig = opt.eligible ? '<span class="yes">✓ Eligible</span>' : '<span class="no">Not at this price</span>';
        var sales = opt.monthlySales !== null ? fmt.int(opt.monthlySales) + ' / mo' : '—';
        return '<tr' + cls + '><td>' + label + (chosen ? ' ✓' : '') + '</td><td>' + per + '</td><td>' + elig + '</td><td>' + sales + '</td></tr>';
      }
      els.compare.innerHTML =
        '<table class="mini-table"><thead><tr><th>Royalty option</th><th>Per sale</th><th>At $' + res.price.toFixed(2) + '</th><th>For goal</th></tr></thead><tbody>' +
        cmpRow('35% option', res.compare.opt35, res.usedPlan === 35) +
        cmpRow('70% option', res.compare.opt70, res.usedPlan === 70 && res.eligible70) +
        '</tbody></table>';
    }

    function update() {
      var res = KDP.calc(readInput());
      render(res);
      window.__lastKdpResult = res;
    }

    root.addEventListener('input', update);
    root.addEventListener('change', update);
    var reset = document.getElementById('kdp-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        els.price.value = '4.99';
        els.size.value = '1.2';
        els.goal.value = '1000';
        els.vat.value = '0';
        els.territory.value = '100';
        els.units.value = '';
        var radio = root.querySelector('input[name="kdp-plan"][value="70"]');
        if (radio) radio.checked = true;
        update();
      });
    }
    update();
  }

  SHC.KDP = KDP;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
