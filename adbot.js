// Diary on phones: app-style bar at the bottom (Diary · Clients · Money · Sell · More).
// Groups with sub-pages open a sheet from the bottom; the top header slims down to the business name.
// Built from the real #tabs menu, so permissions and the current page always match it.
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var I = {
    diary: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    clients: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.8c1.9.7 3.1 2.4 3.5 5.2"/>',
    money: '<path d="M16.5 6.5A4 4 0 0 0 9 8.5v3.5c0 3-1 5-3 6.5h12"/><path d="M6 12.5h8"/>',
    sell: '<path d="M4 9h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9Z"/><path d="M8 9V7a4 4 0 0 1 8 0v2"/>',
    setup: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    more: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/>',
    web: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z"/>',
    out: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4"/>',
    chev: '<path d="M9 6l6 6-6 6"/>'
  };
  var ico = function (n, s) { return '<svg class="ico" viewBox="0 0 24 24" width="' + (s || 22) + '" height="' + (s || 22) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[n] + "</svg>"; };
  var esc = function (t) { return String(t || "").replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };

  function init() {
    var tabs = $("#tabs"); if (!tabs || $("#adBot")) return;
    var bar = document.createElement("nav"); bar.id = "adBot"; bar.className = "botnav adbot"; bar.setAttribute("aria-label", "Diary menu");
    var sheet = document.createElement("div"); sheet.className = "bn-sheet adsheet"; sheet.hidden = true;
    sheet.innerHTML = '<div class="bn-card" role="dialog" aria-modal="true"><span class="bn-grab" aria-hidden="true"></span><div class="ads-h"></div><div class="ads-l"></div></div>';
    document.body.appendChild(bar); document.body.appendChild(sheet);
    var openKey = null;

    var groups = function () { return { clients: $('.tgrp[data-g="clients"]', tabs), money: $('.tgrp[data-g="money"]', tabs), sell: $('.tgrp[data-g="sell"]', tabs), setup: $('.tgrp[data-g="setup"]', tabs) }; };
    var links = function (g) { return g && !g.hidden ? $$("a[data-v]", g).filter(function (a) { return !a.hidden; }) : []; };
    var curA = function () { return $("#tabs a[aria-current]"); };

    function build() {
      var G = groups(), c = curA(), items = [['diary', 'Diary']];
      ["clients", "money", "sell"].forEach(function (k) { if (links(G[k]).length) items.push([k, k.charAt(0).toUpperCase() + k.slice(1)]); });
      items.push(["more", "More"]);
      var active = !c || c.dataset.v === "diary" && !c.dataset.x ? "diary" : "more";
      ["clients", "money", "sell"].forEach(function (k) { if (c && G[k] && G[k].contains(c)) active = k; });
      if (c && c.dataset.v === "diary" && c.dataset.x) active = "more";
      bar.style.setProperty("--n", items.length);
      bar.innerHTML = items.map(function (it) { return '<button type="button" data-ab="' + it[0] + '"' + (active === it[0] ? ' aria-current="page"' : "") + ">" + ico(it[0]) + "<span>" + it[1] + "</span></button>"; }).join("");
    }

    function row(a) { var b = $("b", a), sm = $("small", a); return '<button type="button" class="ads-r" data-go="' + esc(a.getAttribute("href")) + '"' + (a.getAttribute("aria-current") ? ' aria-current="page"' : "") + '><span class="ads-t"><b>' + esc(b ? b.textContent : a.textContent) + "</b>" + (sm ? "<small>" + esc(sm.textContent) + "</small>" : "") + "</span>" + ico("chev", 18) + "</button>"; }
    function plain(key, icon, label, extra) { return '<button type="button" class="ads-r ads-p" data-act="' + key + '">' + ico(icon, 20) + '<span class="ads-t"><b>' + label + "</b>" + (extra ? "<small>" + extra + "</small>" : "") + "</span></button>"; }

    function show(k) {
      var G = groups(), head = $(".ads-h", sheet), list = $(".ads-l", sheet), html = "";
      if (k === "more") {
        var su = links(G.setup), me = $("#meTab");
        head.textContent = "More";
        if (su.length) html += '<div class="ads-sec">Setup</div>' + su.map(row).join("");
        html += '<div class="ads-sec">You</div>';
        if (me && !me.hidden) html += plain("me", "user", "My account", "Your login, password and details");
        html += plain("web", "web", "View website", "Opens your booking site");
        if ($("#themeToggle")) html += plain("theme", "moon", document.documentElement.getAttribute("data-theme") === "dark" ? "Light mode" : "Dark mode");
        if ($("#signOut") && !$("#signOut").hidden) html += plain("out", "out", "Sign out");
      } else {
        head.textContent = k.charAt(0).toUpperCase() + k.slice(1);
        html = links(G[k]).map(row).join("");
      }
      list.innerHTML = html; $(".bn-card", sheet).setAttribute("aria-label", head.textContent);
      openKey = k; sheet.hidden = false; document.body.classList.add("ads-open");
      requestAnimationFrame(function () { sheet.classList.add("on"); });
    }
    function hide() { if (sheet.hidden) return; openKey = null; sheet.classList.remove("on"); document.body.classList.remove("ads-open"); setTimeout(function () { if (!openKey) sheet.hidden = true; }, 200); }
    function go(href) { var a = $$("#tabs a[data-v]").filter(function (x) { return x.getAttribute("href") === href; })[0]; hide(); if (location.hash === href) { window.scrollTo({ top: 0, behavior: "smooth" }); return; } if (a) a.click(); else location.hash = href; window.scrollTo(0, 0); }

    bar.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-ab]"); if (!b) return;
      var k = b.dataset.ab;
      if (k === "diary") { hide(); go("#diary"); return; }
      if (openKey === k) { hide(); return; }
      var l = k === "more" ? [1, 1] : links(groups()[k]);
      if (l.length === 1) { go(l[0].getAttribute("href")); return; }
      show(k);
    });
    sheet.addEventListener("click", function (e) {
      var t = e.target;
      if (t === sheet || (t.closest && t.closest(".bn-grab"))) { hide(); return; }
      var r = t.closest && t.closest(".ads-r"); if (!r) return;
      if (r.dataset.go) { go(r.dataset.go); return; }
      var a = r.dataset.act; hide();
      if (a === "me") go("#account");
      else if (a === "web") window.open("index.html", "_blank", "noopener");
      else if (a === "theme") { var tt = $("#themeToggle"); if (tt) { var bs = $$("button", tt); (bs.length > 1 ? bs.filter(function (x) { return x.getAttribute("aria-pressed") !== "true"; })[0] || bs[0] : tt).click(); } }
      else if (a === "out") { var so = $("#signOut"); if (so) so.click(); }
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") hide(); });
    window.addEventListener("hashchange", function () { hide(); });

    function sync() { var on = !tabs.hidden; document.body.classList.toggle("has-adbot", on); document.body.classList.toggle("has-botnav", on); bar.hidden = !on; if (!on) hide(); if (on) build(); }
    new MutationObserver(function () { sync(); }).observe(tabs, { attributes: true, subtree: true, attributeFilter: ["hidden", "aria-current"] });
    sync();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
