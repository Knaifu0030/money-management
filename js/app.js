/* Penny — a simple, visual money tracker. Everything lives on this device. */
(() => {
'use strict';

const KEY = 'penny.v1';
const CATS = {
  out: [
    { id: 'food', e: '🍔', n: 'Food', c: '#FF8A4C' },
    { id: 'groceries', e: '🛒', n: 'Grocery', c: '#34C38F' },
    { id: 'travel', e: '🚕', n: 'Travel', c: '#4C9DFF' },
    { id: 'home', e: '🏠', n: 'Home', c: '#A47CF3' },
    { id: 'bills', e: '💡', n: 'Bills', c: '#FFC542' },
    { id: 'shopping', e: '🛍️', n: 'Shop', c: '#FF6B9D' },
    { id: 'fun', e: '🎮', n: 'Fun', c: '#22C7D6' },
    { id: 'health', e: '💊', n: 'Health', c: '#F0564A' },
    { id: 'learning', e: '📚', n: 'Learn', c: '#6C7BFF' },
    { id: 'gifts', e: '🎁', n: 'Gifts', c: '#E879C6' },
    { id: 'trips', e: '✈️', n: 'Trips', c: '#2FB5A0' },
    { id: 'other', e: '✨', n: 'Other', c: '#9AA0AC' },
  ],
  in: [
    { id: 'salary', e: '💼', n: 'Salary', c: '#12B886' },
    { id: 'business', e: '📈', n: 'Business', c: '#4C9DFF' },
    { id: 'gift', e: '🎁', n: 'Gift', c: '#E879C6' },
    { id: 'pocket', e: '🪙', n: 'Pocket', c: '#FFC542' },
    { id: 'invest', e: '🌱', n: 'Invest', c: '#7BC043' },
    { id: 'other', e: '✨', n: 'Other', c: '#9AA0AC' },
  ],
};
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY', 'CNY', 'CHF', 'SAR', 'MYR', 'LKR', 'BDT', 'PKR', 'NPR', 'IDR', 'THB', 'KRW', 'BRL', 'MXN', 'ZAR', 'NGN', 'KES', 'NZD', 'HKD', 'PHP', 'VND', 'TRY'];

/* ---------- helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); };
const shiftMonth = (mk, k) => { const d = parse(mk + '-01'); d.setMonth(d.getMonth() + k); return iso(d).slice(0, 7); };
const monthName = (mk, opt = { month: 'long', year: 'numeric' }, loc) => parse(mk + '-01').toLocaleDateString(loc, opt);
const daysIn = (mk) => { const d = parse(mk + '-01'); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); };
const catOf = (t) => CATS[t.type].find((c) => c.id === t.cat) || CATS[t.type].at(-1);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const cents = (n) => Math.round(n * 100);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function guessCurrency() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (/Kolkata|Calcutta/.test(tz)) return 'INR';
    const region = (new Intl.Locale(navigator.language).maximize().region) || '';
    const map = { IN: 'INR', US: 'USD', GB: 'GBP', JP: 'JPY', AE: 'AED', SG: 'SGD', AU: 'AUD', CA: 'CAD', CN: 'CNY', CH: 'CHF', SA: 'SAR', MY: 'MYR', LK: 'LKR', BD: 'BDT', PK: 'PKR', NP: 'NPR', ID: 'IDR', TH: 'THB', KR: 'KRW', BR: 'BRL', MX: 'MXN', ZA: 'ZAR', NG: 'NGN', KE: 'KES', NZ: 'NZD', HK: 'HKD', PH: 'PHP', VN: 'VND', TR: 'TRY' };
    if (map[region]) return map[region];
    if ('DE FR IT ES NL BE AT IE PT FI GR'.includes(region) && region) return 'EUR';
  } catch {}
  return 'USD';
}

/* ---------- state ---------- */
const defaults = () => ({ currency: guessCurrency(), theme: 'auto', budget: 0 });
function cleanTx(t) {
  if (!t || (t.type !== 'in' && t.type !== 'out')) return null;
  const amount = Math.round(Number(t.amount) * 100) / 100;
  if (!(amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(t.date || '')) return null;
  return { id: String(t.id || uid()), type: t.type, amount, cat: String(t.cat || 'other'), note: String(t.note || '').slice(0, 80), date: t.date, ts: Number(t.ts) || Date.now() };
}
function normalize(raw) {
  if (!raw || !Array.isArray(raw.tx)) return null;
  const st = { ...defaults(), ...(raw.settings || {}) };
  if (!CURRENCIES.includes(st.currency)) st.currency = defaults().currency;
  st.budget = Math.max(0, Number(st.budget) || 0);
  return { tx: raw.tx.map(cleanTx).filter(Boolean), settings: st };
}
function load() {
  try { const s = normalize(JSON.parse(localStorage.getItem(KEY))); if (s) return s; } catch {}
  return { tx: [], settings: defaults() };
}
let S = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch { toast('Storage is full — export a backup'); }
}
const ui = { view: 'home', month: today().slice(0, 7), q: '', filter: 'all', limit: 80, tip: 0, shown: null };

/* ---------- money formatting ---------- */
let nf, nf0, nfc, digits, sym;
function setupFmt() {
  const cur = S.settings.currency;
  const mk = (o) => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol', ...o }); } catch { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, ...o }); } };
  nf = mk({});
  digits = nf.resolvedOptions().maximumFractionDigits;
  nf0 = mk({ minimumFractionDigits: 0, maximumFractionDigits: 0 });
  nfc = mk({ notation: 'compact', maximumFractionDigits: 1 });
  sym = nf.formatToParts(0).find((p) => p.type === 'currency').value;
}
const money = (n) => (Number.isInteger(n) ? nf0 : nf).format(n);
const short = (n) => (Math.abs(n) >= 100000 ? nfc.format(n) : money(n));

/* ---------- maths ---------- */
function stats(list) {
  let inc = 0, out = 0; const by = {};
  for (const t of list) {
    const c = cents(t.amount);
    if (t.type === 'in') inc += c; else { out += c; by[t.cat] = (by[t.cat] || 0) + c; }
  }
  const cats = Object.entries(by).map(([id, v]) => ({ cat: CATS.out.find((c) => c.id === id) || CATS.out.at(-1), total: v / 100 })).sort((a, b) => b.total - a.total);
  return { inc: inc / 100, out: out / 100, net: (inc - out) / 100, cats };
}
const inMonth = (mk) => S.tx.filter((t) => t.date.startsWith(mk));
const sorted = (list) => [...list].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.ts - a.ts));

