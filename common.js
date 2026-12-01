// Shared helpers for every page
window.BK = (() => {
  const C = window.BOOKING_CONFIG || {};
  const configured = C.SUPABASE_URL && !/YOUR-PROJECT-REF/.test(C.SUPABASE_URL) && C.SUPABASE_ANON_KEY && !/PASTE-YOUR/.test(C.SUPABASE_ANON_KEY);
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
      if (this.method !== "GET") extra.Prefer = this.ret ? "return=representation" : "return=minimal";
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
        publicUrl: function (bucket, path) { return URL + "/storage/v1/object/public/" + bucket + "/" + path; },
      },
    };
  }
  const sb = configured ? makeClient(C.SUPABASE_URL.replace(/\/+$/, ""), C.SUPABASE_ANON_KEY) : null;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = (n) => String(n).padStart(2, "0");
  const hm = (m) => { m = Number(m) || 0; return pad(Math.floor(m / 60)) + ":" + pad(m % 60); };
  const toMin = (s) => { const [a, b] = String(s || "0:0").split(":"); return (+a || 0) * 60 + (+b || 0); };
  const money = (p) => { p = +p || 0; return "£" + (Number.isInteger(p) ? p : p.toFixed(2)); };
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
  function header(cfg) {
    const n = $("#bizName"); if (n) n.textContent = cfg.business_name || "Book an appointment";
    const t = $("#bizTag"); if (t) t.textContent = String(cfg.tagline || "").split("·").map((x) => x.trim().replace(/ /g, "\u00a0")).filter(Boolean).join("\u00a0· ");
    const c = $("#bizContact"); if (c) c.textContent = [cfg.address, cfg.phone].filter(Boolean).join("\u00a0· ");
  }
  function notConfigured() {
    const n = $("#note");
    if (n) { n.textContent = "This site isn't connected to its database yet – fill in config.js (README step 3)."; n.hidden = false; }
  }
  // Service sections – editable in admin (settings.categories), with sensible defaults
  const DEFAULT_CATS = [{ id: "hair", name: "Hair" }, { id: "brows", name: "Brows" }, { id: "lashes", name: "Lashes" }, { id: "tan", name: "Spray tans" }];
  const cats = (cfg) => { const c = cfg && cfg.categories; return Array.isArray(c) && c.length ? c.filter((x) => x && x.id) : DEFAULT_CATS.slice(); };
  return { sb, configured, cats, DEFAULT_CATS, $, $$, esc, pad, hm, toMin, money, price, dur, DAYS, FULL, MON, dow, addDays, daysBetween, longDate, shortDate, localNow, ukPhone, hoursFor, call, header, notConfigured };
})();

// ---- Per-customer settings from the Developer tab: theme, logo, switched-off pages, footer credit ----
(function () {
  var BK = window.BK; if (!BK) return;
  var cached = window.LBTheme ? window.LBTheme.cached() : null;
  BK.site = cached;
  BK.feat = function (k) { var f = BK.site && BK.site.features; return !f || f[k] !== false; };
  function each(sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); }
  function applyPage(s) {
    if (!s) return;
    var f = s.features || {}, on = function (k) { return f[k] !== false; };
    // A page that's switched off sends visitors to the home page
    var need = document.body && document.body.getAttribute("data-feature");
    if (need && !on(need)) { location.replace("index.html"); return; }
    // Logos
    if (s.logo_url) {
      each('img.lg-l[src^="logo"]', function (i) { i.src = s.logo_url; });
      each('img.lg-d[src^="logo"]', function (i) { i.src = s.logo_dark_url || s.logo_url; });
      each('.aph-empty img.lg-l', function (i) { i.src = s.logo_url; });
      each('.aph-empty img.lg-d', function (i) { i.src = s.logo_dark_url || s.logo_url; });
    }
    // Menus and footers
    each('a[href="gallery.html"]', function (a) { if (!a.closest(".tab-book")) a.hidden = !on("page_gallery"); });
    each('a[href="about.html"]', function (a) { a.hidden = !on("page_about"); if (s.about_label && !a.hasAttribute("data-keep")) a.textContent = s.about_label; });
    each(".foot", function (ft) {
      var old = ft.querySelector(".credit"); if (old) { if (old.previousSibling && old.previousSibling.nodeType === 3) ft.removeChild(old.previousSibling); ft.removeChild(old); }
      if (!s.credit_text) return;
      var el = /^https?:\/\//.test(s.credit_url || "") ? document.createElement("a") : document.createElement("span");
      el.className = "credit"; el.textContent = s.credit_text;
      if (el.tagName === "A") { el.href = s.credit_url; el.target = "_blank"; el.rel = "noopener"; }
      ft.appendChild(document.createTextNode(" · ")); ft.appendChild(el);
    });
    if (!on("app")) each('link[rel="manifest"]', function (l) { l.parentNode.removeChild(l); });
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
    var site = { theme: c.theme, font: c.font, logo_url: c.logo_url, logo_dark_url: c.logo_dark_url, credit_text: c.credit_text, credit_url: c.credit_url,
      features: c.features, plan: c.plan, plan_name: (c.plans && c.plans[c.plan] && c.plans[c.plan].name) || "", lock_name: !!c.lock_name, about_label: team > 1 ? "About us" : "About me" };
    BK.site = site;
    if (window.LBTheme) window.LBTheme.save(site);
    whenReady(function () { applyPage(site); });
    return site;
  }).catch(function () { return cached; });
})();
