/* Penny — a simple, visual money tracker. Everything lives on this device. */
(() => {
'use strict';

const KEY = 'penny.v1';
const DEFAULT_CATS = {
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

let CATS = DEFAULT_CATS; // points at the user's own list (S.cats) once data is loaded
const XFER = { id: 'xfer', e: '🔁', n: 'Transfer', c: '#9AA0AC' };
const EVERY = { week: 'Weekly', month: 'Monthly', year: 'Yearly' };
let form = null, sb = null, curOut = null; // sb: bill being edited · curOut: outing on screen
const accOn = () => !!S.settings.accounts;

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
const catOf = (t) => (t.type === 'xfer' ? XFER : CATS[t.type].find((c) => c.id === t.cat) || CATS[t.type].find((c) => c.id === 'other') || CATS[t.type].at(-1));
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
const defaults = () => ({ currency: guessCurrency(), theme: 'auto', budget: 0, accounts: false, quick: false, split: false });
const plainText = (v, n) => String(v ?? '').replace(/[<>&"'`]/g, '').trim().slice(0, n);
function cleanTx(t) {
  if (!t || !['in', 'out', 'xfer'].includes(t.type)) return null;
  const amount = Math.round(Number(t.amount) * 100) / 100;
  if (!(amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(t.date || '')) return null;
  const o = { id: String(t.id || uid()), type: t.type, amount, cat: t.type === 'xfer' ? 'xfer' : String(t.cat || 'other'), note: String(t.note || '').slice(0, 80), date: t.date, ts: Number(t.ts) || Date.now() };
  if (t.acc) o.acc = String(t.acc);
  if (t.type === 'xfer') { if (!t.acc || !t.to || t.to === t.acc) return null; o.to = String(t.to); }
  if (t.rid) o.rid = String(t.rid);
  if (t.sid) o.sid = String(t.sid);
  return o;
}
function cleanCat(c) {
  if (!c || !c.id || !plainText(c.n, 14)) return null;
  const o = { id: String(c.id), e: plainText(c.e, 8) || '✨', n: plainText(c.n, 14), c: /^#[0-9a-f]{6}$/i.test(c.c) ? c.c : '#9AA0AC' };
  if (Number(c.limit) > 0) o.limit = Math.round(Number(c.limit) * 100) / 100;
  return o;
}
function cleanCats(raw) {
  const out = {};
  for (const k of ['out', 'in']) {
    const l = (Array.isArray(raw?.[k]) ? raw[k] : []).map(cleanCat).filter(Boolean);
    out[k] = l.length ? l : DEFAULT_CATS[k].map((c) => ({ ...c }));
    if (!out[k].some((c) => c.id === 'other')) out[k].push({ ...DEFAULT_CATS[k].at(-1) });
  }
  return out;
}
const DEFAULT_ACCOUNTS = [{ id: 'cash', name: 'Cash', e: '💵' }, { id: 'bank', name: 'Bank', e: '🏦' }, { id: 'card', name: 'Card', e: '💳' }];
function cleanOuting(o) {
  if (!o || !plainText(o.name, 30)) return null;
  const amt = (v) => Math.max(0, Math.round((Number(v) || 0) * 100) / 100), arr = (a) => (Array.isArray(a) ? a : []);
  const people = [{ id: 'me', name: 'You' }, ...arr(o.people).filter((p) => p && p.id && p.id !== 'me' && plainText(p.name, 16)).map((p) => ({ id: String(p.id), name: plainText(p.name, 16) }))];
  const ok = (id) => people.some((p) => p.id === id);
  const bills = arr(o.bills).map((b) => {
    const items = arr(b && b.items).map((it) => (it && amt(it.a) > 0 ? { id: String(it.id || uid()), n: plainText(it.n, 40) || 'Item', a: amt(it.a), who: arr(it.who).map(String).filter(ok) } : null)).filter(Boolean);
    return items.length && ok(b.payer) && /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? { id: String(b.id || uid()), title: plainText(b.title, 40) || 'Bill', date: b.date, payer: String(b.payer), cat: String(b.cat || 'other'), items, extra: amt(b.extra), disc: amt(b.disc) } : null;
  }).filter(Boolean);
  const paid = arr(o.paid).map((p) => (p && ok(p.from) && ok(p.to) && amt(p.amount) > 0 ? { id: String(p.id || uid()), from: String(p.from), to: String(p.to), amount: amt(p.amount), date: String(p.date || '') } : null)).filter(Boolean);
  return { id: String(o.id || uid()), name: plainText(o.name, 30), people, bills, paid, ts: Number(o.ts) || Date.now() };
}
function normalize(raw) {
  if (!raw || !Array.isArray(raw.tx)) return null;
  const st = { ...defaults(), ...(raw.settings || {}) };
  if (!CURRENCIES.includes(st.currency)) st.currency = defaults().currency;
  st.budget = Math.max(0, Number(st.budget) || 0);
  const arr = (a) => (Array.isArray(a) ? a : []);
  const accounts = arr(raw.accounts).map((a) => (a && a.id && plainText(a.name, 14) ? { id: String(a.id), name: plainText(a.name, 14), e: plainText(a.e, 8) || '💰' } : null)).filter(Boolean);
  const rules = arr(raw.rules).map((r) => {
    const t = r && cleanTx({ ...r, id: 'x', date: r.next });
    return t && ['week', 'month', 'year'].includes(r.every) ? { id: String(r.id || uid()), type: t.type, amount: t.amount, cat: t.cat, note: t.note, acc: t.acc, to: t.to, every: r.every, day: Math.min(31, Math.max(1, Number(r.day) || 1)), next: r.next } : null;
  }).filter(Boolean);
  const goals = arr(raw.goals).map((g) => (g && plainText(g.name, 20) && Number(g.target) > 0 ? { id: String(g.id || uid()), name: plainText(g.name, 20), e: plainText(g.e, 8) || '🫙', target: Math.round(Number(g.target) * 100) / 100, saved: Math.max(0, Math.round((Number(g.saved) || 0) * 100) / 100) } : null)).filter(Boolean);
  return { tx: raw.tx.map(cleanTx).filter(Boolean), settings: st, cats: cleanCats(raw.cats), accounts: accounts.length ? accounts : DEFAULT_ACCOUNTS.map((a) => ({ ...a })), rules, goals, outings: arr(raw.outings).map(cleanOuting).filter(Boolean) };
}
/* Data format version. When the shape of stored data changes, bump DATA_V and add a step to migrate()
   so data written by any older version of the app is upgraded instead of dropped.
   v1: entries + settings.  v2: adds categories, accounts, repeating rules and savings jars.  v3: adds outings (split bills).
   Everything added after v1 is optional and filled in by normalize(). */
const DATA_V = 3;
function migrate(raw) {
  if (!raw || typeof raw !== 'object') return raw;
  const v = Number(raw.v) || 1;
  if (v < 3) raw.v = 3; // nothing to convert: older entries are valid as they are
  return raw;
}
let rescue = null; // stored data this version couldn't fully read; kept as a restore point, never discarded
function load() {
  const text = localStorage.getItem(KEY);
  if (!text) return normalize({ tx: [] });
  try {
    const raw = migrate(JSON.parse(text)), s = normalize(raw);
    if (s) { if (s.tx.length !== raw.tx.length) rescue = text; return s; }
  } catch {}
  rescue = text;
  return normalize({ tx: [] });
}
let S = load();
CATS = S.cats;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ v: DATA_V, ...S })); }
  catch { toast('Storage is full — export a backup'); }
}

/* ---------- restore points: automatic safety copies, kept in IndexedDB apart from the live data ---------- */
const SNAP_KEEP = 10;
const snapDB = () => new Promise((res, rej) => {
  const r = indexedDB.open('penny', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('snaps', { keyPath: 'id' });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function snapRun(mode, fn) {
  const db = await snapDB();
  return new Promise((res, rej) => { const t = db.transaction('snaps', mode), q = fn(t.objectStore('snaps')); t.oncomplete = () => { db.close(); res(q?.result); }; t.onerror = t.onabort = () => { db.close(); rej(t.error); }; });
}
const snapList = async () => { try { return (await snapRun('readonly', (st) => st.getAll())).sort((a, b) => b.id - a.id); } catch { return []; } };
async function snapshot(why, extra) {
  try {
    if (!extra && !S.tx.length) return;
    await snapRun('readwrite', (st) => st.put({ id: Date.now(), why, count: S.tx.length, data: extra ? null : JSON.parse(JSON.stringify(S)), ...extra }));
    const all = await snapList(), old = all.filter((x) => !x.raw).slice(SNAP_KEEP);
    if (old.length) await snapRun('readwrite', (st) => { old.forEach((x) => st.delete(x.id)); });
  } catch {}
}
async function startupSafety() {
  if (rescue) { await snapshot('Unreadable data kept safe', { raw: rescue, count: 0 }); toast('Some saved data couldn’t be read. A copy is kept in More → Restore points.'); }
  const last = (await snapList()).find((x) => x.data);
  if (!last || iso(new Date(last.id)) !== today()) await snapshot('Automatic');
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
    if (t.type === 'xfer') continue;
    if (t.type === 'in') inc += c; else { out += c; const id = catOf(t).id; by[id] = (by[id] || 0) + c; }
  }
  const cats = Object.entries(by).map(([id, v]) => ({ cat: catOf({ type: 'out', cat: id }), total: v / 100 })).sort((a, b) => b.total - a.total);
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
  const c = catOf(t), acc = (id) => S.accounts.find((a) => a.id === id) || S.accounts[0];
  const where = t.type === 'xfer' ? `${acc(t.acc).e} ${acc(t.acc).name} → ${acc(t.to).e} ${acc(t.to).name}` : accOn() ? `${acc(t.acc).e} ${acc(t.acc).name}` : '';
  const sub = [withDate ? dayLabel(t.date) : '', where, t.note, t.rid ? '🔁' : ''].filter(Boolean).join(' · ');
  return `<button class="tx" data-act="edit" data-id="${esc(t.id)}">
    <span class="ico" style="--c:${c.c}">${c.e}</span>
    <span class="tx-main"><b>${c.n}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>
    <span class="amt num ${t.type}">${t.type === 'in' ? '+' : t.type === 'out' ? '−' : ''}${money(t.amount)}</span>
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
function dayLine(mk, list) {
  const n = daysIn(mk), last = mk === today().slice(0, 7) ? new Date().getDate() : n, per = Array(n + 1).fill(0);
  for (const t of list) if (t.type === 'out') per[Math.min(Number(t.date.slice(8)), last)] += cents(t.amount);
  let run = 0; const pts = [];
  for (let d = 1; d <= last; d++) { run += per[d]; pts.push(run / 100); }
  if (!run) return '';
  const W = 300, H = 100, top = 34, X = (i) => (n > 1 ? (i / (n - 1)) * W : 0), Y = (v) => H - 4 - (v / pts[pts.length - 1]) * (H - 4 - top);
  let d = `M${X(0)} ${Y(pts[0])}`;
  for (let i = 1; i < pts.length; i++) { const mx = (X(i - 1) + X(i)) / 2; d += ` C${mx} ${Y(pts[i - 1])} ${mx} ${Y(pts[i])} ${X(i)} ${Y(pts[i])}`; }
  const ex = X(pts.length - 1), ey = Y(pts[pts.length - 1]), lx = (ex / W) * 100;
  return `<section class="card"><h2>Day by day <span class="sub">spending adds up</span></h2>
    <div class="dl"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Spending so far this month, day by day">
      <defs><linearGradient id="dlg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--coral)" stop-opacity=".3"/><stop offset="1" stop-color="var(--coral)" stop-opacity="0"/></linearGradient></defs>
      <line x1="0" y1="${H - 4}" x2="${W}" y2="${H - 4}"/><path class="a" d="${d} L${ex} ${H - 4} L0 ${H - 4} Z"/><path class="l" d="${d}"/></svg>
      <i class="dot" style="left:${lx}%;top:${(ey / H) * 100}%"></i><b class="tip num" style="left:${Math.min(86, Math.max(14, lx))}%;top:${(ey / H) * 100}%">${esc(short(run / 100))}</b></div>
    <div class="dl-x"><span>1</span><span>${Math.round(n / 2)}</span><span>${n}</span></div></section>`;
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
  let budget = `<button class="ghost lav" data-act="budget">🎯 Set a monthly spending limit</button>`;
  if (b > 0) {
    const pct = Math.min(100, (st.out / b) * 100), left = Math.round((b - st.out) * 100) / 100;
    const isNow = ui.month === today().slice(0, 7), daysLeft = daysIn(ui.month) - new Date().getDate() + 1;
    budget = `<h2>Monthly limit <button class="link" data-act="budget">Change</button></h2>
      <div class="row"><b class="num" style="font-size:20px">${left >= 0 ? money(left) + ' left' : money(-left) + ' over'}</b><span class="sub num">of ${money(b)}</span></div>
      <div class="bar" style="margin:10px 0 8px"><i class="${pct >= 100 ? 'over' : pct >= 80 ? 'warn' : ''}" style="width:${pct}%"></i></div>
      <p class="sub">${left < 0 ? 'Over the limit. It happens. 🫣' : isNow ? `That’s about ${money(Math.floor(left / daysLeft))} a day for ${daysLeft} more day${daysLeft > 1 ? 's' : ''}.` : 'Stayed under the limit. 👏'}</p>`;
  }
  const recent = sorted(list).slice(0, 6);
  return `<header class="head"><div class="who"><img src="icons/icon.svg" alt=""><div><p class="hello">${hello}</p><h1>Your money</h1></div></div>${monthSwitch()}</header>
  <section class="card hero"><span class="mood">${mood(st)}</span>
    <p class="lbl">You have</p><p class="big num ${len > 16 ? 'xlong' : len > 11 ? 'long' : ''}" id="bal" data-v="${all.net}">${money(ui.shown ?? all.net)}</p>
    ${jarLine(all.net)}<div class="pills"><div class="pill"><i class="in">↓</i><span><small>Came in</small><b class="num">${short(st.inc)}</b></span></div><div class="pill"><i class="out">↑</i><span><small>Went out</small><b class="num">${short(st.out)}</b></span></div></div>
  </section>
  ${homeExtras(st)}${splitHome()}
  ${S.tx.length ? `<button class="card says sun" data-act="tip" aria-label="Another insight"><img src="icons/icon.svg" alt=""><span><p>${esc(tp[ui.tip % tp.length])}</p>${tp.length > 1 ? '<small>Tap for another</small>' : ''}</span></button>` : ''}
  ${S.tx.length ? (b > 0 ? `<section class="card lav">${budget}</section>` : budget) : ''}
  ${S.tx.length >= 20 && (!S.settings.lastBackup || parse(today()) - parse(S.settings.lastBackup) > 30 * 864e5) ? `<section class="card wide rose"><div class="row" style="align-items:center"><span><b>🛟 ${S.settings.lastBackup ? 'It’s been a while since your last backup' : 'You haven’t made a backup yet'}</b><br><span class="sub">One file, so a lost phone isn’t lost money notes.</span></span><button class="btn" data-act="backup">Export</button></div></section>` : ''}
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
  for (const t of list) dayNet[t.date] = (dayNet[t.date] || 0) + (t.type === 'in' ? 1 : t.type === 'out' ? -1 : 0) * cents(t.amount);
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
    <div class="pair"><u><i class="${x.inc ? '' : 'nil'}" style="height:${(x.inc / max) * 100}%;background:var(--accent)"></i></u><u><i class="${x.out ? '' : 'nil'}" style="height:${(x.out / max) * 100}%;background:var(--coral)"></i></u></div>
    <span>${monthName(x.m, { month: 'short' })}</span></div>`).join('');
  const rate = st.inc ? Math.round((st.net / st.inc) * 100) : 0;
  const cats = st.cats.map((x) => `<div class="cat-row"><span class="ico" style="--c:${x.cat.c}">${x.cat.e}</span><div>
    <div class="row"><b>${x.cat.n}</b><span class="num"><b>${money(x.total)}</b> <span class="sub">${x.cat.limit ? 'of ' + money(x.cat.limit) : Math.round((x.total / st.out) * 100) + '%'}</span></span></div>
    <div class="bar">${x.cat.limit ? `<i class="${x.total >= x.cat.limit ? 'over' : x.total >= x.cat.limit * 0.8 ? 'warn' : ''}" style="width:${Math.min(100, (x.total / x.cat.limit) * 100)}%"></i>` : `<i style="width:${(x.total / st.cats[0].total) * 100}%;background:${x.cat.c}"></i>`}</div></div></div>`).join('');
  const tp = tips(ui.month, st, list);
  return `<header class="head"><h1>Insights</h1>${monthSwitch()}</header>
  <div class="tiles wide">
    <div class="tile mint"><i>↓</i><span><small>Came in</small><b class="num">${short(st.inc)}</b></span></div>
    <div class="tile rose"><i>↑</i><span><small>Went out</small><b class="num">${short(st.out)}</b></span></div>
    <div class="tile sun"><i>${st.net >= 0 ? '🏦' : '🫣'}</i><span><small>${st.net >= 0 ? 'Kept' : 'Overspent'}</small><b class="num">${short(Math.abs(st.net))}</b></span></div>
    <div class="tile lav"><i>🌱</i><span><small>Savings rate</small><b class="num">${st.inc ? rate + '%' : '—'}</b></span></div>
  </div>
  <section class="card"><h2>Last 6 months <span class="key"><span><i style="background:var(--accent)"></i>In</span><span><i style="background:var(--coral)"></i>Out</span></span></h2><div class="bars">${bars}</div></section>
  ${dayLine(ui.month, list)}
  <section class="card sun"><h2>Penny noticed</h2><div class="facts">${tp.map((t) => `<div><span>•</span><span>${esc(t)}</span></div>`).join('')}</div></section>
  <section class="card"><h2>Where it went</h2>${cats || '<p class="sub">No spending this month. Suspiciously disciplined. 🧐</p>'}</section>
  <div class="two wide"><button class="ghost" data-act="wrap">🎁 Your ${ui.month.slice(0, 4)} in review</button><button class="ghost" data-act="export">📄 Export a report</button></div>`;
}

function vMore() {
  const st = S.settings;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let curNames; try { curNames = new Intl.DisplayNames(undefined, { type: 'currency' }); } catch {}
  const aiCfg = window.PennyAI.loadCfg(), aiOn = window.PennyAI.ready(aiCfg);
  const seg = (v, l) => `<button class="${st.theme === v ? 'on' : ''}" data-act="theme" data-v="${v}">${l}</button>`;
  return `<header class="head"><h1>More</h1></header>
  <section class="card"><h2>Take it with you</h2>
    <div class="two">
      <button class="big-btn rose" data-act="export" data-kind="pdf"><span>📄</span>PDF report<small>Pretty, printable</small></button>
      <button class="big-btn mint" data-act="export" data-kind="xlsx"><span>📊</span>Excel sheet<small>Every number</small></button>
    </div></section>
  ${standalone ? '' : `<section class="card"><h2>Put Penny on your home screen</h2>
    ${installEvt ? '<button class="btn" style="width:100%" data-act="install">Install app</button>'
      : `<p class="sub">${ios ? 'In Safari, tap <b>Share</b> <span aria-hidden="true">⬆️</span> then <b>Add to Home Screen</b>.' : 'Open your browser menu and choose <b>Install app</b> or <b>Add to Home screen</b>.'} It works offline, like a real app.</p>`}</section>`}
  <section class="card lav"><h2>Smart import <span class="tag">Optional</span></h2>
    ${aiOn ? `<button class="btn" style="width:100%" data-act="import">✨ Read a bank statement</button>
      <button class="set" style="margin-top:6px" data-act="ai-settings"><span><b>AI settings</b><small>${esc(AI.PROVIDERS[aiCfg.provider].name)} · ${esc(AI.modelOf(aiCfg))}</small></span><em>›</em></button>`
      : `<p class="sub" style="margin-bottom:12px">Let an AI read your bank statement and fill Penny in for you. It runs on your own API key (Anthropic, OpenAI, or any OpenAI-compatible service), so nothing goes through anyone else.</p>
      <button class="ghost" data-act="ai-settings">🔑 Set up with my API key</button>`}
  </section>
  <section class="card"><h2>Settings</h2>
    <label class="set"><span><b>Currency</b></span><select id="cur" aria-label="Currency">${CURRENCIES.map((c) => `<option value="${c}" ${c === st.currency ? 'selected' : ''}>${c}${curNames ? ' · ' + esc(curNames.of(c)) : ''}</option>`).join('')}</select></label>
    <div class="set"><span><b>Look</b></span><div class="seg">${seg('auto', 'Auto')}${seg('light', 'Light')}${seg('dark', 'Dark')}</div></div>
    <button class="set" data-act="budget"><span><b>Monthly limit</b><small>A gentle nudge, not a rule</small></span><em class="num">${st.budget ? money(st.budget) : 'Off'} ›</em></button>
  </section>
  ${extrasCard()}
  <section class="card"><h2>Your data</h2>
    <button class="set" data-act="backup"><span><b>Export a backup</b><small>${st.lastBackup ? 'Last exported ' + ago(st.lastBackup) : 'One file with everything in it · never exported'}</small></span><em>›</em></button>
    <button class="set" data-act="restore"><span><b>Import a backup</b><small>Add what’s missing, or replace</small></span><em>›</em></button>
    <button class="set" data-act="snaps"><span><b>Restore points</b><small>Automatic safety copies on this device</small></span><em>›</em></button>
    <button class="set" data-act="wipe"><span><b style="color:var(--out)">Erase everything</b><small>${S.tx.length} entr${S.tx.length === 1 ? 'y' : 'ies'} on this device</small></span><em>›</em></button>
  </section>
  <p class="foot">No account. No cloud. Your money stays on this device. 🔒</p>
  <button class="link" style="justify-self:center" data-act="update-check">Version ${APP_V} · Check for updates</button>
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
  draft = tx ? { ...tx, amt: String(tx.amount) } : { type: 'out', amt: '', cat: null, note: '', date: today(), rep: '' };
  draft._acc = tx?.acc;
  if (!S.accounts.some((a) => a.id === draft.acc)) draft.acc = S.accounts[0].id;
  if (!S.accounts.some((a) => a.id === draft.to) || draft.to === draft.acc) draft.to = (S.accounts.find((a) => a.id !== draft.acc) || {}).id;
  const sh = $('#sheet');
  sh.hidden = false;
  sh.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-label="${tx ? 'Edit' : 'Add'}"></div>`;
  drawSheet();
}
function closeSheet() { pending = null; form = null; sb = null; curOut = null; imp?.ctrl?.abort(); imp = null; aiDraft = null; draft = null; $('#sheet').hidden = true; $('#sheet').innerHTML = ''; }
const draftAmount = () => Math.round((parseFloat(draft.amt) || 0) * 100) / 100;
function amountHtml() {
  const [i, d] = (draft.amt || '0').split('.');
  const int = Number(i || 0).toLocaleString();
  return `<small>${esc(sym)}</small>${int}${d !== undefined ? '.' + d : ''}`;
}
function saveLabel() {
  if (!(draftAmount() > 0)) return ['How much?', false];
  if (draft.type === 'xfer') return draft.to && draft.to !== draft.acc ? [draft.id ? 'Save changes ✓' : 'Move it ✓', true] : ['Pick two different accounts', false];
  if (!draft.cat) return ['Now pick a picture 👆', false];
  return [draft.id ? 'Save changes ✓' : draft.type === 'in' ? 'Add it ✓' : 'Done ✓', true];
}
const shortDay = (d) => (d === today() ? 'Today' : d === iso(new Date(Date.now() - 864e5)) ? 'Yesterday' : parse(d).toLocaleDateString(undefined, d.slice(0, 4) === today().slice(0, 4) ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: '2-digit' }));
function drawSheet() {
  const [label, ok] = saveLabel(), x = draft.type === 'xfer', multi = accOn();
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', digits ? '.' : '', '0', '⌫'];
  const tg = (t, l) => `<button class="${t} ${draft.type === t ? 'on' : ''}" data-act="type" data-t="${t}">${l}</button>`;
  const accRow = (key, lbl) => `<div class="accs"><small>${lbl}</small>${S.accounts.map((a) => `<button class="chip ${draft[key] === a.id ? 'on' : ''}" data-act="acc" data-key="${key}" data-id="${a.id}">${a.e} ${a.name}</button>`).join('')}</div>`;
  $('#sheet .panel').innerHTML = `<div class="grab"></div>
  <div class="sheet-top">
    <button class="x" data-act="close" aria-label="Close">✕</button>
    <div class="toggle ${multi ? 'three' : ''}" role="tablist">${tg('out', '↑ Spent')}${tg('in', '↓ Got')}${multi || x ? tg('xfer', '⇄ Move') : ''}</div>
    ${draft.id ? '<button class="x del" data-act="delete" aria-label="Delete">🗑️</button>'
      : `<button class="x rep ${draft.rep ? 'on' : ''}" data-act="rep" aria-label="Repeat: ${draft.rep ? EVERY[draft.rep] : 'off'}">🔁${draft.rep ? `<small>${EVERY[draft.rep]}</small>` : ''}</button>`}
  </div>
  <div class="amount-wrap"><div class="amount num ${draft.amt ? '' : 'zero'}" id="amt" aria-live="polite">${amountHtml()}</div>
    ${!x && window.PennyAI.ready(window.PennyAI.loadCfg()) ? '<button class="x scan" data-act="scan" aria-label="Scan a receipt">📷</button>' : ''}</div>
  ${multi || x ? `<div id="accs">${accRow('acc', x ? 'From' : draft.type === 'in' ? 'Into' : 'From')}${x ? accRow('to', 'To') : ''}</div>` : ''}
  ${x ? '' : `<div class="cats" id="cats">${CATS[draft.type].map((c) => `<button class="cat ${draft.cat === c.id ? 'on' : ''}" style="--c:${c.c}" data-act="cat" data-c="${esc(c.id)}" aria-pressed="${draft.cat === c.id}"><span>${c.e}</span><small>${c.n}</small></button>`).join('')}</div>`}
  <div class="extra"><input id="note" maxlength="80" placeholder="Add a note (optional)" value="${esc(draft.note)}" aria-label="Note" autocomplete="off" enterkeyhint="done">
    <label class="datechip"><span id="date-l">📅 ${esc(shortDay(draft.date))}</span><input id="date" type="date" value="${draft.date}" max="${today()}" aria-label="Date"></label></div>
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
  if (!saveLabel()[1]) {
    const el = amount > 0 ? ($('#cats') || $('#accs')) : $('#amt');
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    return;
  }
  const x = draft.type === 'xfer';
  const t = cleanTx({ id: draft.id, type: draft.type, amount, cat: draft.cat, note: draft.note.trim(), date: draft.date || today(), ts: draft.ts, acc: accOn() || x ? draft.acc : draft._acc, to: x ? draft.to : undefined, rid: draft.rid });
  if (!t) return;
  const i = S.tx.findIndex((y) => y.id === t.id);
  const isNew = i < 0;
  if (isNew && draft.rep) {
    const day = parse(t.date).getDate();
    const rule = { id: uid(), type: t.type, amount: t.amount, cat: t.cat, note: t.note, acc: t.acc, to: t.to, every: draft.rep, day, next: nextDate(t.date, draft.rep, day) };
    S.rules.push(rule); t.rid = rule.id;
  }
  if (isNew) S.tx.push(t); else S.tx[i] = t;
  const rep = isNew && draft.rep;
  save();
  if (isNew && S.tx.length === 1) navigator.storage?.persist?.().catch(() => {});
  closeSheet();
  if (t.date.slice(0, 7) !== ui.month && ui.view !== 'activity') ui.month = t.date.slice(0, 7) > today().slice(0, 7) ? ui.month : t.date.slice(0, 7);
  if (rep) runRules(true);
  render();
  navigator.vibrate?.(12);
  if (isNew && t.type === 'in') { confetti(); toast(`${money(t.amount)} in the bank 🎉`); }
  else toast(rep ? `Saved ✓ Repeats ${EVERY[rep].toLowerCase()}` : isNew ? 'Saved ✓' : 'Updated ✓');
}

/* ---------- modal, toast, confetti ---------- */
function ask({ title, body = '', input, ok = 'OK', cancel = 'Cancel', danger }) {
  return new Promise((res) => {
    const m = $('#modal');
    m.hidden = false;
    m.innerHTML = `<div class="panel modal" role="alertdialog" aria-modal="true"><h3>${esc(title)}</h3>${body ? `<p>${esc(body)}</p>` : ''}
      ${input ? `<input id="ask-in" inputmode="${input.mode || 'decimal'}" placeholder="${esc(input.placeholder || '')}" value="${esc(input.value || '')}" autocomplete="off">` : ''}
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
function toast(msg, undo, label = 'Undo') {
  const t = $('#toast');
  clearTimeout(toastT);
  t.hidden = true; void t.offsetWidth;
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? `<button>${esc(label)}</button>` : ''}`;
  t.hidden = false;
  if (undo) $('button', t).onclick = () => { undo(); t.hidden = true; };
  toastT = setTimeout(() => { t.hidden = true; }, undo ? 6000 : Math.max(2200, msg.length * 60));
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
  $('meta[name=theme-color]').content = dark ? '#16131B' : '#F5E6F3';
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
  const list = (r === 'month' ? inMonth(ui.month) : r === 'year' ? S.tx.filter((t) => t.date.startsWith(y)) : S.tx).filter((t) => t.type !== 'xfer');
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
let pending = null; // backup file waiting for the user to choose merge or replace
const ago = (d) => { const n = Math.round((parse(today()) - parse(d)) / 864e5); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; };
const sig = (t) => [t.date, t.type, cents(t.amount), t.cat, t.note].join('|');
function mergeCount(data) {
  const ids = new Set(S.tx.map((t) => t.id)), sigs = new Set(S.tx.map(sig));
  return data.tx.filter((t) => !ids.has(t.id) && !sigs.has(sig(t)));
}
function adopt(data, msg) { S = data; CATS = S.cats; save(); setupFmt(); applyTheme(); ui.shown = null; closeSheet(); render(); toast(msg); }
function restore(file) {
  const fr = new FileReader();
  fr.onload = () => {
    let raw, data; try { raw = JSON.parse(fr.result); data = normalize(migrate(raw)); } catch {}
    if (!data) { toast('That doesn’t look like a Penny backup'); return; }
    if (!S.tx.length) { adopt(data, `Backup restored ✓ ${data.tx.length} entries`); return; }
    pending = data;
    const fresh = mergeCount(data).length, when = raw.exported ? new Date(raw.exported).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    sheetShell('Restore a backup', `
      <div class="filechip">📦 <b>${data.tx.length} entries</b>${when ? ` · saved ${esc(when)}` : ''}</div>
      ${Number(raw.v) > DATA_V ? '<p class="warn">⚠️ This backup was made by a newer version of Penny. Some details may not carry over.</p>' : ''}
      <button class="big-btn" data-act="restore-merge" ${fresh ? '' : 'disabled'}><span>➕</span>Add what’s missing<small>${fresh ? `Adds ${fresh} entr${fresh === 1 ? 'y' : 'ies'} you don’t have. Keeps all ${S.tx.length} here.` : 'Everything in this backup is already here.'}</small></button>
      <button class="big-btn" data-act="restore-replace"><span>♻️</span>Replace everything<small>Swaps the ${S.tx.length} entries here for the ${data.tx.length} in the backup.</small></button>
      <p class="sub small">Either way, Penny keeps a restore point first, so you can go back.</p>`);
  };
  fr.readAsText(file);
}
async function drawSnaps() {
  const list = await snapList();
  const fmt = (id) => new Date(id).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  sheetShell('Restore points', `
    <p class="sub small">Penny quietly keeps a copy each day you use it, and before anything risky. They stay on this device.</p>
    ${list.length ? `<div class="rv-list">${list.map((x) => `<button class="set" data-act="${x.raw ? 'snap-raw' : 'snap-use'}" data-id="${x.id}"><span><b>${esc(fmt(x.id))}</b><small>${esc(x.why)}${x.raw ? '' : ` · ${x.count} entr${x.count === 1 ? 'y' : 'ies'}`}</small></span><em>${x.raw ? 'Save file ›' : 'Go back ›'}</em></button>`).join('')}</div>`
      : '<div class="empty"><h3>None yet</h3><p>They appear once you’ve added something.</p></div>'}`);
}

/* ---------- events ---------- */
let installEvt = null, swReg = null;
const APP_V = 6; // shown in More. Keep in step with VERSION in sw.js.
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
  backup: async () => {
    if (!S.tx.length) { toast('Nothing to back up yet'); return; }
    await deliver(new Blob([JSON.stringify({ app: 'penny', v: DATA_V, exported: new Date().toISOString(), ...S }, null, 1)], { type: 'application/json' }), `Penny-backup-${today()}.json`);
    S.settings.lastBackup = today(); save(); render();
  },
  'restore-merge': async () => { const add = mergeCount(pending); await snapshot('Before adding from a backup'); S.tx.push(...add); S.outings.push(...pending.outings.filter((o) => !S.outings.some((x) => x.id === o.id))); pending = null; adopt(S, `Added ${add.length} entr${add.length === 1 ? 'y' : 'ies'} ✓`); },
  'restore-replace': async () => { await snapshot('Before replacing with a backup'); const d = pending; pending = null; adopt(d, `Backup restored ✓ ${d.tx.length} entries`); },
  snaps: drawSnaps,
  'snap-use': async (el) => {
    const x = (await snapList()).find((y) => y.id === Number(el.dataset.id)), data = x && normalize(migrate(x.data));
    if (!data) { toast('That restore point couldn’t be opened'); return; }
    if (!(await ask({ title: 'Go back to this point?', body: `Penny will show the ${data.tx.length} entries from then. What’s here now (${S.tx.length}) is kept as a new restore point.`, ok: 'Go back' }))) return;
    await snapshot('Before going back'); adopt(data, 'Restored ✓');
  },
  'snap-raw': async (el) => { const x = (await snapList()).find((y) => y.id === Number(el.dataset.id)); if (x) deliver(new Blob([x.raw], { type: 'application/json' }), `Penny-rescued-${iso(new Date(x.id))}.json`); },
  restore: () => $('#file').click(),
  wipe: async () => {
    if (!S.tx.length) { toast('Already empty'); return; }
    if (!(await ask({ title: 'Erase everything?', body: `All ${S.tx.length} entries and every restore point will be removed from this device. Export a backup first if you might want them back.`, ok: 'Erase', danger: true }))) return;
    S = normalize({ tx: [], settings: { currency: S.settings.currency, theme: S.settings.theme } }); CATS = S.cats; save(); ui.shown = null; render(); toast('All clear');
    try { await snapRun('readwrite', (st) => st.clear()); } catch {}
  },
  'update-check': async () => {
    if (!swReg) { toast('Updates switch on once Penny is opened from its web address.'); return; }
    toast('Checking…');
    try { await swReg.update(); } catch { toast('Couldn’t check. Are you online?'); return; }
    toast(swReg.installing || swReg.waiting ? 'Found a new version. Updating…' : 'You’re on the latest version ✓');
  },
  install: async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; render(); },
};
/* ---------- AI statement import (optional, bring-your-own-key) ---------- */
const AI = window.PennyAI;
const HINTS = {
  out: { food: 'restaurants, cafes, delivery', groceries: 'supermarkets, daily essentials', travel: 'cabs, fuel, metro, parking, tolls', home: 'rent, maintenance, furniture, repairs', bills: 'electricity, phone, internet, subscriptions, insurance, loan payments', shopping: 'clothes, electronics, online stores', fun: 'movies, games, events, hobbies', health: 'pharmacy, doctors, gym', learning: 'courses, books, school fees', gifts: 'gifts, donations', trips: 'flights, hotels, holidays', other: 'cash withdrawals, transfers, anything unclear' },
  in: { salary: 'salary, wages', business: 'client payments, sales', gift: 'gifts received', pocket: 'allowance', invest: 'interest, dividends, investment returns', other: 'refunds, transfers in, anything unclear' },
};
let aiDraft = null, imp = null;
const dayFirst = () => { if (S.settings.currency === 'INR') return true; const p = new Intl.DateTimeFormat().formatToParts(new Date()).map((x) => x.type); return p.indexOf('day') < p.indexOf('month'); };
function sheetShell(title, body) {
  const sh = $('#sheet'), open = !sh.hidden; // already open: swap the content without replaying the slide-in
  draft = null;
  sh.hidden = false;
  sh.innerHTML = `<div class="panel" ${open ? 'style="animation:none"' : ''} role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grab"></div>
    <div class="sheet-top"><button class="x" data-act="close" aria-label="Close">✕</button><b style="text-align:center;font-size:18px">${esc(title)}</b><span></span></div>
    <div id="sheet-body" class="sheet-body">${body}</div></div>`;
}
function drawAiSettings() {
  const c = aiDraft, p = AI.PROVIDERS[c.provider], saved = AI.loadCfg();
  const seg = (id) => `<button class="${c.provider === id ? 'on' : ''}" data-act="ai-prov" data-v="${id}">${AI.PROVIDERS[id].name}</button>`;
  const host = AI.hostOf(c);
  sheetShell('AI import settings', `
    <div class="seg wide-seg">${seg('anthropic')}${seg('openai')}${seg('custom')}</div>
    <label class="field"><span>API key</span><input id="ai-key" type="password" value="${esc(c.key)}" placeholder="${esc(p.keyHint)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    ${c.provider === 'custom' ? `<label class="field"><span>Address <small>any OpenAI-compatible endpoint</small></span><input id="ai-base" type="url" value="${esc(c.base)}" placeholder="https://example.com/v1" autocomplete="off" autocapitalize="off" spellcheck="false"></label>` : ''}
    <label class="field"><span>Model</span><input id="ai-model" list="ai-models" value="${esc(c.model)}" placeholder="${esc(p.model || 'Tap “Check key” to see the list')}" autocomplete="off" autocapitalize="off" spellcheck="false"><datalist id="ai-models"></datalist></label>
    <p class="sub" id="ai-msg">🔒 The key is stored only on this device and sent only to ${esc(host || 'the address you enter')}. It is never included in backups.</p>
    <div class="two"><button class="btn alt" data-act="ai-check">Check key</button><button class="btn" data-act="ai-save">Save</button></div>
    ${saved.key || saved.base ? '<button class="link" style="justify-self:center;color:var(--out)" data-act="ai-remove">Remove key from this device</button>' : ''}`);
}
function aiMsg(text, bad) { const m = $('#ai-msg'); if (m) { m.textContent = text; m.style.color = bad ? 'var(--out)' : ''; } }
async function aiCheck(btn) {
  if (!AI.hostOf(aiDraft)) { aiMsg('Enter the address first, starting with https://', true); return; }
  btn.disabled = true; aiMsg('Checking…');
  try {
    const models = await AI.listModels(aiDraft);
    if ($('#ai-models')) $('#ai-models').innerHTML = models.map((m) => `<option value="${esc(m)}">`).join('');
    aiMsg(models.length ? `✓ Key works. ${models.length} models available — pick one above.` : '✓ Connected, but no model list came back. Type the model name above.');
  } catch (e) { aiMsg(e instanceof AI.AIError ? e.message : 'Something went wrong.', true); }
  if (btn.isConnected) btn.disabled = false;
}
function aiSave() {
  const c = { ...aiDraft, key: aiDraft.key.trim(), base: aiDraft.base.trim(), model: aiDraft.model.trim() };
  if (c.provider !== 'custom') c.base = '';
  if (!AI.hostOf(c)) { aiMsg('Enter the address first, starting with https://', true); return; }
  if (!c.key && c.provider !== 'custom') { aiMsg('Paste your API key first.', true); return; }
  if (!AI.modelOf(c)) { aiMsg('Choose a model. Tap “Check key” to see the list.', true); return; }
  AI.saveCfg(c); closeSheet(); render(); toast('AI import is ready ✨');
}

function drawImport() {
  const c = AI.loadCfg(), host = AI.hostOf(c), s = imp;
  let body = '';
  if (s.step === 'pick') {
    body = `<div class="empty" style="padding:6px 0"><div style="font-size:44px">🧾</div><h3>Read a bank statement</h3>
      <p>PDF, CSV, Excel, or a photo. Penny pulls out every transaction and lets you check them before anything is added.</p></div>
      <button class="btn" data-act="imp-pick">Choose a file</button>
      <p class="sub small">The file is opened on this device. Nothing is sent until you say so on the next step.</p>`;
  } else if (s.step === 'busy') {
    body = `<div class="empty"><div class="spin"></div><h3>${esc(s.msg)}</h3></div>`;
  } else if (s.step === 'confirm') {
    const t = s.content.kind === 'text', n = t ? s.content.chunks.length : s.content.images.length;
    body = `<div class="filechip">📄 <b>${esc(s.file.name)}</b></div>
      <div class="facts">
        <div><span>📤</span><span>${t ? `The statement’s text will be sent to <b>${esc(host)}</b> in ${n} part${n > 1 ? 's' : ''}, using your key.` : `${n} page picture${n > 1 ? 's' : ''} will be sent to <b>${esc(host)}</b>, using your key.`}</span></div>
        <div><span>${t ? '🙈' : '⚠️'}</span><span>${t ? 'Long numbers (account, card, reference) and email addresses are hidden first. Names, merchants and amounts are sent.' : 'Pictures are sent exactly as they are — Penny can’t hide account numbers inside an image.'}</span></div>
        <div><span>🧠</span><span>Model: ${esc(AI.modelOf(c))}. Your provider charges your account for this.</span></div>
      </div>
      <div class="two"><button class="btn alt" data-act="close">Cancel</button><button class="btn" data-act="imp-go">Send and read</button></div>`;
  } else if (s.step === 'work') {
    body = `<div class="empty"><div class="spin"></div><h3>Reading part ${s.i + 1} of ${s.n}…</h3><p>This can take a minute. Keep Penny open.</p></div>
      <div class="bar"><i style="width:${(s.i / s.n) * 100}%"></i></div>
      <button class="btn alt" data-act="close">Cancel</button>`;
  } else if (s.step === 'error') {
    body = `<div class="empty"><div style="font-size:44px">😕</div><h3>That didn’t work</h3><p>${esc(s.msg)}</p></div>
      <div class="two"><button class="btn alt" data-act="ai-settings">AI settings</button><button class="btn" data-act="import">Try again</button></div>`;
  } else if (s.step === 'review') {
    const on = s.items.filter((x) => x.on).length, dups = s.items.filter((x) => x.dup).length;
    const warn = [];
    if (s.currency && s.currency !== S.settings.currency) warn.push(`This statement looks like ${s.currency}, but Penny is set to ${S.settings.currency}. Amounts are added as they are, not converted.`);
    if (s.incomplete) warn.push('The model’s reply was cut short, so some rows may be missing. Compare the count with your statement.');
    if (s.dropped) warn.push(`${s.dropped} row${s.dropped > 1 ? 's' : ''} couldn’t be understood and ${s.dropped > 1 ? 'were' : 'was'} left out.`);
    const opts = (it) => CATS[it.type].map((k) => `<option value="${k.id}" ${k.id === it.cat ? 'selected' : ''}>${k.e} ${k.n}</option>`).join('');
    body = `<p class="sub" style="text-align:center">Found <b>${s.items.length}</b>${dups ? ` · <b>${dups}</b> already in Penny` : ''}. Untick anything you don’t want.</p>
      ${warn.map((w) => `<p class="warn">⚠️ ${esc(w)}</p>`).join('')}
      ${accOn() ? `<label class="field"><span>Which account is this statement for?</span><select id="imp-acc" class="rv-cat" style="max-width:none;padding:12px">${S.accounts.map((a) => `<option value="${esc(a.id)}">${a.e} ${a.name}</option>`).join('')}</select></label>` : ''}
      <div class="rv-list">${s.items.map((it, i) => `<div class="rv ${it.on ? '' : 'off'}" data-i="${i}">
        <button class="ck" data-act="rv-toggle" data-i="${i}" role="checkbox" aria-checked="${it.on}" aria-label="Include">✓</button>
        <div class="rv-main"><div class="row"><b>${esc(it.note || catOf(it).n)}</b><span class="amt num ${it.type}">${it.type === 'in' ? '+' : '−'}${money(it.amount)}</span></div>
          <div class="row"><small>${dayLabel(it.date)}${it.dup ? ' · <em>already in Penny</em>' : ''}</small><select class="rv-cat" data-i="${i}" aria-label="Category">${opts(it)}</select></div></div>
      </div>`).join('')}</div>
      <button class="save ${on ? '' : 'wait'}" id="rv-add" data-act="imp-add">${on ? `Add ${on} entr${on === 1 ? 'y' : 'ies'} ✓` : 'Nothing selected'}</button>`;
  }
  if ($('#sheet-body') && !$('#sheet').hidden && $('#sheet .panel')?.dataset.kind === 'imp') $('#sheet-body').innerHTML = body;
  else { sheetShell('Smart import', body); $('#sheet .panel').dataset.kind = 'imp'; }
  $('#sheet .panel').classList.toggle('tall', s.step === 'review');
}
function openImport() {
  if (!AI.ready(AI.loadCfg())) { ACT['ai-settings'](); return; }
  imp?.ctrl?.abort();
  imp = { step: 'pick' };
  drawImport();
}
async function impFile(file, password) {
  const s = imp = { step: 'busy', msg: 'Opening the file…', file };
  drawImport();
  try {
    const content = await AI.readFile(file, password);
    if (imp !== s) return;
    Object.assign(s, { step: 'confirm', content }); drawImport();
  } catch (e) {
    if (imp !== s) return;
    if (e.needPassword) {
      const pw = await ask({ title: e.message, body: 'Banks often lock statements. The password is only used on this device to open the file.', input: { mode: 'text', placeholder: 'PDF password' }, ok: 'Open' });
      if (imp !== s) return;
      if (pw) return impFile(file, pw);
      closeSheet(); return;
    }
    console.error(e);
    Object.assign(s, { step: 'error', msg: e instanceof AI.AIError ? e.message : 'Penny couldn’t read that file.' }); drawImport();
  }
}
function matchExisting(found) {
  const pool = S.tx.map((t) => ({ t, used: false }));
  const day = (d) => Math.round(parse(d).getTime() / 864e5);
  return found.map((it) => {
    const hit = pool.find((p) => !p.used && p.t.type === it.type && cents(p.t.amount) === cents(it.amount) && Math.abs(day(p.t.date) - day(it.date)) <= 2);
    if (hit) hit.used = true;
    return { ...it, dup: !!hit, on: !hit };
  });
}
async function impGo() {
  const s = imp, c = AI.loadCfg();
  s.ctrl = new AbortController();
  Object.assign(s, { step: 'work', i: 0, n: s.content.kind === 'text' ? s.content.chunks.length : s.content.images.length });
  drawImport();
  try {
    const cats = { out: CATS.out.map((k) => ({ id: k.id, hint: HINTS.out[k.id] || k.n })), in: CATS.in.map((k) => ({ id: k.id, hint: HINTS.in[k.id] || k.n })) };
    const r = await AI.extract(c, s.content, { cats, currency: S.settings.currency, dayFirst: dayFirst(), today: today(), signal: s.ctrl.signal, onProgress: (i, n) => { if (imp === s) { s.i = i; s.n = n; drawImport(); } } });
    if (imp !== s) return;
    if (!r.tx.length) { Object.assign(s, { step: 'error', msg: 'No transactions were found in that file. Is it a bank or card statement?' }); drawImport(); return; }
    Object.assign(s, { step: 'review', items: matchExisting(r.tx.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))), currency: r.currency, incomplete: r.incomplete, dropped: r.dropped, content: null });
    drawImport();
  } catch (e) {
    if (imp !== s || e.name === 'AbortError') return;
    console.error(e);
    Object.assign(s, { step: 'error', msg: e instanceof AI.AIError ? e.message : 'Something went wrong while reading the statement.' }); drawImport();
  }
}
function impAdd() {
  const picked = imp.items.filter((x) => x.on);
  if (!picked.length) return;
  const added = picked.map((x, i) => cleanTx({ type: x.type, amount: x.amount, cat: x.cat, note: x.note, date: x.date, ts: Date.now() + i, acc: accOn() ? imp.acc || S.accounts[0].id : undefined })).filter(Boolean);
  const ids = new Set(added.map((t) => t.id));
  S.tx.push(...added); save();
  closeSheet(); ui.view = 'activity'; render(); confetti();
  toast(`Added ${added.length} entr${added.length === 1 ? 'y' : 'ies'} ✨`, () => { S.tx = S.tx.filter((t) => !ids.has(t.id)); save(); render(); });
}
Object.assign(ACT, {
  'ai-settings': () => { imp?.ctrl?.abort(); imp = null; aiDraft = AI.loadCfg(); drawAiSettings(); },
  'ai-prov': (el) => { if (aiDraft.provider === el.dataset.v) return; aiDraft = { provider: el.dataset.v, key: '', base: '', model: '' }; drawAiSettings(); },
  'ai-check': aiCheck,
  'ai-save': aiSave,
  'ai-remove': () => { AI.clearCfg(); closeSheet(); render(); toast('Key removed from this device'); },
  import: openImport,
  'imp-pick': () => $('#stmt').click(),
  'imp-go': impGo,
  'imp-add': impAdd,
  'rv-toggle': (el) => {
    const it = imp.items[el.dataset.i]; it.on = !it.on;
    el.setAttribute('aria-checked', it.on); el.closest('.rv').classList.toggle('off', !it.on);
    const on = imp.items.filter((x) => x.on).length, b = $('#rv-add');
    b.textContent = on ? `Add ${on} entr${on === 1 ? 'y' : 'ies'} ✓` : 'Nothing selected'; b.classList.toggle('wait', !on);
  },
});

/* =====================================================================
   Extras: categories, repeating entries, accounts, jars, limits,
   quick add, receipts, year in review, app lock
   ===================================================================== */
const COLORS = ['#FF8A4C', '#34C38F', '#4C9DFF', '#A47CF3', '#FFC542', '#FF6B9D', '#22C7D6', '#F0564A', '#6C7BFF', '#E879C6', '#2FB5A0', '#9AA0AC'];
const num = (v) => { const n = Math.round(parseFloat(String(v ?? '').replace(/[^\d.]/g, '')) * 100) / 100; return n > 0 ? n : 0; };
const plural = (n, one = 'y', many = 'ies') => (n === 1 ? one : many);

/* ---------- a small form sheet used by the editors below ---------- */
function formSheet(title, fields, onSave, opts = {}) {
  form = { fields, onSave, opts, color: (fields.find((f) => f.type === 'swatch') || {}).value };
  sheetShell(title, fields.map((f) => (f.type === 'swatch'
    ? `<div class="field"><span>${esc(f.label)}</span><div class="swatches">${COLORS.map((c) => `<button class="sw ${c === f.value ? 'on' : ''}" style="background:${c}" data-act="swatch" data-c="${c}" aria-label="Colour ${c}"></button>`).join('')}</div></div>`
    : `<label class="field"><span>${esc(f.label)}${f.hint ? ` <small>${esc(f.hint)}</small>` : ''}</span><input id="f-${f.id}" value="${esc(f.value ?? '')}" placeholder="${esc(f.placeholder || '')}" ${f.num ? 'inputmode="decimal"' : ''} maxlength="${f.max || 40}" autocomplete="off"></label>`)).join('')
    + `<p class="sub" id="f-msg" style="color:var(--out)" hidden></p><div class="two">${opts.del ? '<button class="btn alt" style="color:var(--out)" data-act="form-del">Delete</button>' : `<button class="btn alt" data-act="${opts.back || 'close'}">Cancel</button>`}<button class="btn" data-act="form-save">Save</button></div>`);
}
const toggleRow = (act, on, title, sub) => `<button class="set" data-act="${act}" role="switch" aria-checked="${!!on}"><span><b>${title}</b><small>${sub}</small></span><i class="switch ${on ? 'on' : ''}"></i></button>`;

/* ---------- 2. categories (and 5. per-category limits) ---------- */
let catTab = 'out';
function drawCats() {
  const tab = (id, l) => `<button class="${catTab === id ? 'on' : ''}" data-act="cat-tab" data-v="${id}">${l}</button>`;
  sheetShell('Categories', `<div class="seg wide-seg two-seg">${tab('out', 'Spending')}${tab('in', 'Income')}</div>
    <div class="rv-list">${CATS[catTab].map((c) => `<button class="set" data-act="cat-edit" data-id="${esc(c.id)}"><span class="set-ico"><span class="ico" style="--c:${c.c}">${c.e}</span><span><b>${c.n}</b>${c.limit ? `<small>Limit ${money(c.limit)} a month</small>` : ''}</span></span><em>›</em></button>`).join('')}</div>
    <button class="ghost" data-act="cat-new">＋ New category</button>`);
}
function editCat(id) {
  const type = catTab, list = CATS[type], cur = list.find((c) => c.id === id);
  const c = cur || { e: '', n: '', c: COLORS[list.length % COLORS.length] };
  const fields = [{ id: 'e', label: 'Picture', hint: 'one emoji', value: c.e, max: 8, placeholder: '🍕' }, { id: 'n', label: 'Name', value: c.n, max: 14, placeholder: 'Pets' }, { id: 'c', type: 'swatch', label: 'Colour', value: c.c }];
  if (type === 'out') fields.push({ id: 'limit', label: 'Monthly limit', hint: 'optional', num: true, value: c.limit || '', placeholder: sym + ' 0' });
  formSheet(cur ? 'Edit category' : 'New category', fields, (v) => {
    const o = cleanCat({ id: cur ? cur.id : uid(), e: v.e, n: v.n, c: v.c, limit: num(v.limit) });
    if (!o) return 'Give it a name.';
    if (cur) list[list.indexOf(cur)] = o;
    else { const i = list.findIndex((y) => y.id === 'other'); list.splice(i < 0 ? list.length : i, 0, o); }
    save(); render(); drawCats();
  }, {
    back: 'cats',
    del: cur && cur.id !== 'other' && (async () => {
      const used = S.tx.filter((t) => t.type === type && t.cat === cur.id).length;
      if (used && !(await ask({ title: `Delete ${cur.n}?`, body: `${used} entr${plural(used)} will move to Other.`, ok: 'Delete', danger: true }))) return;
      for (const t of [...S.tx, ...S.rules]) if (t.type === type && t.cat === cur.id) t.cat = 'other';
      list.splice(list.indexOf(cur), 1); save(); render(); drawCats();
    }),
  });
}

/* ---------- 1. repeating entries ---------- */
function nextDate(d, every, anchor) {
  const x = parse(d);
  if (every === 'week') { x.setDate(x.getDate() + 7); return iso(x); }
  const n = every === 'month' ? new Date(x.getFullYear(), x.getMonth() + 1, 1) : new Date(x.getFullYear() + 1, x.getMonth(), 1);
  n.setDate(Math.min(anchor, new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate()));
  return iso(n);
}
function runRules(quiet) {
  let n = 0; const t0 = today();
  for (const r of S.rules) {
    for (let guard = 0; r.next <= t0 && guard < 400; guard++) {
      const t = cleanTx({ type: r.type, amount: r.amount, cat: r.cat, note: r.note, date: r.next, acc: r.acc, to: r.to, rid: r.id });
      if (t) { S.tx.push(t); n++; }
      r.next = nextDate(r.next, r.every, r.day);
    }
  }
  if (n) { save(); if (!quiet) { render(); toast(`🔁 Added ${n} repeating entr${plural(n)}`); } }
  return n;
}
function drawRules() {
  sheetShell('Repeating', S.rules.length ? `<p class="sub small">These add themselves on the day. Stopping one keeps everything already added.</p>
    <div class="rv-list">${S.rules.map((r) => { const c = catOf(r); return `<div class="set"><span class="set-ico"><span class="ico" style="--c:${c.c}">${c.e}</span><span><b>${c.n} · ${money(r.amount)}</b><small>${EVERY[r.every]} · next ${esc(shortDay(r.next))}${r.note ? ' · ' + esc(r.note) : ''}</small></span></span><button class="link" style="color:var(--out)" data-act="rule-stop" data-id="${esc(r.id)}">Stop</button></div>`; }).join('')}</div>`
    : '<div class="empty"><div style="font-size:44px">🔁</div><h3>Nothing repeats yet</h3><p>When adding something like rent or salary, tap 🔁 at the top right to make it repeat.</p></div>');
}

/* ---------- 3. accounts and transfers (optional) ---------- */
function accBalances() {
  const b = Object.fromEntries(S.accounts.map((a) => [a.id, 0])), first = S.accounts[0].id, k = (id) => (id in b ? id : first);
  for (const t of S.tx) {
    const c = cents(t.amount);
    if (t.type === 'in') b[k(t.acc)] += c; else if (t.type === 'out') b[k(t.acc)] -= c; else { b[k(t.acc)] -= c; b[k(t.to)] += c; }
  }
  return b;
}
function drawAccounts() {
  const b = accBalances();
  sheetShell('Accounts', `<div class="rv-list">${S.accounts.map((a) => `<button class="set" data-act="acc-edit" data-id="${esc(a.id)}"><span class="set-ico"><span class="ico">${a.e}</span><span><b>${a.name}</b><small class="num">${money(b[a.id] / 100)}</small></span></span><em>›</em></button>`).join('')}</div>
    <button class="ghost" data-act="acc-new">＋ New account</button>
    <p class="sub small">Entries with no account count under ${S.accounts[0].name}. To set a starting balance, add an income entry into that account.</p>`);
}
function editAccount(id) {
  const cur = S.accounts.find((a) => a.id === id), a = cur || { e: '', name: '' };
  formSheet(cur ? 'Edit account' : 'New account', [{ id: 'e', label: 'Picture', hint: 'one emoji', value: a.e, max: 8, placeholder: '🏦' }, { id: 'name', label: 'Name', value: a.name, max: 14, placeholder: 'Savings' }], (v) => {
    const name = plainText(v.name, 14);
    if (!name) return 'Give it a name.';
    const o = { id: cur ? cur.id : uid(), name, e: plainText(v.e, 8) || '💰' };
    if (cur) S.accounts[S.accounts.indexOf(cur)] = o; else S.accounts.push(o);
    save(); render(); drawAccounts();
  }, {
    back: 'accounts',
    del: cur && S.accounts.length > 1 && (async () => {
      const used = S.tx.filter((t) => t.acc === cur.id || t.to === cur.id).length;
      const rest = S.accounts.filter((x) => x !== cur);
      if (used && !(await ask({ title: `Delete ${cur.name}?`, body: `Its ${used} entr${plural(used)} will move to ${rest[0].name}.`, ok: 'Delete', danger: true }))) return;
      for (const t of [...S.tx, ...S.rules]) { if (t.acc === cur.id) t.acc = rest[0].id; if (t.to === cur.id) t.to = rest[0].id; }
      S.tx = S.tx.filter((t) => t.type !== 'xfer' || t.acc !== t.to); S.rules = S.rules.filter((t) => t.type !== 'xfer' || t.acc !== t.to);
      S.accounts = rest; save(); render(); drawAccounts();
    }),
  });
}

/* ---------- 4. savings jars ---------- */
const jarTotal = () => S.goals.reduce((s, g) => s + cents(g.saved), 0) / 100;
const jarHtml = (g, actions) => { const p = Math.min(100, (g.saved / g.target) * 100); return `<div class="jar"><div class="row"><b>${g.e} ${g.name}</b><span class="sub num">${p >= 100 ? '🎉 Full!' : Math.floor(p) + '%'}</span></div>
  <div class="bar"><i style="width:${p}%;background:${p >= 100 ? 'var(--gold)' : 'var(--accent)'}"></i></div>
  <div class="row"><span class="sub num">${money(g.saved)} of ${money(g.target)}</span>${actions ? `<span class="jar-act"><button class="chip" data-act="jar-take" data-id="${esc(g.id)}" aria-label="Take out">−</button><button class="chip" data-act="jar-edit" data-id="${esc(g.id)}" aria-label="Edit">✏️</button><button class="chip on" data-act="jar-put" data-id="${esc(g.id)}">＋ Add</button></span>` : ''}</div></div>`; };
function drawJars() {
  sheetShell('Savings jars', (S.goals.length ? S.goals.map((g) => jarHtml(g, true)).join('') : '<div class="empty"><div style="font-size:44px">🫙</div><h3>Save up for something</h3><p>A jar sets aside part of your money for a goal. Nothing leaves your balance; Penny just shows what’s spoken for.</p></div>')
    + '<button class="ghost" data-act="jar-new">＋ New jar</button>');
}
function editJar(id) {
  const cur = S.goals.find((g) => g.id === id), g = cur || { e: '', name: '', target: '' };
  formSheet(cur ? 'Edit jar' : 'New jar', [{ id: 'e', label: 'Picture', hint: 'one emoji', value: g.e, max: 8, placeholder: '🏖️' }, { id: 'name', label: 'Saving for', value: g.name, max: 20, placeholder: 'Trip to Goa' }, { id: 'target', label: 'Goal amount', num: true, value: g.target, placeholder: sym + ' 0' }], (v) => {
    const name = plainText(v.name, 20), target = num(v.target);
    if (!name) return 'What are you saving for?';
    if (!target) return 'How much do you need?';
    const o = { id: cur ? cur.id : uid(), name, e: plainText(v.e, 8) || '🫙', target, saved: cur ? cur.saved : 0 };
    if (cur) S.goals[S.goals.indexOf(cur)] = o; else S.goals.push(o);
    save(); render(); drawJars();
  }, { back: 'jars', del: cur && (() => { S.goals = S.goals.filter((x) => x !== cur); save(); render(); drawJars(); }) });
}
async function jarMove(id, dir) {
  const g = S.goals.find((x) => x.id === id); if (!g) return;
  const v = num(await ask({ title: dir > 0 ? `Add to ${g.name}` : `Take out of ${g.name}`, body: dir > 0 ? `${money(Math.max(0, g.target - g.saved))} to go.` : `${money(g.saved)} in the jar.`, input: { placeholder: sym + ' 0' }, ok: dir > 0 ? 'Add' : 'Take out' }));
  if (!v) return;
  const before = g.saved;
  g.saved = Math.max(0, Math.round((g.saved + dir * v) * 100) / 100);
  save(); render(); if (!$('#sheet').hidden) drawJars();
  if (before < g.target && g.saved >= g.target) { confetti(); toast(`${g.e} ${g.name} is full! 🎉`); }
}

/* ---------- 8. quick add ---------- */
const KEYWORDS = {
  food: 'lunch dinner breakfast brunch coffee tea chai pizza burger restaurant cafe snack snacks swiggy zomato biryani meal dosa juice bakery',
  groceries: 'grocery groceries milk vegetables veggies supermarket bigbasket blinkit zepto fruits eggs bread',
  travel: 'cab uber ola taxi fuel petrol diesel metro bus train auto rickshaw parking toll',
  home: 'rent maintenance furniture repair plumber electrician maid',
  bills: 'electricity bill wifi internet recharge phone mobile netflix spotify subscription insurance emi gas water',
  shopping: 'amazon flipkart clothes shoes shirt shopping myntra gadget',
  fun: 'movie movies game games concert party bar',
  health: 'medicine medicines doctor pharmacy gym hospital dentist',
  learning: 'book books course class tuition school fees',
  gifts: 'gift donation present', trips: 'flight hotel trip holiday vacation',
  salary: 'salary paycheck payday wages', business: 'client invoice sale sales freelance', invest: 'interest dividend returns', pocket: 'pocket allowance',
};
function guessEntry(text) {
  const m = text.match(/\d[\d,]*(?:\.\d+)?/);
  if (!m) return null;
  const amount = num(m[0].replace(/,/g, ''));
  const note = text.replace(m[0], '').replace(/^[\s+]+/, '').trim().slice(0, 80);
  const words = note.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const low = ' ' + words.join(' ') + ' ';
  const hit = (c) => low.includes(' ' + c.n.toLowerCase() + ' ') || (KEYWORDS[c.id] || '').split(' ').some((k) => words.includes(k));
  const past = note && sorted(S.tx).find((t) => t.type !== 'xfer' && t.note.toLowerCase() === note.toLowerCase());
  const plus = /^\s*\+/.test(text) || /\b(got|received|refund|income|bonus|earned)\b/i.test(note);
  if (past && !plus) return { type: past.type, cat: past.cat, amount, note };
  const inCat = CATS.in.find((c) => c.id !== 'other' && hit(c));
  if (plus || (inCat && !CATS.out.some((c) => c.id !== 'other' && hit(c)))) return { type: 'in', cat: (inCat || { id: 'other' }).id, amount, note };
  return { type: 'out', cat: (CATS.out.find((c) => c.id !== 'other' && hit(c)) || { id: 'other' }).id, amount, note };
}
function quickAdd(text) {
  const g = guessEntry(text);
  if (!g || !g.amount) { toast('Start with an amount, like “250 coffee”'); return false; }
  const t = cleanTx({ ...g, date: today(), acc: accOn() ? S.accounts[0].id : undefined });
  S.tx.push(t); save(); ui.month = today().slice(0, 7); render();
  const c = catOf(t);
  toast(`${c.e} ${c.n} · ${t.type === 'in' ? '+' : '−'}${money(t.amount)}`, () => { S.tx = S.tx.filter((y) => y.id !== t.id); save(); render(); });
  if (t.type === 'in') confetti();
  return true;
}

/* ---------- home extras ---------- */
function jarLine(net) {
  const j = jarTotal();
  return j > 0 ? `<p class="jarline num">🫙 ${short(j)} in jars${net >= j ? ` · ${short(Math.round((net - j) * 100) / 100)} free` : ''}</p>` : '';
}
function homeExtras(st) {
  let h = '';
  if (S.settings.quick) h += `<div class="quick wide"><input id="quick" class="search" placeholder="⚡ Type “250 coffee” and press Enter" aria-label="Quick add" autocomplete="off" enterkeyhint="done"></div>`;
  if (accOn()) { const b = accBalances(); h += `<section class="card wide"><h2>Accounts <button class="link" data-act="accounts">Manage</button></h2><div class="acc-grid">${S.accounts.map((a) => `<div class="acc"><small>${a.e} ${a.name}</small><b class="num">${short(b[a.id] / 100)}</b></div>`).join('')}</div></section>`; }
  const lim = CATS.out.filter((c) => c.limit);
  if (lim.length) {
    const spent = Object.fromEntries(st.cats.map((x) => [x.cat.id, x.total]));
    h += `<section class="card"><h2>Category limits <button class="link" data-act="cats">Edit</button></h2>${lim.map((c) => { const s = spent[c.id] || 0, p = Math.min(100, (s / c.limit) * 100); return `<div class="lim"><div class="row"><b>${c.e} ${c.n}</b><span class="sub num">${s > c.limit ? money(Math.round((s - c.limit) * 100) / 100) + ' over' : money(Math.round((c.limit - s) * 100) / 100) + ' left'}</span></div><div class="bar"><i class="${p >= 100 ? 'over' : p >= 80 ? 'warn' : ''}" style="width:${p}%"></i></div></div>`; }).join('')}</section>`;
  }
  if (S.goals.length) h += `<section class="card"><h2>Savings jars <button class="link" data-act="jars">Open</button></h2>${S.goals.map((g) => jarHtml(g, false)).join('')}</section>`;
  return h;
}

/* ---------- 7. year in review ---------- */
function wrapData(y) {
  const list = S.tx.filter((t) => t.date.startsWith(y) && t.type !== 'xfer'), st = stats(list);
  const months = Array.from({ length: 12 }, (_, i) => `${y}-${pad(i + 1)}`).map((m) => ({ m, ...stats(list.filter((t) => t.date.startsWith(m))) })).filter((x) => x.inc || x.out);
  const isNow = y === today().slice(0, 4);
  const days = isNow ? Math.round((parse(today()) - parse(`${y}-01-01`)) / 864e5) + 1 : Math.round((parse(`${Number(y) + 1}-01-01`) - parse(`${y}-01-01`)) / 864e5);
  const spendDays = new Set(list.filter((t) => t.type === 'out').map((t) => t.date)).size;
  const big = list.filter((t) => t.type === 'out').sort((a, b) => b.amount - a.amount)[0];
  const rate = st.inc ? Math.round((st.net / st.inc) * 100) : null;
  const verdict = rate === null ? 'A year of spending, carefully counted. 🧾' : rate >= 50 ? 'Half of it kept. Tycoon behaviour. 🎩' : rate >= 20 ? 'A solid year. Future you approves. 🌱' : rate >= 0 ? 'You finished in the green. That counts. 🙂' : 'A generous year. Next one, we save. 😬';
  return { y, list, st, months, noSpend: Math.max(0, days - spendDays), big, rate, verdict, pricey: [...months].sort((a, b) => b.out - a.out)[0], best: [...months].sort((a, b) => b.net - a.net)[0] };
}
function drawWrap() {
  const d = wrapData(ui.month.slice(0, 4)), mn = (x) => monthName(x.m, { month: 'long' });
  if (!d.list.length) { toast(`Nothing recorded in ${d.y} yet`); return; }
  const card = (emoji, small, bigTxt, sub = '') => `<div class="wrap-card"><span>${emoji}</span><small>${small}</small><b class="num">${bigTxt}</b>${sub ? `<p>${sub}</p>` : ''}</div>`;
  const top = d.st.cats.slice(0, 3);
  sheetShell(`Your ${d.y}`, `<div class="wrap">
    <div class="wrap-hero"><img src="icons/icon.svg" alt=""><h3>${d.y}, counted</h3><p>${esc(d.verdict)}</p></div>
    ${card('💰', 'Came in', short(d.st.inc))}${card('🛍️', 'Went out', short(d.st.out))}
    ${card(d.st.net >= 0 ? '🏦' : '🫣', d.st.net >= 0 ? 'You kept' : 'Overspent by', short(Math.abs(d.st.net)), d.rate === null ? '' : `${d.rate}% of what came in`)}
    ${card('🧘', 'No-spend days', d.noSpend, `${d.list.length} entr${plural(d.list.length)} all year`)}
    ${top.length ? `<div class="wrap-card full"><small>Where it went</small>${top.map((x, i) => `<div class="row"><b>${i + 1}. ${x.cat.e} ${x.cat.n}</b><span class="num">${money(x.total)} <span class="sub">${Math.round((x.total / d.st.out) * 100)}%</span></span></div>`).join('')}</div>` : ''}
    ${d.big ? card('💸', 'Biggest splurge', money(d.big.amount), `${catOf(d.big).e} ${esc(d.big.note || catOf(d.big).n)} · ${esc(shortDay(d.big.date))}`) : ''}
    ${d.best ? card('🏆', 'Best month', mn(d.best), `kept ${short(d.best.net)}`) : ''}
    ${d.pricey && d.pricey.out ? card('🔥', 'Priciest month', mn(d.pricey), `${short(d.pricey.out)} out`) : ''}
  </div>
  <button class="btn" data-act="wrap-share">Share a picture</button>
  <p class="sub small">The picture shows percentages and highlights only, never amounts.</p>`);
  $('#sheet .panel').classList.add('tall');
}
async function wrapShare() {
  const d = wrapData(ui.month.slice(0, 4)), W = 1080, H = 1350;
  try { await document.fonts.load('800 92px Outfit'); } catch {}
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#2F917D'); g.addColorStop(1, '#21705F'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#EE5C7B'; x.beginPath(); x.arc(W - 60, 100, 330, 0, 7); x.fill(); x.fillStyle = '#F7B93E'; x.beginPath(); x.arc(40, H + 40, 250, 0, 7); x.fill();
  const font = (px, w = 800) => { x.font = `${w} ${px}px Outfit, ui-rounded, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; };
  x.fillStyle = '#fff'; x.textBaseline = 'top';
  font(150); x.fillText('🪙', 80, 90);
  font(92); x.fillText(`My ${d.y}`, 80, 300);
  font(44, 600); x.globalAlpha = 0.85; x.fillText('counted with Penny', 84, 410); x.globalAlpha = 1;
  const top = d.st.cats[0];
  const rows = [d.rate === null ? null : [d.rate >= 0 ? '🏦' : '🫣', d.rate >= 0 ? `Kept ${d.rate}% of what came in` : 'Spent more than came in'], top ? [top.cat.e, `${top.cat.n} took ${Math.round((top.total / d.st.out) * 100)}% of spending`] : null, ['🧘', `${d.noSpend} no-spend days`], d.best ? ['🏆', `Best month: ${monthName(d.best.m, { month: 'long' })}`] : null, ['📝', `${d.list.length} entr${plural(d.list.length)} logged`]].filter(Boolean);
  rows.forEach(([e, t], i) => {
    const y = 540 + i * 132;
    x.fillStyle = '#FFFCF6'; x.beginPath(); x.roundRect(80, y, W - 160, 108, 54); x.fill();
    x.fillStyle = '#211B27'; font(52); x.fillText(e, 112, y + 24); font(46, 700); x.fillText(t, 200, y + 28, W - 320);
  });
  x.fillStyle = '#fff'; font(40, 600); x.fillText(d.verdict, 80, H - 120, W - 160);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
  deliver(blob, `Penny-${d.y}.jpg`);
}

/* ---------- 8b. receipt photo (uses the optional AI key) ---------- */
async function scanReceipt(file) {
  if (!draft) return;
  const c = AI.loadCfg(), d = draft;
  if (!(await ask({ title: 'Read this receipt?', body: `The photo will be sent to ${AI.hostOf(c)} using your key, exactly as it is.`, ok: 'Send' })) || draft !== d) return;
  const btn = $('#save'); btn.textContent = 'Reading the receipt…'; btn.classList.add('wait');
  try {
    const img = (await AI.readFile(file)).images?.[0];
    if (!img) throw new AI.AIError('That isn’t a picture.');
    const r = await AI.receipt(c, img, { cats: CATS.out.map((k) => ({ id: k.id, hint: HINTS.out[k.id] || k.n })), today: today(), dayFirst: dayFirst() });
    if (draft !== d) return;
    Object.assign(d, { type: 'out', amt: String(r.amount), cat: r.cat, note: r.note || d.note, date: r.date });
    drawSheet(); toast('Receipt read. Check it, then save.');
  } catch (e) {
    if (draft !== d) return;
    console.error(e); refreshSheet(); toast(e instanceof AI.AIError ? e.message : 'Couldn’t read that receipt.');
  }
}

/* ---------- 6. app lock (optional) ---------- */
const LOCK_KEY = 'penny.lock';
let lock = null, lockUI = null, hiddenAt = 0;
try { lock = JSON.parse(localStorage.getItem(LOCK_KEY)); } catch {}
const lockCapable = !!(window.crypto && crypto.subtle);
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
async function hashPin(pin, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 150000 }, key, 256));
}
const bioAvailable = async () => { try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch { return false; } };
async function bioEnroll() {
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Penny' },
    user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'penny', displayName: 'Penny' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000,
  } });
  lock.bio = b64(cred.rawId); localStorage.setItem(LOCK_KEY, JSON.stringify(lock));
}
async function bioUnlock() {
  if (!lock?.bio || !lockUI || lockUI.busy) return;
  lockUI.busy = true;
  try {
    await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: unb64(lock.bio) }], userVerification: 'required', timeout: 60000 } });
    if (lockUI?.mode === 'unlock') hideLock();
  } catch {}
  if (lockUI) lockUI.busy = false;
}
function showLock(mode) {
  let el = $('#lock');
  if (!el) { el = document.createElement('div'); el.id = 'lock'; el.className = 'lock'; document.body.append(el); }
  lockUI = { mode, pin: '', first: '', fails: 0, msg: '', until: 0 };
  document.body.classList.toggle('locked', mode === 'unlock');
  if (mode === 'unlock') { $('#modal').hidden = true; }
  drawLock();
  if (mode === 'unlock' && lock.bio && document.visibilityState === 'visible') bioUnlock();
}
function hideLock() { lockUI = null; $('#lock')?.remove(); document.body.classList.remove('locked'); }
function drawLock() {
  const u = lockUI, title = { unlock: 'Enter your PIN', set1: 'Choose a 4-digit PIN', set2: 'Type it once more', off: 'Enter your PIN to turn the lock off' }[u.mode];
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', u.mode === 'unlock' && lock?.bio ? 'bio' : '', '0', '⌫'];
  $('#lock').innerHTML = `<div class="lockbox" role="dialog" aria-modal="true" aria-label="${title}">
    <img src="icons/icon.svg" alt="" width="64" height="64"><h2>${title}</h2><p class="sub" id="lock-msg">${esc(u.msg) || '&nbsp;'}</p>
    <div class="dots" id="dots">${[0, 1, 2, 3].map((i) => `<i class="${i < u.pin.length ? 'on' : ''}"></i>`).join('')}</div>
    <div class="keys">${keys.map((k) => (k === 'bio' ? '<button data-act="lock-bio" aria-label="Unlock with fingerprint or face">👆</button>' : k ? `<button data-act="lk" data-k="${k}" ${k === '⌫' ? 'aria-label="Delete digit"' : ''}>${k}</button>` : '<span></span>')).join('')}</div>
    <button class="link" data-act="${u.mode === 'unlock' ? 'lock-forgot' : 'lock-cancel'}">${u.mode === 'unlock' ? 'Forgot PIN?' : 'Cancel'}</button></div>`;
}
async function lockKey(k) {
  const u = lockUI; if (!u || u.busy) return;
  if (Date.now() < u.until) { u.msg = `Too many tries. Wait ${Math.ceil((u.until - Date.now()) / 1000)} seconds.`; drawLock(); return; }
  if (k === '⌫') u.pin = u.pin.slice(0, -1); else if (u.pin.length < 4) u.pin += k;
  u.msg = ''; drawLock();
  if (u.pin.length < 4) return;
  const pin = u.pin; u.pin = '';
  const wrong = (msg) => { u.msg = msg; drawLock(); const d = $('#dots'); d.classList.add('shake'); navigator.vibrate?.(60); };
  if (u.mode === 'set1') { u.first = pin; u.mode = 'set2'; drawLock(); return; }
  u.busy = true;
  try {
    if (u.mode === 'set2') {
      if (pin !== u.first) { u.mode = 'set1'; u.first = ''; wrong('Those didn’t match. Start again.'); return; }
      const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
      lock = { salt, hash: await hashPin(pin, salt) }; localStorage.setItem(LOCK_KEY, JSON.stringify(lock));
      hideLock(); render(); toast('App lock is on 🔒');
      if (await bioAvailable() && await ask({ title: 'Use fingerprint or face too?', body: 'Unlock faster with this device’s own lock. Your PIN always works as well.', ok: 'Turn on', cancel: 'Not now' })) {
        try { await bioEnroll(); toast('Fingerprint / face unlock is on'); } catch { toast('Couldn’t set that up. The PIN still works.'); }
      }
      return;
    }
    if ((await hashPin(pin, lock.salt)) !== lock.hash) {
      if (++u.fails >= 5) { u.fails = 0; u.until = Date.now() + 30000; wrong('Too many tries. Wait 30 seconds.'); } else wrong('Wrong PIN');
      return;
    }
    if (u.mode === 'off') { lock = null; localStorage.removeItem(LOCK_KEY); hideLock(); render(); toast('App lock is off'); } else hideLock();
  } finally { if (lockUI) lockUI.busy = false; }
}
document.addEventListener('keydown', (e) => {
  if (!lockUI) return;
  e.stopImmediatePropagation();
  if (!$('#modal').hidden) return;
  if (/^\d$/.test(e.key)) lockKey(e.key); else if (e.key === 'Backspace') lockKey('⌫'); else if (e.key === 'Escape' && lockUI.mode !== 'unlock') hideLock();
}, true);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
  if (lock && !lockUI && Date.now() - hiddenAt > 60000) showLock('unlock');
  else if (lockUI?.mode === 'unlock' && lock?.bio) bioUnlock();
  runRules();
});
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'quick' && e.key === 'Enter') { e.preventDefault(); if (quickAdd(e.target.value)) $('#quick')?.focus(); }
  else if (e.key === 'Enter' && e.target.id?.startsWith('f-')) { e.preventDefault(); ACT['form-save'](); }
});

/* ---------- 9. split with friends (optional) ----------
   An outing has people and bills. A bill has one payer and items; each item lists who shared it.
   Tax / service / tip and discounts are spread in proportion to what each person ordered.
   Only your own share is written to your entries (linked by tx.sid = bill id); paying friends back adds nothing. */
const ME = 'me';
const pName = (o, id) => (id === ME ? 'You' : (o.people.find((p) => p.id === id) || { name: '?' }).name);
function spread(total, ids, w) { // share whole cents so the parts always add up to the total
  const T = Math.abs(total), sum = w.reduce((a, x) => a + x, 0);
  const raw = ids.map((_, i) => (sum > 0 ? (T * w[i]) / sum : T / ids.length)), out = raw.map(Math.floor);
  let left = T - out.reduce((a, x) => a + x, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; left > 0; k++, left--) out[order[k % order.length][1]]++;
  return Object.fromEntries(ids.map((id, i) => [id, total < 0 ? -out[i] : out[i]]));
}
function billShares(o, b) {
  const ids = o.people.map((p) => p.id), sh = Object.fromEntries(ids.map((i) => [i, 0]));
  for (const it of b.items) {
    const who = it.who.filter((i) => i in sh), w = who.length ? who : ids, s = spread(cents(it.a), w, w.map(() => 1));
    for (const i of w) sh[i] += s[i];
  }
  const net = cents(b.extra || 0) - cents(b.disc || 0);
  if (net) { const s = spread(net, ids, ids.map((i) => Math.max(0, sh[i]))); for (const i of ids) sh[i] += s[i]; }
  return sh;
}
const billTotal = (b) => b.items.reduce((s, it) => s + cents(it.a), 0) + cents(b.extra || 0) - cents(b.disc || 0);
function outingCalc(o) {
  const ids = o.people.map((p) => p.id), zero = () => Object.fromEntries(ids.map((i) => [i, 0]));
  const paid = zero(), share = zero(), net = zero();
  let total = 0;
  for (const b of o.bills) {
    const sh = billShares(o, b), t = billTotal(b);
    total += t; if (b.payer in paid) paid[b.payer] += t;
    for (const i of ids) share[i] += sh[i];
  }
  for (const i of ids) net[i] = paid[i] - share[i];
  for (const p of o.paid) if (p.from in net && p.to in net) { net[p.from] += cents(p.amount); net[p.to] -= cents(p.amount); }
  const owe = ids.filter((i) => net[i] < 0).map((i) => [i, -net[i]]).sort((a, b) => b[1] - a[1]);
  const due = ids.filter((i) => net[i] > 0).map((i) => [i, net[i]]).sort((a, b) => b[1] - a[1]);
  const pay = [];
  for (let a = 0, b = 0; a < owe.length && b < due.length;) {
    const c = Math.min(owe[a][1], due[b][1]);
    pay.push({ from: owe[a][0], to: due[b][0], c });
    if (!(owe[a][1] -= c)) a++; if (!(due[b][1] -= c)) b++;
  }
  return { total, paid, share, net, pay, square: o.bills.length > 0 && !pay.length };
}
const myNetText = (n) => (n > 0 ? `You’re owed ${money(n / 100)}` : n < 0 ? `You owe ${money(-n / 100)}` : 'All square');
function syncBill(o, b) { // keep "my share" of a bill as one linked entry in the main list
  const mine = billShares(o, b)[ME] || 0, i = S.tx.findIndex((t) => t.sid === b.id);
  if (mine <= 0) { if (i >= 0) S.tx.splice(i, 1); return; }
  const t = { id: i >= 0 ? S.tx[i].id : uid(), type: 'out', amount: mine / 100, cat: CATS.out.some((c) => c.id === b.cat) ? b.cat : 'other', note: `${b.title} · ${o.name}`.slice(0, 80), date: b.date, ts: i >= 0 ? S.tx[i].ts : Date.now(), acc: i >= 0 ? S.tx[i].acc : S.accounts[0].id, sid: b.id };
  if (i >= 0) S.tx[i] = t; else S.tx.push(t);
}
const dropBills = (ids) => { S.tx = S.tx.filter((t) => !t.sid || !ids.includes(t.sid)); };
const findPerson = (o, w) => { const k = w.toLowerCase(); return /^(me|i|you|myself|mine)$/.test(k) ? ME : (o.people.find((p) => p.id !== ME && p.name.toLowerCase() === k) || o.people.find((p) => p.id !== ME && p.name.toLowerCase().startsWith(k)) || {}).id; };
function parseSplit(text, o) { // "pizza 450 ravi me"  ·  "cab 300 all by ravi"
  let s = text.trim(), payer;
  const by = s.match(/\s+(?:paid\s+by|by)\s+(\S+)\s*$/i);
  if (by && findPerson(o, by[1])) { payer = findPerson(o, by[1]); s = s.slice(0, by.index); }
  const m = s.match(/\d[\d,]*(?:\.\d+)?/);
  const amount = m ? num(m[0].replace(/,/g, '')) : 0;
  if (!amount) return null;
  const who = new Set(), rest = [];
  for (const w of s.slice(m.index + m[0].length).split(/[\s,&+]+/).filter(Boolean)) {
    if (/^(all|everyone|everybody)$/i.test(w)) o.people.forEach((p) => who.add(p.id));
    else { const p = findPerson(o, w); p ? who.add(p) : rest.push(w); }
  }
  return { n: plainText(`${s.slice(0, m.index)} ${rest.join(' ')}`.replace(/\s+/g, ' '), 40) || 'Item', a: amount, who: who.size ? [...who] : o.people.map((p) => p.id), payer };
}

let so = null; // outing being created / renamed
const outing = (id) => S.outings.find((o) => o.id === id);
function drawSplits() {
  curOut = null; sb = null; so = null;
  const row = (o) => { const c = outingCalc(o); return `<button class="set" data-act="split-open" data-id="${esc(o.id)}"><span><b>${esc(o.name)}</b><small>${o.people.length} people · ${money(c.total / 100)}${o.bills.length ? ' · ' + (c.square ? 'settled ✓' : myNetText(c.net[ME])) : ''}</small></span><em>›</em></button>`; };
  sheetShell('Split with friends', S.outings.length ? `<div class="rv-list">${[...S.outings].sort((a, b) => b.ts - a.ts).map(row).join('')}</div><button class="btn" data-act="split-new">＋ New outing</button>`
    : `<div class="empty" style="padding:6px 0"><div style="font-size:44px">🍕</div><h3>Split a bill, keep the friends</h3><p>Start an outing, add who came, then add each bill. Penny works out who pays whom.</p></div><button class="btn" data-act="split-new">Start an outing</button>`);
}
function drawOutingForm() {
  const o = so, known = [...new Set(S.outings.flatMap((x) => x.people).filter((p) => p.id !== ME).map((p) => p.name))].filter((n) => !o.names.toLowerCase().split(',').map((x) => x.trim()).includes(n.toLowerCase())).slice(0, 10);
  sheetShell(o.id ? 'Edit outing' : 'New outing', `
    <label class="field"><span>Name</span><input id="so-name" value="${esc(o.name)}" placeholder="Friday dinner" maxlength="30" autocomplete="off"></label>
    <label class="field"><span>Who came? <small>names with commas — you’re already in</small></span><input id="so-names" value="${esc(o.names)}" placeholder="Ravi, Meera, Sam" maxlength="200" autocomplete="off" autocapitalize="words"></label>
    ${known.length ? `<div class="chips">${known.map((n) => `<button class="chip" data-act="so-add" data-n="${esc(n)}">＋ ${esc(n)}</button>`).join('')}</div>` : ''}
    <p class="sub" id="f-msg" style="color:var(--out)" hidden></p>
    <div class="two">${o.id ? '<button class="btn alt" style="color:var(--out)" data-act="so-del">Delete</button>' : '<button class="btn alt" data-act="splits">Cancel</button>'}<button class="btn" data-act="so-save">Save</button></div>`);
}
function saveOuting() {
  const msg = (t) => { const m = $('#f-msg'); m.textContent = t; m.hidden = false; };
  const name = plainText(so.name, 30), names = [...new Map(so.names.split(/[,\n]+/).map((n) => plainText(n, 16)).filter((n) => n && !/^(me|you)$/i.test(n)).map((n) => n[0].toUpperCase() + n.slice(1)).map((n) => [n.toLowerCase(), n])).values()];
  if (!name) return msg('Give the outing a name.');
  if (!names.length) return msg('Add at least one friend.');
  if (names.length > 19) return msg('That’s a lot of friends. 20 people is the most.');
  const cur = so.id && outing(so.id), old = cur ? cur.people : [];
  const people = [{ id: ME, name: 'You' }, ...names.map((n) => old.find((p) => p.id !== ME && p.name.toLowerCase() === n.toLowerCase()) || { id: uid(), name: n })];
  if (cur) {
    const used = new Set(cur.bills.flatMap((b) => [b.payer, ...b.items.flatMap((it) => it.who)]).concat(cur.paid.flatMap((p) => [p.from, p.to])));
    const gone = old.filter((p) => !people.some((q) => q.id === p.id) && used.has(p.id));
    if (gone.length) return msg(`${gone[0].name} is on a bill here. Take them off the bills first.`);
    cur.name = name; cur.people = people; cur.bills.forEach((b) => syncBill(cur, b));
  } else S.outings.push({ id: uid(), name, people, bills: [], paid: [], ts: Date.now() });
  const id = cur ? cur.id : S.outings.at(-1).id;
  save(); render(); drawOuting(id);
}
function drawOuting(id) {
  const o = outing(id); if (!o) return drawSplits();
  curOut = id; sb = null; so = null;
  const c = outingCalc(o);
  const who = o.people.map((p) => `<div class="acc"><small>${esc(pName(o, p.id))}</small><b class="num">${money(c.share[p.id] / 100)}</b><small>${c.paid[p.id] ? 'paid ' + money(c.paid[p.id] / 100) : 'paid nothing'}</small></div>`).join('');
  const pays = c.pay.map((p) => `<div class="set"><span><b>${esc(pName(o, p.from))} → ${esc(pName(o, p.to))}</b><small class="num">${money(p.c / 100)}</small></span><button class="link" data-act="split-paid" data-from="${esc(p.from)}" data-to="${esc(p.to)}" data-c="${p.c}">Paid ✓</button></div>`).join('');
  const bills = [...o.bills].sort((a, b) => (a.date < b.date ? 1 : -1)).map((b) => `<button class="set" data-act="bill-edit" data-id="${esc(b.id)}"><span><b>${esc(b.title)}</b><small>${esc(shortDay(b.date))} · ${esc(pName(o, b.payer))} paid · ${b.items.length} item${b.items.length === 1 ? '' : 's'}</small></span><em class="num">${money(billTotal(b) / 100)} ›</em></button>`).join('');
  sheetShell(o.name, `
    <div class="wrap-hero" style="background:var(--hero)"><p>${o.bills.length ? 'Spent together' : 'No bills yet'}</p><h3 class="num">${money(c.total / 100)}</h3><p>${o.bills.length ? (c.square ? 'Everyone is square. 🎉' : esc(myNetText(c.net[ME]))) : 'Add the first one below.'}</p></div>
    ${o.bills.length ? `<div class="acc-grid">${who}</div>` : ''}
    ${pays ? `<div class="card-in"><b class="lbl2">To settle up</b>${pays}</div>` : ''}
    <input class="search soft" id="so-quick" placeholder="⚡ “cab 300 all by ${esc((o.people[1] || { name: 'me' }).name.toLowerCase())}” then Enter" aria-label="Quick bill" autocomplete="off" enterkeyhint="done">
    ${bills ? `<div>${bills}</div>` : ''}
    <button class="btn" data-act="bill-new">＋ Add a bill</button>
    <div class="two"><button class="btn alt" data-act="split-edit">✏️ People</button><button class="btn alt" data-act="split-share" ${o.bills.length ? '' : 'disabled'}>📤 Share</button></div>
    <button class="link" style="justify-self:center" data-act="splits">‹ All outings</button>`);
  $('#sheet .panel').classList.add('tall');
}
function newBill(o) { return { id: '', title: '', date: today(), payer: ME, cat: 'food', items: [{ id: uid(), n: '', a: '', who: o.people.map((p) => p.id) }], extra: '', disc: '' }; }
function billCheck() {
  const o = outing(sb.oid), b = sb.bill, items = b.items.filter((it) => it.n.trim() || num(it.a));
  if (!items.length || items.some((it) => !num(it.a))) return ['Every item needs an amount', false];
  if (items.some((it) => !it.who.length)) return ['Pick who shared each item', false];
  const total = items.reduce((s, it) => s + cents(num(it.a)), 0) + cents(num(b.extra)) - cents(num(b.disc));
  if (total <= 0) return ['The discount is bigger than the bill', false];
  return [`Save · ${money(total / 100)}`, true, total, o];
}
function drawBill() {
  const o = outing(sb.oid), b = sb.bill, [label, ok, total] = billCheck();
  const chip = (on, act, attrs, name) => `<button class="chip ${on ? 'on' : ''}" data-act="${act}" ${attrs} aria-pressed="${on}">${esc(name)}</button>`;
  const item = (it, i) => `<div class="si"><div class="si-top"><input class="si-n" data-i="${i}" value="${esc(it.n)}" placeholder="Item" maxlength="40" aria-label="Item name" autocomplete="off"><input class="si-a num" data-i="${i}" value="${esc(it.a)}" placeholder="0" inputmode="decimal" maxlength="12" aria-label="Item amount" autocomplete="off"><button class="x" data-act="si-del" data-i="${i}" aria-label="Remove item">✕</button></div>
    <div class="accs">${o.people.map((p) => chip(it.who.includes(p.id), 'si-who', `data-i="${i}" data-p="${esc(p.id)}"`, pName(o, p.id))).join('')}</div></div>`;
  const mismatch = sb.scanTotal && total && Math.abs(total - sb.scanTotal) > 1;
  const keep = $('#sheet .panel')?.scrollTop || 0;
  sheetShell(b.id ? 'Edit bill' : 'New bill', `
    <div class="extra"><input id="sb-title" value="${esc(b.title)}" placeholder="What was it? (Dinner, cab…)" maxlength="40" aria-label="Bill name" autocomplete="off">
      <label class="datechip"><span id="date-l">📅 ${esc(shortDay(b.date))}</span><input id="sb-date" type="date" value="${b.date}" max="${today()}" aria-label="Date"></label></div>
    <div class="accs"><small>Paid</small>${o.people.map((p) => chip(b.payer === p.id, 'sb-payer', `data-p="${esc(p.id)}"`, pName(o, p.id))).join('')}</div>
    ${b.items.map(item).join('')}
    <div class="two"><button class="btn alt" data-act="si-add">＋ Item</button>${AI.ready(AI.loadCfg()) ? '<button class="btn alt" data-act="scan">📷 Scan receipt</button>' : '<span></span>'}</div>
    <input class="search soft" id="sb-quick" placeholder="⚡ “pizza 450 ${esc((o.people[1] || { name: 'me' }).name.toLowerCase())} me” then Enter" aria-label="Quick item" autocomplete="off" enterkeyhint="done">
    <div class="two"><label class="field"><span>Tax, service, tip</span><input id="sb-extra" value="${esc(b.extra)}" placeholder="0" inputmode="decimal" maxlength="12" autocomplete="off"></label>
      <label class="field"><span>Discount</span><input id="sb-disc" value="${esc(b.disc)}" placeholder="0" inputmode="decimal" maxlength="12" autocomplete="off"></label></div>
    <label class="set"><span><b>Your share counts as</b><small>It’s added to your own spending</small></span><select id="sb-cat" aria-label="Category">${CATS.out.map((k) => `<option value="${esc(k.id)}" ${k.id === b.cat ? 'selected' : ''}>${k.e} ${k.n}</option>`).join('')}</select></label>
    <p class="warn" id="sb-warn" ${mismatch ? '' : 'hidden'}>⚠️ The receipt’s total was ${money((sb.scanTotal || 0) / 100)}. Check the items against it.</p>
    <button class="save ${ok ? '' : 'wait'}" id="sb-save" data-act="bill-save">${esc(label)}</button>
    <div class="two">${b.id ? '<button class="btn alt" style="color:var(--out)" data-act="bill-del">Delete bill</button>' : '<span></span>'}<button class="btn alt" data-act="bill-back">Cancel</button></div>`);
  const p = $('#sheet .panel'); p.classList.add('tall'); p.scrollTop = keep;
}
function billRefresh() {
  const [label, ok, total] = billCheck(), s = $('#sb-save'); if (!s) return;
  s.textContent = label; s.classList.toggle('wait', !ok);
  $('#sb-warn').hidden = !(sb.scanTotal && total && Math.abs(total - sb.scanTotal) > 1);
}
function saveBill() {
  const [, ok, , o] = billCheck();
  if (!ok) { const s = $('#sb-save'); s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake'); return; }
  const d = sb.bill, items = d.items.filter((it) => it.n.trim() || num(it.a)).map((it, i) => ({ id: it.id, n: plainText(it.n, 40) || `Item ${i + 1}`, a: num(it.a), who: it.who }));
  const b = { id: d.id || uid(), title: plainText(d.title, 40) || items[0].n, date: d.date, payer: d.payer, cat: d.cat, items, extra: num(d.extra), disc: num(d.disc) };
  const i = o.bills.findIndex((x) => x.id === b.id);
  if (i >= 0) o.bills[i] = b; else o.bills.push(b);
  syncBill(o, b); save(); ui.shown = null; render(); drawOuting(o.id);
  if (i < 0) toast(`Added · your share ${money((billShares(o, b)[ME] || 0) / 100)}`);
}
function quickBill(text) {
  const o = outing(curOut), q = o && parseSplit(text, o);
  if (!q) { toast('Start with what and how much, like “cab 300 all”'); return; }
  const b = { id: uid(), title: q.n, date: today(), payer: q.payer || ME, cat: (guessEntry(`${q.a} ${q.n}`) || {}).type === 'out' ? guessEntry(`${q.a} ${q.n}`).cat : 'other', items: [{ id: uid(), n: q.n, a: q.a, who: q.who }], extra: 0, disc: 0 };
  o.bills.push(b); syncBill(o, b); save(); ui.shown = null; render(); drawOuting(o.id);
  toast(`${b.title} · ${money(q.a)} · ${pName(o, b.payer)} paid`, () => { o.bills = o.bills.filter((x) => x.id !== b.id); dropBills([b.id]); save(); ui.shown = null; render(); if (curOut === o.id) drawOuting(o.id); });
  $('#so-quick')?.focus();
}
async function scanBill(file) {
  const c = AI.loadCfg(), mine = sb;
  if (!(await ask({ title: 'Read this receipt?', body: `The photo will be sent to ${AI.hostOf(c)} using your key, exactly as it is.`, ok: 'Send' })) || sb !== mine) return;
  const btn = $('#sb-save'); btn.textContent = 'Reading the receipt…'; btn.classList.add('wait');
  try {
    const img = (await AI.readFile(file)).images?.[0];
    if (!img) throw new AI.AIError('That isn’t a picture.');
    const r = await AI.bill(c, img, { cats: CATS.out.map((k) => ({ id: k.id, hint: HINTS.out[k.id] || k.n })), today: today(), dayFirst: dayFirst() });
    if (sb !== mine) return;
    const o = outing(sb.oid), all = o.people.map((p) => p.id), b = sb.bill;
    b.items = [...b.items.filter((it) => it.n.trim() || num(it.a)), ...r.items.map((it) => ({ id: uid(), n: plainText(it.n, 40), a: String(it.a), who: [...all] }))];
    if (!b.title) b.title = plainText(r.title, 40);
    b.date = r.date; b.cat = r.cat; b.extra = r.extra ? String(r.extra) : b.extra; b.disc = r.disc ? String(r.disc) : b.disc; sb.scanTotal = r.total ? cents(r.total) : 0;
    drawBill(); toast(`Found ${r.items.length} item${r.items.length === 1 ? '' : 's'}. Now tap who got what.`);
  } catch (e) {
    if (sb !== mine) return;
    console.error(e); billRefresh(); toast(e instanceof AI.AIError ? e.message : 'Couldn’t read that receipt.');
  }
}
function shareOuting() {
  const o = outing(curOut), c = outingCalc(o), L = [`${o.name} — ${money(c.total / 100)} together`, ''];
  for (const p of o.people) L.push(`${p.id === ME ? 'Me' : p.name}: share ${money(c.share[p.id] / 100)}, paid ${money(c.paid[p.id] / 100)}`);
  L.push('', c.square ? 'All settled ✓' : 'To settle up:');
  for (const p of c.pay) L.push(`• ${p.from === ME ? 'I pay' : pName(o, p.from) + ' pays'} ${p.to === ME ? 'me' : pName(o, p.to)} ${money(p.c / 100)}`);
  const text = L.join('\n');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ text }).catch(() => {});
  else navigator.clipboard?.writeText(text).then(() => toast('Summary copied. Paste it in your group chat.'), () => toast('Couldn’t copy the summary'));
}
function splitHome() {
  if (!S.settings.split) return '';
  const open = S.outings.map((o) => ({ o, c: outingCalc(o) })).filter((x) => !x.c.square).sort((a, b) => b.o.ts - a.o.ts);
  const net = open.reduce((s, x) => s + (x.c.net[ME] || 0), 0);
  return `<section class="card peach"><h2>Splits <button class="link" data-act="splits">${S.outings.length ? 'All' : 'Start'}</button></h2>
    ${open.length ? `<p class="row" style="margin-bottom:6px"><b class="num" style="font-size:20px">${esc(myNetText(net))}</b></p>${open.slice(0, 3).map((x) => `<button class="set" data-act="split-open" data-id="${esc(x.o.id)}"><span><b>${esc(x.o.name)}</b><small>${x.o.bills.length ? esc(myNetText(x.c.net[ME])) : 'No bills yet'}</small></span><em class="num">${money(x.c.total / 100)} ›</em></button>`).join('')}`
      : `<p class="sub">${S.outings.length ? 'Everyone is square. 🎉' : 'Out with friends? Add the bill and Penny works out who pays whom.'}</p>`}</section>`;
}
Object.assign(ACT, {
  'tog-split': () => { S.settings.split = !S.settings.split; save(); render(); if (S.settings.split) toast('Splits are on. Look for the card on Home.'); },
  splits: drawSplits, 'split-open': (el) => drawOuting(el.dataset.id),
  'split-new': () => { so = { id: '', name: '', names: '' }; drawOutingForm(); },
  'split-edit': () => { const o = outing(curOut); so = { id: o.id, name: o.name, names: o.people.filter((p) => p.id !== ME).map((p) => p.name).join(', ') }; drawOutingForm(); },
  'so-add': (el) => { so.names = [so.names.trim().replace(/,$/, ''), el.dataset.n].filter(Boolean).join(', '); drawOutingForm(); },
  'so-save': saveOuting,
  'so-del': async () => {
    const o = outing(so.id);
    if (!(await ask({ title: `Delete “${o.name}”?`, body: `Its ${o.bills.length} bill${o.bills.length === 1 ? '' : 's'} and your share of them will be removed from your entries.`, ok: 'Delete', danger: true }))) return;
    await snapshot('Before deleting an outing'); dropBills(o.bills.map((b) => b.id)); S.outings = S.outings.filter((x) => x !== o); save(); ui.shown = null; render(); drawSplits();
  },
  'split-paid': (el) => {
    const o = outing(curOut), p = { id: uid(), from: el.dataset.from, to: el.dataset.to, amount: Number(el.dataset.c) / 100, date: today() };
    o.paid.push(p); save(); render(); drawOuting(o.id);
    if (outingCalc(o).square) confetti();
    toast(`${pName(o, p.from)} paid ${pName(o, p.to)} ${money(p.amount)}`, () => { o.paid = o.paid.filter((x) => x.id !== p.id); save(); render(); if (curOut === o.id) drawOuting(o.id); });
  },
  'split-share': shareOuting,
  'bill-new': () => { const o = outing(curOut); sb = { oid: o.id, bill: newBill(o) }; drawBill(); },
  'bill-edit': (el) => { const o = outing(curOut), b = o.bills.find((x) => x.id === el.dataset.id); sb = { oid: o.id, bill: { ...b, extra: b.extra || '', disc: b.disc || '', items: b.items.map((it) => ({ ...it, a: String(it.a), who: [...it.who] })) } }; drawBill(); },
  'bill-back': () => drawOuting(sb.oid), 'bill-save': saveBill,
  'bill-del': () => { const o = outing(sb.oid), id = sb.bill.id; o.bills = o.bills.filter((b) => b.id !== id); dropBills([id]); save(); ui.shown = null; render(); drawOuting(o.id); toast('Bill deleted'); },
  'sb-payer': (el) => { sb.bill.payer = el.dataset.p; drawBill(); },
  'si-add': () => { sb.bill.items.push({ id: uid(), n: '', a: '', who: outing(sb.oid).people.map((p) => p.id) }); drawBill(); const n = document.querySelectorAll('.si-n'); n[n.length - 1]?.focus(); },
  'si-del': (el) => { sb.bill.items.splice(Number(el.dataset.i), 1); if (!sb.bill.items.length) ACT['si-add'](); else drawBill(); },
  'si-who': (el) => { const it = sb.bill.items[Number(el.dataset.i)], p = el.dataset.p; it.who = it.who.includes(p) ? it.who.filter((x) => x !== p) : [...it.who, p]; el.classList.toggle('on'); el.setAttribute('aria-pressed', it.who.includes(p)); billRefresh(); },
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (so && t.id === 'so-name') so.name = t.value; else if (so && t.id === 'so-names') so.names = t.value;
  if (!sb) return;
  if (t.classList.contains('si-n')) sb.bill.items[t.dataset.i].n = t.value;
  else if (t.classList.contains('si-a')) sb.bill.items[t.dataset.i].a = t.value;
  else if (t.id === 'sb-title') sb.bill.title = t.value;
  else if (t.id === 'sb-extra') sb.bill.extra = t.value;
  else if (t.id === 'sb-disc') sb.bill.disc = t.value;
  else if (t.id === 'sb-date') { sb.bill.date = t.value || today(); $('#date-l').textContent = '📅 ' + shortDay(sb.bill.date); }
  else return;
  billRefresh();
});
document.addEventListener('change', (e) => { if (sb && e.target.id === 'sb-cat') sb.bill.cat = e.target.value; });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const t = e.target;
  if (t.id === 'so-quick') { e.preventDefault(); quickBill(t.value); }
  else if (sb && t.id === 'sb-quick') {
    e.preventDefault();
    const q = parseSplit(t.value, outing(sb.oid));
    if (!q) { toast('Start with what and how much, like “pizza 450 me”'); return; }
    const b = sb.bill; b.items = [...b.items.filter((it) => it.n.trim() || num(it.a)), { id: uid(), n: q.n, a: String(q.a), who: q.who }]; if (q.payer) b.payer = q.payer;
    drawBill(); $('#sb-quick')?.focus();
  } else if (so && t.id?.startsWith('so-')) { e.preventDefault(); saveOuting(); }
  else if (sb && t.tagName === 'INPUT') { e.preventDefault(); t.blur(); }
});

function extrasCard() {
  const st = S.settings;
  return `<section class="card"><h2>Make it yours</h2>
    <button class="set" data-act="cats"><span><b>Categories</b><small>Add your own, set a monthly limit on any</small></span><em>›</em></button>
    <button class="set" data-act="rules"><span><b>Repeating</b><small>${S.rules.length ? `${S.rules.length} adding ${S.rules.length === 1 ? 'itself' : 'themselves'}` : 'Rent, salary, subscriptions'}</small></span><em>›</em></button>
    <button class="set" data-act="jars"><span><b>Savings jars</b><small>${S.goals.length ? `${S.goals.length} jar${S.goals.length === 1 ? '' : 's'} · ${money(jarTotal())} set aside` : 'Save up for something'}</small></span><em>›</em></button>
  </section>
  <section class="card"><h2>Extras <span class="tag">Optional</span></h2>
    ${toggleRow('tog-quick', st.quick, 'Quick add bar', 'Type “250 coffee” on Home')}
    ${toggleRow('tog-acc', st.accounts, 'Accounts', 'Cash, bank, card — and moving money between them')}
    ${st.accounts ? '<button class="set" data-act="accounts"><span><b>Manage accounts</b></span><em>›</em></button>' : ''}
    ${toggleRow('tog-split', st.split, 'Split with friends', 'Shared bills, and who pays whom')}
    ${st.split ? `<button class="set" data-act="splits"><span><b>Outings</b><small>${S.outings.length ? S.outings.length + ' so far' : 'None yet'}</small></span><em>›</em></button>` : ''}
    ${lockCapable ? toggleRow('tog-lock', !!lock, 'App lock', lock ? (lock.bio ? 'PIN and fingerprint / face' : 'PIN') : 'Ask for a PIN when Penny opens') : ''}
  </section>`;
}
Object.assign(ACT, {
  'form-save': () => {
    if (!form) return;
    const v = {};
    for (const f of form.fields) v[f.id] = f.type === 'swatch' ? form.color : $('#f-' + f.id).value;
    const err = form.onSave(v);
    if (err) { const m = $('#f-msg'); m.textContent = err; m.hidden = false; }
  },
  'form-del': () => form?.opts.del?.(),
  swatch: (el) => { form.color = el.dataset.c; document.querySelectorAll('.sw').forEach((b) => b.classList.toggle('on', b === el)); },
  cats: drawCats, 'cat-tab': (el) => { catTab = el.dataset.v; drawCats(); }, 'cat-edit': (el) => editCat(el.dataset.id), 'cat-new': () => editCat(),
  rules: drawRules, 'rule-stop': (el) => { S.rules = S.rules.filter((r) => r.id !== el.dataset.id); save(); render(); drawRules(); toast('Stopped. Earlier entries are kept.'); },
  accounts: drawAccounts, 'acc-edit': (el) => editAccount(el.dataset.id), 'acc-new': () => editAccount(),
  jars: drawJars, 'jar-new': () => editJar(), 'jar-edit': (el) => editJar(el.dataset.id), 'jar-put': (el) => jarMove(el.dataset.id, 1), 'jar-take': (el) => jarMove(el.dataset.id, -1),
  'tog-quick': () => { S.settings.quick = !S.settings.quick; save(); render(); },
  'tog-acc': () => { S.settings.accounts = !S.settings.accounts; save(); render(); if (S.settings.accounts) toast('Accounts are on. Pick one when you add.'); },
  'tog-lock': () => showLock(lock ? 'off' : 'set1'),
  lk: (el) => lockKey(el.dataset.k), 'lock-bio': bioUnlock, 'lock-cancel': hideLock,
  'lock-forgot': async () => {
    if (!(await ask({ title: 'Forgot your PIN?', body: 'The only way back in is to erase everything on this device: all entries, restore points, the lock and any API key. A backup file you exported earlier can be imported afterwards.', ok: 'Erase and start over', cancel: 'Keep trying', danger: true }))) return;
    try { await snapRun('readwrite', (st) => st.clear()); } catch {}
    [KEY, LOCK_KEY, 'penny.ai'].forEach((k) => localStorage.removeItem(k)); location.reload();
  },
  acc: (el) => { const k = el.dataset.key, other = k === 'acc' ? 'to' : 'acc'; if (draft[other] === el.dataset.id) draft[other] = draft[k]; draft[k] = el.dataset.id; drawSheet(); },
  rep: () => { const o = ['', 'month', 'week', 'year']; draft.rep = o[(o.indexOf(draft.rep) + 1) % o.length]; drawSheet(); toast(draft.rep ? `Repeats ${EVERY[draft.rep].toLowerCase()}` : 'Just this once'); },
  scan: () => $('#rcpt').click(),
  wrap: drawWrap, 'wrap-share': wrapShare,
});

document.addEventListener('click', (e) => {
  if (e.target.id === 'date') { try { e.target.showPicker?.(); } catch {} }
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) { ACT[el.dataset.act]?.(el); return; }
  if (e.target.id === 'sheet' && !['work', 'review'].includes(imp?.step) && !sb) closeSheet();
});
document.addEventListener('input', (e) => {
  const id = e.target.id;
  if (id === 'q') { ui.q = e.target.value; ui.limit = 80; $('#list').innerHTML = listHtml(); }
  else if (id === 'note' && draft) draft.note = e.target.value;
  else if (id === 'date' && draft) { draft.date = e.target.value || today(); $('#date-l').textContent = '📅 ' + shortDay(draft.date); }
  else if (aiDraft && id === 'ai-key') aiDraft.key = e.target.value;
  else if (aiDraft && id === 'ai-base') aiDraft.base = e.target.value;
  else if (aiDraft && id === 'ai-model') aiDraft.model = e.target.value;
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'cur') { S.settings.currency = e.target.value; save(); setupFmt(); render(); }
  else if (e.target.id === 'file' && e.target.files[0]) { restore(e.target.files[0]); e.target.value = ''; }
  else if (e.target.id === 'rcpt' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; sb ? scanBill(f) : scanReceipt(f); }
  else if (e.target.id === 'imp-acc' && imp) imp.acc = e.target.value;
  else if (e.target.id === 'stmt' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; if (imp) impFile(f); }
  else if (e.target.classList.contains('rv-cat') && imp?.items) imp.items[e.target.dataset.i].cat = e.target.value;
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
const autoAdded = runRules(true);
ui.shown = 0;
render();
if (lock && lockCapable) showLock('unlock'); else if (autoAdded) toast(`🔁 Added ${autoAdded} repeating entr${plural(autoAdded)}`);
if (new URLSearchParams(location.search).has('add')) openSheet();
/* Updates: Penny looks for a new version each time it is opened or brought back to the front, downloads it
   in the background, then reloads itself once (or offers an Update button if you are in the middle of something). */
if (sessionStorage.getItem('penny.updated')) { sessionStorage.removeItem('penny.updated'); if (!lock) toast('Penny updated ✓ Your data is untouched.'); }
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const sw = navigator.serviceWorker;
  let controlled = !!sw.controller, last = Date.now();
  const midTask = () => !$('#sheet').hidden || !$('#modal').hidden || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
  addEventListener('load', () => sw.register('sw.js', { updateViaCache: 'none' }).then((r) => { swReg = r; }).catch(() => {}));
  sw.addEventListener('controllerchange', () => {
    if (controlled) { sessionStorage.setItem('penny.updated', '1'); if (midTask()) toast('A new version is ready.', () => location.reload(), 'Update'); else location.reload(); }
    controlled = true;
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && swReg && Date.now() - last > 60000) { last = Date.now(); swReg.update().catch(() => {}); } });
}
startupSafety();
})();
