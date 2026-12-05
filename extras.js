// Admin extras: client profiles (allergies, notes, patch tests, photos, forms, packages),
// the Extras tab (vouchers, packages, offers, forms, waiting list, client import) and the Reports tab.
// Needs 17_extras.sql. Before that's run, everything here quietly stays out of the way.
(function () {
"use strict";
const A = window.LBA, BK = window.BK;
if (!A || !BK) return;
const S = A.S, sb = A.sb, esc = A.esc, money = A.money, shortDate = A.shortDate, stamp = A.stamp;
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
const feat = k => !BK.feat || BK.feat(k);
const X = { ok: null, prof: {}, resp: {}, pkgs: {}, tmpl: null, tab: 'vouchers', profOnly: [] };
const errMsg = e => (e && (e.message || e.code)) || 'Something went wrong';
const keyOf = c => { const ks = c.keys || []; return ks.filter(k => X.prof[k])[0] || ks.filter(k => k.indexOf('p:') === 0)[0] || ks[0]; };
const todayStr = () => A.localNow(S.cfg.timezone).date;
const toast = t => { let n = $('#xToast'); if (!n) { n = document.createElement('div'); n.id = 'xToast'; n.className = 'xtoast'; n.setAttribute('role', 'status'); document.body.appendChild(n); } n.textContent = t; n.classList.add('on'); clearTimeout(X.tt); X.tt = setTimeout(() => n.classList.remove('on'), 2600); };

// Is 17_extras.sql in? (checked once)
async function ready() {
  if (X.ok !== null) return X.ok;
  const r = await sb.from('client_profiles').select('key').limit(1);
  X.ok = !r.error;
  return X.ok;
}
async function templates() {
  if (X.tmpl) return X.tmpl;
  const r = await sb.from('form_templates').select('*').order('sort').order('name');
  X.tmpl = r.error ? [] : (r.data || []);
  return X.tmpl;
}
async function chunked(table, col, list, extra) {
  let out = [];
  for (let i = 0; i < list.length; i += 80) {
    let q = sb.from(table).select('*').in(col, list.slice(i, i + 80));
    if (extra) q = extra(q);
    const r = await q;
    if (!r.error && r.data) out = out.concat(r.data);
  }
  return out;
}
const needsForm = b => feat('forms') && (X.tmpl || []).some(f => f.active && (f.service_ids || []).indexOf(b.service_id) >= 0);
const formsFor = b => (X.resp[b.client_key] || []).filter(r => r.booking_id === b.id || (X.tmpl || []).some(f => f.id === r.template_id && !f.every_visit && (f.service_ids || []).indexOf(b.service_id) >= 0));

// ---------- Diary: load profiles, forms and packages for the day ----------
async function loadFor(rows) {
  if (!rows.length || !(await ready())) return;
  const keys = rows.map(b => b.client_key).filter(Boolean).filter((k, i, a) => a.indexOf(k) === i);
  if (!keys.length) return;
  await templates();
  const [ps, rs, pk] = await Promise.all([chunked('client_profiles', 'key', keys), chunked('form_responses', 'client_key', keys, q => q.order('created_at.desc')), chunked('client_packages', 'client_key', keys, q => q.eq('status', 'active'))]);
  ps.forEach(p => { X.prof[p.key] = p; });
  keys.forEach(k => { X.resp[k] = rs.filter(r => r.client_key === k); X.pkgs[k] = pk.filter(p => p.client_key === k); });
}
function badge(b) {
  if (!X.ok) return '';
  const p = X.prof[b.client_key] || {}, out = [];
  if (p.allergies) out.push(`<span class="xb xb-warn" title="${esc(p.allergies)}">⚠ Allergy</span>`);
  if (needsForm(b) && b.status === 'booked') { const done = formsFor(b); out.push(done.length ? `<span class="xb ${done.some(r => r.flagged) ? 'xb-warn' : 'xb-ok'}">Form ✓${done.some(r => r.flagged) ? ' – check answers' : ''}</span>` : '<span class="xb">Form not filled in</span>'); }
  if ((X.pkgs[b.client_key] || []).length) out.push('<span class="xb xb-ok">Has a package</span>');
  return out.length ? `<div class="xbs">${out.join('')}</div>` : '';
}
function detail(b) {
  if (!X.ok) return '';
  const p = X.prof[b.client_key] || {}, parts = [];
  if (p.allergies) parts.push(`<p class="xwarn"><b>Allergies / medical:</b> ${esc(p.allergies)}</p>`);
  if (p.notes) parts.push(`<p class="xnote"><b>Client notes:</b> ${esc(p.notes)}</p>`);
  const fr = formsFor(b);
  if (fr.length) parts.push(`<p class="xnote"><b>Forms:</b> ${fr.map(r => `<button type="button" class="linkbtn" data-xform="${esc(r.id)}">${esc(r.template_name)}${r.flagged ? ' ⚠' : ''}</button>`).join(', ')}</p>`);
  else if (needsForm(b)) parts.push(`<p class="xnote"><b>Form:</b> not filled in yet. <button type="button" class="linkbtn" data-xcopy="${esc(location.origin + '/form.html?t=' + b.cancel_token)}">Copy the form link</button></p>`);
  const pk = (X.pkgs[b.client_key] || []).filter(x => !x.service_id || x.service_id === b.service_id);
  if (pk.length && b.status !== 'cancelled') parts.push(`<p class="xnote"><b>Package:</b> ${pk.map(x => `${esc(x.name)} (${x.sessions_left} left) <button type="button" class="ab ab-ns" data-xusepkg="${esc(x.id)}" data-bk="${esc(b.id)}">Use a session</button>`).join(' ')}</p>`);
  return parts.length ? `<div class="xdet">${parts.join('')}</div>` : '';
}

// ---------- Clients tab ----------
async function loadClients(rows, filter) {
  X.profOnly = []; S.profOnly = [];
  if (!(await ready())) return;
  await templates();
  const keys = rows.map(b => b.client_key).filter(Boolean).filter((k, i, a) => a.indexOf(k) === i);
  let ps = await chunked('client_profiles', 'key', keys);
  // Clients with no bookings (imported), matching the search
  let q = sb.from('client_profiles').select('*').eq('imported', true);
  if (filter) { if (filter.first) q = q.ilike('name', filter.first + '%'); if (filter.last) q = q.ilike('name', '% ' + filter.last + '%'); }
  const imp = await q.order('name').limit(3000);
  const have = {}; keys.forEach(k => { have[k] = 1; });
  const extra = (imp.data || []).filter(p => !have[p.key]);
  ps = ps.concat(extra);
  ps.forEach(p => { X.prof[p.key] = p; });
  X.profOnly = extra; S.profOnly = extra;
  const all = ps.map(p => p.key);
  const [rs, pk] = await Promise.all([chunked('form_responses', 'client_key', all, q2 => q2.order('created_at.desc')), chunked('client_packages', 'client_key', all, q2 => q2.order('created_at.desc'))]);
  all.forEach(k => { X.resp[k] = rs.filter(r => r.client_key === k); X.pkgs[k] = pk.filter(p => p.client_key === k && p.status !== 'pending' && p.status !== 'cancelled'); });
}
function clientPanel(c) {
  if (!X.ok) return '';
  const k = keyOf(c), p = X.prof[k] || { key: k }, rs = X.resp[k] || [], pk = X.pkgs[k] || [];
  const warn = p.allergies ? `<p class="xwarn"><b>⚠ Allergies / medical:</b> ${esc(p.allergies)}</p>` : '';
  const sum = [p.allergies ? 'allergy noted' : '', p.patch_test_on ? 'patch test ' + shortDate(p.patch_test_on) : '', rs.length ? rs.length + ' form' + (rs.length === 1 ? '' : 's') : '', pk.length ? pk.filter(x => x.status === 'active').length + ' active package' + (pk.filter(x => x.status === 'active').length === 1 ? '' : 's') : '', p.marketing ? 'gets offers' : ''].filter(Boolean).join(' · ');
  const open = X.openC === k;
  const pkgOpts = (X.pkgList || []).filter(x => x.active).map(x => `<option value="${esc(x.id)}">${esc(x.name)} – ${esc(money(x.price))}</option>`).join('');
  return `${warn}<details class="cpanel" data-ck="${esc(k)}"${open ? ' open' : ''}><summary><b>Notes, allergies, photos &amp; forms</b>${sum ? `<span class="small"> · ${esc(sum)}</span>` : ''}</summary>
    <form class="cpf" data-ck="${esc(k)}">
      <div class="grid2">
        <label class="full"><span>Allergies / medical <span class="opt">shows as a warning in the diary</span></span><textarea name="allergies" rows="2" maxlength="1000">${esc(p.allergies || '')}</textarea></label>
        <label class="full"><span>Private notes <span class="opt">only your team sees these</span></span><textarea name="notes" rows="3" maxlength="3000">${esc(p.notes || '')}</textarea></label>
        <label>Last patch test<input type="date" name="patch_test_on" value="${esc(p.patch_test_on || '')}"></label>
        <label>Birthday <span class="opt">optional</span><input type="date" name="birthday" value="${esc(p.birthday || '')}"></label>
      </div>
      <label class="chkline"><input type="checkbox" name="marketing"${p.marketing ? ' checked' : ''}> Happy to get offers <span class="opt">only tick if they've said yes</span></label>
      <label class="chkline"><input type="checkbox" name="rebook_off"${p.rebook_off ? ' checked' : ''}> Don't send “time to rebook” reminders</label>
      <div class="savebar"><button class="primary">Save</button><span class="msg"></span></div>
    </form>
    ${feat('forms') ? `<h4 class="stf-h">Forms</h4>${rs.length ? `<ul class="xlist">${rs.map(r => `<li><button type="button" class="linkbtn" data-xform="${esc(r.id)}">${esc(r.template_name)}</button>${r.flagged ? ' <span class="xb xb-warn">check answers</span>' : ''} <span class="small">${esc(stamp(r.created_at))}</span></li>`).join('')}</ul>` : '<p class="small">No forms filled in yet.</p>'}` : ''}
    ${feat('packages') && feat('vouchers') ? `<h4 class="stf-h">Packages</h4>${pk.length ? `<ul class="xlist">${pk.map(x => `<li><b>${esc(x.name)}</b> · ${x.sessions_left} of ${x.sessions_total} left${x.expires_on ? ' · until ' + esc(shortDate(x.expires_on)) : ''} <span class="xb${x.status === 'active' ? ' xb-ok' : ''}">${esc(x.status === 'active' ? 'Active' : 'Used up')}</span>${x.status === 'active' ? ` <button type="button" class="ab ab-ns" data-xusepkg="${esc(x.id)}">Use a session</button>` : ''}</li>`).join('')}</ul>` : '<p class="small">No packages.</p>'}
      ${pkgOpts ? `<div class="xrow"><select data-xsellsel="${esc(k)}" aria-label="Package to sell">${pkgOpts}</select><button type="button" class="ab ab-pay" data-xsell="${esc(k)}">Sell a package (paid in person)</button></div>` : ''}` : ''}
    ${window.LBG && LBG.refRow ? LBG.refRow(k) : ''}
    <h4 class="stf-h">Photos</h4><div class="xphotos" data-xph="${esc(k)}"><button type="button" class="ab ab-ns" data-xphload="${esc(k)}">Show photos</button></div>
    <label class="ab ab-ns upl">Add a photo<input type="file" accept="image/*" data-xphup="${esc(k)}" hidden></label>
  </details>`;
}

// ---------- Small modal ----------
function modal(html) {
  let m = $('#xModal');
  if (!m) { m = document.createElement('div'); m.id = 'xModal'; m.className = 'xmodal'; m.innerHTML = '<div class="xm-box" role="dialog" aria-modal="true"><button type="button" class="xm-x" aria-label="Close">✕</button><div class="xm-in"></div></div>'; document.body.appendChild(m); m.addEventListener('click', e => { if (e.target === m || e.target.closest('.xm-x')) m.hidden = true; }); }
  $('.xm-in', m).innerHTML = html; m.hidden = false; $('.xm-x', m).focus();
}
// Close the pop-up with Escape or when moving to another page
document.addEventListener('keydown', e => { const m = $('#xModal'); if (e.key === 'Escape' && m && !m.hidden) m.hidden = true; });
addEventListener('hashchange', () => { const m = $('#xModal'); if (m) m.hidden = true; });
async function showForm(id) {
  let r = null;
  Object.keys(X.resp).some(k => { r = (X.resp[k] || []).filter(x => x.id === id)[0]; return !!r; });
  if (!r) { const q = await sb.from('form_responses').select('*').eq('id', id).single(); r = q.data; }
  if (!r) return;
  modal(`<h3>${esc(r.template_name)}</h3><p class="small">Filled in ${esc(stamp(r.created_at))} · signed “${esc(r.signed_name)}”</p><dl class="xform">${(r.answers || []).map(a => `<div${a.warn ? ' class="warn"' : ''}><dt>${esc(a.label)}</dt><dd>${esc(a.answer || '–')}${a.warn ? ' ⚠' : ''}</dd></div>`).join('')}</dl><p><button type="button" class="ghost" onclick="window.print()">Print</button></p>`);
}

// ---------- Photos ----------
function shrink(file, max) {
  return new Promise((res, rej) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => { const sc = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? res(b) : rej(new Error('Couldn’t read that photo')), 'image/jpeg', 0.85); };
    img.onerror = () => rej(new Error('Couldn’t read that photo')); img.src = u;
  });
}
async function loadPhotos(k) {
  const box = $(`[data-xph="${CSS.escape ? CSS.escape(k) : k}"]`); if (!box) return;
  box.innerHTML = '<p class="small">Loading…</p>';
  const r = await sb.from('client_photos').select('*').eq('client_key', k).order('created_at.desc');
  const list = r.data || [];
  if (!list.length) { box.innerHTML = '<p class="small">No photos yet.</p>'; return; }
  const urls = await Promise.all(list.map(p => sb.storage.sign('client-photos', p.path, 3600)));
  box.innerHTML = list.map((p, i) => `<figure class="xph">${urls[i] ? `<a href="${esc(urls[i])}" target="_blank" rel="noopener"><img src="${esc(urls[i])}" alt="${esc(p.caption || 'Client photo')}" loading="lazy"></a>` : '<span class="small">Couldn’t load</span>'}<figcaption>${esc(shortDate(String(p.created_at).slice(0, 10)))}${p.caption ? ' · ' + esc(p.caption) : ''} <button type="button" class="linkbtn" data-xphdel="${esc(p.id)}" data-path="${esc(p.path)}" data-k="${esc(k)}">Delete</button></figcaption></figure>`).join('');
}

