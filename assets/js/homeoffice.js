/* Freelance Home Office Deduction Calculator 2026 — pure math + UI binding
 *
 * 2026 rules (IRS Publication 587; Rev. Proc. 2013-13; Instructions for Schedule C line 30):
 *  - Simplified method: $5 per square foot of regularly and exclusively used space, capped at 300 sq ft → max $1,500.
 *    No Form 8829, no depreciation, and the deduction cannot exceed the business's gross income (excess is lost, not carried over).
 *  - Regular method (Form 8829): business-use percentage = office sq ft ÷ home sq ft, applied to indirect home costs
 *    (rent or mortgage interest, property tax, insurance, utilities, internet, repairs & maintenance), plus direct office costs.
 *    Depreciation on an owned home office is straight-line over 39 years (nonresidential real property).
 *  - The deduction cannot create or increase a business loss — expenses above the gross income limit carry over (regular method).
 *  - Self-employed tax saving = deduction × (marginal income tax rate + 15.3% × 92.35% SE tax = 14.13% while under the $184,500 SS wage base).
 */
(function () {
  'use strict';
  var SHC = (window.SHC = window.SHC || {});
  var R = SHC.round2;
  var fmt = SHC.fmt;

  var HO = {
    YEAR: 2026,
    SIMPLIFIED_RATE: 5,
    SIMPLIFIED_MAX_SQFT: 300,
    SIMPLIFIED_MAX: 1500,
    DEPRECIATION_YEARS: 39,
    SE_EFFECTIVE: 0.153 * 0.9235, // 14.1296%
    MAX_SQFT: 20000,
    MAX_EXPENSE: 500000
  };

  HO.calc = function (input) {
    var officeSqft = SHC.toNumber(input.officeSqft, NaN);
    var homeSqft = SHC.toNumber(input.homeSqft, NaN);
    var rent = SHC.toNumber(input.rent, 0);
    var propTax = SHC.toNumber(input.propTax, 0);
    var insurance = SHC.toNumber(input.insurance, 0);
    var utilities = SHC.toNumber(input.utilities, 0);
    var internet = SHC.toNumber(input.internet, 0);
    var repairs = SHC.toNumber(input.repairs, 0);
    var direct = SHC.toNumber(input.directExpenses, 0);
    var homeValue = SHC.toNumber(input.homeValue, 0);
    var landValue = SHC.toNumber(input.landValue, 0);
    var grossIncomeIn = input.grossIncome === '' || input.grossIncome === null || input.grossIncome === undefined ? null : SHC.toNumber(input.grossIncome, NaN);
    var ratePct = SHC.toNumber(input.marginalRate, NaN);
    var seApplies = input.seApplies === true || input.seApplies === 'true' || input.seApplies === 'yes' || input.seApplies === undefined;
    var res = { ok: true, errors: [], warnings: [] };

    if (isNaN(officeSqft) || officeSqft <= 0) res.errors.push('Enter the square footage of your home office (must be above 0).');
    else if (officeSqft > HO.MAX_SQFT) res.errors.push('Office square footage above ' + fmt.int(HO.MAX_SQFT) + ' is outside this calculator’s range.');
    if (isNaN(homeSqft) || homeSqft <= 0) res.errors.push('Enter your home’s total square footage.');
    else if (homeSqft > 100000) res.errors.push('Home square footage above 100,000 is outside this calculator’s range.');
    if (isFinite(officeSqft) && isFinite(homeSqft) && officeSqft > homeSqft) res.errors.push('The office cannot be larger than the whole home (' + fmt.int(homeSqft) + ' sq ft).');
    [['rent', rent], ['propTax', propTax], ['insurance', insurance], ['utilities', utilities], ['internet', internet], ['repairs', repairs], ['directExpenses', direct], ['homeValue', homeValue], ['landValue', landValue]].forEach(function (pair) {
      if (isNaN(pair[1]) || pair[1] < 0) res.errors.push('Home cost figures cannot be negative.');
      else if (pair[1] > HO.MAX_EXPENSE && pair[0] !== 'homeValue' && pair[0] !== 'landValue') res.errors.push('A single home cost above $500,000 is outside this calculator’s range.');
    });
    if (homeValue > 0 && landValue >= homeValue) res.errors.push('Land value must be less than the home value (land is not depreciable).');
    if (grossIncomeIn !== null && (isNaN(grossIncomeIn) || grossIncomeIn < 0)) res.errors.push('Business gross income must be $0 or more — or leave it blank if you do not want the income cap.');
    if (isNaN(ratePct) || ratePct < 0 || ratePct > 60) res.errors.push('Enter a marginal income tax rate between 0% and 60%.');

    res.officeSqft = isFinite(officeSqft) ? officeSqft : 0;
    res.homeSqft = isFinite(homeSqft) ? homeSqft : 0;
    res.rent = isFinite(rent) ? rent : 0; res.propTax = isFinite(propTax) ? propTax : 0;
    res.insurance = isFinite(insurance) ? insurance : 0; res.utilities = isFinite(utilities) ? utilities : 0;
    res.internet = isFinite(internet) ? internet : 0; res.repairs = isFinite(repairs) ? repairs : 0;
    res.directExpenses = isFinite(direct) ? direct : 0;
    res.homeValue = isFinite(homeValue) ? homeValue : 0; res.landValue = isFinite(landValue) ? landValue : 0;
    res.grossIncome = grossIncomeIn; res.ratePct = isFinite(ratePct) ? ratePct : 0; res.seApplies = seApplies;
    if (res.errors.length) { res.ok = false; return res; }

    var pct = res.officeSqft / res.homeSqft;
    var depreciableBasis = Math.max(0, res.homeValue - res.landValue);
    var depreciation = depreciableBasis > 0 ? depreciableBasis * pct / HO.DEPRECIATION_YEARS : 0;
    var indirect = res.rent + res.propTax + res.insurance + res.utilities + res.internet + res.repairs + depreciation;
    var regularRaw = indirect * pct + res.directExpenses;
    var simplifiedSqft = Math.min(res.officeSqft, HO.SIMPLIFIED_MAX_SQFT);
    var simplifiedRaw = HO.SIMPLIFIED_RATE * simplifiedSqft;

    var simplified = simplifiedRaw;
    var regular = regularRaw;
    var capped = res.grossIncome !== null;
    if (capped) {
      simplified = Math.min(simplifiedRaw, res.grossIncome);
      regular = Math.min(regularRaw, res.grossIncome);
    }

    var recommended;
    var method;
    if (regular > simplified + 0.005) { recommended = regular; method = 'regular'; }
    else if (simplified > regular + 0.005) { recommended = simplified; method = 'simplified'; }
    else { recommended = simplified; method = 'simplified'; }
    var difference = R(Math.abs(regular - simplified));

    var taxRate = res.ratePct / 100;
    var seRate = res.seApplies ? HO.SE_EFFECTIVE : 0;
    var combinedRate = taxRate + seRate;
    var taxSaving = R(recommended * combinedRate);
    var incomeTaxSaving = R(recommended * taxRate);
    var seTaxSaving = R(recommended * seRate);
    var monthly = R(recommended / 12);

    res.businessPct = pct;
    res.depreciation = R(depreciation);
    res.indirectTotal = R(indirect);
    res.regularRaw = R(regularRaw);
    res.simplifiedRaw = R(simplifiedRaw);
    res.simplifiedSqft = simplifiedSqft;
    res.simplified = R(simplified);
    res.regular = R(regular);
    res.capped = capped;
    res.capApplied = capped && (simplifiedRaw > res.grossIncome || regularRaw > res.grossIncome);
    res.cappedBy = capped ? R(Math.max(0, (method === 'regular' ? regularRaw : simplifiedRaw) - recommended)) : 0;
    res.recommended = R(recommended);
    res.method = method;
    res.methodName = method === 'regular' ? 'Regular method (Form 8829)' : 'Simplified method';
    res.difference = difference;
    res.combinedRate = combinedRate;
    res.taxSaving = taxSaving;
    res.incomeTaxSaving = incomeTaxSaving;
    res.seTaxSaving = seTaxSaving;
    res.monthly = monthly;

    if (res.officeSqft > HO.SIMPLIFIED_MAX_SQFT) {
      res.warnings.push('Your office is ' + fmt.int(res.officeSqft) + ' sq ft — the simplified method only pays for the first 300 sq ft ($1,500 max), so the regular method matters even more at this size.');
    }
    if (pct > 0.30) {
      res.warnings.push('Your office is ' + fmt.pct(pct * 100, 1) + ' of your home. That is allowed, but it gets extra scrutiny — measure carefully and keep a floor plan.');
    }
    if (depreciation > 0) {
      res.warnings.push('The regular method includes <strong>' + fmt.usd(res.depreciation, 0) + '</strong> of home-office depreciation this year. Depreciation lowers your basis and is recaptured as taxable gain (up to 25%) when you sell — the simplified method has no recapture. Many owners still come out ahead, but mention it to your tax preparer.');
    }
    if (res.capApplied) {
      res.warnings.push('Your home-office deduction is limited to your business gross income (' + fmt.usd(res.grossIncome, 0) + '). ' + fmt.usd(res.cappedBy, 0) + ' above the limit is lost under the simplified method, or carried over to next year under the regular method.');
    }
    if (res.rent > 0 && res.homeValue === 0) {
      res.warnings.push('You entered rent and no home value, so no depreciation is included — that is correct for a renter. If you own and pay mortgage interest instead of rent, put the interest in the same field and add your home value to include depreciation.');
    }
    if (res.grossIncome === null) {
      res.warnings.push('We assumed your business income is high enough to use the full deduction. Add your Schedule C gross income under ‘Advanced’ to check the income limit.');
    }
    if (!res.seApplies) {
      res.warnings.push('Self-employment tax saving is turned off, so only the income-tax saving is counted (for example, if you also have W-2 wages that already exceed the Social Security wage base).');
    }
    return res;
  };

  /* ---------- UI ---------- */
  function init() {
    var root = document.getElementById('ho-tool');
    if (!root) return;
    var $ = function (id) { return document.getElementById(id); };
    var els = {
      office: $('ho-office'), home: $('ho-home'), rent: $('ho-rent'), propTax: $('ho-prop-tax'),
      insurance: $('ho-insurance'), utilities: $('ho-utilities'), internet: $('ho-internet'),
      repairs: $('ho-repairs'), direct: $('ho-direct'), homeValue: $('ho-home-value'),
      landValue: $('ho-land-value'), gross: $('ho-gross'), rate: $('ho-rate'), se: $('ho-se'),
      alerts: $('ho-out-alerts'), hero: $('ho-out-hero'), stats: $('ho-out-stats'),
      breakdown: $('ho-out-breakdown'), compare: $('ho-out-compare')
    };
    function readInput() {
      return {
        officeSqft: els.office.value, homeSqft: els.home.value, rent: els.rent.value,
        propTax: els.propTax.value, insurance: els.insurance.value, utilities: els.utilities.value,
        internet: els.internet.value, repairs: els.repairs.value, directExpenses: els.direct.value,
        homeValue: els.homeValue.value, landValue: els.landValue.value, grossIncome: els.gross.value,
        marginalRate: els.rate.value, seApplies: els.se.checked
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
        els.hero.innerHTML = '<p class="result-label">Your 2026 home office deduction</p><p class="result-value">—</p><p class="result-sub">Fix the inputs above to compare the simplified and regular methods.</p>';
        els.stats.innerHTML = ''; els.breakdown.innerHTML = ''; els.compare.innerHTML = '';
        return;
      }

      els.hero.innerHTML =
        '<p class="result-label">Recommended deduction · ' + res.methodName + '</p>' +
        '<p class="result-value">' + fmt.usd(res.recommended, 0) + '</p>' +
        '<p class="result-sub">' + fmt.pct(res.businessPct * 100, 1) + ' of your home (' + fmt.int(res.officeSqft) + ' ÷ ' + fmt.int(res.homeSqft) + ' sq ft) — worth about <strong>' + fmt.usd(res.taxSaving, 0) + '</strong> in tax (' + fmt.usd(res.monthly, 0) + '/month).<br>Simplified: <strong>' + fmt.usd(res.simplified, 0) + '</strong> · Regular: <strong>' + fmt.usd(res.regular, 0) + '</strong> · the better method is worth ' + fmt.usd(res.difference, 0) + ' more.</p>';

      var b = '';
      b += row('Office / home size', fmt.int(res.officeSqft) + ' ÷ ' + fmt.int(res.homeSqft) + ' sq ft', '', 'business-use percentage ' + fmt.pct(res.businessPct * 100, 2));
      b += row('Simplified method: ' + fmt.int(res.simplifiedSqft) + ' sq ft × $5', fmt.usd(res.simplifiedRaw, 0), '', 'capped at 300 sq ft ($1,500) — no receipts, no Form 8829');
      b += row('Regular method: total home costs', fmt.usd(res.indirectTotal, 0), '', 'rent/interest + property tax + insurance + utilities + internet + repairs' + (res.depreciation > 0 ? ' + depreciation ' + fmt.usd(res.depreciation, 0) : ''));
      b += row('Regular method: business share (' + fmt.pct(res.businessPct * 100, 1) + ')', fmt.usd(res.indirectTotal * res.businessPct, 0), '', fmt.usd(res.indirectTotal, 0) + ' × ' + fmt.pct(res.businessPct * 100, 1));
      if (res.directExpenses > 0) b += row('Direct office expenses', '+ ' + fmt.usd(res.directExpenses, 0), '', 'paint, repairs or supplies used only in the office');
      b += row('Regular method total', fmt.usd(res.regularRaw, 0), '', res.depreciation > 0 ? 'includes ' + fmt.usd(res.depreciation, 0) + '/yr depreciation over 39 years' : 'no depreciation included');
      if (res.capped) b += row('Gross income limit', fmt.usd(res.grossIncome, 0), '', res.capApplied ? 'deduction capped at business income' : 'not binding — income is high enough');
      b += row(res.methodName + ' deduction', fmt.usd(res.recommended, 0), '', res.method === 'regular' ? 'goes on Schedule C line 30 with Form 8829' : 'goes on Schedule C line 30, simplified-method box', 'total');
      els.breakdown.innerHTML = b;

      var s = '';
      s += stat('Recommended deduction', fmt.usd(res.recommended, 0), res.methodName, true);
      s += stat('Simplified method', fmt.usd(res.simplified, 0), fmt.int(res.simplifiedSqft) + ' sq ft × $5 · max $1,500');
      s += stat('Regular method', fmt.usd(res.regular, 0), res.capped && res.capApplied ? 'capped by business income' : 'actual costs × business %');
      s += stat('Estimated tax saving', fmt.usd(res.taxSaving, 0), fmt.usd(res.incomeTaxSaving, 0) + ' income tax + ' + fmt.usd(res.seTaxSaving, 0) + ' SE tax');
      s += stat('Monthly benefit', fmt.usd(res.monthly, 0), 'worth about ' + fmt.usd(res.monthly, 0) + ' a month');
      s += stat('Method advantage', fmt.usd(res.difference, 0), res.method === 'regular' ? 'regular beats simplified' : 'simplified beats regular');
      els.stats.innerHTML = s;

      var c = '';
      if (res.method === 'simplified') {
        c += callout('info', '<strong>The simplified method wins here</strong> by ' + fmt.usd(res.difference, 0) + '. It takes 30 seconds to claim, needs no Form 8829, and avoids depreciation recapture when you sell your home. If your home costs or office share grow, re-run the numbers — the regular method takes over at higher rent, mortgage interest or utilities.');
      } else {
        c += callout('info', '<strong>The regular method wins here</strong> by ' + fmt.usd(res.difference, 0) + ' — mostly because your actual home costs × ' + fmt.pct(res.businessPct * 100, 1) + ' beat the $5/sq ft cap' + (res.depreciation > 0 ? ', including ' + fmt.usd(res.depreciation, 0) + ' of depreciation' : '') + '. You will need Form 8829 and receipts, and only the business share is deducted.');
      }
      c += callout('warn', '<strong>The test that matters most:</strong> the space must be used <strong>regularly and exclusively</strong> for business, and be your principal place of business (or a place you meet clients). A desk in the spare bedroom used for Netflix fails the exclusive-use test — and the whole deduction falls with it.');
      els.compare.innerHTML = c;
    }

    function update() {
      var res = HO.calc(readInput());
      render(res);
      window.__lastHomeOfficeResult = res;
    }

    root.addEventListener('input', update);
    root.addEventListener('change', update);
    var reset = document.getElementById('ho-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        els.office.value = '150'; els.home.value = '1500'; els.rent.value = '18000'; els.propTax.value = '4000';
        els.insurance.value = '1500'; els.utilities.value = '3000'; els.internet.value = '900'; els.repairs.value = '600';
        els.direct.value = '0'; els.homeValue.value = '0'; els.landValue.value = '0'; els.gross.value = '';
        els.rate.value = '22'; els.se.checked = true;
        update();
      });
    }
    update();
  }

  SHC.HOMEOFFICE = HO;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