/* ---------- small UI pieces ---------- */
function dayLabel(d) {
  const t = today(), y = iso(new Date(Date.now() - 864e5));
  if (d === t) return 'Today';
  if (d === y) return 'Yesterday';
  const o = { weekday: 'short', day: 'numeric', month: 'short' };
  if (d.slice(0, 4) !== t.slice(0, 4)) o.year = 'numeric';
  return parse(d).toLocaleDateString(undefined, o);
}
function txRow(t, withDate) {
  const c = catOf(t);
  const sub = [withDate ? dayLabel(t.date) : '', t.note].filter(Boolean).join(' · ');
  return `<button class="tx" data-act="edit" data-id="${esc(t.id)}">
    <span class="ico" style="--c:${c.c}">${c.e}</span>
    <span class="tx-main"><b>${c.n}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>
    <span class="amt num ${t.type}">${t.type === 'in' ? '+' : '−'}${money(t.amount)}</span>
  </button>`;
}
function monthSwitch() {
  const isNow = ui.month >= today().slice(0, 7);
  return `<div class="month"><button data-act="month" data-k="-1" aria-label="Previous month">‹</button>
    <b>${monthName(ui.month, { month: 'short', year: 'numeric' })}</b>
    <button data-act="month" data-k="1" aria-label="Next month" ${isNow ? 'disabled' : ''}>›</button></div>`;
}
function donut(st) {
  if (!st.out) return '';
  let acc = 0;
  const top = st.cats.slice(0, 5);
  const rest = st.cats.slice(5).reduce((s, x) => s + x.total, 0);
  const parts = rest ? [...top, { cat: { n: 'Everything else', c: '#9AA0AC', e: '✨' }, total: rest }] : top;
  const segs = parts.map((p) => {
    const pct = (p.total / st.out) * 100;
    const s = `<circle cx="21" cy="21" r="15.915" stroke="${p.cat.c}" stroke-dasharray="${Math.max(pct - 0.8, 0.5)} ${100 - Math.max(pct - 0.8, 0.5)}" stroke-dashoffset="${25 - acc}" stroke-linecap="round"/>`;
    acc += pct; return s;
  }).join('');
  const legend = parts.map((p) => `<div><i style="background:${p.cat.c}"></i><span>${p.cat.e} ${p.cat.n}</span><b class="num">${Math.round((p.total / st.out) * 100)}%</b></div>`).join('');
  return `<div class="donut-wrap"><svg class="donut" viewBox="0 0 42 42" role="img" aria-label="Spending by category">
    <circle cx="21" cy="21" r="15.915" stroke="var(--soft)"/>${segs}
    <text x="21" y="21.2">${esc(short(st.out))}</text><text class="s" x="21" y="25.6">spent</text></svg>
    <div class="legend">${legend}</div></div>`;
}
function tips(mk, st, list) {
  const out = [];
  if (!list.length) return ['Tap the big + to add your first one. I’ll do the maths. 🪙'];
  if (st.inc > 0) {
    const p = Math.round((st.net / st.inc) * 100);
    if (p >= 50) out.push(`You kept ${p}% of what came in. Tycoons are taking notes. 🎩`);
    else if (p >= 20) out.push(`You kept ${p}% of what came in. Future you says thanks. 🌱`);
    else if (p >= 0) out.push(`You kept ${p}% this month. Thin, but still green. 🙂`);
    else out.push(`You spent ${money(-st.net)} more than came in. Let’s call it investing in joy. 😬`);
  }
  if (st.cats[0]) out.push(`${st.cats[0].cat.e} ${st.cats[0].cat.n} ate ${Math.round((st.cats[0].total / st.out) * 100)}% of your spending.`);
  const isNow = mk === today().slice(0, 7);
  const dayN = isNow ? new Date().getDate() : daysIn(mk);
  const spendDays = new Set(list.filter((t) => t.type === 'out').map((t) => t.date)).size;
  if (dayN - spendDays > 0) out.push(`${dayN - spendDays} no-spend day${dayN - spendDays > 1 ? 's' : ''} so far. Monk mode. 🧘`);
  const big = list.filter((t) => t.type === 'out').sort((a, b) => b.amount - a.amount)[0];
  if (big) out.push(`Biggest single splurge: ${money(big.amount)} on ${catOf(big).e} ${catOf(big).n}.`);
  if (st.out && isNow && dayN < daysIn(mk)) out.push(`About ${money(Math.round(st.out / dayN))} a day. At this pace: ${money(Math.round((st.out / dayN) * daysIn(mk)))} by month end.`);
  return out;
}
const mood = (st) => (!st.inc && !st.out ? '🪙' : st.net < 0 ? '😬' : st.inc && st.net / st.inc >= 0.5 ? '🤑' : st.inc && st.net / st.inc >= 0.2 ? '😎' : '🙂');

