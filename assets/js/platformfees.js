/* Platform Fee Comparison Calculator — pure math + UI binding
 * Rates checked against each platform's own fee page on January 2, 2027
 * (US accounts, USD, domestic card / online checkout, before tax):
 *  - Stripe standard pricing: 2.9% + $0.30 per successful domestic card or wallet payment.
 *  - PayPal Checkout: 3.49% + $0.49; standard card payments through PayPal: 2.99% + $0.49.
 *  - Gumroad Direct: 10% + $0.50 + card 2.9% + $0.30; Discover: 30% flat.
 *  - Lemon Squeezy: 5% + $0.50 (new sign-ups closed Nov 2026; stops processing payments Mar 31, 2027).
 *  - Stripe Managed Payments: 3.5% per transaction + standard payments pricing 2.9% + $0.30.
 *  - Fiverr: 20% seller commission (sellers keep 80% of the order).
 *  - Etsy (US bank account): 6.5% transaction + 3% + $0.25 payment processing + $0.20 listing fee.
 */
(function () {
  'use strict';
  var SHC = (window.SHC = window.SHC || {});
  var R = SHC.round2;
  var fmt = SHC.fmt;

  var PLATFORMS = [
    {
      key: 'stripe', name: 'Stripe', short: 'Stripe', rate: '2.9% + $0.30', kind: 'Payment processor · you bring the buyer',
      sunset: false,
      note: 'Standard US pricing for domestic cards and wallets. Add 1.5% for international cards and 1% if currency conversion is required.',
      fee: function (p) { return R(p * 0.029 + 0.30); }
    },
    {
      key: 'paypal_card', name: 'PayPal — card payment', short: 'PayPal (card)', rate: '2.99% + $0.49', kind: 'Payment processor · you bring the buyer',
      sunset: false,
      note: 'Standard credit and debit card payments through PayPal Checkout (US merchant fees, October 1, 2026). Add 1.5% for buyers outside the US.',
      fee: function (p) { return R(p * 0.0299 + 0.49); }
    },
    {
      key: 'paypal_checkout', name: 'PayPal Checkout', short: 'PayPal Checkout', rate: '3.49% + $0.49', kind: 'Payment processor · you bring the buyer',
      sunset: false,
      note: 'Buyer pays with a PayPal balance, Venmo or guest checkout. Add 1.5% for buyers outside the US.',
      fee: function (p) { return R(p * 0.0349 + 0.49); }
    },
    {
      key: 'lemon', name: 'Lemon Squeezy', short: 'Lemon Squeezy ⚠', rate: '5% + $0.50', kind: 'Merchant of record · winding down',
      sunset: true,
      note: 'Rate unchanged, but new sign-ups closed in November 2026 and it stops processing payments for all businesses on March 31, 2027. Add 1.5% for international or PayPal payments and 0.5% for subscriptions. Shown for comparison only.',
      fee: function (p) { return R(p * 0.05 + 0.50); }
    },
    {
      key: 'stripe_managed', name: 'Stripe Managed Payments', short: 'Stripe Managed', rate: '3.5% + 2.9% + $0.30', kind: 'Merchant of record · you bring the buyer',
      sunset: false,
      note: 'Stripe’s merchant-of-record product built by the Lemon Squeezy team: 3.5% per successful transaction, and Stripe’s standard payments pricing (2.9% + $0.30) applies separately — 6.4% + $0.30 all-in on a domestic card.',
      fee: function (p) { return R(p * 0.035 + p * 0.029 + 0.30); }
    },
    {
      key: 'etsy', name: 'Etsy (US bank account)', short: 'Etsy (US)', rate: '6.5% + 3% + $0.25 + $0.20', kind: 'Marketplace · brings buyers',
      sunset: false,
      note: '6.5% transaction fee + 3% + $0.25 US payment processing + a $0.20 listing fee (renewed when an item sells). Offsite Ads can add 15% on ad-sourced orders and currency conversion adds 2.5%.',
      fee: function (p) { return R(p * 0.065 + p * 0.03 + 0.25 + 0.20); }
    },
    {
      key: 'gumroad_direct', name: 'Gumroad Direct', short: 'Gumroad Direct', rate: '10% + $0.50 + 2.9% + $0.30', kind: 'Merchant of record · your own link',
      sunset: false,
      note: 'Direct sales from your own links and profile: 10% + $0.50 platform fee plus card processing 2.9% + $0.30. After $20,000 in paid sales in a calendar month, new direct sales pay 5% + $0.50 instead of 10% + $0.50.',
      fee: function (p) { return R(R(p * 0.10 + 0.50) + R(p * 0.029 + 0.30)); }
    },
    {
      key: 'fiverr', name: 'Fiverr', short: 'Fiverr', rate: '20% seller commission', kind: 'Marketplace · brings buyers',
      sunset: false,
      note: 'Sellers earn 80% of the order amount, including Gig Extras and tips. Buyers pay a separate 5.5% service fee plus $3.50 on orders under $200 — that fee does not reduce your 80%.',
      fee: function (p) { return R(p * 0.20); }
    },
    {
      key: 'gumroad_discover', name: 'Gumroad Discover', short: 'Gumroad Discover', rate: '30% flat', kind: 'Marketplace · brings buyers',
      sunset: false,
      note: 'Flat 30% on Discover marketplace sales that includes all processing fees. No $0.50 charge, and the $20k volume rate does not apply.',
      fee: function (p) { return R(p * 0.30); }
    }
  ];

  /* Smallest price (rounded up to the cent) that leaves `target` after this platform's fee. */
  function priceForNet(pl, target) {
    if (!isFinite(target) || target <= 0) return null;
    var lo = 0.01, hi = Math.max(target * 10, 100);
    for (var i = 0; i < 60; i++) {
      var mid = (lo + hi) / 2;
      var net = mid - pl.fee(mid);
      if (net < target) lo = mid; else hi = mid;
    }
    return Math.ceil(hi * 100 - 1e-7) / 100;
  }

  var PF = { PLATFORMS: PLATFORMS };

  PF.calc = function (input) {
    var price = SHC.toNumber(input.price);
    var productCost = SHC.toNumber(input.productCost, 0);
    if (!isFinite(productCost) || productCost < 0) productCost = 0;
    var unitsMonth = (input.unitsMonth === '' || input.unitsMonth === null || input.unitsMonth === undefined)
      ? null : SHC.toNumber(input.unitsMonth, NaN);
    if (unitsMonth !== null && (!isFinite(unitsMonth) || unitsMonth < 0)) unitsMonth = null;

    var res = {
      ok: true, errors: [], warnings: [], info: [],
      price: price, productCost: productCost, unitsMonth: unitsMonth
    };

    if (!isFinite(price) || price <= 0) {
      res.ok = false;
      res.errors.push('Enter a sale price above $0.');
      return res;
    }

    var rows = PLATFORMS.map(function (pl, idx) {
      var fee = pl.fee(price);
      var net = R(price - fee - productCost);
      return {
        key: pl.key, name: pl.name, short: pl.short, rate: pl.rate, kind: pl.kind, sunset: pl.sunset, note: pl.note, order: idx,
        fee: fee, net: net, effectivePct: (fee / price) * 100, keepPct: (net / price) * 100,
        monthlyNet: unitsMonth !== null ? R(net * unitsMonth) : null,
        monthlyFees: unitsMonth !== null ? R(fee * unitsMonth) : null
      };
    });

    rows.sort(function (a, b) { return a.fee - b.fee || a.order - b.order; });

    var best = rows[0];
    var worst = rows[rows.length - 1];
    var targetBeforeCost = R(price - best.fee);

    /* what you would have to charge on each platform to keep the best platform's net */
    rows.forEach(function (row) {
      var pl = PLATFORMS.filter(function (p) { return p.key === row.key; })[0];
      row.chargeForSameNet = (row === best) ? price : priceForNet(pl, targetBeforeCost);
    });

    res.rows = rows;
    res.best = best;
    res.worst = worst;
    res.bestFee = best.fee;
    res.worstFee = worst.fee;
    res.spread = R(worst.fee - best.fee);
    res.bestNet = best.net;
    res.worstNet = worst.net;
    res.monthlySpread = unitsMonth !== null ? R((worst.fee - best.fee) * unitsMonth) : null;

    if (res.bestNet < 0) {
      res.warnings.push('Fees and product cost are bigger than the price at $' + price.toFixed(2) + '. Raise the price or lower your cost per sale.');
    } else if (price < 5) {
      res.warnings.push('At $' + price.toFixed(2) + ' the fixed per-sale fees ($0.30–$0.50) take a big share: Stripe keeps ' + fmt.pct(best.keepPct) + '. Bundling products above $15 brings the effective rate down fast.');
    }

    res.info.push('Lemon Squeezy closed new sign-ups in November 2026 and stops processing payments on March 31, 2027 — its 5% + $0.50 rate is shown for comparison only. Stripe Managed Payments is the merchant-of-record replacement from the same team.');
    res.info.push('Marketplace rows (Fiverr, Etsy, Gumroad Discover) include buyer traffic. Stripe, PayPal, Gumroad Direct and Stripe Managed Payments only charge a fee when you bring the buyer yourself.');

    return res;
  };

  /* ---------- UI ---------- */
  function init() {
    var root = document.getElementById('pf-tool');
    if (!root) return;
    var $ = function (id) { return document.getElementById(id); };
    var els = {
      price: $('pf-price'), cost: $('pf-cost'), units: $('pf-units'),
      alerts: $('pf-out-alerts'), hero: $('pf-out-hero'), breakdown: $('pf-out-breakdown'),
      stats: $('pf-out-stats'), table: $('pf-out-table')
    };

    function readInput() {
      return { price: els.price.value, productCost: els.cost.value, unitsMonth: els.units.value };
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
    function byKey(res, key) {
      for (var i = 0; i < res.rows.length; i++) if (res.rows[i].key === key) return res.rows[i];
      return null;
    }

    function render(res) {
      var alerts = '';
      res.errors.forEach(function (e) { alerts += callout('error', e); });
      res.warnings.forEach(function (w) { alerts += callout('warn', w); });

      if (!res.ok) {
        els.alerts.innerHTML = alerts;
        els.hero.innerHTML = '<p class="result-label">Lowest-fee platform</p><p class="result-value">—</p><p class="result-sub">Enter a sale price above to compare every platform.</p>';
        els.breakdown.innerHTML = ''; els.stats.innerHTML = ''; els.table.innerHTML = '';
        return;
      }

      var best = res.best, worst = res.worst;
      var stripe = byKey(res, 'stripe'), gumroadD = byKey(res, 'gumroad_direct'), fiverr = byKey(res, 'fiverr'), etsy = byKey(res, 'etsy');
      var hasUnits = res.unitsMonth !== null;

      els.hero.innerHTML =
        '<p class="result-label">Lowest fee on a ' + fmt.usd(res.price) + ' sale · ' + best.name + '</p>' +
        '<p class="result-value">' + fmt.usd(best.net) + '</p>' +
        '<p class="result-sub">Fee <strong>' + fmt.usd(best.fee) + '</strong> (' + fmt.pct(best.effectivePct) + ') · you keep <strong>' + fmt.pct(best.keepPct) + '</strong> of the price' + (res.productCost > 0 ? ' after ' + fmt.usd(res.productCost) + ' product cost' : '') + ' · highest fee costs <strong>' + fmt.usd(res.spread) + '</strong> more per sale</p>';

      var b = '';
      b += row('Sale price', fmt.usd(res.price));
      b += row('Lowest fee — ' + best.name + ' (' + best.rate + ')', fmt.usd(-best.fee), 'minus');
      if (res.productCost > 0) b += row('Product cost per sale', fmt.usd(-res.productCost), 'minus');
      b += row('Net per sale on ' + best.name, fmt.usd(best.net), '', '', 'total');
      b += row('Highest fee — ' + worst.name + ' (' + worst.rate + ')', fmt.usd(-worst.fee), 'minus');
      b += row('Net per sale on ' + worst.name, fmt.usd(worst.net));
      b += row('Fee spread per sale (best vs highest)', fmt.usd(res.spread));
      els.breakdown.innerHTML = b;

      var s = '';
      s += stat('Stripe fee', fmt.usd(stripe.fee), fmt.pct(stripe.effectivePct) + ' of the sale');
      s += stat('Gumroad Direct fee', fmt.usd(gumroadD.fee), fmt.pct(gumroadD.effectivePct) + ' of the sale');
      s += stat('Fiverr fee', fmt.usd(fiverr.fee), fmt.pct(fiverr.effectivePct) + ' seller commission');
      s += stat('Etsy fee', fmt.usd(etsy.fee), fmt.pct(etsy.effectivePct) + ' incl. $0.20 listing');
      if (hasUnits) {
        s += stat('Monthly net on ' + best.name + ' · ' + fmt.int(res.unitsMonth) + ' sales', fmt.usd(best.monthlyNet), fmt.usd(best.monthlyFees) + ' in fees per month', true);
        s += stat('Monthly net on ' + worst.name + ' · ' + fmt.int(res.unitsMonth) + ' sales', fmt.usd(worst.monthlyNet), 'you lose ' + fmt.usd(res.monthlySpread) + ' a month vs ' + best.name);
      } else {
        s += stat('Charge on Fiverr to keep ' + fmt.usd(res.price - best.fee), fmt.usd(fiverr.chargeForSameNet), 'instead of ' + fmt.usd(res.price) + ' — the 20% cut comes first');
        s += stat('Charge on Gumroad Direct to keep ' + fmt.usd(res.price - best.fee), fmt.usd(gumroadD.chargeForSameNet), 'instead of ' + fmt.usd(res.price) + ' — fees are 12.9% + $0.80');
      }
      els.stats.innerHTML = s;

      var head5 = hasUnits ? 'Monthly net (' + fmt.int(res.unitsMonth) + ' sales)' : 'Charge for same net';
      var trs = res.rows.map(function (r, i) {
        return '<tr' + (i === 0 ? ' class="best"' : '') + '>' +
          '<td><strong>' + r.short + '</strong><small>' + r.rate + '</small></td>' +
          '<td>' + fmt.usd(r.fee) + '<small>' + fmt.pct(r.effectivePct) + '</small></td>' +
          '<td>' + fmt.usd(r.net) + '</td>' +
          '<td>' + (hasUnits ? fmt.usd(r.monthlyNet) : fmt.usd(r.chargeForSameNet)) + '</td>' +
          '</tr>';
      }).join('');
      els.table.innerHTML =
        '<div class="table-scroll" style="margin-bottom:0"><table class="mini-table pf-table"><thead><tr><th>Platform at ' + fmt.usd(res.price) + '</th><th>Fee · eff.</th><th>Net / sale</th><th>' + head5 + '</th></tr></thead><tbody>' + trs + '</tbody></table></div>' +
        (res.productCost > 0 ? '<p class="hint">Net per sale subtracts ' + fmt.usd(res.productCost) + ' product cost in every row.</p>' : '') +
        '<p class="hint">⚠ Lemon Squeezy stops processing payments on March 31, 2027. Fees are per successful domestic-card transaction in USD, before income tax — check each platform’s fee page before pricing at volume.</p>' +
        res.info.map(function (x) { return callout('info', x); }).join('');
      els.alerts.innerHTML = alerts;
    }

    function update() {
      var res = PF.calc(readInput());
      render(res);
      window.__lastPfResult = res;
    }

    root.addEventListener('input', update);
    root.addEventListener('change', update);
    var reset = document.getElementById('pf-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        els.price.value = '40';
        els.cost.value = '0';
        els.units.value = '';
        update();
      });
    }
    update();
  }

  SHC.PF = PF;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
