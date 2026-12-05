// Admin: Refer a friend, photos from bookings, the shop (products to collect) and Owner insights.
// Needs 24_grow.sql. Before that's run, everything here quietly stays out of the way.
(function () {
"use strict";
const A = window.LBA, BK = window.BK;
if (!A || !BK) return;
const S = A.S, sb = A.sb, esc = A.esc, money = A.money, can = A.can;
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
const feat = k => !BK.feat || BK.feat(k);
const G = { refs: [], photos: {}, orders: {}, useRef: false, prods: null };
const ready = () => !!(S.cfg && 'refer_on' in S.cfg);
const r2 = n => Math.round(n * 100) / 100;
const img = u => !u ? '' : /^https?:|^data:/.test(u) ? u : 'https://images.unsplash.com/photo-' + u + '?w=400&q=60&auto=format&fit=crop';
const toast = t => { let n = $('#xToast'); if (!n) { n = document.createElement('div'); n.id = 'xToast'; n.className = 'xtoast'; n.setAttribute('role', 'status'); document.body.appendChild(n); } n.textContent = t; n.classList.add('on'); clearTimeout(G.tt); G.tt = setTimeout(() => n.classList.remove('on'), 2600); };
const errMsg = e => (e && (e.message || e.code)) || 'Something went wrong';
const first = n => String(n || '').split(' ')[0];

// ================= Diary: referrals, booking photos, products to collect =================
async function loadFor(rows) {
  G.refs = []; G.photos = {}; G.orders = {};
  if (!ready() || !rows || !rows.length) return;
  const keys = rows.map(b => b.client_key).filter(Boolean).filter((k, i, a) => a.indexOf(k) === i), ids = rows.map(b => b.id);
  const jobs = [];
  if (feat('refer')) for (let i = 0; i < keys.length; i += 60) { const part = keys.slice(i, i + 60); jobs.push(sb.from('referrals').select('*').in('friend_key', part).then(r => r.data || []), sb.from('referrals').select('*').in('referrer_key', part).then(r => r.data || [])); }
  const ph = feat('photos') ? sb.from('client_photos').select('*').in('booking_id', ids).then(r => r.data || []) : Promise.resolve([]);
  const od = feat('shop') && keys.length ? sb.from('product_orders').select('*').in('client_key', keys).eq('status', 'paid').then(r => r.data || []) : Promise.resolve([]);
  const [refLists, photos, orders] = await Promise.all([Promise.all(jobs), ph, od]);
  const seen = {}; [].concat.apply([], refLists).forEach(r => { if (!seen[r.id] && r.status !== 'cancelled') { seen[r.id] = 1; G.refs.push(r); } });
  photos.forEach(p => { (G.photos[p.booking_id] = G.photos[p.booking_id] || []).push(p); });
  orders.forEach(o => { (G.orders[o.client_key] = G.orders[o.client_key] || []).push(o); });
}
// Money off for this booking: the friend's first visit, and any rewards the referrer has earned
function refsFor(b) {
  if (!b || !b.client_key || !S.cfg.refer_on) return { friend: null, earned: [] };
  const friend = G.refs.filter(r => r.friend_key === b.client_key && (!r.friend_used_on || r.friend_used_on === b.id))[0] || null;
  const earned = G.refs.filter(r => r.referrer_key === b.client_key && r.status === 'earned' && (!r.referrer_used_on || r.referrer_used_on === b.id));
  return { friend, earned };
}
function badge(b) {
  if (!ready() || b.status === 'cancelled') return '';
  const out = [], R = refsFor(b), n = (G.photos[b.id] || []).length, o = G.orders[b.client_key] || [];
  if (R.friend && !R.friend.friend_used_on) out.push(`<span class="xb xb-ok">${BK.icon('gift', 14)} ${esc(money(+R.friend.amount))} off · friend of ${esc(first(R.friend.referrer_name))}</span>`);
  const ready$ = R.earned.filter(r => !r.referrer_used_on);
  if (ready$.length) out.push(`<span class="xb xb-ok">${BK.icon('gift', 14)} ${esc(money(ready$.reduce((t, r) => t + (+r.amount || 0), 0)))} referral reward</span>`);
  if (n) out.push(`<span class="xb">${BK.icon('camera', 14)} ${n} photo${n === 1 ? '' : 's'}</span>`);
  if (o.length && firstOfDay(b)) out.push(`<span class="xb xb-warn">${BK.icon('bag', 14)} Products to collect</span>`);
  return out.length ? `<div class="xbs">${out.join('')}</div>` : '';
}
const firstOfDay = b => { const f = (S.day || []).filter(x => x.client_key === b.client_key && x.status !== 'cancelled').sort((x, y) => x.start_min - y.start_min)[0]; return !f || f.id === b.id; };
function detail(b) {
  if (!ready()) return '';
  const parts = [], ph = G.photos[b.id] || [], o = firstOfDay(b) ? G.orders[b.client_key] || [] : [];
  if (ph.length) parts.push(`<div class="gp-box"><p class="xnote"><b>Photos from their booking:</b> ${ph.length}${ph[0].caption && ph[0].caption !== 'From their booking' ? ' · ' + esc(ph[0].caption) : ''}</p><div class="gp-ph" data-gph="${esc(b.id)}"><button type="button" class="ab ab-ns" data-gphload="${esc(b.id)}">${BK.icon('camera', 16)} Show photos</button></div></div>`);
  if (o.length) parts.push(`<div class="gp-box"><p class="xnote"><b>Paid online, to collect:</b></p>${o.map(x => `<div class="gp-ord"><span>${(x.items || []).map(i => `${i.qty > 1 ? i.qty + ' × ' : ''}${esc(i.name)}`).join(', ')} <span class="small">· ${esc(money(+x.total))} paid</span></span><button type="button" class="ab ab-pay" data-gcollect="${esc(x.id)}">Mark collected</button></div>`).join('')}</div>`);
  return parts.length ? `<div class="xdet">${parts.join('')}</div>` : '';
}
async function showPhotos(id) {
  const box = $(`[data-gph="${id}"]`); if (!box) return;
  box.innerHTML = '<p class="small">Loading…</p>';
  const list = G.photos[id] || [];
  const urls = await Promise.all(list.map(p => /^https?:|^data:/.test(p.path) ? p.path : sb.storage.sign('client-photos', p.path, 3600)));
  box.innerHTML = list.map((p, i) => urls[i] ? `<a href="${esc(urls[i])}" target="_blank" rel="noopener" class="gp-a"><img src="${esc(urls[i])}" alt="Photo from ${esc('the client')}" loading="lazy"></a>` : '<span class="small">Couldn’t load</span>').join('');
}

// ================= Take payment: refer-a-friend money off =================
function payOff(b) { if (!G.useRef) return 0; const R = refsFor(b); return r2((R.friend && !R.friend.friend_used_on ? +R.friend.amount : 0) + R.earned.filter(r => !r.referrer_used_on).reduce((t, r) => t + (+r.amount || 0), 0)); }
function payLine(b) {
  if (!ready() || !feat('refer')) return '';
  const R = refsFor(b), fr = R.friend && !R.friend.friend_used_on ? R.friend : null, ea = R.earned.filter(r => !r.referrer_used_on);
  const usedHere = (R.friend && R.friend.friend_used_on === b.id) || R.earned.some(r => r.referrer_used_on === b.id);
  if (!fr && !ea.length) return usedHere ? '<div class="tp-loy">🎁 Refer-a-friend money off used on this visit.</div>' : '';
  const amt = r2((fr ? +fr.amount : 0) + ea.reduce((t, r) => t + (+r.amount || 0), 0));
  const why = [fr ? `first visit, referred by ${esc(first(fr.referrer_name))}` : '', ea.length ? `${ea.length === 1 ? esc(first(ea[0].friend_name)) + ' came in' : ea.length + ' friends came in'} from their link` : ''].filter(Boolean).join(' · ');
  return `<label class="tp-loy on"><input type="checkbox" id="tpRef"${G.useRef ? ' checked' : ''}> <span>🎁 <b>Refer a friend</b>: take ${esc(money(amt))} off today <small>(${why})</small></span></label>`;
}
async function payUse(b) {
  if (!G.useRef) return;
  const R = refsFor(b), jobs = [];
  if (R.friend && !R.friend.friend_used_on) { jobs.push(sb.from('referrals').update({ friend_used_on: b.id }).eq('id', R.friend.id)); R.friend.friend_used_on = b.id; }
  R.earned.filter(r => !r.referrer_used_on).forEach(r => { jobs.push(sb.from('referrals').update({ referrer_used_on: b.id }).eq('id', r.id)); r.referrer_used_on = b.id; });
  await Promise.all(jobs); G.useRef = false;
}

// ================= Settings: Refer a friend and the shop =================
function settings(sec) {
  if (!ready()) return '';
  const c = S.cfg, out = [];
  if ('reply_email' in c) {
    const dom = location.hostname.replace(/^www\./, ''), demo = !!(window.BOOKING_CONFIG || {}).DEMO, ok = !!c.reply_email && !/@example\.(com|org|net)$/i.test(c.reply_email);
    out.push(sec('mail', '✉', 'Emails', ok ? 'On · replies go to ' + c.reply_email : 'Off · add your email to switch them on', `
    ${ok ? '' : '<p class="xwarn" style="margin:0 0 10px"><b>Emails are off.</b> Confirmations, reminders and receipts aren’t sent until you add the email you’d like replies to go to.</p>'}
    <p class="small" style="margin:0 0 10px">Emails are sent from your own address, like <b>bookings@${esc(demo ? 'yourbusiness.co.uk' : dom)}</b> (JE Design sets this up with your domain). When a client replies, it goes straight to the email below.</p>
    <label><span>Your email for replies <span class="opt">required to send emails</span></span><input data-cfg="reply_email" data-txt type="email" maxlength="120" value="${esc(c.reply_email || '')}" placeholder="you@yourbusiness.co.uk" pattern="^(?!.*@example\\.(com|org|net)$).+@.+\\..+$" title="Use your real email address"></label>`));
  }
  if (feat('refer')) out.push(sec('refer', '🎁', 'Refer a friend', c.refer_on ? `${money(+c.refer_amount)} off for them and their friend` : 'Off · clients bring their friends', `
    <label class="dv-tg"><input type="checkbox" data-cfg="refer_on"${c.refer_on ? ' checked' : ''}><span class="dv-sw" aria-hidden="true"></span> Give clients a link to share with friends</label>
    <label style="max-width:220px;margin-top:10px">Money off for each of them<span class="tp-in"><span>£</span><input data-cfg="refer_amount" data-num type="number" min="1" max="100" step="1" value="${esc(+c.refer_amount || 5)}"></span></label>
    <div class="lc-prev"><b>How it works</b><ol class="gp-how"><li>Clients find their own link in <b>My bookings</b> (and after they book) and send it to friends.</li><li>The friend gets <b>${esc(money(+c.refer_amount || 5))} off</b> their first visit. It shows in the diary and in Take payment.</li><li>When the friend’s visit is marked <b>done</b>, the client who sent the link gets <b>${esc(money(+c.refer_amount || 5))} off</b> their next visit too.</li></ol></div>`));
  if (feat('shop')) out.push(sec('shop', '🛍', 'Shop', c.shop_on ? 'On your website · clients pay online and collect' : 'Off · sell aftercare and products online', `
    <label class="dv-tg"><input type="checkbox" data-cfg="shop_on"${c.shop_on ? ' checked' : ''}><span class="dv-sw" aria-hidden="true"></span> Show a Shop page on my website</label>
    <label style="margin-top:10px"><span>Note on the shop page</span><input data-cfg="shop_note" data-txt maxlength="200" value="${esc(c.shop_note || '')}"></label>
    <p class="small" style="margin:8px 0 0">Add your products on the <a href="#extras" data-gshoptab>Extras tab → Shop</a>. Clients pay by card online and collect in person; paid orders show in the diary next to their appointment.${feat('payments') || feat('take_payments') ? '' : ' Card payments need to be switched on first.'}</p>`));
  return out.join('');
}

// ================= Extras → Shop: products and orders =================
async function shopAdmin() {
  if (!ready()) return '<p class="empty">The shop needs a one-off database update (24_grow.sql). Ask JE Design to switch it on.</p>';
  const [p, o] = await Promise.all([sb.from('products').select('*').order('sort').order('name'), sb.from('product_orders').select('*').neq('status', 'pending').order('created_at.desc').limit(200)]);
  G.prods = p.data || []; const orders = (o.data || []).filter(x => x.status !== 'cancelled');
  const toCollect = orders.filter(x => x.status === 'paid'), done = orders.filter(x => x.status === 'collected').slice(0, 20);
  const today = new Date().toISOString().slice(0, 7), soldM = orders.filter(x => String(x.paid_at || x.created_at).slice(0, 7) === today).reduce((t, x) => t + (+x.total || 0), 0);
  const ini = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const ord = x => `<div class="gp-c${x.status === 'paid' ? '' : ' off'}"><span class="wl-av">${esc(ini(x.client_name))}</span><div class="wl-t"><b>${esc(x.client_name)}</b><small>${(x.items || []).map(i => `${i.qty > 1 ? i.qty + ' × ' : ''}${esc(i.name)}`).join(', ')}</small><small>Paid ${esc(A.stamp(x.paid_at || x.created_at))}</small></div><b class="gp-tot">${esc(money(+x.total))}</b>${x.status === 'paid' ? `<button type="button" class="ab ab-pay" data-gcollect="${esc(x.id)}">${BK.icon('check', 15)} Collected</button>` : '<span class="xb xb-ok">Collected</span>'}</div>`;
  const thumb = (pr, cls) => pr.photo_url ? `<img class="${cls}" src="${esc(img(pr.photo_url))}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'${cls} gp-noimg',innerHTML:window.BK.icon('bag',20)}))">` : `<span class="${cls} gp-noimg">${BK.icon('bag', 20)}</span>`;
  const item = pr => `<button type="button" class="fxh-i${pr.active ? '' : ' off'}" data-popopen="prod-${esc(pr.id)}">${thumb(pr, 'fxh-ic gp-th')}<span class="fxh-t"><b>${esc(pr.name)}</b><small>${pr.stock === null || pr.stock === undefined ? 'Stock not counted' : pr.stock + ' in stock'}${pr.active ? '' : ' · hidden'}</small></span><em class="gp-pr">${esc(money(+pr.price))}</em></button>`;
  const form = pr => `<form class="sx-f gp-f" data-gprod="${esc(pr.id || '')}">
      ${pr.id ? `<div class="gp-ph">${thumb(pr, 'gp-big')}<label class="ab ab-ns upl">${pr.photo_url ? 'Change photo' : 'Add a photo'}<input type="file" accept="image/*" data-gpphoto="${esc(pr.id)}" hidden></label></div>` : ''}
      <div class="grid2"><label>Product<input name="name" required maxlength="80" value="${esc(pr.name || '')}" autocomplete="off" placeholder="e.g. Repair hair mask"></label><label>Price<span class="sx-pd"><i>£</i><input name="price" type="number" min="0" step="0.01" required value="${esc(pr.price === undefined ? '' : pr.price)}" placeholder="0"></span></label></div>
      <label><span>Description <span class="opt">optional</span></span><input name="description" maxlength="200" value="${esc(pr.description || '')}"></label>
      <div class="grid2"><div class="sx-fl"><span>Stock <span class="opt">leave blank to not count</span></span><div class="sx-step"><button type="button" data-sxstep="-1" aria-label="Less">−</button><input name="stock" type="number" min="0" max="9999" step="1" value="${esc(pr.stock === null || pr.stock === undefined ? '' : pr.stock)}" inputmode="numeric"><button type="button" data-sxstep="1" aria-label="More">+</button></div></div>
      <div class="sx-fl"><span>On the shop page</span><label class="dv-tg"><input type="checkbox" name="active"${pr.active !== false ? ' checked' : ''}><span class="dv-sw" aria-hidden="true"></span> Show it</label></div></div>
      <div class="savebar"><button class="primary">${pr.id ? 'Save changes' : 'Add product'}</button>${pr.id ? `<button type="button" class="ab ab-cx" data-gpdel="${esc(pr.id)}">Delete</button>` : ''}<span class="msg"></span></div>${pr.id ? '' : '<p class="small sx-note">You can add a photo once it’s saved.</p>'}</form>`;
  const site = location.origin + '/shop.html', pop = window.xPop ? (n, t, b) => `<div class="fxn xpop wide" data-pop="${esc(n)}" hidden role="dialog" aria-modal="true" aria-label="${esc(t)}"><div class="pf-h"><b>${esc(t)}</b><button type="button" class="pf-x" aria-label="Close">✕</button></div>${b}</div>` : () => '';
  if (G.openP) { const id = G.openP; G.openP = null; setTimeout(() => { if (window.xPop) xPop('prod-' + id); }, 0); }
  return `<div class="wlh"><aside class="fxh-l"><div class="fxh-lh"><b>Shop</b><small>Clients pay online and collect from you.</small></div>
    <div class="gp-live${S.cfg.shop_on ? '' : ' off'}">${S.cfg.shop_on ? `<span class="fxh-on">Live</span><a href="${esc(site)}" target="_blank" rel="noopener">View your shop page ${BK.icon('share', 14)}</a>` : `<span class="fxh-on off">Switched off</span><a href="#settings" data-gopenset="shop" data-hubgo="shop">Switch it on in Settings ›</a>`}</div>
    <div class="fxh-st"><span><b>${G.prods.length}</b><small>products</small></span><span class="${toCollect.length ? 'bad' : ''}"><b>${toCollect.length}</b><small>to collect</small></span><span><b>${esc(money(soldM))}</b><small>sold this month</small></span></div>
    <button type="button" class="fxh-add" data-popopen="prod-new">${BK.icon('plus', 18)} Add a product</button>
    ${G.prods.length ? `<div class="fxh-ls"><p class="fxh-g">Your products</p>${G.prods.map(item).join('')}</div>` : '<div class="wl-how"><p class="sx-p">No products yet. Aftercare, hair care and gift sets sell best.</p></div>'}</aside>
  <section class="fxh-r"><div class="wl-hd"><h3>To collect</h3>${toCollect.length ? `<span>${toCollect.length} order${toCollect.length === 1 ? '' : 's'}</span>` : ''}</div>
    ${toCollect.length ? `<div class="vx-l">${toCollect.map(ord).join('')}</div>` : `<div class="wl-empty"><span class="wl-ei">${BK.icon('bag', 28)}</span><b>Nothing to collect</b><p>Paid orders show here, and in the diary next to the client’s next appointment.</p></div>`}
    ${done.length ? `<div class="wl-dh"><b>Collected</b><span>last ${done.length}</span></div><div class="vx-l">${done.map(ord).join('')}</div>` : ''}</section></div>
  ${pop('prod-new', 'Add a product', form({ active: true }))}${G.prods.map(pr => pop('prod-' + pr.id, 'Edit: ' + pr.name, form(pr))).join('')}`;
}
function shrink(file, max) {
  return new Promise((res, rej) => {
    const im = new Image(), u = URL.createObjectURL(file);
    im.onload = () => { const sc = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? res(b) : rej(new Error('Couldn’t read that photo')), 'image/jpeg', 0.85); };
    im.onerror = () => rej(new Error('Couldn’t read that photo')); im.src = u;
  });
}
const reShop = async () => { const el = $('#xIn'); if (el && window.LBX) LBX.extras(); };

// ================= Insights =================
const PER = [['30', 'Last 30 days'], ['90', 'Last 3 months'], ['365', 'Last 12 months']];
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], DAYL = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
async function insights() {
  const box = $('#inBox'); if (!box) return;
  if (!feat('insights')) { box.innerHTML = '<p class="empty">Insights aren’t part of this plan.</p>'; return; }
  G.per = G.per || '30';
  const days = +G.per, today = A.localNow(S.cfg.timezone).date, from = addDays(today, -days + 1), pFrom = addDays(from, -days), pTo = addDays(from, -1);
  box.innerHTML = `<div class="in-head"><div><h2 class="in-t">How the business is doing</h2><p class="small">${esc(PER.filter(p => p[0] === G.per)[0][1])}, compared with the ${days === 365 ? '12 months' : days === 90 ? '3 months' : '30 days'} before.</p></div>
    <div class="subtabs" role="group" aria-label="Period">${PER.map(p => `<button type="button" data-inper="${p[0]}" aria-pressed="${G.per === p[0]}">${p[1]}</button>`).join('')}</div></div><div id="inOut">${'<div class="skel" style="height:110px;margin:0 0 12px"></div>'.repeat(3)}</div>`;
  const [cur, hist, fut] = await Promise.all([
    sb.from('bookings').select('*').gte('date', pFrom).lte('date', today).limit(40000),
    sb.from('bookings').select('client_key,date,status').lt('date', pFrom).neq('status', 'cancelled').limit(60000),
    sb.from('bookings').select('client_key,date,status').gt('date', today).neq('status', 'cancelled').limit(20000)]);
  if (cur.error) { $('#inOut').innerHTML = `<p class="empty">Couldn’t load: ${esc(errMsg(cur.error))}</p>`; return; }
  const all = cur.data || [], H = hist.data || [], F = (fut.data || []).filter(b => b.status === 'booked');
  const firstSeen = {}; H.concat(all.filter(b => b.status !== 'cancelled')).forEach(b => { if (b.client_key && (!firstSeen[b.client_key] || b.date < firstSeen[b.client_key])) firstSeen[b.client_key] = b.date; });
  const visits = {}; H.concat(all, F).forEach(b => { if (b.status === 'cancelled' || !b.client_key) return; (visits[b.client_key] = visits[b.client_key] || []).push(b.date); });
  const isDone = b => b.status === 'done' || (b.status === 'booked' && b.date < today);
  const calc = (a, z) => {
    const L = all.filter(b => b.date >= a && b.date <= z), D = L.filter(isDone), t = D.reduce((s, b) => s + (+b.price || 0), 0);
    const keys = {}; D.forEach(b => { if (b.client_key) keys[b.client_key] = 1; });
    const nw = Object.keys(keys).filter(k => firstSeen[k] >= a && firstSeen[k] <= z).length;
    const rbBase = D.filter(b => b.client_key && b.date <= addDays(today, -1)), rb = rbBase.filter(b => (visits[b.client_key] || []).some(d => d > b.date && d <= addDays(b.date, 56))).length;
    const ns = L.filter(b => b.status === 'no_show').length, online = L.filter(b => b.status !== 'cancelled' && b.source === 'online').length, live = L.filter(b => b.status !== 'cancelled').length;
    return { L, D, t, n: D.length, avg: D.length ? t / D.length : 0, nw, cl: Object.keys(keys).length, rb: rbBase.length ? Math.round(rb / rbBase.length * 100) : 0, ns, nsr: live ? Math.round(ns / live * 100) : 0, online: live ? Math.round(online / live * 100) : 0, cx: L.filter(b => b.status === 'cancelled').length };
  };
  const C = calc(from, today), P = calc(pFrom, pTo);
  const delta = (a, b, money$, pts) => { if (!P.n) return '<span class="in-d">No data before</span>'; if (!b && !a) return '<span class="in-d">–</span>'; const d = pts ? a - b : b ? Math.round((a - b) / b * 100) : 100; const up = d > 0, same = d === 0; return `<span class="in-d ${same ? '' : up ? 'up' : 'dn'}">${same ? 'Same as before' : (up ? '▲ ' : '▼ ') + Math.abs(d) + (pts ? ' pts' : '%')}</span>`; };
  const deltaBad = (a, b) => { if (!P.n) return '<span class="in-d">No data before</span>'; const d = a - b; return d ? `<span class="in-d ${d > 0 ? 'dn' : 'up'}">${d > 0 ? '▲ ' : '▼ '}${Math.abs(d)} pts</span>` : '<span class="in-d">Same as before</span>'; };
  const tile = (v, l, d, tip) => `<div class="in-k"${tip ? ` title="${esc(tip)}"` : ''}><span>${l}</span><b>${esc(v)}</b>${d}</div>`;
  // Busiest times: day x hour (appointments that started in each hour)
  const hrs = {}; let hMin = 24, hMax = 0; C.L.filter(b => b.status !== 'cancelled').forEach(b => { const d = new Date(b.date + 'T12:00:00Z').getUTCDay(), h = Math.floor(b.start_min / 60); hrs[d + '-' + h] = (hrs[d + '-' + h] || 0) + 1; hMin = Math.min(hMin, h); hMax = Math.max(hMax, h); });
  const order = [1, 2, 3, 4, 5, 6, 0], max = Math.max(1, ...Object.keys(hrs).map(k => hrs[k]));
  const byDay = order.map(d => [d, Object.keys(hrs).filter(k => +k.split('-')[0] === d).reduce((t, k) => t + hrs[k], 0)]);
  const openLen = d => { const h = (S.cfg.hours || {})[String(d)]; return Array.isArray(h) ? Math.max(60, h[1] - h[0]) : 0; };
  const openDays = byDay.filter(x => openLen(x[0])).map(x => [x[0], x[1] / openLen(x[0])]), busiest = openDays.slice().sort((a, b) => b[1] - a[1])[0], quietest = openDays.slice().sort((a, b) => a[1] - b[1])[0];
  const hours = []; for (let h = hMin; h <= hMax; h++) hours.push(h);
  const heat = hMin > hMax ? '<p class="small">No appointments yet in this period.</p>' : `<div class="in-heat" style="grid-template-columns:44px repeat(${hours.length},1fr)"><span></span>${hours.map(h => `<span class="in-hh">${h > 12 ? h - 12 : h}${h >= 12 ? 'pm' : 'am'}</span>`).join('')}${order.map(d => `<span class="in-hd">${DAYS[d]}</span>${hours.map(h => { const n = hrs[d + '-' + h] || 0; return `<i style="--o:${n ? (0.14 + 0.86 * n / max).toFixed(2) : 0}" title="${DAYS[d]} ${h > 12 ? h - 12 : h}${h >= 12 ? 'pm' : 'am'}: ${n} appointment${n === 1 ? '' : 's'}"></i>`; }).join('')}`).join('')}</div>
    <div class="in-scale"><span>Quieter</span><i></i><span>Busier</span></div>`;
  // Takings over time: weeks (or months for 12 months)
  const bucket = days === 365 ? b => b.date.slice(0, 7) : b => { const d = new Date(b.date + 'T12:00:00Z'), dow = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - dow); return d.toISOString().slice(0, 10); };
  const bk = {}; C.D.forEach(b => { const k = bucket(b); bk[k] = (bk[k] || 0) + (+b.price || 0); });
  const keysT = []; if (days === 365) { const d = new Date(from.slice(0, 7) + '-01T12:00:00Z'); while (d.toISOString().slice(0, 7) <= today.slice(0, 7)) { keysT.push(d.toISOString().slice(0, 7)); d.setUTCMonth(d.getUTCMonth() + 1); } } else { let k = bucket({ date: from }); while (k <= today) { keysT.push(k); k = addDays(k, 7); } }
  const tMax = Math.max(1, ...keysT.map(k => bk[k] || 0));
  const lab = k => days === 365 ? new Date(k + '-01T12:00:00Z').toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }) : new Date(k + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const bars = `<div class="in-bars" role="img" aria-label="Takings by ${days === 365 ? 'month' : 'week'}">${keysT.map((k, i) => `<div class="in-bar" title="${days === 365 ? '' : 'Week of '}${esc(lab(k))}: ${esc(money(Math.round(bk[k] || 0)))}"><i style="height:${Math.max(2, Math.round((bk[k] || 0) / tMax * 100))}%"></i><span>${i % Math.ceil(keysT.length / 7) === 0 ? esc(lab(k)) : ''}</span></div>`).join('')}</div>`;
  // Top treatments
  const sv = {}; C.D.forEach(b => { const k = b.service_name || 'Other'; sv[k] = sv[k] || [0, 0]; sv[k][0]++; sv[k][1] += +b.price || 0; });
  const top = Object.keys(sv).map(k => [k, sv[k][0], sv[k][1]]).sort((a, b) => b[2] - a[2]).slice(0, 6), topMax = Math.max(1, ...top.map(x => x[2]));
  const topH = top.length ? top.map(x => `<div class="in-row" title="${esc(x[0])}: ${x[1]} appointments, ${esc(money(Math.round(x[2])))}"><span class="in-rl">${esc(x[0])}</span><span class="in-rb"><i style="width:${Math.max(2, Math.round(x[2] / topMax * 100))}%"></i></span><b>${esc(money(Math.round(x[2])))}</b></div>`).join('') : '<p class="small">Nothing yet.</p>';
  // Clients who haven't been back
  const last = {}; Object.keys(visits).forEach(k => { last[k] = visits[k].reduce((m, d) => d > m ? d : m, ''); });
  const lapsed = Object.keys(last).filter(k => last[k] < addDays(today, -56) && last[k] >= addDays(today, -365)).length;
  // Tips
  const tips = [];
  if (quietest && busiest && quietest[1] < busiest[1] * 0.8) tips.push(['calendar', `${DAYL[quietest[0]]} are your quietest day`, feat('offers') ? 'Fill them with a gap offer: tap <b>Offer</b> on a free slot in the diary, or send an offer to clients from Extras → Offers.' : 'Try a small midweek discount, or post your free slots on social media.', feat('offers') ? '#extras' : '']);
  if (lapsed) tips.push(['users', `${lapsed} client${lapsed === 1 ? ' hasn’t' : 's haven’t'} been back in 8 weeks`, S.cfg.miss_on ? '“We miss you” messages are on, so they’ll get a nudge automatically.' : 'Switch on <b>“We miss you” messages</b> and they’ll get a friendly nudge with a link to book.', S.cfg.miss_on ? '' : '#settings']);
  if (C.rb < 55 && C.n >= 10) tips.push(['repeat', `Only ${C.rb}% of clients rebook within 8 weeks`, 'Ask “shall we book your next one?” before they leave. Busy salons aim for 60% or more.' + (feat('rebooking') ? ' “Time to rebook” texts help too.' : ''), '']);
  if (C.nsr >= 4 && feat('noshow') && (S.cfg.noshow_mode || 'off') === 'off') tips.push(['shield', `${C.nsr}% of bookings were no-shows`, `That’s about ${money(Math.round(C.L.filter(b => b.status === 'no_show').reduce((t, b) => t + (+b.price || 0), 0)))} missed. Turn on <b>No-show protection</b> so new clients save a card.`, '#settings']);
  if (feat('refer') && 'refer_on' in S.cfg && !S.cfg.refer_on) tips.push(['gift', 'Let your clients bring their friends', 'Switch on <b>Refer a friend</b>: both get money off, and you get new clients from people who already love you.', '#settings']);
  if (C.online < 50 && C.n >= 10) tips.push(['phone', `${C.online}% of bookings are made online`, 'Put your booking link in your Instagram bio and Google profile. Online bookings save you time on the phone.', '']);
  if (top[0] && top[0][2] > 0) tips.push(['star', `${esc(top[0][0])} brings in the most`, `${esc(money(Math.round(top[0][2])))} from ${top[0][1]} appointments. Put it first on your Services page and in your Instagram highlights.`, '']);
  if (!tips.length) tips.push(['star', 'Everything’s looking healthy', 'Keep an eye on this page every few weeks to spot changes early.', '']);
  $('#inOut').innerHTML = `<div class="in-ks">${tile('£' + Math.round(C.t).toLocaleString('en-GB'), 'Takings', delta(C.t, P.t), 'Prices of completed appointments')}${tile(String(C.n), 'Appointments', delta(C.n, P.n))}${tile(String(C.nw), 'New clients', delta(C.nw, P.nw), 'First ever visit in this period')}${tile(money(Math.round(C.avg)), 'Average spend', delta(C.avg, P.avg))}${tile(C.rb + '%', 'Booked again', '<span class="in-d">within 8 weeks</span>', 'Clients who came back, or have already booked, within 8 weeks of a visit')}${tile(C.nsr + '%', 'No-shows', deltaBad(C.nsr, P.nsr), C.ns + ' no-show' + (C.ns === 1 ? '' : 's'))}</div>
    <div class="xcard in-tips"><h3>Ideas for you</h3>${tips.slice(0, 4).map(t => `<div class="in-tip"><span class="in-ti" aria-hidden="true">${BK.icon(t[0], 20)}</span><div><b>${t[1]}</b><p>${t[2]}${t[3] ? ` <a href="${t[3]}">Go there</a>` : ''}</p></div></div>`).join('')}</div>
    <div class="in-grid"><div class="xcard"><h3>Takings by ${days === 365 ? 'month' : 'week'}</h3>${bars}</div>
    <div class="xcard"><h3>Busiest times</h3>${heat}${busiest && busiest[1] ? `<p class="small" style="margin:8px 0 0">Busiest on <b>${DAYL[busiest[0]]}</b>${quietest && quietest[0] !== busiest[0] ? `, quietest on <b>${DAYL[quietest[0]]}</b>` : ''}.</p>` : ''}</div></div>
    <div class="in-grid"><div class="xcard"><h3>Top treatments</h3>${topH}</div>
    <div class="xcard"><h3>Your clients</h3><div class="in-mini">${[[C.cl, 'clients came in'], [C.nw, 'were new'], [C.online + '%', 'booked online'], [C.cx, 'cancellations'], [lapsed, 'haven’t been back in 8+ weeks']].map(x => `<div><b>${esc(String(x[0]))}</b><span>${x[1]}</span></div>`).join('')}</div>${feat('reports') ? '<p class="small" style="margin:10px 0 0">Need the numbers for your accountant? <a href="#reports">Reports</a> has the full breakdown.</p>' : ''}</div></div>`;
}

