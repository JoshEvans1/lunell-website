/* Home-screen app helper: registers the service worker and explains how to install. */
function APPN() { var c = window.BOOKING_CONFIG || {}, s = window.BK && window.BK.site; return c.NAME || (document.querySelector("img.lg-l") || {}).alt || "our"; }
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
    if (!appOn()) { box.innerHTML = '<p class="app-note">The ' + APPN() + ' app isn’t part of this plan.</p>'; return; }
    if (standalone) { box.innerHTML = '<p class="app-ok">✓ You’re using the ' + APPN() + ' app.</p>'; return; }
    box.innerHTML = '<p class="app-lead">Add ' + APPN() + ' to your home screen and it opens like an app – full screen, with its own icon.</p>' +
      (deferred ? '<button type="button" class="ab ab-pay app-install"><span class="ai" aria-hidden="true">+</span>Install the ' + APPN() + ' app</button>' : steps(isDiary));
    var b = box.querySelector(".app-install");
    if (b) b.addEventListener("click", function () {
      if (!deferred) return; deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; render(box, isDiary); });
    });
  }
  window.LBApp = { ios: ios, android: android, standalone: standalone, render: render, onChange: function (f) { listeners.push(f); } };

  // Clients: a small "Get the app" link in the footer of the public pages (phones only, not once installed)
  document.addEventListener("DOMContentLoaded", function () {
    var foot = document.querySelector(".foot");
    if (!foot || standalone || document.body.hasAttribute("data-noapp") || !(ios || android) || !appOn()) return;
    var a = document.createElement("a"); a.href = "#"; a.className = "app-link"; a.textContent = "Get the "+APPN()+" app";
    foot.appendChild(document.createTextNode(" · ")); foot.appendChild(a);
    var panel = document.createElement("div"); panel.className = "app-panel"; panel.hidden = true;
    panel.innerHTML = '<div class="app-card" role="dialog" aria-modal="true" aria-label="Get the ' + APPN() + ' app"><button type="button" class="app-x" aria-label="Close">×</button><img src="/icon-192.png" alt="" width="64" height="64"><p class="app-title">Lunell on your home screen</p><div class="app-box"></div></div>';
    document.body.appendChild(panel);
    var box = panel.querySelector(".app-box");
    a.addEventListener("click", function (e) { e.preventDefault(); render(box, false); panel.hidden = false; });
    panel.addEventListener("click", function (e) { if (e.target === panel || e.target.classList.contains("app-x")) panel.hidden = true; });
    listeners.push(function () { if (!panel.hidden) render(box, false); });
  });
})();
