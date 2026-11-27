/* JobTimer Android bridge — injected into https://jobtimer.org at document start.
   - CSV/TXT exports (blob downloads) -> Android "Save as" dialog
   - window.print() (weekly report) -> Android print / Save as PDF
   - Status & navigation bar colours follow the active theme
   - Hardware Back closes the top-most popup first
   - Google sign-in via Android's own account picker (Google blocks its web popup inside apps)
   - Hides the browser-only Install button */
(function () {
  'use strict';
  if (window.__jtBridgeLoaded) return;
  window.__jtBridgeLoaded = true;
  var BR = window.JobTimerAndroid;
  if (!BR) return;

  /* ---------- 1. Hide browser-only UI ---------- */
  function addCss() {
    if (document.getElementById('jt-android-css')) return;
    var st = document.createElement('style');
    st.id = 'jt-android-css';
    st.textContent = '#installAppBtn{display:none!important}';
    (document.head || document.documentElement).appendChild(st);
  }
  if (document.head) addCss(); else document.addEventListener('DOMContentLoaded', addCss);

  /* ---------- 1b. Google sign-in -> native account picker -> Firebase ---------- */
  function authErr(msg) { var el = document.getElementById('authError'); if (el) el.textContent = msg || ''; }
  function googleBtnBusy(b) { var el = document.getElementById('googleSignInBtn'); if (el) el.disabled = !!b; }
  if (BR.googleSignIn) {
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('#googleSignInBtn') : null;
      if (!b) return;
      e.preventDefault();
      e.stopImmediatePropagation(); // stop the page's signInWithPopup, which can't work in an app
      if (b.disabled) return;
      authErr('');
      googleBtnBusy(true);
      googleClientId().then(function (cid) {
        if (!cid) { googleBtnBusy(false); authErr('Google sign-in isn\'t set up for this project yet.'); return; }
        BR.googleSignIn(cid);
      });
    }, true);
  }
  // Ask Firebase which Google OAuth client this project uses (the same one its web popup would use)
  var cachedCid = null;
  function googleClientId() {
    if (cachedCid) return Promise.resolve(cachedCid);
    try {
      var key = firebase.app().options.apiKey;
      return fetch('https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=' + encodeURIComponent(key), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerId: 'google.com', continueUri: location.origin + '/' })
      }).then(function (r) { return r.json(); }).then(function (j) {
        var cid = j && j.authUri ? new URL(j.authUri).searchParams.get('client_id') : null;
        if (cid) cachedCid = cid;
        return cid;
      }).catch(function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  window.__jtGoogleResult = function (token, err) {
    if (!token) { googleBtnBusy(false); authErr(err); return; }
    try {
      var cred = firebase.auth.GoogleAuthProvider.credential(token);
      firebase.auth().signInWithCredential(cred).then(function () {
        var o = document.getElementById('authOverlay');
        if (o) o.style.display = 'none';
      }).catch(function (e) {
        var code = (e && e.code) || '';
        authErr(code === 'auth/network-request-failed' ? 'No connection. Check your signal and try again.'
          : code === 'auth/account-exists-with-different-credential' ? 'This email already has an account using a different sign-in method.'
          : 'Google sign-in failed (' + (code || 'error') + '): ' + ((e && e.message) || ''));
      }).finally(function () { googleBtnBusy(false); });
    } catch (e) {
      googleBtnBusy(false);
      authErr('Cloud sync is unavailable right now.');
    }
  };

  /* ---------- 2. Blob downloads -> Android Save dialog ---------- */
  var blobs = new Map();
  var origCreate = URL.createObjectURL.bind(URL);
  URL.createObjectURL = function (obj) {
    var url = origCreate(obj);
    if (obj instanceof Blob) blobs.set(url, obj);
    return url;
  };
  function handleDownload(a) {
    var href = a.getAttribute('href') || '';
    if (!a.hasAttribute('download') || href.indexOf('blob:') !== 0 || !blobs.has(href)) return false;
    var name = a.getAttribute('download') || 'jobtimer_export.txt';
    var blob = blobs.get(href);
    blobs.delete(href);
    blob.text().then(function (txt) { BR.saveFile(name, blob.type || 'text/plain', txt); });
    return true;
  }
  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (handleDownload(this)) return;
    return origClick.call(this);
  };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
    if (a && handleDownload(a)) e.preventDefault();
  }, true);

  /* ---------- 3. Printing ---------- */
  window.print = function () { try { BR.print(); } catch (e) {} };

  /* ---------- 4. Theme -> system bar colours ---------- */
  var lastBar = '';
  function parseRgb(c) {
    var m = /rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[, /]+([\d.]+))?/.exec(c || '');
    if (!m) return null;
    if (m[4] !== undefined && parseFloat(m[4]) === 0) return null;
    return [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3])];
  }
  function syncBars() {
    if (!document.body) return;
    var rgb = parseRgb(getComputedStyle(document.body).backgroundColor) ||
              parseRgb(getComputedStyle(document.documentElement).backgroundColor) || [243, 242, 241];
    var hex = '#' + rgb.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
    var light = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) > 150;
    var key = hex + light;
    if (key === lastBar) return;
    lastBar = key;
    try { BR.setBars(hex, light); } catch (e) {}
  }
  function startThemeWatch() {
    syncBars();
    var mo = new MutationObserver(function () { setTimeout(syncBars, 60); });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    setInterval(syncBars, 3000); // catches CSS transitions / late style changes
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startThemeWatch);
  else startThemeWatch();

  /* ---------- 5. Back button: close top-most visible popup ---------- */
  window.__jtBack = function () {
    var list = Array.prototype.slice.call(
      document.querySelectorAll('.scanner-overlay, .userguide-overlay, [id$="Overlay"]'));
    var open = list.filter(function (el) {
      var cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0;
    });
    if (!open.length) return 'exit';
    open.sort(function (a, b) {
      return (parseInt(getComputedStyle(b).zIndex, 10) || 0) - (parseInt(getComputedStyle(a).zIndex, 10) || 0);
    });
    var top = open[0];
    var btn = top.querySelector('[id$="CancelBtn"]') || top.querySelector('[id$="CloseBtn"]') ||
              top.querySelector('[aria-label^="Close"]');
    if (btn) btn.click(); else top.style.display = 'none';
    return 'handled';
  };
})();
