// JE Design demo mode: a pretend database that lives in the visitor's browser.
// Loaded instead of a real database on demo-*.je-design.co.uk. Everything resets on refresh.
window.BKDemo = (function () {
  var TODAY = new Date(); TODAY.setHours(12, 0, 0, 0);
  function iso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function addD(n) { var d = new Date(TODAY); d.setDate(d.getDate() + n); return iso(d); }
  function uid() { return "d" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
  function logo(name, ink, font) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="160" viewBox="0 0 640 160"><text x="320" y="104" text-anchor="middle" font-family="' + font + '" font-size="64" fill="' + ink + '">' + name.replace(/&/g, "&amp;") + "</text></svg>";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  var HOURS_STD = { "0": null, "1": [540, 1080], "2": [540, 1080], "3": [540, 1200], "4": [540, 1200], "5": [540, 1080], "6": [540, 960] };
  var BRANDS = {
    salon: {
      name: "Willow & Ash", tagline: "Hair & beauty in the heart of town", theme: { preset: "gold" }, font: "classic", ink: "#3b2a22", font2: "Playfair Display, Georgia, serif",
      about: "Willow & Ash is a relaxed, friendly salon for cuts, colour and beauty treatments. Our team of four has over thirty years of experience between them, and we'll always take time to talk through what you want before we start.",
      me: "I'm Hannah. I opened Willow & Ash after fifteen years working in city-centre salons, because I wanted somewhere calmer where every client gets proper time.\n\nI specialise in lived-in colour and cuts that grow out well.",
      intro: "Every appointment starts with a proper chat about what you want. Prices below are a guide – longer or thicker hair may cost a little more.",
      cats: [{ id: "cuts", name: "Cuts & styling" }, { id: "colour", name: "Colour" }, { id: "beauty", name: "Beauty" }],
      staff: [["Hannah", "Owner & senior stylist", null], ["Ffion", "Colour specialist", ["colour", "cuts"]], ["Leah", "Stylist", ["cuts"]], ["Grace", "Beauty therapist", ["beauty"]]],
      svcs: [["Cut & blow-dry", 60, 45, "cuts"], ["Restyle", 75, 55, "cuts"], ["Blow-dry", 45, 28, "cuts"], ["Full head colour", 120, 75, "colour", true], ["Half head highlights", 120, 85, "colour", true], ["Balayage", 180, 130, "colour", true], ["Toner & gloss", 45, 35, "colour"], ["Brow wax & tint", 30, 22, "beauty"], ["Gel manicure", 45, 28, "beauty"]],
      clients: ["Sarah Jones", "Amy Evans", "Cerys Lloyd", "Megan Hughes", "Lucy Price", "Rhian Davies", "Ella Thomas", "Bethan Morgan", "Chloe Williams", "Katie Roberts", "Jess Phillips", "Nia Griffiths"]
    },
    barber: {
      name: "Northgate Barbers", tagline: "Walk in sharp. Walk out sharper.", theme: { preset: "mono" }, font: "modern", ink: "#1c1f22", font2: "DM Serif Display, Georgia, serif",
      about: "A proper barbershop: skin fades, scissor cuts, hot-towel shaves and beard work. Book online and skip the wait, or pop in and take your chances.",
      me: "I'm Dan. I've been cutting hair for twelve years and opened Northgate so lads in town had a proper barbershop that runs on time.",
      intro: "Walk-ins welcome when there's a gap, but booking online guarantees your slot.",
      cats: [{ id: "hair", name: "Haircuts" }, { id: "beard", name: "Beard & shave" }, { id: "kids", name: "Kids" }],
      staff: [["Dan", "Owner · fades and scissor work", null], ["Kyle", "Barber · beards and shaves", null], ["Tom", "Barber", ["hair", "kids"]]],
      svcs: [["Skin fade", 40, 20, "hair"], ["Scissor cut", 40, 20, "hair"], ["Buzz cut", 20, 12, "hair"], ["Fade & beard trim", 50, 26, "beard"], ["Beard trim & line-up", 20, 10, "beard"], ["Hot towel shave", 40, 22, "beard"], ["Kids cut (under 12)", 30, 14, "kids"]],
      clients: ["Rhys Evans", "Owen Jenkins", "Callum Bennett", "Jac Morris", "Liam Harris", "Ryan Cooper", "Aled Powell", "Sam Turner", "Ben Edwards", "Josh Kelly", "Dylan Rees", "Matt Clarke"]
    },
    nails: {
      name: "Studio Nine", tagline: "Nails, lashes & brows", theme: { preset: "rose" }, font: "soft", ink: "#3a1825", font2: "Fraunces, Georgia, serif",
      about: "Studio Nine is a calm, appointment-only studio for nails, lashes and brows. Every set is done by hand, with products we'd use ourselves.",
      me: "I'm Mia. I trained as a nail technician in 2018 and set up Studio Nine as a quiet, appointment-only space.",
      intro: "All sets include cuticle care and a hand massage. Removals from other salons are an extra 15 minutes.",
      cats: [{ id: "nails", name: "Nails" }, { id: "lashes", name: "Lashes" }, { id: "brows", name: "Brows" }],
      staff: [["Mia", "Owner · nail tech", null], ["Seren", "Lash & brow artist", ["lashes", "brows"]]],
      svcs: [["Gel manicure", 45, 25, "nails"], ["BIAB overlay", 60, 35, "nails"], ["BIAB infill", 60, 32, "nails"], ["Acrylic full set", 90, 40, "nails", true], ["Nail art (per nail)", 5, 2, "nails"], ["Classic lash set", 90, 45, "lashes"], ["Russian volume set", 120, 60, "lashes"], ["Lash lift & tint", 50, 38, "lashes"], ["Brow lamination", 45, 35, "brows"], ["Brow wax & tint", 30, 18, "brows"]],
      clients: ["Sophie Morgan", "Holly Edwards", "Ellie Watkins", "Abbie James", "Lowri Pugh", "Hannah Ward", "Molly Baker", "Tia Lewis", "Erin Walsh", "Georgia Hall", "Zara Khan", "Freya Owen"]
    }
  };

  function seed(key) {
    var B = BRANDS[key] || BRANDS.salon, db = {};
    db.settings = [{ id: 1, business_name: B.name, tagline: B.tagline, phone: "01234 567890", address: "12 High Street", email: "hello@example.com", about: B.about, timezone: "Europe/London", slot_step: 15, booking_window_days: 28, min_notice_mins: 60, cancel_cutoff_hours: 24, reminder_hours: 24, review_texts: true, hours: HOURS_STD, instagram: "", facebook: "", instagram_feed: "", categories: B.cats, qualifications: [], about_photo: "", deposit_pct: 0,
      about_me: B.me, home_photo: "", services_intro: B.intro, seo_title: "", seo_description: "", seo_area: "", seo_keywords: "" }];
    db.staff_time_off = []; db.staff_requests = []; db.client_links = [];
    db.services = B.svcs.map(function (s, i) { return { id: "s" + i, name: s[0], mins: s[1], price: s[2], category: s[3], price_from: !!s[4], description: "", sort: i, active: true }; });
    db.staff = B.staff.map(function (p, i) {
      var ids = p[2] ? db.services.filter(function (s) { return p[2].indexOf(s.category) >= 0; }).map(function (s) { return s.id; }) : null;
      return { id: "p" + i, user_id: i === 0 ? "demo-user" : null, name: p[0], email: "", phone: "", role: i === 0 ? "owner" : "staff", see_all: i === 0, takes_bookings: true, service_ids: ids, bio: p[1], photo_url: "", active: true, sort: i, work_hours: null, breaks: [], outside_hours: false };
    });
    db.site_config = [{ id: 1, plan: "pro", plans: { pro: { name: "Pro" } }, features: {}, sms_cap: 0, theme: B.theme, font: B.font, logo_url: logo(B.name, B.ink, B.font2), logo_dark_url: logo(B.name, "#f4ece6", B.font2), lock_name: false, search_visible: false, credit_text: "Demo by JE Design", credit_url: "https://je-design.co.uk" }];
    // pretend bookings: last week to next week
    var bk = [], n = 0, rnd = 7;
    function r() { rnd = (rnd * 9301 + 49297) % 233280; return rnd / 233280; }
    for (var d = -7; d <= 10; d++) {
      var date = addD(d), dow = new Date(date + "T12:00:00").getDay(), h = HOURS_STD[dow]; if (!h) continue;
      db.staff.forEach(function (p) {
        var t = h[0] + Math.floor(r() * 3) * 30;
        while (t < h[1] - 60) {
          var options = db.services.filter(function (s) { return !p.service_ids || p.service_ids.indexOf(s.id) >= 0; }).filter(function (s) { return s.mins >= 20; });
          var s = options[Math.floor(r() * options.length)];
          if (t + s.mins > h[1]) break;
          if (r() < (d < 0 ? 0.72 : d < 3 ? 0.62 : 0.35)) {
            var who = B.clients[Math.floor(r() * B.clients.length)];
            bk.push({ id: "b" + (++n), service_id: s.id, service_name: s.name, mins: s.mins, price: s.price, date: date, start_min: t, end_min: t + s.mins, name: who, phone: "07700 900" + String(100 + (who.split("").reduce(function (a, ch) { return (a * 31 + ch.charCodeAt(0)) % 899; }, 7))).slice(-3), email: null, notes: null, status: d < 0 ? (r() < 0.08 ? "no_show" : "done") : (r() < 0.05 ? "cancelled" : "booked"), source: r() < 0.7 ? "online" : "admin", created_at: new Date(+TODAY - 5 * 864e5).toISOString(), cancelled_at: null, confirmation_sent_at: new Date().toISOString(), reminder_sent_at: null, review_token: "rv" + n, review_sent_at: null, staff_id: p.id, overlap_ok: false, cancel_token: "ct" + n });
          }
          t += s.mins + (r() < 0.5 ? 0 : 15);
        }
      });
    }
    db.bookings = bk;
    db.payments = bk.filter(function (b) { return b.status === "booked" && b.price >= 40; }).slice(0, 4).map(function (b, i) { return { id: "pay" + i, booking_id: b.id, amount: Math.round(b.price * 0.3), status: i ? "paid" : "pending", kind: "deposit", created_at: b.created_at, paid_at: i ? b.created_at : null, code: "c" + i }; });
    var comments = ["Absolutely love it, thank you!", "Best in town, always friendly.", "So happy with how it turned out.", "Booked online in seconds, brilliant service.", "Will definitely be back.", "Really took the time to listen."];
    db.reviews = bk.filter(function (b) { return b.status === "done"; }).slice(0, 9).map(function (b, i) { return { id: "r" + i, booking_id: b.id, staff_id: b.staff_id, rating: i % 4 === 3 ? 4 : 5, comment: comments[i % comments.length], client_name: b.name.split(" ")[0], service_name: b.service_name, hidden: false, created_at: new Date(+TODAY - i * 864e5).toISOString() }; });
    return db;
  }

  function client(key) {
    var db = seed(key), session = null;
    try { session = JSON.parse(sessionStorage.getItem("demo-session") || "null"); } catch (e) {}
    function ok(d) { return Promise.resolve({ data: d === undefined ? null : JSON.parse(JSON.stringify(d)), error: null }); }
    function err(m, status) { return Promise.resolve({ data: null, error: { message: m, context: { status: status || 400, json: function () { return Promise.resolve({ error: m }); } } } }); }
    function staffName(id) { var p = db.staff.filter(function (s) { return s.id === id; })[0]; return p ? p.name : ""; }

    function Q(t) { this.t = t; this.f = []; this.o = []; this.m = "GET"; this.one = false; this.ret = false; this.lim = 0; }
    Q.prototype.select = function () { if (this.m !== "GET") this.ret = true; return this; };
    Q.prototype.eq = function (c, v) { this.f.push(function (r) { return String(r[c]) === String(v); }); return this; };
    Q.prototype.ilike = function (c, p) { var re = new RegExp("^" + String(p).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*") + "$", "i"); this.f.push(function (r) { return re.test(r[c] || ""); }); return this; };
    Q.prototype["in"] = function (c, l) { var s = l.map(String); this.f.push(function (r) { return s.indexOf(String(r[c])) >= 0; }); return this; };
    Q.prototype.order = function (c) { this.o.push(c); return this; };
    Q.prototype.limit = function (n) { this.lim = n; return this; };
    Q.prototype.single = function () { this.one = true; return this; };
    Q.prototype.insert = function (row) { this.m = "POST"; this.body = row; return this; };
    Q.prototype.update = function (row) { this.m = "PATCH"; this.body = row; return this; };
    Q.prototype["delete"] = function () { this.m = "DELETE"; return this; };
    Q.prototype.run = function () {
      var T = db[this.t] = db[this.t] || [], f = this.f, match = function (r) { return f.every(function (fn) { return fn(r); }); };
      if (this.t === "site_config" && this.m !== "GET") return err("Locked in the demo", 403);
      if (this.m === "POST") { var rows = [].concat(this.body).map(function (r) { return Object.assign({ id: uid(), created_at: new Date().toISOString() }, r); }); rows.forEach(function (r) { T.push(r); }); return ok(this.ret ? rows : null); }
      if (this.m === "PATCH") { var hit = T.filter(match); var b = this.body; hit.forEach(function (r) { Object.assign(r, b); }); return ok(this.ret ? hit : null); }
      if (this.m === "DELETE") { db[this.t] = T.filter(function (r) { return !match(r); }); return ok(null); }
      var out = T.filter(match);
      this.o.slice().reverse().forEach(function (o) { var p = o.split("."), c = p[0], desc = p[1] === "desc"; out.sort(function (a, b) { var x = a[c], y = b[c]; return (x > y ? 1 : x < y ? -1 : 0) * (desc ? -1 : 1); }); });
      if (this.lim) out = out.slice(0, this.lim);
      if (this.one) return out.length ? ok(out[0]) : err("Not found", 406);
      return ok(out);
    };
    Q.prototype.then = function (a, b) { return this.run().then(a, b); };

    var RPC = {
      my_access: function () { if (!session) return []; var o = db.staff[0]; return [{ role: "owner", staff_id: o.id, name: o.name, see_all: true, photo_url: "" }]; },
      is_admin: function () { return !!session; },
      staff_names: function () { return db.staff; },
      staff_public: function () { return db.staff.filter(function (s) { return s.active && s.takes_bookings; }).map(function (s) { var rv = db.reviews.filter(function (r) { return r.staff_id === s.id; }); return { id: s.id, name: s.name, photo_url: s.photo_url, bio: s.bio, service_ids: s.service_ids, sort: s.sort, work_hours: s.work_hours, breaks: s.breaks, outside_hours: s.outside_hours, reviews: rv.length, rating: rv.length ? rv.reduce(function (a, r) { return a + r.rating; }, 0) / rv.length : null }; }); },
      busy_slots: function () { return db.bookings.filter(function (b) { return b.status === "booked"; }).map(function (b) { return { date: b.date, start_min: b.start_min, end_min: b.end_min, staff_id: b.staff_id }; }); },
      reviews_summary: function () { var v = db.reviews.filter(function (r) { return !r.hidden; }); return [{ reviews: v.length, rating: v.length ? v.reduce(function (a, r) { return a + r.rating; }, 0) / v.length : 0 }]; },
      reviews_public: function (a) { return db.reviews.filter(function (r) { return !r.hidden && r.comment; }).slice(0, (a && a.n) || 6).map(function (r) { return Object.assign({ staff_name: staffName(r.staff_id) }, r); }); },
      sms_this_month: function () { return 42; },
      my_calendar: function () { return [{ token: "demo", alert: 30, range: "upcoming", scope: "mine" }]; },
      set_my_calendar: function () { return true; }, reset_my_calendar: function () { return true; },
      booking_by_token: function (a) { var b = db.bookings.filter(function (x) { return x.cancel_token === a.t; })[0]; return b ? [{ service_name: b.service_name, date: b.date, start_min: b.start_min, end_min: b.end_min, status: b.status, starts_at: b.date + "T12:00:00Z", first_name: b.name.split(" ")[0] }] : []; },
      review_info: function () { return null; }, submit_review: function () { return true; }, payment_link: function () { return null; },
      site_feature: function () { return true; },
      set_staff_hours: function (a) { var p = db.staff.filter(function (x) { return x.id === a.p_staff; })[0]; if (p) { p.work_hours = a.p_hours; p.breaks = a.p_breaks || []; p.outside_hours = !!a.p_outside; } return !!p; },
      booking_calendar: function (a) { var b = db.bookings.filter(function (x) { return x.cancel_token === a.t; })[0], c = db.settings[0]; return b ? [{ service_name: b.service_name, date: b.date, start_min: b.start_min, end_min: b.end_min, status: b.status, staff_name: staffName(b.staff_id), business_name: c.business_name, address: c.address, phone: c.phone }] : []; }
    };
    function hm(m) { return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }
    var FN = {
      book: function (b) {
        var s = db.services.filter(function (x) { return x.id === b.service_id; })[0]; if (!s) return [400, { error: "Pick a service" }];
        var st = +b.start_min, en = st + (+s.mins), sid = b.staff_id && b.staff_id !== "any" ? b.staff_id : null;
        var can = db.staff.filter(function (p) { return p.takes_bookings && (!p.service_ids || p.service_ids.indexOf(s.id) >= 0); });
        var free = function (p) { return !db.bookings.some(function (x) { return x.status === "booked" && x.date === b.date && x.staff_id === p.id && x.start_min < en && x.end_min > st; }); };
        var who = sid ? can.filter(function (p) { return p.id === sid && free(p); })[0] : can.filter(free)[0];
        if (!who) return [409, { error: "Sorry, that time's just been taken. Pick another." }];
        var tok = uid();
        db.bookings.push({ id: uid(), service_id: s.id, service_name: s.name, mins: s.mins, price: s.price, date: b.date, start_min: st, end_min: en, name: b.name, phone: b.phone, email: b.email || null, notes: b.notes || null, status: "booked", source: "online", created_at: new Date().toISOString(), staff_id: who.id, overlap_ok: false, cancel_token: tok });
        return [200, { ok: true, texted: false, booking: { service: s.name, staff: who.name, time: hm(st), token: tok } }];
      },
      cancel: function (b) { var x = db.bookings.filter(function (y) { return y.id === b.id || (b.token && y.cancel_token === b.token); })[0]; if (x) { x.status = "cancelled"; x.cancelled_at = new Date().toISOString(); } return [200, { ok: true, texted: false }]; },
      "payment-request": function () { return [200, { ok: true, url: "#demo", texted: false }]; },
      "staff-admin": function () { return [400, { error: "Logins can't be changed in the demo" }]; },
      calendar: function () { return [200, {}]; }
    };
    return {
      from: function (t) { return new Q(t); },
      rpc: function (fn, a) { var f = RPC[fn]; return f ? ok(f(a || {})) : ok(null); },
      functions: { invoke: function (fn, o) { var f = FN[fn]; var res = f ? f((o && o.body) || {}) : [404, { error: "Not in the demo" }]; if (res[0] >= 400) return err(res[1].error, res[0]); return ok(res[1]); } },
      auth: {
        getSession: function () { return Promise.resolve({ data: { session: session } }); },
        signInWithPassword: function () { session = { access_token: "demo", user: { id: "demo-user", email: "owner@demo" }, expires_at: 9999999999 }; try { sessionStorage.setItem("demo-session", JSON.stringify(session)); } catch (e) {} return Promise.resolve({ data: { session: session }, error: null }); },
        signOut: function () { session = null; try { sessionStorage.removeItem("demo-session"); } catch (e) {} return Promise.resolve({ error: null }); },
        updateUser: function () { return Promise.resolve({ data: null, error: { message: "Passwords can't be changed in the demo" } }); }
      },
      storage: { upload: function () { return Promise.resolve({ data: null, error: { message: "Uploads are switched off in the demo" } }); }, publicUrl: function () { return ""; } }
    };
  }

  // Demo banner
  function banner() {
    if (document.getElementById("demoBar")) return;
    var b = document.createElement("div"); b.id = "demoBar";
    b.setAttribute("role", "note");
    b.style.cssText = "position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:center;padding:10px 16px;border-radius:14px;background:#07080c;color:#e8ecf6;font:500 13.5px/1.4 Inter,system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.3)";
    var admin = /admin\.html$/.test(location.pathname);
    b.innerHTML = '<span><b style="color:#7c8cff">Demo site</b> · pretend data, resets when you refresh</span>' +
      (admin ? "<span>Log in with any email and password</span>" : '<a href="admin.html" style="color:#7c8cff">See the owner\'s side →</a>') +
      '<a href="https://je-design.co.uk/call.html" style="color:#e8ecf6;text-decoration:underline">Get one for your business</a>';
    document.body.appendChild(b);
    document.body.style.paddingBottom = "70px";
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", banner); else banner();
  return { client: client };
})();