// ---------- Events (diary, clients, extras) ----------
document.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.xform) { showForm(t.dataset.xform); return; }
  if (t.dataset.xcopy) { try { await navigator.clipboard.writeText(t.dataset.xcopy); toast('Link copied'); } catch (x) { prompt('Copy this link:', t.dataset.xcopy); } return; }
  if (t.dataset.xusepkg) {
    if (!confirm('Take one session off this package?')) return;
    const r = await sb.rpc('use_package', { p_id: t.dataset.xusepkg, p_booking: t.dataset.bk || null });
    if (r.error) { alert(errMsg(r.error).replace(/^.*?: /, '')); return; }
    toast(r.data + ' session' + (r.data === 1 ? '' : 's') + ' left'); refreshAfter(); return;
  }
  if (t.dataset.xsell) {
    const k = t.dataset.xsell, sel = $(`[data-xsellsel="${CSS.escape ? CSS.escape(k) : k}"]`), pkg = (X.pkgList || []).filter(x => x.id === sel.value)[0], p = X.prof[k] || {};
    if (!pkg || !confirm(`Sell ${pkg.name} (${money(pkg.price)}) to ${p.name || 'this client'}? Take payment in person as normal.`)) return;
    const exp = new Date(Date.now() + (pkg.valid_days || 365) * 864e5).toISOString().slice(0, 10);
    const r = await sb.from('client_packages').insert({ package_id: pkg.id, name: pkg.name, service_id: pkg.service_id, client_key: k, client_name: p.name || '', phone: p.phone || '', email: p.email || '', sessions_total: pkg.sessions, sessions_left: pkg.sessions, price: pkg.price, expires_on: exp, status: 'active', source: 'salon' });
    if (r.error) { alert('Couldn’t save: ' + errMsg(r.error)); return; }
    X.openC = k; toast('Package added'); A.searchClients(); return;
  }
  if (t.dataset.xphload) { loadPhotos(t.dataset.xphload); return; }
  if (t.dataset.xphdel) {
    if (!confirm('Delete this photo? This can’t be undone.')) return;
    await sb.storage.remove('client-photos', t.dataset.path);
    await sb.from('client_photos').delete().eq('id', t.dataset.xphdel); loadPhotos(t.dataset.k); return;
  }
  if (t.dataset.xtab) { X.tab = t.dataset.xtab; extras(); return; }
});
document.addEventListener('toggle', e => { const d = e.target; if (d.classList && d.classList.contains('cpanel')) { if (d.open) X.openC = d.dataset.ck; else if (X.openC === d.dataset.ck) X.openC = null; } }, true);
document.addEventListener('change', async e => {
  const inp = e.target;
  if (inp.dataset && inp.dataset.xphup) {
    const k = inp.dataset.xphup, f = inp.files && inp.files[0]; if (!f) return;
    const lbl = inp.closest('label'); if (lbl) lbl.classList.add('busy');
    try {
      const blob = await shrink(f, 1600), path = k.replace(/[^a-z0-9]/gi, '_').slice(0, 60) + '/' + Date.now() + '.jpg';
      const up = await sb.storage.upload('client-photos', path, blob, 'image/jpeg'); if (up.error) throw new Error(errMsg(up.error));
      const cap = (prompt('Add a caption? (optional, e.g. "Before" or "After")') || '').slice(0, 120);
      const r = await sb.from('client_photos').insert({ client_key: k, path, caption: cap }); if (r.error) throw new Error(errMsg(r.error));
      loadPhotos(k);
    } catch (x) { alert('Couldn’t upload: ' + x.message); }
    finally { inp.value = ''; if (lbl) lbl.classList.remove('busy'); }
  }
});
document.addEventListener('submit', async e => {
  const f = e.target;
  if (f.classList.contains('cpf')) {
    e.preventDefault();
    const k = f.dataset.ck, p = X.prof[k] || {}, m = $('.msg', f); m.textContent = 'Saving…';
    const row = { key: k, allergies: f.allergies.value.trim(), notes: f.notes.value.trim(), patch_test_on: f.patch_test_on.value || null, birthday: f.birthday.value || null, rebook_off: f.rebook_off.checked, updated_at: new Date().toISOString() };
    if (f.marketing.checked !== !!p.marketing) { row.marketing = f.marketing.checked; row.marketing_at = new Date().toISOString(); }
    const r = X.prof[k] ? await sb.from('client_profiles').update(row).eq('key', k) : await sb.from('client_profiles').insert(Object.assign({ name: '', phone: '', email: '' }, row));
    if (r.error) { m.textContent = 'Couldn’t save: ' + errMsg(r.error); return; }
    X.prof[k] = Object.assign({}, p, row); X.openC = k; m.textContent = 'Saved ✓';
    const art = f.closest('article'); if (art) { const w = $('.xwarn', art); if (row.allergies) { const h = `<p class="xwarn"><b>⚠ Allergies / medical:</b> ${esc(row.allergies)}</p>`; if (w) w.outerHTML = h; else f.closest('details').insertAdjacentHTML('beforebegin', h); } else if (w) w.remove(); }
    return;
  }
  if (f.dataset.xf) { e.preventDefault(); xSubmit(f); }
});
function refreshAfter() { if (!$('#vDiary').hidden) A.loadDay(); else if (!$('#vClients').hidden) A.searchClients(); else if (!$('#vExtras').hidden) extras(); }

// ================= Extras tab =================
const TABS = [['vouchers', 'Gift vouchers', 'vouchers'], ['packages', 'Packages', 'packages'], ['offers', 'Offers', 'offers'], ['shop', 'Shop', 'shop'], ['forms', 'Forms', 'forms'], ['waitlist', 'Waiting list', 'waitlist']];
const GROUPS = [['sell', 'Sell', ['vouchers', 'packages', 'shop', 'offers']], ['clients', 'Clients', ['forms', 'waitlist']]];
async function extras() {
  const box = $('#xBox'); try { xPop(null); } catch (e) {}
  if (!(await ready())) { box.innerHTML = '<p class="empty">These extras need a one-off database update (17_extras.sql). Ask JE Design to switch them on.</p>'; return; }
  const tabs = TABS.filter(t => (!t[2] || feat(t[2])) && (t[0] !== 'packages' || feat('vouchers')));
  const groups = GROUPS.map(g => [g[0], g[1], tabs.filter(t => g[2].indexOf(t[0]) >= 0)]).filter(g => g[2].length);
  if (!tabs.some(t => t[0] === X.tab)) X.tab = tabs[0][0];
  const cur = groups.filter(g => g[2].some(t => t[0] === X.tab))[0] || groups[0];
  box.innerHTML = (groups.length > 1 ? `<div class="xgroups" role="group" aria-label="Extras">${groups.map(g => `<button type="button" data-xgrp="${g[0]}" aria-pressed="${g === cur}"><b>${g[1]}</b><span>${g[2].map(t => t[1]).join(' · ')}</span></button>`).join('')}</div>` : '')
    + `<div class="subtabs xtabs" role="group" aria-label="${esc(cur[1])}">${cur[2].map(t => `<button type="button" data-xtab="${t[0]}" aria-pressed="${X.tab === t[0]}">${t[1]}</button>`).join('')}</div><div id="xIn"><p class="empty">Loading…</p></div>`;
  const fn = { shop: () => window.LBG ? LBG.shopAdmin() : Promise.resolve('<p class="empty">Loading…</p>'), vouchers: xVouchers, packages: xPackages, offers: xOffers, forms: xForms, waitlist: xWaitlist, import: xImport, google: xGoogle }[X.tab];
  $('#xIn').innerHTML = await fn();
  if (X.tab === 'offers') offerPreview();
}
document.addEventListener('click', e => { const g = e.target.closest && e.target.closest('[data-xgrp]'); if (!g) return; const grp = GROUPS.filter(x => x[0] === g.dataset.xgrp)[0]; const first = TABS.filter(t => grp[2].indexOf(t[0]) >= 0 && (!t[2] || feat(t[2])))[0]; if (first) { X.tab = first[0]; extras(); } });
// Import clients lives in Settings now
async function importBox() { const el = document.getElementById('setImp'); if (!el) return; if (!(await ready())) { el.innerHTML = ''; return; } el.innerHTML = xImport(); }
const fld = (label, inner, cls) => `<label${cls ? ' class="' + cls + '"' : ''}><span>${label}</span>${inner}</label>`;


