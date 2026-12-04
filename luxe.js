/* Lunell's own look ("luxe"): thin top bar, logo in the middle with the menu either side, and a mocha footer.
   On for everyone. ?luxe=0 on a page shows it without (for checking). */
(function () {
  var KEY = "lunell-luxe", root = document.documentElement, path = location.pathname;
  if (/\/admin(\.html)?$/.test(path)) return;
  var q = new URLSearchParams(location.search), on = false;
  try {
    if (q.get("luxe") === "0") localStorage.removeItem(KEY);
    else if (/\/preview(\.html)?$/.test(path) || q.get("luxe") === "1") localStorage.setItem(KEY, "1");
    on = localStorage.getItem(KEY) === "1" || /\/preview(\.html)?$/.test(path);
  } catch (e) { on = /\/preview(\.html)?$/.test(path); }
  window.LUXE_ALWAYS = true; // live for everyone since 4 Dec 2026
  if (q.get("luxe") !== "0") on = true;
  if (!on) return;
  root.classList.add("luxe");
  var f = document.createElement("link"); f.rel = "stylesheet";
  f.href = "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Pinyon+Script&family=Jost:wght@300;400;500&display=swap";
  document.head.appendChild(f);
  var home = /\/(preview|index)?(\.html)?$/.test(path) && (window.LUXE_HOME || /\/preview(\.html)?$/.test(path));
  var IG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5.5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none"/></svg>';
  var FB = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M13.4 21v-7.6h2.6l.4-3h-3V8.5c0-.9.3-1.5 1.5-1.5h1.6V4.3c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.7v3h2.6V21z"/></svg>';
  var ARR = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  window.LUXE = { ARR: ARR };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function igHandle(v) { return String(v || "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[\/?#].*$/, "").trim(); }
  function hm(m) { m = +m; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }
  var DAYN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  // Opening hours as short lines: "Monday – Saturday: 10:00 – 20:00"
  function hoursLines(h) {
    var order = [1, 2, 3, 4, 5, 6, 0], out = [], i = 0;
    var key = function (d) { var x = h && h[d]; return Array.isArray(x) && x.length === 2 ? hm(x[0]) + " – " + hm(x[1]) : ""; };
    while (i < 7) { var k = key(order[i]), j = i; while (j + 1 < 7 && key(order[j + 1]) === k) j++;
      if (k) out.push((i === j ? DAYN[order[i]] : DAYN[order[i]] + " – " + DAYN[order[j]]) + ": " + k); i = j + 1; }
    return out;
  }
  function build() {
    var h = document.querySelector("header.top"); if (!h || document.getElementById("lxTop")) return;
    var cur = (path.split("/").pop() || "index.html").replace(/^index\.html$/, window.LUXE_ALWAYS ? "index.html" : "preview.html");
    // Top bar
    var top = document.createElement("div"); top.id = "lxTop"; top.className = "lx-top";
    top.innerHTML = '<div class="lx-w"><a class="lx-login" href="my.html">' + (function () { try { return localStorage.getItem("bk-my") ? "My bookings" : "Log in"; } catch (e) { return "Log in"; } })() + '</a><span class="lx-words">Beauty<i>•</i>Confidence<i>•</i>Self care</span><span class="lx-soc" id="lxSoc"></span></div>';
    // Header: menu, logo in the middle, menu + Book online
    var hd = document.createElement("div"); hd.id = "lxHead"; hd.className = "lx-head";
    var HOME = window.LUXE_ALWAYS ? "index.html" : "preview.html";
    var L = [[HOME, "Home"], ["services.html", "Services"], ["gallery.html", "Gallery"]], R = [["about.html", "About me"], ["vouchers.html", "Vouchers & packages"], ["shop.html", "Shop"]];
    var link = function (x) { return '<a href="' + x[0] + '"' + (cur === x[0] ? ' aria-current="page"' : "") + (x[0] === "shop.html" ? " hidden" : "") + ">" + x[1] + "</a>"; };
    hd.innerHTML = '<nav class="lx-nav lx-l" aria-label="Pages">' + L.map(link).join("") + '</nav>'
      + '<a class="lx-logo" href="' + HOME + '" aria-label="Home"><img src="logo.png" alt="Lunell Beauty" width="900" height="795"></a>'
      + '<nav class="lx-nav lx-r" aria-label="More pages">' + R.map(link).join("") + '<a class="lx-book" href="book.html"' + (cur === "book.html" ? ' aria-current="page"' : "") + '>Book online</a></nav><a class="lx-book lx-book2" href="book.html">Book online</a>';
    h.parentNode.insertBefore(top, h); h.parentNode.insertBefore(hd, h);
    // Footer
    var ft = document.createElement("footer"); ft.id = "lxFoot"; ft.className = "lx-foot";
    ft.innerHTML = '<div class="lx-fw"><div class="lx-fc"><b>Follow us on socials</b><div class="lx-fsoc" id="lxFsoc"></div></div>'
      + '<div class="lx-fc"><a class="lx-fbook" href="book.html">Book now ' + ARR + '</a></div>'
      + '<div class="lx-fc"><b>Opening hours</b><div id="lxHours" class="lx-small"></div></div>'
      + '<div class="lx-fc"><b id="lxFName">LUNELL Beauty</b><div id="lxAddr" class="lx-small"></div></div></div>'
      + '<div class="lx-fl"><a href="booking-policies.html">Booking policies</a><span>|</span><a href="privacy.html">Privacy Policy</a><span>|</span><a href="vouchers.html">Gift vouchers</a><span>|</span><a href="admin.html">Owner login</a></div>';
    document.body.appendChild(ft);
    // While previewing, the phone bar's Home goes to the new home page too
    if (!window.LUXE_ALWAYS) setTimeout(function () { Array.prototype.forEach.call(document.querySelectorAll('#botNav a[href="index.html"]'), function (a) { a.href = "preview.html"; }); }, 600);
    // Fill in from the business settings
    var B = window.BK; if (!B || !B.sb) return;
    B.sb.from("settings").select("*").eq("id", 1).single().then(function (r) {
      var c = r && r.data; if (!c) return;
      var hdl = igHandle(c.instagram), fb = /^https:\/\//.test(c.facebook || "") ? c.facebook : "";
      var soc = (hdl ? '<a href="https://instagram.com/' + encodeURIComponent(hdl) + '" target="_blank" rel="noopener" aria-label="Instagram">' + IG + "</a>" : "") + (fb ? '<a href="' + esc(fb) + '" target="_blank" rel="noopener" aria-label="Facebook">' + FB + "</a>" : "");
      document.getElementById("lxSoc").innerHTML = soc;
      document.getElementById("lxFsoc").innerHTML = soc + (hdl ? '<span>@' + esc(hdl) + "</span>" : "");
      var hl = hoursLines(c.hours); document.getElementById("lxHours").innerHTML = hl.length ? hl.map(esc).join("<br>") : "See times when you book";
      document.getElementById("lxFName").textContent = c.business_name || "LUNELL Beauty";
      document.getElementById("lxAddr").innerHTML = esc(c.address || "").replace(/,\s*/g, ",<br>");
      if (c.shop_on && (!B.feat || B.feat("shop"))) { var s = hd.querySelector('a[href="shop.html"]'); if (s) s.hidden = false; }
      if (B.feat && !B.feat("vouchers")) Array.prototype.forEach.call(document.querySelectorAll('#lxHead a[href="vouchers.html"], #lxFoot a[href="vouchers.html"]'), function (a) { a.hidden = true; });
      if (B.feat && !B.feat("page_gallery")) { var g = hd.querySelector('a[href="gallery.html"]'); if (g) g.hidden = true; }
      document.dispatchEvent(new CustomEvent("luxe:settings", { detail: c }));
    });
  }
  window.LUXE.hoursLines = hoursLines;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
})();
