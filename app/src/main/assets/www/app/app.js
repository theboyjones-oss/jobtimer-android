/* =====================================================================
   JobTimer Android — app layer: tab layout for every theme (tab bar,
   Daily Target card, Live Tracking dial driving the existing Part
   Stopwatch, Presets screen) plus the Midnight theme's dark/light switch.
   App-only layer, injected by the app after the shared page's scripts.
   It only reads/clicks the page's own elements, so all saving, totals,
   sync and history logic stays exactly as on the website.
   ===================================================================== */
(function () {
  'use strict';
  var H = document.documentElement;
  if (window.__jtAppLayer) return;
  window.__jtAppLayer = true;
  H.classList.add('jt-tabs');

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

  /* ---------------- 1. App themes in the picker ----------------
     Midnight (dark/light) and five designer themes, all app only. */
  var DESIGNER = ['aurora', 'carbon', 'chrome', 'ember', 'bento'];
  var APP_THEMES = [
    ['midnight', 'Midnight'], ['aurora', 'Aurora Glass'], ['carbon', 'Carbon Neon'],
    ['chrome', 'Liquid Chrome'], ['ember', 'Ember'], ['bento', 'Arctic Bento']
  ];
  var uiSelect = $('uiStyleSelect');
  if (uiSelect && !uiSelect.querySelector('option[value="midnight"]')) {
    var grp = document.createElement('optgroup');
    grp.label = 'App themes';
    APP_THEMES.forEach(function (t) { var o = document.createElement('option'); o.value = t[0]; o.textContent = t[1]; grp.appendChild(o); });
    uiSelect.insertBefore(grp, uiSelect.firstChild);
  }
  // each designer theme has its native look plus an opposite mode (jt-alt), remembered per theme
  var NATIVE_DARK = { aurora: true, carbon: true, ember: true, chrome: false, bento: false };
  function currentDesigner() { for (var i = 0; i < DESIGNER.length; i++) if (H.classList.contains('jt-th-' + DESIGNER[i])) return DESIGNER[i]; return null; }
  function applyDesignerMode() {
    var t = currentDesigner();
    if (!t) { H.classList.remove('jt-alt', 'jt-is-light', 'jt-is-dark'); return; }
    var alt = store('jt_mode_' + t) === 'alt';
    var dark = NATIVE_DARK[t] ? !alt : alt;
    H.classList.toggle('jt-alt', alt);
    H.classList.toggle('jt-is-dark', dark);
    H.classList.toggle('jt-is-light', !dark);
    var tb = $('themeToggle'); if (tb) tb.setAttribute('aria-checked', dark ? 'true' : 'false');
  }
  function applyAppTheme(value) {
    var designer = DESIGNER.indexOf(value) >= 0;
    H.classList.toggle('jt-mn', value === 'midnight');
    H.classList.toggle('jt-app', designer);
    DESIGNER.forEach(function (d) { H.classList.toggle('jt-th-' + d, value === d); });
    // designer themes have one look each: the page's own dark mode is switched off while they're on
    var pageDark = store('jobtimer_theme_v1') === 'dark';
    document.body.classList.toggle('dark', !designer && value !== 'midnight' ? pageDark : (value === 'midnight' ? document.body.classList.contains('dark') : false));
    applyDesignerMode();
  }
  var storedUi = store(UI_KEY) || 'work';
  if (uiSelect && APP_THEMES.some(function (t) { return t[0] === storedUi; })) uiSelect.value = storedUi;
  applyAppTheme(uiSelect ? uiSelect.value : storedUi);
  if (uiSelect) uiSelect.addEventListener('change', function () {
    applyAppTheme(uiSelect.value);
    if (uiSelect.value === 'midnight') setMidnightMode(store(MODE_KEY) === 'light' ? 'light' : 'dark');
    refreshAll();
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
    var t = currentDesigner();
    if (!isOn() && !t) return;         // classic themes: page's normal light/dark toggle
    e.preventDefault(); e.stopImmediatePropagation();
    if (t) { store('jt_mode_' + t, store('jt_mode_' + t) === 'alt' ? 'base' : 'alt'); applyDesignerMode(); }
    else setMidnightMode(H.classList.contains('jt-mn-light') ? 'dark' : 'light');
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
    '<div id="jtDaily" class="section" data-jt-in="estimator" role="button" tabindex="0">' +
      '<div class="jt-cardhead">' + ICON.target + '<span>Daily Target</span></div>' +
      '<div class="jt-daily-row">' +
        '<div class="jt-daily-today"><div class="jt-daily-k">Today</div><div class="jt-daily-v" id="jtDayTotal">0:00</div></div>' +
        '<div class="jt-gauge"><svg viewBox="0 0 132 72">' +
          '<defs><linearGradient id="jtGaugeGrad" x1="0" x2="1"><stop class="jt-g1" offset="0"/><stop class="jt-g2" offset="1"/></linearGradient></defs>' +
          '<path class="jt-gauge-track" d="M12 66 A54 54 0 0 1 120 66" fill="none" stroke="rgba(140,180,215,0.18)" stroke-width="9" stroke-linecap="round"/>' +
          '<path id="jtGaugeArc" d="M12 66 A54 54 0 0 1 120 66" fill="none" stroke="url(#jtGaugeGrad)" stroke-width="9" stroke-linecap="round" stroke-dasharray="0 999"/>' +
          '<circle id="jtGaugeDot" cx="12" cy="66" r="4"/>' +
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
      '<div class="section jt-card jt-dial-card">' +
        '<div class="jt-dial">' +
          '<svg class="jt-ring" viewBox="0 0 300 300">' +
            '<defs>' +
              '<linearGradient id="jtRingGrad" x1="0" y1="0" x2="1" y2="1"><stop class="jt-r1" offset="0"/><stop class="jt-r2" offset=".5"/><stop class="jt-r3" offset="1"/></linearGradient>' +
              '<radialGradient id="jtDiscGrad" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#1c3550"/><stop offset="1" stop-color="#0b1726"/></radialGradient>' +
            '</defs>' +
            '<circle class="jt-ring-glow" cx="150" cy="150" r="146" fill="none" stroke-width="10"/>' +
            ticks +
            '<circle class="jt-ring-track" cx="150" cy="150" r="118" fill="none" stroke="rgba(90,150,200,0.20)" stroke-width="9"/>' +
            '<circle id="jtRingArc" cx="150" cy="150" r="118" fill="none" stroke="url(#jtRingGrad)" stroke-width="9" stroke-linecap="round" transform="rotate(-90 150 150)" stroke-dasharray="0 ' + C.toFixed(1) + '"/>' +
            '<circle class="jt-ring-disc" cx="150" cy="150" r="106" fill="url(#jtDiscGrad)" stroke="rgba(120,175,220,0.18)" stroke-width="1"/>' +
            '<circle id="jtRingTip" cx="150" cy="32" r="6"/>' +
          '</svg>' +
          '<div class="jt-dial-inner">' +
            '<div class="jt-dial-icon">' + ICON.stopwatch + '</div>' +
            '<div class="jt-dial-clock" id="jtClock">00:00.0</div>' +
            '<div class="jt-dial-label">Active Part Timer</div>' +
            '<div class="jt-dial-btns">' +
              '<button type="button" class="btn btn-primary jt-pill" id="jtStartPause"></button>' +
              '<button type="button" class="btn btn-outline jt-pill" id="jtReset">' + ICON.reset + '<span></span></button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="jt-stats">' +
          '<div class="jt-stat"><div class="jt-stat-k">Hourly Output</div><div class="jt-stat-v" id="jtRate">0<small>/hr</small></div></div>' +
          '<div class="jt-stat"><div class="jt-stat-k">Parts Timed</div><div class="jt-stat-v" id="jtParts">1</div></div>' +
          '<div class="jt-stat"><div class="jt-stat-k">Est. Finish</div><div class="jt-stat-v" id="jtFinish">—</div></div>' +
        '</div>' +
        '<div class="jt-actions">' +
          '<button type="button" class="btn btn-outline jt-act warn" id="jtLogRejects">' + ICON.warn + '<span>Log Rejects</span></button>' +
          '<button type="button" class="btn btn-outline jt-act" id="jtNextPart">' + ICON.arrow + '<span>Next Part</span></button>' +
        '</div>' +
        '<div class="jt-hint" id="jtLiveHint">Start the timer and tap <b>Next Part</b> each time you finish one. Pause to see your measured hourly output.</div>' +
      '</div>' +
    '</div>');
  heading.parentNode.insertBefore(live, heading.nextSibling);

  var swStart = $('stopwatchStartBtn'), swStop = $('stopwatchStopBtn'), swReset = $('stopwatchResetBtn');
  var swClock = $('stopwatchClock'), swParts = $('stopwatchPartsInput'), swRate = $('hourlyOutputVal');
  function running() { return !!(swStart && swStart.disabled); }
  function clockSecs(txt) {
    var h = /^(\d+):(\d+):(\d+)$/.exec(txt || ''); if (h) return (+h[1]) * 3600 + (+h[2]) * 60 + (+h[3]);
    var m = /^(\d+):(\d+)(?:\.(\d))?/.exec(txt || ''); return m ? (+m[1]) * 60 + (+m[2]) + (+(m[3] || 0)) / 10 : 0;
  }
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
  setInterval(function () { if (H.getAttribute('data-jt-tab') === 'timer') refreshLive(); }, 100);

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
      list.innerHTML = '<div class="section jt-card jt-empty">No presets yet.<br>Fill in a job on the <b>Estimator</b> tab, then tap <b>Save current job as preset</b>.</div>';
      return;
    }
    list.innerHTML = ps.map(function (p, i) {
      var title = p.title || p.number || 'Preset';
      var sub = [p.title && p.number ? p.number : '', p.op || ''].filter(Boolean).join('  ·  ');
      return '<div class="section jt-card jt-preset" data-i="' + i + '">' +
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
    if (r === 'exit' && H.getAttribute('data-jt-tab') !== 'estimator') { switchTab('estimator'); return 'handled'; }
    return r;
  };
  var origApply = window.__jtApplyEstimator;
  if (origApply) window.__jtApplyEstimator = function (json, add) {
    switchTab('estimator');
    return origApply(json, add);
  };

  /* ---------------- 8. User Guide: app sections ----------------
     The guide body is replaced when the language changes, so these are re-added whenever they go missing. */
  var GI = {
    app: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
    tabs: '<rect x="3" y="15" width="18" height="6" rx="2"/><path d="M8 15v6M12 15v6M16 15v6M5 4h14M5 8h14M5 12h9"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2h5M12 2v3"/>',
    presets: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    widget: '<rect x="3" y="8" width="18" height="8" rx="3"/><path d="M7 12h6M16.5 12h1"/>',
    google: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    camera: '<path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.5"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    barcode: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10 8v8M13 8v8M16 8v8"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    glove: '<path d="M7 11V6a1.5 1.5 0 0 1 3 0v4M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V11M16 11V8a1.5 1.5 0 0 1 3 0v6a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L3.5 14a1.6 1.6 0 0 1 2.6-1.8L7 13.5"/>',
    offline: '<path d="M4 4l16 16M8.5 8.6A8 8 0 0 0 4 12M12 6a10 10 0 0 1 8.5 4.8M9 15a4 4 0 0 1 5.5-1"/><circle cx="12" cy="19" r="1"/>'
  };
  function ugCard(id, icon, title, body) {
    return '<section class="ug-card" id="' + id + '"><div class="ug-card-head"><div class="ug-card-icon">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' + GI[icon] + '</svg></div>' +
      '<h2>' + title + '</h2></div>' + body + '</section>';
  }
  var UG_INTRO = ugCard('ug-app', 'app', 'The Android App at a Glance',
    '<p>In the Android app JobTimer is arranged in four tabs along the bottom of the screen. Everything is built into the app, so it works fully offline. Only cloud sync and Google sign-in use the internet.</p>' +
    '<ul><li><strong>Estimator</strong> (opens first): Daily Target, Job Details &amp; Estimator, Shift / Week Done, Running Total, NPT and Calculator.</li>' +
    '<li><strong>Timer:</strong> the Live Tracking dial and the Machine Setup Timer.</li>' +
    '<li><strong>Presets:</strong> your saved jobs as cards.</li>' +
    '<li><strong>Analytics:</strong> Weekly Hours, History &amp; Exports, Op times, App settings, plus App Theme, Language and Customize Windows.</li></ul>' +
    '<p>The app also adds a timer in the notification bar, two home-screen widgets, alerts, live barcode scanning, job-sheet scanning, in-app updates, weekly backups and glove mode.</p>' +
    '<div class="ug-tip-box"><strong>New in the app:</strong> see sections 11–24 at the end of this guide.</div>');
  var UG_NOTES = {
    'ug-stopwatch': '<strong>In the app:</strong> the stopwatch is on the <strong>Timer</strong> tab as the Live Tracking dial (section 12).',
    'ug-gauge': '<strong>In the app:</strong> the bottom dial is replaced by the <strong>Daily Target</strong> card at the top of the Estimator tab. Tap it for today\'s progress. Weekly progress is on the <strong>Analytics</strong> tab under Weekly Hours.',
    'ug-themes': '<strong>In the app:</strong> the theme picker is at the bottom of the <strong>Analytics</strong> tab. Six extra app themes are listed under <em>App themes</em>: Midnight (the app\'s default), Aurora Glass, Carbon Neon, Liquid Chrome, Ember and Arctic Bento (section 14). Every theme uses the bottom-tab layout.',
    'ug-cloud': '<strong>In the app:</strong> <em>Continue with Google</em> opens your phone\'s own Google account picker (section 16).'
  };
  var UG_NEW =
    ugCard('ug-app-tabs', 'tabs', '11. Bottom Tabs',
      '<p>Tap a tab to change screens. The app always opens on <strong>Estimator</strong>.</p>' +
      '<ul><li><strong>Estimator:</strong> plan and log jobs, with the Daily Target card at the top showing today\'s hours, your target and a progress gauge.</li>' +
      '<li><strong>Timer:</strong> time parts live and run the Machine Setup Timer.</li>' +
      '<li><strong>Presets:</strong> load, edit and delete saved jobs.</li>' +
      '<li><strong>Analytics:</strong> weekly hours, charts, history lookups, exports and app settings.</li></ul>' +
      '<div class="ug-tip-box"><strong>Back button:</strong> closes any open pop-up first, then returns you to Estimator. On Estimator it leaves the app, and your timers keep running.</div>') +
    ugCard('ug-app-live', 'timer', '12. Live Tracking Timer (Timer tab)',
      '<ol><li>Tap <strong>Start</strong>. The glowing ring sweeps round once a minute.</li>' +
      '<li>Tap <strong>Next Part</strong> each time you finish a part. <strong>Parts Timed</strong> counts up, and shows e.g. <code>#2 of 5</code> when the estimator has a number of parts.</li>' +
      '<li>Tap <strong>Pause</strong> to see your <strong>Hourly Output</strong>, measured from your real cycle times. <strong>Resume</strong> carries on, and <strong>Reset</strong> clears the time and the count.</li></ol>' +
      '<ul><li><strong>Est. Finish:</strong> the clock time you\'d finish the estimator\'s job if you started now (now + Total time).</li>' +
      '<li><strong>Log Rejects:</strong> jumps to the Rejects box on the Estimator tab.</li>' +
      '<li><strong>Keeps going when you leave the app:</strong> the timer carries on even if Android closes JobTimer, and shows in the notification bar (section 19).</li></ul>') +
    ugCard('ug-app-presets', 'presets', '13. Presets Screen',
      '<ul><li><strong>Tap a card</strong> to load that job into Job Details &amp; Estimator.</li>' +
      '<li><strong>✎</strong> loads it and starts editing on the Estimator tab. Change the details and tap Update.</li>' +
      '<li><strong>✕</strong>, then <strong>Delete?</strong>, removes it (two taps, so nothing is deleted by accident).</li>' +
      '<li><strong>+ Save current job as preset</strong> saves what\'s in Job Details. It needs a job title or job number.</li></ul>') +
    ugCard('ug-app-midnight', 'moon', '14. App Themes',
      '<p>Pick a theme in <strong>Analytics → App Theme</strong>. The app themes are listed first:</p>' +
      '<div class="ug-theme-grid">' +
        '<div class="ug-theme-preview"><strong>Midnight</strong> Dark glass with a glowing cyan dial (the default).</div>' +
        '<div class="ug-theme-preview"><strong>Aurora Glass</strong> Frosted glass over purple, teal and pink light.</div>' +
        '<div class="ug-theme-preview"><strong>Carbon Neon</strong> Pure black with electric lime, great on OLED screens and easy to read at a glance.</div>' +
        '<div class="ug-theme-preview"><strong>Liquid Chrome</strong> Polished silver with holographic highlights and gunmetal buttons.</div>' +
        '<div class="ug-theme-preview"><strong>Ember</strong> Charcoal with a molten orange-to-magenta dial.</div>' +
        '<div class="ug-theme-preview"><strong>Arctic Bento</strong> Bright white tiles, an electric-blue Today tile and a navy tab bar.</div>' +
      '</div>' +
      '<div class="ug-tip-box">Every app theme has a <strong>light</strong> and a <strong>dark</strong> mode. Tap the <strong>sun / moon</strong> button (top right) to switch, and each theme remembers its own choice. Aurora, Carbon, Ember and Midnight start dark; Chrome and Bento start light.</div>') +
    ugCard('ug-app-widget', 'widget', '15. Home-Screen Widgets',
      '<p>There are two slim, full-width widgets: <strong>Job estimator</strong> (below) and <strong>Job timer</strong> (section 19).</p>' +
      '<ol><li>Long-press your home screen, tap <strong>Widgets</strong>, then <strong>JobTimer → Job estimator</strong>, and drag it on. It\'s a slim, full-width bar.</li>' +
      '<li>It shows the current job, its total time and <code>hours × parts</code>.</li>' +
      '<li><strong>Tap the job details</strong> to open a pop-up where you can type the job title, job and op numbers, hours per part and parts. <strong>Save</strong> keeps them, and <strong>+ Add to total</strong> opens JobTimer and adds the job to today.</li>' +
      '<li><strong>+ Add</strong> on the widget adds the current job straight away.</li></ol>' +
      '<div class="ug-tip-box">Changes you make in the app show on the widget straight away.</div>') +
    ugCard('ug-app-google', 'google', '16. Google Sign-In in the App',
      '<p><strong>Continue with Google</strong> opens your phone\'s own Google account picker. Choose an account, and you\'re signed in to the same cloud account as Google sign-in on the website, so your data syncs between devices. Username and password sign-in works as before.</p>') +
    ugCard('ug-app-offline', 'offline', '17. Offline, Exports &amp; Printing',
      '<ul><li><strong>Works offline:</strong> everything is inside the app. Cloud sync catches up when you\'re back online.</li>' +
      '<li><strong>Export CSV / TXT</strong> opens Android\'s <em>Save</em> screen, so you can save to Downloads, Drive and so on.</li>' +
      '<li><strong>Print Report</strong> opens Android printing, where you can print or choose <em>Save as PDF</em>.</li>' +
      '<li><strong>Barcode scanning</strong> uses the camera live: point it at the barcode and it reads it straight away, no button to press. It asks for camera permission the first time. <strong>Light on</strong> turns on the torch.</li></ul>') +
    ugCard('ug-app-sheet', 'camera', '18. Scan a Job Sheet',
      '<p>Fill in Job Details &amp; Estimator from a printed job sheet in one go.</p>' +
      '<ol><li>On the Estimator tab, tap <strong>Scan job sheet</strong>, then <strong>Take photo</strong> (or <strong>Choose from gallery</strong>).</li>' +
      '<li>Photograph the whole sheet, flat and well lit. It\'s read on your phone, so nothing is sent anywhere and no signal is needed.</li>' +
      '<li>Each operation shows its Hours per part, read from the sheet\'s Run Time. Change any that need it, then tap the operation you\'re doing.</li>' +
      '<li>When that op is done and added to your total, tap <b>Next op</b> under Add to total. It loads the next operation with the same job details. On the last op it says <b>Finish job</b>; the × closes the job sheet.</li>' +
      '<li>Need to go back? Tap <b>←</b> for the previous op, or tap the op name on the bar to open the full list and jump to any op.</li>' +
      '<li>Check the details, then tap <strong>Add to total</strong> as usual.</li></ol>' +
      '<ul><li><strong>Job title</strong> ← the sheet\'s description · <strong>Job number</strong> ← Job-Suffix · <strong>Op number</strong> ← the operation you pick</li>' +
      '<li><strong>Hours per part</strong> ← that operation\'s Run Time (setup time is ignored) · <strong># of parts</strong> ← Qty · <strong>Notes</strong> ← part number and revision</li></ul>' +
      '<div class="ug-tip-box">More than one page? Tap <b>+ Add another page</b> in the operation list, or <b>+ Page</b> on the Next op bar, and scan the next page. Its operations join the same job, in order. Scan page 1 first so the job details come from it. An operation with no run time (such as kitting) leaves Hours per part for you to fill in.</div>' +
      '<p>Every job sheet you scan is remembered (the newest 40), so you can come back to it with an op barcode (section 20).</p>') +
    ugCard('ug-app-notify', 'timer', '19. Timer in the Notification Bar &amp; Timer Widget',
      '<ul><li>While the timer is running (or paused part-way), it shows in your phone\'s <strong>notification bar and lock screen</strong>, with the job, the running time and a <strong>Pause / Resume</strong> button. Tap it to open the Timer tab.</li>' +
      '<li>It keeps counting even if Android closes JobTimer in the background, and a Pause from the notification is there when you open the app.</li>' +
      '<li><strong>Job timer widget:</strong> long-press your home screen, tap <strong>Widgets → JobTimer → Job timer</strong>. It shows the timer and job, <strong>today\'s hours against your target</strong> with a progress bar, and <strong>Start / Pause</strong>.</li></ul>' +
      '<div class="ug-tip-box">The first time you start the timer, Android asks whether JobTimer can show notifications. Say <strong>Allow</strong>. You can turn the timer notification off in <strong>Analytics → App settings</strong>.</div>') +
    ugCard('ug-app-opscan', 'barcode', '20. Op Barcodes &amp; the Op Timer',
      '<p>Every op on a job sheet has a <strong>Fast Entry</strong> barcode under it (e.g. <code>3759731%00%040</code>).</p>' +
      '<ul><li>Tap <strong>Scan op barcode</strong> (next to Scan job sheet) and point the camera at it. Only Fast Entry codes are read, so other barcodes nearby are ignored.</li>' +
      '<li>If you\'ve scanned that job\'s sheet before, the op loads straight away with its title, hours per part and quantity, even days later.</li>' +
      '<li>If you haven\'t, the job and op numbers are filled in, and you\'re asked to scan the sheet once.</li></ul>' +
      '<p><strong>Op timer:</strong> the job sheet bar under Add to total has a timer showing this op\'s time against its estimate (hours per part × qty). Tap <strong>Start</strong> when you begin the op. It turns red if you go over.</p>' +
      '<p>When you tap <strong>Next op</strong>, <strong>←</strong>, pick another op or <strong>Finish job</strong>, the op\'s time is saved and the timer restarts for the next op.</p>') +
    ugCard('ug-app-report', 'chart', '21. Op Times: Actual vs Estimate',
      '<p>On the <strong>Analytics</strong> tab, <strong>Op times</strong> lists each job you\'ve timed with the op timer: every op\'s estimate, how long it really took, and the difference (red = over, green = under), with job totals.</p>' +
      '<ul><li><strong>Export CSV</strong> saves every timed op for Excel or Google Sheets, handy to show which ops always overrun.</li>' +
      '<li><strong>Clear</strong> (tap twice) empties the list.</li></ul>') +
    ugCard('ug-app-alerts', 'bell', '22. Alerts',
      '<p>Set these in <strong>Analytics → App settings</strong>.</p>' +
      '<ul><li><strong>Alert when the estimate is up:</strong> your phone vibrates and shows an alert when the running timer reaches the estimator\'s total time (hours per part × parts), even with the app closed.</li>' +
      '<li><strong>Shift-end reminder:</strong> pick a time and the days you work. You get a reminder to tap <strong>Shift done</strong>, unless you\'ve already tapped it that day.</li></ul>' +
      '<div class="ug-tip-box">If App settings says alerts may arrive a few minutes late, tap <strong>Allow exact alarms</strong> and switch it on for JobTimer.</div>') +
    ugCard('ug-app-updates', 'download', '23. Updates &amp; Backups',
      '<ul><li><strong>Updates:</strong> JobTimer checks for a new version when you open it (at most twice a day). When there is one, a banner says <strong>Update available</strong>. Tap <strong>Install</strong>; the first time, Android asks you to allow JobTimer to install apps. Your data stays as it is. You can also check in <strong>Analytics → App settings</strong>.</li>' +
      '<li><strong>Weekly backup:</strong> once a week, when you open the app, your history, presets, settings and op times are saved to <strong>Downloads/JobTimer</strong>. The newest 8 are kept.</li>' +
      '<li><strong>Back up now</strong> saves one straight away, <strong>Share</strong> sends a backup by email or to Drive, and <strong>Restore</strong> loads a backup file. Restoring replaces what\'s on this phone, and asks first.</li></ul>') +
    ugCard('ug-app-glove', 'glove', '24. Glove Mode &amp; Haptics',
      '<ul><li><strong>Glove mode</strong> (Analytics → App settings) makes buttons, boxes and the tab bar bigger and the text larger, and turns on strong haptic feedback. Easier with work gloves on, or with the phone at arm\'s length.</li>' +
      '<li><strong>Haptic feedback:</strong> Off, Light or Strong. Every button gives a buzz, so you know the press registered.</li></ul>');

  function addGuideSections() {
    var body = $('ugBodyContent');
    if (!body || $('ug-app')) return;
    var first = body.querySelector('.ug-card');
    if (first) first.insertAdjacentHTML('beforebegin', UG_INTRO); else body.insertAdjacentHTML('afterbegin', UG_INTRO);
    Object.keys(UG_NOTES).forEach(function (id) {
      var sec = $(id);
      if (sec && !sec.querySelector('.ug-app-note')) sec.insertAdjacentHTML('beforeend', '<div class="ug-tip-box ug-app-note">' + UG_NOTES[id] + '</div>');
    });
    var chips = body.querySelector('.nav-chips');
    if (chips && !chips.querySelector('a[href="#ug-app"]')) {
      chips.insertAdjacentHTML('afterbegin', '<a href="#ug-app">Android App</a>');
      chips.insertAdjacentHTML('beforeend',
        '<a href="#ug-app-tabs">Bottom Tabs</a><a href="#ug-app-live">Live Timer</a><a href="#ug-app-presets">Presets Screen</a>' +
        '<a href="#ug-app-midnight">App Themes</a><a href="#ug-app-widget">Widget</a><a href="#ug-app-google">Google Sign-In</a>' +
        '<a href="#ug-app-offline">Offline &amp; Exports</a><a href="#ug-app-sheet">Scan Job Sheet</a>' +
        '<a href="#ug-app-notify">Notification Timer</a><a href="#ug-app-opscan">Op Barcodes</a><a href="#ug-app-report">Op Times</a>' +
        '<a href="#ug-app-alerts">Alerts</a><a href="#ug-app-updates">Updates &amp; Backups</a><a href="#ug-app-glove">Glove Mode</a>');
    }
    var cards = body.querySelectorAll('.ug-card');
    var last = cards[cards.length - 1];
    if (last) last.insertAdjacentHTML('afterend', UG_NEW); else body.insertAdjacentHTML('beforeend', UG_NEW);
  }
  addGuideSections();
  if ($('ugBodyContent')) new MutationObserver(function () { if (!$('ug-app')) addGuideSections(); }).observe($('ugBodyContent'), { childList: true });

  function refreshAll() { refreshDaily(); refreshLive(); renderPresetList(); switchTab(H.getAttribute('data-jt-tab') || 'estimator', true); }
  H.setAttribute('data-jt-tab', 'estimator'); // the app always opens on the Estimator tab
  refreshAll();
})();
