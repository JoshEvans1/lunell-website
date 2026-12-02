/* Lunell service worker
   - Makes the site installable as a home-screen app.
   - Ready for booking notifications (push) in a later step.
   - Deliberately caches nothing, so every update you upload shows straight away. */
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });

// Pages always come fresh from the internet; if there's no signal, show a friendly message.
self.addEventListener("fetch", function (e) {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(function () {
    return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title><body style="font-family:-apple-system,system-ui,sans-serif;background:#fbf7f3;color:#4f3b2c;display:grid;place-items:center;min-height:90vh;text-align:center;padding:24px"><div><p style="font-size:22px;margin:0 0 8px">You’re offline</p><p style="margin:0 0 18px;color:#8a7365">This page needs an internet connection. Check your signal and try again.</p><button onclick="location.reload()" style="font:inherit;padding:10px 20px;border-radius:99px;border:1.5px solid #c29d87;background:#e2c4b1;color:#3a2a22">Try again</button></div>',
      { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }));
});

// ---- Notifications (used once push is switched on) ----
self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Bookings", {
    body: d.body || "", icon: "/icon-192.png", badge: "/icon-192.png",
    tag: d.tag || undefined, data: { url: d.url || "/admin.html#diary" }
  }));
});
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || "/admin.html#diary";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if (list[i].url.indexOf("/admin.html") >= 0 && "focus" in list[i]) { list[i].navigate(url); return list[i].focus(); } }
    return self.clients.openWindow(url);
  }));
});
