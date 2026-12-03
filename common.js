// Shared helpers for every page
window.BK = (() => {
  const C = window.BOOKING_CONFIG || {};
  const configured = !!(C.DEMO && window.BKDemo) || C.SUPABASE_URL && !/YOUR-PROJECT-REF/.test(C.SUPABASE_URL) && C.SUPABASE_ANON_KEY && !/PASTE-YOUR/.test(C.SUPABASE_ANON_KEY);
  // Small built-in Supabase client (plain fetch, works on older Safari – no external library needed)
  function makeClient(URL, KEY) {
    var SKEY = "lb-session";
    function loadSession() { try { return JSON.parse(localStorage.getItem(SKEY) || "null"); } catch (e) { return null; } }
    function saveSession(s) { try { if (s) localStorage.setItem(SKEY, JSON.stringify(s)); else localStorage.removeItem(SKEY); } catch (e) {} }
    async function readJson(r) { var t = await r.text(); if (!t) return null; try { return JSON.parse(t); } catch (e) { return { message: t }; } }
    async function freshSession() {
      var s = loadSession();
      if (!s) return null;
      if (s.expires_at && s.expires_at * 1000 - Date.now() > 60000) return s;
      try {
        var r = await fetch(URL + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: s.refresh_token }) });
        if (!r.ok) { saveSession(null); return null; }
        var n = await r.json();
        if (!n.expires_at) n.expires_at = Math.floor(Date.now() / 1000) + (n.expires_in || 3600);
        saveSession(n); return n;
      } catch (e) { return s; }
    }
    async function headers(extra) {
      var h = { apikey: KEY, "Content-Type": "application/json" };
      var s = await freshSession();
      if (s && s.access_token) h.Authorization = "Bearer " + s.access_token;
      if (extra) for (var k in extra) h[k] = extra[k];
      return h;
    }
    function Query(table) { this.t = table; this.method = "GET"; this.filters = []; this.orders = []; this.cols = null; this.body = null; this.one = false; this.ret = false; }
    Query.prototype.select = function (cols) { this.cols = cols || "*"; if (this.method !== "GET") this.ret = true; return this; };
    Query.prototype.eq = function (col, v) { this.filters.push(encodeURIComponent(col) + "=eq." + encodeURIComponent(v)); return this; };
    Query.prototype.ilike = function (col, pattern) { this.filters.push(encodeURIComponent(col) + "=ilike." + encodeURIComponent(pattern)); return this; };
    Query.prototype["in"] = function (col, list) { this.filters.push(encodeURIComponent(col) + "=in.(" + list.map(function (v) { return encodeURIComponent('"' + String(v).replace(/"/g, "") + '"'); }).join(",") + ")"); return this; };
    Query.prototype.gte = function (col, v) { this.filters.push(encodeURIComponent(col) + "=gte." + encodeURIComponent(v)); return this; };
    Query.prototype.lt = function (col, v) { this.filters.push(encodeURIComponent(col) + "=lt." + encodeURIComponent(v)); return this; };
    Query.prototype.gt = function (col, v) { this.filters.push(encodeURIComponent(col) + "=gt." + encodeURIComponent(v)); return this; };
    Query.prototype.lte = function (col, v) { this.filters.push(encodeURIComponent(col) + "=lte." + encodeURIComponent(v)); return this; };
    Query.prototype.neq = function (col, v) { this.filters.push(encodeURIComponent(col) + "=neq." + encodeURIComponent(v)); return this; };
    Query.prototype.upsert = function (row) { this.method = "POST"; this.body = row; this.merge = true; return this; };
    Query.prototype.limit = function (n) { this.filters.push("limit=" + (+n || 0)); return this; };
    Query.prototype.order = function (col) { this.orders.push(col); return this; };
    Query.prototype.single = function () { this.one = true; return this; };
    Query.prototype.insert = function (row) { this.method = "POST"; this.body = row; return this; };
    Query.prototype.update = function (row) { this.method = "PATCH"; this.body = row; return this; };
    Query.prototype["delete"] = function () { this.method = "DELETE"; return this; };
    Query.prototype.run = async function () {
      var q = this.filters.slice();
      if (this.cols && (this.method === "GET" || this.ret)) q.push("select=" + encodeURIComponent(this.cols));
      if (this.orders.length) q.push("order=" + this.orders.map(encodeURIComponent).join(","));
      var extra = {};
      if (this.one) extra.Accept = "application/vnd.pgrst.object+json";
      if (this.method !== "GET") extra.Prefer = (this.ret ? "return=representation" : "return=minimal") + (this.merge ? ",resolution=merge-duplicates" : "");
      try {
        var r = await fetch(URL + "/rest/v1/" + this.t + (q.length ? "?" + q.join("&") : ""), { method: this.method, headers: await headers(extra), body: this.body ? JSON.stringify(this.body) : undefined });
        var j = await readJson(r);
        return r.ok ? { data: j, error: null } : { data: null, error: j || { message: "Request failed" } };
      } catch (e) { return { data: null, error: { message: String(e) } }; }
    };
    Query.prototype.then = function (a, b) { return this.run().then(a, b); };
    return {
      from: function (t) { return new Query(t); },
      rpc: async function (fn, args) {
        try {
          var r = await fetch(URL + "/rest/v1/rpc/" + fn, { method: "POST", headers: await headers(), body: JSON.stringify(args || {}) });
          var j = await readJson(r);
          return r.ok ? { data: j, error: null } : { data: null, error: j };
        } catch (e) { return { data: null, error: { message: String(e) } }; }
      },
      functions: {
        invoke: async function (fn, opts) {
          try {
            var r = await fetch(URL + "/functions/v1/" + fn, { method: "POST", headers: await headers(), body: JSON.stringify((opts && opts.body) || {}) });
            if (!r.ok) return { data: null, error: { context: r } };
            return { data: await readJson(r), error: null };
          } catch (e) { return { data: null, error: { message: String(e) } }; }
        },
      },
      auth: {
        getSession: async function () { return { data: { session: await freshSession() } }; },
        signInWithPassword: async function (creds) {
          try {
            var r = await fetch(URL + "/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email: creds.email, password: creds.password }) });
            var j = await readJson(r);
            if (!r.ok) return { data: null, error: j || { message: "Sign in failed" } };
            if (!j.expires_at) j.expires_at = Math.floor(Date.now() / 1000) + (j.expires_in || 3600);
            saveSession(j); return { data: { session: j }, error: null };
          } catch (e) { return { data: null, error: { message: String(e) } }; }
        },
        // One-tap sign-in link, and "forgotten password" emails. Both come back to this page with the session in the address.
        signInWithOtp: async function (o) {
          try {
            var r = await fetch(URL + "/auth/v1/otp?redirect_to=" + encodeURIComponent(o.redirectTo || location.href.split("#")[0]), { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email: o.email, create_user: false }) });
            return r.ok ? { error: null } : { error: (await readJson(r)) || { message: "Couldn't send" } };
          } catch (e) { return { error: { message: String(e) } }; }
        },
        resetPasswordForEmail: async function (email, o) {
          try {
            var r = await fetch(URL + "/auth/v1/recover?redirect_to=" + encodeURIComponent((o && o.redirectTo) || location.href.split("#")[0]), { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email: email }) });
            return r.ok ? { error: null } : { error: (await readJson(r)) || { message: "Couldn't send" } };
          } catch (e) { return { error: { message: String(e) } }; }
        },
        // Arriving from one of those emails: #access_token=…&refresh_token=…&type=magiclink|recovery
        fromLink: function () {
          var h = new URLSearchParams(location.hash.slice(1)); if (!h.get("access_token")) return null;
          saveSession({ access_token: h.get("access_token"), refresh_token: h.get("refresh_token"), expires_at: Math.floor(Date.now() / 1000) + (+h.get("expires_in") || 3600) });
          try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
          return h.get("type") || "magiclink";
        },
        signOut: async function () {
          var s = loadSession(); saveSession(null);
          if (s && s.access_token) { try { await fetch(URL + "/auth/v1/logout", { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + s.access_token } }); } catch (e) {} }
          return { error: null };
        },
        updateUser: async function (attrs) {
          try {
            var r = await fetch(URL + "/auth/v1/user", { method: "PUT", headers: await headers(), body: JSON.stringify(attrs || {}) });
            var j = await readJson(r);
            return r.ok ? { data: j, error: null } : { data: null, error: j || { message: "Update failed" } };
          } catch (e) { return { data: null, error: { message: String(e) } }; }
        },
      },
      storage: {
        upload: async function (bucket, path, body, type) {
          try {
            var h = await headers({ "Content-Type": type || "application/octet-stream" });
            var r = await fetch(URL + "/storage/v1/object/" + bucket + "/" + path, { method: "POST", headers: h, body: body });
            var j = await readJson(r);
            return r.ok ? { data: { path: path }, error: null } : { data: null, error: j || { message: "Upload failed" } };
          } catch (e) { return { data: null, error: { message: String(e) } }; }
        },
        sign: async function (bucket, path, secs) {
          try {
            var r = await fetch(URL + "/storage/v1/object/sign/" + bucket + "/" + path, { method: "POST", headers: await headers({ "Content-Type": "application/json" }), body: JSON.stringify({ expiresIn: secs || 3600 }) });
            var j = await readJson(r);
            return r.ok && j && (j.signedURL || j.signedUrl) ? URL + "/storage/v1" + (j.signedURL || j.signedUrl) : null;
          } catch (e) { return null; }
        },
        remove: async function (bucket, path) {
          try { var r = await fetch(URL + "/storage/v1/object/" + bucket + "/" + path, { method: "DELETE", headers: await headers() }); return r.ok; } catch (e) { return false; }
        },
        publicUrl: function (bucket, path) { return URL + "/storage/v1/object/public/" + bucket + "/" + path; },
      },
    };
  }
  const sb = (C.DEMO && window.BKDemo) ? window.BKDemo.client(C.DEMO) : configured ? makeClient(C.SUPABASE_URL.replace(/\/+$/, ""), C.SUPABASE_ANON_KEY) : null;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = (n) => String(n).padStart(2, "0");
  const hm = (m) => { m = Number(m) || 0; return pad(Math.floor(m / 60)) + ":" + pad(m % 60); };
  const toMin = (s) => { const [a, b] = String(s || "0:0").split(":"); return (+a || 0) * 60 + (+b || 0); };
  const money = (p) => { p = Math.round((+p || 0) * 100) / 100; return (p < 0 ? "−£" : "£") + Math.abs(p).toLocaleString("en-GB", { minimumFractionDigits: Number.isInteger(p) ? 0 : 2, maximumFractionDigits: 2 }); };
  const price = (p, from) => (+p ? money(p) + (from ? "+" : "") : (from ? "Price varies" : "Free"));
  const dur = (m) => { m = +m || 0; const h = Math.floor(m / 60), r = m % 60; return h ? h + " hr" + (r ? " " + r + " min" : "") : m + " min"; };
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  // Dates are plain "YYYY-MM-DD" strings in the business's own time zone
  const dOf = (ds) => new Date(ds + "T12:00:00Z");
  const dow = (ds) => dOf(ds).getUTCDay();
  const addDays = (ds, n) => { const d = dOf(ds); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const daysBetween = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
  const longDate = (ds) => dOf(ds).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  const shortDate = (ds) => { const d = dOf(ds); return DAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MON[d.getUTCMonth()]; };
  function localNow(tz) {
    try {
      const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz || "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        .formatToParts(new Date()).map((x) => [x.type, x.value]));
      return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
    } catch (e) { const d = new Date(); return { date: d.toISOString().slice(0, 10), min: d.getHours() * 60 + d.getMinutes() }; }
  }
  function ukPhone(raw) {
    let p = String(raw || "").replace(/[\s\-().]/g, "");
    if (p.startsWith("00")) p = "+" + p.slice(2); else if (p.startsWith("0")) p = "+44" + p.slice(1); else if (p.startsWith("44")) p = "+" + p;
    return /^\+[1-9]\d{7,14}$/.test(p) ? p : null;
  }
  const hoursFor = (cfg, ds) => { const h = cfg && cfg.hours && cfg.hours[String(dow(ds))]; return Array.isArray(h) && h.length === 2 ? h.map(Number) : null; };

  // Call one of the Edge Functions and turn its error into a readable sentence
  async function call(fn, body) {
    const { data, error } = await sb.functions.invoke(fn, { body });
    if (error) {
      let msg = "Something went wrong. Please try again.";
      try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (e) {}
      const err = new Error(msg); err.status = error.context ? error.context.status : 0; throw err;
    }
    return data;
  }
  // Tab titles: "Page Name – Business Name" on every page
  var PAGE_T = { "privacy.html": "Privacy", "cancel.html": "Your Appointment", "paid.html": "Payment", "pay.html": "Pay", "form.html": "Consultation Form", "review.html": "Rate Your Visit", "voucher.html": "Gift Voucher", "vouchers.html": "Gift Vouchers", "shop.html": "Shop", "unsub.html": "Unsubscribe", "gallery.html": "Gallery", "my.html": "My Bookings" };
  function header(cfg) {
    try { var pg = location.pathname.split("/").pop() || "index.html"; if (cfg && cfg.business_name && PAGE_T[pg]) document.title = PAGE_T[pg] + " – " + cfg.business_name; } catch (e) {}
    if (cfg && cfg.business_name) { window.BK.bizName = cfg.business_name; Array.prototype.forEach.call(document.querySelectorAll('img.lg-l[alt]'), function (i) { if (i.alt) i.alt = cfg.business_name; }); }
    const n = $("#bizName"); if (n) n.textContent = cfg.business_name || "Book an appointment"; const bn = $("#bkName"); if (bn && cfg.business_name) bn.textContent = cfg.business_name;
    const t = $("#bizTag"); if (t) { const parts = String(cfg.tagline || "").split("·").map((x) => x.trim()).filter(Boolean); t.textContent = parts.length > 1 ? parts.map((x) => x.replace(/ /g, "\u00a0")).join("\u00a0· ") : (parts[0] || ""); }
    const c = $("#bizContact"); if (c) c.textContent = [cfg.address, cfg.phone].filter(Boolean).join("\u00a0· ");
  }
  function notConfigured() {
    const n = $("#note");
    if (n) { n.textContent = "This site isn't connected to its database yet – fill in config.js (README step 3)."; n.hidden = false; }
  }
  // Service sections – editable in admin (settings.categories), with sensible defaults
  const DEFAULT_CATS = [{ id: "hair", name: "Hair" }, { id: "brows", name: "Brows" }, { id: "lashes", name: "Lashes" }, { id: "tan", name: "Spray tans" }];
  const cats = (cfg) => { const c = cfg && cfg.categories; return Array.isArray(c) && c.length ? c.filter((x) => x && x.id) : DEFAULT_CATS.slice(); };

  // ---- "Add to calendar" links: Apple/Outlook file (1-hour reminder) + Google Calendar ----
  function zonedToUtc(ds, mins, tz) {
    var y = +ds.slice(0, 4), mo = +ds.slice(5, 7) - 1, d = +ds.slice(8, 10);
    var guess = Date.UTC(y, mo, d, Math.floor(mins / 60), mins % 60);
    try {
      var parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz || "Europe/London", hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(guess));
      var g = {}; parts.forEach(function (p) { g[p.type] = p.value; });
      var asLocal = Date.UTC(+g.year, +g.month - 1, +g.day, (+g.hour) % 24, +g.minute);
      return new Date(guess - (asLocal - guess));
    } catch (e) { return new Date(guess); }
  }
  function calStamp(d) { return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
  function calLinks(o) {
    var start = zonedToUtc(o.date, o.start_min, o.tz), end = zonedToUtc(o.date, o.end_min, o.tz);
    var details = (o.details || "") + (o.manage ? (o.details ? "\n" : "") + "Need to cancel? " + o.manage : "");
    var google = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(o.title) +
      "&dates=" + calStamp(start) + "/" + calStamp(end) + "&details=" + encodeURIComponent(details) + (o.location ? "&location=" + encodeURIComponent(o.location) : "");
    var ics;
    if (o.token && C.SUPABASE_URL && !C.DEMO) ics = C.SUPABASE_URL.replace(/\/+$/, "") + "/functions/v1/ics?t=" + encodeURIComponent(o.token);
    else {
      var esc2 = function (x) { return String(x || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n"); };
      ics = "data:text/calendar;charset=utf-8," + encodeURIComponent(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//JE Design//Bookings//EN", "BEGIN:VEVENT",
        "UID:" + calStamp(start) + "-" + Math.random().toString(36).slice(2) + "@bookings", "DTSTAMP:" + calStamp(new Date()), "DTSTART:" + calStamp(start), "DTEND:" + calStamp(end),
        "SUMMARY:" + esc2(o.title), o.location ? "LOCATION:" + esc2(o.location) : "", details ? "DESCRIPTION:" + esc2(details) : "",
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + esc2(o.title), "TRIGGER:-PT1H", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].filter(Boolean).join("\r\n"));
    }
    return { ics: ics, google: google };
  }
  function calButtons(o) {
    var l = calLinks(o);
    return '<div class="calbtns"><a class="btn ghost" href="' + esc(l.ics) + '" download="appointment.ics">Add to Apple / Outlook calendar</a>' +
      '<a class="btn ghost" href="' + esc(l.google) + '" target="_blank" rel="noopener">Add to Google Calendar</a></div>' +
      '<p class="small calnote">Apple and Outlook calendars get a reminder 1 hour before.</p>';
  }
  return { calLinks, calButtons, zonedToUtc, sb, configured, cats, DEFAULT_CATS, $, $$, esc, pad, hm, toMin, money, price, dur, DAYS, FULL, MON, dow, addDays, daysBetween, longDate, shortDate, localNow, ukPhone, hoursFor, call, header, notConfigured };
})();

// ---- Per-customer settings from the Developer tab: theme, logo, switched-off pages, footer credit ----
(function () {
  var BK = window.BK; if (!BK) return;
  var cached = window.LBTheme ? window.LBTheme.cached() : null;
  BK.site = cached;
  // A feature not set on the site falls back to what its plan includes (texts and reports are paid extras below Max)
  var PLAN_OFF = { starter: ["home_reviews", "tab_reviews", "payments", "staff_accounts", "phone_calendar", "app", "texts", "rebooking", "waitlist", "vouchers", "packages", "reports", "offers", "colours", "loyalty", "staff_pay", "refer", "photos", "shop", "noshow"], plus: ["payments", "noshow", "reports", "texts"] };
  BK.feat = function (k) { var st = BK.site, f = st && st.features; if (!f) return true; if (k in f) return f[k] !== false; var off = PLAN_OFF[st.plan]; return !(off && off.indexOf(k) >= 0); };
  // ---- Line icons (one style everywhere): BK.icon("card") ----
  var ICONS = {
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14.5c2 .8 3.2 2.6 3.8 5.5"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6.5 15h4"/>',
    reader: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><rect x="8.5" y="5.5" width="7" height="5" rx="1"/><path d="M9 14h.01M12 14h.01M15 14h.01M9 17h.01M12 17h.01M15 17h.01"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3M21 14v.01M17 21h4v-4M14 18v3"/>',
    message: '<path d="M4 5h16a1 1 0 011 1v10a1 1 0 01-1 1H9l-5 4V6a1 1 0 011-1z"/>',
    cash: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v.01M18 14.5v.01"/>',
    pound: '<path d="M16 6.5A4 4 0 009 8.5V18M6 12.5h7M6 18h11"/>',
    gift: '<rect x="3" y="9" width="18" height="12" rx="2"/><path d="M3 13h18M12 9v12"/><path d="M12 9c-2.5 0-5-1-5-3a2 2 0 014-.5L12 9l1-3.5a2 2 0 014 .5c0 2-2.5 3-5 3z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    undo: '<path d="M9 6L4 11l5 5"/><path d="M4 11h10a5 5 0 010 10h-3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    palette: '<path d="M12 3a9 9 0 100 18c1.2 0 1.8-.8 1.8-1.7 0-1.4-1.3-1.6-1.3-2.8 0-1 .8-1.5 1.8-1.5H17a4 4 0 004-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15.5" cy="7.5" r="1.2"/>',
    link: '<path d="M10 14a4.5 4.5 0 006.4 0l3-3a4.5 4.5 0 00-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 00-6.4 0l-3 3a4.5 4.5 0 006.4 6.4l1-1"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
    scissors: '<circle cx="6" cy="7" r="3"/><circle cx="6" cy="17" r="3"/><path d="M8.5 8.5L20 19M8.5 15.5L20 5"/>',
    store: '<path d="M4 9l1.5-5h13L20 9"/><path d="M4 9a2.7 2.7 0 005.3 0 2.7 2.7 0 005.4 0 2.7 2.7 0 005.3 0"/><path d="M5 11v9h14v-9M10 20v-5h4v5"/>',
    quote: '<path d="M7 11h3v6H5v-5c0-3 1.5-5 4-6M16 11h3v6h-5v-5c0-3 1.5-5 4-6"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1 1.3 2.1 2 3.5 2s2.5-.7 3.5-2M9 9.5h.01M15 9.5h.01"/>',
    bell: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4l2-2z"/><path d="M10 20a2 2 0 004 0"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6l8-3z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8L3.5 9.7l5.9-.8z"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
    heart: '<path d="M12 20s-7.5-4.6-9-9.5C2 7 4.3 4.5 7.2 4.5c2 0 3.6 1.2 4.8 3 1.2-1.8 2.8-3 4.8-3C19.7 4.5 22 7 21 10.5 19.5 15.4 12 20 12 20z"/>',
    zap: '<path d="M13 2.5L4.5 13.5H12l-1 8 8.5-11H12z"/>',
    badge: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14l-1.5 7 5-3 5 3-1.5-7"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    repeat: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>',
    share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>'
  };
  BK.icon = function (n, size) { var p = ICONS[n]; if (!p) return ""; return '<svg class="ico" viewBox="0 0 24 24" width="' + (size || 20) + '" height="' + (size || 20) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"; };
  // Show / hide password on every password box
  var EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.9 10.9 0 0112 5c6.4 0 10 7 10 7a17.6 17.6 0 01-3.2 4.2M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a10 10 0 005.4-1.6"/><path d="M9.9 9.9a3 3 0 004.2 4.2"/></svg>';
  function eyes() {
    Array.prototype.forEach.call(document.querySelectorAll('input[type="password"]:not([data-eye])'), function (i) {
      i.setAttribute("data-eye", "1");
      var w = document.createElement("span"); w.className = "pw-wrap"; i.parentNode.insertBefore(w, i); w.appendChild(i);
      var b = document.createElement("button"); b.type = "button"; b.className = "pw-eye"; b.setAttribute("aria-label", "Show password"); b.innerHTML = EYE;
      b.addEventListener("click", function () { var show = i.type === "password"; i.type = show ? "text" : "password"; b.setAttribute("aria-label", show ? "Hide password" : "Show password"); b.innerHTML = show ? EYE_OFF : EYE; });
      w.appendChild(b);
    });
  }
  if (window.MutationObserver) new MutationObserver(eyes).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", eyes); else eyes();
  BK.skel = function (rows) { var h = ""; for (var i = 0; i < (rows || 3); i++) h += '<span class="sk-row"><i></i><i></i></span>'; return '<div class="skel" aria-label="Loading" role="status">' + h + "</div>"; };

  function each(sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); }
  function applyPage(s) {
    if (!s) return;
    var f = s.features || {}, on = function (k) { return f[k] !== false; };
    // A page that's switched off sends visitors to the home page
    var need = document.body && document.body.getAttribute("data-feature");
    if (need && !on(need)) { location.replace("index.html"); return; }
    // Logos (no logo uploaded on a shared-hosting site → the business name, written nicely)
    var CFG = window.BOOKING_CONFIG || {};
    if (!s.logo_url && CFG.TEXT_LOGO && CFG.NAME) {
      var tl = function (ink) { return "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="300" viewBox="0 0 900 300"><text x="450" y="185" text-anchor="middle" font-family="Georgia, \'Times New Roman\', serif" font-size="' + Math.max(48, Math.min(96, Math.floor(1500 / CFG.NAME.length))) + '" fill="' + ink + '">' + CFG.NAME.replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</text></svg>"); };
      s = Object.assign({}, s, { logo_url: tl("#3b2a22"), logo_dark_url: tl("#f4ece6") });
    }
    if (CFG.NAME) each('img.lg-l[alt]', function (i) { if (/Lunell/.test(i.alt)) i.alt = CFG.NAME; });
    if (CFG.NAME) each('.foot a[href="index.html"]', function (a) { if (/Lunell/.test(a.textContent)) a.textContent = CFG.NAME; });
    if (CFG.NAME && /Lunell/.test(document.title)) document.title = document.title.replace(/ – Hair Extensions, Brows, Lashes & Spray Tans/i, "").replace(/Lunell Beauty/g, CFG.NAME);
    if (CFG.NAME) each('meta[name="apple-mobile-web-app-title"]', function (m) { if (/Lunell/.test(m.content)) m.content = CFG.NAME; });
    if (s.logo_url) {
      each('img.lg-l[src^="logo"]', function (i) { i.src = s.logo_url; });
      each('img.lg-d[src^="logo"]', function (i) { i.src = s.logo_dark_url || s.logo_url; });
      each('.aph-empty img.lg-l', function (i) { i.src = s.logo_url; });
      each('.aph-empty img.lg-d', function (i) { i.src = s.logo_dark_url || s.logo_url; });
    }
    // The owner's own icon (made from their logo) in the browser tab
    if (s.icon_url) each('link[rel~="icon"], link[rel="apple-touch-icon"]', function (l) { l.href = s.icon_url; });
    // Menus and footers
    each('a[href="gallery.html"]', function (a) { if (!a.closest(".tab-book")) a.hidden = !on("page_gallery"); });
    each('a[href="services.html"]', function (a) { a.hidden = !on("page_services"); });
    each('a[href="vouchers.html"]', function (a) { a.hidden = !on("vouchers"); });
    // Public pages: logo goes home, a Gift vouchers tab and a small Log in link in the header
    var pubNav = document.querySelector("nav.tabs:not(#tabs)");
    if (pubNav) {
      each("h1.homebrand", function (h) { if (h.parentNode.tagName !== "A") { var a = document.createElement("a"); a.href = "index.html"; a.className = "brandlink"; a.setAttribute("aria-label", "Home"); h.parentNode.insertBefore(a, h); a.appendChild(h); } });
      if (!pubNav.querySelector(".tab-vch")) { var bk = pubNav.querySelector(".tab-book"), v = document.createElement("a"); v.href = "vouchers.html"; v.className = "tab-vch"; v.textContent = "Gift vouchers"; if (/\/vouchers(\.html)?$/.test(location.pathname)) v.setAttribute("aria-current", "page"); pubNav.insertBefore(v, bk); }
      if (on("shop") && BK.sb && !pubNav.querySelector(".tab-shop")) { // Shop tab, once the owner has switched the shop on (24_grow.sql)
        var sh = document.createElement("a"), bk2 = pubNav.querySelector(".tab-book"), shOn = null; sh.href = "shop.html"; sh.className = "tab-shop"; sh.textContent = "Shop";
        if (/\/shop(\.html)?$/.test(location.pathname)) sh.setAttribute("aria-current", "page");
        try { shOn = sessionStorage.getItem("bk-shop"); } catch (e) {}
        sh.hidden = shOn !== "1"; pubNav.insertBefore(sh, bk2);
        if (shOn === null) BK.sb.from("settings").select("shop_on").eq("id", 1).single().then(function (r) { var v = !!(r && r.data && r.data.shop_on); try { sessionStorage.setItem("bk-shop", v ? "1" : "0"); } catch (e) {} sh.hidden = !v; var mb = document.querySelector('.bn-card a[href="shop.html"]'); if (mb) mb.hidden = !v; else if (v) { var c = document.querySelector(".bn-card .bn-staff"); if (c) { var x = document.createElement("a"); x.href = "shop.html"; x.innerHTML = "Shop" + BK.icon("chev", 18); c.parentNode.insertBefore(x, c); } } });
      }
      // Anything that links to a switched-off page goes (e.g. "Gift vouchers" in the footer on Solo)
      each('a[href="vouchers.html"]:not(.tab-vch), a[href="shop.html"]', function (a) { var k = /shop/.test(a.getAttribute("href")) ? "shop" : "vouchers"; if (!(BK.feat ? BK.feat(k) : on(k))) { a.hidden = true; var sib = a.previousSibling && a.previousSibling.nodeType === 3 ? a.previousSibling : (a.nextSibling && a.nextSibling.nodeType === 3 ? a.nextSibling : null); if (sib && /^\s*·\s*$/.test(sib.textContent)) sib.textContent = " "; } });
      each(".tab-vch", function (a) { a.hidden = !on("vouchers"); a.textContent = window.innerWidth < 600 ? "Vouchers" : on("packages") ? "Vouchers & packages" : "Gift vouchers"; });
      var bar = document.querySelector("header.top .bar");
      if (bar && !bar.querySelector(".loginlink")) { var l = document.createElement("a"), me = false; try { me = !!localStorage.getItem("bk-my"); } catch (e) {} l.href = "my.html"; l.className = "loginlink"; l.textContent = me ? "My bookings" : "Log in"; if (/\/my(\.html)?$/.test(location.pathname)) l.setAttribute("aria-current", "page"); bar.appendChild(l); }
    }
    // Phones: app-style bar at the bottom (Home · Book · My bookings · More); the header shrinks
    if (pubNav && !document.getElementById("botNav")) {
      var path = (location.pathname.split("/").pop() || "index").replace(/\.html$/, "") + ".html", cur = function (h) { return path === h ? ' aria-current="page"' : ""; };
      var nav = document.createElement("nav"); nav.id = "botNav"; nav.className = "botnav"; nav.setAttribute("aria-label", "App menu");
      var other = Array.prototype.filter.call(pubNav.querySelectorAll("a"), function (a) { return !a.hidden && !/^(index|book|my)\.html/.test(a.getAttribute("href") || ""); });
      nav.innerHTML = '<a href="index.html"' + cur("index.html") + ">" + BK.icon("home", 22) + "<span>Home</span></a>" +
        '<a href="book.html" class="bn-book"' + cur("book.html") + ">" + BK.icon("calendar", 22) + "<span>Book</span></a>" +
        '<a href="my.html"' + cur("my.html") + ">" + BK.icon("user", 22) + "<span>My bookings</span></a>" +
        '<button type="button" class="bn-more"' + (other.some(function (a) { return a.getAttribute("aria-current"); }) ? ' aria-current="page"' : "") + ">" + BK.icon("menu", 22) + "<span>More</span></button>";
      var sheet = document.createElement("div"); sheet.className = "bn-sheet"; sheet.hidden = true;
      sheet.innerHTML = '<div class="bn-card" role="dialog" aria-label="More pages"><span class="bn-grab" aria-hidden="true"></span>' + other.map(function (a) { return '<a href="' + a.getAttribute("href") + '">' + (a.textContent || "") + BK.icon("chev", 18) + "</a>"; }).join("") + '<a href="admin.html" class="bn-staff">' + BK.icon("users", 20) + " Staff &amp; owner login" + BK.icon("chev", 18) + "</a></div>";
      document.body.appendChild(nav); document.body.appendChild(sheet); document.body.classList.add("has-botnav");
      // Tapping the page you're already on scrolls back to the top, so every tap visibly does something
      nav.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("a[aria-current]"); if (a && !location.search) { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); } });
      window.addEventListener("pageshow", function () { sheet.classList.remove("on"); sheet.hidden = true; }); // coming back with the Back button: menu closed
      nav.querySelector(".bn-more").addEventListener("click", function () { sheet.hidden = false; requestAnimationFrame(function () { sheet.classList.add("on"); }); });
      sheet.addEventListener("click", function (e) { if (e.target === sheet || (e.target.closest && e.target.closest(".bn-grab"))) { sheet.classList.remove("on"); setTimeout(function () { sheet.hidden = true; }, 200); } });
    }
    each("[data-pkgs]", function (el) { if (!on("packages")) el.hidden = true; });
    // "Powered by JE Desigd" on the Solo plan's public pages (Team and Max don't show it)
    var st = window.BK && window.BK.site, feats = (st && st.features) || {};
    var isDemo = !!(window.BOOKING_CONFIG && window.BOOKING_CONFIG.DEMO), isDiary = /\/admin(\.html)?$/.test(location.pathname);
    // Every page: public pages, booking, payments and the diary
    if (st && (((st.plan === "starter" || st.plan === "plus") && feats.no_badge !== true) || isDemo || isDiary) && !document.getElementById("jePowered")) { // the diary shows it on every plan (only the business sees it)
      // always bottom right, on every page
      var pw = document.createElement("a"); pw.id = "jePowered"; pw.href = "https://booked.je-design.co.uk/?ref=" + encodeURIComponent(location.hostname); pw.target = "_blank"; pw.rel = "noopener";
      pw.innerHTML = '<span class="jp-l">Powered by </span><b>JE<i>.</i><span class="jp-l"> Design</span></b>'; document.body.appendChild(pw);
      if (isDemo) document.body.classList.add("is-demo");
      // Phones: hide while typing so it never sits over a form box or the keyboard
      document.addEventListener("focusin", function (e) { if (e.target.matches && e.target.matches("input,textarea,select")) document.body.classList.add("typing"); });
      document.addEventListener("focusout", function () { document.body.classList.remove("typing"); });
      document.body.classList.add("has-badge");
    }
    // Not on Google until the website provider switches it on
    if (s.search_visible !== true && !document.querySelector('meta[name="robots"]')) { var mr = document.createElement("meta"); mr.name = "robots"; mr.content = "noindex, nofollow"; document.head.appendChild(mr); }
    each('a[href="about.html"]', function (a) { a.hidden = !on("page_about"); if (s.about_label && !a.hasAttribute("data-keep") && !a.closest(".bn-card")) a.textContent = s.about_label; });
    each(".foot", function (ft) {
      var old = ft.querySelector(".credit"); if (old) { if (old.previousSibling && old.previousSibling.nodeType === 3) ft.removeChild(old.previousSibling); ft.removeChild(old); }
      // "Website by JE Design" in every customer site's footer, linking back with ?ref=their-domain
      var ctext = s.credit_text || "Website by JE Design", curl = /^https?:\/\//.test(s.credit_url || "") ? s.credit_url : "https://booked.je-design.co.uk";
      if (/je-design\.co\.uk/.test(curl) && !/[?&]ref=/.test(curl)) curl += (curl.indexOf("?") < 0 ? "?" : "&") + "ref=" + encodeURIComponent(location.hostname);
      var el = document.createElement("a");
      el.className = "credit"; el.href = curl; el.target = "_blank"; el.rel = "noopener";
      // The usual credit is the "Powered by JE Desigd" button, on the right of the footer
      if (!s.credit_text || /JE (Design|Booked)/i.test(ctext)) { el.className = "credit credit-pill"; el.innerHTML = "Powered by <b>JE<i>.</i> Design</b>"; el.setAttribute("aria-label", "Powered by JE Design"); }
      else el.textContent = ctext;
      if (!ft.querySelector(".foot-l")) { var l = document.createElement("span"); l.className = "foot-l"; while (ft.firstChild) l.appendChild(ft.firstChild); ft.appendChild(l); }
      var tail = ft.querySelector(".foot-l").lastChild; while (tail && tail.nodeType === 3 && /^\s*·?\s*$/.test(tail.nodeValue)) { var pv = tail.previousSibling; tail.parentNode.removeChild(tail); tail = pv; }
      if (el.classList.contains("credit-pill")) { ft.classList.add("has-pill"); ft.appendChild(el);
        // Only one "Powered by" on screen: the corner badge fades out while the footer one is in view
        if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { document.body.classList.toggle("badge-hide", es[0].isIntersecting); }, { threshold: 0.1 }).observe(el); } else { ft.querySelector(".foot-l").appendChild(document.createTextNode(" · ")); ft.querySelector(".foot-l").appendChild(el); }
    });
    if (!on("app") && !pubNav) each('link[rel="manifest"]', function (l) { l.parentNode.removeChild(l); });
  }
  function whenReady(fn) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn); else fn(); }
  whenReady(function () { applyPage(cached); });
  BK.siteReady = !BK.sb ? Promise.resolve(cached) : Promise.all([
    BK.sb.from("site_config").select("*").eq("id", 1).single(),
    BK.sb.rpc("staff_public")
  ]).then(function (r) {
    var c = r[0] && r[0].data;
    if (!c) return cached; // not set up yet (14_platform.sql) – keep Lunell's defaults
    var team = r[1] && Array.isArray(r[1].data) ? r[1].data.length : 1;
    var site = { theme: c.theme, font: c.font, logo_url: c.logo_url, logo_dark_url: c.logo_dark_url, icon_url: c.icon_url, credit_text: c.credit_text, credit_url: c.credit_url,
      features: c.features, plan: c.plan, plan_name: (c.plans && c.plans[c.plan] && c.plans[c.plan].name) || "", lock_name: !!c.lock_name, search_visible: c.search_visible === true, max_staff: c.max_staff == null ? null : +c.max_staff, about_label: team > 1 ? "About us" : "About me" };
    BK.site = site;
    if (window.LBTheme) window.LBTheme.save(site);
    whenReady(function () { applyPage(site); });
    return site;
  }).catch(function () { return cached; });
})();

// Broken photos (deleted file, slow connection): never show the browser's broken-image icon.
// Small photos (staff faces) become their first initial; bigger ones become a soft blank tile.
document.addEventListener("error", function (e) {
  var im = e.target; if (!im || im.tagName !== "IMG" || im.dataset.fb) return; im.dataset.fb = "1";
  var w = im.getBoundingClientRect().width || im.width || 0;
  if (w && w <= 90) {
    var sib = im.nextElementSibling, near = im.closest("summary,button,a,li,div"), det = !im.closest("summary") && im.closest("details"), dn = det && det.querySelector("summary .ss-t"), st = sib && !/upload|change|remove/i.test(sib.textContent) ? sib.textContent : "", txt = (im.alt || (dn && dn.textContent) || st || (near && near.textContent) || "").trim();
    var s = document.createElement("span"); s.className = "img-fb-i"; s.textContent = (txt.charAt(0) || "•").toUpperCase();
    s.style.width = s.style.height = Math.round(w) + "px"; im.replaceWith(s);
  } else { im.removeAttribute("src"); im.classList.add("img-fb"); }
}, true);
