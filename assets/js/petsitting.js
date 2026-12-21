/* Pet Sitting & Dog Walking Rate Calculator — pure math + UI binding
 * Pricing model (per visit, USD):
 *  - Total time = care time + (5 min × extra pets) + round-trip travel time
 *  - Labor = (total minutes ÷ 60) × target hourly rate
 *  - Standard quote = round up to the next $0.50 of (labor + vehicle/indirect cost + $5 × extra pets)
 *  - Holiday quote = round up to the next $0.50 of (standard raw × (1 + holiday % ÷ 100))
 *  - True hourly rate = (price charged − vehicle/indirect cost) ÷ total hours
 * Benchmarks checked December 2026:
 *  - Care.com / Pet Sitters International: 58% of sitters add a holiday surcharge, about half of those $5–$10 per visit
 *  - Independent sitters commonly charge 1.25×–2× on major holidays
 *  - Extra pets: +$5–$10 per visit is the common range (Rover metro reports ~$10–$14 per extra dog)
 */
(function () {
  'use strict';
  var SHC = (window.SHC = window.SHC || {});
  var R = SHC.round2;
  var fmt = SHC.fmt;

  var PS = {
    EXTRA_PET_MIN: 5,
    EXTRA_PET_FEE: 5,
    ROUND_STEP: 0.5,
    WEEKS_PER_MONTH: 52 / 12,
    TARGET_MAX: 500,
    CARE_MAX: 720,
    TRAVEL_MAX: 600,
    COST_MAX: 500,
    PETS_MAX: 20,
    HOLIDAY_MAX: 200,
    PRICE_MAX: 2000,
    VISITS_MAX: 200
  };

  PS.roundUpTo = function (value, step) {
    if (!isFinite(value) || value <= 0) return 0;
    return Math.ceil(value / step - 1e-9) * step;
  };

  function optionalNumber(value) {
    if (value === '' || value === null || value === undefined) return null;
    var n = SHC.toNumber(value, NaN);
    return n;
  }

  PS.calc = function (input) {
    var targetRate = SHC.toNumber(input.targetRate, NaN);
    var careMin = SHC.toNumber(input.careMin, NaN);
    var travelMin = SHC.toNumber(input.travelMin, 0);
    var vehicleCost = SHC.toNumber(input.vehicleCost, 0);
    var extraPetsIn = SHC.toNumber(input.extraPets, 0);
    var holidayPct = SHC.toNumber(input.holidayPct, 0);
    var currentPrice = optionalNumber(input.currentPrice);
    var visitsPerWeek = optionalNumber(input.visitsPerWeek);

    var res = { ok: true, errors: [], warnings: [] };

    if (!isFinite(targetRate) || targetRate <= 0) {
      res.errors.push('Enter a target hourly rate above $0 — what you want to earn per hour of real work.');
    } else if (targetRate > PS.TARGET_MAX) {
      res.errors.push('Target hourly rates above $' + PS.TARGET_MAX + '/hr are outside this calculator’s range.');
    }
    if (!isFinite(careMin) || careMin <= 0) {
      res.errors.push('Enter care time per visit of at least 1 minute.');
    } else if (careMin > PS.CARE_MAX) {
      res.errors.push('Care time is capped at ' + PS.CARE_MAX + ' minutes (12 hours) per visit.');
    }
    if (!isFinite(travelMin) || travelMin < 0) {
      res.errors.push('Travel time cannot be negative.');
    } else if (travelMin > PS.TRAVEL_MAX) {
      res.errors.push('Travel time is capped at ' + PS.TRAVEL_MAX + ' minutes per visit.');
    }
    if (!isFinite(vehicleCost) || vehicleCost < 0) {
      res.errors.push('Vehicle & indirect cost cannot be negative.');
    } else if (vehicleCost > PS.COST_MAX) {
      res.errors.push('Vehicle & indirect cost is capped at $' + PS.COST_MAX + ' per visit.');
    }
    if (!isFinite(extraPetsIn) || extraPetsIn < 0) {
      res.errors.push('Extra pets cannot be negative.');
    } else if (extraPetsIn > PS.PETS_MAX) {
      res.errors.push('This calculator handles up to ' + PS.PETS_MAX + ' extra pets per visit.');
    }
    if (!isFinite(holidayPct) || holidayPct < 0) {
      res.errors.push('Holiday surcharge cannot be negative — use 0% for regular days.');
    } else if (holidayPct > PS.HOLIDAY_MAX) {
      res.errors.push('Holiday surcharge is capped at ' + PS.HOLIDAY_MAX + '%.');
    }
    if (currentPrice !== null) {
      if (!isFinite(currentPrice) || currentPrice <= 0) {
        res.errors.push('Current visit price must be above $0 — or leave it blank to use the recommended quote.');
      } else if (currentPrice > PS.PRICE_MAX) {
        res.errors.push('Current visit price is capped at $' + fmt.int(PS.PRICE_MAX) + ' per visit.');
      }
    }
    if (visitsPerWeek !== null) {
      if (!isFinite(visitsPerWeek) || visitsPerWeek < 0) {
        res.errors.push('Visits per week cannot be negative.');
      } else if (visitsPerWeek > PS.VISITS_MAX) {
        res.errors.push('Visits per week is capped at ' + PS.VISITS_MAX + '.');
      }
    }

    if (res.errors.length) {
      res.ok = false;
      res.targetRate = isFinite(targetRate) ? targetRate : null;
      res.careMin = isFinite(careMin) ? careMin : null;
      res.travelMin = isFinite(travelMin) ? travelMin : 0;
      res.vehicleCost = isFinite(vehicleCost) ? vehicleCost : 0;
      res.extraPets = isFinite(extraPetsIn) ? extraPetsIn : 0;
      res.holidayPct = isFinite(holidayPct) ? holidayPct : 0;
      res.currentPrice = currentPrice;
      res.visitsPerWeek = visitsPerWeek;
      return res;
    }

    var extraPets = Math.round(extraPetsIn);
    var extraMin = extraPets * PS.EXTRA_PET_MIN;
    var careTotalMin = careMin + extraMin;
    var totalMin = careTotalMin + travelMin;
    var hours = totalMin / 60;
    var labor = hours * targetRate;
    var extraPetFee = extraPets * PS.EXTRA_PET_FEE;
    var baseRaw = labor + vehicleCost + extraPetFee;
    var standardQuote = PS.roundUpTo(baseRaw, PS.ROUND_STEP);
    var holidayRaw = baseRaw * (1 + holidayPct / 100);
    var holidayQuote = holidayPct > 0 ? PS.roundUpTo(holidayRaw, PS.ROUND_STEP) : standardQuote;
    var holidayAt25 = PS.roundUpTo(baseRaw * 1.25, PS.ROUND_STEP);
    var holidayActive = holidayPct > 0;
    var recommendedQuote = holidayActive ? holidayQuote : standardQuote;

    var priceSource = 'quote';
    var effectivePrice = recommendedQuote;
    if (currentPrice !== null) {
      priceSource = 'current';
      effectivePrice = currentPrice;
    }
    var netPerVisit = effectivePrice - vehicleCost;
    var trueHourly = netPerVisit / hours;
    var quoteHourly = (recommendedQuote - vehicleCost) / hours;
    var gap = effectivePrice - recommendedQuote;

    res.targetRate = targetRate;
    res.careMin = careMin;
    res.travelMin = travelMin;
    res.vehicleCost = vehicleCost;
    res.extraPets = extraPets;
    res.holidayPct = holidayPct;
    res.currentPrice = currentPrice;
    res.visitsPerWeek = visitsPerWeek;

    res.extraMin = extraMin;
    res.careTotalMin = careTotalMin;
    res.totalMin = totalMin;
    res.hours = hours;
    res.labor = R(labor);
    res.extraPetFee = extraPetFee;
    res.baseRaw = R(baseRaw);
    res.standardQuote = standardQuote;
    res.holidayRaw = R(holidayRaw);
    res.holidayQuote = holidayQuote;
    res.holidayAt25 = holidayAt25;
    res.holidayActive = holidayActive;
    res.recommendedQuote = recommendedQuote;
    res.holidayPremium = R(recommendedQuote - standardQuote);
    res.priceSource = priceSource;
    res.effectivePrice = effectivePrice;
    res.netPerVisit = R(netPerVisit);
    res.trueHourly = R(trueHourly);
    res.quoteHourly = R(quoteHourly);
    res.gap = R(gap);

    if (visitsPerWeek !== null && visitsPerWeek > 0) {
      var visitsMonth = visitsPerWeek * PS.WEEKS_PER_MONTH;
      res.visitsMonth = visitsMonth;
      res.monthlyGross = R(visitsMonth * recommendedQuote);
      res.monthlyCosts = R(visitsMonth * vehicleCost);
      res.monthlyNet = R(visitsMonth * (recommendedQuote - vehicleCost));
      res.monthlyHours = R(visitsMonth * hours);
    } else {
      res.visitsMonth = null;
      res.monthlyGross = null;
      res.monthlyCosts = null;
      res.monthlyNet = null;
      res.monthlyHours = null;
    }

    if (holidayActive && holidayPct > 100) {
      res.warnings.push('A holiday surcharge above 100% is unusual — most independent sitters stay between 25% and 50% (1.25×–2× the regular rate).');
    }
    if (travelMin > careMin) {
      res.warnings.push('Your round-trip drive (' + fmt.num(travelMin, 0) + ' min) is longer than your care time (' + fmt.num(careMin, 0) + ' min). Group nearby visits or add a travel fee — otherwise much of your paid hour goes to driving.');
    }
    if (currentPrice !== null && currentPrice < vehicleCost) {
      res.warnings.push('Your current $' + currentPrice.toFixed(2) + ' price does not even cover the $' + vehicleCost.toFixed(2) + ' vehicle & indirect cost — your true hourly rate is negative.');
    }
    return res;
  };

  /* ---------- UI ---------- */
  function init() {
    var root = document.getElementById('ps-tool');
    if (!root) return;

    var $ = function (id) { return document.getElementById(id); };
    var els = {
      target: $('ps-target'), care: $('ps-care'), travel: $('ps-travel'), cost: $('ps-cost'),
      pets: $('ps-pets'), holiday: $('ps-holiday'), price: $('ps-price'), visits: $('ps-visits'),
      alerts: $('ps-out-alerts'), hero: $('ps-out-hero'), stats: $('ps-out-stats'),
      breakdown: $('ps-out-breakdown'), compare: $('ps-out-compare')
    };
    var holidayButtons = Array.prototype.slice.call(root.querySelectorAll('[data-holiday-preset]'));

    function markHoliday(value) {
      holidayButtons.forEach(function (b) {
        var v = Number(b.getAttribute('data-holiday-preset'));
        b.setAttribute('aria-pressed', Math.abs(v - value) < 1e-9 ? 'true' : 'false');
      });
    }

    function readInput() {
      return {
        targetRate: els.target.value,
        careMin: els.care.value,
        travelMin: els.travel.value,
        vehicleCost: els.cost.value,
        extraPets: els.pets.value,
        holidayPct: els.holiday.value,
        currentPrice: els.price.value,
        visitsPerWeek: els.visits.value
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

    function mins(v) {
      return fmt.num(v, v % 1 === 0 ? 0 : 1) + ' min';
    }

    function render(res) {
      var alerts = '';
      res.errors.forEach(function (e) { alerts += callout('error', e); });
      res.warnings.forEach(function (w) { alerts += callout('warn', w); });
      els.alerts.innerHTML = alerts;

      if (!res.ok) {
        els.hero.innerHTML = '<p class="result-label">Recommended quote</p><p class="result-value">—</p><p class="result-sub">Fix the inputs above to see your quote and true hourly rate.</p>';
        els.stats.innerHTML = '';
        els.breakdown.innerHTML = '';
        els.compare.innerHTML = '';
        return;
      }

      var visitLabel = res.holidayActive
        ? 'Holiday visit (+' + fmt.num(res.holidayPct, res.holidayPct % 1 === 0 ? 0 : 1) + '%)'
        : 'Standard visit';
      var sub = 'True hourly rate <strong>' + fmt.usd(res.trueHourly) + '/hr</strong> ';
      if (res.priceSource === 'current') {
        sub += 'at your current ' + fmt.usd(res.currentPrice) + ' price, after ' + fmt.usd(res.vehicleCost) + ' costs over ' + mins(res.totalMin) + ' incl. travel';
      } else {
        sub += 'at this quote after ' + fmt.usd(res.vehicleCost) + ' costs over ' + mins(res.totalMin) + ' incl. travel';
      }
      if (res.holidayActive) {
        sub += '<br>Standard visit quote: <strong>' + fmt.usd(res.standardQuote) + '</strong> · holiday adds ' + fmt.usd(res.holidayPremium);
      }
      els.hero.innerHTML =
        '<p class="result-label">Recommended quote · ' + visitLabel + '</p>' +
        '<p class="result-value">' + fmt.usd(res.recommendedQuote) + '</p>' +
        '<p class="result-sub">' + sub + '</p>';

      /* breakdown */
      var b = '';
      b += row('Target hourly rate', fmt.usd(res.targetRate) + '/hr', '', 'what you want to earn per hour of real work');
      b += row('Care time', mins(res.careMin), '', 'first pet — feeding, walking, play, litter, meds');
      if (res.extraPets > 0) {
        b += row('Extra pet care (' + res.extraPets + ' × ' + PS.EXTRA_PET_MIN + ' min)', mins(res.extraMin), '', 'each additional pet adds ' + PS.EXTRA_PET_MIN + ' minutes');
      }
      b += row('Round-trip travel time', mins(res.travelMin), '', 'driving to the home and back');
      b += row('Total time per visit', mins(res.totalMin) + ' (' + fmt.num(res.hours, 2) + ' hr)');
      b += row('Labor at target rate', fmt.usd(res.labor), '', fmt.num(res.hours, 2) + ' hr × ' + fmt.usd(res.targetRate) + '/hr');
      b += row('Vehicle &amp; indirect costs', '+ ' + fmt.usd(res.vehicleCost), '', 'fuel, wear, insurance, phone, software');
      if (res.extraPets > 0) {
        b += row('Extra pet add-on (' + res.extraPets + ' × ' + fmt.usd(PS.EXTRA_PET_FEE) + ')', '+ ' + fmt.usd(res.extraPetFee), '', 'covers extra supplies, scooping and cleaning');
      }
      b += row('Standard visit quote', fmt.usd(res.standardQuote), '', 'rounded up to the next $0.50 from ' + fmt.usd(res.baseRaw));
      if (res.holidayActive) {
        b += row('Holiday surcharge (+' + fmt.num(res.holidayPct, res.holidayPct % 1 === 0 ? 0 : 1) + '%)', '+ ' + fmt.usd(res.holidayPremium), '', 'applied to labor, costs and extra pet add-on');
      }
      b += row(res.holidayActive ? 'Recommended quote · holiday visit' : 'Recommended quote · standard visit', fmt.usd(res.recommendedQuote), '', res.holidayActive ? 'rounded up to the next $0.50 from ' + fmt.usd(res.holidayRaw) : '', 'total');
      els.breakdown.innerHTML = b;

      /* stats */
      var s = '';
      s += stat('True hourly rate', fmt.usd(res.trueHourly) + '/hr',
        res.priceSource === 'current'
          ? 'at your current ' + fmt.usd(res.currentPrice) + ' price · after costs'
          : 'at the recommended quote · after costs', true);
      s += stat('Total time per visit', mins(res.totalMin),
        fmt.num(res.careMin, 0) + ' care + ' + fmt.num(res.extraMin, 0) + ' extra pets + ' + fmt.num(res.travelMin, 0) + ' travel');
      s += stat('Net per visit after costs', fmt.usd(res.netPerVisit),
        fmt.usd(res.effectivePrice) + ' − ' + fmt.usd(res.vehicleCost) + ' vehicle &amp; indirect');
      if (res.holidayActive) {
        s += stat('Holiday visit (+' + fmt.num(res.holidayPct, 0) + '%)', fmt.usd(res.holidayQuote),
          'standard visit ' + fmt.usd(res.standardQuote));
      } else {
        s += stat('Holiday quote at +25%', fmt.usd(res.holidayAt25),
          'example: same visit on a major holiday');
      }
      if (res.visitsMonth !== null) {
        s += stat('Visits per month', fmt.num(res.visitsMonth, 1), fmt.num(res.visitsPerWeek, 1) + ' visits/week × 4.33 weeks');
        s += stat('Monthly take-home', fmt.usd(res.monthlyNet), 'after ' + fmt.usd(res.monthlyCosts) + ' costs · ' + fmt.num(res.monthlyHours, 1) + ' hr');
      }
      els.stats.innerHTML = s;

      /* current price comparison */
      if (res.priceSource === 'current') {
        var cmp = '';
        if (res.currentPrice >= res.recommendedQuote - 0.005) {
          cmp += callout('info', '<strong>Your current ' + fmt.usd(res.currentPrice) + ' price</strong> is at or above the ' + fmt.usd(res.recommendedQuote) + ' recommended quote. After ' + fmt.usd(res.vehicleCost) + ' costs you keep ' + fmt.usd(res.netPerVisit) + ' per visit — <strong>' + fmt.usd(res.trueHourly) + '/hr</strong> over ' + mins(res.totalMin) + '.');
        } else {
          cmp += callout('warn', '<strong>Your current ' + fmt.usd(res.currentPrice) + ' price</strong> leaves ' + fmt.usd(res.netPerVisit) + ' per visit after ' + fmt.usd(res.vehicleCost) + ' costs — <strong>' + fmt.usd(res.trueHourly) + '/hr</strong>. That is ' + fmt.usd(Math.abs(res.gap)) + ' below the ' + fmt.usd(res.recommendedQuote) + ' quote that pays your ' + fmt.usd(res.targetRate) + '/hr target.');
        }
        els.compare.innerHTML = cmp;
      } else {
        els.compare.innerHTML = '';
      }
    }

    function update() {
      var res = PS.calc(readInput());
      render(res);
      window.__lastPetSittingResult = res;
    }

    root.addEventListener('input', function (e) {
      if (e.target === els.holiday) markHoliday(SHC.toNumber(els.holiday.value, NaN));
      update();
    });
    root.addEventListener('change', update);

    holidayButtons.forEach(function (b) {
      b.addEventListener('click', function () {
        var v = Number(b.getAttribute('data-holiday-preset'));
        els.holiday.value = String(v);
        markHoliday(v);
        update();
      });
    });

    var reset = document.getElementById('ps-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        els.target.value = '25';
        els.care.value = '30';
        els.travel.value = '20';
        els.cost.value = '4';
        els.pets.value = '0';
        els.holiday.value = '0';
        els.price.value = '';
        els.visits.value = '';
        markHoliday(0);
        update();
      });
    }

    markHoliday(SHC.toNumber(els.holiday.value, NaN));
    update();
  }

  SHC.PETSIT = PS;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
