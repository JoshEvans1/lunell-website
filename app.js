/* Home-screen app helper: registers the service worker and explains how to install. */
function APPN() { var c = window.BOOKING_CONFIG || {}, s = window.BK && window.BK.site; return c.NAME || (window.BK && window.BK.bizName) || (document.querySelector("img.lg-l") || {}).alt || "our"; }
(function () {
  "use strict";
  var ua = navigator.userAgent || "";
  var ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var android = /Android/i.test(ua);
  var standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  var deferred = null, listeners = [];
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); });
  }
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferred = e; listeners.forEach(function (f) { f(); }); });
  window.addEventListener("appinstalled", function () { deferred = null; listeners.forEach(function (f) { f(); }); });

  function steps(isDiary) {
    var extra = isDiary ? '<p class="app-note">Open it from the new icon and sign in once – it remembers you after that.</p>' : "";
    if (ios) return '<ol class="app-steps"><li>Open this page in <b>Safari</b>.</li><li>Tap the <b>Share</b> button <span class="app-ic" aria-hidden="true">⬆︎</span> (bottom of the screen on iPhone).</li><li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>' + extra;
    if (android) return '<ol class="app-steps"><li>Open this page in <b>Chrome</b>.</li><li>Tap the <b>⋮</b> menu (top right).</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li></ol>' + extra;
    return '<p class="app-note">On your phone, open <b>' + location.host + '</b> and add it to your home screen: on iPhone use Safari’s <b>Share → Add to Home Screen</b>; on Android use Chrome’s <b>⋮ → Install app</b>.</p>';
  }
  // Fills a box with the right install help for this phone
  function appOn() { var c = window.BK && window.BK.site; var f = c && c.features; return !f || f.app !== false; }
  function render(box, isDiary) {
    if (!box) return;
    if (isDiary && !appOn()) { box.innerHTML = '<p class="app-note">The ' + APPN() + ' app isn’t part of this plan.</p>'; return; }
    if (standalone) { box.innerHTML = '<p class="app-ok">✓ You’re using the ' + APPN() + ' app.</p>'; return; }
    box.innerHTML = '<p class="app-lead">Add ' + APPN() + ' to your home screen and it opens like an app – full screen, with its own icon.</p>' +
      (deferred ? '<button type="button" class="ab ab-pay app-install"><span class="ai" aria-hidden="true">+</span>Install the ' + APPN() + ' app</button>' : steps(isDiary));
    var b = box.querySelector(".app-install");
    if (b) b.addEventListener("click", function () {
      if (!deferred) return; deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; render(box, isDiary); });
    });
  }
  // Clients: a friendly "put us on your home screen" card (booking done page, My bookings). Hidden once installed or dismissed.
  function promo(box) {
    try { localStorage.setItem("bk-booked", String(Date.now())); } catch (e) {}
    if (!box) return;
    if (standalone) { box.hidden = true; return; }
    try { if (localStorage.getItem("bk-app-no") && Date.now() - +localStorage.getItem("bk-app-no") < 30 * 864e5) { box.hidden = true; return; } } catch (e) {}
    box.hidden = false; box.className = "app-promo";
    box.innerHTML = '<img src="/icon-192.png" alt="" width="52" height="52"><div class="app-pt"><b>Get the ' + APPN() + ' app</b><span>Your bookings, rebooking and stamp card in one tap. Free, no app store needed.</span></div><div class="app-pa">' +
      (deferred ? '<button type="button" class="btn primary app-go">Install</button>' : (ios || android) ? '<button type="button" class="btn primary app-how">Show me how</button>' : '') + '<button type="button" class="linkbtn app-no">Not now</button></div><div class="app-steps-box" hidden></div>';
    var go = box.querySelector(".app-go"), how = box.querySelector(".app-how");
    if (go) go.addEventListener("click", function () { deferred.prompt(); deferred.userChoice.then(function () { deferred = null; promo(box); }); });
    if (how) how.addEventListener("click", function () { var s = box.querySelector(".app-steps-box"); s.innerHTML = steps(false); s.hidden = false; how.hidden = true; });
    box.querySelector(".app-no").addEventListener("click", function () { try { localStorage.setItem("bk-app-no", String(Date.now())); } catch (e) {} box.hidden = true; });
    if (!(ios || android) && !deferred) box.hidden = true; // computers: nothing to install
    if (!box._l) { box._l = 1; listeners.push(function () { promo(box); }); }
  }
  window.LBApp = { promo: promo, ios: ios, android: android, standalone: standalone, render: render, onChange: function (f) { listeners.push(f); } };

  // Clients: a small "Get the app" link in the footer of the public pages (phones only, not once installed)
  document.addEventListener("DOMContentLoaded", function () {
    var foot = document.querySelector(".foot");
    if (!foot || standalone || document.body.hasAttribute("data-noapp") || !(ios || android)) return;
    var a = document.createElement("a"); a.href = "#"; a.className = "app-link"; a.textContent = "Get the "+APPN()+" app";
    foot.appendChild(document.createTextNode(" · ")); foot.appendChild(a);
    var panel = document.createElement("div"); panel.className = "app-panel"; panel.hidden = true;
    panel.innerHTML = '<div class="app-card" role="dialog" aria-modal="true" aria-label="Get the ' + APPN() + ' app"><button type="button" class="app-x" aria-label="Close">×</button><img src="/icon-192.png" alt="" width="64" height="64"><p class="app-title">' + APPN() + ' on your home screen</p><div class="app-box"></div></div>';
    document.body.appendChild(panel);
    var box = panel.querySelector(".app-box");
    a.addEventListener("click", function (e) { e.preventDefault(); render(box, false); panel.hidden = false; });
    panel.addEventListener("click", function (e) { if (e.target === panel || e.target.classList.contains("app-x")) panel.hidden = true; });
    listeners.push(function () { if (!panel.hidden) render(box, false); });
  });

  // Clients who've booked before, on their phone, back on the home page: one small card, at most every 2 weeks, never in the app
  document.addEventListener("DOMContentLoaded", function () {
    if (standalone || !(ios || android) || !document.body.classList.contains("home")) return;
    var k = function (n) { try { return +localStorage.getItem(n) || 0; } catch (e) { return 0; } };
    if (!k("bk-booked") || Date.now() - k("bk-app-no") < 30 * 864e5 || Date.now() - k("bk-app-seen") < 14 * 864e5) return;
    setTimeout(function () {
      try { localStorage.setItem("bk-app-seen", String(Date.now())); } catch (e) {}
      var d = document.createElement("div"); d.className = "app-toast"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Get the app");
      d.innerHTML = '<img src="icon-192.png" alt="" width="40" height="40"><span><b>Book again in one tap</b><small>Add ' + APPN() + ' to your home screen.</small></span><button type="button" class="btn primary app-tg">How</button><button type="button" class="app-tx" aria-label="Not now">×</button>';
      document.body.appendChild(d); requestAnimationFrame(function () { d.classList.add("on"); });
      d.querySelector(".app-tx").addEventListener("click", function () { try { localStorage.setItem("bk-app-no", String(Date.now())); } catch (e) {} d.remove(); });
      d.querySelector(".app-tg").addEventListener("click", function () { d.remove(); var l = document.querySelector(".app-link"); if (l) l.click(); });
    }, 4000);
  });
})();
