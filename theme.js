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
    for (var i = 0; i < metas.length; i++) { metas[i].removeAttribute("media"); metas[i].setAttribute("content", dark ? "#6a5249" : "#ead9cc"); }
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
