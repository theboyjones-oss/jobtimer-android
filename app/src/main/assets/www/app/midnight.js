/* =====================================================================
   JobTimer Android — "Midnight" theme: tab bar, Daily Target card,
   Live Tracking dial (drives the existing Part Stopwatch) and Presets.
   App-only layer, injected by the app after the shared page's scripts.
   It only reads/clicks the page's own elements, so all saving, totals,
   sync and history logic stays exactly as on the website.
   ===================================================================== */
(function () {
  'use strict';
  if (window.__jtMidnight) return;
  window.__jtMidnight = true;

  var H = document.documentElement;
  var UI_KEY = 'jobtimer_ui_style_v1', TAB_KEY = 'jt_tab_v1', PRESETS_KEY = 'jobtimer_job_presets_v1';
  var TABS = ['estimator', 'timer', 'presets', 'analytics'];
  function $(id) { return document.getElementById(id); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function tr(key, fallback) { try { var v = window.t && window.t(key); if (v && v !== key) return v; } catch (e) {} return fallback; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
  function fire(node, type) { if (node) node.dispatchEvent(new Event(type, { bubbles: true })); }
  function isOn() { return H.classList.contains('jt-mn'); }
  function vibrate() { try { navigator.vibrate && navigator.vibrate(12); } catch (e) {} }

  var toastTimer = null;
  function toast(msg) {
    try { if (window.JobTimerAndroid && window.JobTimerAndroid.toast) { window.JobTimerAndroid.toast(msg); return; } } catch (e) {}
    var t = $('jtToast');
    if (!t) { t = el('<div id="jtToast"></div>'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  var ICON = {
    timer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2h5M12 2v3"/></svg>',
    estimator: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/></svg>',
    presets: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/><path d="M3 17.5l9 5 9-5" opacity=".6"/></svg>',
    analytics: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>',
    stopwatch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 10v3.5l2 1.5M9.5 2.5h5M12 2.5V6M18.5 6.5l1.5-1.5"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4" height="15" rx="1"/><rect x="14" y="4.5" width="4" height="15" rx="1"/></svg>',
    reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
    warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>'
  };

  /* ---------------- 1. Theme option ---------------- */
  var uiSelect = $('uiStyleSelect');
  if (uiSelect && !uiSelect.querySelector('option[value="midnight"]')) {
    var opt = document.createElement('option');
    opt.value = 'midnight'; opt.textContent = 'Midnight';
    uiSelect.insertBefore(opt, uiSelect.firstChild);
  }
  if (uiSelect && isOn()) uiSelect.value = 'midnight';
  if (uiSelect) uiSelect.addEventListener('change', function () {
    var on = uiSelect.value === 'midnight';
    H.classList.toggle('jt-mn', on);
    if (on) { refreshAll(); window.scrollTo(0, 0); }
  });

  /* ---------------- 1b. Midnight dark / light (the sun-moon button) ----------------
     Midnight has its own setting, dark by default; the page's own light/dark setting is
     left alone for the other themes. */
  var MODE_KEY = 'jt_midnight_mode_v1';
  var themeBtn = $('themeToggle');
  function setMidnightMode(mode) {
    H.classList.toggle('jt-mn-light', mode === 'light');
    store(MODE_KEY, mode);
    if (themeBtn && isOn()) themeBtn.setAttribute('aria-checked', mode === 'light' ? 'false' : 'true');
  }
  if (themeBtn) themeBtn.addEventListener('click', function (e) {
    if (!isOn()) return;               // other themes: page's normal light/dark toggle
    e.preventDefault(); e.stopImmediatePropagation();
    setMidnightMode(H.classList.contains('jt-mn-light') ? 'dark' : 'light');
    vibrate();
  }, true);
  setMidnightMode(store(MODE_KEY) === 'light' ? 'light' : 'dark');

  /* ---------------- 2. Which tab each part of the page belongs to ---------------- */
  function tag(node, tabs) { if (node) node.setAttribute('data-jt-in', tabs); }
  var wrap = document.querySelector('.wrap');
  tag($('cloudSyncBtn'), 'estimator');
  tag($('win_estimator'), 'estimator');
  tag(document.querySelector('.complete-row'), 'estimator');
  tag($('dynamicModulesContainer'), 'timer estimator analytics');
  tag($('win_stopwatch'), 'none');          // replaced by the Live Tracking dial
  tag($('win_running'), 'estimator');
  tag($('win_npt'), 'estimator');
  tag($('win_calc'), 'estimator');
  tag($('win_setup'), 'timer');
  tag($('win_weekly'), 'analytics');
  tag($('win_history'), 'analytics');
  if (wrap) Array.prototype.forEach.call(wrap.children, function (c) {
    if (c.hasAttribute('data-jt-in') || /^jt/.test(c.id || '')) return;
    if (c.classList.contains('topbar') || c.classList.contains('footer-space')) return;
    tag(c, 'analytics');                     // history views, reset, support, theme & language settings
  });

  /* ---------------- 3. Tab heading + Daily Target card ---------------- */
  var topbar = document.querySelector('.topbar');
  var heading = el('<div id="jtTabHeading"></div>');
  if (topbar && topbar.parentNode) topbar.parentNode.insertBefore(heading, topbar.nextSibling);

  var GAUGE_LEN = Math.PI * 54;
  var daily = el(
    '<div id="jtDaily" data-jt-in="estimator" role="button" tabindex="0">' +
      '<div class="jt-cardhead">' + ICON.target + '<span>Daily Target</span></div>' +
      '<div class="jt-daily-row">' +
        '<div class="jt-daily-today"><div class="jt-daily-k">Today</div><div class="jt-daily-v" id="jtDayTotal">0:00</div></div>' +
        '<div class="jt-gauge"><svg viewBox="0 0 132 72">' +
          '<defs><linearGradient id="jtGaugeGrad" x1="0" x2="1"><stop offset="0" stop-color="#3a7bf0"/><stop offset="1" stop-color="#5fe0d6"/></linearGradient></defs>' +
          '<path class="jt-gauge-track" d="M12 66 A54 54 0 0 1 120 66" fill="none" stroke="rgba(140,180,215,0.18)" stroke-width="9" stroke-linecap="round"/>' +
          '<path id="jtGaugeArc" d="M12 66 A54 54 0 0 1 120 66" fill="none" stroke="url(#jtGaugeGrad)" stroke-width="9" stroke-linecap="round" stroke-dasharray="0 999" style="filter:drop-shadow(0 0 5px rgba(92,208,255,.55))"/>' +
          '<circle id="jtGaugeDot" cx="12" cy="66" r="4" fill="#5fe0d6"/>' +
        '</svg><div class="jt-gauge-pct" id="jtDayPct">0%</div></div>' +
        '<div class="jt-daily-target"><div class="jt-daily-k">Target</div><div class="jt-daily-v" id="jtDayTarget">8:00<small>hrs</small></div></div>' +
      '</div>' +
    '</div>');
  var sync = $('cloudSyncBtn');
  if (sync && sync.parentNode) sync.parentNode.insertBefore(daily, sync.nextSibling);
  else if (wrap) wrap.insertBefore(daily, wrap.children[1] || null);
  daily.addEventListener('click', function () { var g = $('gaugeTapTarget') || $('todayProgressBtn'); if (g) g.click(); });

  function hm(label) { return String(label || '').replace(/\s*hrs?$/i, '') || '0:00'; }
  function refreshDaily() {
    var pct = parseFloat(H.dataset.dayPct) || 0;
    $('jtDayTotal').textContent = hm(H.dataset.dayTotalLabel);
    $('jtDayTarget').innerHTML = esc(hm(H.dataset.dayTargetLabel)) + '<small>hrs</small>';
    $('jtDayPct').textContent = Math.round(pct) + '%';
    var f = Math.max(0, Math.min(pct, 100)) / 100;
    $('jtGaugeArc').setAttribute('stroke-dasharray', (f * GAUGE_LEN).toFixed(1) + ' 999');
    $('jtGaugeArc').style.opacity = f > 0 ? '1' : '0';
    var a = Math.PI * (1 - f);
    $('jtGaugeDot').setAttribute('cx', (66 + 54 * Math.cos(a)).toFixed(1));
    $('jtGaugeDot').setAttribute('cy', (66 - 54 * Math.sin(a)).toFixed(1));
  }
  new MutationObserver(refreshDaily).observe(H, { attributes: true, attributeFilter: ['data-day-pct', 'data-day-total-label', 'data-day-target-label'] });

  /* ---------------- 4. Live Tracking (Timer tab) ---------------- */
  var C = 2 * Math.PI * 118;
  var ticks = '';
  for (var i = 0; i < 60; i++) {
    var ang = (i / 60) * 2 * Math.PI, big = i % 5 === 0;
    var r1 = big ? 132 : 135, r2 = 141;
    ticks += '<line x1="' + (150 + r1 * Math.sin(ang)).toFixed(1) + '" y1="' + (150 - r1 * Math.cos(ang)).toFixed(1) +
      '" x2="' + (150 + r2 * Math.sin(ang)).toFixed(1) + '" y2="' + (150 - r2 * Math.cos(ang)).toFixed(1) +
      '" class="' + (big ? 'jt-tick-big' : 'jt-tick') + '" stroke="' + (big ? 'rgba(170,215,245,0.65)' : 'rgba(140,180,215,0.28)') + '" stroke-width="' + (big ? 2 : 1.2) + '" stroke-linecap="round"/>';
  }
  var live = el(
    '<div id="jtLive" data-jt-in="timer">' +
      '<div class="jt-card jt-dial-card">' +
        '<div class="jt-dial">' +
          '<svg class="jt-ring" viewBox="0 0 300 300">' +
            '<defs>' +
              '<linearGradient id="jtRingGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5fe0d6"/><stop offset=".5" stop-color="#3fb2f2"/><stop offset="1" stop-color="#3a7bf0"/></linearGradient>' +
              '<radialGradient id="jtDiscGrad" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#1c3550"/><stop offset="1" stop-color="#0b1726"/></radialGradient>' +
            '</defs>' +
            '<circle class="jt-ring-glow" cx="150" cy="150" r="146" fill="none" stroke="rgba(92,208,255,0.10)" stroke-width="10" style="filter:blur(6px)"/>' +
            ticks +
            '<circle class="jt-ring-track" cx="150" cy="150" r="118" fill="none" stroke="rgba(90,150,200,0.20)" stroke-width="9"/>' +
            '<circle id="jtRingArc" cx="150" cy="150" r="118" fill="none" stroke="url(#jtRingGrad)" stroke-width="9" stroke-linecap="round" transform="rotate(-90 150 150)" stroke-dasharray="0 ' + C.toFixed(1) + '" style="filter:drop-shadow(0 0 8px rgba(92,208,255,.7))"/>' +
            '<circle class="jt-ring-disc" cx="150" cy="150" r="106" fill="url(#jtDiscGrad)" stroke="rgba(120,175,220,0.18)" stroke-width="1"/>' +
            '<circle id="jtRingTip" cx="150" cy="32" r="6" fill="#bff3ff" style="filter:drop-shadow(0 0 6px #5cd0ff)"/>' +
          '</svg>' +
          '<div class="jt-dial-inner">' +
            '<div class="jt-dial-icon">' + ICON.stopwatch + '</div>' +
            '<div class="jt-dial-clock" id="jtClock">00:00.0</div>' +
            '<div class="jt-dial-label">Active Part Timer</div>' +
            '<div class="jt-dial-btns">' +
              '<button type="button" class="jt-pill primary" id="jtStartPause"></button>' +
              '<button type="button" class="jt-pill" id="jtReset">' + ICON.reset + '<span></span></button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="jt-stats">' +
          '<div class="jt-stat"><div class="jt-stat-k">Hourly Output</div><div class="jt-stat-v" id="jtRate">0<small>/hr</small></div></div>' +
          '<div class="jt-stat"><div class="jt-stat-k">Parts Timed</div><div class="jt-stat-v" id="jtParts">1</div></div>' +
          '<div class="jt-stat"><div class="jt-stat-k">Est. Finish</div><div class="jt-stat-v" id="jtFinish">—</div></div>' +
        '</div>' +
        '<div class="jt-actions">' +
          '<button type="button" class="jt-act warn" id="jtLogRejects">' + ICON.warn + '<span>Log Rejects</span></button>' +
          '<button type="button" class="jt-act" id="jtNextPart">' + ICON.arrow + '<span>Next Part</span></button>' +
        '</div>' +
        '<div class="jt-hint" id="jtLiveHint">Start the timer and tap <b>Next Part</b> each time you finish one. Pause to see your measured hourly output.</div>' +
      '</div>' +
    '</div>');
  heading.parentNode.insertBefore(live, heading.nextSibling);

  var swStart = $('stopwatchStartBtn'), swStop = $('stopwatchStopBtn'), swReset = $('stopwatchResetBtn');
  var swClock = $('stopwatchClock'), swParts = $('stopwatchPartsInput'), swRate = $('hourlyOutputVal');
  function running() { return !!(swStart && swStart.disabled); }
  function clockSecs(txt) { var m = /^(\d+):(\d+)(?:\.(\d))?/.exec(txt || ''); return m ? (+m[1]) * 60 + (+m[2]) + (+(m[3] || 0)) / 10 : 0; }
  function estMinutes() {
    var r = $('estResult'); var m = /(\d+):(\d{2})/.exec(r ? r.textContent : '');
    return m ? (+m[1]) * 60 + (+m[2]) : 0;
  }
  function refreshLive() {
    if (!swClock) return;
    var txt = swClock.textContent.trim();
    $('jtClock').textContent = txt;
    var s = clockSecs(txt), f = (s % 60) / 60;
    if (s > 0 && f === 0) f = 1;
    $('jtRingArc').setAttribute('stroke-dasharray', (f * C).toFixed(1) + ' ' + C.toFixed(1));
    var a = f * 2 * Math.PI;
    $('jtRingTip').setAttribute('cx', (150 + 118 * Math.sin(a)).toFixed(1));
    $('jtRingTip').setAttribute('cy', (150 - 118 * Math.cos(a)).toFixed(1));
    var run = running();
    var sp = $('jtStartPause');
    var label = run ? 'Pause' : (s > 0 ? 'Resume' : tr('start_btn', 'Start'));
    var want = (run ? 'p' : 's') + label;
    if (sp.getAttribute('data-k') !== want) {
      sp.setAttribute('data-k', want);
      sp.innerHTML = (run ? ICON.pause : ICON.play) + '<span>' + esc(label.toUpperCase()) + '</span>';
    }
    var rs = $('jtReset').querySelector('span'); var rl = tr('reset_btn', 'Reset').toUpperCase();
    if (rs.textContent !== rl) rs.textContent = rl;
    $('jtRate').innerHTML = esc(swRate ? swRate.textContent : '0') + '<small>/hr</small>';
    var parts = swParts ? (parseInt(swParts.value, 10) || 1) : 1;
    var planned = parseInt(($('estParts') || {}).value, 10) || 0;
    $('jtParts').innerHTML = planned > 0 ? '#' + parts + '<small> of ' + planned + '</small>' : String(parts);
    var mins = estMinutes();
    if (mins > 0) {
      var d = new Date(Date.now() + mins * 60000);
      $('jtFinish').textContent = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    } else $('jtFinish').textContent = '—';
  }
  $('jtStartPause').addEventListener('click', function () {
    vibrate();
    if (running()) { if (swStop) swStop.click(); } else if (swStart) swStart.click();
    refreshLive();
  });
  $('jtReset').addEventListener('click', function () { vibrate(); if (swReset) swReset.click(); refreshLive(); });
  $('jtNextPart').addEventListener('click', function () {
    if (!swParts) return;
    vibrate();
    swParts.value = (parseInt(swParts.value, 10) || 1) + 1;
    fire(swParts, 'input'); fire(swParts, 'change');
    refreshLive();
    toast('Part ' + swParts.value + ' started');
  });
  $('jtLogRejects').addEventListener('click', function () {
    switchTab('estimator');
    setTimeout(function () {
      var q = $('rejectQty');
      if (q) { q.scrollIntoView({ block: 'center', behavior: 'smooth' }); q.focus(); }
    }, 120);
  });
  setInterval(function () { if (isOn() && H.getAttribute('data-jt-tab') === 'timer') refreshLive(); }, 100);

  /* ---------------- 5. Presets tab ---------------- */
  var presetsView = el(
    '<div id="jtPresets" data-jt-in="presets">' +
      '<div id="jtPresetList"></div>' +
      '<button type="button" class="btn btn-primary jt-save-preset" id="jtSavePreset">+ Save current job as preset</button>' +
    '</div>');
  live.parentNode.insertBefore(presetsView, live.nextSibling);
  var presetSelect = $('presetSelect');
  var armedDelete = -1;

  function loadPresets() { try { var a = JSON.parse(store(PRESETS_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function choosePreset(idx) {
    if (!presetSelect) return false;
    presetSelect.value = String(idx);
    fire(presetSelect, 'change');
    return true;
  }
  function renderPresetList() {
    var list = $('jtPresetList'); if (!list) return;
    var ps = loadPresets();
    if (!ps.length) {
      list.innerHTML = '<div class="jt-card jt-empty">No presets yet.<br>Fill in a job on the <b>Estimator</b> tab, then tap <b>Save current job as preset</b>.</div>';
      return;
    }
    list.innerHTML = ps.map(function (p, i) {
      var title = p.title || p.number || 'Preset';
      var sub = [p.title && p.number ? p.number : '', p.op || ''].filter(Boolean).join('  ·  ');
      return '<div class="jt-card jt-preset" data-i="' + i + '">' +
        '<div class="jt-preset-main"><div class="jt-preset-title">' + esc(title) + '</div>' +
        (sub ? '<div class="jt-preset-sub">' + esc(sub) + '</div>' : '') + '</div>' +
        '<div class="jt-preset-hrs">' + esc(p.hours || 0) + ' h</div>' +
        '<button type="button" class="jt-icon-btn" data-act="edit" aria-label="Edit preset">' + ICON.edit + '</button>' +
        '<button type="button" class="jt-icon-btn danger' + (armedDelete === i ? ' armed' : '') + '" data-act="del" aria-label="Delete preset">' +
          (armedDelete === i ? 'Delete?' : ICON.del) + '</button>' +
      '</div>';
    }).join('');
  }
  $('jtPresetList').addEventListener('click', function (e) {
    var card = e.target.closest('.jt-preset'); if (!card) return;
    var i = parseInt(card.getAttribute('data-i'), 10);
    var btn = e.target.closest('button');
    var act = btn ? btn.getAttribute('data-act') : 'load';
    var p = loadPresets()[i]; if (!p) return;
    if (act === 'del') {
      if (armedDelete !== i) { armedDelete = i; renderPresetList(); setTimeout(function () { if (armedDelete === i) { armedDelete = -1; renderPresetList(); } }, 3500); return; }
      armedDelete = -1;
      if (choosePreset(i)) { var d = $('deletePresetBtn'); if (d) d.click(); }
      renderPresetList();
      toast('Preset deleted');
      return;
    }
    if (!choosePreset(i)) return;
    if (act === 'edit') { var ed = $('editPresetBtn'); if (ed) ed.click(); }
    switchTab('estimator');
    toast((act === 'edit' ? 'Editing ' : 'Loaded ') + (p.title || p.number || 'preset'));
  });
  $('jtSavePreset').addEventListener('click', function () {
    var s = $('savePresetBtn'); if (s) s.click();
    setTimeout(renderPresetList, 50);
  });
  if (presetSelect) new MutationObserver(renderPresetList).observe(presetSelect, { childList: true });

  /* ---------------- 6. Tab bar ---------------- */
  var NAMES = { timer: 'Timer', estimator: 'Estimator', presets: 'Presets', analytics: 'Analytics' };
  var HEADINGS = { timer: 'Job Timer — Live Tracking', presets: 'Presets', analytics: 'Analytics' };
  var bar = el('<nav id="jtTabBar" aria-label="Sections"></nav>');
  TABS.forEach(function (name) {
    var b = el('<button type="button" data-tab="' + name + '">' + ICON[name] + '<span>' + NAMES[name] + '</span></button>');
    b.addEventListener('click', function () { vibrate(); switchTab(name); });
    bar.appendChild(b);
  });
  document.body.appendChild(bar);

  var openedAnalytics = false;
  function switchTab(name, keepScroll) {
    if (TABS.indexOf(name) < 0) name = 'estimator';
    H.setAttribute('data-jt-tab', name);
    store(TAB_KEY, name);
    Array.prototype.forEach.call(bar.children, function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === name); });
    heading.textContent = HEADINGS[name] || '';
    if (name === 'timer') refreshLive();
    if (name === 'presets') renderPresetList();
    if (name === 'analytics' && !openedAnalytics) {
      openedAnalytics = true;   // open Weekly Hours and History the first time, so the tab isn't just two closed bars
      ['win_weekly', 'win_history'].forEach(function (id) {
        var s = $(id); if (s && s.classList.contains('collapsed')) { var hd = s.querySelector('.section-head'); if (hd) hd.click(); }
      });
    }
    if (!keepScroll) window.scrollTo(0, 0);
  }
  window.__jtSwitchTab = switchTab;

  /* ---------------- 7. Back button & widget hooks ---------------- */
  var origBack = window.__jtBack;
  window.__jtBack = function () {
    var r = origBack ? origBack() : 'exit';
    if (r === 'exit' && isOn() && H.getAttribute('data-jt-tab') !== 'estimator') { switchTab('estimator'); return 'handled'; }
    return r;
  };
  var origApply = window.__jtApplyEstimator;
  if (origApply) window.__jtApplyEstimator = function (json, add) {
    if (isOn()) switchTab('estimator');
    return origApply(json, add);
  };

  function refreshAll() { refreshDaily(); refreshLive(); renderPresetList(); switchTab(H.getAttribute('data-jt-tab') || 'estimator', true); }
  H.setAttribute('data-jt-tab', 'estimator'); // the app always opens on the Estimator tab
  refreshAll();
})();
