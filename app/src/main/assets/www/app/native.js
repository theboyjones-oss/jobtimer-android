/* JobTimer Android: phone features.
 * - Timer sync with the notification, timer widget and "estimated time is up" alert
 * - Today's progress for the timer widget, Shift done for the shift-end reminder
 * - App settings card (Analytics tab): updates, alerts, glove mode, haptics, backups
 * - In-app updates from GitHub, weekly backups to Downloads, restore
 * - Haptic feedback on every button, glove mode
 * - Results from the live barcode scanner
 */
(function () {
  'use strict';
  var BR = window.JobTimerAndroid;
  var H = document.documentElement;
  if (!BR || !BR.timerState) return;   // not in the app

  function $(id) { return document.getElementById(id); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(m) { try { BR.toast(m); } catch (e) {} }
  function el(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
  function val(id) { var e = $(id); return e ? String(e.value || '').trim() : ''; }
  function parseJSON(s, d) { try { return JSON.parse(s); } catch (e) { return d; } }

  /* ---------------- Haptics ---------------- */
  // One buzz per press: a button's tap tick is held back for a moment, and dropped if the
  // button gives its own feedback (success / error, or the page's own navigator.vibrate).
  var pendingTap = null;
  function cancelTap() { if (pendingTap) { clearTimeout(pendingTap); pendingTap = null; } }
  window.__jtHaptic = function (kind) { cancelTap(); try { BR.haptic(kind); } catch (e) {} };
  try {
    navigator.vibrate = function (p) {
      var had = !!pendingTap;
      cancelTap();
      if (!had) { try { BR.vibrate(JSON.stringify(p)); } catch (e) {} }
      else { try { BR.haptic('tap'); } catch (e) {} }   // a plain tap: one tick, scaled by the setting
      return true;
    };
  } catch (e) {}
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('button, .btn, [role="button"], .scan-btn, .nav-chips a');
    if (!t || t.disabled) return;
    cancelTap();
    pendingTap = setTimeout(function () { pendingTap = null; try { BR.haptic('tap'); } catch (err) {} }, 0);
  }, true);

  /* ---------------- Timer: page <-> notification / widget ---------------- */
  var SW = window.JTStopwatch;
  function estimateMs() {
    var h = parseFloat(val('estHours').replace(',', '.')), p = parseFloat(val('estParts'));
    return h > 0 && p > 0 ? Math.round(h * p * 3600000) : 0;
  }
  function sendTimer() {
    if (!SW) return;
    var st = SW.state();
    st.label = val('jobTitle') || val('jobNumber');
    st.op = val('opNumber');
    st.estimateMs = estimateMs();
    try { BR.timerState(JSON.stringify(st)); } catch (e) {}
  }
  if (SW) {
    SW.adopt(parseJSON(BR.getTimerState(), null));   // a Pause/Resume from the notification while the app was closed
    SW.on(function (st, fromNative) { if (!fromNative) sendTimer(); });
    window.__jtNativeTimer = function (json) { SW.adopt(parseJSON(json, null)); };
    var sendSoon;
    ['jobTitle', 'jobNumber', 'opNumber', 'estHours', 'estParts'].forEach(function (id) {
      var e = $(id);
      if (e) e.addEventListener('input', function () { clearTimeout(sendSoon); sendSoon = setTimeout(sendTimer, 500); });
    });
    sendTimer();
  }

  /* ---------------- Today's progress (timer widget) ---------------- */
  var lastDay = '';
  function sendDay() {
    var total = String(H.dataset.dayTotalLabel || '').replace(/\s*hrs?$/i, '') || '0:00';
    var target = String(H.dataset.dayTargetLabel || '').replace(/\s*hrs?$/i, '');
    var pct = parseFloat(H.dataset.dayPct) || 0;
    var k = total + '|' + target + '|' + Math.round(pct);
    if (k === lastDay) return;
    lastDay = k;
    try { BR.dayProgress(total, target, pct); } catch (e) {}
  }
  new MutationObserver(sendDay).observe(H, { attributes: true, attributeFilter: ['data-day-pct', 'data-day-total-label', 'data-day-target-label'] });
  sendDay();

  // Shift done: no shift-end reminder today
  var shiftBtn = $('dayCompleteBtn');
  if (shiftBtn) shiftBtn.addEventListener('click', function () { try { BR.shiftDone(); } catch (e) {} });

  /* ---------------- Barcode scanner results ---------------- */
  window.__jtBarcodeResult = function (value, mode, err) {
    if (err) { toast(err); return; }
    if (!value) { window.__jtScanTarget = null; return; }
    if (window.__jtSheetBarcode && window.__jtSheetBarcode(value, mode)) { window.__jtScanTarget = null; return; }
    if (mode === 'field' && window.__jtFillScanned) { window.__jtFillScanned(value); return; }
    toast('Scanned: ' + value);
  };

  /* ---------------- Small confirm dialog ---------------- */
  function confirmBox(title, msg, okText) {
    return new Promise(function (resolve) {
      var o = el('<div id="jtConfirm"><div class="jt-confirm-box" role="dialog"><h3>' + esc(title) + '</h3><p>' + esc(msg) + '</p>' +
        '<div class="jt-confirm-btns"><button type="button" class="btn btn-outline" data-a="0">Cancel</button><button type="button" class="btn btn-primary" data-a="1">' + esc(okText || 'OK') + '</button></div></div></div>');
      document.body.appendChild(o);
      o.addEventListener('click', function (e) {
        var b = e.target.closest('[data-a]');
        if (e.target !== o && !b) return;
        o.remove(); resolve(!!(b && b.getAttribute('data-a') === '1'));
      });
    });
  }

  /* ---------------- Settings ---------------- */
  var GLOVE_KEY = 'jt_glove_v1';
  var S = parseJSON(BR.getSettings(), {}) || {};
  function saveSettings() { try { BR.setSettings(JSON.stringify(S)); } catch (e) {} }
  window.__jtSettingsChanged = function () { S = parseJSON(BR.getSettings(), S) || S; renderSettings(); };

  /* ---------------- Updates ---------------- */
  var UPD_KEY = 'jt_update_v1';
  var upd = parseJSON(store(UPD_KEY), {}) || {};
  var updState = { phase: '', pct: 0, msg: '' };   // '', checking, downloading, allow, installing, error
  function checkUpdates(manual) {
    updState = { phase: 'checking', pct: 0, msg: '' };
    upd.manual = !!manual;
    renderUpdate();
    try { BR.checkUpdate(); } catch (e) {}
  }
  window.__jtUpdateResult = function (json) {
    var r = parseJSON(json, {}) || {};
    var manual = upd.manual;
    updState = { phase: '', pct: 0, msg: '' };
    if (!r.ok) { updState = { phase: 'error', msg: r.error || 'Couldn\'t check for updates.' }; renderUpdate(); if (manual) toast(updState.msg); return; }
    upd = { checked: Date.now(), latest: r.latest, url: r.url, size: r.size, newer: !!r.newer };
    store(UPD_KEY, JSON.stringify(upd));
    renderUpdate();
    if (manual && !r.newer) toast('JobTimer is up to date (' + (r.current || '') + ').');
  };
  window.__jtUpdateProgress = function (pct, status) {
    pct = parseInt(pct, 10);
    if (pct < 0) updState = { phase: 'error', msg: status || 'Update failed.' };
    else if (status === 'allow') updState = { phase: 'allow', pct: 100, msg: '' };
    else if (status === 'installing') updState = { phase: 'installing', pct: 100, msg: '' };
    else updState = { phase: 'downloading', pct: pct, msg: '' };
    renderUpdate();
  };
  function installUpdate() {
    if (!upd.url) return;
    updState = { phase: 'downloading', pct: 0, msg: '' };
    renderUpdate();
    try { BR.installUpdate(upd.url, String(upd.size || 0)); } catch (e) {}
  }
  function updateText() {
    var cur = S.version || '';
    switch (updState.phase) {
      case 'checking': return 'Checking for updates…';
      case 'downloading': return 'Downloading version ' + esc(upd.latest) + '… ' + updState.pct + '%';
      case 'allow': return 'Allow JobTimer to install updates in the screen that opened, then come back.';
      case 'installing': return 'Follow Android\'s prompts to install version ' + esc(upd.latest) + '.';
      case 'error': return esc(updState.msg);
    }
    if (upd.newer) return 'Version <b>' + esc(upd.latest) + '</b> is available (you have ' + esc(cur) + ').';
    return 'You have version <b>' + esc(cur) + '</b>.' + (upd.checked ? ' Checked ' + ago(upd.checked) + '.' : '');
  }
  function ago(t) {
    var m = Math.round((Date.now() - t) / 60000);
    if (m < 2) return 'just now';
    if (m < 60) return m + ' min ago';
    var h = Math.round(m / 60);
    if (h < 36) return h + ' hour' + (h === 1 ? '' : 's') + ' ago';
    var d = Math.round(h / 24);
    return d + ' day' + (d === 1 ? '' : 's') + ' ago';
  }
  // banner at the top of every tab when an update is ready
  var banner = el('<div id="jtUpdateBanner" data-jt-in="estimator timer presets analytics" role="status"></div>');
  var heading = $('jtTabHeading');
  if (heading && heading.parentNode) heading.parentNode.insertBefore(banner, heading.nextSibling);
  banner.addEventListener('click', function (e) {
    if (e.target.closest('.jt-upd-later')) { upd.dismissed = upd.latest; store(UPD_KEY, JSON.stringify(upd)); renderUpdate(); return; }
    if (e.target.closest('.jt-upd-install')) installUpdate();
  });
  function renderUpdate() {
    var busy = /downloading|allow|installing/.test(updState.phase);
    var show = (upd.newer && upd.dismissed !== upd.latest) || busy;
    banner.style.display = show ? '' : 'none';
    if (show) {
      banner.innerHTML = '<div class="jt-upd-text">' + (busy ? updateText() : 'Update available: version <b>' + esc(upd.latest) + '</b>') + '</div>' +
        (busy ? (updState.phase === 'downloading' ? '<div class="jt-upd-bar"><i style="width:' + updState.pct + '%"></i></div>' : '')
              : '<button type="button" class="jt-upd-later">Later</button><button type="button" class="btn btn-primary jt-upd-install">Install</button>');
    }
    var row = $('jtSetUpdate');
    if (row) {
      row.querySelector('.jt-set-sub').innerHTML = updateText();
      var b = row.querySelector('button');
      b.textContent = upd.newer && !busy ? 'Install' : 'Check';
      b.disabled = busy || updState.phase === 'checking';
      b.className = 'btn ' + (upd.newer && !busy ? 'btn-primary' : 'btn-outline');
    }
  }

  /* ---------------- Backups ---------------- */
  var BK_KEY = 'jt_backup_v1';
  var bk = parseJSON(store(BK_KEY), {}) || {};
  if (bk.auto === undefined) bk.auto = true;
  function ours(k) { return /^(jobtimer_|jt_)/.test(k) && k !== 'jobtimer_cloud_sync_meta_v1' && k !== BK_KEY && k !== UPD_KEY; }
  function backupJson() {
    var data = {};
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (ours(k)) data[k] = localStorage.getItem(k); }
    return JSON.stringify({ app: 'JobTimer', kind: 'backup', version: S.version || '', created: new Date().toISOString(), data: data }, null, 1);
  }
  function hasData() {
    var e = parseJSON(store('jobtimer_entries_v1'), []), d = parseJSON(store('jobtimer_day_history_v1'), []);
    return (e && e.length) || (d && d.length);
  }
  function backupNow(auto) { try { BR.saveBackup(backupJson(), !!auto); } catch (e) {} }
  window.__jtBackupResult = function (ok, where, auto) {
    if (ok) {
      bk.last = Date.now(); bk.where = where; bk.error = '';
      toast((auto ? 'Weekly backup saved to ' : 'Backup saved to ') + where);
    } else {
      bk.error = where;
      if (!auto) toast(where || 'Backup failed.');
    }
    store(BK_KEY, JSON.stringify(bk));
    renderBackup();
  };
  window.__jtRestoreBackup = function (text) {
    var b = parseJSON(text, null);
    if (!b || b.app !== 'JobTimer' || !b.data || typeof b.data !== 'object') { toast('That file isn\'t a JobTimer backup.'); return; }
    var when = b.created ? new Date(b.created).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'an unknown date';
    confirmBox('Restore backup?', 'This replaces everything in JobTimer on this phone with the backup from ' + when + '.', 'Restore').then(function (yes) {
      if (!yes) return;
      var remove = [];
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (ours(k)) remove.push(k); }
      remove.forEach(function (k) { localStorage.removeItem(k); });
      Object.keys(b.data).forEach(function (k) { if (ours(k)) localStorage.setItem(k, String(b.data[k])); });
      toast('Backup restored.');
      setTimeout(function () { try { BR.reload(); } catch (e) { location.reload(); } }, 400);
    });
  };
  function renderBackup() {
    var row = $('jtSetBackup');
    if (!row) return;
    var sub = bk.last ? 'Last backup ' + ago(bk.last) + (bk.where ? ', in ' + esc(bk.where) : '') + '.' : 'No backup yet.';
    if (bk.error) sub += ' <span class="jt-set-warn">Last try failed: ' + esc(bk.error) + '</span>';
    row.querySelector('.jt-set-sub').innerHTML = sub;
  }
  function weeklyBackup() {
    if (!bk.auto || !hasData()) return;
    if (bk.last && Date.now() - bk.last < 7 * 24 * 3600 * 1000) return;
    backupNow(true);
  }

  /* ---------------- Settings card (Analytics tab) ---------------- */
  var DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'], DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  function toggle(id, on) { return '<button type="button" class="jt-switch' + (on ? ' on' : '') + '" id="' + id + '" role="switch" aria-checked="' + !!on + '"><i></i></button>'; }
  var card = el('<div id="jtAppSettings" class="section" data-jt-in="analytics"></div>');
  var wrap = document.querySelector('.wrap');
  if (wrap) wrap.insertBefore(card, document.querySelector('.wrap > .footer-space') || null);

  function renderSettings() {
    var glove = store(GLOVE_KEY) === '1';
    var days = S.shiftDays || [true, true, true, true, true, false, false];
    var hap = S.haptics || 'light';
    card.innerHTML =
      '<div class="jt-cardhead"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg><span>App settings</span></div>' +

      '<div class="jt-set-group">Updates</div>' +
      '<div class="jt-set-row" id="jtSetUpdate"><div class="jt-set-text"><b>JobTimer updates</b><span class="jt-set-sub"></span></div><button type="button" class="btn btn-outline">Check</button></div>' +

      '<div class="jt-set-group">Timer &amp; alerts</div>' +
      (S.notificationsAllowed === false ? '<div class="jt-set-note">Notifications are off for JobTimer, so the timer notification and alerts can\'t show. <button type="button" class="jt-link" data-open="notifications">Turn them on</button></div>' : '') +
      '<div class="jt-set-row"><div class="jt-set-text"><b>Timer in the notification bar</b><span class="jt-set-sub">Keeps the timer on the lock screen and pull-down shade, with Pause and Resume.</span></div>' + toggle('jtSetNotif', S.timerNotification !== false) + '</div>' +
      '<div class="jt-set-row"><div class="jt-set-text"><b>Alert when the estimate is up</b><span class="jt-set-sub">Vibrates when the timer reaches hours per part × parts for the job.</span></div>' + toggle('jtSetEst', S.estimateAlert !== false) + '</div>' +
      '<div class="jt-set-row"><div class="jt-set-text"><b>Shift-end reminder</b><span class="jt-set-sub">A reminder to tap Shift done. Skipped once you\'ve tapped it that day.</span></div>' + toggle('jtSetShift', !!S.shiftReminder) + '</div>' +
      '<div class="jt-set-shift"' + (S.shiftReminder ? '' : ' hidden') + '>' +
        '<label>Remind me at <input type="time" id="jtSetShiftTime" value="' + esc(S.shiftTime || '16:00') + '"></label>' +
        '<div class="jt-set-days">' + DAYS.map(function (d, i) { return '<button type="button" class="jt-day' + (days[i] ? ' on' : '') + '" data-day="' + i + '" aria-label="' + DAY_NAMES[i] + '" aria-pressed="' + !!days[i] + '">' + d + '</button>'; }).join('') + '</div>' +
      '</div>' +
      (S.exactAllowed === false && (S.estimateAlert !== false || S.shiftReminder) ? '<div class="jt-set-note">Alerts may arrive a few minutes late. <button type="button" class="jt-link" data-open="exact">Allow exact alarms</button></div>' : '') +

      '<div class="jt-set-group">On the shop floor</div>' +
      '<div class="jt-set-row"><div class="jt-set-text"><b>Glove mode</b><span class="jt-set-sub">Bigger buttons and boxes, and strong haptic feedback. Easier with gloves on or at arm\'s length.</span></div>' + toggle('jtSetGlove', glove) + '</div>' +
      '<div class="jt-set-row jt-set-col"><div class="jt-set-text"><b>Haptic feedback</b><span class="jt-set-sub">A buzz when you press a button.</span></div>' +
        '<div class="jt-seg" id="jtSetHaptics">' + [['off', 'Off'], ['light', 'Light'], ['strong', 'Strong']].map(function (o) { return '<button type="button" data-h="' + o[0] + '" class="' + (hap === o[0] ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div></div>' +

      '<div class="jt-set-group">Backups</div>' +
      '<div class="jt-set-row"><div class="jt-set-text"><b>Weekly backup</b><span class="jt-set-sub">Saves your history, presets and settings to Downloads/JobTimer once a week, when you open the app. The newest 8 are kept.</span></div>' + toggle('jtSetAutoBk', !!bk.auto) + '</div>' +
      '<div class="jt-set-row jt-set-col" id="jtSetBackup"><div class="jt-set-text"><span class="jt-set-sub"></span></div>' +
        '<div class="jt-set-btns"><button type="button" class="btn btn-outline" data-bk="now">Back up now</button><button type="button" class="btn btn-outline" data-bk="share">Share</button><button type="button" class="btn btn-outline" data-bk="restore">Restore</button></div></div>';
    renderUpdate();
    renderBackup();
  }

  card.addEventListener('click', function (e) {
    var t = e.target;
    var open = t.closest('[data-open]');
    if (open) { try { BR.openSystemSetting(open.getAttribute('data-open')); } catch (err) {} return; }
    if (t.closest('#jtSetUpdate button')) { if (upd.newer) installUpdate(); else checkUpdates(true); return; }
    var sw = t.closest('.jt-switch');
    if (sw) {
      var on = !sw.classList.contains('on');
      if (sw.id === 'jtSetNotif') S.timerNotification = on;
      if (sw.id === 'jtSetEst') S.estimateAlert = on;
      if (sw.id === 'jtSetShift') S.shiftReminder = on;
      if (sw.id === 'jtSetGlove') {
        store(GLOVE_KEY, on ? '1' : '0');
        H.classList.toggle('jt-glove', on);
        if (on && S.haptics !== 'off') S.haptics = 'strong';
        if (!on && S.haptics === 'strong') S.haptics = 'light';
      }
      if (sw.id === 'jtSetAutoBk') { bk.auto = on; store(BK_KEY, JSON.stringify(bk)); }
      else saveSettings();
      S = parseJSON(BR.getSettings(), S) || S;
      renderSettings();
      return;
    }
    var day = t.closest('.jt-day');
    if (day) {
      var d = S.shiftDays || [true, true, true, true, true, false, false];
      var i = +day.getAttribute('data-day');
      d[i] = !d[i]; S.shiftDays = d; saveSettings(); renderSettings();
      return;
    }
    var h = t.closest('#jtSetHaptics button');
    if (h) { S.haptics = h.getAttribute('data-h'); saveSettings(); renderSettings(); try { BR.haptic('success'); } catch (err) {} return; }
    var b = t.closest('[data-bk]');
    if (b) {
      var a = b.getAttribute('data-bk');
      if (a === 'now') backupNow(false);
      if (a === 'share') { try { BR.shareBackup(backupJson()); } catch (err) {} }
      if (a === 'restore') { try { BR.restoreBackup(); } catch (err) {} }
    }
  });
  card.addEventListener('change', function (e) {
    if (e.target.id === 'jtSetShiftTime' && /^\d{2}:\d{2}$/.test(e.target.value)) { S.shiftTime = e.target.value; saveSettings(); }
  });
  renderSettings();

  // glove mode class is set before first paint (BundledSite boot script); keep it in step
  H.classList.toggle('jt-glove', store(GLOVE_KEY) === '1');

  /* ---------------- On open ---------------- */
  setTimeout(function () {
    if (!upd.checked || Date.now() - upd.checked > 12 * 3600 * 1000) checkUpdates(false);
    else renderUpdate();
    weeklyBackup();
  }, 3000);
})();