/* ---------- views ---------- */
function vHome() {
  const list = inMonth(ui.month), st = stats(list), all = stats(S.tx);
  const hr = new Date().getHours();
  const hello = hr < 5 ? 'Up late? 🌙' : hr < 12 ? 'Good morning ☀️' : hr < 17 ? 'Good afternoon 👋' : 'Good evening 🌙';
  const len = money(all.net).length;
  const tp = tips(ui.month, st, list);
  const b = S.settings.budget;
  let budget = `<button class="ghost" data-act="budget">🎯 Set a monthly spending limit</button>`;
  if (b > 0) {
    const pct = Math.min(100, (st.out / b) * 100), left = Math.round((b - st.out) * 100) / 100;
    const isNow = ui.month === today().slice(0, 7), daysLeft = daysIn(ui.month) - new Date().getDate() + 1;
    budget = `<h2>Monthly limit <button class="link" data-act="budget">Change</button></h2>
      <div class="row"><b class="num" style="font-size:20px">${left >= 0 ? money(left) + ' left' : money(-left) + ' over'}</b><span class="sub num">of ${money(b)}</span></div>
      <div class="bar" style="margin:10px 0 8px"><i class="${pct >= 100 ? 'over' : pct >= 80 ? 'warn' : ''}" style="width:${pct}%"></i></div>
      <p class="sub">${left < 0 ? 'Over the limit. It happens. 🫣' : isNow ? `That’s about ${money(Math.floor(left / daysLeft))} a day for ${daysLeft} more day${daysLeft > 1 ? 's' : ''}.` : 'Stayed under the limit. 👏'}</p>`;
  }
  const recent = sorted(list).slice(0, 6);
  return `<header class="head"><div><p class="hello">${hello}</p><h1>Your money</h1></div>${monthSwitch()}</header>
  <section class="card hero"><span class="mood">${mood(st)}</span>
    <p class="lbl">You have</p><p class="big num ${len > 16 ? 'xlong' : len > 11 ? 'long' : ''}" id="bal" data-v="${all.net}">${money(ui.shown ?? all.net)}</p>
    <div class="pills"><div class="pill"><small>↓ Came in</small><b class="num">${short(st.inc)}</b></div><div class="pill"><small>↑ Went out</small><b class="num">${short(st.out)}</b></div></div>
  </section>
  ${S.tx.length ? `<button class="card says" data-act="tip" aria-label="Another insight"><img src="icons/icon.svg" alt=""><span><p>${esc(tp[ui.tip % tp.length])}</p>${tp.length > 1 ? '<small>Tap for another</small>' : ''}</span></button>` : ''}
  ${S.tx.length ? `<section class="card">${budget}</section>` : ''}
  ${st.out ? `<section class="card"><h2>Where it went</h2>${donut(st)}</section>` : ''}
  <section class="card ${st.out ? '' : 'wide'}">${recent.length ? `<h2>Latest <button class="link" data-act="go" data-view="activity">See all</button></h2><div class="list">${recent.map((t) => txRow(t, true)).join('')}</div>`
    : `<div class="empty"><img src="icons/icon.svg" alt=""><h3>${S.tx.length ? 'Nothing this month' : 'Hi, I’m Penny!'}</h3><p>${S.tx.length ? 'Tap + to add something.' : 'Tap the big + whenever money comes in or goes out. That’s the whole app.'}</p>
      ${S.tx.length ? '' : '<button class="btn alt" data-act="sample">Show me with pretend money</button>'}</div>`}</section>`;
}

