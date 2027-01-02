/* CSV to JSON & JSON to CSV Converter — 100% browser-side (no upload, no server)
 * CSV parsing follows RFC 4180: quoted fields, "" escaped quotes, commas and line breaks inside quotes.
 * JSON output follows RFC 8259.
 */
(function () {
  'use strict';
  var SHC = (window.SHC = window.SHC || {});
  var CJ = {};

  var MAX_ROWS = 10000;
  var NUM_RE = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

  CJ.detectDelimiter = function (text) {
    var firstLine = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)[0] || '';
    var cands = [',', ';', '\t', '|'];
    var best = ',', bestCount = 0;
    cands.forEach(function (c) {
      var count = 0, q = false;
      for (var i = 0; i < firstLine.length; i++) {
        var ch = firstLine[i];
        if (ch === '"') q = !q;
        else if (!q && ch === c) count++;
      }
      if (count > bestCount) { bestCount = count; best = c; }
    });
    return best;
  };

  CJ.parseCsv = function (text, delim) {
    var s = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var rows = [], row = [], field = '', inQuotes = false, i = 0, n = s.length;
    var line = 1, quoteLine = 1;
    while (i < n) {
      var ch = s[i];
      if (inQuotes) {
        if (ch === '"') {
          if (s[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        if (ch === '\n') line++;
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; quoteLine = line; i++; continue; }
      if (ch === delim) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') {
        if (s[i + 1] === '\n') i++;
        row.push(field); field = ''; rows.push(row); row = []; line++; i++; continue;
      }
      if (ch === '\n') { row.push(field); field = ''; rows.push(row); row = []; line++; i++; continue; }
      field += ch; i++;
    }
    if (inQuotes) {
      return { rows: rows, error: 'Unclosed quote starting on line ' + quoteLine + '. Check that every opening " has a matching closing quote.' };
    }
    if (row.length > 0 || field !== '') { row.push(field); rows.push(row); }
    while (rows.length && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '') rows.pop();
    return { rows: rows, error: null };
  };

  /* Type detection for CSV cells: numbers, true/false and null — long digit strings (IDs, phone numbers) stay text. */
  CJ.convertCell = function (raw) {
    if (raw === '') return '';
    var t = String(raw).trim();
    if (t === '') return raw;
    if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
    if (/^null$/i.test(t)) return null;
    if (NUM_RE.test(t)) {
      var intPart = t.replace(/^-/, '').split(/[.eE]/)[0];
      if (intPart.length <= 15) return Number(t);
    }
    return raw;
  };

  CJ.csvToJson = function (text, opts) {
    opts = opts || {};
    var header = opts.header !== false;
    var typed = !!opts.typed;
    var pretty = opts.pretty !== false;
    var delimOpt = (opts.delimiter && opts.delimiter !== 'auto') ? opts.delimiter : 'auto';
    var src = String(text == null ? '' : text);
    if (src.replace(/^\uFEFF/, '').trim() === '') return { ok: false, error: 'Paste CSV text to convert — or press “Load sample”.' };
    var delim = delimOpt === 'auto' ? CJ.detectDelimiter(src) : delimOpt;
    var parsed = CJ.parseCsv(src, delim);
    if (parsed.error) return { ok: false, error: parsed.error, delimiter: delim };
    var allRows = parsed.rows;
    if (!allRows.length) return { ok: false, error: 'No rows found in the CSV text.', delimiter: delim };
    var truncated = false;
    var limit = header ? MAX_ROWS + 1 : MAX_ROWS;
    if (allRows.length > limit) { allRows = allRows.slice(0, limit); truncated = true; }

    var maxCols = 0;
    allRows.forEach(function (r) { if (r.length > maxCols) maxCols = r.length; });

    var headers, dataRows;
    if (header) {
      var head = allRows[0].slice();
      dataRows = allRows.slice(1);
      if (!head.length || head.every(function (h) { return String(h).trim() === ''; })) {
        return { ok: false, error: 'The first row is empty, so there are no column names. Uncheck “First row is column names” to number the columns instead.', delimiter: delim };
      }
      headers = head.map(function (h, i) { var t = String(h).trim(); return t === '' ? 'column' + (i + 1) : t; });
    } else {
      headers = [];
      dataRows = allRows;
      for (var c = 0; c < maxCols; c++) headers.push('column' + (c + 1));
    }

    var seen = {};
    function unique(name) {
      var out = name, k = 1;
      while (Object.prototype.hasOwnProperty.call(seen, out)) { k++; out = name + '_' + k; }
      seen[out] = true;
      return out;
    }
    headers = headers.map(unique);
    for (var c2 = headers.length; c2 < maxCols; c2++) headers.push(unique('column' + (c2 + 1)));

    var data = dataRows.map(function (r) {
      var o = {};
      for (var j = 0; j < headers.length; j++) {
        var raw = r[j] === undefined ? '' : r[j];
        o[headers[j]] = typed ? CJ.convertCell(raw) : raw;
      }
      return o;
    });

    var json;
    try { json = pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data); }
    catch (e) { return { ok: false, error: 'Could not turn the rows into JSON: ' + e.message }; }

    return {
      ok: true, error: null, delimiter: delim, header: header, typed: typed,
      rows: data.length, columns: headers.length, headers: headers, data: data, json: json, truncated: truncated
    };
  };

  function cellText(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    try { return JSON.stringify(v); } catch (e) { return String(v); }
  }

  function escapeCsv(str, delim) {
    var s = String(str);
    var needs = s.indexOf(delim) !== -1 || s.indexOf('"') !== -1 || /[\r\n]/.test(s) || /^\s|\s$/.test(s);
    if (!needs) return s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  CJ.escapeCsv = escapeCsv;

  CJ.jsonToCsv = function (text, opts) {
    opts = opts || {};
    var header = opts.header !== false;
    var delim = (opts.delimiter && opts.delimiter !== 'auto') ? opts.delimiter : ',';
    var src = String(text == null ? '' : text);
    if (src.trim() === '') return { ok: false, error: 'Paste JSON text to convert — or press “Load sample”.' };

    var parsed;
    try { parsed = JSON.parse(src); }
    catch (e) { return { ok: false, error: 'Invalid JSON: ' + e.message }; }

    var records, kind = 'objects';
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) return { ok: false, error: 'The JSON array is empty — nothing to convert.' };
      if (parsed.every(function (x) { return Array.isArray(x); })) {
        var truncatedMatrix = parsed.length > MAX_ROWS;
        var mrows = truncatedMatrix ? parsed.slice(0, MAX_ROWS) : parsed;
        var maxCols = 0;
        mrows.forEach(function (r) { if (r.length > maxCols) maxCols = r.length; });
        var out = mrows.map(function (r) { return r.map(function (c) { return escapeCsv(cellText(c), delim); }).join(delim); }).join('\n');
        return { ok: true, error: null, delimiter: delim, rows: mrows.length, columns: maxCols, keys: [], csv: out, kind: 'matrix', truncated: truncatedMatrix };
      }
      if (parsed.every(function (x) { return x !== null && typeof x === 'object' && !Array.isArray(x); })) {
        records = parsed;
      } else {
        kind = 'values';
        records = parsed.map(function (x) { return { value: x }; });
      }
    } else if (parsed !== null && typeof parsed === 'object') {
      records = [parsed];
    } else if (parsed !== null && parsed !== undefined) {
      kind = 'values';
      records = [{ value: parsed }];
    } else {
      return { ok: false, error: 'JSON null has no fields to convert. Paste an object or an array of objects.' };
    }

    var truncated = records.length > MAX_ROWS;
    if (truncated) records = records.slice(0, MAX_ROWS);

    var keys = [], seen = {};
    records.forEach(function (rec) {
      Object.keys(rec).forEach(function (k) { if (!seen[k]) { seen[k] = true; keys.push(k); } });
    });
    if (!keys.length) return { ok: false, error: 'No fields found in the JSON objects.' };

    var lines = [];
    if (header) lines.push(keys.map(function (k) { return escapeCsv(k, delim); }).join(delim));
    records.forEach(function (rec) {
      lines.push(keys.map(function (k) { return escapeCsv(cellText(rec[k]), delim); }).join(delim));
    });

    return { ok: true, error: null, delimiter: delim, rows: records.length, columns: keys.length, keys: keys, csv: lines.join('\n'), kind: kind, truncated: truncated };
  };

  /* ---------- UI ---------- */
  var CSV_SAMPLE = 'product,price,units,active,launched\nNotion Template,19,120,true,2026-01-15\n"Budget Sheet, Pro",29,45,true,2026-03-02\nIcon Pack,9,300,false,\n';
  var JSON_SAMPLE = '[\n  {"product": "Notion Template", "price": 19, "units": 120, "active": true, "launched": "2026-01-15"},\n  {"product": "Budget Sheet, Pro", "price": 29, "units": 45, "active": true, "launched": "2026-03-02"},\n  {"product": "Icon Pack", "price": 9, "units": 300, "active": false, "launched": ""}\n]';
  var DELIM_MAP = { auto: 'auto', comma: ',', semicolon: ';', tab: '\t', pipe: '|' };
  var DELIM_NAME = { ',': 'Comma', ';': 'Semicolon', '\t': 'Tab', '|': 'Pipe' };

  function init() {
    var root = document.getElementById('cj-tool');
    if (!root) return;
    var $ = function (id) { return document.getElementById(id); };
    var els = {
      input: $('cj-input'), output: $('cj-output'), delimiter: $('cj-delimiter'), header: $('cj-header'),
      typed: $('cj-typed'), pretty: $('cj-pretty'), alerts: $('cj-alerts'), stats: $('cj-stats'),
      inLabel: $('cj-in-label'), outLabel: $('cj-out-label'), typedField: $('cj-field-typed'), prettyField: $('cj-field-pretty'),
      copy: $('cj-copy'), download: $('cj-download'), swap: $('cj-swap'), sample: $('cj-sample'), clear: $('cj-clear'),
      status: $('cj-copy-status')
    };
    var lastOutput = '';
    var lastExt = 'json';

    function selectedMode() {
      var checked = root.querySelector('input[name="cj-mode"]:checked');
      return checked ? checked.value : 'csv2json';
    }
    function callout(type, html) {
      var icons = {
        error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>',
        warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
        info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>'
      };
      return '<div class="callout ' + type + '">' + icons[type] + '<p>' + html + '</p></div>';
    }
    function stat(k, v, s, accent) {
      return '<div class="stat' + (accent ? ' accent' : '') + '"><p class="k">' + k + '</p><p class="v">' + v + '</p>' + (s ? '<p class="s">' + s + '</p>' : '') + '</div>';
    }
    function setModeLabels() {
      var mode = selectedMode();
      var isCsv = mode === 'csv2json';
      els.inLabel.textContent = isCsv ? 'CSV input' : 'JSON input';
      els.outLabel.textContent = isCsv ? 'JSON output' : 'CSV output';
      els.input.placeholder = isCsv ? 'Paste CSV here — e.g. name,email,plan…' : 'Paste a JSON array of objects here — e.g. [{"name":"Ava","plan":"pro"}]';
      els.typedField.style.display = isCsv ? '' : 'none';
      els.prettyField.style.display = isCsv ? '' : 'none';
      els.download.textContent = isCsv ? 'Download .json' : 'Download .csv';
    }
    function update() {
      setModeLabels();
      var mode = selectedMode();
      var opts = {
        delimiter: DELIM_MAP[els.delimiter.value] || 'auto',
        header: els.header.checked,
        typed: els.typed.checked,
        pretty: els.pretty.checked
      };
      var res = mode === 'csv2json' ? CJ.csvToJson(els.input.value, opts) : CJ.jsonToCsv(els.input.value, opts);
      window.__lastCjResult = res;
      els.status.textContent = '';
      if (!res.ok) {
        els.alerts.innerHTML = callout('error', res.error);
        els.output.value = '';
        els.stats.innerHTML = '';
        lastOutput = '';
        return;
      }
      var out = mode === 'csv2json' ? res.json : res.csv;
      els.output.value = out;
      lastOutput = out;
      lastExt = mode === 'csv2json' ? 'json' : 'csv';
      var delimName = res.delimiter ? (DELIM_NAME[res.delimiter] || res.delimiter) : '—';
      var bytes = (typeof TextEncoder !== 'undefined') ? new TextEncoder().encode(out).length : out.length;
      var s = '';
      s += stat(mode === 'csv2json' ? 'Data rows → JSON objects' : 'JSON records → CSV rows', String(res.rows), res.truncated ? 'capped at 10,000 rows' : 'converted in your browser', true);
      s += stat('Columns', String(res.columns), mode === 'csv2json' ? 'keys in every object' : 'fields read from the JSON');
      s += stat('Delimiter', delimName, mode === 'csv2json' ? (els.delimiter.value === 'auto' ? 'detected from the first line' : 'chosen by you') : 'separator between CSV fields');
      s += stat('Output size', bytes.toLocaleString('en-US') + ' B', out.split('\n').length + ' lines');
      els.stats.innerHTML = s;
      var warn = '';
      if (res.truncated) warn += callout('warn', 'Only the first 10,000 rows were converted to keep the browser responsive. Split larger files before converting.');
      els.alerts.innerHTML = warn;
    }

    function loadSample() {
      var mode = selectedMode();
      els.input.value = mode === 'csv2json' ? CSV_SAMPLE : JSON_SAMPLE;
      els.delimiter.value = 'auto';
      els.header.checked = true;
      els.typed.checked = true;
      els.pretty.checked = true;
      update();
    }

    var radios = root.querySelectorAll('input[name="cj-mode"]');
    Array.prototype.forEach.call(radios, function (r) {
      r.addEventListener('change', function () {
        var mode = selectedMode();
        var other = mode === 'csv2json' ? JSON_SAMPLE : CSV_SAMPLE;
        if (els.input.value.trim() === '' || els.input.value === other) {
          els.input.value = mode === 'csv2json' ? CSV_SAMPLE : JSON_SAMPLE;
        }
        update();
      });
    });

    root.addEventListener('input', function (e) {
      if (e.target === els.input || e.target === els.delimiter) update();
    });
    root.addEventListener('change', function (e) {
      if (e.target === els.input || e.target === els.delimiter || e.target === els.header || e.target === els.typed || e.target === els.pretty) update();
    });

    if (els.copy) els.copy.addEventListener('click', function () {
      if (!lastOutput) return;
      var kind = lastExt === 'json' ? 'JSON' : 'CSV';
      SHC.copyText(lastOutput).then(function () {
        els.status.textContent = 'Copied ' + kind + ' to clipboard.';
      }).catch(function () {
        els.status.textContent = 'Copy failed — select the output box and press Ctrl/Cmd+C.';
      });
    });

    if (els.download) els.download.addEventListener('click', function () {
      if (!lastOutput) return;
      var type = lastExt === 'json' ? 'application/json' : 'text/csv';
      var blob = new Blob([lastOutput], { type: type + ';charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'converted.' + lastExt;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      els.status.textContent = 'Downloaded converted.' + lastExt;
    });

    if (els.swap) els.swap.addEventListener('click', function () {
      if (!lastOutput) return;
      var mode = selectedMode();
      var next = mode === 'csv2json' ? 'json2csv' : 'csv2json';
      els.input.value = lastOutput;
      var radio = root.querySelector('input[name="cj-mode"][value="' + next + '"]');
      if (radio) radio.checked = true;
      update();
      els.status.textContent = 'Output moved to input — direction switched.';
    });

    if (els.sample) els.sample.addEventListener('click', loadSample);
    if (els.clear) els.clear.addEventListener('click', function () {
      els.input.value = '';
      els.output.value = '';
      lastOutput = '';
      els.status.textContent = '';
      update();
    });

    loadSample();
  }

  SHC.CJ = CJ;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