// ===== Two-pane pages + pop-ups shared by Sell pages =====
const popBox = (name, title, body, wide) => `<div class="fxn xpop${wide ? ' wide' : ''}" data-pop="${esc(name)}" hidden role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="pf-h"><b>${esc(title)}</b><button type="button" class="pf-x" aria-label="Close">✕</button></div>${body}</div>`;
function xPop(name) {
  let bg = document.querySelector('.xpop-bg');
  if (!bg) { bg = document.createElement('div'); bg.className = 'pf-bg xpop-bg'; bg.hidden = true; document.body.appendChild(bg); bg.addEventListener('click', () => xPop(null)); }
  let el = null; $$('#xBox .xpop[data-pop]').forEach(p => { const on = !!name && p.dataset.pop === name; p.hidden = !on; if (on) el = p; });
  const on = !!el; bg.hidden = !on; requestAnimationFrame(() => bg.classList.toggle('on', on));
  document.body.classList.toggle('pf-open', on || !!document.querySelector('details.fx-card[open],#addForm:not([hidden]),#payForm:not([hidden]),#takeBox:not([hidden]),#xBox .fxn:not(.xpop):not([hidden])'));
  if (on) { el.scrollTop = 0; if (matchMedia('(hover: hover) and (pointer: fine)').matches) setTimeout(() => { const i = el.querySelector('input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=file]),textarea'); if (i) try { i.focus({ preventScroll: true }); } catch (x) {} }, 60); }
}
window.xPop = xPop;
const ini2 = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const stepper = (name, val, min, max) => `<div class="sx-step"><button type="button" data-sxstep="-1" aria-label="Less">−</button><input name="${name}" type="number" min="${min}" max="${max}" value="${val}" inputmode="numeric"><button type="button" data-sxstep="1" aria-label="More">+</button></div>`;
const chipsR = (name, opts, cur) => `<div class="sx-chips">${opts.map(o => `<label><input type="radio" name="${name}" value="${esc(o[0])}"${String(o[0]) === String(cur) ? ' checked' : ''}><span>${esc(o[1])}</span></label>`).join('')}</div>`;
document.addEventListener('click', e => {
  if (!e.target.closest) return;
  const o = e.target.closest('#xBox [data-popopen]'); if (o) { xPop(o.dataset.popopen); return; }
  if (e.target.closest('#xBox .xpop .pf-x')) { xPop(null); return; }
  const st = e.target.closest('#xBox [data-sxstep]'); if (st) { const i = st.parentNode.querySelector('input'); const v = Math.max(+i.min || 0, Math.min(+i.max || 9999, (+i.value || 0) + +st.dataset.sxstep)); i.value = v; return; }
  const am = e.target.closest('#xBox [data-sxamt]'); if (am) { const f = am.closest('form'); f.amount.value = am.dataset.sxamt; $$('[data-sxamt]', f).forEach(b => b.classList.toggle('on', b === am)); return; }
  const tp = e.target.closest('#xBox [data-oftpl]'); if (tp) { const f = tp.closest('form'), T = OFTPL[+tp.dataset.oftpl]; f.subject.value = T[1]; f.body.value = T[2]; f.body.dispatchEvent(new Event('input', { bubbles: true })); $$('[data-oftpl]', f).forEach(b => b.classList.toggle('on', b === tp)); return; }
});
document.addEventListener('input', e => { const f = e.target.closest && e.target.closest('#xBox form[data-xf="sellv"]'); if (f && e.target.name === 'amount') $$('[data-sxamt]', f).forEach(b => b.classList.toggle('on', b.dataset.sxamt === String(+e.target.value))); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('#xBox .xpop:not([hidden])')) xPop(null); });
addEventListener('hashchange', () => xPop(null));
const OFTPL = [['Quiet day', '20% off this Tuesday', "We've got a few spaces this Tuesday. Book any treatment that day and get 20% off. Book online!"], ['New treatment', 'Something new on the menu', "We've just added a new treatment and we'd love you to try it. Book online now and be one of the first!"], ['Last-minute space', 'A space just opened up', "A space has just opened up this week. Fancy it? Book online before it goes!"], ['Treat yourself', 'Time for a treat?', "It's been a while! Book in this month and we'll add a little extra to make it worth it. See you soon."]];

