// Admin: Take payment (QR code, text link, card machine, cash), tips, stamp card and team pay.
// Needs 21_max_round.sql. Before that's run, it falls back to the older "Request" link.
(function () {
"use strict";
const A = window.LBA, BK = window.BK;
if (!A || !BK) return;
const S = A.S, sb = A.sb, esc = A.esc, money = A.money, hm = A.hm, can = A.can;
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
const feat = k => !BK.feat || BK.feat(k);
const P = { loy: {}, readers: null, poll: null, cur: null, mode: null };
const r2 = n => Math.round(n * 100) / 100;
const ready = () => !!(S.cfg && 'tips_on' in S.cfg);
const stopPoll = () => { if (P.poll) { clearInterval(P.poll); P.poll = null; } };

// ---------- Stamp card ----------
const loyOn = () => ready() && feat('loyalty') && S.cfg.loyalty_on;
function loyCalc(key, done, used) {
  const c = S.cfg, every = Math.max(2, +c.loyalty_every || 6), earned = Math.floor(done / every), r = Math.max(earned - used, 0);
  return { every, reward: +c.loyalty_reward || 0, visits: done, ready: r, stamps: r > 0 ? every : done % every };
}
async function loadFor(rows) {
  P.loy = {};
  if (!loyOn() || !rows || !rows.length) return;
  const keys = rows.map(b => b.client_key).filter(Boolean).filter((k, i, a) => a.indexOf(k) === i);
  for (let i = 0; i < keys.length; i += 80) {
    const part = keys.slice(i, i + 80);
    const [v, u] = await Promise.all([
      sb.from('bookings').select('client_key,price,date,status').in('client_key', part).eq('status', 'done').gte('date', S.cfg.loyalty_since || '2000-01-01'),
      sb.from('loyalty_rewards').select('client_key,booking_id').in('client_key', part)]);
    if (v.error) return;
    part.forEach(k => {
      const done = (v.data || []).filter(x => x.client_key === k && (+x.price || 0) >= (+S.cfg.loyalty_min || 0)).length;
      const used = (u.data || []).filter(x => x.client_key === k).length;
      P.loy[k] = loyCalc(k, done, used); P.loy[k].usedOn = (u.data || []).filter(x => x.client_key === k).map(x => x.booking_id);
    });
  }
}
function dots(l) { let h = ''; for (let i = 0; i < l.every; i++) h += `<i class="${i < l.stamps ? 'on' : ''}"></i>`; return `<span class="lc-dots" aria-hidden="true">${h}</span>`; }
function depChip(b) {
  const d = b.deposit_status; if (!d) return '';
  const full = +b.deposit_amount >= +b.price, what = full ? 'Paid in full' : 'Deposit';
  if (d === 'pending') return '<span class="xb">Waiting for ' + (full ? 'payment' : 'deposit') + '</span>';
  if (d === 'expired') return '<span class="xb">' + (full ? 'Payment' : 'Deposit') + ' not paid</span>';
  if (d === 'refunded') return `<span class="xb">${BK.icon('card', 14)} ${full ? 'Payment' : 'Deposit'} refunded</span>`;
  return `<span class="xb xb-ok">${BK.icon('card', 14)} ${full ? 'Paid in full' : 'Deposit'} ${esc(money(+b.deposit_amount || 0))}</span>` + (can('admin') && b.deposit_payment ? `<button type="button" class="xb xb-btn" data-refund="${esc(b.deposit_payment)}" data-amt="${esc(+b.deposit_amount || 0)}">Refund</button>` : '');
}
function cardChip(b) {
  const dc = depChip(b); if (dc) return dc;
  if (!b.card_status || b.card_status === 'pending') return b.card_status === 'pending' ? '<span class="xb">Waiting for card</span>' : '';
  const fee = r2((+b.price || 0) * (+S.cfg.noshow_pct || 50) / 100);
  if (b.card_status === 'saved' && (b.status === 'no_show' || b.status === 'cancelled') && can('admin')) return `<button type="button" class="xb xb-warn xb-btn" data-nscharge="${esc(b.id)}">${BK.icon('card', 14)} Charge ${b.status === 'no_show' ? 'no-show' : 'late cancel'} fee ${esc(money(fee))}</button>`;
  return `<span class="xb ${b.card_status === 'failed' ? 'xb-warn' : 'xb-ok'}">${BK.icon('shield', 14)} ${b.card_status === 'charged' ? 'Fee charged' : b.card_status === 'failed' ? 'Card declined' : 'Card saved'}</span>`;
}
function badge(b) {
  const cc = cardChip(b), l = P.loy[b.client_key];
  if (!l || b.status === 'cancelled') return cc ? `<div class="xbs">${cc}</div>` : '';
  return `<div class="xbs">${l.ready ? `<span class="xb xb-ok lc-b">${BK.icon('gift', 14)} ${esc(money(l.reward))} reward ready</span>`
    : `<span class="xb lc-b" title="Stamp card: ${l.stamps} of ${l.every}">${dots(l)} ${l.stamps}/${l.every}</span>`}${cc}</div>`;
}

// ---------- Take payment ----------
const paidFor = id => (S.pay || []).filter(p => p.booking_id === id && p.status === 'paid').reduce((t, p) => t + (+p.amount || 0), 0);
function methods() {
  const m = [];
  const cards = feat('payments') || feat('take_payments');
  if (cards) { m.push(['qr', 'qr', 'QR code', 'They scan it and pay on their phone']); m.push(['text', 'message', 'Text a link', 'They pay on their phone later']); }
  if (feat('payments')) m.push(['reader', 'reader', 'Card machine', 'Tap, chip or phone on your Stripe reader']);
  m.push(['cash', 'cash', cards ? 'Cash or other' : 'Cash or card', 'Just record it in the diary']);
  return m;
}
function open(id) {
  const b = S.day.find(x => x.id === id); if (!b) return;
  stopPoll(); P.cur = b; P.useReward = false;
  const box = $('#takeBox'); $('#addForm').hidden = true; const pf = $('#payForm'); if (pf) pf.hidden = true;
  P.mode = P.mode && methods().some(x => x[0] === P.mode) ? P.mode : methods()[0][0];
  box.hidden = false; document.body.classList.add('tp-open'); draw();
  box.scrollIntoView({ block: 'nearest' });
}
const gOff = b => window.LBG ? LBG.payOff(b) : 0;
function due() { const b = P.cur, l = P.loy[b.client_key]; return Math.max(r2((+b.price || 0) - paidFor(b.id) - (P.useReward && l ? l.reward : 0) - gOff(b)), 0); }
function draw() {
  const b = P.cur, box = $('#takeBox'), l = P.loy[b.client_key], paid = paidFor(b.id);
  const who = b.staff_id && (S.team || []).find(p => p.id === b.staff_id);
  const usedHere = l && (l.usedOn || []).indexOf(b.id) >= 0;
  box.innerHTML = `<div class="tp-h"><div><b>Take payment</b><span>${esc(b.name)} · ${esc(b.service_name)} · ${hm(b.start_min)}${who ? ' with ' + esc(who.name) : ''}</span></div><button type="button" class="tp-x" data-tpclose aria-label="Close">×</button></div>
    <div class="tp-sum"><div><span>Price</span><b>${esc(money(+b.price || 0))}</b></div>${paid ? `<div><span>Already paid</span><b>−${esc(money(paid))}</b></div>` : ''}${P.useReward && l ? `<div><span>Stamp card</span><b>−${esc(money(l.reward))}</b></div>` : ''}${gOff(b) ? `<div><span>Refer a friend</span><b>−${esc(money(gOff(b)))}</b></div>` : ''}<div class="tp-due"><span>To pay</span><label><span class="tp-pd">£</span><input id="tpAmt" type="number" min="0" step="0.01" inputmode="decimal" value="${due().toFixed(2)}" aria-label="Amount to pay"></label></div></div>
    ${l && !usedHere ? (l.ready ? `<label class="tp-loy on"><input type="checkbox" id="tpRew"${P.useReward ? ' checked' : ''}> <span>🎁 <b>Stamp card full</b>: take ${esc(money(l.reward))} off today</span></label>`
      : `<div class="tp-loy">${dots(l)}<span>Stamp card: <b>${l.stamps} of ${l.every}</b>. This visit adds a stamp once it’s marked done.</span></div>`) : usedHere ? '<div class="tp-loy">🎁 Stamp-card reward used on this visit.</div>' : ''}${window.LBG ? LBG.payLine(b) : ''}
    <div class="tp-ms" role="group" aria-label="How are they paying?">${methods().map(m => `<button type="button" class="tp-m${P.mode === m[0] ? ' on' : ''}" data-tpm="${m[0]}" aria-pressed="${P.mode === m[0]}"><span class="tp-mi" aria-hidden="true">${BK.icon(m[1], 24)}</span><b>${m[2]}</b><small>${m[3]}</small></button>`).join('')}</div>
    <div id="tpBody" class="tp-body">${body()}</div><p class="msg" id="tpMsg" role="status"></p>`;
  if (P.mode === 'reader') readers();
}
function body() {
  const tips = S.cfg.tips_on !== false && ready();
  if (P.mode === 'qr') return `<p class="small">${tips ? 'A QR code appears here. They scan it with their phone camera, can add a tip, and pay by card, Apple Pay or Google Pay.' : 'A QR code appears here. They scan it with their phone camera and pay by card, Apple Pay or Google Pay.'}</p><button type="button" class="primary" data-tpgo="qr">Show QR code</button>`;
  if (P.mode === 'text') return `<p class="small">We’ll text them a secure payment link${tips ? ' (they can add a tip)' : ''}. It shows as paid here when they’ve paid.</p><button type="button" class="primary" data-tpgo="text">Text payment link</button>`;
  if (P.mode === 'reader') return `<div id="tpReaders"><p class="small">Looking for your card machines…</p></div>`;
  return `<div class="grid2 tp-cash"><label>Paid by<select id="tpHow"><option value="cash">Cash</option><option value="card">Card (another card machine)</option></select></label>
    <label><span>Tip <span class="opt">optional</span></span><input id="tpTip" type="number" min="0" step="0.5" inputmode="decimal" placeholder="0.00"></label></div>
    <button type="button" class="primary" data-tpgo="cash">Record payment</button>`;
}
async function readers() {
  const el = $('#tpReaders'); if (!el) return;
  try {
    if (!P.readers) P.readers = (await BK.call('payment-request', { action: 'readers' })).readers || [];
    const on = P.readers.filter(r => r.status !== 'offline');
    el.innerHTML = (P.readers.length ? `<label class="tp-rd">Card machine<select id="tpReader">${P.readers.map(r => `<option value="${esc(r.id)}"${r.status === 'offline' ? ' disabled' : ''}>${esc(r.label)}${r.status === 'offline' ? ' (offline)' : ''}</option>`).join('')}</select></label>
      ${on.length ? `<button type="button" class="primary" data-tpgo="reader">Send to card machine</button>` : '<p class="small">Your card machine is offline. Turn it on and check it’s on Wi-Fi, then try again.</p>'}`
      : `<p class="small">No card machine linked yet. ${can('owner') ? 'Add one in <a href="#settings" data-tpset>Settings → Payments &amp; tips</a>.' : 'Ask the owner to add one in Settings.'} Use <b>QR code</b> for now – it works on any phone.</p>`);
  } catch (e) { el.innerHTML = `<p class="small">Couldn’t reach your card machines: ${esc(e.message)}</p>`; }
}
function amount() { const v = parseFloat(($('#tpAmt') || {}).value); return isFinite(v) ? r2(v) : 0; }
async function go(kind, btn) {
  const b = P.cur, m = $('#tpMsg'), amt = amount(), l = P.loy[b.client_key], reward = P.useReward && l ? l.reward : 0;
  if (kind !== 'cash' && amt < 0.3) { m.textContent = 'Card payments need to be at least £0.30.'; return; }
  btn.disabled = true; m.textContent = kind === 'reader' ? 'Sending to the card machine…' : 'Working…';
  try {
    if (window.LBG) await LBG.payUse(b);
    if (kind === 'cash') {
      const tip = Math.max(0, r2(parseFloat($('#tpTip').value) || 0)), how = $('#tpHow').value;
      if (amt <= 0 && !tip && !reward) { m.textContent = 'Enter the amount they paid.'; btn.disabled = false; return; }
      if (reward) { const rr = await sb.from('loyalty_rewards').insert({ client_key: b.client_key, booking_id: b.id, amount: reward }); if (rr.error) throw new Error(rr.error.message); }
      if (amt > 0 || tip) {
        const row = { booking_id: b.id, booking_date: b.date, amount: Math.max(amt, 0.01), tip, method: how, status: 'paid', paid_at: new Date().toISOString(), client_name: b.name, client_phone: b.phone, staff_id: b.staff_id, reward, note: how === 'cash' ? 'Cash' : 'Card', kind: 'service' };
        const r = await sb.from('payments').insert(row); if (r.error) throw new Error(r.error.message);
      }
      return paidDone(amt, tip, how === 'cash' ? 'Cash' : 'Card');
    }
    if (kind === 'reader') {
      const reader = $('#tpReader').value;
      const r = await BK.call('payment-request', { action: 'reader_pay', booking_id: b.id, amount: amt, reward, reader });
      waiting(r.id, `<div class="tp-wait"><b>Tap, insert or phone</b><span class="tp-live"><span class="tp-spin" aria-hidden="true"></span>Waiting for the card…</span><span>Ask ${esc(b.name.split(' ')[0])} to tap, insert or hold their phone to the card machine.${S.cfg.tips_on !== false ? ' The machine will ask if they’d like to add a tip.' : ''}</span><button type="button" class="ab ab-cx" data-tpcancel="${esc(r.id)}" data-reader="${esc(reader)}">Cancel</button></div>`, 'reader_check', reader);
      return;
    }
    const r = await BK.call('payment-request', { action: 'take', booking_id: b.id, amount: amt, reward, send_sms: kind === 'text' });
    if (kind === 'text') {
      waiting(r.id, `<div class="tp-wait"><b>${r.texted ? 'Payment link texted' : 'Payment link ready'}</b><span>${r.texted ? 'It shows as paid here as soon as they pay. You can close this.' : 'Texts aren’t set up, so copy the link and send it yourself.'}</span><div class="linkrow"><input readonly value="${esc(r.url)}" aria-label="Payment link"><button type="button" class="ghost sm" data-copy="${esc(r.url)}">Copy link</button></div></div>`, 'status');
      return;
    }
    waiting(r.id, `<div class="tp-qr"><div class="tp-code">${window.LBQR ? LBQR.svg(r.url, 240) : ''}</div><div class="tp-wait"><b>Scan to pay ${esc(money(amt))}</b><span>Ask ${esc(b.name.split(' ')[0])} to point their phone camera at the code.${S.cfg.tips_on !== false ? ' They can add a tip before paying.' : ''}</span><span class="tp-live"><span class="tp-spin" aria-hidden="true"></span>Waiting for payment…</span><button type="button" class="ab ab-cx" data-tpcancel="${esc(r.id)}">Cancel</button></div></div>`, 'status');
  } catch (e) { m.textContent = e.message; btn.disabled = false; }
}
function waiting(id, html, check, reader) {
  $('#tpBody').innerHTML = html; $('#tpMsg').textContent = '';
  $$('#takeBox .tp-m, #tpAmt, #tpRew, #tpRef').forEach(x => { x.disabled = true; });
  let n = 0; stopPoll();
  P.poll = setInterval(async () => {
    if (++n > 400 || $('#takeBox').hidden) return stopPoll();
    try {
      const r = await BK.call('payment-request', { action: check, id, reader });
      if (r.status === 'paid') { stopPoll(); paidDone(null, +r.tip || 0, check === 'reader_check' ? 'Card machine' : 'Online', r.amount); }
      else if (r.status === 'cancelled') { stopPoll(); $('#tpMsg').textContent = 'Payment cancelled.'; }
      else if (r.failed) { $('#tpMsg').textContent = r.failed + ' Ask them to try again, or cancel.'; }
    } catch (e) { /* keep trying */ }
  }, check === 'reader_check' ? 2000 : 3000);
}
async function paidDone(amt, tip, how, amount2) {
  const b = P.cur, a = amt === null ? +amount2 || amount() : amt;
  let marked = false;
  if (b.status === 'booked') { const r = await sb.from('bookings').update({ status: 'done' }).eq('id', b.id); marked = !r.error; }
  $('#tpBody').innerHTML = `<div class="tp-done"><span class="tp-tick" aria-hidden="true">✓</span><b>Paid ${esc(money(a))}${tip ? ` + ${esc(money(tip))} tip` : ''}</b><span>${esc(how)}${marked ? ' · appointment marked done' : ''}${tip && b.staff_id ? ' · tip goes to ' + esc(((S.team || []).find(p => p.id === b.staff_id) || {}).name || 'them') : ''}</span><button type="button" class="ab ab-ns" data-tpclose>Close</button></div>`;
  $('#tpMsg').textContent = '';
  $$('#takeBox .tp-loy, #takeBox .tp-ms').forEach(x => { x.hidden = true; }); const ta = $('#tpAmt'); if (ta) ta.disabled = true;
  A.loadDay();
}
document.addEventListener('click', async e => {
  const t = e.target.closest && e.target.closest('[data-take],[data-tpm],[data-tpgo],[data-tpclose],[data-tpcancel],[data-tpset]'); if (!t) return;
  if (t.dataset.take) { open(t.dataset.take); return; }
  if (t.hasAttribute('data-tpclose')) { stopPoll(); $('#takeBox').hidden = true; document.body.classList.remove('tp-open'); return; }
  if (t.hasAttribute('data-tpset')) { S.openSec = S.openSec || {}; S.openSec.tips = true; $('#takeBox').hidden = true; document.body.classList.remove('tp-open'); return; }
  if (t.dataset.tpm) { P.mode = t.dataset.tpm; const a = $('#tpAmt').value; draw(); $('#tpAmt').value = a; return; }
  if (t.dataset.tpgo) { go(t.dataset.tpgo, t); return; }
  if (t.dataset.tpcancel) {
    stopPoll(); t.disabled = true;
    try { await BK.call('payment-request', { action: t.dataset.reader ? 'reader_cancel' : 'cancel', id: t.dataset.tpcancel, reader: t.dataset.reader }); } catch (err) { /* already gone */ }
    draw(); $('#tpMsg').textContent = 'Cancelled – nothing was taken.'; A.loadDay();
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'tpRew') { P.useReward = e.target.checked; draw(); }
});

// ---------- Settings: tips, card machines, stamp card ----------
function settings(sec) {
  if (!ready()) return '';
  const c = S.cfg, out = [];
  out.push(sec('tips', '£', 'Payments & tips', (feat('payments') ? 'QR code, text links and card machines' : feat('take_payments') ? 'QR code and text links' : 'Record cash and card payments') + (c.tips_on !== false ? ' · tips on' : ''), `
    <label class="dv-tg"><input type="checkbox" data-cfg="tips_on"${c.tips_on !== false ? ' checked' : ''}><span class="dv-sw" aria-hidden="true"></span> Let clients add a tip when they pay</label>
    <label style="max-width:320px;margin-top:10px"><span>Tip choices <span class="opt">percent, comma separated</span></span><input data-cfg="tip_options" value="${esc(c.tip_options || '10,15,20')}" maxlength="20" pattern="[0-9, ]+"></label>
    <p class="small" style="margin:8px 0 0">Tips go to whoever did the appointment. You’ll see them on the Staff tab under <b>Team pay</b>.</p>
    ${feat('payments') && can('owner') ? `<h4 class="stf-h">Card machines</h4><p class="small" style="margin:0 0 8px">Works with Stripe card readers (the <b>Stripe Reader S700</b> or <b>BBPOS WisePOS E</b>, from your Stripe dashboard → Terminal → Shop). Turn it on, connect it to Wi-Fi, then type the pairing code it shows.</p>
    <div id="rdList" class="small">Loading…</div>
    <div class="stf-pw" style="margin-top:8px"><input id="rdCode" placeholder="Pairing code, e.g. sepia-cerulean-aardvark" autocomplete="off"><input id="rdLabel" placeholder="Name, e.g. Front desk" maxlength="40"><button type="button" class="ab ab-pay" data-rdadd>Add card machine</button></div><p class="msg" id="rdMsg"></p>` : ''}`));
  if (feat('loyalty')) out.push(sec('loy', '🎁', 'Stamp card', c.loyalty_on ? `Every ${c.loyalty_every} visits: ${money(+c.loyalty_reward)} off` : 'Off · reward clients who keep coming back', `
    <label class="dv-tg"><input type="checkbox" data-cfg="loyalty_on"${c.loyalty_on ? ' checked' : ''}><span class="dv-sw" aria-hidden="true"></span> Give clients a stamp card</label>
    <div class="grid2" style="margin-top:10px">
      <label>Visits to fill the card<select data-cfg="loyalty_every" data-num>${[3, 4, 5, 6, 8, 10, 12].map(n => `<option value="${n}"${+c.loyalty_every === n ? ' selected' : ''}>${n} visits</option>`).join('')}</select></label>
      <label>Reward<span class="tp-in"><span>£</span><input data-cfg="loyalty_reward" data-num type="number" min="0" step="1" value="${esc(+c.loyalty_reward || 0)}"></span></label>
      <label><span>Visits under this price don’t count <span class="opt">optional</span></span><span class="tp-in"><span>£</span><input data-cfg="loyalty_min" data-num type="number" min="0" step="1" value="${esc(+c.loyalty_min || 0)}"></span></label></div>
    <div class="lc-prev"><b>What clients see</b><div class="lc-card"><span>${esc(c.business_name || 'Your')} stamp card</span>${dots({ every: +c.loyalty_every || 6, stamps: 2 })}<small>Every ${+c.loyalty_every || 6}th visit: ${esc(money(+c.loyalty_reward || 0))} off</small></div></div>
    <p class="small" style="margin:8px 0 0">A stamp is added when an appointment is marked <b>done</b>. When the card is full, the diary shows <b>🎁 reward ready</b> and you can take it off when they pay. ${c.loyalty_on ? '' : 'Only visits from the day you switch this on count.'}</p>`));
  if (feat('noshow') && feat('payments') && 'noshow_mode' in c) {
    const M = { off: 'Off', new: 'New clients only', services: 'Chosen treatments only', all: 'Every online booking' };
    const hasK = 'protect_kind' in c, K = { card: 'Save a card (charge a fee if they don’t show)', deposit: 'Take a deposit when they book', full: 'Take full payment when they book' }, k = hasK ? (c.protect_kind || 'card') : 'card';
    const depTxt = c.deposit_type === 'fixed' ? money(+c.deposit_value || 0) : (+c.deposit_value || 0) + '%';
    const sumTxt = c.noshow_mode === 'off' ? 'Off · save a card, take a deposit or full payment' : M[c.noshow_mode] + ' · ' + (k === 'deposit' ? depTxt + ' deposit' : k === 'full' ? 'paid in full' : c.noshow_pct + '% fee');
    out.push(sec('noshow', '🛡', 'No-show protection & deposits', sumTxt, `
    <p class="small" style="margin:0 0 10px" data-nsk="card"${k === 'card' ? '' : ' hidden'}>Clients save a card when they book online. It isn’t charged unless they don’t turn up, or cancel less than ${esc(c.cancel_cutoff_hours)} hours before. Then you tap <b>Charge fee</b> in the diary.</p>
    <p class="small" style="margin:0 0 10px" data-nsk="deposit full"${k === 'card' ? ' hidden' : ''}>Clients pay when they book online, and the booking is only confirmed once it’s paid. Their time is held for 15 minutes while they pay. ${c.deposit_refund === false ? 'Deposits are kept if they cancel.' : `If they cancel at least ${esc(c.cancel_cutoff_hours)} hours before, they get it back automatically.`} You can also refund any time from the booking.</p>
    <div class="grid2">${hasK ? `<label>How<select data-cfg="protect_kind" data-txt>${Object.keys(K).map(x => `<option value="${x}"${k === x ? ' selected' : ''}>${K[x]}</option>`).join('')}</select></label>` : ''}
    <label>For<select data-cfg="noshow_mode" data-txt>${Object.keys(M).map(x => `<option value="${x}"${c.noshow_mode === x ? ' selected' : ''}>${M[x]}</option>`).join('')}</select></label>
    <label data-nsk="card"${k === 'card' ? '' : ' hidden'}>Fee<span class="tp-in"><input data-cfg="noshow_pct" data-num type="number" min="5" max="100" step="5" value="${esc(c.noshow_pct)}"><span>% of the price</span></span></label>
    ${hasK ? `<label data-nsk="deposit"${k === 'deposit' ? '' : ' hidden'}>Deposit<span class="tp-in"><select data-cfg="deposit_type" data-txt style="max-width:84px"><option value="pct"${c.deposit_type !== 'fixed' ? ' selected' : ''}>%</option><option value="fixed"${c.deposit_type === 'fixed' ? ' selected' : ''}>£</option></select><input data-cfg="deposit_value" data-num type="number" min="1" step="1" value="${esc(+c.deposit_value || 25)}"></span></label>` : ''}</div>
    ${'deposit_refund' in c ? `<label class="chkline" data-nsk="deposit full"${k === 'card' ? ' hidden' : ''} style="margin-top:10px"><input type="checkbox" data-cfg="deposit_refund"${c.deposit_refund !== false ? ' checked' : ''}> Refund automatically when they cancel with ${esc(c.cancel_cutoff_hours)}+ hours’ notice <span class="opt">untick for non-refundable deposits</span></label>` : ''}
    ${hasK ? `<p class="small" data-nsk="deposit full"${k === 'card' ? ' hidden' : ''} style="margin:8px 0 0">Want a different amount for one treatment? Set it on that treatment in <b>Services</b> (e.g. £10, 25% or none).</p>` : ''}
    <div class="ns-svcs"${c.noshow_mode === 'services' ? '' : ' hidden'}><p class="small" style="margin:10px 0 6px">Which treatments?</p>${(S.services || []).filter(x => x.active !== false).map(x => `<label class="chkline"><input type="checkbox" data-nssvc value="${esc(x.id)}"${(c.noshow_services || []).indexOf(x.id) >= 0 ? ' checked' : ''}> ${esc(x.name)}</label>`).join('')}</div>`));
  }
  if (feat('offers') && 'birthday_on' in c) out.push(sec('auto', '🔔', 'Automatic messages', [c.birthday_on ? 'Birthdays on' : '', c.miss_on ? 'We miss you on' : ''].filter(Boolean).join(' · ') || 'Birthday treats, “we miss you” and last-minute gaps', `
    <p class="small" style="margin:0 0 10px">Only sent to clients who said yes to offers. Free app notification first, then email.${feat('texts') ? ' Texts only if you tick below.' : ''}</p>
    <label class="dv-tg"><input type="checkbox" data-cfg="birthday_on"${c.birthday_on ? ' checked' : ''}><span class="dv-sw" aria-hidden="true"></span> Birthday treat <span class="opt">on the day, once a year</span></label>
    <label class="full" style="margin:8px 0 14px"><span>Birthday message <span class="opt">{discount} becomes the % below</span></span><textarea data-cfg="birthday_text" data-txt rows="2" maxlength="300">${esc(c.birthday_text)}</textarea></label>
    <label class="dv-tg"><input type="checkbox" data-cfg="miss_on"${c.miss_on ? ' checked' : ''}><span class="dv-sw" aria-hidden="true"></span> “We miss you” <span class="opt">when someone hasn’t been back</span></label>
    <div class="grid2" style="margin-top:8px"><label>After<select data-cfg="miss_weeks" data-num>${[4, 6, 8, 10, 12, 16, 26].map(n => `<option value="${n}"${+c.miss_weeks === n ? ' selected' : ''}>${n} weeks</option>`).join('')}</select></label>
    <label>Discount in these messages<span class="tp-in"><input data-cfg="auto_discount" data-num type="number" min="0" max="90" step="5" value="${esc(c.auto_discount)}"><span>%</span></span></label></div>
    <label class="full" style="margin:8px 0 14px"><span>“We miss you” message</span><textarea data-cfg="miss_text" data-txt rows="2" maxlength="300">${esc(c.miss_text)}</textarea></label>
    <h4 class="stf-h">Last-minute gaps</h4><p class="small" style="margin:0 0 8px">Tap <b>Offer</b> on any free gap in the diary. Your waiting list hears first, then everyone who said yes to offers 30 minutes later.</p>
    <label style="max-width:260px">Usual gap discount<span class="tp-in"><input data-cfg="gap_discount" data-num type="number" min="0" max="90" step="5" value="${esc(c.gap_discount)}"><span>%</span></span></label>
    ${feat('texts') ? `<label class="chkline" style="margin-top:12px"><input type="checkbox" data-cfg="auto_texts"${c.auto_texts ? ' checked' : ''}> Also text people who don’t have the app or an email <span class="opt">uses your monthly texts</span></label>` : ''}`));
  return out.join('');
}
function settingsRow(f) {
  const row = {};
  $$('[data-cfg]', f).forEach(i => { row[i.dataset.cfg] = i.type === 'checkbox' ? i.checked : i.hasAttribute('data-num') ? (+i.value || 0) : i.hasAttribute('data-txt') ? i.value.trim() : i.value.replace(/[^0-9,]/g, '').split(',').filter(Boolean).slice(0, 4).join(','); });
  if ($('[data-nssvc]', f) || 'noshow_mode' in row) row.noshow_services = $$('[data-nssvc]', f).filter(x => x.checked).map(x => x.value);
  if (row.noshow_pct !== undefined) row.noshow_pct = Math.max(1, Math.min(100, row.noshow_pct || 50));
  return row;
}
async function readerList() {
  const el = $('#rdList'); if (!el) return;
  try { P.readers = (await BK.call('payment-request', { action: 'readers' })).readers || [];
    el.innerHTML = P.readers.length ? P.readers.map(r => `<div class="lnk"><span><b>${esc(r.label)}</b> · ${esc(r.device || '')}</span><span class="bd-pill ${r.status === 'online' ? 'ok' : 'off'}">${r.status === 'online' ? 'Online' : 'Offline'}</span></div>`).join('') : 'No card machines linked yet.';
  } catch (e) { el.textContent = 'Card machines: ' + e.message; }
}
document.addEventListener('toggle', e => { if (e.target.dataset && e.target.dataset.sec === 'tips' && e.target.open) readerList(); }, true);
document.addEventListener('click', async e => {
  const t = e.target.closest && e.target.closest('[data-rdadd]'); if (!t) return;
  const m = $('#rdMsg'); m.textContent = 'Linking…'; t.disabled = true;
  try { await BK.call('payment-request', { action: 'reader_add', code: $('#rdCode').value.trim(), label: $('#rdLabel').value.trim() }); P.readers = null; m.textContent = 'Card machine added ✓'; $('#rdCode').value = ''; readerList(); }
  catch (err) { m.textContent = err.message; }
  t.disabled = false;
});

// ---------- Team pay: its own page, and its own table (staff_pay) that only people allowed to see pay can read ----------
// Before 27_roles_and_pay.sql is run, pay still lives on the staff table and only owners see it.
const PAY_KEYS = ['pay_type', 'commission_pct', 'hourly_rate', 'rent_amount', 'rent_period'];
const canPay = () => can('p:pay') && feat('staff_pay');
async function loadPay() {
  const r = await sb.from('staff_pay').select('*');
  P.payTable = !r.error; P.payMap = {};
  (r.data || []).forEach(x => { P.payMap[x.staff_id] = x; });
}
function withPay(p) {
  if (!P.payTable) return p;
  const x = P.payMap[p.id] || {}, o = Object.assign({}, p);
  o.pay_type = x.pay_type || 'none'; o.commission_pct = +x.commission_pct || 0; o.hourly_rate = +x.hourly_rate || 0; o.rent_amount = +x.rent_amount || 0; o.rent_period = x.rent_period || 'week';
  return o;
}
const PAYT = { none: 'Not tracked', commission: 'Commission on services', hourly: 'Hourly wage', both: 'Hourly wage + commission', rent: 'Rents a chair (self-employed)' };
function staffFields(p) {
  if (!('pay_type' in p) || !canPay()) return '';
  const t = p.pay_type || 'none';
  const sum = t === 'none' ? 'Not tracked' : t === 'rent' ? 'Chair rent ' + money(+p.rent_amount) + ' a ' + p.rent_period : [t !== 'commission' ? money(+p.hourly_rate) + '/hour' : '', t !== 'hourly' ? (+p.commission_pct) + '% commission' : ''].filter(Boolean).join(' + ');
  return `<details class="sset" data-sec="pay-${esc(p.id)}"${P.openPay && P.openPay[p.id] ? ' open' : ''}><summary><span class="ss-ic" aria-hidden="true">${esc((p.name || '?').charAt(0))}</span><span class="ss-t">${esc(p.name)}<span class="ss-h">${esc((p.job_title ? p.job_title + ' · ' : '') + sum)}</span></span><span class="ss-ar" aria-hidden="true"></span></summary><div class="ss-b"><form class="payf" data-id="${esc(p.id)}"><div class="grid2 stf-pay" data-pt="${esc(t)}">
    <label class="full">How ${esc(p.name)} is paid<select name="pay_type">${Object.keys(PAYT).map(k => `<option value="${k}"${t === k ? ' selected' : ''}>${PAYT[k]}</option>`).join('')}</select></label>
    <label class="pp-h"><span>Hourly rate</span><span class="tp-in"><span>£</span><input name="hourly_rate" type="number" min="0" step="0.01" value="${esc(+p.hourly_rate || 0)}"></span></label>
    <label class="pp-c"><span>Commission <span class="opt">% of their services</span></span><span class="tp-in"><input name="commission_pct" type="number" min="0" max="100" step="0.5" value="${esc(+p.commission_pct || 0)}"><span>%</span></span></label>
    <label class="pp-r"><span>Chair rent</span><span class="tp-in"><span>£</span><input name="rent_amount" type="number" min="0" step="1" value="${esc(+p.rent_amount || 0)}"></span></label>
    <label class="pp-r">Paid every<select name="rent_period"><option value="week"${p.rent_period !== 'month' ? ' selected' : ''}>Week</option><option value="month"${p.rent_period === 'month' ? ' selected' : ''}>Month</option></select></label>
    <p class="small full" style="margin:0">Hours come from their working hours on the rota (minus breaks and time off). Tips are always theirs. Only people with Team pay can see this.</p></div><div class="savebar"><button class="primary">Save ${esc(p.name)}’s pay</button><span class="msg"></span></div></form></div></details>`;
}
function staffRow(f) {
  if (!f.pay_type) return {};
  return { pay_type: f.pay_type.value, hourly_rate: +f.hourly_rate.value || 0, commission_pct: Math.min(100, +f.commission_pct.value || 0), rent_amount: +f.rent_amount.value || 0, rent_period: f.rent_period.value };
}
document.addEventListener('change', e => { if (e.target.name === 'pay_type') { const g = e.target.closest('.stf-pay'); if (g) g.dataset.pt = e.target.value; } });

// Rota hours for one person on one day (their hours or the shop's, minus breaks and time off)
function rotaMins(p, ds) {
  const wd = new Date(ds + 'T12:00:00Z').getUTCDay();
  if ((S.timeOff || []).some(t => t.staff_id === p.id && t.from_date <= ds && t.to_date >= ds)) return 0;
  const own = p.work_hours && typeof p.work_hours === 'object', w = own ? p.work_hours[wd] : (S.cfg.hours || {})[wd];
  if (!Array.isArray(w) || w.length < 2) return 0;
  let m = Math.max(0, +w[1] - +w[0]);
  (Array.isArray(p.breaks) ? p.breaks : []).forEach(b => { if (b.day !== null && b.day !== undefined && b.day !== '' && +b.day !== wd) return; m -= Math.max(0, Math.min(+b.end, +w[1]) - Math.max(+b.start, +w[0])); });
  return Math.max(0, m);
}
const ymd = d => d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
function days(from, to) { const out = []; for (let d = new Date(from + 'T12:00:00Z'); ymd(d) <= to; d.setUTCDate(d.getUTCDate() + 1)) out.push(ymd(d)); return out; }
function rentPeriods(p, from, to) {
  if (p.rent_period === 'month') return [from.slice(0, 8) + '01'];
  return days(from, to).filter(ds => new Date(ds + 'T12:00:00Z').getUTCDay() === 1);
}
function monthOpts() { const now = A.localNow(S.cfg.timezone).date, out = []; let d = new Date(now.slice(0, 8) + '01T12:00:00Z'); for (let i = 0; i < 12; i++) { out.push(ymd(d).slice(0, 7)); d.setUTCMonth(d.getUTCMonth() - 1); } return out; }
const monthName = m => new Date(m + '-01T12:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
async function teamPay() {
  const box = $('#teamPay'); if (!box) return;
  if (P.payMap == null) await loadPay();
  const ppl = (S.staffAll || []).filter(p => p.active && p.role !== 'developer').map(withPay);
  P.tpMonth = P.tpMonth || A.localNow(S.cfg.timezone).date.slice(0, 7);
  const from = P.tpMonth + '-01', last = new Date(Date.UTC(+P.tpMonth.slice(0, 4), +P.tpMonth.slice(5, 7), 0)), to = ymd(last);
  box.innerHTML = '<p class="small">Working it out…</p>';
  const [bk, pay, rent] = await Promise.all([
    sb.from('bookings').select('staff_id,price,status,date').gte('date', from).lte('date', to).eq('status', 'done').limit(10000),
    sb.from('payments').select('staff_id,tip,amount,status,paid_at,booking_date').eq('status', 'paid').gte('booking_date', from).lte('booking_date', to).limit(10000),
    sb.from('rent_payments').select('*').gte('period', from.slice(0, 8) + '01').lte('period', to)]);
  if (pay.error && /tip/.test(pay.error.message || '')) { box.innerHTML = '<p class="small">Run <b>21_max_round.sql</b> in Supabase to switch on Team pay.</p>'; return; }
  const dlist = days(from, to);
  const rows = ppl.map(p => {
    const t = p.pay_type || 'none', sales = (bk.data || []).filter(b => b.staff_id === p.id).reduce((s, b) => s + (+b.price || 0), 0);
    const tips = (pay.data || []).filter(x => x.staff_id === p.id).reduce((s, x) => s + (+x.tip || 0), 0);
    const mins = dlist.reduce((s, ds) => s + rotaMins(p, ds), 0);
    const comm = t === 'commission' || t === 'both' ? r2(sales * (+p.commission_pct || 0) / 100) : 0;
    const wage = t === 'hourly' || t === 'both' ? r2(mins / 60 * (+p.hourly_rate || 0)) : 0;
    const per = t === 'rent' ? rentPeriods(p, from, to) : [];
    const paidRent = (rent.data || []).filter(r => r.staff_id === p.id);
    return { p, t, sales, tips: r2(tips), mins, comm, wage, total: r2(comm + wage + tips), per, paidRent };
  });
  P.tpRows = rows;
  const hrs = m => (m / 60).toFixed(m % 60 ? 1 : 0) + ' h';
  const staff = rows.filter(r => r.t !== 'rent'), renters = rows.filter(r => r.t === 'rent');
  const sum = (L, k) => L.reduce((t, r) => t + r[k], 0);
  const today = ymd(new Date());
  const rentDue = renters.reduce((t, r) => t + r.per.filter(ds => ds <= today).length * (+r.p.rent_amount || 0), 0);
  const rentIn = renters.reduce((t, r) => t + r.paidRent.reduce((s, x) => s + (+x.amount || 0), 0), 0);
  const rentAll = renters.reduce((t, r) => t + r.per.length * (+r.p.rent_amount || 0), 0);
  const owedNow = Math.max(0, rentDue - rentIn);
  const PT = t => t === 'none' ? 'Not set up' : t === 'both' ? 'Wage + commission' : t === 'hourly' ? 'Hourly wage' : 'Commission';
  box.innerHTML = `<div class="tpay-top"><label>Month<select id="tpMonth">${monthOpts().map(m => `<option value="${m}"${m === P.tpMonth ? ' selected' : ''}>${monthName(m)}</option>`).join('')}</select></label>
    <div class="tpay-acts"><button type="button" class="ab ab-ns" data-tpcsv>Download CSV</button><button type="button" class="ab ab-ns" data-tpprint>Print</button></div></div>
    <div class="tp-sum">
      ${staff.length ? `<div class="tp-k"><span>To pay your team</span><b>${esc(money(sum(staff, 'total')))}</b><small>wages, commission and tips</small></div>` : ''}
      ${renters.length ? `<div class="tp-k tp-in"><span>Chair rent received</span><b>${esc(money(rentIn))}</b><small>of ${esc(money(rentAll))} for the month</small></div>
      <div class="tp-k${owedNow ? ' tp-owe' : ' tp-ok'}"><span>Rent overdue</span><b>${owedNow ? esc(money(owedNow)) : 'None'}</b><small>${owedNow ? 'for weeks already started' : 'everyone’s paid so far'}</small></div>` : ''}
    </div>
    ${staff.length ? `<h4 class="tp-h">Your team’s pay <small>money going out</small></h4>
    <div class="mt-wrap"><table class="mtab tp"><thead><tr><th>Team member</th><th class="mn">Services done</th><th class="mn">Commission</th><th class="mn">Hours</th><th class="mn">Wages</th><th class="mn">Tips</th><th class="mn">To pay</th></tr></thead><tbody>
    ${staff.map(r => `<tr><td><b>${esc(r.p.name)}</b><small>${esc(PT(r.t))}${r.t === 'none' ? ` · <button type="button" class="linkbtn" data-tpsetup="${esc(r.p.id)}">Set up pay</button>` : ''}</small></td><td class="mn">${esc(money(r.sales))}</td><td class="mn">${r.comm ? esc(money(r.comm)) + `<small>${+r.p.commission_pct}% of services</small>` : '–'}</td><td class="mn">${hrs(r.mins)}</td><td class="mn">${r.wage ? esc(money(r.wage)) + `<small>${esc(money(+r.p.hourly_rate))} an hour</small>` : '–'}</td><td class="mn">${r.tips ? esc(money(r.tips)) : '–'}</td><td class="mn big">${esc(money(r.total))}</td></tr>`).join('')}
    </tbody><tfoot><tr><td>Total</td><td class="mn">${esc(money(sum(staff, 'sales')))}</td><td class="mn">${esc(money(sum(staff, 'comm')))}</td><td class="mn">${hrs(sum(staff, 'mins'))}</td><td class="mn">${esc(money(sum(staff, 'wage')))}</td><td class="mn">${esc(money(sum(staff, 'tips')))}</td><td class="mn big">${esc(money(sum(staff, 'total')))}</td></tr></tfoot></table></div>` : ''}
    ${renters.length ? `<h4 class="tp-h">Chair rent <small>money coming in</small></h4><p class="small tp-note">Self-employed people rent a chair from you and keep their own takings. Tap a week when they pay you.</p>
    <div class="rent-g">${renters.map(r => { const amt = +r.p.rent_amount || 0, got = r.paidRent.reduce((s, x) => s + (+x.amount || 0), 0), due = r.per.filter(ds => ds <= today).length * amt, owe = Math.max(0, due - got);
      return `<div class="rent-c"><div class="rent-h"><div><b>${esc(r.p.name)}</b><small>${esc(money(amt))} a ${esc(r.p.rent_period)}</small></div><span class="rent-st ${owe ? 'rs-owe' : 'rs-ok'}">${owe ? esc(money(owe)) + ' owed' : 'Up to date'}</span></div>
        <div class="rent-bar"><i style="width:${r.per.length ? Math.round(r.paidRent.length / r.per.length * 100) : 0}%"></i></div><small class="rent-n">${r.paidRent.length} of ${r.per.length} paid · ${esc(money(got))} of ${esc(money(r.per.length * amt))}</small>
        <div class="rent-ps">${r.per.map(ds => { const hit = r.paidRent.find(x => x.period === ds), fut = ds > today; const lab = r.p.rent_period === 'month' ? monthName(ds.slice(0, 7)) : 'Week of ' + new Date(ds + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
          return hit ? `<button type="button" class="rent-w paid" data-rentun="${esc(hit.id)}" title="Tap to undo"><span>${esc(lab)}</span><b>✓ Paid</b></button>` : `<button type="button" class="rent-w ${fut ? 'later' : 'due'}" data-rentpay="${esc(r.p.id)}" data-period="${ds}" data-amt="${amt}"><span>${esc(lab)}</span><b>${fut ? 'Not due yet' : 'Owed · mark paid'}</b></button>`; }).join('')}</div>
        <div class="rent-f"><span>Their takings this month <b>${esc(money(r.sales))}</b></span>${r.tips ? `<span>Tips to pass on <b>${esc(money(r.tips))}</b></span>` : ''}</div></div>`; }).join('')}</div>` : ''}
    <p class="small" style="margin:12px 0 0">Services done = appointments marked <b>done</b> in ${esc(monthName(P.tpMonth))}, at their price. Hours come from each person’s working hours on the rota. Check anything unusual (sickness, overtime) before paying.</p>`;
}
function csv() {
  const q = v => '"' + String(v).replace(/"/g, '""') + '"';
  const lines = [['Team member', 'Paid as', 'Services £', 'Commission %', 'Commission £', 'Rota hours', 'Hourly rate £', 'Wages £', 'Tips £', 'To pay £', 'Chair rent paid £'].map(q).join(',')]
    .concat((P.tpRows || []).map(r => [r.p.name, PAYT[r.t], r.sales.toFixed(2), +r.p.commission_pct || 0, r.comm.toFixed(2), (r.mins / 60).toFixed(2), (+r.p.hourly_rate || 0).toFixed(2), r.wage.toFixed(2), r.tips.toFixed(2), (r.t === 'rent' ? r.tips : r.total).toFixed(2), r.paidRent.reduce((s, x) => s + (+x.amount || 0), 0).toFixed(2)].map(q).join(',')));
  const a = document.createElement('a'); a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(lines.join('\n')); a.download = 'team-pay-' + P.tpMonth + '.csv'; document.body.appendChild(a); a.click(); a.remove();
}
function teamPayBox() {
  if (!canPay() || !(P.payTable || (S.staffAll || []).some(p => 'pay_type' in p))) return '';
  return `<details class="sset tpaybox" data-sec="tpay"${S.openSec && S.openSec.tpay ? ' open' : ''}><summary><span class="ss-ic" aria-hidden="true">£</span><span class="ss-t">Team pay<span class="ss-h">Commission, wages from the rota, tips and chair rent</span></span><span class="ss-ar" aria-hidden="true"></span></summary><div class="ss-b" id="teamPay"></div></details>`;
}
document.addEventListener('toggle', e => { if (e.target.dataset && e.target.dataset.sec === 'tpay' && e.target.open) teamPay(); }, true);
document.addEventListener('change', e => { if (e.target.id === 'tpMonth') { P.tpMonth = e.target.value; teamPay(); } });
document.addEventListener('click', async e => {
  const t = e.target.closest && e.target.closest('[data-tpcsv],[data-tpprint],[data-rentpay],[data-rentun],[data-tpsetup]'); if (!t) return;
  if (t.hasAttribute('data-tpcsv')) return csv();
  if (t.hasAttribute('data-tpprint')) { document.body.classList.add('tp-printing'); window.print(); setTimeout(() => document.body.classList.remove('tp-printing'), 500); return; }
  if (t.dataset.tpsetup) { P.openPay = P.openPay || {}; P.openPay[t.dataset.tpsetup] = true; payPage(); setTimeout(() => { const d = document.querySelector('details[data-sec="pay-' + t.dataset.tpsetup + '"]'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50); return; }
  t.disabled = true;
  const r = t.dataset.rentpay ? await sb.from('rent_payments').insert({ staff_id: t.dataset.rentpay, period: t.dataset.period, amount: +t.dataset.amt }) : await sb.from('rent_payments').delete().eq('id', t.dataset.rentun);
  if (r.error) { A.note('Couldn’t save: ' + r.error.message); t.disabled = false; return; }
  teamPay();
});

// ---------- Last-minute gap offers ----------
function gapOpen(from, to) {
  const box = $('#takeBox'), multi = (S.team || []).filter(p => p.active).length > 1, staff = multi && S.dStaff && S.dStaff !== 'all' ? S.dStaff : null;
  const who = staff && (S.team || []).find(p => p.id === staff), dsc = +S.cfg.gap_discount || 0;
  P.gap = { from, to, staff };
  box.hidden = false; document.body.classList.add('tp-open'); $('#addForm').hidden = true;
  box.innerHTML = `<div class="tp-h"><div><b>Offer this gap</b><span>${esc(A.longDate($('#dDate').value))}, ${hm(from)}–${hm(to)}${who ? ' with ' + esc(who.name) : ''}</span></div><button type="button" class="tp-x" data-tpclose aria-label="Close">×</button></div>
    <p class="small">Your waiting list for this day hears first. 30 minutes later it goes to everyone who said yes to offers, as long as it’s still free. App notification first, then email${S.cfg.auto_texts ? ', then text' : ''}.</p>
    <div class="grid2"><label>Discount<span class="tp-in"><input id="gapDisc" type="number" min="0" max="90" step="5" value="${dsc}"><span>% off</span></span></label>
    <label><span>Extra note <span class="opt">optional</span></span><input id="gapNote" maxlength="160" placeholder="e.g. Perfect for a quick brow tidy"></label></div>
    <label class="chkline" style="margin:10px 0"><input type="checkbox" id="gapWait"> Waiting list only</label>
    <button type="button" class="primary" data-gapsend>Send offer</button><p class="msg" id="tpMsg" role="status"></p>`;
}
document.addEventListener('click', async e => {
  const t = e.target.closest && e.target.closest('[data-gapoffer],[data-gapsend],[data-nscharge],[data-refund]'); if (!t) return;
  if (t.dataset.gapoffer) { const p = t.dataset.gapoffer.split('-'); gapOpen(+p[0], +p[1]); return; }
  if (t.hasAttribute('data-gapsend')) {
    const m = $('#tpMsg'); t.disabled = true; m.textContent = 'Sending…';
    try { const r = await BK.call('offers', { action: 'gap', date: $('#dDate').value, start_min: P.gap.from, end_min: P.gap.to, staff_id: P.gap.staff, discount: +$('#gapDisc').value || 0, note: $('#gapNote').value.trim(), wait_only: $('#gapWait').checked });
      $$('#takeBox .grid2, #takeBox .chkline').forEach(x => x.remove()); t.outerHTML = `<div class="tp-done"><span class="tp-tick" aria-hidden="true">${BK.icon('check', 24)}</span><b>Offer sent</b><span>${r.waitlist} on the waiting list told now.${r.later ? ` Goes to ${r.later} more ${r.delay ? 'in ' + r.delay + ' minutes' : 'in a minute'} if it’s still free.` : ''}</span><button type="button" class="ab ab-ns" data-tpclose>Close</button></div>`; m.textContent = '';
    } catch (err) { m.textContent = err.message; t.disabled = false; }
    return;
  }
  if (t.dataset.refund) {
    if (t.dataset.armed !== '1') { t.dataset.armed = '1'; const o = t.innerHTML; t.innerHTML = 'Tap again to refund ' + money(+t.dataset.amt || 0); setTimeout(() => { t.dataset.armed = ''; t.innerHTML = o; }, 4000); return; }
    t.disabled = true;
    try { const r = await BK.call('payment-request', { action: 'refund', payment_id: t.dataset.refund }); A.note(money(r.amount) + ' refunded to their card. It can take 5–10 days to show.'); }
    catch (err) { A.note(err.message); t.disabled = false; }
    A.loadDay(); return;
  }
  if (t.dataset.nscharge) {
    if (t.dataset.armed !== '1') { t.dataset.armed = '1'; const o = t.innerHTML; t.innerHTML = 'Tap again to charge'; setTimeout(() => { t.dataset.armed = ''; t.innerHTML = o; }, 4000); return; }
    t.disabled = true;
    try { const r = await BK.call('payment-request', { action: 'noshow_charge', booking_id: t.dataset.nscharge }); A.note('Fee of ' + money(r.amount) + ' charged to their saved card.'); }
    catch (err) { A.note(err.message); }
    A.loadDay();
  }
});
document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-abmore]'); if (!t) return; const bar = t.closest('.abar'), on = !bar.classList.contains('open'); bar.classList.toggle('open', on); t.setAttribute('aria-expanded', on); });
document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.cfg === 'protect_kind') { const v = e.target.value, f = e.target.closest('form') || document; $$('[data-nsk]', f).forEach(x => { x.hidden = x.dataset.nsk.split(' ').indexOf(v) < 0; }); } });
document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.cfg === 'noshow_mode') { const b = $('.ns-svcs'); if (b) b.hidden = e.target.value !== 'services'; } });

