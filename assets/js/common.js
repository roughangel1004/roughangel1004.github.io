/* SideHustleCalc — shared helpers (theme, nav, formatting) */
(function () {
  'use strict';

  var SHC = (window.SHC = window.SHC || {});

  /* ---------- number helpers ---------- */
  SHC.round2 = function (n) {
    if (!isFinite(n)) return n;
    return Math.round((n + (n >= 0 ? Number.EPSILON : -Number.EPSILON)) * 100) / 100;
  };

  SHC.toNumber = function (value, fallback) {
    if (value === null || value === undefined) return fallback === undefined ? NaN : fallback;
    var s = String(value).replace(/[,\s₩$]/g, '');
    if (s === '') return fallback === undefined ? NaN : fallback;
    var n = Number(s);
    return isFinite(n) ? n : (fallback === undefined ? NaN : fallback);
  };

  function nf(min, max) {
    try {
      return new Intl.NumberFormat('en-US', { minimumFractionDigits: min, maximumFractionDigits: max });
    } catch (e) {
      return { format: function (n) { return String(n); } };
    }
  }

  SHC.fmt = {
    /* USD with sensible precision for small values (RPM math can yield fractions of a cent) */
    usd: function (v, decimals) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      var a = Math.abs(v);
      var d = decimals;
      if (d === undefined) d = a > 0 && a < 0.01 ? 4 : 2;
      var s = '$' + nf(d, d).format(a);
      return (v < 0 ? '−' : '') + s;
    },
    num: function (v, maxFrac) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      var d = maxFrac === undefined ? 2 : maxFrac;
      return nf(0, d).format(v);
    },
    int: function (v) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      return nf(0, 0).format(Math.round(v));
    },
    pct: function (v, decimals) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      var d = decimals === undefined ? 1 : decimals;
      return nf(0, d).format(v) + '%';
    },
    money: function (v, currency) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      if (currency === 'KRW') {
        return '₩' + nf(0, 0).format(Math.round(v));
      }
      return SHC.fmt.usd(v, 2);
    }
  };

  SHC.escapeHtml = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /* ---------- copy to clipboard with fallback ---------- */
  SHC.copyText = function (text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);

    function legacyCopy(str) {
      return new Promise(function (resolve, reject) {
        try {
          var ta = document.createElement('textarea');
          ta.value = str;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.top = '-1000px';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          ta.setSelectionRange(0, ta.value.length);
          var ok = document.execCommand('copy');
          document.body.removeChild(ta);
          ok ? resolve() : reject(new Error('copy failed'));
        } catch (err) {
          reject(err);
        }
      });
    }
  };

  /* ---------- theme toggle ---------- */
  function currentTheme() {
    var attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'light' || attr === 'dark') return attr;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(theme, persist) {
    document.documentElement.setAttribute('data-theme', theme);
    if (persist) {
      try { localStorage.setItem('shc-theme', theme); } catch (e) {}
    }
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
      btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    }
  }

  function initTheme() {
    var attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'light' || attr === 'dark') applyTheme(attr, false);
    else {
      var btn = document.getElementById('theme-toggle');
      if (btn) btn.setAttribute('aria-pressed', currentTheme() === 'dark' ? 'true' : 'false');
    }
    var toggle = document.getElementById('theme-toggle');
    if (toggle) {
      toggle.addEventListener('click', function () {
        var next = currentTheme() === 'dark' ? 'light' : 'dark';
        applyTheme(next, true);
      });
    }
  }

  /* ---------- mobile nav + tools dropdown ---------- */
  function initNav() {
    var header = document.querySelector('.site-header');
    var toggle = document.querySelector('.nav-toggle');
    if (header && toggle) {
      toggle.addEventListener('click', function () {
        var open = header.classList.toggle('nav-open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && header.classList.contains('nav-open')) {
          header.classList.remove('nav-open');
          toggle.setAttribute('aria-expanded', 'false');
        }
      });
    }
    var drops = document.querySelectorAll('.nav-drop');
    document.addEventListener('click', function (e) {
      drops.forEach(function (d) {
        if (d.open && !d.contains(e.target)) d.removeAttribute('open');
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') drops.forEach(function (d) { d.removeAttribute('open'); });
    });
    // close the mobile menu after tapping a link
    document.querySelectorAll('.site-nav a').forEach(function (a) {
      a.addEventListener('click', function () {
        if (header && header.classList.contains('nav-open')) {
          header.classList.remove('nav-open');
          if (toggle) toggle.setAttribute('aria-expanded', 'false');
        }
      });
    });
  }

  function initYear() {
    document.querySelectorAll('[data-year]').forEach(function (el) {
      el.textContent = String(new Date().getFullYear());
    });
  }

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  ready(function () {
    initTheme();
    initNav();
    initYear();
  });
})();