function listHtml() {
  const q = ui.q.trim().toLowerCase();
  let list = sorted(S.tx);
  if (ui.filter !== 'all') list = list.filter((t) => t.type === ui.filter);
  if (q) list = list.filter((t) => (catOf(t).n + ' ' + t.note + ' ' + t.amount).toLowerCase().includes(q));
  if (!list.length) return `<div class="empty"><h3>${S.tx.length ? 'No matches' : 'Nothing here yet'}</h3><p>${S.tx.length ? 'Try a different word.' : 'Tap + to add your first one.'}</p></div>`;
  let html = '', last = '';
  const page = list.slice(0, ui.limit);
  const dayNet = {};
  for (const t of list) dayNet[t.date] = (dayNet[t.date] || 0) + (t.type === 'in' ? 1 : -1) * cents(t.amount);
  for (const t of page) {
    if (t.date !== last) { last = t.date; const n = dayNet[t.date] / 100; html += `<div class="day"><span>${dayLabel(t.date)}</span><span class="num">${n > 0 ? '+' : n < 0 ? '−' : ''}${money(Math.abs(n))}</span></div>`; }
    html += txRow(t);
  }
  if (list.length > page.length) html += `<button class="ghost" style="margin-top:12px" data-act="more-rows">Show more</button>`;
  return html;
}
function vActivity() {
  const chip = (id, label) => `<button class="chip ${ui.filter === id ? 'on' : ''}" data-act="filter" data-f="${id}">${label}</button>`;
  return `<header class="head"><h1>Activity</h1></header>
  <input class="search" id="q" type="search" placeholder="🔍  Search" value="${esc(ui.q)}" aria-label="Search" autocomplete="off">
  <div class="chips">${chip('all', 'All')}${chip('out', '↑ Went out')}${chip('in', '↓ Came in')}</div>
  <section class="card"><div class="list" id="list">${listHtml()}</div></section>`;
}

function vInsights() {
  const list = inMonth(ui.month), st = stats(list);
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(ui.month, i - 5));
  const ms = months.map((m) => ({ m, ...stats(inMonth(m)) }));
  const max = Math.max(1, ...ms.flatMap((x) => [x.inc, x.out]));
  const bars = ms.map((x) => `<div class="col ${x.m === ui.month ? 'cur' : ''}" title="${monthName(x.m)}: in ${money(x.inc)}, out ${money(x.out)}">
    <div class="pair"><i style="height:${(x.inc / max) * 100}%;background:var(--in)"></i><i style="height:${(x.out / max) * 100}%;background:var(--out)"></i></div>
    <span>${monthName(x.m, { month: 'short' })}</span></div>`).join('');
  const rate = st.inc ? Math.round((st.net / st.inc) * 100) : 0;
  const cats = st.cats.map((x) => `<div class="cat-row"><span class="ico" style="--c:${x.cat.c}">${x.cat.e}</span><div>
    <div class="row"><b>${x.cat.n}</b><span class="num"><b>${money(x.total)}</b> <span class="sub">${Math.round((x.total / st.out) * 100)}%</span></span></div>
    <div class="bar"><i style="width:${(x.total / st.cats[0].total) * 100}%;background:${x.cat.c}"></i></div></div></div>`).join('');
  const tp = tips(ui.month, st, list);
  return `<header class="head"><h1>Insights</h1>${monthSwitch()}</header>
  <div class="tiles wide">
    <div class="card tile"><small>↓ Came in</small><b class="num" style="color:var(--in)">${short(st.inc)}</b></div>
    <div class="card tile"><small>↑ Went out</small><b class="num">${short(st.out)}</b></div>
    <div class="card tile"><small>${st.net >= 0 ? 'Kept' : 'Overspent'}</small><b class="num" ${st.net < 0 ? 'style="color:var(--out)"' : ''}>${short(Math.abs(st.net))}</b></div>
    <div class="card tile"><small>Savings rate</small><b class="num">${st.inc ? rate + '%' : '—'}</b></div>
  </div>
  <section class="card"><h2>Last 6 months <span class="key"><span><i style="background:var(--in)"></i>In</span><span><i style="background:var(--out)"></i>Out</span></span></h2><div class="bars">${bars}</div></section>
  <section class="card"><h2>Penny noticed</h2><div class="facts">${tp.map((t) => `<div><span>•</span><span>${esc(t)}</span></div>`).join('')}</div></section>
  <section class="card wide"><h2>Where it went</h2>${cats || '<p class="sub">No spending this month. Suspiciously disciplined. 🧐</p>'}</section>
  <button class="ghost wide" data-act="export">📄 Export a report</button>`;
}

