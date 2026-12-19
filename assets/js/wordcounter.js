/* Word, Character & Prompt Length Counter + Case Converter — pure logic + UI binding */
(function () {
  'use strict';
  var SHC = (window.SHC = window.SHC || {});

  var MINOR_WORDS = 'a an and as at but by for from if in into nor of off on onto or out over per so the to up via vs with yet'.split(' ');

  function splitWords(text) {
    var m = text.match(/[\p{L}\p{N}]+/gu);
    return m || [];
  }

  function capCore(core) {
    if (!core) return core;
    var cps = Array.from(core);
    return cps[0].toUpperCase() + cps.slice(1).join('').toLowerCase();
  }

  function titleCase(text) {
    return text.split('\n').map(function (line) {
      var tokens = line.split(/(\s+)/);
      var wordIdx = [];
      tokens.forEach(function (t, i) { if (t && !/^\s+$/.test(t)) wordIdx.push(i); });
      var total = wordIdx.length;
      return tokens.map(function (t, i) {
        if (!t || /^\s+$/.test(t)) return t;
        var pos = wordIdx.indexOf(i);
        var m = t.match(/^([^\p{L}\p{N}]*)([\s\S]*?)([^\p{L}\p{N}]*)$/u);
        if (!m) return t;
        var lead = m[1], core = m[2], trail = m[3];
        if (!core) return t;
        var lower = core.toLowerCase();
        var isMinor = MINOR_WORDS.indexOf(lower) !== -1;
        var isEdge = pos === 0 || pos === total - 1;
        return lead + ((isMinor && !isEdge) ? lower : capCore(core)) + trail;
      }).join('');
    }).join('\n');
  }

  function sentenceCase(text) {
    var lower = text.toLowerCase();
    // Capitalize the first letter of the text, each line, and after sentence-ending punctuation
    lower = lower.replace(/(^|[\n.!?。！？]\s*)(\p{Ll})/gu, function (m, p, c) { return p + c.toUpperCase(); });
    lower = lower.replace(/(^\s*)(\p{Ll})/u, function (m, p, c) { return p + c.toUpperCase(); });
    return lower;
  }

  function camelCase(text) {
    return splitWords(text).map(function (w, i) {
      var lw = w.toLowerCase();
      return i === 0 ? lw : capCore(lw);
    }).join('');
  }

  function pascalCase(text) {
    return splitWords(text).map(function (w) { return capCore(w); }).join('');
  }

  function snakeCase(text) {
    return splitWords(text).map(function (w) { return w.toLowerCase(); }).join('_');
  }

  function kebabCase(text) {
    return splitWords(text).map(function (w) { return w.toLowerCase(); }).join('-');
  }

  /* Token estimate calibrated on tiktoken o200k_base (GPT-4o class):
     ~4.0 ASCII characters per token, ~1.3 non-ASCII (Hangul, CJK) characters per token. */
  function estimateTokens(text) {
    var ascii = 0, nonAscii = 0;
    Array.from(text).forEach(function (ch) {
      if (/\s/.test(ch)) return;
      if (ch.codePointAt(0) < 128) ascii++; else nonAscii++;
    });
    return Math.round(ascii / 4.0 + nonAscii / 1.3);
  }

  function analyze(text) {
    text = text || '';
    var chars = Array.from(text).length;
    var charsNoSpaces = Array.from(text.replace(/\s/g, '')).length;
    var trimmed = text.trim();
    var words = trimmed === '' ? 0 : trimmed.split(/\s+/).length;
    var hangul = (text.match(/[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]/g) || []).length;
    var latin = (text.match(/[A-Za-z]/g) || []).length;
    var digits = (text.match(/[0-9]/g) || []).length;
    var lines = text === '' ? 0 : text.split(/\r\n|\r|\n/).length;
    var sentences = text.split(/[.!?。！？…]+/).map(function (s) { return s.trim(); }).filter(function (s) { return s.length > 0; }).length;
    var tokens = estimateTokens(text);
    var readMinutes = words / 200;
    return {
      chars: chars, charsNoSpaces: charsNoSpaces, words: words, hangul: hangul, latin: latin, digits: digits,
      lines: lines, sentences: sentences, tokens: tokens, readMinutes: readMinutes
    };
  }

  var CASES = {
    upper: function (t) { return t.toUpperCase(); },
    lower: function (t) { return t.toLowerCase(); },
    title: titleCase,
    sentence: sentenceCase,
    camel: camelCase,
    pascal: pascalCase,
    snake: snakeCase,
    kebab: kebabCase
  };

  var WC = {
    analyze: analyze,
    estimateTokens: estimateTokens,
    titleCase: titleCase,
    sentenceCase: sentenceCase,
    camelCase: camelCase,
    pascalCase: pascalCase,
    snakeCase: snakeCase,
    kebabCase: kebabCase,
    CASES: CASES,
    SAMPLE: 'You are a helpful YouTube Shorts scriptwriter. Write a 30-second script about 3 zero-cost AI side hustles for beginners in 2026.\n\nRequirements:\n- Hook the viewer in the first 3 seconds\n- Give 3 quick tips, one sentence each\n- End with a clear call to action\n\n한국어 버전도 함께 만들어 주세요. 첫 3초 안에 시선을 끄는 훅이 꼭 필요합니다.'
  };

  /* ---------- UI ---------- */
  function init() {
    var root = document.getElementById('wc-tool');
    if (!root) return;
    var $ = function (id) { return document.getElementById(id); };
    var input = $('wc-input');
    var output = $('wc-output');
    var copyBtn = $('wc-copy');
    var copyOrigBtn = $('wc-copy-original');
    var clearBtn = $('wc-clear');
    var sampleBtn = $('wc-sample');
    var status = $('wc-copy-status');
    var caseButtons = Array.prototype.slice.call(root.querySelectorAll('[data-case]'));
    var limitRows = Array.prototype.slice.call(root.querySelectorAll('[data-limit]'));
    var out = {
      chars: $('wc-chars'), charsNoSpaces: $('wc-chars-nospace'), words: $('wc-words'), hangul: $('wc-hangul'),
      latin: $('wc-latin'), lines: $('wc-lines'), sentences: $('wc-sentences'), tokens: $('wc-tokens'), read: $('wc-read')
    };
    var activeCase = null;

    function applyCase() {
      if (activeCase && CASES[activeCase]) {
        output.value = CASES[activeCase](input.value);
      } else if (!activeCase) {
        output.value = '';
      }
      copyBtn.disabled = output.value.length === 0;
      copyOrigBtn.disabled = input.value.length === 0;
    }

    function render() {
      var a = analyze(input.value);
      out.chars.textContent = SHC.fmt.int(a.chars);
      out.charsNoSpaces.textContent = SHC.fmt.int(a.charsNoSpaces);
      out.words.textContent = SHC.fmt.int(a.words);
      out.hangul.textContent = SHC.fmt.int(a.hangul);
      out.latin.textContent = SHC.fmt.int(a.latin);
      out.lines.textContent = SHC.fmt.int(a.lines);
      out.sentences.textContent = SHC.fmt.int(a.sentences);
      out.tokens.textContent = '≈ ' + SHC.fmt.int(a.tokens);
      if (out.read) {
        out.read.textContent = a.words === 0 ? '—' : (a.readMinutes < 1 ? '< 1 min' : '≈ ' + Math.round(a.readMinutes) + ' min');
      }

      limitRows.forEach(function (row) {
        var limit = Number(row.getAttribute('data-limit'));
        var count = a.chars;
        var over = count - limit;
        row.classList.remove('ok', 'near', 'over');
        var pill = row.querySelector('.pill');
        var c = row.querySelector('.c');
        if (c) c.textContent = SHC.fmt.int(count) + ' / ' + SHC.fmt.int(limit);
        if (over > 0) {
          row.classList.add('over');
          if (pill) pill.textContent = 'Over by ' + SHC.fmt.int(over);
        } else if (count >= limit * 0.9) {
          row.classList.add('near');
          if (pill) pill.textContent = over === 0 ? 'At the limit' : Math.abs(over) + ' left';
        } else {
          row.classList.add('ok');
          if (pill) pill.textContent = 'Fits';
        }
      });

      applyCase();
    }

    input.addEventListener('input', render);

    caseButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var c = btn.getAttribute('data-case');
        if (activeCase === c) { activeCase = null; } else { activeCase = c; }
        caseButtons.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-case') === activeCase ? 'true' : 'false'); });
        applyCase();
        if (activeCase && status) status.textContent = 'Converted to ' + btn.textContent.trim() + '.';
      });
    });

    function flashCopied(btn, label) {
      var original = btn.getAttribute('data-label') || btn.textContent;
      btn.setAttribute('data-label', original);
      btn.textContent = 'Copied ✓';
      clearTimeout(btn.__t);
      btn.__t = setTimeout(function () { btn.textContent = original; }, 1500);
      if (status) status.textContent = label;
    }

    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        if (!output.value) return;
        SHC.copyText(output.value).then(function () {
          flashCopied(copyBtn, 'Copied ' + SHC.fmt.int(Array.from(output.value).length) + ' characters of converted text to the clipboard.');
        }).catch(function () {
          if (status) status.textContent = 'Copy failed — select the text and press Ctrl+C / Cmd+C.';
        });
      });
    }
    if (copyOrigBtn) {
      copyOrigBtn.addEventListener('click', function () {
        if (!input.value) return;
        SHC.copyText(input.value).then(function () {
          flashCopied(copyOrigBtn, 'Copied ' + SHC.fmt.int(Array.from(input.value).length) + ' characters of your original text to the clipboard.');
        }).catch(function () {
          if (status) status.textContent = 'Copy failed — select the text and press Ctrl+C / Cmd+C.';
        });
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        input.value = '';
        activeCase = null;
        caseButtons.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
        if (status) status.textContent = '';
        render();
        input.focus();
      });
    }
    if (sampleBtn) {
      sampleBtn.addEventListener('click', function () {
        input.value = WC.SAMPLE;
        render();
        input.focus();
      });
    }

    render();
  }

  SHC.WC = WC;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
