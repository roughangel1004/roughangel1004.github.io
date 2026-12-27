/* Quarterly Estimated Tax Deadline Calculator 2026–2027 — pure math + UI binding
 *
 * 2026/2027 IRS rules checked 2026-12-27:
 *  - 2026 tax-year estimated tax dates (2026 Form 1040-ES): Apr 15, Jun 15, Sep 15, 2026 and Jan 15, 2027.
 *    No Jan 15, 2027 payment if the 2026 return is filed by Feb 1, 2027 with the balance paid.
 *  - 2027 tax-year dates (IRS Pub. 509 (2027)): Apr 15, Jun 15, Sep 15, 2027 and Jan 18, 2028
 *    (Jan 15, 2028 is a Saturday; Jan 17 is MLK Day). Skipped if the 2027 return is filed by Jan 31, 2028.
 *  - Safe harbor (IRC §6654; 2026 Form 1040-ES): required annual payment = smaller of
 *      90% of current-year tax, or 100% of prior-year tax (110% when prior-year AGI > $150,000; $75,000 MFS).
 *    Withholding is treated as paid ratably. No payments required if the balance due after withholding < $1,000.
 *  - Underpayment interest (IRC §6621, compounded daily) by calendar quarter:
 *      2026 Q1 7% (Rev. Rul. 2025-22) · Q2 6% (IRB 2026-8) · Q3 7% (Rev. Rul. 2026-10) · Q4 7% (IRB 2026-36)
 *      2027 Q1 8% (Rev. Rul. 2026-25 / IR-2026-144) · later 2027 quarters not announced → estimate assumes 8%.
 * This is an educational estimate, not tax advice.
 */