function vMore() {
  const st = S.settings;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let curNames; try { curNames = new Intl.DisplayNames(undefined, { type: 'currency' }); } catch {}
  const seg = (v, l) => `<button class="${st.theme === v ? 'on' : ''}" data-act="theme" data-v="${v}">${l}</button>`;
  return `<header class="head"><h1>More</h1></header>
  <section class="card"><h2>Take it with you</h2>
    <div class="two">
      <button class="big-btn" data-act="export" data-kind="pdf"><span>📄</span>PDF report<small>Pretty, printable</small></button>
      <button class="big-btn" data-act="export" data-kind="xlsx"><span>📊</span>Excel sheet<small>Every number</small></button>
    </div></section>
  ${standalone ? '' : `<section class="card"><h2>Put Penny on your home screen</h2>
    ${installEvt ? '<button class="btn" style="width:100%" data-act="install">Install app</button>'
      : `<p class="sub">${ios ? 'In Safari, tap <b>Share</b> <span aria-hidden="true">⬆️</span> then <b>Add to Home Screen</b>.' : 'Open your browser menu and choose <b>Install app</b> or <b>Add to Home screen</b>.'} It works offline, like a real app.</p>`}</section>`}
  <section class="card"><h2>Settings</h2>
    <label class="set"><span><b>Currency</b></span><select id="cur" aria-label="Currency">${CURRENCIES.map((c) => `<option value="${c}" ${c === st.currency ? 'selected' : ''}>${c}${curNames ? ' · ' + esc(curNames.of(c)) : ''}</option>`).join('')}</select></label>
    <div class="set"><span><b>Look</b></span><div class="seg">${seg('auto', 'Auto')}${seg('light', 'Light')}${seg('dark', 'Dark')}</div></div>
    <button class="set" data-act="budget"><span><b>Monthly limit</b><small>A gentle nudge, not a rule</small></span><em class="num">${st.budget ? money(st.budget) : 'Off'} ›</em></button>
  </section>
  <section class="card"><h2>Your data</h2>
    <button class="set" data-act="backup"><span><b>Save a backup</b><small>One file with everything in it</small></span><em>›</em></button>
    <button class="set" data-act="restore"><span><b>Restore a backup</b><small>Replaces what’s here</small></span><em>›</em></button>
    <button class="set" data-act="wipe"><span><b style="color:var(--out)">Erase everything</b><small>${S.tx.length} entr${S.tx.length === 1 ? 'y' : 'ies'} on this device</small></span><em>›</em></button>
  </section>
  <p class="foot">No account. No cloud. Your money stays on this device. 🔒</p>
  <input type="file" id="file" accept="application/json,.json" hidden>`;
}

const VIEWS = { home: vHome, activity: vActivity, insights: vInsights, more: vMore };
function render() {
  const el = $('#view');
  el.className = 'view' + (ui.view === 'activity' || ui.view === 'more' ? ' narrow' : '');
  el.innerHTML = VIEWS[ui.view]();
  document.querySelectorAll('.tab').forEach((b) => { const on = b.dataset.view === ui.view; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  const bal = $('#bal');
  if (bal) countUp(bal, ui.shown ?? Number(bal.dataset.v), Number(bal.dataset.v));
}
let raf;
function countUp(el, from, to) {
  cancelAnimationFrame(raf);
  ui.shown = to;
  if (from === to || reduced) { el.textContent = money(to); return; }
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 650), e = 1 - Math.pow(1 - k, 3);
    el.textContent = money(Math.round((from + (to - from) * e) * 100) / 100);
    if (k < 1) raf = requestAnimationFrame(step); else el.textContent = money(to);
  };
  raf = requestAnimationFrame(step);
}

