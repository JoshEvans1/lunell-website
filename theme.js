/* Light / dark switch. Follows the device until someone taps the switch, then remembers the choice. */
(function () {
  var KEY = "lb-theme", root = document.documentElement;
  function saved() { try { var t = localStorage.getItem(KEY); return t === "dark" || t === "light" ? t : ""; } catch (e) { return ""; } }
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function current() { return saved() || (mq && mq.matches ? "dark" : "light"); }
  function apply() {
    var t = saved();
    if (t) root.setAttribute("data-theme", t); else root.removeAttribute("data-theme");
    var dark = current() === "dark";
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) { metas[i].removeAttribute("media"); var tc = window.LBThemeColors || { light: "#ead9cc", dark: "#6a5249" }; metas[i].setAttribute("content", dark ? tc.dark : tc.light); }
    var b = document.getElementById("themeToggle");
    if (b) { b.setAttribute("aria-pressed", dark ? "true" : "false"); b.title = dark ? "Switch to light mode" : "Switch to dark mode"; }
  }
  apply();
  if (mq) { var on = function () { if (!saved()) apply(); }; if (mq.addEventListener) mq.addEventListener("change", on); else if (mq.addListener) mq.addListener(on); }
  function addSwitch() {
    var bar = document.querySelector(".top .bar");
    if (!bar || document.getElementById("themeToggle")) return;
    var b = document.createElement("button");
    b.type = "button"; b.id = "themeToggle"; b.className = "themetg";
    b.innerHTML = '<span class="sr">Dark mode</span>' +
      '<span class="tg-track" aria-hidden="true">' +
      '<svg class="tg-sun" viewBox="0 0 24 24" width="14" height="14"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M5.3 18.7l1.5-1.5M17.2 6.8l1.5-1.5"/></g></svg>' +
      '<svg class="tg-moon" viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M20.3 14.6A8.5 8.5 0 0 1 9.4 3.7a8.5 8.5 0 1 0 10.9 10.9z"/></svg>' +
      '<span class="tg-knob"></span></span>';
    b.addEventListener("click", function () {
      var next = current() === "dark" ? "light" : "dark";
      try { localStorage.setItem(KEY, next); } catch (e) {}
      apply();
    });
    var so = document.getElementById("signOut");
    if (so && so.parentNode === bar) { var end = document.createElement("div"); end.className = "barend"; bar.insertBefore(end, so); end.appendChild(b); end.appendChild(so); }
    else bar.appendChild(b);
    apply();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addSwitch); else addSwitch();
})();

/* =====================================================================
   Site theme (colours, fonts, logo, credit) – set in the Developer tab.
   Applied straight away from the last saved copy, then refreshed by common.js.
   ===================================================================== */