(function () {
  'use strict';

  var SHC = (window.SHC = window.SHC || {});
  var R = SHC.round2;
  var fmt = SHC.fmt;

  var QTAX = {
    YEAR: 2026,
    MIN_OWED: 1000,
    HIGH_AGI_THRESHOLD: 150000,
    HIGH_AGI_THRESHOLD_MFS: 75000,
    DEFAULT_RATE_PCT: 8,
    RATES: { '2026-1': 7, '2026-2': 6, '2026-3': 7, '2026-4': 7, '2027-1': 8 },
    YEARS: {
      '2026': {
        label: '2026 tax year',
        priorLabel: '2025',
        dates: ['2026-04-15', '2026-06-15', '2026-09-15', '2027-01-15'],
        periods: ['Jan 1 – Mar 31, 2026', 'Apr 1 – May 31, 2026', 'Jun 1 – Aug 31, 2026', 'Sep 1 – Dec 31, 2026'],
        skipNote: 'No January 15, 2027 payment is required if you file your 2026 return by February 1, 2027 and pay the entire balance due.'
      },
      '2027': {
        label: '2027 tax year',
        priorLabel: '2026',
        dates: ['2027-04-15', '2027-06-15', '2027-09-15', '2028-01-18'],
        periods: ['Jan 1 – Mar 31, 2027', 'Apr 1 – May 31, 2027', 'Jun 1 – Aug 31, 2027', 'Sep 1 – Dec 31, 2027'],
        skipNote: 'The 4th date is January 18, 2028 (Jan 15 is a Saturday; Jan 17 is MLK Day). It can be skipped if you file your 2027 return by January 31, 2028 and pay in full.'
      }
    }
  };

  function parseISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return d;
  }
  function daysBetween(a, b) { return Math.round((b.getTime() - a.getTime()) / 86400000); }
  function isoOf(d) { return d.toISOString().slice(0, 10); }
  function monthName(m) { return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m]; }
  function monthShort(m) { return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m]; }
  function prettyDate(d) { return monthName(d.getUTCMonth()) + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear(); }
  function shortDate(d) { return monthShort(d.getUTCMonth()) + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear(); }

  function quarterEndExclusive(d) {
    var y = d.getUTCFullYear();
    var q = Math.floor(d.getUTCMonth() / 3) + 1;
    return new Date(Date.UTC(y, q * 3, 1)); // first day of the next quarter
  }
  function rateForQuarter(y, q) {
    var k = y + '-' + q;
    if (QTAX.RATES[k] !== undefined) return { rate: QTAX.RATES[k] / 100, assumed: false };
    return { rate: QTAX.DEFAULT_RATE_PCT / 100, assumed: true };
  }
  function interestFactor(start, end) {
    var f = 1, assumed = false, segments = [], d = start;
    var guard = 0;
    while (d < end && guard < 60) {
      guard++;
      var y = d.getUTCFullYear();
      var q = Math.floor(d.getUTCMonth() / 3) + 1;
      var next = quarterEndExclusive(d);
      var stop = next < end ? next : end;
      var days = daysBetween(d, stop);
      var rr = rateForQuarter(y, q);
      f *= Math.pow(1 + rr.rate / 365, days);
      if (rr.assumed) assumed = true;
      segments.push({ year: y, quarter: q, days: days, ratePct: rr.rate * 100, assumed: rr.assumed });
      d = stop;
    }
    return { factor: f, assumed: assumed, segments: segments };
  }

  QTAX.calc = function (input) {
    var year = String(input.taxYear || '2026') === '2027' ? '2027' : '2026';
    var cfg = QTAX.YEARS[year];
    var priorTax = SHC.toNumber(input.priorTax, NaN);
    var priorAgi = SHC.toNumber(input.priorAgi, NaN);
    var currentTax = SHC.toNumber(input.currentTax, NaN);
    var withholding = SHC.toNumber(input.withholding === '' || input.withholding === undefined ? 0 : input.withholding, NaN);
    var paid = SHC.toNumber(input.paid === '' || input.paid === undefined ? 0 : input.paid, NaN);
    var mfs = input.mfs === true || input.mfs === 'true';
    var asOf = parseISO(input.asOf);
    var res = { ok: true, errors: [], warnings: [], taxYear: year };

    if (isNaN(priorTax) || priorTax < 0) res.errors.push('Enter last year’s total tax as $0 or more (line 24 of the prior-year Form 1040).');
    else if (priorTax > 10000000) res.errors.push('Prior-year tax above $10,000,000 is outside this calculator’s range.');
    if (isNaN(priorAgi) || priorAgi < 0) res.errors.push('Enter last year’s adjusted gross income as $0 or more.');
    else if (priorAgi > 100000000) res.errors.push('Prior-year AGI above $100,000,000 is outside this calculator’s range.');
    if (isNaN(currentTax) || currentTax < 0) res.errors.push('Enter this year’s expected total tax as $0 or more.');
    else if (currentTax > 10000000) res.errors.push('Expected tax above $10,000,000 is outside this calculator’s range.');
    if (isNaN(withholding) || withholding < 0) res.errors.push('Federal withholding cannot be negative.');
    else if (withholding > 10000000) res.errors.push('Withholding above $10,000,000 is outside this calculator’s range.');
    if (isNaN(paid) || paid < 0) res.errors.push('Estimated payments already made cannot be negative.');
    else if (paid > 10000000) res.errors.push('Payments already made above $10,000,000 are outside this calculator’s range.');
    if (!asOf) res.errors.push('Enter today’s date (YYYY-MM-DD) to check what is past due.');

    res.priorTax = isFinite(priorTax) ? priorTax : 0;
    res.priorAgi = isFinite(priorAgi) ? priorAgi : 0;
    res.currentTax = isFinite(currentTax) ? currentTax : 0;
    res.withholding = isFinite(withholding) ? withholding : 0;
    res.paid = isFinite(paid) ? paid : 0;
    res.mfs = mfs;
    res.asOf = asOf ? isoOf(asOf) : '';
    if (res.errors.length) { res.ok = false; return res; }

    var threshold = mfs ? QTAX.HIGH_AGI_THRESHOLD_MFS : QTAX.HIGH_AGI_THRESHOLD;
    var priorPct = res.priorAgi > threshold ? 1.10 : 1.00;
    var priorHarbor = res.priorTax * priorPct;
    var currentHarbor = 0.90 * res.currentTax;
    var owedAfterWithholding = Math.max(0, res.currentTax - res.withholding);
    var deMinimis = owedAfterWithholding < QTAX.MIN_OWED;

    var mode, requiredAnnual;
    if (deMinimis) {
      mode = 'none';
      requiredAnnual = 0;
    } else if (res.priorTax > 0 && priorHarbor < currentHarbor) {
      mode = 'prior';
      requiredAnnual = priorHarbor;
    } else {
      mode = 'current';
      requiredAnnual = currentHarbor;
    }
    requiredAnnual = R(requiredAnnual);
    var netRequired = R(Math.max(0, requiredAnnual - res.withholding));
    var per = netRequired / 4; // unrounded for the schedule
    var perRounded = R(per);

    var remainingPaid = res.paid;
    var installments = [];
    var totalPenalty = 0, lateCount = 0, assumedAny = false, nextDue = null, daysToNext = null, paidApplied = 0, remainingTotal = 0;
    for (var i = 0; i < 4; i++) {
      var due = parseISO(cfg.dates[i]);
      var alloc = per > 0 ? Math.min(remainingPaid, per) : 0;
      remainingPaid = Math.max(0, remainingPaid - alloc);
      paidApplied += alloc;
      var unpaid = Math.max(0, per - alloc);
      var status, daysLate = 0, penalty = 0, assumed = false;
      if (per <= 0) {
        status = 'not-required';
      } else if (unpaid <= 0.005) {
        status = 'paid';
      } else if (asOf.getTime() > due.getTime()) {
        status = 'late';
        daysLate = daysBetween(due, asOf);
        var fr = interestFactor(due, asOf);
        penalty = unpaid * (fr.factor - 1);
        assumed = fr.assumed;
        if (assumed) assumedAny = true;
        lateCount++;
      } else if (asOf.getTime() === due.getTime()) {
        status = 'due-today';
      } else {
        status = 'upcoming';
      }
      if (unpaid > 0.005) remainingTotal += unpaid;
      totalPenalty += penalty;
      if (status === 'upcoming' || status === 'due-today') {
        if (nextDue === null) { nextDue = isoOf(due); daysToNext = daysBetween(asOf, due); }
      }
      installments.push({
        index: i + 1,
        due: isoOf(due),
        dueLabel: prettyDate(due),
        dueShort: shortDate(due),
        period: cfg.periods[i],
        amount: perRounded,
        allocated: R(alloc),
        unpaid: R(unpaid),
        status: status,
        daysLate: daysLate,
        penalty: R(penalty),
        assumed: assumed
      });
    }

    res.threshold = threshold;
    res.priorPct = priorPct;
    res.priorHarbor = R(priorHarbor);
    res.currentHarbor = R(currentHarbor);
    res.owedAfterWithholding = R(owedAfterWithholding);
    res.deMinimis = deMinimis;
    res.mode = mode;
    res.modeLabel = mode === 'prior' ? (priorPct === 1.10 ? '110% of prior-year tax' : '100% of prior-year tax')
      : (mode === 'current' ? '90% of current-year tax' : 'Not required ($1,000 rule)');
    res.requiredAnnual = requiredAnnual;
    res.netRequired = netRequired;
    res.perInstallment = perRounded;
    res.paidApplied = R(paidApplied);
    res.remaining = R(remainingTotal);
    res.totalPenalty = R(totalPenalty);
    res.lateCount = lateCount;
    res.assumedAny = assumedAny;
    res.nextDue = nextDue;
    res.daysToNext = daysToNext;
    res.installments = installments;
    res.priorLabel = cfg.priorLabel;
    res.skipNote = cfg.skipNote;

    if (deMinimis) {
      res.warnings.push('You expect to owe ' + fmt.usd(owedAfterWithholding, 0) + ' after withholding — under the $1,000 rule you are not required to make estimated tax payments, so there is no underpayment penalty. You still pay the balance with your return, and self-employment tax applies to net profit of $400 or more.');
    }
    if (!deMinimis && res.priorTax === 0) {
      res.warnings.push('Last year’s total tax was $0, so the prior-year safe harbor is not available — the target is 90% of this year’s expected tax.');
    }
    if (res.priorTax > 0 && res.priorAgi > threshold) {
      res.warnings.push('Prior-year AGI (' + fmt.usd(res.priorAgi, 0) + ') is above ' + fmt.usd(threshold, 0) + ', so the prior-year safe harbor is <strong>110%</strong> of last year’s tax, not 100%.');
    }
    if (res.paid > netRequired && netRequired > 0) {
      res.warnings.push('You have already paid more than the required annual payment — you are inside the safe harbor for this year.');
    }
    if (lateCount > 0) {
      res.warnings.push(lateCount + ' payment' + (lateCount > 1 ? 's are' : ' is') + ' past due as of ' + res.asOf + '. Paying the missed amount now stops further daily-compounded interest — the estimate shown is interest accrued so far.');
    }
    if (assumedAny) {
      res.warnings.push('The penalty estimate assumes ' + QTAX.DEFAULT_RATE_PCT + '% (the Q1 2027 underpayment rate) for calendar quarters whose rate the IRS has not announced yet.');
    }
    if (res.withholding > 0 && !deMinimis) {
      res.warnings.push('Withholding (' + fmt.usd(res.withholding, 0) + ') is treated as paid evenly across the four payment periods — the IRS rule.');
    }
    return res;
  };

  /* ---------- UI ---------- */
  function init() {
    var root = document.getElementById('qd-tool');
    if (!root) return;
    var $ = function (id) { return document.getElementById(id); };
    var els = {
      year: $('qd-year'), priorTax: $('qd-prior-tax'), priorAgi: $('qd-prior-agi'), mfs: $('qd-mfs'),
      currentTax: $('qd-current-tax'), withholding: $('qd-withholding'), paid: $('qd-paid'), asof: $('qd-asof'),
      alerts: $('qd-out-alerts'), hero: $('qd-out-hero'), stats: $('qd-out-stats'),
      breakdown: $('qd-out-breakdown'), schedule: $('qd-out-schedule'), compare: $('qd-out-compare')
    };
    function todayISO() {
      var d = new Date();
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
    if (!els.asof.value) els.asof.value = todayISO();
    function readInput() {
      return {
        taxYear: els.year.value, priorTax: els.priorTax.value, priorAgi: els.priorAgi.value, mfs: els.mfs.checked,
        currentTax: els.currentTax.value, withholding: els.withholding.value, paid: els.paid.value, asOf: els.asof.value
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
    function statusLabel(it) {
      if (it.status === 'paid') return '<span class="yes">Paid</span>';
      if (it.status === 'not-required') return '<span class="no">Not required</span>';
      if (it.status === 'late') return '<span style="color:var(--danger,#d33);font-weight:700">Past due</span>';
      if (it.status === 'due-today') return '<strong>Due today</strong>';
      return 'Upcoming';
    }

    function render(res) {
      var alerts = '';
      res.errors.forEach(function (e) { alerts += callout('error', e); });
      res.warnings.forEach(function (w) { alerts += callout('warn', w); });
      els.alerts.innerHTML = alerts;

      if (!res.ok) {
        els.hero.innerHTML = '<p class="result-label">Quarterly estimated tax</p><p class="result-value">—</p><p class="result-sub">Fix the inputs above to see your 2026–2027 quarterly schedule.</p>';
        els.stats.innerHTML = ''; els.breakdown.innerHTML = ''; els.schedule.innerHTML = ''; els.compare.innerHTML = '';
        return;
      }

      var yrLabel = res.taxYear + ' tax year';
      if (res.deMinimis) {
        els.hero.innerHTML =
          '<p class="result-label">Estimated tax needed · ' + yrLabel + '</p>' +
          '<p class="result-value">$0 <span style="font-size:.45em;font-weight:600">/ quarter</span></p>' +
          '<p class="result-sub">You expect to owe <strong>' + fmt.usd(res.owedAfterWithholding, 0) + '</strong> after withholding — under the <strong>$1,000 rule</strong> no estimated payments are required, and no underpayment penalty applies.</p>';
      } else {
        els.hero.innerHTML =
          '<p class="result-label">Pay per quarter · ' + yrLabel + '</p>' +
          '<p class="result-value">' + fmt.usd(res.perInstallment, 2) + '</p>' +
          '<p class="result-sub">Required annual payment <strong>' + fmt.usd(res.requiredAnnual, 0) + '</strong> (' + res.modeLabel + ')' +
          (res.withholding > 0 ? ' − ' + fmt.usd(res.withholding, 0) + ' withholding' : '') +
          ' = <strong>' + fmt.usd(res.netRequired, 2) + '</strong> ÷ 4 payments.' +
          (res.lateCount > 0 ? '<br>' + res.lateCount + ' payment' + (res.lateCount > 1 ? 's are' : ' is') + ' past due — estimated penalty so far <strong>' + fmt.usd(res.totalPenalty, 2) + '</strong>.' : '') + '</p>';
      }

      var s = '';
      s += stat('Required annual payment', fmt.usd(res.requiredAnnual, 0), res.modeLabel, true);
      s += stat('Per quarter (÷4)', fmt.usd(res.perInstallment, 2), res.deMinimis ? 'no payments required' : 'four equal installments');
      s += stat('Withholding credited', fmt.usd(res.withholding, 0), 'treated as paid evenly');
      s += stat('Still to pay', fmt.usd(res.remaining, 2), res.paid > 0 ? fmt.usd(res.paidApplied, 0) + ' already paid' : 'estimated tax remaining');
      s += stat('Estimated penalty to date', fmt.usd(res.totalPenalty, 2), 'as of ' + res.asOf + ' · daily compounding');
      s += stat('Next deadline', res.nextDue ? res.nextDue : '—', res.nextDue ? (res.daysToNext === 0 ? 'due today' : res.daysToNext + ' days from ' + res.asOf) : 'none remaining');
      els.stats.innerHTML = s;

      var b = '';
      b += row('Expected ' + res.taxYear + ' total tax', fmt.usd(res.currentTax, 0), '', '90% target: ' + fmt.usd(res.currentHarbor, 2), '');
      b += row(res.priorLabel + ' total tax', fmt.usd(res.priorTax, 0), '', (res.priorPct === 1.10 ? '110%' : '100%') + ' safe harbor: ' + fmt.usd(res.priorHarbor, 2), '');
      b += row('Required annual payment', fmt.usd(res.requiredAnnual, 0), '', 'smaller of 90% of current year and ' + (res.priorPct === 1.10 ? '110%' : '100%') + ' of prior year');
      b += row('Less: federal withholding', '− ' + fmt.usd(res.withholding, 0), '', 'deemed paid evenly through the year');
      b += row('Net due through estimated tax', fmt.usd(res.netRequired, 2), '', '÷ 4 = ' + fmt.usd(res.perInstallment, 2) + ' per quarter');
      if (res.paid > 0) b += row('Already paid', '− ' + fmt.usd(res.paidApplied, 2), '', 'applied to the earliest due payment first');
      b += row('Remaining to pay', fmt.usd(res.remaining, 2), '', res.remaining > 0 ? 'by the upcoming due dates' : 'safe harbor covered');
      b += row('Estimated underpayment penalty', fmt.usd(res.totalPenalty, 2), '', 'interest to ' + res.asOf, 'total');
      els.breakdown.innerHTML = b;

      var rows = '';
      res.installments.forEach(function (it) {
        rows += '<tr' + (it.status === 'late' ? ' class="late"' : '') + '>' +
          '<td><strong>' + it.index + (it.index === 1 ? 'st' : it.index === 2 ? 'nd' : it.index === 3 ? 'rd' : 'th') + '</strong> · ' + it.dueShort + '</td>' +
          '<td class="num">' + fmt.usd(it.amount, 2) + '</td>' +
          '<td>' + statusLabel(it) + '</td>' +
          '<td class="num">' + (it.daysLate > 0 ? it.daysLate : '—') + '</td>' +
          '<td class="num">' + (it.penalty > 0 ? fmt.usd(it.penalty, 2) : '—') + '</td></tr>';
      });
      els.schedule.innerHTML =
        '<div style="overflow-x:auto;margin-top:16px"><table class="mini-table qd-compact">' +
        '<thead><tr><th>Payment · due date</th><th class="num">Amount</th><th>Status</th><th class="num">Days late</th><th class="num">Est. penalty</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>' +
        '<p class="hint" style="margin-top:8px">' + res.skipNote + '</p>';

      var c = '';
      if (!res.deMinimis) {
        c += callout('info', '<strong>How the target was picked:</strong> 90% of your ' + res.taxYear + ' tax is ' + fmt.usd(res.currentHarbor, 2) + ' and the ' + res.priorLabel + ' safe harbor is ' + fmt.usd(res.priorHarbor, 2) + ' (' + (res.priorPct === 1.10 ? '110%' : '100%') + ' of ' + fmt.usd(res.priorTax, 0) + '). The IRS required annual payment is the smaller one — <strong>' + fmt.usd(res.requiredAnnual, 0) + '</strong>.');
      }
      c += callout('warn', '<strong>Uneven income?</strong> The annualized income installment method (Form 2210, Schedule AI) can lower earlier payments if you earned most of your income late in the year. If you first had income subject to estimated tax after August 31, your first payment is due January 15. This is an educational estimate, not tax advice.');
      els.compare.innerHTML = c;
    }

    function update() {
      var res = QTAX.calc(readInput());
      render(res);
      window.__lastQuarterlyResult = res;
    }

    root.addEventListener('input', update);
    root.addEventListener('change', update);
    var reset = document.getElementById('qd-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        els.year.value = '2026'; els.priorTax.value = '12000'; els.priorAgi.value = '90000'; els.mfs.checked = false;
        els.currentTax.value = '15000'; els.withholding.value = '0'; els.paid.value = '0'; els.asof.value = todayISO();
        update();
      });
    }
    update();
  }

  SHC.QTAX = QTAX;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