/* ---------- add / edit sheet ---------- */
let draft = null;
function openSheet(tx) {
  draft = tx ? { ...tx, amt: String(tx.amount) } : { type: 'out', amt: '', cat: null, note: '', date: today() };
  const sh = $('#sheet');
  sh.hidden = false;
  sh.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-label="${tx ? 'Edit' : 'Add'}"></div>`;
  drawSheet();
}
function closeSheet() { draft = null; $('#sheet').hidden = true; $('#sheet').innerHTML = ''; }
const draftAmount = () => Math.round((parseFloat(draft.amt) || 0) * 100) / 100;
function amountHtml() {
  const [i, d] = (draft.amt || '0').split('.');
  const int = Number(i || 0).toLocaleString();
  return `<small>${esc(sym)}</small>${int}${d !== undefined ? '.' + d : ''}`;
}
function saveLabel() {
  if (!(draftAmount() > 0)) return ['How much?', false];
  if (!draft.cat) return ['Now pick a picture 👆', false];
  return [draft.id ? 'Save changes ✓' : draft.type === 'in' ? 'Add it ✓' : 'Done ✓', true];
}
function drawSheet() {
  const [label, ok] = saveLabel();
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', digits ? '.' : '', '0', '⌫'];
  $('#sheet .panel').innerHTML = `<div class="grab"></div>
  <div class="sheet-top">
    <button class="x" data-act="close" aria-label="Close">✕</button>
    <div class="toggle" role="tablist">
      <button class="out ${draft.type === 'out' ? 'on' : ''}" data-act="type" data-t="out">↑ Spent</button>
      <button class="in ${draft.type === 'in' ? 'on' : ''}" data-act="type" data-t="in">↓ Got</button>
    </div>
    ${draft.id ? '<button class="x del" data-act="delete" aria-label="Delete">🗑️</button>' : '<span></span>'}
  </div>
  <div class="amount num ${draft.amt ? '' : 'zero'}" id="amt" aria-live="polite">${amountHtml()}</div>
  <div class="cats" id="cats">${CATS[draft.type].map((c) => `<button class="cat ${draft.cat === c.id ? 'on' : ''}" style="--c:${c.c}" data-act="cat" data-c="${c.id}" aria-pressed="${draft.cat === c.id}"><span>${c.e}</span><small>${c.n}</small></button>`).join('')}</div>
  <div class="extra"><input id="note" maxlength="80" placeholder="Add a note (optional)" value="${esc(draft.note)}" aria-label="Note" autocomplete="off" enterkeyhint="done">
    <input id="date" type="date" value="${draft.date}" max="${today()}" aria-label="Date"></div>
  <div class="keys">${keys.map((k) => (k ? `<button data-act="key" data-k="${k}" ${k === '⌫' ? 'aria-label="Delete digit"' : ''}>${k}</button>` : '<span></span>')).join('')}</div>
  <button class="save ${ok ? '' : 'wait'}" id="save" data-act="save">${label}</button>`;
}
function refreshSheet() {
  const a = $('#amt'); a.innerHTML = amountHtml(); a.classList.toggle('zero', !draft.amt);
  const [label, ok] = saveLabel(); const s = $('#save'); s.textContent = label; s.classList.toggle('wait', !ok);
}
function pressKey(k) {
  let a = draft.amt;
  if (k === '⌫') a = a.slice(0, -1);
  else if (k === '.') { if (!digits || a.includes('.')) return; a = (a || '0') + '.'; }
  else {
    const [i, d] = a.split('.');
    if (d !== undefined ? d.length >= digits : i.length >= 11) return;
    a = a === '0' ? k : a + k;
  }
  draft.amt = a;
  refreshSheet();
}
function saveDraft() {
  const amount = draftAmount();
  if (!(amount > 0) || !draft.cat) {
    const el = amount > 0 ? $('#cats') : $('#amt');
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    return;
  }
  const t = cleanTx({ id: draft.id, type: draft.type, amount, cat: draft.cat, note: draft.note.trim(), date: draft.date || today(), ts: draft.ts });
  if (!t) return;
  const i = S.tx.findIndex((x) => x.id === t.id);
  const isNew = i < 0;
  if (isNew) S.tx.push(t); else S.tx[i] = t;
  save();
  if (isNew && S.tx.length === 1) navigator.storage?.persist?.().catch(() => {});
  closeSheet();
  if (t.date.slice(0, 7) !== ui.month && ui.view !== 'activity') ui.month = t.date.slice(0, 7) > today().slice(0, 7) ? ui.month : t.date.slice(0, 7);
  render();
  navigator.vibrate?.(12);
  if (isNew && t.type === 'in') { confetti(); toast(`${money(t.amount)} in the bank 🎉`); }
  else toast(isNew ? 'Saved ✓' : 'Updated ✓');
}

/* ---------- modal, toast, confetti ---------- */
function ask({ title, body = '', input, ok = 'OK', cancel = 'Cancel', danger }) {
  return new Promise((res) => {
    const m = $('#modal');
    m.hidden = false;
    m.innerHTML = `<div class="panel modal" role="alertdialog" aria-modal="true"><h3>${esc(title)}</h3>${body ? `<p>${esc(body)}</p>` : ''}
      ${input ? `<input id="ask-in" inputmode="decimal" placeholder="${esc(input.placeholder || '')}" value="${esc(input.value || '')}" autocomplete="off">` : ''}
      <div class="two"><button class="btn alt" data-r="0">${esc(cancel)}</button><button class="btn ${danger ? 'danger' : ''}" data-r="1">${esc(ok)}</button></div></div>`;
    const inp = $('#ask-in');
    inp?.focus(); inp?.select();
    const done = (v) => { m.hidden = true; m.innerHTML = ''; m.onclick = m.onkeydown = null; res(v); };
    m.onclick = (e) => {
      const r = e.target.closest('[data-r]');
      if (r) done(r.dataset.r === '1' ? (input ? inp.value : true) : null);
      else if (e.target === m) done(null);
    };
    m.onkeydown = (e) => { if (e.key === 'Enter') done(input ? inp.value : true); if (e.key === 'Escape') done(null); };
  });
}
let toastT;
function toast(msg, undo) {
  const t = $('#toast');
  clearTimeout(toastT);
  t.hidden = true; void t.offsetWidth;
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Undo</button>' : ''}`;
  t.hidden = false;
  if (undo) $('button', t).onclick = () => { undo(); t.hidden = true; };
  toastT = setTimeout(() => { t.hidden = true; }, undo ? 5000 : 2200);
}
function confetti() {
  if (reduced) return;
  const fx = $('#fx'), bits = ['🪙', '✨', '💚', '🪙', '🎉'];
  for (let i = 0; i < 26; i++) {
    const el = document.createElement('i');
    el.textContent = bits[i % bits.length];
    el.style.left = Math.random() * 100 + '%';
    el.style.animationDuration = 1.2 + Math.random() * 1.3 + 's';
    el.style.animationDelay = Math.random() * 0.3 + 's';
    el.style.fontSize = 16 + Math.random() * 16 + 'px';
    fx.append(el);
    setTimeout(() => el.remove(), 3000);
  }
}