// ---------- One icon style across the diary: swap the old text symbols for line icons ----------
const GLYPH = { '✓': 'check', '✕': 'x', '↺': 'undo', '£': 'pound', '+': 'plus', '✦': 'sparkle', '★': 'star', '🎁': 'gift', '🛡': 'shield', '🔔': 'bell', '🔗': 'link' };
const SECI = { mail: 'message', refer: 'gift', shop: 'bag', biz: 'store', home: 'quote', me: 'smile', svcp: 'scissors', badge: 'badge', links: 'link', seo: 'search', soc: 'image', hrs: 'clock', rules: 'list', col: 'palette', sms: 'message', tips: 'card', loy: 'gift', noshow: 'shield', auto: 'bell', tpay: 'pound', stfnew: 'plus', imp: 'users' };
function iconize(root) {
  $$('.ai:not([data-i]), .ss-ic:not([data-i]):not(.stf-ic):not(img)', root).forEach(el => {
    el.setAttribute('data-i', '1'); if (el.querySelector('svg,img')) return;
    const d = el.closest('details'), n = (el.classList.contains('ss-ic') && d && SECI[d.dataset.sec]) || GLYPH[el.textContent.trim()];
    if (n) el.innerHTML = BK.icon(n, 18);
  });
}
// Switch labels: keep the words together (one block beside the switch), so they wrap neatly on phones
function tidyLabels(root) {
  $$('label.dv-tg:not([data-tl]), label.chkline:not([data-tl]), .ss-b label.chk:not([data-tl])', root).forEach(l => {
    l.setAttribute('data-tl', '1');
    const kids = Array.prototype.slice.call(l.childNodes).filter(n => !(n.nodeType === 1 && (n.matches('input') || n.classList.contains('dv-sw'))));
    if (!kids.some(n => n.nodeType === 3 && n.textContent.trim())) return;
    const w = document.createElement('span'); w.className = 'tgx'; kids.forEach(n => w.appendChild(n)); l.appendChild(w);
  });
}
new MutationObserver(() => { iconize(document.body); tidyLabels(document.body); }).observe(document.body, { childList: true, subtree: true });
tidyLabels(document.body);
iconize(document.body);

