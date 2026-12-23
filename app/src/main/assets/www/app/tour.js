/* =====================================================================
   JobTimer Android — help-bubble tour (app only, self-contained).
   Runs once, the first time the app opens after it's added; replay it from
   Analytics → "Quick tour". To remove: delete tour.css + tour.js and their
   two lines in BundledSite.java.
   ===================================================================== */
(function () {
  'use strict';
  if (window.__jtTourLoaded) return;
  window.__jtTourLoaded = true;
  var DONE_KEY = 'jt_tour_done_v1';
  function $(id) { return document.getElementById(id); }
  function q(sel) { return document.querySelector(sel); }
  function tabBtn(name) { return q('#jtTabBar button[data-tab="' + name + '"]'); }

  var STEPS = [
    { el: function () { return $('jtDaily'); }, title: 'Daily Target',
      text: 'Your hours today against your target. The gauge fills as you add jobs. Tap the card for today\'s breakdown.' },
    { el: function () { return $('jtScanSheetBtn'); }, title: 'Scan a job sheet',
      text: 'Photograph a printed job sheet and pick your operation. The job title, numbers, hours per part and quantity fill in for you. Scan op barcode jumps straight to an op on a sheet you\'ve scanned before.' },
    { el: function () { return $('jobTitle'); }, title: 'Job details',
      text: 'Type the job title, job number and op number, or tap the barcode button in a field to scan it with the camera.' },
    { el: function () { var h = $('estHours'); return h && (h.closest('.estimator-fields .row, .field-row, .two-col') || h.parentElement.parentElement); }, title: 'Hours per part × parts',
      text: 'Enter how long one part takes and how many you\'re making. The total time works itself out instantly.' },
    { el: function () { return q('.estimate-result'); }, title: 'Total time',
      text: 'The estimate for this job, ready to add to your day.' },
    { el: function () { return $('addTotalBtn'); }, title: 'Add to total',
      text: 'Logs the job to today. The Daily Target moves, and the job appears in Running Total below.' },
    { el: function () { return q('.complete-row'); }, title: 'Shift Done & Week Done',
      text: 'At the end of a shift or week, tap these to save it to your history and start fresh.' },
    { el: function () { return tabBtn('timer'); }, title: 'Timer tab',
      text: 'A live part timer: Start, tap Next Part as each one is finished, then Pause to see your real hourly output.' },
    { el: function () { return tabBtn('presets'); }, title: 'Presets tab',
      text: 'Jobs you run often, saved as cards. One tap loads them into the estimator.' },
    { el: function () { return tabBtn('analytics'); }, title: 'Analytics tab',
      text: 'Weekly hours, charts, history and exports, op times, and App settings: updates, alerts, glove mode and backups.' },
    { el: function () { return $('themeToggle'); }, title: 'Light & dark',
      text: 'Switch the current theme between light and dark. More themes are in Analytics → App Theme.' },
    { el: function () { return $('helpTopBtn'); }, title: 'Need more help?',
      text: 'The ? button opens the full User Guide. You can replay this tour any time from Analytics → Quick tour.' }
  ];

  function visible(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    var cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }

  var root = null, idx = 0, steps = [];

  function close(markDone) {
    if (root) { root.remove(); root = null; }
    window.removeEventListener('resize', place);
    if (markDone) { try { localStorage.setItem(DONE_KEY, '1'); } catch (e) {} }
  }

  function render() {
    var s = steps[idx];
    var el = s.el();
    if (!visible(el)) { if (idx < steps.length - 1) { idx++; render(); } else close(true); return; }
    var last = idx === steps.length - 1;
    root.querySelector('.jt-tour-step').textContent = 'Tip ' + (idx + 1) + ' of ' + steps.length;
    root.querySelector('h3').textContent = s.title;
    root.querySelector('p').textContent = s.text;
    root.querySelector('.jt-tour-dots').innerHTML = steps.map(function (_, i) { return '<span' + (i === idx ? ' class="on"' : '') + '></span>'; }).join('');
    root.querySelector('.jt-tour-back').style.visibility = idx === 0 ? 'hidden' : 'visible';
    root.querySelector('.jt-tour-next').textContent = last ? 'Got it' : 'Next';
    root.querySelector('.jt-tour-skip').style.display = last ? 'none' : '';
    // bring the target into view (tab-bar items are always on screen), then place the spotlight
    var inBar = !!el.closest('#jtTabBar') || !!el.closest('.topbar');
    if (!inBar) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setTimeout(place, inBar ? 30 : 380);
  }

  function place() {
    if (!root) return;
    var el = steps[idx].el(); if (!el) return;
    var r = el.getBoundingClientRect(), pad = 6;
    var hole = root.querySelector('.jt-tour-hole');
    hole.style.top = (r.top - pad) + 'px'; hole.style.left = (r.left - pad) + 'px';
    hole.style.width = (r.width + pad * 2) + 'px'; hole.style.height = (r.height + pad * 2) + 'px';
    var b = root.querySelector('.jt-tour-bubble'), arrow = root.querySelector('.jt-tour-arrow');
    var bh = b.offsetHeight, vh = window.innerHeight, gap = 16;
    var below = r.bottom + pad + gap, above = r.top - pad - gap - bh;
    var putBelow = below + bh <= vh - 8 || above < 8;
    var top = putBelow ? Math.min(below, vh - bh - 8) : Math.max(8, above);
    b.style.top = top + 'px';
    var br = b.getBoundingClientRect();
    var ax = Math.max(18, Math.min(r.left + r.width / 2 - br.left - 8, br.width - 34));
    arrow.className = 'jt-tour-arrow ' + (putBelow ? 'up' : 'down');
    arrow.style.left = ax + 'px';
  }

  function start(force) {
    if (root) return;
    if (!force) { try { if (localStorage.getItem(DONE_KEY)) return; } catch (e) { return; } }
    if (window.__jtSwitchTab) window.__jtSwitchTab('estimator');
    steps = STEPS; idx = 0;
    root = document.createElement('div');
    root.id = 'jtTour';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Quick tour');
    root.innerHTML =
      '<div class="jt-tour-hole"></div>' +
      '<div class="jt-tour-bubble"><div class="jt-tour-arrow up"></div>' +
        '<div class="jt-tour-step"></div><h3></h3><p></p><div class="jt-tour-dots"></div>' +
        '<div class="jt-tour-btns"><button type="button" class="jt-tour-skip">Skip tour</button><span class="grow"></span>' +
        '<button type="button" class="jt-tour-back">Back</button><button type="button" class="jt-tour-next">Next</button></div>' +
      '</div>';
    document.body.appendChild(root);
    root.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t) return;                                  // taps on the dimmed area do nothing
      if (t.classList.contains('jt-tour-skip')) close(true);
      else if (t.classList.contains('jt-tour-back')) { if (idx > 0) { idx--; renderBack(); } }
      else if (t.classList.contains('jt-tour-next')) { if (idx < steps.length - 1) { idx++; render(); } else close(true); }
    });
    window.addEventListener('resize', place);
    render();
  }
  // going back skips hidden steps backwards
  function renderBack() {
    while (idx > 0 && !visible(steps[idx].el())) idx--;
    render();
  }
  window.__jtStartTour = function () { start(true); };

  // Android Back closes the tour first
  var origBack = window.__jtBack;
  window.__jtBack = function () {
    if (root) { close(true); return 'handled'; }
    return origBack ? origBack() : 'exit';
  };

  // "Quick tour" card on the Analytics tab
  var wrap = q('.wrap');
  if (wrap) {
    var card = document.createElement('div');
    card.id = 'jtTourCard';
    card.className = 'section';
    card.setAttribute('data-jt-in', 'analytics');
    card.innerHTML = '<div class="grow"><strong>Quick tour</strong><span>A few help bubbles showing how JobTimer works.</span></div>' +
      '<button type="button" class="btn btn-primary">Start</button>';
    card.querySelector('button').addEventListener('click', function () { start(true); });
    var anchor = q('.wrap > .footer-space');
    wrap.insertBefore(card, anchor || null);
  }

  // first launch: wait until the page has settled and nothing else is open
  function maybeAutoStart(tries) {
    var busy = Array.prototype.some.call(document.querySelectorAll('[id$="Overlay"]'), function (o) { return getComputedStyle(o).display !== 'none'; });
    if (busy) { if (tries < 20) setTimeout(function () { maybeAutoStart(tries + 1); }, 1500); return; }
    start(false);
  }
  if (document.readyState === 'complete') setTimeout(function () { maybeAutoStart(0); }, 1200);
  else window.addEventListener('load', function () { setTimeout(function () { maybeAutoStart(0); }, 1200); });
})();