async function xVouchers() {
  const r = await sb.from('vouchers').select('*').order('created_at.desc').limit(300);
  const list = (r.data || []).filter(v => v.status !== 'pending');
  const ids = list.map(v => v.id), uses = ids.length ? await sb.from('voucher_uses').select('*').in('voucher_id', ids.slice(0, 300)).order('created_at.desc') : { data: [] };
  const U = (uses && uses.data) || [];
  const today = todayStr(), mon = today.slice(0, 7);
  const isExp = v => v.status === 'active' && v.expires_on && v.expires_on < today;
  const live = list.filter(v => v.status === 'active' && !isExp(v)), out = live.reduce((t, v) => t + (+v.balance || 0), 0);
  const soldMonth = list.filter(v => String(v.paid_at || v.created_at).slice(0, 7) === mon).reduce((t, v) => t + (+v.amount || 0), 0);
  const exp = new Date(); exp.setMonth(exp.getMonth() + (+S.cfg.voucher_months || 12));
  const fil = X.vfil || 'active', shown = list.filter(v => fil === 'all' || (fil === 'active' ? v.status === 'active' && !isExp(v) : fil === 'used' ? v.status === 'used' || (v.status === 'active' && +v.balance <= 0) : isExp(v) || v.status === 'cancelled'));
  const ST = v => isExp(v) ? ['Expired', 'off'] : ({ active: ['Active', 'ok'], used: ['Used up', ''], cancelled: ['Cancelled', 'off'] }[v.status] || [v.status, '']);
  const amts = String(S.cfg.voucher_amounts || '25,50,75,100').split(',').map(x => +x).filter(x => x > 0);
  const cnt = k => list.filter(v => k === 'all' || (k === 'active' ? v.status === 'active' && !isExp(v) : k === 'used' ? v.status === 'used' || (v.status === 'active' && +v.balance <= 0) : isExp(v) || v.status === 'cancelled')).length;
  const card = v => { const vu = U.filter(u => u.voucher_id === v.id), st = ST(v), pc = +v.amount ? Math.round((+v.balance || 0) / +v.amount * 100) : 0;
    return `<div class="vx-c${st[1] === 'ok' ? '' : ' off'}"><span class="vx-ic">${BK.icon('gift', 18)}</span>
      <div class="vx-m"><span class="vx-top"><b class="vx-code">${esc(v.code)}</b><span class="xb ${st[1] === 'ok' ? 'xb-ok' : ''}">${st[0]}</span></span><small>${[v.to_name ? 'For ' + esc(v.to_name) : '', v.buyer_name ? 'from ' + esc(v.buyer_name) : ''].filter(Boolean).join(' · ') || '&nbsp;'}</small><small>${v.source === 'online' ? 'Bought online' : 'Sold by ' + esc(v.created_by_name || 'the salon')} · ${esc(shortDate(String(v.paid_at || v.created_at).slice(0, 10)))}${v.expires_on ? ' · expires ' + esc(shortDate(v.expires_on)) : ''}</small></div>
      <div class="vx-v"><b>${esc(money(v.balance))}</b><small>left of ${esc(money(v.amount))}</small><span class="shbar"><i style="width:${pc}%"></i></span></div>
      <div class="vx-r"><div class="vx-bt">${vu.length ? `<button type="button" class="ab ab-ns" data-xvhist="${esc(v.id)}" aria-expanded="false">History (${vu.length})</button>` : ''}<a class="ab ab-ns" href="voucher.html?t=${esc(v.token)}" target="_blank" rel="noopener">Print</a></div></div>
      <ul class="vx-ul" id="vh-${esc(v.id)}" hidden>${vu.map(u => `<li><b>${esc(money(u.amount))} taken off</b> by ${esc(u.created_by_name || 'the salon')} · ${esc(stamp(u.created_at))}${u.note ? ` · “${esc(u.note)}”` : ''}</li>`).join('')}<li class="vx-first"><b>${esc(money(v.amount))} voucher created</b> · ${v.source === 'online' ? 'bought online' : 'sold by ' + esc(v.created_by_name || 'the salon')} · ${esc(stamp(v.paid_at || v.created_at))}</li></ul></div>`; };
  const sellForm = `<form data-xf="sellv" class="sx-f"><div class="sx-fl"><span>Amount</span><div class="sx-amts">${amts.map(a => `<button type="button" data-sxamt="${a}">£${a}</button>`).join('')}</div><label class="sx-other">Or another amount<span class="sx-pd"><i>£</i><input name="amount" inputmode="decimal" required placeholder="0"></span></label></div>
    <div class="grid2">${fld('Bought by', '<input name="buyer_name" maxlength="80" required autocomplete="off">')}${fld('Who it\'s for <span class="opt">optional</span>', '<input name="to_name" maxlength="80" autocomplete="off">')}${fld('Their email <span class="opt">optional</span>', '<input name="buyer_email" type="email" autocomplete="off">')}${fld('Expires', `<input name="expires_on" type="date" value="${exp.toISOString().slice(0, 10)}">`)}</div>
    ${fld('Message on the voucher <span class="opt">optional</span>', '<input name="message" maxlength="300" placeholder="e.g. Happy birthday!">')}
    <div class="savebar"><button class="primary">Create voucher</button><span class="msg"></span></div><p class="small sx-note">It opens ready to print or send.</p></form>`;
  const useForm = `<form data-xf="redeem" class="sx-f">${fld('Voucher code', '<input name="code" maxlength="20" autocapitalize="characters" required autocomplete="off" class="vx-in" placeholder="e.g. K7PQ2M9A">')}
    <div class="grid2">${fld('Amount to take off', '<span class="sx-pd"><i>£</i><input name="amount" inputmode="decimal" required placeholder="0"></span>')}${fld('What for? <span class="opt">optional</span>', '<input name="note" maxlength="120" placeholder="e.g. Cut & blow-dry">')}</div>
    <div class="savebar"><button class="primary">Take off voucher</button><span class="msg"></span></div></form>`;
  return `<div class="wlh"><aside class="fxh-l"><div class="fxh-lh"><b>Gift vouchers</b><small>Sell them here or online. Clients spend them on anything.</small></div>
    <div class="fxh-st"><span><b>${live.length}</b><small>active</small></span><span><b>${esc(money(out))}</b><small>to spend</small></span><span><b>${esc(money(soldMonth))}</b><small>sold this month</small></span></div>
    <div class="sx-btns"><button type="button" class="fxh-add sx-main" data-popopen="sellv">${BK.icon('plus', 18)} Sell a voucher</button><button type="button" class="fxh-add" data-popopen="redeem">${BK.icon('check', 18)} Use a voucher</button></div>
    <div class="wl-how"><p class="fxh-g">Selling online</p>
      <p class="sx-p">${feat('payments') ? 'Clients can buy vouchers on your website and get them by email straight away.' : 'Online voucher sales come with card payments.'}</p>
      <p class="sx-p">Amounts: ${amts.map(a => '£' + a).join(', ')} · last ${+S.cfg.voucher_months || 12} months</p>
      ${feat('payments') ? `<a class="wl-see" href="vouchers.html" target="_blank" rel="noopener">See your vouchers page ${BK.icon('share', 14)}</a>` : ''}
      <a class="wl-see" href="#settings" data-hubgo="vch">Change amounts and expiry ›</a></div></aside>
  <section class="fxh-r"><div class="wl-hd"><h3>Vouchers</h3><div class="fxh-sw">${[['active', 'Active'], ['used', 'Used up'], ['expired', 'Expired'], ['all', 'All']].map(x => `<button type="button" data-xvfil="${x[0]}" class="${fil === x[0] ? 'on' : ''}">${x[1]} ${cnt(x[0])}</button>`).join('')}</div></div>
    ${shown.length ? `<div class="vx-l">${shown.map(card).join('')}</div>` : `<div class="wl-empty"><span class="wl-ei">${BK.icon('gift', 28)}</span><b>No ${fil === 'all' ? '' : esc(fil === 'used' ? 'used up' : fil) + ' '}vouchers</b><p>${fil === 'active' ? 'Vouchers you sell here or clients buy online show up here.' : 'Nothing here yet.'}</p>${fil === 'active' ? `<button type="button" class="ab ab-pay" data-popopen="sellv">${BK.icon('plus', 16)} Sell a voucher</button>` : ''}</div>`}</section></div>
  ${popBox('sellv', 'Sell a voucher', sellForm, true)}${popBox('redeem', 'Use a voucher', useForm)}`;
}
const monthLabel = m => new Date(m + '-01T12:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('[data-xvfil],[data-xvhist]'); if (!t) return;
  if (t.dataset.xvfil) { X.vfil = t.dataset.xvfil; extras(); return; }
  const row = document.getElementById('vh-' + t.dataset.xvhist); if (row) { row.hidden = !row.hidden; t.setAttribute('aria-expanded', String(!row.hidden)); }
});
async function xPackages() {
  const r = await sb.from('packages').select('*').order('sort').order('name');
  X.pkgList = r.data || [];
  const sold = await sb.from('client_packages').select('*').neq('status', 'pending').order('created_at.desc').limit(200);
  const svcOpts = s => S.services.map(x => `<option value="${esc(x.id)}"${s === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
  const sv = id => S.services.filter(x => x.id === id)[0];
  const vd = p => p ? +p.valid_days || 365 : 365, VD = [[183, '6 months'], [365, '1 year'], [548, '18 months'], [730, '2 years']];
  const form = (p, isNew) => `<form data-xf="pkg"${p ? ` data-id="${esc(p.id)}"` : ''} class="sx-f">${fld('Name', `<input name="name" value="${esc(p ? p.name : '')}" required maxlength="80" placeholder="e.g. Course of 6 lash lifts" autocomplete="off">`)}
    ${fld('Treatment', `<select name="service_id"><option value="">Any treatment</option>${svcOpts(p ? p.service_id : '')}</select>`)}
    <div class="grid2"><div class="sx-fl"><span>Sessions</span>${stepper('sessions', p ? p.sessions : 6, 2, 50)}</div>${fld('Price for the whole course', `<span class="sx-pd"><i>£</i><input name="price" inputmode="decimal" value="${p ? esc(p.price) : ''}" required placeholder="0"></span>`)}</div>
    <div class="sx-fl"><span>Use within</span>${chipsR('valid_days', VD.some(x => x[0] === vd(p)) ? VD : VD.concat([[vd(p), Math.round(vd(p) / 30.4) + ' months']]), vd(p))}</div>
    ${fld('Short description <span class="opt">optional</span>', `<input name="description" value="${esc(p ? p.description : '')}" maxlength="160" placeholder="e.g. 6 for the price of 5">`)}
    <div class="pk-tg"><label class="fx-pick"><input type="checkbox" name="active"${!p || p.active ? ' checked' : ''}><span>On sale</span></label><label class="fx-pick"><input type="checkbox" name="online"${!p || p.online ? ' checked' : ''}><span>Sell on the website</span></label></div>
    <div class="savebar"><button class="primary">${isNew ? 'Add package' : 'Save changes'}</button>${p ? `<button type="button" class="ab ab-cx" data-xpkgdel="${esc(p.id)}">Delete</button>` : ''}<span class="msg"></span></div></form>`;
  const item = p => { const each = p.sessions ? (+p.price || 0) / p.sessions : 0;
    return `<button type="button" class="fxh-i" data-popopen="pkg-${esc(p.id)}"><span class="fxh-ic pk-n">${p.sessions}×</span><span class="fxh-t"><b>${esc(p.name)}</b><small>${esc(money(p.price))} · ${esc(money(each))} a session</small></span><em class="fxh-on${p.active ? '' : ' off'}">${p.active ? 'On sale' : 'Off'}</em></button>`; };
  const S2 = sold.data || [], act = S2.filter(x => x.status === 'active');
  const sc = x => `<div class="pk-c2${x.status === 'active' ? '' : ' off'}"><span class="wl-av">${esc(ini2(x.client_name || 'Client'))}</span>
    <div class="wl-t"><b>${esc(x.client_name || 'Client')}</b><small>${esc(x.name)} · ${esc(money(x.price))}</small><small>${x.source === 'online' ? 'Bought online' : 'Sold by ' + esc(x.created_by_name || 'the salon')}${x.expires_on ? ' · use by ' + esc(shortDate(x.expires_on)) : ''}</small></div>
    <div class="pk-left"><span class="pk-dots" aria-label="${x.sessions_left} of ${x.sessions_total} left">${Array.from({ length: x.sessions_total }, (_, k) => `<i class="${k < x.sessions_total - x.sessions_left ? 'u' : ''}"></i>`).join('')}</span><small>${x.sessions_left} of ${x.sessions_total} left</small></div>
    ${x.status === 'active' ? `<button type="button" class="ab ab-pay" data-xusepkg="${esc(x.id)}">Use a session</button>` : '<span class="xb">Used up</span>'}</div>`;
  return `<div class="wlh"><aside class="fxh-l"><div class="fxh-lh"><b>Packages</b><small>A course of the same treatment, paid upfront.</small></div>
    <div class="fxh-st"><span><b>${X.pkgList.filter(p => p.active).length}</b><small>on sale</small></span><span><b>${act.length}</b><small>in use</small></span><span><b>${S2.length}</b><small>sold</small></span></div>
    <button type="button" class="fxh-add" data-popopen="pkg-new">${BK.icon('plus', 18)} New package</button>
    ${X.pkgList.length ? `<div class="fxh-ls"><p class="fxh-g">Your packages</p>${X.pkgList.map(item).join('')}</div>` : ''}
    <div class="wl-how"><p class="fxh-g">How clients get them</p><p class="sx-p">Sell one from a client's record on the Clients page.${feat('payments') ? ' Clients can also buy them on your vouchers page.' : ''}</p><p class="sx-p">Each visit, tap <b>Use a session</b> and the count goes down.</p>${feat('payments') ? `<a class="wl-see" href="vouchers.html" target="_blank" rel="noopener">See it online ${BK.icon('share', 14)}</a>` : ''}</div></aside>
  <section class="fxh-r"><div class="wl-hd"><h3>Sold packages</h3>${S2.length ? `<span>${act.length} in use</span>` : ''}</div>
    ${S2.length ? `<div class="vx-l">${act.concat(S2.filter(x => x.status !== 'active')).map(sc).join('')}</div>` : `<div class="wl-empty"><span class="wl-ei">${BK.icon('repeat', 28)}</span><b>None sold yet</b><p>${X.pkgList.length ? 'When a client buys a package it shows here with how many sessions they have left.' : 'Make your first package, like 6 sessions for the price of 5, then sell it from a client’s record.'}</p>${X.pkgList.length ? '' : `<button type="button" class="ab ab-pay" data-popopen="pkg-new">${BK.icon('plus', 16)} New package</button>`}</div>`}</section></div>
  ${popBox('pkg-new', 'New package', form(null, true), true)}${X.pkgList.map(p => popBox('pkg-' + p.id, 'Edit: ' + p.name, form(p), true)).join('')}`;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-xpkgdel]'); if (!b) return;
  if (!confirm('Delete this package? Clients who bought it keep their sessions.')) return;
  const r = await sb.from('packages').delete().eq('id', b.dataset.xpkgdel); if (r.error) alert(errMsg(r.error)); else extras();
});
async function xOffers() {
  const tl = await sb.rpc('texts_left'), t = tl.data || {};
  const h = await sb.from('offers').select('*').order('created_at.desc').limit(30);
  const n = await sb.from('client_profiles').select('key').eq('marketing', true).limit(5000);
  const H = h.data || [], yes = (n.data || []).length, left = t.cap ? Math.max(0, t.cap - (t.used || 0)) : null;
  const form = `<form data-xf="offer" class="sx-f"><div class="sx-fl"><span>Start from an idea <span class="opt">optional</span></span><div class="sx-tpl">${OFTPL.map((x, i) => `<button type="button" data-oftpl="${i}">${esc(x[0])}</button>`).join('')}</div></div>
    <div class="sx-fl"><span>Send to</span>${chipsR('audience', [['all', 'Everyone who said yes'], ['recent', 'Clients from the last 6 months']], 'all')}</div>
    <div class="sx-fl"><span>Send by</span>${chipsR('channel', [['email', 'Email (free)'], ['text', 'Text'], ['both', 'Email, or text if no email']], 'email')}</div>
    ${fld('Email subject', '<input name="subject" maxlength="120" placeholder="e.g. 20% off brows this week" autocomplete="off">')}
    <label>Message<textarea name="body" rows="5" maxlength="1500" placeholder="e.g. We've got a few gaps on Tuesday and Wednesday – 20% off any brow treatment. Book online!" required></textarea><span class="small" id="ofLen"></span></label>
    <p class="sx-prev" id="ofPrev">Working out who it goes to…</p>
    <div class="savebar"><button class="primary">Send</button><span class="msg"></span></div></form>`;
  const card = o => `<div class="of-c"><span class="vx-ic">${BK.icon('message', 18)}</span><div class="of-m"><b>${esc(o.subject || o.body.slice(0, 60))}</b><small>${esc(stamp(o.created_at))}</small>${o.body ? `<p>${esc(o.body)}</p>` : ''}</div><div class="of-n"><span><b>${o.emailed || 0}</b> emailed</span><span><b>${o.texted || 0}</b> texted</span></div></div>`;
  return `<div class="wlh"><aside class="fxh-l"><div class="fxh-lh"><b>Offers</b><small>Send a deal to clients who said yes to offers.</small></div>
    <div class="fxh-st"><span><b>${yes}</b><small>said yes</small></span><span><b>${H.length}</b><small>sent</small></span><span><b>${left === null ? '–' : left}</b><small>texts left</small></span></div>
    <button type="button" class="fxh-add sx-main" data-popopen="offer">${BK.icon('plus', 18)} New offer</button>
    <div class="wl-how"><p class="fxh-g">Good to know</p><p class="sx-p">Clients tick “Send me offers” when they book, or you can tick it on their record if they’ve told you.</p><p class="sx-p">Every message has an unsubscribe link. Emails are free.</p>${t.on ? `<p class="sx-p">Texts this month: <b>${t.used || 0}${t.cap ? ' of ' + t.cap : ''}</b>. Offer texts count towards this.</p>` : ''}</div></aside>
  <section class="fxh-r"><div class="wl-hd"><h3>Sent offers</h3>${H.length ? `<span>${H.length}</span>` : ''}</div>
    ${H.length ? `<div class="vx-l">${H.map(card).join('')}</div>` : `<div class="wl-empty"><span class="wl-ei">${BK.icon('message', 28)}</span><b>No offers sent yet</b><p>Got a quiet day coming up or a new treatment? Send ${yes ? 'your ' + yes + ' client' + (yes === 1 ? '' : 's') : 'clients'} a deal and fill the gaps.</p><button type="button" class="ab ab-pay" data-popopen="offer">${BK.icon('plus', 16)} New offer</button></div>`}</section></div>
  ${popBox('offer', 'New offer', form, true)}`;
}
async function offerPreview() {
  const f = $('form[data-xf="offer"]'); if (!f) return;
  const r = await callFn('offers', { action: 'preview', audience: f.audience.value, channel: f.channel.value });
  const p = $('#ofPrev'); if (!p) return;
  if (r.error) { p.textContent = r.error; return; }
  p.innerHTML = `This will send <b>${r.emails} email${r.emails === 1 ? '' : 's'}</b> and <b>${r.texts} text${r.texts === 1 ? '' : 's'}</b>.${!r.can_email && f.channel.value !== 'text' ? ' Email isn\'t set up for your site yet, so only texts can go out. Ask JE Design to set it up.' : ''}`;
}
document.addEventListener('change', e => { if (e.target.closest && e.target.closest('form[data-xf="offer"]') && /audience|channel/.test(e.target.name)) offerPreview(); });
document.addEventListener('input', e => { if (e.target.name === 'body' && e.target.closest('form[data-xf="offer"]')) { const n = e.target.value.length, parts = n <= 160 ? 1 : Math.ceil(n / 153); $('#ofLen').textContent = n + ' characters' + (n > 160 ? ` · each text counts as ${parts} texts` : ''); } });
async function callFn(fn, body) {
  const r = await sb.functions.invoke(fn, { body });
  let d = r.data;
  if (r.error && r.error.context) { try { d = await r.error.context.json(); } catch (x) { d = { error: 'That didn’t work (' + r.error.context.status + ')' }; } }
  else if (r.error) d = { error: errMsg(r.error) };
  return d || { error: 'No reply' };
}

// One question in the form builder: drag (or the arrows) to reorder
const QT = { yesno: 'Yes / no', choice: 'Pick one', text: 'Short answer', long: 'Long answer', date: 'Date' };
const qRow = q => `<div class="xq" draggable="true"><span class="xq-h" aria-hidden="true" title="Drag to move">⋮⋮</span>
  <div class="xq-m"><input data-q="label" value="${esc(q.label || '')}" placeholder="Type your question, e.g. Any allergies?" aria-label="Question">
    <div class="xq-o"><select data-q="type" aria-label="Answer type">${Object.keys(QT).map(k => `<option value="${k}"${(q.type || 'yesno') === k ? ' selected' : ''}>${QT[k]}</option>`).join('')}</select>
      <input data-q="options" class="xq-opts" value="${esc((q.options || []).join(', '))}" placeholder="Choices, split with commas" aria-label="Choices"${q.type === 'choice' ? '' : ' hidden'}>
      <label class="chkline"><input type="checkbox" data-q="required"${q.required !== false ? ' checked' : ''}> Must answer</label>
      <label class="chkline xq-w"${q.type === 'yesno' || !q.type ? '' : ' hidden'}><input type="checkbox" data-q="warn"${q.warn ? ' checked' : ''}> Flag if “yes”</label></div></div>
  <div class="xq-a"><button type="button" class="xq-b" data-xqmv="-1" aria-label="Move up">↑</button><button type="button" class="xq-b" data-xqmv="1" aria-label="Move down">↓</button><button type="button" class="xq-b xq-del" data-xqdel aria-label="Remove question">✕</button></div></div>`;
// What the client sees (read-only preview)
function formPreview(f) {
  const fq = q => { const req = q.required ? '' : ' <span class="opt">optional</span>';
    if (q.type === 'yesno') return `<fieldset class="fq"><legend>${esc(q.label)}${req}</legend><div class="yn"><label><input type="radio" name="p${esc(q.id)}"> Yes</label><label><input type="radio" name="p${esc(q.id)}"> No</label></div></fieldset>`;
    if (q.type === 'choice') return `<fieldset class="fq"><legend>${esc(q.label)}${req}</legend><div class="yn">${(q.options || []).map(o => `<label><input type="radio" name="p${esc(q.id)}"> ${esc(o)}</label>`).join('')}</div></fieldset>`;
    if (q.type === 'long') return `<label class="fq">${esc(q.label)}${req}<textarea rows="3"></textarea></label>`;
    if (q.type === 'date') return `<label class="fq">${esc(q.label)}${req}<input type="date"></label>`;
    return `<label class="fq">${esc(q.label)}${req}<input></label>`; };
  modal(`<div class="fprev"><span class="xb">Preview: this is what clients see</span><p class="card-h" style="margin-top:12px">${esc(f.name)}</p>${f.intro ? `<p>${esc(f.intro)}</p>` : ''}<form onsubmit="return false">${(f.questions || []).map(fq).join('')}<label class="fq">Type your full name to confirm your answers are true<input></label><button class="primary" type="button" disabled>Send</button></form></div>`);
}
async function xForms() {
  const L = await templates(), svc = id => (S.services.filter(s => s.id === id)[0] || {}).name;
  const resp = await sb.from('form_responses').select('id,template_id,template_name,signed_name,created_at,flagged,client_key').order('created_at.desc').limit(400);
  const R = resp.data || [], cnt = id => R.filter(r => r.template_id === id).length, flagged = R.filter(r => r.flagged).length;
  X.prevForms = L;
  const fil = X.ffil || 'all', shown = R.filter(r => fil === 'all' || (fil === 'flag' ? r.flagged : r.template_id === fil)).slice(0, 60);
  return `<div class="xcard fx-intro"><div><h3>Consultation forms</h3><p class="small">Clients get a link after booking (in their confirmation text and email). Pick which treatments need each form. Answers go on the client's record, and anything flagged shows in the diary.</p></div></div>
  <div class="fx-grid">${L.map(f => { const sv = (f.service_ids || []).map(svc).filter(Boolean), n = cnt(f.id);
    return `<details class="xcard fx-card${f.active ? '' : ' off'}"><summary><div class="fx-top"><span class="fx-ic" aria-hidden="true">${BK.icon('list', 20)}</span><div class="fx-t"><b>${esc(f.name)}</b><small>${(f.questions || []).length} question${(f.questions || []).length === 1 ? '' : 's'} · ${n} answer${n === 1 ? '' : 's'} · ${f.every_visit ? 'every visit' : 'valid ' + f.valid_days + ' days'}</small></div><span class="xb ${f.active ? 'xb-ok' : ''}">${f.active ? 'On' : 'Off'}</span></div>
      <div class="fx-chips">${sv.length ? sv.map(x => `<span class="fx-chip">${esc(x)}</span>`).join('') : '<span class="fx-none">Not linked to any treatment yet</span>'}</div>
      <div class="fx-acts"><span class="ab ab-ns fx-edit">Edit form</span><button type="button" class="ab ab-ns" data-xfprev="${esc(f.id)}">Preview</button></div></summary>
    <form data-xf="tmpl" data-id="${esc(f.id)}" class="stack fx-ed">
      <div class="grid2">${fld('Form name', `<input name="name" value="${esc(f.name)}" required maxlength="80">`)}<div class="fx-on"><label class="fx-pick"><input type="checkbox" name="active"${f.active ? ' checked' : ''}><span>Form switched on</span></label></div></div>
      ${fld('Intro <span class="opt">shown at the top for the client</span>', `<textarea name="intro" rows="2" maxlength="500">${esc(f.intro)}</textarea>`)}
      <fieldset class="xsvcs fx-svcs"><legend>Which treatments need it?</legend>${S.services.map(s => `<label class="fx-pick"><input type="checkbox" name="svc" value="${esc(s.id)}"${(f.service_ids || []).indexOf(s.id) >= 0 ? ' checked' : ''}><span>${esc(s.name)}</span></label>`).join('')}</fieldset>
      <div class="grid2"><label>How often<select name="every_visit"><option value="0"${!f.every_visit ? ' selected' : ''}>Once, then valid for…</option><option value="1"${f.every_visit ? ' selected' : ''}>Every visit</option></select></label>${fld('Valid for (days)', `<input name="valid_days" type="number" min="1" max="1095" value="${f.valid_days}">`)}</div>
      <div class="fx-qh"><b>Questions</b><small>Drag ⋮⋮ or use the arrows to reorder</small></div><div class="xqs">${(f.questions || []).map(qRow).join('')}</div>
      <button type="button" class="ab ab-ns fx-add" data-xqadd>+ Add a question</button>
      <div class="savebar"><button class="primary">Save form</button><button type="button" class="ab ab-ns" data-xfprevlive>Preview</button><button type="button" class="ab ab-cx" data-xtdel="${esc(f.id)}">Delete form</button><span class="msg"></span></div></form></details>`; }).join('')}
  <form data-xf="tmplnew" class="xcard fx-new"><span class="fx-ic" aria-hidden="true">+</span><input name="name" placeholder="New form, e.g. Waxing consultation" required maxlength="80" aria-label="New form name"><button class="primary">Add form</button></form></div>
  <div class="xcard fx-ans"><div class="fx-ah"><h3>Answers</h3><div class="subtabs" role="group" aria-label="Show"><button type="button" data-xffil="all" aria-pressed="${fil === 'all'}">All <span class="cn">${R.length}</span></button><button type="button" data-xffil="flag" aria-pressed="${fil === 'flag'}">Needs checking <span class="cn">${flagged}</span></button>${L.map(f => `<button type="button" data-xffil="${esc(f.id)}" aria-pressed="${fil === f.id}">${esc(f.name)}</button>`).join('')}</div></div>
    ${shown.length ? `<div class="mt-wrap"><table class="mtab"><thead><tr><th>Client</th><th>Form</th><th>Filled in</th><th></th><th></th></tr></thead><tbody>${shown.map(r => `<tr${r.flagged ? ' class="flag"' : ''}><td><b>${esc(r.signed_name)}</b></td><td>${esc(r.template_name)}</td><td class="mt-d">${esc(stamp(r.created_at))}</td><td>${r.flagged ? '<span class="xb xb-warn">⚠ Check answers</span>' : '<span class="fx-ok">✓ All fine</span>'}</td><td class="mt-r"><button type="button" class="ab ab-ns" data-xform="${esc(r.id)}">View</button></td></tr>`).join('')}</tbody></table></div>` : `<p class="small">${fil === 'flag' ? 'Nothing needs checking.' : 'No forms filled in yet.'}</p>`}</div>`;
}
document.addEventListener('change', e => {
  const t = e.target; if (!t.matches || !t.matches('.xq [data-q="type"]')) return;
  const q = t.closest('.xq'); $('.xq-opts', q).hidden = t.value !== 'choice'; $('.xq-w', q).hidden = t.value !== 'yesno';
});
// Drag to reorder questions
let dragQ = null;
document.addEventListener('dragstart', e => { const q = e.target.closest && e.target.closest('.xq'); if (!q) return; dragQ = q; q.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; });
document.addEventListener('dragend', () => { if (dragQ) dragQ.classList.remove('drag'); dragQ = null; });
document.addEventListener('dragover', e => { if (!dragQ) return; const q = e.target.closest && e.target.closest('.xq'); if (!q || q === dragQ || q.parentNode !== dragQ.parentNode) return; e.preventDefault(); const r = q.getBoundingClientRect(); q.parentNode.insertBefore(dragQ, e.clientY < r.top + r.height / 2 ? q : q.nextSibling); });
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('[data-xqmv],[data-xfprev],[data-xfprevlive],[data-xffil]'); if (!t) return;
  if (t.dataset.xqmv) { const q = t.closest('.xq'); if (t.dataset.xqmv === '-1' && q.previousElementSibling) q.parentNode.insertBefore(q, q.previousElementSibling); else if (t.dataset.xqmv === '1' && q.nextElementSibling) q.parentNode.insertBefore(q.nextElementSibling, q); return; }
  if (t.dataset.xfprev) { e.preventDefault(); const f = (X.prevForms || []).filter(x => x.id === t.dataset.xfprev)[0]; if (f) formPreview(f); return; }
  if (t.hasAttribute('data-xfprevlive')) { const fm = t.closest('form'); formPreview({ name: fm.name.value, intro: fm.intro.value, questions: readQs(fm) }); return; }
  if (t.dataset.xffil) { X.ffil = t.dataset.xffil; extras(); }
});
const readQs = f => $$('.xq', f).map((d, i) => ({ id: 'q' + (i + 1), label: $('[data-q="label"]', d).value.trim(), type: $('[data-q="type"]', d).value, options: $('[data-q="type"]', d).value === 'choice' ? $('[data-q="options"]', d).value.split(',').map(x => x.trim()).filter(Boolean).slice(0, 12) : undefined, required: $('[data-q="required"]', d).checked, warn: $('[data-q="type"]', d).value === 'yesno' && $('[data-q="warn"]', d).checked })).filter(q => q.label);
document.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.hasAttribute('data-xqadd')) { const box = $('.xqs', t.closest('form')); box.insertAdjacentHTML('beforeend', qRow({ type: 'yesno', required: true })); $('.xq:last-child input', box).focus(); return; }
  if (t.hasAttribute('data-xqdel')) { t.closest('.xq').remove(); return; }
  if (t.dataset.xtdel) { if (!confirm('Delete this form? Answers already given are kept.')) return; const r = await sb.from('form_templates').delete().eq('id', t.dataset.xtdel); if (r.error) alert(errMsg(r.error)); X.tmpl = null; extras(); return; }
  if (t.dataset.xwdel) { if (!confirm('Take them off the waiting list?')) return; const r = await sb.from('waitlist').delete().eq('id', t.dataset.xwdel); if (r.error) alert(errMsg(r.error)); extras(); return; }
});

async function xWaitlist() {
  const r = await sb.from('waitlist').select('*').gte('date', todayStr()).order('date').order('created_at');
  const L = r.data || [], svc = id => (S.services.filter(s => s.id === id)[0] || {}).name || 'Any treatment';
  const who = id => { const p = (S.team || []).find(x => x.id === id); return p ? p.name : ''; };
  const ini = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const sh = t => { const d = new Date(t), td = new Date(); const tm = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === td.toDateString() ? 'today ' + tm : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
  const days = [...new Set(L.map(w => w.date))], sent = L.filter(w => w.notified_at).length, today = todayStr();
  const dayName = d => { const t = new Date(today + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + 1); return d === today ? 'Today' : d === t.toISOString().slice(0, 10) ? 'Tomorrow' : new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); };
  const card = w => `<div class="wl-c${w.notified_at ? ' sent' : ''}"><span class="wl-av">${esc(ini(w.name))}</span><div class="wl-t"><b>${esc(w.name)}</b><small>${esc(svc(w.service_id))}${who(w.staff_id) ? ' · with ' + esc(who(w.staff_id)) : ''} · added ${esc(sh(w.created_at))}</small></div>
    <span class="wl-b${w.notified_at ? ' ok' : ''}">${w.notified_at ? BK.icon('check', 13) + ' Texted ' + esc(sh(w.notified_at)) : BK.icon('clock', 13) + ' Waiting'}</span>
    <div class="wl-a"><a class="ab ab-ns" href="tel:${esc(w.phone)}" title="${esc(w.phone)}">${BK.icon('phone', 15)} Call</a><button type="button" class="wl-x" data-xwdel="${esc(w.id)}" aria-label="Take ${esc(w.name)} off the list" title="Take off the list">✕</button></div></div>`;
  const ok = feat('waitlist'), show = [];
  { const t = new Date(today + 'T12:00:00Z'); for (let i = 0; show.length < 7 && i < 30; i++) { const d = new Date(t); d.setUTCDate(d.getUTCDate() + i); const ds = d.toISOString().slice(0, 10); if (typeof hoursFor === 'function' && !hoursFor(S.cfg, ds)) continue; show.push(ds); } }
  days.forEach(d => { if (show.indexOf(d) < 0) show.push(d); }); show.sort();
  return `<div class="wlh"><aside class="fxh-l"><div class="fxh-lh"><b>Waiting list</b><small>Clients who wanted a day that was fully booked.</small></div>
    <div class="fxh-st"><span><b>${L.length}</b><small>waiting</small></span><span><b>${days.length}</b><small>day${days.length === 1 ? '' : 's'}</small></span><span><b>${sent}</b><small>texted</small></span></div>
    <button type="button" class="fxh-add" data-wladd>${BK.icon('plus', 18)} Add someone</button>
    <div class="wl-how"><p class="fxh-g">How it works</p><ol>
      <li><span class="wl-n">1</span><div><b>A day fills up</b><small>Your booking page shows a “Join the waiting list” button on that day.</small></div></li>
      <li><span class="wl-n">2</span><div><b>Someone cancels</b><small>Everyone waiting for that day gets a text straight away.</small></div></li>
      <li><span class="wl-n">3</span><div><b>First to book gets it</b><small>No ringing round. The space fills itself.</small></div></li></ol>
      <a class="wl-see" href="book.html" target="_blank" rel="noopener">See your booking page ${BK.icon('share', 14)}</a></div></aside>
  <section class="fxh-r"><div class="wl-hd"><h3>Who’s waiting</h3><span>${L.length ? L.length + ' ' + (L.length === 1 ? 'person' : 'people') : 'Next 7 days'}</span></div>
    ${L.length ? '' : '<p class="wl-tip">Nobody’s waiting yet. When a day is fully booked, clients can join from your booking page and they’ll show up under that day.</p>'}
    ${show.map(d => { const g = L.filter(w => w.date === d); return `<div class="wl-day${g.length ? '' : ' none'}"><div class="wl-dh"><b>${esc(dayName(d))}</b><span>${g.length ? g.length + ' waiting' : ''}</span></div>${g.length ? g.map(card).join('') : `<div class="wl-nb"><span>Nobody waiting</span><button type="button" class="linkbtn" data-wladd data-wlpre="${d}">${BK.icon('plus', 14)} Add someone</button></div>`}</div>`; }).join('')}
    ${ok ? '' : '<p class="wl-off">The waiting list is switched off on your plan, so clients can’t join from the booking page.</p>'}</section></div>
  <div class="fxn wln" hidden role="dialog" aria-modal="true" aria-label="Add to the waiting list"><div class="pf-h"><b>Add to the waiting list</b><button type="button" class="pf-x" aria-label="Close">✕</button></div>${wlForm()}</div>`;
}
function wlForm() {
  const act = S.services.filter(s => s.active), days = [], t = new Date(todayStr() + 'T12:00:00Z');
  for (let i = 0; days.length < 21 && i < 60; i++) { const d = new Date(t); d.setUTCDate(d.getUTCDate() + i); const ds = d.toISOString().slice(0, 10); if (typeof hoursFor === 'function' && !hoursFor(S.cfg, ds)) continue; days.push(ds); }
  const team = (S.team || []).filter(p => p.active !== false && p.bookable !== false);
  return `<form data-wlform class="wl-f"><div class="grid2"><label>Name<input name="name" required maxlength="80" autocomplete="off"></label><label>Mobile<input name="phone" type="tel" inputmode="tel" required maxlength="30" autocomplete="off"></label></div>
    <div class="wl-fl"><span>Which day</span><input type="hidden" name="date" value=""><div class="wl-days">${days.map(d => { const x = new Date(d + 'T12:00:00Z'); return `<button type="button" data-wlday="${d}"><small>${x.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })}</small><b>${x.getUTCDate()}</b><small>${x.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}</small></button>`; }).join('')}</div></div>
    <div class="grid2"><label>Treatment<select name="service">${act.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></label>${team.length > 1 ? `<label>With<select name="staff"><option value="">Anyone</option>${team.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label>` : ''}</div>
    <div class="savebar"><button class="primary">Add to the waiting list</button><span class="msg"></span></div></form>`;
}
function wlPop(on) {
  const n = document.querySelector('#xBox .wln'); let bg = document.querySelector('.wln-bg');
  if (!bg) { bg = document.createElement('div'); bg.className = 'pf-bg wln-bg'; bg.hidden = true; document.body.appendChild(bg); bg.addEventListener('click', () => wlPop(false)); }
  on = !!(on && n); if (n) n.hidden = !on; bg.hidden = !on; requestAnimationFrame(() => bg.classList.toggle('on', on));
  document.body.classList.toggle('pf-open', on);
  if (on && matchMedia('(hover: hover) and (pointer: fine)').matches) setTimeout(() => { const i = n.querySelector('input[name=name]'); if (i) try { i.focus({ preventScroll: true }); } catch (x) {} }, 60);
}
document.addEventListener('click', e => {
  if (!e.target.closest) return;
  { const w = e.target.closest('#xBox [data-wladd]'); if (w) { wlPop(true); if (w.dataset.wlpre) { const b = document.querySelector('#xBox .wln [data-wlday="' + w.dataset.wlpre + '"]'); if (b) b.click(); } return; } }
  if (e.target.closest('#xBox .wln .pf-x')) { wlPop(false); return; }
  const d = e.target.closest('#xBox [data-wlday]'); if (d) { const f = d.closest('form'); f.date.value = d.dataset.wlday; $$('[data-wlday]', f).forEach(b => b.classList.toggle('on', b === d)); return; }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('#xBox .wln:not([hidden])')) wlPop(false); });
addEventListener('hashchange', () => wlPop(false));
document.addEventListener('submit', async e => {
  const f = e.target.closest && e.target.closest('form[data-wlform]'); if (!f) return; e.preventDefault();
  const m = $('.msg', f), name = f.name.value.trim(), phone = f.phone.value.trim();
  if (name.length < 2) { m.textContent = 'Add their name.'; return; }
  if (phone.replace(/\D/g, '').length < 10) { m.textContent = 'Add a mobile number so we can text them.'; return; }
  if (!f.date.value) { m.textContent = 'Pick which day they want.'; return; }
  m.textContent = 'Adding…';
  const r = await sb.from('waitlist').insert({ date: f.date.value, service_id: f.service.value || null, staff_id: f.staff && f.staff.value || null, name: name.slice(0, 80), phone: phone.slice(0, 30), email: '' });
  if (r.error) { m.textContent = errMsg(r.error); return; }
  wlPop(false); extras();
});

function xImport() {
  return `<div class="xcard"><h3>Import clients</h3><p class="small">Moving from Fresha, Booksy, Treatwell, Timely or Square? Export your client list from it as a CSV file (it’s usually under Clients → Export; if you get an Excel file, open it and Save As → CSV), then choose it here. We'll pick up names, mobile numbers, emails, birthdays and notes. Clients you import <b>won't</b> get offers unless they've said yes.</p>
    <label class="ab ab-pay upl">Choose CSV file<input type="file" accept=".csv,text/csv" id="xCsv" hidden></label><div id="xImp"></div></div>`;
}
function parseCSV(txt) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (q) { if (ch === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',' || ch === ';' || ch === '\t') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}
function clientKey(ph, nm, em) { const d = String(ph || '').replace(/\D/g, '').replace(/^44/, '0'), f = String(nm || '').trim().split(/\s+/)[0].toLowerCase(); return d ? 'p:' + d + '|' + f : em ? 'e:' + String(em).trim().toLowerCase() + '|' + f : 'n:' + String(nm || '').trim().toLowerCase(); }
document.addEventListener('change', async e => {
  if (e.target.id !== 'xCsv') return;
  const f = e.target.files[0]; if (!f) return;
  const rows = parseCSV(await f.text()); if (rows.length < 2) { $('#xImp').innerHTML = '<p class="msg">That file looks empty.</p>'; return; }
  const H = rows[0].map(h => h.trim().toLowerCase()), col = re => H.findIndex(h => re.test(h));
  const ci = { first: col(/^first|forename|given/), last: col(/^last|surname|family/), name: col(/^(full )?name$|client name|customer name/), phone: col(/mobile|phone|tel|cell|contact number/), email: col(/e-?mail/), notes: col(/note|comment|allerg/), birthday: col(/birth|dob/) };
  const get = (r, k) => ci[k] >= 0 ? String(r[ci[k]] || '').trim() : '';
  const list = rows.slice(1).map(r => {
    const name = get(r, 'name') || [get(r, 'first'), get(r, 'last')].filter(Boolean).join(' '), phone = get(r, 'phone'), email = get(r, 'email').toLowerCase();
    let bd = get(r, 'birthday').replace(/[T ].*$/, ''), m = bd.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
    bd = m ? (m[3].length === 2 ? '19' + m[3] : m[3]) + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : /^\d{4}-\d{2}-\d{2}$/.test(bd) ? bd : null;
    return { key: clientKey(phone, name, email), name, phone, email, notes: get(r, 'notes').slice(0, 3000), birthday: bd, imported: true };
  }).filter(c => c.name && (c.phone || c.email));
  const seen = {}, uniq = list.filter(c => !seen[c.key] && (seen[c.key] = 1));
  X.imp = uniq;
  const missing = ['name', 'phone', 'email'].filter(k => k === 'name' ? (ci.name < 0 && ci.first < 0) : ci[k] < 0);
  $('#xImp').innerHTML = `<p><b>${uniq.length} client${uniq.length === 1 ? '' : 's'}</b> found${rows.length - 1 - uniq.length > 0 ? ` (${rows.length - 1 - uniq.length} rows skipped: no name, number or email, or a duplicate)` : ''}.${missing.length ? ` <span class="msg">Couldn't find a column for: ${missing.join(', ')}.</span>` : ''}</p>
    <div class="xtable"><table class="ctable"><thead><tr><th>Name</th><th>Mobile</th><th>Email</th></tr></thead><tbody>${uniq.slice(0, 6).map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.phone)}</td><td>${esc(c.email)}</td></tr>`).join('')}</tbody></table></div>
    ${uniq.length ? `<div class="savebar"><button type="button" class="primary" id="xImpGo">Import ${uniq.length} client${uniq.length === 1 ? '' : 's'}</button><span class="msg" id="xImpMsg"></span></div>` : ''}`;
});
document.addEventListener('click', async e => {
  if (!e.target.closest('#xImpGo')) return;
  const b = e.target.closest('#xImpGo'), m = $('#xImpMsg'), L = X.imp || [];
  b.disabled = true; let done = 0;
  for (let i = 0; i < L.length; i += 200) {
    const r = await sb.from('client_profiles').upsert(L.slice(i, i + 200));
    if (r.error) { m.textContent = 'Stopped: ' + errMsg(r.error); b.disabled = false; return; }
    done += L.slice(i, i + 200).length; m.textContent = `Imported ${done} of ${L.length}…`;
  }
  m.textContent = `Done! ${done} clients imported. They're on the Clients tab.`;
});