// The Team pay page: totals for the month, then how each person is paid
async function payPage() {
  const box = $('#payBox'); if (!box) return;
  if (!canPay()) { box.innerHTML = '<p class="empty">Ask the owner if you need to see team pay.</p>'; return; }
  box.innerHTML = '<p class="small">Loading…</p>';
  if (A.loadTeam && !S.staffAll) await A.loadTeam();
  await loadPay();
  S.openSec = S.openSec || {}; S.openSec.tpay = true;
  const ppl = (S.staffAll || []).filter(p => p.active && p.role !== 'developer').map(withPay);
  box.innerHTML = teamPayBox() + '<h3 class="sec" style="margin:26px 0 10px">How each person is paid</h3>' + (ppl.map(staffFields).join('') || '<p class="empty">Add your team on the Staff tab first.</p>');
  teamPay();
}
document.addEventListener('submit', async e => {
  const f = e.target; if (!f.classList || !f.classList.contains('payf')) return; e.preventDefault();
  const id = f.dataset.id, row = staffRow(f), m = $('.msg', f); m.textContent = 'Saving…';
  const r = P.payTable ? await sb.from('staff_pay').upsert(Object.assign({ staff_id: id }, row)) : await sb.from('staff').update(row).eq('id', id);
  if (r.error) { m.textContent = 'Couldn’t save: ' + (r.error.message || r.error.code); return; }
  if (P.payTable) P.payMap[id] = Object.assign({ staff_id: id }, row); else { const p = (S.staffAll || []).find(x => x.id === id); if (p) Object.assign(p, row); }
  P.openPay = P.openPay || {}; P.openPay[id] = true; await payPage();
  const f2 = document.querySelector('.payf[data-id="' + id + '"] .msg'); if (f2) f2.textContent = 'Saved ✓';
});
window.LBP = { draw: () => P.cur && draw(), open, loadFor, badge, settings, settingsRow, staffFields, staffRow, teamPayBox, teamPay, payPage };
// The diary may have drawn before this file loaded: draw it again with Take payment and stamp cards
if (S.admin && S.day && !$("#vDiary").hidden) A.loadDay();
})();
