/* Gumroad Fee & Net Profit Calculator — pure math + UI binding
 * Fees modeled on Gumroad's published fee schedule (checked Dec 2026):
 *  - Direct sales (profile / own links): 10% + $0.50 per transaction, plus card processing 2.9% + $0.30
 *    (after $20,000 in paid sales in a calendar month, new direct sales pay 5% + $0.50 instead of 10% + $0.50)
 *  - Discover marketplace sales: flat 30% per transaction, which includes all processing fees
 *  - PayPal fees and sales tax are not included (Gumroad acts as merchant of record for sales tax)
 */
(function () {
  'use strict';
  var SHC = (window.SHC = window.SHC || {});
  var R = SHC.round2;
  var fmt = SHC.fmt;

  var GR = {
    DIRECT_RATE: 0.10,
    DIRECT_VOLUME_RATE: 0.05,
    DIRECT_FIXED: 0.50,
    CARD_RATE: 0.029,
    CARD_FIXED: 0.30,
    DISCOVER_RATE: 0.30,
    VOLUME_THRESHOLD: 20000
  };

  GR.calc = function (input) {
    var price = SHC.toNumber(input.price);
    var channel = input.channel === 'discover' ? 'discover' : 'direct';
    var volumeDiscount = !!input.volumeDiscount;
    var extraPct = SHC.toNumber(input.extraPct, 0);
    if (!isFinite(extraPct) || extraPct < 0) extraPct = 0;
    var productCost = SHC.toNumber(input.productCost, 0);
    if (!isFinite(productCost) || productCost < 0) productCost = 0;
    var unitsMonth = (input.unitsMonth === '' || input.unitsMonth === null || input.unitsMonth === undefined)
      ? null : SHC.toNumber(input.unitsMonth, NaN);
    if (unitsMonth !== null && (!isFinite(unitsMonth) || unitsMonth < 0)) unitsMonth = null;

    var res = {
      ok: true, errors: [], warnings: [],
      price: price, channel: channel, volumeDiscount: volumeDiscount,
      extraPct: extraPct, productCost: productCost, unitsMonth: unitsMonth
    };

    if (!isFinite(price) || price <= 0) {
      res.ok = false;
      res.errors.push('Enter a product price above $0.');
      return res;
    }

    function directParts(p, vol) {
      var rate = vol ? GR.DIRECT_VOLUME_RATE : GR.DIRECT_RATE;
      var platform = R(p * rate + GR.DIRECT_FIXED);
      var cardBase = R(p * (GR.CARD_RATE + extraPct / 100) * 10000) / 10000; // keep precision before adding fixed
      var processing = R(p * (GR.CARD_RATE + extraPct / 100) + GR.CARD_FIXED);
      return { rate: rate, platform: platform, processing: processing, total: R(platform + processing) };
    }

    var breakdownFees;
    if (channel === 'direct') {
      var d = directParts(price, volumeDiscount);
      res.platformFee = d.platform;
      res.processingFee = d.processing;
      res.totalFees = d.total;
      res.platformRatePct = d.rate * 100;
      res.effectiveProcessingPct = (GR.CARD_RATE + extraPct / 100) * 100;
    } else {
      res.platformFee = R(price * GR.DISCOVER_RATE);
      res.processingFee = 0;
      res.totalFees = res.platformFee;
      res.platformRatePct = GR.DISCOVER_RATE * 100;
      res.effectiveProcessingPct = 0;
    }

    res.netBeforeCost = R(price - res.totalFees);
    res.netProfit = R(res.netBeforeCost - productCost);
    res.effectiveFeePct = (res.totalFees / price) * 100;
    res.marginPct = (res.netProfit / price) * 100;
    res.keepAfterFeesPct = (res.netBeforeCost / price) * 100;

    res.monthlyRevenue = unitsMonth !== null ? R(price * unitsMonth) : null;
    res.monthlyFees = unitsMonth !== null ? R(res.totalFees * unitsMonth) : null;
    res.monthlyNetProfit = unitsMonth !== null ? R(res.netProfit * unitsMonth) : null;
    res.monthlyNetBeforeCost = unitsMonth !== null ? R(res.netBeforeCost * unitsMonth) : null;

    res.monthlySalesFor1000 = res.netProfit > 0 ? Math.max(1, Math.ceil(1000 / res.netProfit - 1e-9)) : null;

    /* comparison rows for the same price */
    var dStd = directParts(price, false);
    var dVol = directParts(price, true);
    var discFee = R(price * GR.DISCOVER_RATE);
    res.compare = {
      direct: { fee: dStd.total, net: R(price - dStd.total - productCost) },
      directVolume: { fee: dVol.total, net: R(price - dVol.total - productCost) },
      discover: { fee: discFee, net: R(price - discFee - productCost) }
    };

    if (res.netProfit < 0) {
      res.warnings.push('Fees and costs are bigger than the price at $' + price.toFixed(2) + '. Raise the price or lower the cost — the fixed per-sale fees ($0.50 + $0.30 on direct sales) dominate small sales.');
    } else if (channel === 'direct' && res.effectiveFeePct > 30) {
      res.warnings.push('Fixed fees take a big bite at this price (' + fmt.pct(res.effectiveFeePct) + ' all-in). Bundling products or pricing at $10+ brings the effective rate down fast.');
    }
    if (channel === 'discover') {
      res.warnings.push('Discover is a flat 30% that includes processing — no extra card fee, no $0.50 per-sale charge, and the $20k high-volume discount does not apply.');
    }

    return res;
  };

  /* ---------- UI ---------- */
  function init() {
    var root = document.getElementById('gr-tool');
    if (!root) return;
    var $ = function (id) { return document.getElementById(id); };
    var els = {
      price: $('gr-price'), volume: $('gr-volume'), extra: $('gr-extra'), cost: $('gr-cost'), units: $('gr-units'),
      volumeField: $('gr-volume-field'), extraField: $('gr-extra-field'),
      alerts: $('gr-out-alerts'), hero: $('gr-out-hero'), breakdown: $('gr-out-breakdown'),
      stats: $('gr-out-stats'), compare: $('gr-out-compare')
    };

    function selectedChannel() {
      var checked = root.querySelector('input[name="gr-channel"]:checked');
      return checked ? checked.value : 'direct';
    }
    function readInput() {
      return {
        price: els.price.value, channel: selectedChannel(), volumeDiscount: els.volume.checked,
        extraPct: els.extra.value, productCost: els.cost.value, unitsMonth: els.units.value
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
      var isDirect = res.channel === 'direct';
      if (els.volumeField) els.volumeField.style.display = isDirect ? '' : 'none';
      if (els.extraField) els.extraField.style.display = isDirect ? '' : 'none';

      var alerts = '';
      res.errors.forEach(function (e) { alerts += callout('error', e); });
      res.warnings.forEach(function (w) { alerts += callout('warn', w); });
      els.alerts.innerHTML = alerts;

      if (!res.ok) {
        els.hero.innerHTML = '<p class="result-label">Net profit per sale</p><p class="result-value">—</p><p class="result-sub">Enter a price above to see your take-home.</p>';
        els.breakdown.innerHTML = ''; els.stats.innerHTML = ''; els.compare.innerHTML = '';
        return;
      }

      els.hero.innerHTML =
        '<p class="result-label">Net profit per sale · ' + (isDirect ? 'Direct sale' : 'Discover sale') + '</p>' +
        '<p class="result-value">' + fmt.usd(res.netProfit) + '</p>' +
        '<p class="result-sub">Gumroad keeps <strong>' + fmt.usd(res.totalFees) + '</strong> (' + fmt.pct(res.effectiveFeePct) + ') · you keep <strong>' + fmt.pct(res.marginPct) + '</strong> of the sale</p>';

      var b = '';
      b += row('Sale price', fmt.usd(res.price));
      if (isDirect) {
        b += row('Gumroad fee (' + fmt.num(res.platformRatePct, 0) + '% + $0.50)', fmt.usd(-res.platformFee), 'minus');
        b += row('Card processing (' + fmt.num(res.effectiveProcessingPct, 1) + '% + $0.30)', fmt.usd(-res.processingFee), 'minus', res.extraPct > 0 ? 'Includes your ' + fmt.num(res.extraPct, 1) + '% extra processing allowance' : 'US card rate; PayPal fees are not included');
      } else {
        b += row('Gumroad Discover fee (30%, all-in)', fmt.usd(-res.platformFee), 'minus', 'Flat 30% — processing is included');
      }
      if (res.productCost > 0) {
        b += row('Other cost per sale', fmt.usd(-res.productCost), 'minus');
      }
      b += row('Net profit per sale', fmt.usd(res.netProfit), '', '', 'total');
      els.breakdown.innerHTML = b;

      var s = '';
      if (res.unitsMonth !== null) {
        s += stat('Monthly net profit at ' + fmt.int(res.unitsMonth) + ' sales', fmt.usd(res.monthlyNetProfit), fmt.usd(res.monthlyRevenue) + ' in sales − ' + fmt.usd(res.monthlyFees) + ' fees' + (res.productCost > 0 ? ' − costs' : ''), true);
        s += stat('Monthly gross sales', fmt.usd(res.monthlyRevenue), fmt.int(res.unitsMonth) + ' × ' + fmt.usd(res.price));
      } else {
        s += stat('Sales / month for $1,000 net', res.monthlySalesFor1000 !== null ? fmt.int(res.monthlySalesFor1000) : '—', res.monthlySalesFor1000 !== null ? 'if every sale pays ' + fmt.usd(res.netProfit) : 'net profit is $0 or less', true);
        s += stat('1 sale per day earns', fmt.usd(R(res.netProfit * 30)), 'net per month · ' + fmt.usd(R(res.netProfit * 365)) + ' per year');
      }
      s += stat('Total fees per sale', fmt.usd(res.totalFees), fmt.pct(res.effectiveFeePct) + ' of the sale price');
      s += stat('You keep after fees', fmt.usd(res.netBeforeCost), fmt.pct(res.keepAfterFeesPct) + ' of the sale price');
      els.stats.innerHTML = s;

      /* comparison */
      function line(label, fee, net, best) {
        return '<tr' + (best ? ' class="best"' : '') + '><td>' + label + (best ? ' ✓' : '') + '</td><td>' + fmt.usd(fee) + '</td><td>' + fmt.usd(net) + '</td><td>' + (net > 0 ? fmt.pct(net / res.price * 100) : '—') + '</td></tr>';
      }
      var bestKey = res.compare.direct.net >= res.compare.discover.net ? 'direct' : 'discover';
      if (res.volumeDiscount) bestKey = 'directVolume';
      els.compare.innerHTML =
        '<table class="mini-table"><thead><tr><th>Sales channel at $' + res.price.toFixed(2) + '</th><th>Fees</th><th>Net profit</th><th>Margin</th></tr></thead><tbody>' +
        line('Direct ' + (res.volumeDiscount ? '($20k volume rate) ' : '') + '10% + $0.50 + 2.9% + $0.30', res.compare.direct.fee, res.compare.direct.net, bestKey === 'direct') +
        line('Direct with $20k volume rate: 5% + $0.50 + 2.9% + $0.30', res.compare.directVolume.fee, res.compare.directVolume.net, bestKey === 'directVolume') +
        line('Discover 30% flat (includes processing)', res.compare.discover.fee, res.compare.discover.net, bestKey === 'discover') +
        '</tbody></table>';
    }

    function update() {
      var res = GR.calc(readInput());
      render(res);
      window.__lastGrResult = res;
    }

    root.addEventListener('input', update);
    root.addEventListener('change', update);
    var reset = document.getElementById('gr-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        els.price.value = '15';
        els.extra.value = '0';
        els.cost.value = '0';
        els.units.value = '';
        els.volume.checked = false;
        var radio = root.querySelector('input[name="gr-channel"][value="direct"]');
        if (radio) radio.checked = true;
        update();
      });
    }
    update();
  }

  SHC.GR = GR;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
