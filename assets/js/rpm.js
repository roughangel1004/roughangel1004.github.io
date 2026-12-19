/* YouTube Shorts & Video RPM Estimator — pure math + UI binding
 * RPM = creator revenue per 1,000 views (after YouTube's share).
 * Benchmarks used for presets (Dec 2026):
 *  - Shorts, global audience mix: ~$0.08 per 1,000 public views (creator payout reports, 2025–26)
 *  - Shorts, US-heavy audience: ~$0.33 per 1,000 views (AIR Media-Tech, 274 channels)
 *  - Long-form, median channel: ~$2.30 per 1,000 views (AIR Media-Tech, 300 channels)
 *  - Long-form, strong niche: ~$5.00 per 1,000 views
 */
(function () {
  'use strict';
  var SHC = (window.SHC = window.SHC || {});
  var R = SHC.round2;
  var fmt = SHC.fmt;

  var RPM = {
    DAYS_PER_MONTH: 30,
    MONTHS_PER_YEAR: 12,
    PRESETS: [
      { id: 'shorts-global', label: 'Shorts · global mix', rpm: 0.08, note: 'Shorts · global mix — median creator report ≈ $0.08 per 1,000 public views (2025–26).' },
      { id: 'shorts-us', label: 'Shorts · US-heavy', rpm: 0.33, note: 'Shorts · US-heavy audience ≈ $0.33 per 1,000 views (AIR Media-Tech, 274 channels, 2026).' },
      { id: 'longform-median', label: 'Long-form · median', rpm: 2.3, note: 'Long-form · median channel ≈ $2.30 per 1,000 views (AIR Media-Tech, 300 channels, 2026).' },
      { id: 'longform-high', label: 'Long-form · high niche', rpm: 5.0, note: 'Long-form · strong niche ≈ $5.00 per 1,000 views — top niches and US-heavy audiences pay more.' }
    ]
  };

  RPM.calc = function (input) {
    var viewsPerDay = SHC.toNumber(input.viewsPerDay, 0);
    if (!isFinite(viewsPerDay) || viewsPerDay < 0) viewsPerDay = 0;
    var rpm = SHC.toNumber(input.rpm);
    var goal = SHC.toNumber(input.goal, 0);
    if (!isFinite(goal) || goal < 0) goal = 0;

    var res = { ok: true, errors: [], warnings: [], viewsPerDay: viewsPerDay, rpm: rpm, goal: goal };

    if (!isFinite(rpm) || rpm < 0) {
      res.ok = false;
      res.errors.push('Enter an RPM of $0 or more (for example 0.08 for Shorts or 2.30 for long-form).');
      return res;
    }

    res.viewsPerMonth = viewsPerDay * RPM.DAYS_PER_MONTH;
    res.viewsPerYear = res.viewsPerMonth * RPM.MONTHS_PER_YEAR;
    res.daily = (viewsPerDay / 1000) * rpm;
    res.monthly = (res.viewsPerMonth / 1000) * rpm;
    res.yearly = res.monthly * RPM.MONTHS_PER_YEAR;

    res.goalViewsMonth = (goal > 0 && rpm > 0) ? (goal / rpm) * 1000 : null;
    res.goalViewsDay = res.goalViewsMonth !== null ? res.goalViewsMonth / RPM.DAYS_PER_MONTH : null;
    res.goalMonthsAtCurrentPace = (res.goalViewsMonth !== null && res.viewsPerMonth > 0) ? res.goalViewsMonth / res.viewsPerMonth : null;

    res.longformEquivalent = (rpm > 0) ? (res.viewsPerMonth / 1000) * 2.3 : null;
    res.longformMultiple = (rpm > 0) ? 2.3 / rpm : null;

    if (rpm === 0) {
      res.warnings.push('RPM is $0 — YouTube pays nothing per view until your channel is in the YouTube Partner Program (1,000 subscribers + 4,000 long-form watch hours or 10 million Shorts views in 90 days, or the lower fan-funding tier).');
    }

    return res;
  };

  /* ---------- UI ---------- */
  function init() {
    var root = document.getElementById('rpm-tool');
    if (!root) return;
    var $ = function (id) { return document.getElementById(id); };
    var els = {
      day: $('rpm-views-day'), month: $('rpm-views-month'), rpm: $('rpm-rpm'), goal: $('rpm-goal'),
      note: $('rpm-preset-note'), alerts: $('rpm-out-alerts'), hero: $('rpm-out-hero'),
      stats: $('rpm-out-stats'), goalOut: $('rpm-out-goal'), extra: $('rpm-out-extra')
    };
    var presetButtons = Array.prototype.slice.call(root.querySelectorAll('[data-rpm-preset]'));

    function markPreset(rpmValue) {
      var matched = null;
      presetButtons.forEach(function (b) {
        var v = Number(b.getAttribute('data-rpm-preset'));
        var isMatch = Math.abs(v - rpmValue) < 1e-9;
        b.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
        if (isMatch) matched = RPM.PRESETS.filter(function (p) { return p.rpm === v; })[0];
      });
      if (els.note) {
        els.note.textContent = matched ? matched.note : 'Custom RPM — type your own number from YouTube Studio (Analytics → Revenue → RPM).';
      }
    }

    function readInput() {
      return { viewsPerDay: els.day.value, rpm: els.rpm.value, goal: els.goal.value };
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
        els.hero.innerHTML = '<p class="result-label">Estimated monthly revenue</p><p class="result-value">—</p><p class="result-sub">Enter a valid RPM to see your estimate.</p>';
        els.stats.innerHTML = ''; els.goalOut.innerHTML = ''; els.extra.innerHTML = '';
        return;
      }

      els.hero.innerHTML =
        '<p class="result-label">Estimated monthly revenue</p>' +
        '<p class="result-value">' + fmt.usd(res.monthly) + '</p>' +
        '<p class="result-sub"><strong>' + fmt.int(res.viewsPerMonth) + '</strong> views/month at <strong>$' + fmt.num(res.rpm, 4) + '</strong> RPM</p>';

      var s = '';
      s += stat('Per day', fmt.usd(res.daily), fmt.int(res.viewsPerDay) + ' views/day');
      s += stat('Per year', fmt.usd(res.yearly), '12 months at this pace', true);
      s += stat('Views per month', fmt.int(res.viewsPerMonth), fmt.int(res.viewsPerDay) + ' × 30 days');
      s += stat('Views per year', fmt.int(res.viewsPerYear), fmt.int(res.viewsPerMonth) + ' × 12 months');
      els.stats.innerHTML = s;

      /* goal block */
      if (res.goalViewsMonth !== null) {
        var pace = '';
        if (res.goalMonthsAtCurrentPace !== null) {
          pace = res.goalMonthsAtCurrentPace <= 1
            ? 'Your current pace already clears it — you need about ' + fmt.int(res.goalViewsDay) + ' views/day.'
            : 'At your current ' + fmt.int(res.viewsPerDay) + ' views/day it would take about ' + fmt.num(res.goalMonthsAtCurrentPace, 1) + ' months to get there.';
        }
        els.goalOut.innerHTML =
          '<div class="panel-title" style="margin-bottom:10px"><h3>Views needed for ' + fmt.usd(res.goal, 0) + ' / month</h3></div>' +
          '<div class="stat-grid">' +
          stat('Views per month', fmt.int(Math.ceil(res.goalViewsMonth)), 'at $' + fmt.num(res.rpm, 4) + ' RPM', true) +
          stat('Views per day', fmt.int(Math.ceil(res.goalViewsDay)), '30-day month') +
          '</div>' +
          (pace ? '<p class="hint" style="margin-top:10px">' + pace + '</p>' : '');
      } else {
        els.goalOut.innerHTML = '<p class="hint">Set a monthly income goal above $0 to see how many views you need.</p>';
      }

      /* long-form comparison */
      if (res.rpm > 0 && res.rpm < 1) {
        els.extra.innerHTML = callout('info', '<strong>Reality check:</strong> the same ' + fmt.int(res.viewsPerMonth) + ' views on long-form videos at the $2.30 median RPM would earn about <strong>' + fmt.usd(res.longformEquivalent) + ' per month</strong> (' + fmt.num(res.longformMultiple, 0) + '× more). Shorts usually pay 3–14% of long-form RPM.');
      } else if (res.rpm >= 1) {
        els.extra.innerHTML = callout('info', '<strong>For comparison:</strong> Shorts typically pay $0.07–$0.20 per 1,000 views (global mix ≈ $0.08, US-heavy ≈ $0.33). At $0.08 RPM the same views would earn about ' + fmt.usd(res.viewsPerMonth / 1000 * 0.08) + ' per month.');
      } else {
        els.extra.innerHTML = '';
      }
    }

    function update() {
      var res = RPM.calc(readInput());
      render(res);
      window.__lastRpmResult = res;
    }

    els.day.addEventListener('input', function () {
      var v = SHC.toNumber(els.day.value, 0);
      if (isFinite(v) && v >= 0) els.month.value = String(R(v * RPM.DAYS_PER_MONTH));
      update();
    });
    els.month.addEventListener('input', function () {
      var v = SHC.toNumber(els.month.value, 0);
      if (isFinite(v) && v >= 0) els.day.value = String(R(v / RPM.DAYS_PER_MONTH));
      update();
    });
    els.rpm.addEventListener('input', function () {
      markPreset(SHC.toNumber(els.rpm.value, NaN));
      update();
    });
    els.goal.addEventListener('input', update);

    presetButtons.forEach(function (b) {
      b.addEventListener('click', function () {
        var v = Number(b.getAttribute('data-rpm-preset'));
        els.rpm.value = String(v);
        markPreset(v);
        update();
      });
    });

    var reset = document.getElementById('rpm-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        els.day.value = '10000';
        els.month.value = '300000';
        els.rpm.value = '0.08';
        els.goal.value = '1000';
        markPreset(0.08);
        update();
      });
    }
    markPreset(SHC.toNumber(els.rpm.value, NaN));
    update();
  }

  SHC.RPM = RPM;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