/* ---------- settings & data ---------- */
function applyTheme() {
  const t = S.settings.theme;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t;
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  $('meta[name=theme-color]').content = dark ? '#0E0F11' : '#F6F5F1';
}
async function setBudget() {
  const v = await ask({ title: 'Monthly spending limit', body: 'How much would you like to spend in a month, at most? Leave empty to turn it off.', input: { value: S.settings.budget || '', placeholder: sym + ' 0' }, ok: 'Set' });
  if (v === null) return;
  const n = Math.round(parseFloat(String(v).replace(/[^\d.]/g, '')) * 100) / 100;
  S.settings.budget = n > 0 ? n : 0;
  save(); render();
  toast(S.settings.budget ? 'Limit set 🎯' : 'Limit turned off');
}
function sampleData() {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const scale = { INR: 60, JPY: 120, KRW: 1200, IDR: 12000, VND: 20000, LKR: 250, PKR: 220, BDT: 90, NPR: 100, NGN: 900, KES: 110, PHP: 45, THB: 30 }[S.settings.currency] || 1;
  const spend = [['food', 6, 22, .55, ['Lunch', 'Coffee', 'Pizza night', '']], ['groceries', 20, 70, .22, ['Weekly shop', '']], ['travel', 3, 18, .3, ['Cab', 'Metro', 'Fuel']], ['fun', 8, 40, .12, ['Movies', 'Game', 'Concert']], ['shopping', 15, 120, .08, ['Shoes', 'Gadget', '']], ['health', 10, 50, .04, ['Pharmacy', 'Gym']], ['gifts', 15, 60, .03, ['Birthday']], ['learning', 10, 40, .03, ['Books', 'Course']]];
  const add = (type, cat, amount, date, note) => S.tx.push({ id: uid(), type, cat, amount: Math.round(amount * scale), date, note, ts: Date.now() });
  const now = new Date();
  for (let back = 5; back >= 0; back--) {
    const first = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const mk = iso(first).slice(0, 7), last = back === 0 ? now.getDate() : daysIn(mk);
    add('in', 'salary', 3200 + back * 20, `${mk}-01`, 'Payday');
    add('out', 'home', 950, `${mk}-${pad(Math.min(2, last))}`, 'Rent');
    if (last >= 5) add('out', 'bills', 90 + rnd() * 60, `${mk}-05`, 'Electricity & internet');
    if (rnd() > .5 && last >= 15) add('in', 'business', 150 + rnd() * 500, `${mk}-15`, 'Side project');
    if (back === 2) add('out', 'trips', 520, `${mk}-18`, 'Weekend away');
    for (let d = 1; d <= last; d++) for (const [cat, lo, hi, p, notes] of spend) if (rnd() < p) add('out', cat, lo + rnd() * (hi - lo), `${mk}-${pad(d)}`, notes[Math.floor(rnd() * notes.length)]);
  }
  save(); ui.shown = 0; render(); confetti(); toast('Pretend money added. Erase it in More.');
}
async function deliver(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 15000);
}
function exportSheet(kind) {
  const y = ui.month.slice(0, 4);
  const ranges = [['month', monthName(ui.month)], ['year', 'All of ' + y], ['all', 'Everything']];
  const sh = $('#sheet');
  draft = null;
  sh.hidden = false;
  sh.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-label="Export"><div class="grab"></div>
    <div class="sheet-top"><button class="x" data-act="close" aria-label="Close">✕</button><b style="text-align:center;font-size:18px">Export a report</b><span></span></div>
    <p class="sub" style="text-align:center">What should go in it?</p>
    <div class="chips" style="justify-content:center" id="ranges">${ranges.map(([id, l], i) => `<button class="chip ${i === 0 ? 'on' : ''}" data-act="range" data-r="${id}">${esc(l)}</button>`).join('')}</div>
    <div class="two" style="margin:6px 0 4px">
      ${kind !== 'xlsx' ? '<button class="big-btn" data-act="do-export" data-kind="pdf"><span>📄</span>PDF report<small>Pretty, printable</small></button>' : ''}
      ${kind !== 'pdf' ? '<button class="big-btn" data-act="do-export" data-kind="xlsx"><span>📊</span>Excel sheet<small>Every number</small></button>' : ''}
    </div></div>`;
  if (kind) $('#sheet .two').style.gridTemplateColumns = '1fr';
}
async function doExport(kind, btn) {
  const r = $('#ranges .on').dataset.r, y = ui.month.slice(0, 4);
  const list = r === 'month' ? inMonth(ui.month) : r === 'year' ? S.tx.filter((t) => t.date.startsWith(y)) : S.tx;
  if (!list.length) { toast('Nothing to export for that period'); return; }
  const label = r === 'month' ? monthName(ui.month, undefined, 'en') : r === 'year' ? 'Year ' + y : 'All time';
  const base = 'Penny-report-' + (r === 'month' ? ui.month : r === 'year' ? y : 'all');
  const old = btn.innerHTML;
  btn.disabled = true; btn.innerHTML = '<span>⏳</span>Making it…<small>One moment</small>';
  try {
    const rows = [...list].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.ts - b.ts)).map((t) => ({ ...t, catName: catOf(t).n, color: catOf(t).c }));
    const st = stats(list);
    const blob = await window.PennyExport[kind]({ rows, label, currency: S.settings.currency, digits, st: { ...st, cats: st.cats.map((c) => ({ name: c.cat.n, color: c.cat.c, total: c.total })) } });
    closeSheet();
    await deliver(blob, `${base}.${kind}`);
    toast('Report ready ✓');
  } catch (e) {
    console.error(e);
    btn.disabled = false; btn.innerHTML = old;
    toast('Couldn’t make the report. Try again?');
  }
}
function restore(file) {
  const fr = new FileReader();
  fr.onload = async () => {
    let data; try { data = normalize(JSON.parse(fr.result)); } catch {}
    if (!data) { toast('That doesn’t look like a Penny backup'); return; }
    if (!(await ask({ title: 'Restore this backup?', body: `It has ${data.tx.length} entries and will replace the ${S.tx.length} on this device.`, ok: 'Restore' }))) return;
    S = data; save(); setupFmt(); applyTheme(); ui.shown = null; render(); toast('Backup restored ✓');
  };
  fr.readAsText(file);
}

/* ---------- events ---------- */
let installEvt = null;
const ACT = {
  go: (el) => { ui.view = el.dataset.view; ui.limit = 80; render(); scrollTo(0, 0); },
  add: () => openSheet(),
  edit: (el) => { const t = S.tx.find((x) => x.id === el.dataset.id); if (t) openSheet(t); },
  close: closeSheet,
  type: (el) => { if (draft.type === el.dataset.t) return; draft.type = el.dataset.t; draft.cat = null; drawSheet(); },
  cat: (el) => { draft.cat = el.dataset.c; document.querySelectorAll('#cats .cat').forEach((b) => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); refreshSheet(); navigator.vibrate?.(8); },
  key: (el) => pressKey(el.dataset.k),
  save: saveDraft,
  delete: () => {
    const t = S.tx.find((x) => x.id === draft.id);
    S.tx = S.tx.filter((x) => x.id !== draft.id);
    save(); closeSheet(); render();
    toast('Deleted', () => { S.tx.push(t); save(); render(); });
  },
  month: (el) => { ui.month = shiftMonth(ui.month, Number(el.dataset.k)); ui.tip = 0; render(); },
  tip: () => { ui.tip++; render(); },
  filter: (el) => { ui.filter = el.dataset.f; ui.limit = 80; render(); },
  'more-rows': () => { ui.limit += 120; $('#list').innerHTML = listHtml(); },
  budget: setBudget,
  sample: sampleData,
  theme: (el) => { S.settings.theme = el.dataset.v; save(); applyTheme(); render(); },
  export: (el) => exportSheet(el.dataset.kind),
  range: (el) => document.querySelectorAll('#ranges .chip').forEach((b) => b.classList.toggle('on', b === el)),
  'do-export': (el) => doExport(el.dataset.kind, el),
  backup: () => deliver(new Blob([JSON.stringify({ app: 'penny', v: 1, exported: new Date().toISOString(), ...S }, null, 1)], { type: 'application/json' }), `Penny-backup-${today()}.json`),
  restore: () => $('#file').click(),
  wipe: async () => {
    if (!S.tx.length) { toast('Already empty'); return; }
    if (!(await ask({ title: 'Erase everything?', body: `All ${S.tx.length} entries will be removed from this device. This can’t be undone.`, ok: 'Erase', danger: true }))) return;
    S.tx = []; S.settings.budget = 0; save(); ui.shown = null; render(); toast('All clear');
  },
  install: async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; render(); },
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) { ACT[el.dataset.act]?.(el); return; }
  if (e.target.id === 'sheet') closeSheet();
});
document.addEventListener('input', (e) => {
  const id = e.target.id;
  if (id === 'q') { ui.q = e.target.value; ui.limit = 80; $('#list').innerHTML = listHtml(); }
  else if (id === 'note' && draft) draft.note = e.target.value;
  else if (id === 'date' && draft) draft.date = e.target.value || today();
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'cur') { S.settings.currency = e.target.value; save(); setupFmt(); render(); }
  else if (e.target.id === 'file' && e.target.files[0]) { restore(e.target.files[0]); e.target.value = ''; }
});
document.addEventListener('keydown', (e) => {
  if (!$('#modal').hidden) return;
  if ($('#sheet').hidden) {
    if ((e.key === 'n' || e.key === '+') && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !e.metaKey && !e.ctrlKey) { e.preventDefault(); openSheet(); }
    return;
  }
  if (e.key === 'Escape') { closeSheet(); return; }
  if (!draft) return;
  const inField = e.target.tagName === 'INPUT';
  if (e.key === 'Enter') { e.preventDefault(); e.target.blur?.(); saveDraft(); return; }
  if (inField || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^\d$/.test(e.key)) pressKey(e.key);
  else if (e.key === '.' || e.key === ',') pressKey('.');
  else if (e.key === 'Backspace') pressKey('⌫');
});
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (ui.view === 'more') render(); });
addEventListener('appinstalled', () => { installEvt = null; if (ui.view === 'more') render(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

/* ---------- go ---------- */
setupFmt();
applyTheme();
ui.shown = 0;
render();
if (new URLSearchParams(location.search).has('add')) openSheet();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
})();