(function () {
  "use strict";
  var KEY = "lb-site";
  // ---- colour helpers (no modern CSS needed, so older Safari works) ----
  function hex(h) { h = String(h || "").replace("#", ""); if (h.length === 3) h = h.replace(/./g, "$&$&"); var n = parseInt(h, 16); return isNaN(n) ? [0, 0, 0] : [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function toHex(c) { return "#" + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }).join(""); }
  function mix(a, b, t) { a = hex(a); b = hex(b); return toHex([0, 1, 2].map(function (i) { return a[i] + (b[i] - a[i]) * t; })); }
  function hsl(h, s, l) { s /= 100; l /= 100; var k = function (n) { return (n + h / 30) % 12; }, a = s * Math.min(l, 1 - l);
    var f = function (n) { return l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); }; return toHex([f(0) * 255, f(8) * 255, f(4) * 255]); }
  function hueOf(c) { c = hex(c).map(function (v) { return v / 255; }); var mx = Math.max.apply(0, c), mn = Math.min.apply(0, c), d = mx - mn, h = 0;
    if (!d) return 0; if (mx === c[0]) h = ((c[1] - c[2]) / d) % 6; else if (mx === c[1]) h = (c[2] - c[0]) / d + 2; else h = (c[0] - c[1]) / d + 4; h *= 60; return h < 0 ? h + 360 : h; }
  function satOf(c) { c = hex(c).map(function (v) { return v / 255; }); var mx = Math.max.apply(0, c), mn = Math.min.apply(0, c), l = (mx + mn) / 2; return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)) * 100; }

  // Builds a full light + dark palette from three colours
  function build(accent, bg, ink) {
    var h = hueOf(accent), s = Math.min(satOf(accent), 40), ds = Math.max(8, Math.min(s, 22));
    var L = { bg: bg, card: "#ffffff", panel: mix(bg, accent, .14), line: mix(bg, accent, .28), ink: ink, mute: mix(ink, bg, .42),
      accent: accent, "accent-ink": mix(ink, "#000000", .15), "accent-strong": mix(accent, ink, .18), deep: accent, focus: mix(accent, ink, .18),
      soft: mix("#ffffff", accent, .07), soft2: mix(bg, accent, .2), line2: mix(bg, accent, .45), "accent-hover": mix(accent, ink, .08),
      band: "linear-gradient(100deg," + mix(bg, accent, .25) + " 0%," + mix(bg, accent, .45) + " 55%," + mix(bg, accent, .62) + " 100%)" };
    var D = { bg: hsl(h, ds, 19), card: hsl(h, ds, 23), panel: hsl(h, ds, 26), line: hsl(h, ds, 33), ink: hsl(h, 35, 95), mute: hsl(h, 18, 76),
      accent: mix(accent, "#ffffff", .1), "accent-ink": hsl(h, 25, 16), "accent-strong": mix(accent, "#000000", .1), deep: mix(accent, "#ffffff", .15), focus: mix(accent, "#ffffff", .1),
      soft: hsl(h, ds, 24), soft2: hsl(h, ds + 4, 30), line2: hsl(h, ds, 40), "accent-hover": mix(accent, "#ffffff", .25),
      band: "linear-gradient(100deg," + hsl(h, ds + 4, 34) + " 0%," + hsl(h, ds + 4, 39) + " 55%," + hsl(h, ds + 4, 44) + " 100%)",
      sunk: hsl(h, ds, 17), foot: hsl(h, ds, 22), "str-a": hsl(h, ds, 22), "str-b": hsl(h, ds, 25), notebg: hsl(h, ds + 10, 30), svcon: hsl(h, ds + 4, 29) };
    return { light: L, dark: D };
  }
  // Ready-made themes (the first is Lunell's own, kept exactly as designed)
  var PRESETS = {
    nude: { t: "b", name: "Nude", sw: ["#ead9cc", "#d9bcaa", "#4a3a2f"], css: null },
    rose: { t: "b", name: "Rose", sw: ["#f3dfe2", "#d9a3ad", "#4d2f36"], make: ["#d9a3ad", "#fdf7f8", "#4d2f36"] },
    sage: { t: "b", name: "Sage", sw: ["#e1e8dc", "#a9bc9b", "#33402e"], make: ["#a9bc9b", "#f8faf6", "#33402e"] },
    lavender: { t: "p", name: "Lavender", sw: ["#e7e1f0", "#b7a6d3", "#3b3150"], make: ["#b7a6d3", "#faf8fd", "#3b3150"] },
    ocean: { t: "p", name: "Ocean", sw: ["#dde9ef", "#94bccd", "#26404c"], make: ["#94bccd", "#f6fafc", "#26404c"] },
    mono: { t: "b", name: "Monochrome", sw: ["#e8e8e8", "#bdbdbd", "#262626"], make: ["#bdbdbd", "#fafafa", "#262626"] },
    gold: { t: "p", name: "Champagne", sw: ["#f2e8d5", "#d4b77c", "#3f3424"], make: ["#d4b77c", "#fdfaf4", "#3f3424"] },
    silver: { t: "b", name: "Silver", sw: ["#e4e6e9", "#c7cbd1", "#22262b"], make: ["#c7cbd1", "#f7f8f9", "#22262b"] },
    slate: { t: "b", name: "Slate", sw: ["#d6dce3", "#a7b4c2", "#1f2a36"], make: ["#a7b4c2", "#f5f7f9", "#1f2a36"] },
    graphite: { t: "p", name: "Graphite", sw: ["#d1d4d6", "#9ea3a8", "#1b1d20"], make: ["#9ea3a8", "#f3f4f5", "#1b1d20"] },
    stone: { t: "p", name: "Stone", sw: ["#e6e2dc", "#c9c1b6", "#332d27"], make: ["#c9c1b6", "#faf8f5", "#332d27"] },
    sky: { t: "p", name: "Sky", sw: ["#d7e7f8", "#a9cdf0", "#1d3552"], make: ["#a9cdf0", "#f5f9fd", "#1d3552"] },
    mint: { t: "p", name: "Mint", sw: ["#d6ece3", "#a8d5c3", "#1f3b31"], make: ["#a8d5c3", "#f5fbf8", "#1f3b31"] },
    olive: { t: "p", name: "Olive", sw: ["#e2e4cb", "#bfc28e", "#363720"], make: ["#bfc28e", "#fafaf3", "#363720"] },
    peach: { t: "p", name: "Peach", sw: ["#f9ded3", "#f2b8a0", "#4a2a1e"], make: ["#f2b8a0", "#fef8f5", "#4a2a1e"] },
    terracotta: { t: "p", name: "Terracotta", sw: ["#ecd2c6", "#d39b80", "#3e2419"], make: ["#d39b80", "#fcf7f4", "#3e2419"] },
    berry: { t: "p", name: "Berry", sw: ["#edd4e4", "#d6a1c4", "#43233a"], make: ["#d6a1c4", "#fcf6fa", "#43233a"] },
    // Premium (Studio plan)
    noir: { t: "x", name: "Noir & Gold", sw: ["#e9e4da", "#c8a96a", "#141414"], make: ["#c8a96a", "#f8f6f1", "#141414"] },
    rosegold: { t: "x", name: "Rose Gold", sw: ["#f4e1dc", "#d4a59a", "#3d2622"], make: ["#d4a59a", "#fdf7f5", "#3d2622"] },
    emerald: { t: "x", name: "Emerald", sw: ["#d5e6dd", "#5fa883", "#12291f"], make: ["#5fa883", "#f6faf8", "#12291f"] },
    midnight: { t: "x", name: "Midnight", sw: ["#d9dde8", "#7d8bb0", "#141b33"], make: ["#7d8bb0", "#f5f6fa", "#141b33"] }
  };
  // Which colour schemes each plan can use: Solo the core six, Team all standard ones, Studio the premium ones too
  function allowed(plan) { var lvl = plan === "pro" ? 3 : plan === "plus" ? 2 : 1, rank = { b: 1, p: 2, x: 3 }; return Object.keys(PRESETS).filter(function (k) { return (rank[PRESETS[k].t] || 1) <= lvl; }); }
  var FONTS = {
    elegant: { name: "Elegant (Cormorant + Jost)", head: '"Cormorant Garamond",Georgia,serif', body: '"Jost",system-ui,sans-serif', url: "" },
    classic: { name: "Classic (Playfair + Lato)", head: '"Playfair Display",Georgia,serif', body: '"Lato",system-ui,sans-serif', url: "family=Playfair+Display:wght@400;500&family=Lato:wght@400;700" },
    modern: { name: "Modern (DM Serif + Inter)", head: '"DM Serif Display",Georgia,serif', body: '"Inter",system-ui,sans-serif', url: "family=DM+Serif+Display&family=Inter:wght@400;500;600" },
    soft: { name: "Soft (Fraunces + Nunito)", head: '"Fraunces",Georgia,serif', body: '"Nunito",system-ui,sans-serif', url: "family=Fraunces:wght@400;500&family=Nunito:wght@400;600;700" },
    clean: { name: "Clean (Jost only)", head: '"Jost",system-ui,sans-serif', body: '"Jost",system-ui,sans-serif', url: "" }
  };
  function palette(t) {
    t = t || {};
    if (t.preset === "custom" && t.accent) return build(t.accent, t.bg || "#fbf9f7", t.ink || "#3a3330");
    var p = PRESETS[t.preset] || PRESETS.nude;
    return p.make ? build(p.make[0], p.make[1], p.make[2]) : null; // null = Lunell's built-in nude
  }
  function vars(o) { var out = []; for (var k in o) out.push("--" + k + ":" + o[k]); return out.join(";"); }
  function apply(site) {
    site = site || {};
    var css = "", pal = palette(site.theme), f = FONTS[site.font] || FONTS.elegant;
    if (pal) css += "html:root{" + vars(pal.light) + "}@media screen and (prefers-color-scheme: dark){html:not([data-theme=light]):root{" + vars(pal.dark) + "}}@media screen{html[data-theme=dark]:root{" + vars(pal.dark) + "}}";
    css += "html:root{--f-head:" + f.head + ";--f-body:" + f.body + "}";
    var st = document.getElementById("lb-site-css");
    if (!st) { st = document.createElement("style"); st.id = "lb-site-css"; (document.head || document.documentElement).appendChild(st); }
    st.textContent = css;
    var fl = document.getElementById("lb-site-font");
    if (f.url) { if (!fl) { fl = document.createElement("link"); fl.id = "lb-site-font"; fl.rel = "stylesheet"; (document.head || document.documentElement).appendChild(fl); } fl.href = "https://fonts.googleapis.com/css2?" + f.url + "&display=swap"; }
    else if (fl) fl.parentNode.removeChild(fl);
    // Theme colour for the phone's status bar
    var light = pal ? pal.light.soft2 : "#ead9cc", dark = pal ? pal.dark.panel : "#6a5249";
    window.LBThemeColors = { light: light, dark: dark };
    var t = document.documentElement.getAttribute("data-theme");
    var isDark = t ? t === "dark" : !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) { metas[i].removeAttribute("media"); metas[i].setAttribute("content", isDark ? dark : light); }
  }
  function cached() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  window.LBTheme = { PRESETS: PRESETS, allowed: allowed, FONTS: FONTS, build: build, palette: palette, apply: apply,
    save: function (site) { try { localStorage.setItem(KEY, JSON.stringify(site)); } catch (e) {} apply(site); },
    cached: cached };
  var c = cached(); if (c) apply(c);
})();