// ================= Events =================
document.addEventListener('click', async e => {
  const t = e.target.closest && e.target.closest('button, a'); if (!t) return;
  if (t.dataset.inper) { G.per = t.dataset.inper; insights(); return; }
  if (t.dataset.gphload) { showPhotos(t.dataset.gphload); return; }
  if (t.dataset.gshoptab !== undefined && window.LBX) { e.preventDefault(); location.hash = '#extras'; setTimeout(() => { const b = $('[data-xtab="shop"]'); if (b) b.click(); }, 300); return; }
  if (t.dataset.gopenset) { S.openSec = S.openSec || {}; S.openSec[t.dataset.gopenset] = true; return; }
  if (t.dataset.gcollect) {
    t.disabled = true;
    const r = await sb.from('product_orders').update({ status: 'collected', collected_at: new Date().toISOString() }).eq('id', t.dataset.gcollect);
    if (r.error) { alert('Couldn’t save: ' + errMsg(r.error)); t.disabled = false; return; }
    toast('Marked as collected');
    Object.keys(G.orders).forEach(k => { G.orders[k] = G.orders[k].filter(o => o.id !== t.dataset.gcollect); if (!G.orders[k].length) delete G.orders[k]; });
    if (!$('#vDiary').hidden) A.loadDay(); else reShop(); return;
  }
  if (t.dataset.gpdel) {
    if (!confirm('Delete this product? Orders already paid are kept.')) return;
    const r = await sb.from('products').delete().eq('id', t.dataset.gpdel); if (r.error) { alert('Couldn’t delete: ' + errMsg(r.error)); return; }
    reShop(); return;
  }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'tpRef') { G.useRef = t.checked; if (window.LBP && LBP.draw) LBP.draw(); return; }
  if (t.dataset && t.dataset.gpphoto && t.files && t.files[0]) {
    const id = t.dataset.gpphoto, m = $('.msg', t.closest('form')); m.textContent = 'Uploading photo…';
    try {
      const blob = await shrink(t.files[0], 1200), path = 'products/' + id + '-' + Date.now() + '.jpg';
      const up = await sb.storage.upload('brand', path, blob, 'image/jpeg'); if (up.error) throw new Error(up.error.message || 'Upload failed');
      const r = await sb.from('products').update({ photo_url: sb.storage.publicUrl('brand', path) }).eq('id', id); if (r.error) throw new Error(errMsg(r.error));
      G.openP = id; reShop();
    } catch (x) { m.textContent = 'Photo: ' + x.message; }
  }
});
document.addEventListener('submit', async e => {
  const f = e.target; if (!f.dataset || f.dataset.gprod === undefined) return;
  e.preventDefault();
  const m = $('.msg', f), id = f.dataset.gprod; m.textContent = 'Saving…';
  const row = { name: f.name.value.trim(), price: Math.max(0, r2(+f.price.value || 0)), description: f.description.value.trim(), stock: f.stock.value === '' ? null : Math.max(0, Math.round(+f.stock.value)), active: f.active.checked };
  const r = id ? await sb.from('products').update(row).eq('id', id) : await sb.from('products').insert(Object.assign({ sort: (G.prods || []).length }, row)).select('id').single();
  if (r.error) { m.textContent = 'Couldn’t save: ' + errMsg(r.error); return; }
  G.openP = id ? null : (r.data && r.data.id); toast(id ? 'Saved' : 'Product added'); reShop();
});

