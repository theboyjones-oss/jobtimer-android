/* =====================================================================
   JobTimer Android — "Scan job sheet" (app only).
   The app photographs a job sheet and reads its barcodes and printed text
   on the phone (Google ML Kit, offline). This file turns that into job
   details, lets the user pick the operation, and fills the estimator.
     Job title   ← the sheet's description (e.g. RBV SUBSTRATE KIT - TI)
     Job number  ← Job-Suffix (e.g. 3759731-0000)
     Op number   ← the operation picked (e.g. OP30)
     Hours/part  ← that operation's Run Time (setup time is ignored)
     # of parts  ← Qty
     Notes       ← part number + revision
   ===================================================================== */
(function (global) {
  'use strict';

  /* ---------------- Parser (pure; also run by the test suite) ---------------- */
  var NUM = /^\d*[.,]\d+$|^\d+$/;
  function num(s) { return parseFloat(String(s).replace(',', '.')); }
  function norm(l) {
    var b = l.box;
    return { text: String(l.text || '').replace(/\s+/g, ' ').trim(), l: b[0], t: b[1], r: b[2], b: b[3], cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, h: Math.max(8, b[3] - b[1]) };
  }
  function sameRow(a, b) { return Math.abs(a.cy - b.cy) < Math.max(a.h, b.h) * 0.75; }

  function parseJobSheet(data) {
    var lines = (data.lines || []).map(norm).filter(function (l) { return l.text; });
    var codes = (data.barcodes || []).map(function (c) { return { value: String(c.value || '').trim(), box: c.box || [0, 0, 0, 0] }; });
    var out = { jobTitle: '', jobNumber: '', part: '', revision: '', qty: '', ops: [], found: 0 };
    lines.sort(function (a, b) { return a.t - b.t || a.l - b.l; });

    // where the header ends: first "Eng Doc Ref" or first operation marker
    var opRe = /^Op\.?\s*0*(\d{1,4})\b/i;
    var firstOp = lines.filter(function (l) { return opRe.test(l.text); })[0];
    var engDoc = lines.filter(function (l) { return /eng\s*doc/i.test(l.text); })[0];
    var headerEnd = engDoc ? engDoc.t : (firstOp ? firstOp.t : Infinity);
    var header = lines.filter(function (l) { return l.cy < headerEnd; });

    // job number
    var m, i;
    for (i = 0; i < header.length && !out.jobNumber; i++) if ((m = /\b(\d{6,8})\s*-\s*(\d{4})\b/.exec(header[i].text))) out.jobNumber = m[1] + '-' + m[2];
    var fast = codes.map(function (c) { return /^(\d{6,8})%(\d{1,4})%0*(\d{1,4})$/.exec(c.value); }).filter(Boolean);
    if (!out.jobNumber && fast.length) out.jobNumber = fast[0][1] + '-' + ('0000' + fast[0][2]).slice(-4);
    if (!out.jobNumber) for (i = 0; i < codes.length && !out.jobNumber; i++) if (/^\d{6,8}$/.test(codes[i].value)) out.jobNumber = codes[i].value;

    // part number + revision
    var partRe = /\b([A-Z]-\d{4}-\d{4}-\d{2})\b/;
    var partLine = null;
    for (i = 0; i < header.length && !out.part; i++) if ((m = partRe.exec(header[i].text))) { out.part = m[1]; partLine = header[i]; }
    if (!out.part) for (i = 0; i < codes.length && !out.part; i++) if ((m = partRe.exec(codes[i].value))) out.part = m[1];
    for (i = 0; i < header.length && !out.revision; i++) {
      if ((m = /revision\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-]*)/i.exec(header[i].text))) out.revision = m[1];
      else if (/^revision$/i.test(header[i].text)) {
        var right = header.filter(function (x) { return sameRow(x, header[i]) && x.l > header[i].r; }).sort(function (a, b) { return a.l - b.l; })[0];
        if (right) out.revision = right.text.split(' ')[0];
      }
    }

    // quantity
    for (i = 0; i < header.length && !out.qty; i++) {
      if ((m = /\bqty\s*[:\-]?\s*(\d+(?:[.,]\d+)?)\s*(?:un|ea|pcs)?\b/i.exec(header[i].text))) out.qty = String(num(m[1]));
      else if (/^qty$/i.test(header[i].text)) {
        var q = header.filter(function (x) { return sameRow(x, header[i]) && x.l > header[i].r && /^\d+/.test(x.text); }).sort(function (a, b) { return a.l - b.l; })[0];
        if (q) out.qty = String(num(q.text));
      }
    }
    if (!out.qty) for (i = 0; i < codes.length && !out.qty; i++) if (/^\d{1,5}$/.test(codes[i].value) && codes[i].box[1] < headerEnd) out.qty = codes[i].value;

    // description: the text line under the part number, above "Eng Doc Ref"
    var skip = /job|suffix|revision|\bqty\b|page\s*\d|sheet|eng\s*doc|planner|notes|^\d|^[A-Z]-\d{4}/i;
    var cands = header.filter(function (l) {
      return (!partLine || l.t > partLine.b - 2) && /[A-Za-z]{3,}/.test(l.text) && !skip.test(l.text);
    });
    if (cands.length) {
      cands.sort(function (a, b) { return a.t - b.t; });
      out.jobTitle = cands[0].text.slice(0, 60);
    }

    // operations
    var markers = lines.filter(function (l) { return opRe.test(l.text); }).sort(function (a, b) { return a.t - b.t; });
    markers.forEach(function (mk, k) {
      var start = mk.t - mk.h * 2.6;
      var end = k + 1 < markers.length ? markers[k + 1].t - markers[k + 1].h * 2.6 : start + mk.h * 12;
      var block = lines.filter(function (l) { return l.cy >= start && l.cy < end; });
      // an operation's times always sit above its own "Fast Entry Code" row: never look past it
      var fastLine = block.filter(function (l) { return /fast\s*entry/i.test(l.text) && l.t > mk.t - mk.h; })[0];
      if (fastLine) block = block.filter(function (l) { return l.cy < fastLine.cy; });
      var op = { op: String(parseInt(opRe.exec(mk.text)[1], 10)), code: '', title: '', dept: '', runHours: null };
      var setupLbl = null, runLbl = null;
      block.forEach(function (l) {
        if (!op.code && /^[A-Z]{1,3}\d{2,5}$/.test(l.text) && l.l > mk.l) op.code = l.text;
        if (/setup\s*time/i.test(l.text)) setupLbl = l;
        if (/run\s*time/i.test(l.text)) { runLbl = l; var mm = /run\s*time\s*[:\-]?\s*(\d*[.,]\d+|\d+)/i.exec(l.text); if (mm) op.runHours = num(mm[1]); }
      });
      if (runLbl && op.runHours === null) {
        var v = block.filter(function (x) { return x !== runLbl && sameRow(x, runLbl) && x.l > runLbl.l && NUM.test(x.text); }).sort(function (a, b) { return a.l - b.l; })[0];
        if (v) op.runHours = num(v.text);
      }
      // title on the work-centre row, department on the "Op." row, between the code and the time labels
      var codeLine = block.filter(function (l) { return l.text === op.code; })[0];
      var limit = Math.min(setupLbl ? setupLbl.l : Infinity, runLbl ? runLbl.l : Infinity);
      function textOnRow(ref) {
        return block.filter(function (l) { return ref && sameRow(l, ref) && l !== ref && l.l > mk.r - 4 && l.r <= limit + 4 && /[A-Za-z]{3,}/.test(l.text) && l.text !== op.code && !/time|fast entry|op\.?\s*\d/i.test(l.text); })
          .sort(function (a, b) { return a.l - b.l; });
      }
      var tl = textOnRow(codeLine || mk).filter(function (l) { return !codeLine || l.l > codeLine.r; });
      if (tl.length) op.title = tl.map(function (l) { return l.text; }).join(' ');
      var dl = textOnRow(mk);
      if (dl.length) op.dept = dl.map(function (l) { return l.text; }).join(' ');
      if (op.title === op.dept) op.dept = '';
      out.ops.push(op);
    });
    // operations only seen in Fast Entry barcodes (text unreadable) still appear
    fast.forEach(function (f) {
      var n = String(parseInt(f[3], 10));
      if (!out.ops.some(function (o) { return o.op === n; })) out.ops.push({ op: n, code: '', title: '', dept: '', runHours: null });
    });
    out.ops.sort(function (a, b) { return a.op - b.op; });
    out.found = ['jobTitle', 'jobNumber', 'qty'].filter(function (k) { return out[k]; }).length + (out.ops.length ? 1 : 0);
    return out;
  }

  global.__jtParseJobSheet = parseJobSheet;
  if (typeof module !== 'undefined' && module.exports) { module.exports = { parseJobSheet: parseJobSheet }; return; }

  /* ---------------- In the app ---------------- */
  var BR = global.JobTimerAndroid;
  var doc = global.document;
  if (!doc || !BR || !BR.scanJobSheet || global.__jtSheetScanLoaded) return;
  global.__jtSheetScanLoaded = true;
  function $(id) { return doc.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(msg) { try { BR.toast(msg); } catch (e) {} }
  function setField(id, v) {
    var el = $(id); if (!el) return;
    el.value = v == null ? '' : String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  var lastHeader = null;   // page 2 of a sheet has no header: reuse page 1's for the same job

  // the Scan button, at the top of Job Details & Estimator
  var est = $('win_estimator');
  if (est && !$('jtScanSheetBtn')) {
    var btn = doc.createElement('button');
    btn.type = 'button'; btn.id = 'jtScanSheetBtn'; btn.className = 'btn btn-outline';
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.5"/></svg><span>Scan job sheet</span>';
    btn.addEventListener('click', function () { btn.disabled = true; BR.scanJobSheet(); setTimeout(function () { btn.disabled = false; }, 1500); });
    // Scan op barcode: the Fast Entry code under each op on a job sheet
    var opBtn = doc.createElement('button');
    opBtn.type = 'button'; opBtn.id = 'jtScanOpBtn'; opBtn.className = 'btn btn-outline';
    opBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10 8v8M13 8v8M16 8v8"/></svg><span>Scan op barcode</span>';
    opBtn.addEventListener('click', function () {
      if (!BR.scanBarcode) return;
      opBtn.disabled = true; BR.scanBarcode('op', 'Scan op barcode'); setTimeout(function () { opBtn.disabled = false; }, 1500);
    });
    var row = doc.createElement('div');
    row.id = 'jtScanRow';
    row.appendChild(btn); row.appendChild(opBtn);
    var head = est.querySelector('.section-head');
    if (head && head.nextSibling) est.insertBefore(row, head.nextSibling); else est.insertBefore(row, est.firstChild);
  }

  /* the scanned job stays active (and survives a restart) so "Next op" can step through its operations */
  var STATE_KEY = 'jt_sheet_job_v1';
  var state = null;
  try { state = JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); } catch (e) { state = null; }
  function saveState() {
    try { if (state) localStorage.setItem(STATE_KEY, JSON.stringify(state)); else localStorage.removeItem(STATE_KEY); } catch (e) {}
    if (state && state.info) saveLib(state.info);
  }

  /* every scanned sheet is remembered (newest 40), so an op barcode can reopen its job later */
  var LIB_KEY = 'jt_sheet_library_v1';
  function loadLib() { try { return JSON.parse(localStorage.getItem(LIB_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function saveLib(info) {
    var base = jobBase(info.jobNumber); if (!base) return;
    var lib = loadLib();
    lib[base] = { at: Date.now(), info: info };
    var keys = Object.keys(lib).sort(function (a, b) { return lib[b].at - lib[a].at; });
    keys.slice(40).forEach(function (k) { delete lib[k]; });
    try { localStorage.setItem(LIB_KEY, JSON.stringify(lib)); } catch (e) {}
  }

  /* ---- actual vs estimate: the timer's time for each op is saved when you move on ---- */
  var LOG_KEY = 'jt_op_log_v1';
  function loadLog() { try { var a = JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function estMsFor(info, op) { var q = parseFloat(info.qty) || 0; return op && op.runHours != null && q > 0 ? Math.round(op.runHours * q * 3600000) : 0; }
  function hms(ms) {
    var neg = ms < 0; ms = Math.abs(ms);
    var t = Math.round(ms / 1000), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
    return (neg ? '-' : '') + (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + sec).slice(-2);
  }
  function record(info, op, ms) {
    op.actualMs = (op.actualMs || 0) + ms;
    var log = loadLog(), hit = null;
    log.forEach(function (r) { if (r.job === info.jobNumber && String(r.op) === String(op.op)) hit = r; });
    if (!hit) { hit = { job: info.jobNumber || '', title: info.jobTitle || '', part: info.part || '', op: op.op, opTitle: op.title || op.dept || '', code: op.code || '', actualMs: 0 }; log.push(hit); }
    hit.actualMs += ms; hit.qty = info.qty || ''; hit.runHours = op.runHours; hit.estMs = estMsFor(info, op); hit.last = Date.now();
    if (log.length > 600) log = log.slice(log.length - 600);
    try { localStorage.setItem(LOG_KEY, JSON.stringify(log)); } catch (e) {}
    renderReport();
  }
  /** Saves the timer's time against the current op and clears the timer (restarting it if it was running and keepRunning). */
  function leaveOp(keepRunning) {
    var SW = global.JTStopwatch;
    if (!SW || !state || state.idx == null || state.idx < 0) return '';
    var op = state.info.ops[state.idx]; if (!op) return '';
    var ms = SW.elapsed();
    if (ms < 1000) return '';
    var was = SW.isRunning();
    record(state.info, op, ms);
    saveState();
    SW.reset();
    if (keepRunning && was) SW.start();
    var est = estMsFor(state.info, op);
    return 'OP' + op.op + ' took ' + hms(op.actualMs) + (est ? ' (estimate ' + hms(est) + ')' : '') + '. ';
  }
  function hrsText(h) { return h == null ? '' : String(Math.round(h * 1000) / 1000); }

  /* multi-page sheets: "+ Add a page" scans another page into the same job */
  var addTarget = null;      // 'picker' (job still being chosen) or 'bar' (job in progress)
  var pickerInfo = null;     // the job shown in the picker
  function jobBase(n) { return n ? String(n).split('-')[0] : ''; }
  function mergePage(into, page) {
    ['jobTitle', 'jobNumber', 'qty', 'part', 'revision'].forEach(function (k) { if (!into[k] && page[k]) into[k] = page[k]; });
    var added = [];
    page.ops.forEach(function (o) {
      var have = null;
      into.ops.forEach(function (x) { if (String(x.op) === String(o.op)) have = x; });
      if (have) { ['code', 'title', 'dept'].forEach(function (k) { if (!have[k] && o[k]) have[k] = o[k]; }); if (have.runHours == null && o.runHours != null) have.runHours = o.runHours; }
      else { into.ops.push(o); added.push(o.op); }
    });
    into.ops.sort(function (a, b) { return (parseInt(a.op, 10) || 0) - (parseInt(b.op, 10) || 0); });
    if (added.length) into.pages = (into.pages || 1) + 1;
    return added;
  }
  function scanAnotherPage(target) { addTarget = target; BR.scanJobSheet(); }

  function fillOp(i, quiet, prefix) {
    var info = state.info, op = i >= 0 ? info.ops[i] : null;
    if (state.idx != null && state.idx !== i) prefix = (prefix || '') + leaveOp(true);
    prefix = prefix || '';
    state.idx = i >= 0 ? i : null; saveState();
    setField('jobTitle', info.jobTitle);
    setField('jobNumber', info.jobNumber);
    setField('opNumber', op ? 'OP' + op.op : '');
    setField('estHours', op && op.runHours != null ? hrsText(op.runHours) : '');
    if (info.qty) setField('estParts', info.qty);
    var notes = [info.part, info.revision ? 'Rev ' + info.revision : ''].filter(Boolean).join(' ');
    setField('jobNotes', notes);
    closePicker();
    if (global.__jtSwitchTab) global.__jtSwitchTab('estimator');
    renderBar();
    var t = $('estResult');
    setTimeout(function () { if (t) t.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 80);
    if (!quiet) toast(prefix + (op && op.runHours == null ? 'OP' + op.op + ' has no run time. Enter hours per part, then tap Add to total.'
      : (op ? 'OP' + op.op + ' filled in. Check it, then tap Add to total.' : 'Job details filled in.')));
  }

  function closePicker() { var p = $('jtSheetPicker'); if (p) p.remove(); }

  /* ---- Next op bar, just under Add to total ---- */
  function renderBar() {
    var bar = $('jtNextOpBar');
    var add = $('addTotalBtn');
    if (!state || !state.info || !state.info.ops.length || state.idx == null || !add) { if (bar) bar.remove(); return; }
    if (!bar) {
      bar = doc.createElement('div');
      bar.id = 'jtNextOpBar';
      add.parentNode.insertBefore(bar, add.nextSibling);
      bar.addEventListener('click', function (e) {
        if (e.target.closest('.jt-nextop-page')) { scanAnotherPage('bar'); return; }
        if (e.target.closest('.jt-nextop-prev')) { if (state.idx > 0) fillOp(state.idx - 1); return; }
        if (e.target.closest('.jt-nextop-info')) { showPicker(state.info); return; }
        if (e.target.closest('.jt-optimer-btn')) {
          var SW = global.JTStopwatch; if (!SW) return;
          if (SW.isRunning()) SW.pause(); else SW.start();
          tickBar();
          return;
        }
        if (e.target.closest('.jt-nextop-close')) { var m1 = leaveOp(false); state = null; saveState(); renderBar(); toast(m1 + 'Job sheet closed.'); return; }
        if (e.target.closest('.jt-nextop-btn')) {
          if (state.idx < state.info.ops.length - 1) fillOp(state.idx + 1);
          else { var m2 = leaveOp(false); state = null; saveState(); renderBar(); toast(m2 + 'Job sheet finished. Op times are on the Analytics tab.'); }
        }
      });
    }
    var ops = state.info.ops, i = state.idx, cur = ops[i], nxt = ops[i + 1], prv = ops[i - 1];
    var pg = state.info.pages > 1 ? ' · ' + state.info.pages + ' pages' : '';
    bar.innerHTML =
      '<div class="jt-nextop-info"><span class="jt-nextop-k">' + esc(state.info.jobNumber || 'Job sheet') + '</span>' +
        '<span class="jt-nextop-now"><b>OP' + esc(cur.op) + '</b> · op ' + (i + 1) + ' of ' + ops.length + pg + ' <span class="jt-nextop-list">▾</span></span></div>' +
      '<div class="jt-optimer"><span class="jt-optimer-ico">⏱</span><span class="jt-optimer-clock">0:00</span><span class="jt-optimer-est"></span>' +
        '<button type="button" class="btn btn-outline jt-optimer-btn">Start</button></div>' +
      '<div class="jt-nextop-nav"><button type="button" class="btn btn-outline jt-nextop-prev"' + (prv ? '' : ' disabled') + ' aria-label="Previous op">←' + (prv ? ' <b>OP' + esc(prv.op) + '</b>' : '') + '</button>' +
      '<button type="button" class="btn btn-outline jt-nextop-btn">' +
        (nxt ? 'Next op → <b>OP' + esc(nxt.op) + '</b>' + (nxt.runHours != null ? ' · ' + esc(hrsText(nxt.runHours)) + ' h' : '') : 'Finish job') +
      '</button></div>' +
      '<button type="button" class="jt-nextop-page" aria-label="Add another page">+ Page</button>' +
      '<button type="button" class="jt-nextop-close" aria-label="Close job sheet">×</button>';
    tickBar();
  }

  // the op timer on the bar: this op's time so far (saved + the running timer) against its estimate
  function tickBar() {
    var bar = $('jtNextOpBar');
    if (!bar || !state || state.idx == null) return;
    var SW = global.JTStopwatch, op = state.info.ops[state.idx]; if (!op) return;
    var ms = (op.actualMs || 0) + (SW ? SW.elapsed() : 0), est = estMsFor(state.info, op);
    var clock = bar.querySelector('.jt-optimer-clock'), estEl = bar.querySelector('.jt-optimer-est'), b = bar.querySelector('.jt-optimer-btn');
    if (!clock) return;
    clock.textContent = hms(ms);
    estEl.textContent = est ? 'of ' + hms(est) + ' est' : 'no estimate';
    bar.querySelector('.jt-optimer').classList.toggle('over', !!est && ms > est);
    var run = SW && SW.isRunning(), label = run ? 'Pause' : (SW && SW.elapsed() > 0 ? 'Resume' : 'Start');
    if (b.textContent !== label) b.textContent = label;
    b.classList.toggle('btn-primary', !run); b.classList.toggle('btn-outline', !!run);
  }
  setInterval(tickBar, 500);

  /* ---- picker: run times are editable before you choose ---- */
  function showPicker(info) {
    closePicker();
    pickerInfo = info;
    var ops = info.ops;
    var rows = ops.map(function (o, i) {
      var title = o.title || o.dept || 'Operation ' + o.op;
      var sub = [o.code, o.title && o.dept ? o.dept : ''].filter(Boolean).join(' · ');
      return '<div class="jt-sheet-op" data-i="' + i + '">' +
        '<button type="button" class="jt-sheet-pick" data-i="' + i + '"><span class="jt-sheet-opn">OP ' + esc(o.op) + '</span>' +
          '<span class="jt-sheet-opt"><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></button>' +
        '<label class="jt-sheet-hrs"><span>hrs/part</span><input type="number" inputmode="decimal" step="0.001" min="0" data-i="' + i + '" value="' + esc(hrsText(o.runHours)) + '" placeholder="–"></label>' +
      '</div>';
    }).join('');
    var p = doc.createElement('div');
    p.id = 'jtSheetPicker';
    p.innerHTML = '<div class="jt-sheet-box" role="dialog" aria-label="Job sheet">' +
      '<div class="jt-sheet-k">Job sheet found</div>' +
      '<h3>' + esc(info.jobTitle || 'Untitled job') + '</h3>' +
      '<div class="jt-sheet-meta">' +
        (info.jobNumber ? '<span>Job <b>' + esc(info.jobNumber) + '</b></span>' : '') +
        (info.qty ? '<span>Qty <b>' + esc(info.qty) + '</b></span>' : '') +
        (info.part ? '<span>' + esc(info.part) + (info.revision ? ' · Rev ' + esc(info.revision) : '') + '</span>' : '') +
        (info.pages > 1 ? '<span><b>' + info.pages + '</b> pages</span>' : '') +
      '</div>' +
      (ops.length ? '<div class="jt-sheet-q">Which operation are you doing? <small>Hours per part come from each Run Time; change any you need to.</small></div><div class="jt-sheet-ops">' + rows + '</div>'
                  : '<div class="jt-sheet-q">No operations found on this page, so only the job details will be filled in.</div>') +
      '<button type="button" class="jt-sheet-addpage">+ Add another page</button>' +
      '<div class="jt-sheet-btns"><button type="button" class="jt-sheet-cancel">Cancel</button>' +
        (ops.length ? '' : '<button type="button" class="jt-sheet-fill">Fill in job details</button>') + '</div>' +
      '</div>';
    doc.body.appendChild(p);
    p.addEventListener('input', function (e) {
      var inp = e.target.closest('.jt-sheet-hrs input'); if (!inp) return;
      var v = parseFloat(String(inp.value).replace(',', '.'));
      ops[parseInt(inp.getAttribute('data-i'), 10)].runHours = isFinite(v) && v > 0 ? v : null;
    });
    p.addEventListener('click', function (e) {
      if (e.target === p || e.target.closest('.jt-sheet-cancel')) { closePicker(); return; }
      if (e.target.closest('.jt-sheet-addpage')) { scanAnotherPage('picker'); return; }
      if (e.target.closest('.jt-sheet-hrs')) return;          // editing the hours, not choosing
      var pre = '';
      if (state && state.info !== info) pre = leaveOp(true);
      if (!state || state.info !== info) state = { info: info, idx: null };
      if (e.target.closest('.jt-sheet-fill')) { fillOp(-1, false, pre); return; }
      var b = e.target.closest('.jt-sheet-op');
      if (b) fillOp(parseInt(b.getAttribute('data-i'), 10), false, pre);
    });
  }

  // a change you make to Hours per part is remembered for that operation
  var hoursField = $('estHours');
  if (hoursField) hoursField.addEventListener('input', function () {
    if (!state || state.idx == null || state.idx < 0) return;
    var op = state.info.ops[state.idx]; if (!op) return;
    var v = parseFloat(String(hoursField.value).replace(',', '.'));
    if (isFinite(v) && v > 0) { op.runHours = v; saveState(); }
  });
  renderBar();

  // native → page
  global.__jtSheetResult = function (json, error) {
    var target = addTarget; addTarget = null;
    if (error) { if (error !== 'cancelled') toast(error); return; }
    var data; try { data = JSON.parse(json); } catch (e) { toast('Couldn\'t read that photo.'); return; }
    var info = parseJobSheet(data);
    // nothing sheet-like (no job number, part number or operations)? say so, don't reuse an earlier sheet
    if (!info.jobNumber && !info.part && !info.ops.length) {
      toast('Couldn\'t find a job sheet in that photo. Try again with the whole sheet flat, in frame and well lit.');
      return;
    }
    // adding a page to the job in the picker or in progress
    var into = target === 'bar' && state ? state.info : (target === 'picker' ? pickerInfo : null);
    if (into) {
      if (info.jobNumber && into.jobNumber && jobBase(info.jobNumber) !== jobBase(into.jobNumber)) {
        toast('That page is from job ' + info.jobNumber + ', not ' + into.jobNumber + '. Opening it as a new job.');
      } else {
        var curOp = target === 'bar' && state.idx != null ? state.info.ops[state.idx] : null;
        var added = mergePage(into, info);
        var msg = added.length ? 'Page ' + into.pages + ' added: OP' + added.join(', OP') + '.'
          : 'No new operations on that page. It may already be scanned.';
        if (target === 'bar') {
          if (curOp) state.idx = state.info.ops.indexOf(curOp);
          saveState(); renderBar(); toast(msg);
        } else { showPicker(into); toast(msg); }
        return;
      }
    }
    // page 2 of a sheet has no header: borrow page 1's for the same job
    if (lastHeader && (!info.jobTitle || !info.qty) && (!info.jobNumber || info.jobNumber.split('-')[0] === lastHeader.jobNumber.split('-')[0])) {
      ['jobTitle', 'jobNumber', 'qty', 'part', 'revision'].forEach(function (k) { if (!info[k]) info[k] = lastHeader[k]; });
    }
    if (info.jobNumber && info.jobTitle) lastHeader = info;
    showPicker(info);
  };

  /* ---- Op barcode (Fast Entry code, e.g. 3759731%00%040) ---- */
  var FAST = /^(\d{6,8})%(\d{1,4})%0*(\d{1,4})$/;
  global.__jtSheetBarcode = function (value, mode) {
    var m = FAST.exec(String(value || '').trim());
    if (!m) return false;
    var base = m[1], suffix = ('0000' + m[2]).slice(-4), opNo = String(parseInt(m[3], 10));
    var info = null;
    if (state && jobBase(state.info.jobNumber) === base) info = state.info;
    else { var lib = loadLib(); if (lib[base]) info = JSON.parse(JSON.stringify(lib[base].info)); }
    if (!info) {
      setField('jobNumber', base + '-' + suffix);
      setField('opNumber', 'OP' + opNo);
      if (global.__jtSwitchTab) global.__jtSwitchTab('estimator');
      toast('Job ' + base + '-' + suffix + ' hasn\'t been scanned yet. Scan its job sheet once to get the title and run times.');
      return true;
    }
    var idx = -1;
    info.ops.forEach(function (o, k) { if (String(o.op) === opNo) idx = k; });
    var note = '';
    if (idx < 0) {
      info.ops.push({ op: opNo, runHours: null, title: '', code: '', dept: '' });
      info.ops.sort(function (a, b) { return (parseInt(a.op, 10) || 0) - (parseInt(b.op, 10) || 0); });
      info.ops.forEach(function (o, k) { if (String(o.op) === opNo) idx = k; });
      note = 'OP' + opNo + ' wasn\'t on the scanned sheet. ';
    }
    var pre = '';
    if (state && state.info !== info) { pre = leaveOp(true); state = { info: info, idx: null }; }
    if (!state) state = { info: info, idx: null };
    fillOp(idx, false, pre + note);
    return true;
  };

  /* ---- Op times report (Analytics tab) ---- */
  var report = doc.createElement('div');
  report.id = 'jtOpReport';
  report.className = 'section';
  report.setAttribute('data-jt-in', 'analytics');
  var wrapEl = doc.querySelector('.wrap');
  if (wrapEl) wrapEl.insertBefore(report, $('jtAppSettings') || doc.querySelector('.wrap > .footer-space') || null);
  var clearArmed = false;
  function renderReport() {
    var log = loadLog();
    var jobs = {}, order = [];
    log.forEach(function (r) {
      var k = r.job || r.title || '?';
      if (!jobs[k]) { jobs[k] = { job: r.job, title: r.title, last: 0, rows: [] }; order.push(k); }
      jobs[k].rows.push(r); jobs[k].last = Math.max(jobs[k].last, r.last || 0);
    });
    order.sort(function (a, b) { return jobs[b].last - jobs[a].last; });
    var html = '<div class="jt-cardhead"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg><span>Op times: actual vs estimate</span></div>';
    if (!order.length) {
      html += '<p class="jt-rep-empty">Scan a job sheet and time each op with the timer on its bar. When you move to the next op, its time is saved here next to the estimate.</p>';
    } else {
      order.slice(0, 10).forEach(function (k) {
        var j = jobs[k], te = 0, ta = 0;
        j.rows.sort(function (a, b) { return (parseInt(a.op, 10) || 0) - (parseInt(b.op, 10) || 0); });
        var d = j.last ? new Date(j.last).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
        html += '<div class="jt-rep-job"><div class="jt-rep-head"><b>' + esc(j.title || 'Job') + '</b><span>' + esc(j.job || '') + (d ? ' · ' + d : '') + '</span></div>' +
          '<table class="jt-rep-table"><thead><tr><th>Op</th><th>Estimate</th><th>Actual</th><th>±</th></tr></thead><tbody>';
        j.rows.forEach(function (r) {
          te += r.estMs || 0; ta += r.actualMs || 0;
          var diff = r.estMs ? r.actualMs - r.estMs : null;
          html += '<tr><td>OP' + esc(r.op) + '</td><td>' + (r.estMs ? hms(r.estMs) : '–') + '</td><td>' + hms(r.actualMs) + '</td>' +
            '<td class="' + (diff == null ? '' : diff > 0 ? 'over' : 'under') + '">' + (diff == null ? '–' : (diff > 0 ? '+' : '') + hms(diff)) + '</td></tr>';
        });
        var td = te ? ta - te : null;
        html += '</tbody><tfoot><tr><td>Total</td><td>' + (te ? hms(te) : '–') + '</td><td>' + hms(ta) + '</td><td class="' + (td == null ? '' : td > 0 ? 'over' : 'under') + '">' + (td == null ? '–' : (td > 0 ? '+' : '') + hms(td)) + '</td></tr></tfoot></table></div>';
      });
      if (order.length > 10) html += '<p class="jt-rep-empty">Showing the 10 most recent jobs. Export includes all ' + order.length + '.</p>';
      html += '<div class="jt-rep-btns"><button type="button" class="btn btn-outline" data-rep="csv">Export CSV</button><button type="button" class="btn btn-outline" data-rep="clear">' + (clearArmed ? 'Tap again to clear' : 'Clear') + '</button></div>';
    }
    report.innerHTML = html;
  }
  report.addEventListener('click', function (e) {
    var b = e.target.closest('[data-rep]'); if (!b) return;
    if (b.getAttribute('data-rep') === 'csv') {
      var rows = [['Job', 'Job title', 'Part', 'Op', 'Op title', 'Qty', 'Hours per part', 'Estimate (min)', 'Actual (min)', 'Difference (min)', 'Last timed']];
      loadLog().forEach(function (r) {
        var e1 = r.estMs ? (r.estMs / 60000).toFixed(1) : '', a1 = (r.actualMs / 60000).toFixed(1);
        rows.push([r.job, r.title, r.part, 'OP' + r.op, r.opTitle, r.qty, r.runHours == null ? '' : r.runHours, e1, a1, r.estMs ? ((r.actualMs - r.estMs) / 60000).toFixed(1) : '', r.last ? new Date(r.last).toISOString().slice(0, 16).replace('T', ' ') : '']);
      });
      var csv = rows.map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n');
      try { BR.saveFile('jobtimer_op_times.csv', 'text/csv', csv); } catch (err) {}
      return;
    }
    if (!clearArmed) { clearArmed = true; renderReport(); setTimeout(function () { clearArmed = false; renderReport(); }, 3500); return; }
    clearArmed = false;
    try { localStorage.removeItem(LOG_KEY); } catch (err) {}
    renderReport();
    toast('Op times cleared.');
  });
  renderReport();

  // Back button closes the picker first
  var origBack = global.__jtBack;
  global.__jtBack = function () {
    if ($('jtSheetPicker')) { closePicker(); return 'handled'; }
    return origBack ? origBack() : 'exit';
  };
})(typeof window !== 'undefined' ? window : globalThis);