function xGoogle() {
  return `<div class="xcard"><h3>Google reviews</h3><p class="small">After a client gives you 4 or 5 stars, we'll ask them to share it on Google too. More Google reviews = higher in local searches.</p>
    <form data-xf="google" class="stack">${fld('Your Google review link', `<input name="url" type="url" value="${esc(S.cfg.google_review_url || '')}" placeholder="https://g.page/r/…/review">`)}
    <p class="small">Find it in your <a href="https://business.google.com" target="_blank" rel="noopener">Google Business Profile</a>: tap <b>Ask for reviews</b> and copy the link.</p>
    <div class="savebar"><button class="primary">Save</button><span class="msg"></span></div></form></div>
    <div class="xcard"><h3>Voucher settings</h3><form data-xf="vset" class="grid2">${fld('Amounts shown online (£)', `<input name="amounts" value="${esc(S.cfg.voucher_amounts || '25,50,75,100')}" placeholder="25,50,75,100">`)}${fld('Vouchers last (months)', `<input name="months" type="number" min="1" max="60" value="${esc(S.cfg.voucher_months || 12)}">`)}<div class="full savebar"><button class="primary">Save</button><span class="msg"></span></div></form></div>`;
}

async function xSubmit(f) {
  const k = f.dataset.xf, m = $('.msg', f) || { textContent: '' }; m.textContent = 'Saving…';
  const fail = er => { m.textContent = errMsg(er).replace(/^.*?: /, ''); };
  if (k === 'redeem') {
    const r = await sb.rpc('use_voucher', { p_code: f.code.value.trim(), p_amount: +String(f.amount.value).replace(/[^0-9.]/g, ''), p_note: f.note.value.trim() });
    if (r.error) return fail(r.error);
    m.textContent = `Done. ${money(r.data)} left on ${f.code.value.trim().toUpperCase()}.`; f.reset(); return;
  }
  if (k === 'sellv') {
    const amt = +String(f.amount.value).replace(/[^0-9.]/g, ''); if (!(amt > 0)) { m.textContent = 'Enter an amount.'; return; }
    const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', code = Array.from(crypto.getRandomValues(new Uint8Array(8))).map(n => ABC[n % ABC.length]).join('');
    const r = await sb.from('vouchers').insert({ code, amount: amt, balance: amt, to_name: f.to_name.value.trim(), buyer_name: f.buyer_name.value.trim(), buyer_email: f.buyer_email.value.trim(), message: f.message.value.trim(), expires_on: f.expires_on.value || null, source: 'salon', status: 'active', paid_at: new Date().toISOString() }).select('token').single();
    if (r.error) return fail(r.error);
    toast('Voucher ' + code + ' created'); window.open('voucher.html?t=' + r.data.token, '_blank'); extras(); return;
  }
  if (k === 'pkg') {
    const row = { name: f.name.value.trim(), service_id: f.service_id.value || null, sessions: Math.max(2, Math.min(50, +f.sessions.value || 2)), price: +String(f.price.value).replace(/[^0-9.]/g, '') || 0, valid_days: +f.valid_days.value || 365, description: f.description.value.trim(), active: f.active.checked, online: f.online.checked };
    if (!(row.price > 0)) { m.textContent = 'Enter a price.'; return; }
    const r = f.dataset.id ? await sb.from('packages').update(row).eq('id', f.dataset.id) : await sb.from('packages').insert(row);
    if (r.error) return fail(r.error); toast('Saved'); extras(); return;
  }
  if (k === 'offer') {
    const body = { action: 'send', audience: f.audience.value, channel: f.channel.value, subject: f.subject.value.trim(), body: f.body.value.trim() };
    const pv = $('#ofPrev').textContent;
    if (!confirm('Send this now? ' + pv)) { m.textContent = ''; return; }
    m.textContent = 'Sending… (keep this page open)';
    const r = await callFn('offers', body);
    if (r.error) { m.textContent = r.error; return; }
    toast(`Sent: ${r.emailed} emails, ${r.texted} texts`); extras(); return;
  }
  if (k === 'tmpl') {
    const qs = readQs(f);
    if (qs.some(q => q.type === 'choice' && (q.options || []).length < 2)) { m.textContent = 'Give each “Pick one” question at least 2 choices.'; return; }
    const row = { name: f.name.value.trim(), intro: f.intro.value.trim(), service_ids: $$('input[name="svc"]:checked', f).map(x => x.value), every_visit: f.every_visit.value === '1', valid_days: +f.valid_days.value || 365, active: f.active.checked, questions: qs };
    if (!qs.length) { m.textContent = 'Add at least one question.'; return; }
    const r = await sb.from('form_templates').update(row).eq('id', f.dataset.id);
    if (r.error) return fail(r.error); X.tmpl = null; m.textContent = 'Saved ✓'; return;
  }
  if (k === 'tmplnew') {
    const r = await sb.from('form_templates').insert({ name: f.name.value.trim(), questions: [{ id: 'q1', label: 'Do you have any allergies?', type: 'yesno', required: true, warn: true }], sort: 99 });
    if (r.error) return fail(r.error); X.tmpl = null; extras(); return;
  }
  if (k === 'google' || k === 'vset') {
    const row = k === 'google' ? { google_review_url: f.url.value.trim() } : { voucher_amounts: f.amounts.value.replace(/[^0-9,]/g, '') || '25,50,75,100', voucher_months: Math.max(1, Math.min(60, +f.months.value || 12)) };
    if (k === 'google' && row.google_review_url && !/^https:\/\//.test(row.google_review_url)) { m.textContent = 'The link should start with https://'; return; }
    const r = await sb.from('settings').update(row).eq('id', 1); if (r.error) return fail(r.error);
    Object.assign(S.cfg, row); m.textContent = 'Saved ✓'; return;
  }
}

// ================= Reports tab (accountant pack – a £5/month add-on) =================
function periodOpts(now) {
  const o = [], d = new Date(now.slice(0, 7) + '-01T12:00:00Z');
  for (let i = 0; i < 24; i++) { const v = d.toISOString().slice(0, 7); o.push(['m:' + v, d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })]); d.setUTCMonth(d.getUTCMonth() - 1); }
  const q = [], y = +now.slice(0, 4), m = +now.slice(5, 7);
  for (let i = 0; i < 8; i++) { let qq = Math.ceil(m / 3) - i, yy = y; while (qq < 1) { qq += 4; yy--; } q.push(['q:' + yy + '-' + qq, 'Q' + qq + ' ' + yy + ' (' + ['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'][qq - 1] + ')']); }
  const ty = [], start = (m > 4 || (m === 4 && +now.slice(8, 10) >= 6)) ? y : y - 1;
  for (let i = 0; i < 4; i++) ty.push(['t:' + (start - i), 'Tax year ' + (start - i) + '/' + String(start - i + 1).slice(2) + ' (6 Apr – 5 Apr)']);
  return { m: o, q, t: ty };
}
function periodRange(v) {
  const k = v.slice(0, 1), x = v.slice(2);
  if (k === 'm') { const e = new Date(x + '-01T12:00:00Z'); e.setUTCMonth(e.getUTCMonth() + 1); e.setUTCDate(0); return [x + '-01', e.toISOString().slice(0, 10)]; }
  if (k === 'q') { const y = x.slice(0, 4), q = +x.slice(5), sm = (q - 1) * 3 + 1, e = new Date(Date.UTC(+y, sm + 2, 0, 12)); return [y + '-' + String(sm).padStart(2, '0') + '-01', e.toISOString().slice(0, 10)]; }
  return [x + '-04-06', (+x + 1) + '-04-05'];
}
async function reports() {
  const box = $('#rpBox');
  if (!feat('reports')) {
    const demo = !!(window.BOOKING_CONFIG || {}).DEMO;
    box.innerHTML = `<div class="xcard rp-offer"><h3>Accountant reports <span class="xb">Add-on · £5/month</span></h3>
      <p>Everything your accountant asks for, ready in one click: takings by month, quarter or tax year, what was paid online and in person, vouchers sold and used, packages, refunds and no-shows, broken down by treatment and by team member.</p>
      <ul class="rp-list"><li>Download a full accountant pack (CSV, opens in Excel)</li><li>Print or save a tidy summary as a PDF</li><li>Tax year and VAT-quarter totals worked out for you</li></ul>
      <a class="btn primary" href="https://je-design.co.uk/${demo ? 'pricing.html' : 'account.html?add=reports#plan'}" target="_blank" rel="noopener">${demo ? 'See pricing' : 'Add reports to my plan'}</a>
      <p class="small">${demo ? 'In the Max demo you can try it out.' : 'Added to your monthly bill. Cancel any time.'}</p></div>`;
    return;
  }
  const now = A.localNow(S.cfg.timezone).date, P = periodOpts(now);
  X.period = X.period || 'm:' + now.slice(0, 7);
  const grp = (lbl, L) => `<optgroup label="${lbl}">${L.map(o => `<option value="${o[0]}"${o[0] === X.period ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</optgroup>`;
  box.innerHTML = `<div class="xrow rp-bar"><label>Period <select id="rpMonth">${grp('Months', P.m)}${grp('Quarters', P.q)}${grp('Tax years', P.t)}</select></label><button type="button" class="ab ab-pay" id="rpCsv">Download accountant pack (CSV)</button><button type="button" class="ab ab-ns" id="rpPrint">Print / save as PDF</button></div><div id="rpOut"><p class="empty">Working it out…</p></div>`;
  const [from, to] = periodRange(X.period), lbl = ([].concat(P.m, P.q, P.t).filter(o => o[0] === X.period)[0] || [0, X.period])[1];
  const [bk, pay, vs, pk, vu] = await Promise.all([
    sb.from('bookings').select('*').gte('date', from).lte('date', to).order('date').order('start_min').limit(20000),
    sb.from('payments').select('*').gte('booking_date', from).lte('booking_date', to).limit(10000),
    X.ok ? sb.from('vouchers').select('*').gte('created_at', from + 'T00:00:00Z').lte('created_at', to + 'T23:59:59Z').limit(5000) : Promise.resolve({ data: [] }),
    X.ok ? sb.from('client_packages').select('*').gte('created_at', from + 'T00:00:00Z').lte('created_at', to + 'T23:59:59Z').limit(5000) : Promise.resolve({ data: [] }),
    X.ok ? sb.from('voucher_uses').select('*').gte('created_at', from + 'T00:00:00Z').lte('created_at', to + 'T23:59:59Z').limit(5000) : Promise.resolve({ data: [] })]);
  // Shop sales (24_grow.sql) – skipped quietly before then
  const po = feat('shop') ? await sb.from('product_orders').select('*').gte('paid_at', from + 'T00:00:00Z').lte('paid_at', to + 'T23:59:59Z').limit(5000) : { data: [] };
  const shopSold = ((po && po.data) || []).filter(o => o.status === 'paid' || o.status === 'collected'), shopIn = shopSold.reduce((t, o) => t + (+o.total || 0), 0);
  if (bk.error) { $('#rpOut').innerHTML = `<p class="empty">Couldn’t load: ${esc(errMsg(bk.error))}</p>`; return; }
  const B = bk.data || [], done = B.filter(b => b.status === 'done' || (b.status === 'booked' && b.date < now));
  const sum = (L, f) => L.reduce((t, x) => t + (+f(x) || 0), 0);
  const staffName = id => ((S.team || []).filter(p => p.id === id)[0] || {}).name || 'Unassigned';
  const group = (L, key) => { const m = {}; L.forEach(b => { const k = key(b); m[k] = m[k] || { n: 0, v: 0 }; m[k].n++; m[k].v += +b.price || 0; }); return Object.keys(m).map(k => [k, m[k].n, m[k].v]).sort((a, b) => b[2] - a[2]); };
  const takings = sum(done, b => b.price), paid = (pay.data || []).filter(p => p.status === 'paid'), paidOnline = sum(paid, p => p.amount);
  const vSold = (vs.data || []).filter(v => v.status !== 'pending' && v.status !== 'cancelled'), pSold = (pk.data || []).filter(p => p.status !== 'pending' && p.status !== 'cancelled'), vUsed = vu.data || [];
  const vIn = sum(vSold, v => v.amount), vOut = sum(vUsed, v => v.amount), pIn = sum(pSold, p => p.price);
  const inSalon = Math.max(0, takings - paidOnline - vOut);
  const cx = B.filter(b => b.status === 'cancelled').length, ns = B.filter(b => b.status === 'no_show');
  const byMonth = group(done, b => b.date.slice(0, 7)).sort((a, b) => a[0] < b[0] ? -1 : 1).map(r => [new Date(r[0] + '-01T12:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }), r[1], r[2]]);
  const bySvc = group(done, b => b.service_name), byStaff = S.staffOn ? group(done, b => staffName(b.staff_id)) : [];
  // Team performance: rebooking within 8 weeks, average spend, no-shows
  const endP = new Date(to + 'T12:00:00Z'); endP.setUTCDate(endP.getUTCDate() + 56);
  const later = await sb.from('bookings').select('client_key,date,status').gte('date', (() => { const d = new Date(to + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); })()).lte('date', endP.toISOString().slice(0, 10)).neq('status', 'cancelled').limit(20000);
  const visits = {}; B.concat((later && later.data) || []).forEach(b => { if (b.status === 'cancelled' || !b.client_key) return; (visits[b.client_key] = visits[b.client_key] || []).push(b.date); });
  const rebooked = b => { const d0 = new Date(b.date + 'T12:00:00Z'), lim = new Date(d0); lim.setUTCDate(lim.getUTCDate() + 56); return (visits[b.client_key] || []).some(d => d > b.date && new Date(d + 'T12:00:00Z') <= lim); };
  const kpi = L => { const d = L.filter(b => b.status === 'done' || (b.status === 'booked' && b.date < now)), t = sum(d, b => b.price), rb = d.filter(b => b.client_key && rebooked(b)).length;
    return { n: d.length, t, avg: d.length ? t / d.length : 0, rb: d.length ? Math.round(rb / d.length * 100) : 0, ns: L.filter(b => b.status === 'no_show').length, cx: L.filter(b => b.status === 'cancelled').length, cl: Object.keys(d.reduce((m, b) => { if (b.client_key) m[b.client_key] = 1; return m; }, {})).length }; };
  const teamIds = S.staffOn ? Object.keys(B.reduce((m, b) => { m[b.staff_id || '-'] = 1; return m; }, {})) : [];
  const team = teamIds.map(id => [staffName(id === '-' ? null : id), kpi(B.filter(b => (b.staff_id || '-') === id))]).sort((a, b) => b[1].t - a[1].t);
  const all = kpi(B);
  const tbl = (h, rows) => { const tot = rows.reduce((t, r) => t + r[2], 0) || 1; return rows.length ? `<div class="mt-wrap"><table class="mtab"><thead><tr><th>${h}</th><th class="mn">Appointments</th><th class="mn">Takings</th><th class="rp-shh">Share of takings</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(r[0])}</b></td><td class="mn">${r[1]}</td><td class="mn">${esc(money(r[2]))}</td><td class="rp-sh"><span class="shbar"><i style="width:${Math.round(r[2] / tot * 100)}%"></i></span><small>${Math.round(r[2] / tot * 100)}%</small></td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td class="mn">${rows.reduce((t, r) => t + r[1], 0)}</td><td class="mn">${esc(money(tot === 1 && !rows.reduce((t, r) => t + r[2], 0) ? 0 : tot))}</td><td></td></tr></tfoot></table></div>` : '<p class="small">Nothing yet.</p>'; };
  const stat = (v, l, c) => `<div${c ? ' class="' + c + '"' : ''}><b>${esc(v)}</b><span>${l}</span></div>`;
  $('#rpOut').innerHTML = `<h3 class="rp-title">${esc(S.cfg.business_name || '')} · ${esc(lbl)}</h3><p class="small rp-dates">${esc(from)} to ${esc(to)}</p>
    <h4 class="rp-gh">Money in</h4><div class="rp-stats">${stat(money(takings), 'treatment takings · ' + done.length + ' appointments', 'rp-lead')}${stat(money(paidOnline), 'paid online (deposits & payments)')}${stat(money(inSalon), 'paid in person (cash or card)')}${stat(money(vIn), vSold.length + ' voucher' + (vSold.length === 1 ? '' : 's') + ' sold')}${stat(money(vOut), 'paid with vouchers')}${stat(money(pIn), pSold.length + ' package' + (pSold.length === 1 ? '' : 's') + ' sold')}${shopSold.length ? stat(money(shopIn), shopSold.length + ' shop order' + (shopSold.length === 1 ? '' : 's') + ' (paid online)') : ''}</div><h4 class="rp-gh">Missed</h4><div class="rp-stats rp-miss">${stat(String(cx), 'cancellations')}${stat(String(ns.length), 'no-shows (' + money(sum(ns, b => b.price)) + ' missed)')}</div>
    <p class="small">Takings are the prices of completed appointments (“from £40” counts as £40). Voucher sales are money in, but they only become takings when they're spent: your accountant will treat them separately. “Paid in person” is takings minus online payments and vouchers.</p>
    <div class="xcard"><h3>Team performance</h3><p class="small" style="margin:0 0 8px">Rebooked = clients who booked again within 8 weeks. A good salon aims for 60%+.</p><div class="mt-wrap"><table class="mtab"><thead><tr><th>${team.length > 1 ? 'Team member' : ''}</th><th class="mn">Appointments</th><th class="mn">Clients</th><th class="mn">Takings</th><th class="mn">Average spend</th><th class="mn">Rebooked</th><th class="mn">No-shows</th></tr></thead><tbody>${(team.length > 1 ? team : [['Everyone', all]]).map(r => `<tr><td>${esc(r[0])}</td><td class="mn">${r[1].n}</td><td class="mn">${r[1].cl}</td><td class="mn">${esc(money(r[1].t))}</td><td class="mn">${esc(money(Math.round(r[1].avg * 100) / 100))}</td><td class="mn"><span class="kpi ${r[1].rb >= 60 ? 'ok' : r[1].rb >= 40 ? 'md' : 'lo'}">${r[1].rb}%</span></td><td class="mn">${r[1].ns}</td></tr>`).join('')}${team.length > 1 ? `<tr class="tot"><td><b>Everyone</b></td><td class="mn">${all.n}</td><td class="mn">${all.cl}</td><td class="mn">${esc(money(all.t))}</td><td class="mn">${esc(money(Math.round(all.avg * 100) / 100))}</td><td class="mn">${all.rb}%</td><td class="mn">${all.ns}</td></tr>` : ''}</tbody></table></div></div>
    ${byMonth.length > 1 ? `<div class="xcard"><h3>By month</h3>${tbl('Month', byMonth)}</div>` : ''}
    <div class="xcard"><h3>By treatment</h3>${tbl('Treatment', bySvc)}</div>`;
  const R = [];
  R.push([S.cfg.business_name || '', 'Accountant pack', lbl], ['From', from, 'To', to], []);
  R.push(['SUMMARY'], ['Treatment takings', takings.toFixed(2)], ['Paid online', paidOnline.toFixed(2)], ['Paid in person', inSalon.toFixed(2)], ['Vouchers sold', vIn.toFixed(2)], ['Paid with vouchers', vOut.toFixed(2)], ['Packages sold', pIn.toFixed(2)], ['Shop sales (paid online)', shopIn.toFixed(2)], ['Cancellations', cx], ['No-shows', ns.length], []);
  if (byMonth.length > 1) R.push(['BY MONTH'], ['Month', 'Appointments', 'Takings']), byMonth.forEach(r => R.push([r[0], r[1], r[2].toFixed(2)])), R.push([]);
  R.push(['TEAM PERFORMANCE'], ['Team member', 'Appointments', 'Clients', 'Takings', 'Average spend', 'Rebooked within 8 weeks %', 'No-shows']); (team.length > 1 ? team : []).concat([['Everyone', all]]).forEach(r => R.push([r[0], r[1].n, r[1].cl, r[1].t.toFixed(2), r[1].avg.toFixed(2), r[1].rb, r[1].ns])); R.push([]);
  R.push(['BY TREATMENT'], ['Treatment', 'Appointments', 'Takings']); bySvc.forEach(r => R.push([r[0], r[1], r[2].toFixed(2)])); R.push([]);
  if (byStaff.length > 1) { R.push(['BY TEAM MEMBER'], ['Team member', 'Appointments', 'Takings']); byStaff.forEach(r => R.push([r[0], r[1], r[2].toFixed(2)])); R.push([]); }
  R.push(['APPOINTMENTS'], ['Date', 'Time', 'Client', 'Treatment', 'Team member', 'Status', 'Price']); B.forEach(b => R.push([b.date, A.hm(b.start_min), b.name, b.service_name, S.staffOn ? staffName(b.staff_id) : '', b.status, (+b.price || 0).toFixed(2)])); R.push([]);
  R.push(['ONLINE PAYMENTS'], ['Paid on', 'Appointment date', 'Client', 'Note', 'Amount']); paid.forEach(p => R.push([String(p.paid_at || p.created_at).slice(0, 10), p.booking_date || '', p.client_name || '', p.note || '', (+p.amount).toFixed(2)])); R.push([]);
  R.push(['VOUCHERS SOLD'], ['Date', 'Code', 'Bought by', 'Amount', 'Source']); vSold.forEach(v => R.push([String(v.created_at).slice(0, 10), v.code, v.buyer_name, (+v.amount).toFixed(2), v.source])); R.push([]);
  R.push(['VOUCHERS USED'], ['Date', 'Amount', 'Note']); vUsed.forEach(v => R.push([String(v.created_at).slice(0, 10), (+v.amount).toFixed(2), v.note || ''])); R.push([]);
  R.push(['PACKAGES SOLD'], ['Date', 'Package', 'Client', 'Price', 'Source']); pSold.forEach(p => R.push([String(p.created_at).slice(0, 10), p.name, p.client_name, (+p.price).toFixed(2), p.source]));
  if (shopSold.length) { R.push([], ['SHOP SALES'], ['Paid on', 'Client', 'Items', 'Total', 'Status']); shopSold.forEach(o => R.push([String(o.paid_at).slice(0, 10), o.client_name, (o.items || []).map(i => (i.qty > 1 ? i.qty + ' x ' : '') + i.name).join('; '), (+o.total).toFixed(2), o.status])); }
  X.csv = R;
  X.csvName = (S.cfg.business_name || 'sales').replace(/[^a-z0-9]+/gi, '-') + '-accounts-' + X.period.slice(2) + '.csv';
}
document.addEventListener('change', e => { if (e.target.id === 'rpMonth') { X.period = e.target.value; reports(); } });
document.addEventListener('click', e => {
  if (e.target.closest && e.target.closest('#rpPrint')) { document.body.classList.add('rp-printing'); window.print(); setTimeout(() => document.body.classList.remove('rp-printing'), 500); return; }
  if (!e.target.closest('#rpCsv') || !X.csv) return;
  const q = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const blob = new Blob(['﻿' + X.csv.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = X.csvName; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
});

window.LBX = { tab: t => { X.tab = t; }, loadFor, badge, detail, loadClients, clientPanel, extras, reports, importBox };
// Packages list for the "Sell a package" button on client records
ready().then(ok => { if (ok) sb.from('packages').select('*').order('sort').then(r => { X.pkgList = r.data || []; }); });
// The admin may already be showing a tab that needs us
if (/^#extras-(\w+)$/.test(location.hash)) X.tab = location.hash.split('-')[1];
if (/^#(extras(-\w+)?|reports)$/.test(location.hash)) { if (location.hash !== '#reports') extras(); else reports(); }
})();