// Clients tab: the client's own refer-a-friend link, to send them
function refRow(k) { return ready() && feat('refer') && S.cfg.refer_on ? `<h4 class="stf-h">Refer a friend</h4><p class="small" style="margin:0 0 6px">Their own link: friends get ${esc(money(+S.cfg.refer_amount))} off, and so do they once a friend has been in.</p><button type="button" class="ab ab-ns" data-gref="${esc(k)}">${BK.icon('link', 16)} Copy their link</button>` : ''; }
document.addEventListener('click', async e => {
  const t = e.target.closest && e.target.closest('[data-gref]'); if (!t) return;
  const r = await sb.rpc('ref_code_for', { k: t.dataset.gref });
  if (r.error || !r.data) { alert('Couldn’t make their link: ' + errMsg(r.error)); return; }
  const u = location.origin + '/book.html?ref=' + encodeURIComponent(r.data);
  try { await navigator.clipboard.writeText(u); toast('Link copied: ' + u.replace(/^https?:\/\//, '')); } catch (x) { prompt('Copy their link:', u); }
});
// ================= Setup helper: a checklist on the Diary until the site is ready =================
async function setupHelp(force) {
  const box = $('#setupHelp'); if (!box || !can('owner') || !ready() || !('setup' in S.cfg)) { if (box) box.innerHTML = ''; return; }
  const c = S.cfg, st = Object.assign({}, c.setup || {});
  if (st.hidden && !force) { box.innerHTML = ''; return; }
  if (G.bkCount === undefined) { const r = await sb.from('bookings').select('id').limit(1); G.bkCount = (r.data || []).length; }
  if (G.impCount === undefined) { const r = await sb.from('client_profiles').select('key').eq('imported', true).limit(1); G.impCount = (r.data || []).length; }
  const svcs = S.services || [], staffOn = feat('staff_accounts');
  const steps = [
    ['biz', 'Business details', 'Name, phone and address', !!(c.business_name && c.phone && (c.addr_street || c.address)), '#settings', 'biz'],
    ['hrs', 'Opening hours', 'When people can book', Object.keys(c.hours || {}).some(k => Array.isArray(c.hours[k])) && !!st.hrs, '#settings', 'hrs', true],
    ['svc', 'Your treatments and prices', 'Pick a ready-made list for your type of business, then tweak the prices', svcs.filter(x => x.active).length >= 3, '#services'],
    ['imp', 'Bring your clients over', 'Upload your client list from your old booking app', G.impCount > 0 || !!st.imp, '#settings', 'imp', true],
    ['look', 'Photos and your story', 'Home page photo and a few lines about you', !!(c.about && (c.home_photo || c.about_photo)), '#settings', 'home'],
    staffOn ? ['team', 'Your team', 'Add the people who take bookings', (S.team || []).length > 1 || !!st.team, '#staff', null, true] : null,
    ['mail', 'Emails', 'Where client replies should go', !!c.reply_email, '#settings', 'mail'],
    feat('payments') || feat('take_payments') ? ['pay', 'Card payments', 'Connect Stripe so clients can pay by card and leave deposits', !!st.pay, '#settings', 'tips', true] : null,
    ['test', 'Make a test booking', 'Book yourself in from your website, then cancel it', G.bkCount > 0 || !!st.test, 'index.html', null, true],
    ['share', 'Share your booking link', 'Instagram bio, Facebook and Google', !!st.share, '#settings', 'links', true]
  ].filter(Boolean);
  const done = steps.filter(x => x[3]).length, all = done === steps.length;
  if (all && !force) { box.innerHTML = ''; return; }
  const ICO = { imp: 'users', biz: 'store', hrs: 'clock', svc: 'scissors', look: 'image', team: 'users', mail: 'message', pay: 'card', test: 'calendar', share: 'share' };
  const pct = Math.round(done / steps.length * 100), R = 26, L = 2 * Math.PI * R, next = steps.find(x => !x[3]);
  const go = (x, big) => `<a class="${big ? 'primary sh-go' : 'sh-lk'}" href="${x[4]}"${x[4].indexOf('.html') > 0 ? ' target="_blank" rel="noopener"' : ''} data-shgo="${x[5] || ''}">${x[0] === 'test' ? 'Open website' : big ? 'Let’s do it' : 'Go'}${big ? '' : ' →'}</a>`;
  const mark = x => x[6] ? `<button type="button" class="linkbtn sh-md" data-shdone="${x[0]}">${x[0] === 'test' ? 'I’ve done this' : 'Mark done'}</button>` : '';
  box.innerHTML = `<div class="sh${all ? ' sh-all' : ''}">
    <div class="sh-h">
      <div class="sh-ring" role="img" aria-label="${pct}% done"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="${R}" class="tr"/><circle cx="32" cy="32" r="${R}" class="pr" style="stroke-dasharray:${L.toFixed(1)};stroke-dashoffset:${(L * (1 - done / steps.length)).toFixed(1)}"/></svg><b>${pct}%</b></div>
      <div class="sh-t"><b>${all ? 'Your site is ready' : 'Let’s get your site ready'}</b><span>${all ? 'Everything’s set up. Clients can book any time.' : `${done} of ${steps.length} done · about ${Math.max(2, (steps.length - done) * 3)} minutes left`}</span></div>
      <button type="button" class="linkbtn sh-x" data-shhide>${all ? 'Close' : 'Hide for now'}</button>
    </div>
    ${next ? `<div class="sh-next"><span class="sh-ni" aria-hidden="true">${BK.icon(ICO[next[0]] || 'sparkle', 24)}</span><div><small>Next up</small><b>${esc(next[1])}</b><span>${esc(next[2])}</span></div><div class="sh-na">${mark(next)}${go(next, true)}</div></div>` : ''}
    <ul class="sh-l">${steps.filter(x => x !== next).sort((p, q) => (p[3] ? 1 : 0) - (q[3] ? 1 : 0)).map(x => `<li class="${x[3] ? 'ok' : ''}"><span class="sh-c" aria-hidden="true">${x[3] ? BK.icon('check', 14) : BK.icon(ICO[x[0]] || 'sparkle', 16)}</span><div><b>${esc(x[1])}</b>${x[3] ? '' : `<small>${esc(x[2])}</small>`}</div>${x[3] ? '' : `<span class="sh-a">${mark(x)}${go(x)}</span>`}</li>`).join('')}</ul></div>`;
}
async function setupSave(patch) { const st = Object.assign({}, S.cfg.setup || {}, patch); const r = await sb.from('settings').update({ setup: st }).eq('id', 1); if (!r.error) S.cfg.setup = st; }
document.addEventListener('click', async e => {
  const t = e.target.closest && e.target.closest('[data-shhide],[data-shdone],[data-shgo]'); if (!t) return;
  if (t.dataset.shhide !== undefined) { await setupSave({ hidden: true }); setupHelp(); toast('Hidden. Open it again from Setup → Setup helper.'); return; }
  if (t.dataset.shdone) { await setupSave({ [t.dataset.shdone]: true }); setupHelp(true); return; }
  if (t.dataset.shgo) { S.openSec = S.openSec || {}; S.openSec[t.dataset.shgo] = true; }
});
addEventListener('hashchange', () => { if (location.hash === '#diary-setup') { setupSave({ hidden: false }).then(() => setupHelp(true)); } else if (/^#diary$|^$/.test(location.hash)) setupHelp(); });

window.LBG = { setupHelp, refRow, loadFor, badge, detail, payOff, payLine, payUse, settings, shopAdmin, insights };
if (location.hash === '#insights') insights();
setTimeout(() => setupHelp(location.hash === '#diary-setup'), 600);
// The diary may have drawn before this file loaded
if (S.day && S.day.length && !$('#vDiary').hidden) A.loadDay();
})();
