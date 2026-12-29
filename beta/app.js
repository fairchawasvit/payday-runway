/* Payday Runway app UI. All money logic lives in core.js; this file only renders and records entries. */
(function () {
'use strict';
const C = window.LedgerCore;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- language & formatting ----------
let L = 'en'; try { L = localStorage.getItem('lang') || 'en'; } catch (e) {}
const tl = (en, th) => (L === 'th' ? th : en);
const MEN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MTH = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const DEN = ['Su','Mo','Tu','We','Th','Fr','Sa'], DTH = ['อา','จ','อ','พ','พฤ','ศ','ส'];
const MN = () => (L === 'th' ? MTH : MEN);
const fm = s => (s / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmS = s => (s < 0 ? '−฿' : '฿') + fm(Math.abs(s)); // one minus style everywhere: −฿1,000.00
const fm0 = fm; // the owner wants real money everywhere: 533.93, never 534
const dl = d => { const [, m, dd] = d.split('-').map(Number); return `${dd} ${MN()[m - 1]}`; };
const dly = d => `${dl(d)} ${d.slice(0, 4)}`;
const dow = d => { const [y, m, dd] = d.split('-').map(Number); return (L === 'th' ? DTH : DEN)[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]; };
const B = x => Math.round(x * 100);

// ---------- sample state (made-up names and amounts, clearly labelled in the UI) ----------
function sampleState() {
  const pots = [
    { id: 'ins', n: 'Insurance', th: 'ประกัน', goal: B(30000), by: '2027-08' },
    { id: 'car', n: 'Car', th: 'รถ', goal: B(20000), by: '2027-11' },
    { id: 'big', n: 'Big trip', th: 'ทริปใหญ่', goal: B(40000), by: '2027-10' },
    { id: 'mid', n: 'Mid trip', th: 'ทริปกลาง', goal: B(15000), by: '2027-06' },
    { id: 'fam', n: 'Family trip', th: 'ทริปครอบครัว', goal: B(10000), by: '2027-04' },
    { id: 'travel', n: 'Travel', th: 'เที่ยว', fixed: B(2000) },
    { id: 'personal', n: 'Personal', th: 'ส่วนตัว', fixed: B(1500) },
    { id: 'goods', n: 'Personal goods', th: 'ของใช้', fixed: B(900) },
    { id: 'emerg', n: 'Emergency fund', th: 'เงินฉุกเฉิน', goal: B(60000) },
    { id: 'cashflow', n: 'Cash flow', th: 'Cash flow' },
    { id: 'invest', n: 'Investing prep', th: 'เตรียมลงทุน' },
  ];
  const cats = [
    { id: 'food', en: 'Food', th: 'กิน', b: B(3300) }, { id: 'fuel', en: 'Fuel', th: 'น้ำมัน', b: B(2000) },
    { id: 'goods', en: 'Goods', th: 'ของใช้', b: B(600) }, { id: 'travel', en: 'Travel', th: 'เที่ยว', b: B(5000) },
    { id: 'personal', en: 'Personal', th: 'ส่วนตัว', b: B(10000) }, { id: 'rent', en: 'Rent', th: 'ค่าหอ', b: B(1200) },
    { id: 'power', en: 'Power', th: 'ค่าไฟ', b: 0 }, { id: 'net', en: 'Internet', th: 'เน็ต', b: B(500) }, { id: 'car', en: 'Car', th: 'ค่ารถ', b: B(4900) },
    { id: 'other', en: 'Other', th: 'อื่นๆ', b: 0 }, { id: 'laundry', en: 'Laundry', th: 'ซักผ้า', b: 0, arch: true },
  ];
  let id = 0; const E = [];
  const ex = (date, a, from, cat, x = {}) => E.push({ id: ++id, type: 'expense', date, amount: B(a), from, cat, ...x });
  const inc = (date, a, to, cat) => E.push({ id: ++id, type: 'income', date, amount: B(a), to, cat });
  const tr = (date, a, from, to, x = {}) => E.push({ id: ++id, type: 'transfer', date, amount: B(a), from, to, ...x });
  const split = d => { tr(d, 16900, 'KPLUS', 'SCB'); [['ins', 2500], ['car', 1700], ['big', 2500], ['mid', 1000], ['fam', 1000], ['travel', 2000], ['personal', 1500], ['goods', 900]].forEach(([p, a]) => tr(d, a, 'KPLUS', 'pot:' + p)); };
  // previous cycle (28 Sep – 27 Oct), condensed
  inc('2026-09-29', 30000, 'KPLUS', 'salary'); split('2026-09-29');
  ex('2026-09-29', 1200, 'person:Mom', 'rent'); ex('2026-09-29', 4900, 'person:Mom', 'car'); ex('2026-09-29', 500, 'person:Mom', 'net');
  inc('2026-10-15', 1600, 'person:Mom', 'side'); tr('2026-10-15', 5000, 'SCB', 'person:Mom');
  const prev = [['10-01', '7-Eleven', 62, 'CARD', 'food'], ['10-03', 'Shell', 1000, 'CARD', 'fuel'], ['10-05', 'Lotus', 99, 'CARD', 'food'], ['10-08', 'Café Amazon', 65, 'SCB', 'food'],
    ['10-11', 'Shopee', 699, 'CARD', 'personal'], ['10-12', '7-Eleven', 45, 'CARD', 'food'], ['10-14', 'Big C', 320, 'SCB', 'travel'], ['10-18', 'BBQ', 250, 'SCB', 'food'],
    ['10-20', 'Shell', 1200, 'CARD', 'fuel'], ['10-22', 'Lotus', 108, 'CARD', 'goods'], ['10-25', '7-Eleven', 51, 'CARD', 'food'], ['10-26', '7-Eleven', 20, 'SCB', 'food']];
  prev.forEach(([d, p, a, f, c]) => ex('2026-' + d, a, f, c, { place: p }));
  tr('2026-10-02', 2800, 'SCB', 'CARD'); // pays the 17 Sep statement (opening)
  tr('2026-11-02', 1905, 'SCB', 'CARD'); // pays the 17 Oct statement
  // this cycle (28 Oct – 27 Nov)
  inc('2026-10-29', 30000, 'KPLUS', 'salary'); split('2026-10-29');
  ex('2026-10-29', 1200, 'person:Mom', 'rent', { bill: 'b0' }); ex('2026-10-29', 4900, 'person:Mom', 'car', { bill: 'b2' }); ex('2026-10-29', 500, 'person:Mom', 'net', { bill: 'b1' });
  inc('2026-11-15', 1600, 'person:Mom', 'side');
  ex('2026-10-29', 8500, 'SCB', 'personal', { note: 'Trip deposit' });
  ex('2026-10-30', 234, 'CARD', 'food', { place: 'Lotus' });
  ex('2026-11-02', 600, 'CARD', 'food', { place: 'BBQ', shares: [{ p: 'Chai', amount: B(300) }] });
  tr('2026-11-05', 300, 'person:Chai', 'SCB');
  ex('2026-11-03', 1000, 'CARD', 'fuel', { place: 'Shell' });
  ex('2026-11-08', 125, 'CARD', 'food', { place: 'Lotus' });
  ex('2026-11-09', 699, 'CARD', 'personal', { place: 'Streaming' });
  ex('2026-11-11', 55, 'SCB', 'food', { place: 'Café Amazon' });
  ex('2026-11-13', 544, 'pot:travel', 'travel', { place: 'Train tickets' });
  ex('2026-11-14', 1650, 'SCB', 'travel', { place: 'Hotel', shares: [{ p: 'Alex', amount: B(750) }, { p: 'Ben', amount: B(400) }] });
  ex('2026-11-15', 110, 'SCB', 'food');
  ex('2026-11-20', 45, 'CARD', 'food', { place: '7-Eleven' });
  ex('2026-11-21', 555, 'CARD', 'fuel', { place: 'Shell' });
  ex('2026-11-22', 38, 'CARD', 'food', { place: '7-Eleven' });
  return {
    ...emptyState(), sample: true, setupDone: true, nextId: id + 1, salary: B(30000),
    opening: { SCB: B(4200), CARD: B(2800), 'pot:ins': B(2500), 'pot:car': B(3400), 'pot:goods': B(450), 'pot:emerg': B(25000), 'pot:cashflow': B(1800), 'pot:invest': B(2000) },
    openingStatements: { '2026-09-17': B(2800) },
    pots, cats, people: ['Alex', 'Ben', 'Chai', 'Dao'],
    ...defaultMoneySetup(), schema: SCHEMA, bills: [{ id: 'b0', n: '', cat: 'rent', amount: B(1200), from: 'SCB' }, { id: 'b1', n: '', cat: 'net', amount: B(500), from: 'SCB' }, { id: 'b2', n: '', cat: 'car', amount: B(4900), from: 'SCB' }], helpRate: B(150), cyclePlans: {}, cfFloor: 0, coverLater: null, sweptZero: [],
    places: [{ n: '7-Eleven', c: 'food', s: 'CARD' }, { n: 'Lotus', c: 'food', s: 'CARD' }, { n: 'Shell', c: 'fuel', s: 'CARD' }, { n: 'Café Amazon', c: 'food', s: 'SCB' }],
    entries: E,
  };
}
const SCHEMA = 3;
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// A fresh install carries no personal data: the owner types it in during setup.
function emptyState() {
  return {
    schema: SCHEMA, setupDone: false, nextId: 1, salary: 0, opening: {}, openingStatements: {},
    pots: [{ id: 'cashflow', n: 'Cash flow', th: 'Cash flow' }, { id: 'emerg', n: 'Emergency fund', th: 'เงินฉุกเฉิน' }],
    cats: [{ id: 'food', en: 'Food', th: 'กิน', b: 0 }, { id: 'fuel', en: 'Fuel', th: 'น้ำมัน', b: 0 }, { id: 'goods', en: 'Goods', th: 'ของใช้', b: 0 },
      { id: 'travel', en: 'Travel', th: 'เที่ยว', b: 0 }, { id: 'personal', en: 'Personal', th: 'ส่วนตัว', b: 0 },
      { id: 'haircut', en: 'Haircut', th: 'ตัดผม', b: 0 }, { id: 'laundry', en: 'Laundry', th: 'ซักผ้า', b: 0 },
      { id: 'splurge', en: 'Splurge', th: 'ฟุ่มเฟือย', b: 0 }, { id: 'other', en: 'Other', th: 'อื่นๆ', b: 0 }],
    incCats: [{ id: 'salary', en: 'Salary', th: 'เงินเดือน' }, { id: 'side', en: 'Side income', th: 'รายได้เสริม' }, { id: 'other-in', en: 'Other income', th: 'รายรับอื่น' }],
    people: [], places: [], helpRate: 0, cyclePlans: {}, cfFloor: 0, coverLater: null, sweptZero: [],
    ...defaultMoneySetup(),
    entries: [], lastBackup: null,
  };
}
// accounts, cards and bills the owner can change; CARD/SCB/KPLUS/CASH keep their keys so old entries still point at them
function defaultMoneySetup() {
  return {
    accounts: [{ k: 'SCB', n: 'SCB' }, { k: 'KPLUS', n: 'K+' }, { k: 'CASH', n: '' }],
    cards: [{ k: 'CARD', n: '', from: 'SCB', sched: [{ since: '0000-01-01', close: 17, due: 2 }] }],
    salaryTo: 'KPLUS', spendTo: 'SCB', bills: [],
  };
}
function migrate(st) {
  if (!st || typeof st !== 'object' || !Array.isArray(st.entries)) return null;
  if (!st.schema) st.schema = 1;
  if (!Number.isInteger(st.helpRate)) st.helpRate = 0;
  if (!Number.isInteger(st.salary)) st.salary = 0;
  if (!Array.isArray(st.people)) st.people = [];
  for (const b of st.bills || []) if (b.paidOut) {
    const date = [b.paidOut, st.startDate || '', st.today || ''].filter(Boolean).sort()[1] || b.paidOut; // within the cycle, not before the start
    const amount = b.paidOutAmt || b.amount;
    if (b.loan && b.paidOutAmt) b.loan.paidBefore = Math.max(0, (b.loan.paidBefore || 0) - b.paidOutAmt); // the entry counts it now
    if (amount > 0) st.entries.push({ id: st.nextId++, type: 'expense', date, amount, from: b.from, cat: b.cat, bill: b.id, off: true });
    delete b.paidOut; delete b.paidOutAmt;
  }
  if (st.schema < 2) {
    // v2: editable accounts and cards; the monthly items with Mom become ordinary monthly bills paid from SCB
    const d = defaultMoneySetup();
    for (const k of ['accounts', 'cards', 'salaryTo', 'spendTo']) if (st[k] == null) st[k] = d[k];
    if (!Array.isArray(st.bills)) st.bills = (st.momBills || []).map((b, i) => ({ id: 'b' + i, n: '', amount: b.amount, from: 'SCB', cat: b.cat }));
    delete st.momBills;
    st.schema = 2;
  }
  if (st.schema < 3) {
    // v3: cycle plans, cash-flow floor, cover-later and swept-zero marks; nothing else is rewritten
    if (!st.cyclePlans || typeof st.cyclePlans !== 'object') st.cyclePlans = {};
    if (!Number.isInteger(st.cfFloor)) st.cfFloor = 0;
    if (st.coverLater === undefined) st.coverLater = null;
    if (!Array.isArray(st.sweptZero)) st.sweptZero = [];
    st.schema = 3;
  }
  return st;
}
let ST = migrate(window.__initialState) || emptyState();
ST.today = localToday();
let saveFailed = false;
const persist = () => { const copy = { ...ST }; delete copy.today; window.Store.save(copy).then(ok => { if (!ok && !saveFailed) { saveFailed = true; toast(tl('Could not save on this device. Export a backup now.', 'บันทึกในเครื่องไม่ได้ ควรสำรองข้อมูลทันที')); } }); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && localToday() !== ST.today) { ST.today = localToday(); render(); } });

// ---------- names ----------
const potOf = id => ST.pots.find(p => p.id === id);
const pn = p => (L === 'th' ? p.th : p.n);
const catOf = id => ST.cats.find(c => c.id === id) || ST.incCats.find(c => c.id === id);
const cn = id => { const c = catOf(id); return c ? (L === 'th' ? c.th : c.en) : id; };
const person = n => (n === 'Mom' ? tl('Mom', 'แม่') : n);
const cyc = d => C.cycleOf(d, ST.payday);
const payDay = () => { const S = ST.payday && ST.payday.length ? ST.payday : [{ day: 28 }]; return S[S.length - 1]; };
const acctOf = k => (ST.accounts || []).find(x => x.k === k);
const cardCfg = k => (ST.cards || []).find(x => x.k === k);
const liveAccts = () => ST.accounts.filter(x => !x.arch).map(x => x.k);
const liveCards = () => ST.cards.filter(x => !x.arch).map(x => x.k);
const billName = b => b.n || cn(b.cat);
const invAccts = () => [...new Set([...liveAccts().filter(k => C.isInvest(ST, k)), ...(C.balances(ST).DIME != null ? ['DIME'] : [])])];
// ---------- loans on bills ----------
const ymL = ym => { const [y, m] = ym.split('-').map(Number); return `${MN()[m - 1]} ${y}`; };
// "฿X left · N payments · ends Mon YYYY" for a loan on a bill; total/before in satang, bill.amount = one payment
function loanLine(bill, total, before) {
  if (!(total > 0)) return '';
  if (!(before >= 0)) return tl('Paid so far must be 0 or more', 'ยอดที่จ่ายไปแล้วต้องเป็น 0 ขึ้นไป');
  if (!(bill.amount > 0)) return tl('Enter the amount per payment above first', 'ใส่ยอดต่องวดด้านบนก่อน');
  const x = C.loanStatus(ST, { ...bill, loan: { total, paidBefore: before } }, ST.today);
  return x.left ? tl(`฿${fm0(x.left)} left · ${x.nLeft} more payments · ends ${ymL(x.endYm)}`, `เหลือ ฿${fm0(x.left)} · อีก ${x.nLeft} งวด · หมด ${ymL(x.endYm)}`) : tl('Paid off', 'ผ่อนครบแล้ว');
}
// the optional loan block under a bill row: a link, two inputs and a live line; callers pass their own input markup
function loanHTML(i, open, linkAttr, totalInput, beforeInput) {
  return `<span class="loanrow"><button type="button" class="loanlink" ${linkAttr} aria-expanded="${open}">${open ? tl('Hide loan', 'ซ่อนยอดผ่อน') : tl('+ Loan total', '+ ยอดผ่อนทั้งหมด')}</button></span>` + (open ? `
    <div class="lgrid"><label>${tl('Loan total ฿', 'ยอดผ่อนทั้งหมด ฿')}${totalInput}</label><label><span>${tl('Paid so far ฿', 'จ่ายไปแล้ว ฿')} <small>${tl('(before this app)', '(ก่อนใช้แอป)')}</small></span>${beforeInput}</label></div>
    <span class="loanline" data-lline="${i}" aria-live="polite"></span>` : '');
}
const cardFrom = k => (cardCfg(k) || {}).from || ST.spendTo;
// friends: names typed before plus anyone who appears in the data (never Mom: she is not split with)
const friendList = () => [...new Set([...ST.people, ...ST.entries.flatMap(e => (e.shares || []).map(s => s.p))])].filter(p => !(ST.hiddenPeople || []).includes(p) && !isRefund(p));
// a 'refund pending' is kept like a friend who owes you (so it never counts as your spending), but it is shown and paid back as money coming back to an account
const isRefund = p => !!(ST.refunds || {})[p];
function refundTarget(p) { const e = sorted().find(x => x.type === 'expense' && (x.shares || []).some(s => s.p === p)), ok = k => k && (liveAccts().includes(k) || liveCards().includes(k));
  const t = (ST.refunds || {})[p] || (e && e.from); return ok(t) ? t : ST.spendTo; }
// where 'it came back' goes: the card it was charged to while the card still owes that much, else the spending account
function refundPrefill(p, v) { const t = refundTarget(p), to = C.isCard(t) && cardOwed(t) < v ? ST.spendTo : t; return { ...blankForm(), type: 'income', incCat: '__repay', repay: p, amount: (v / 100).toFixed(2), to }; }
// rename someone everywhere: friend list, splits and money owed to/by them
function renamePerson(a, b) {
  b = b.trim(); if (!b || a === b) return;
  ST.people = [...new Set(ST.people.map(p => (p === a ? b : p)).concat(ST.people.includes(a) ? [] : []))];
  for (const e of ST.entries) {
    if (e.shares) e.shares = e.shares.map(x => (x.p === a ? { ...x, p: b } : x));
    if (e.from === 'person:' + a) e.from = 'person:' + b;
    if (e.to === 'person:' + a) e.to = 'person:' + b;
  }
  ST.hiddenPeople = (ST.hiddenPeople || []).filter(p => p !== b).map(p => (p === a ? b : p));
  if ((ST.refunds || {})[a]) { ST.refunds = { ...ST.refunds, [b]: ST.refunds[a] }; delete ST.refunds[a]; }
  persist();
}
// "KTC" -> "บัตร KTC"; a name that already says card is left alone
const cardLbl = k => { const n = acct(k); return /^บัตร|card/i.test(n) ? n : tl(`${n} card`, `บัตร ${n}`); };
function acct(a) {
  const x = acctOf(a) || cardCfg(a); if (x && x.n) return x.n;
  if (a === 'SCB') return 'SCB'; if (a === 'KPLUS') return 'K+'; if (a === 'DIME') return 'Dime';
  if (a === 'CASH') return tl('Cash', 'เงินสด'); if (a === 'CARD') return tl('Card', 'บัตร');
  if (C.isCard(a)) return tl('Card', 'บัตร');
  if (C.isPot(a)) { const p = potOf(a.slice(4)); return p ? pn(p) : a; }
  if (C.isPerson(a)) return person(a.slice(7));
  return a;
}
const catIcon = { food: 'i-food', fuel: 'i-fuel', power: 'i-bolt', rent: 'i-home', car: 'i-route' };
const icon = e => e.type === 'credit' ? 'i-card' : e.type === 'income' ? 'i-plus' : e.type === 'transfer' ? 'i-split' : (catIcon[e.cat] || 'i-dot');
function label(e) {
  if (e.type === 'buy') return tl(`Bought ${e.name}`, `ซื้อ ${e.name}`);
  if (e.type === 'expense') return e.place || e.note || cn(e.cat);
  if (e.type === 'income') return `${cn(e.cat)}${e.note ? ' · ' + e.note : ''}`;
  if (e.type === 'credit') return `${tl('Card cash back', 'เงินคืนเข้าบัตร')}${e.note ? ' · ' + e.note : ''}`;
  // someone paid you back straight onto the card (a friend, or a shop refund): not a bill you paid
  if (C.isPerson(e.from) && C.isCard(e.to)) return tl(`Repaid to ${acct(e.to)} · ${person(e.from.slice(7))}`, `คืนเข้า${acct(e.to)} · ${person(e.from.slice(7))}`);
  if (C.isCard(e.to)) return tl(`${acct(e.to)} bill payment`, `จ่ายบิล${acct(e.to)}`);
  if (C.isPerson(e.from)) return tl(`${person(e.from.slice(7))} paid you back`, `${person(e.from.slice(7))} คืนเงิน`);
  if (C.isPerson(e.to)) return tl(`Paid ${person(e.to.slice(7))}`, `โอนให้${person(e.to.slice(7))}`);
  return `${acct(e.from)} → ${acct(e.to)}`;
}
const noteOf = e => e.note === 'cycle close' ? tl('cycle close', 'ปิดรอบ') : e.note; // the app's own cycle-close note follows the language
const labelN = e => e.type === 'transfer' && e.note ? `${label(e)} · ${noteOf(e)}` : label(e); // a transfer's note shows on its row
// signed effect on "your money" for list display
function shown(e) {
  if (e.type === 'expense') return { s: -C.myShare(e), cls: '' };
  if (e.type === 'income') return { s: e.amount, cls: 'pos' };
  // colours: + green = better off from outside (pay, paybacks, card cash back) · ⇄ grey = your own money moved · − ink = spent
  if (e.type === 'credit') return { s: e.amount, cls: 'pos' }; // card debt dropped with none of your money
  if (C.isPerson(e.from)) return { s: e.amount, cls: 'pos' }; // paid back, to a bank or onto a card
  return { s: e.amount, cls: 'move' };
}
const money = (e) => { const v = shown(e); if (e.type === 'expense' && e.shares && e.shares.length) return `<span class="num amtcol">−${fm(e.amount)}<small class="myshare">${C.myShare(e) ? `${tl('mine', 'ส่วนฉัน')} ${fm(C.myShare(e))}` : tl('all for them', 'ออกให้ทั้งหมด')}</small></span>`; return v.cls === 'move' ? `<span class="num mv">⇄ ${fm(v.s)}</span>` : `<span class="num ${v.cls}">${v.s > 0 ? '+' : '−'}${fm(Math.abs(v.s))}</span>`; };
// order inside one day: the owner's own order (ord) if set, else the order recorded. Display only: money rules never look at it
const ordK = e => e.ord != null ? e.ord : e.id;
const sorted = () => [...ST.entries].sort((a, b) => b.date.localeCompare(a.date) || ordK(b) - ordK(a));

// ---------- commit with undo ----------
// core messages are English; show them in the app language, with account names instead of keys
const nm = k => (/^(acct:|card:|pot:|person:)/.test(k) || ['SCB', 'KPLUS', 'CASH', 'DIME', 'CARD'].includes(k) ? acct(k) : k);
const MSG_TH = [
  [/^More than the cash in this account \((.+)\)$/, (_, x) => `เกินเงินสดในบัญชีนี้ (มี ${x})`], [/^Choose the investment account$/, () => 'เลือกบัญชีลงทุน'], [/^Enter what you bought$/, () => 'ใส่ชื่อหุ้นหรือกองทุน'],
  [/^Unknown entry type$/, () => 'ประเภทรายการไม่ถูกต้อง'], [/^Enter a real date$/, () => 'ใส่วันที่ให้ถูกต้อง'],
  [/^Amount must be more than 0$/, () => 'ยอดต้องมากกว่า 0'], [/^Amount is larger than 1,000,000 baht/, () => 'ยอดเกิน 1,000,000 บาท ตรวจว่าใส่ 0 เกินหรือเปล่า'],
  [/^This date is in the future$/, () => 'วันที่นี้ยังมาไม่ถึง'], [/^Choose what you paid with$/, () => 'เลือกว่าจ่ายด้วยอะไร'],
  [/^Choose a category$/, () => 'เลือกหมวด'], [/^A friend share has no name$/, () => 'มีส่วนของเพื่อนที่ยังไม่มีชื่อ'],
  [/^(.+) is listed twice$/, (m, a) => `${a} ซ้ำกัน 2 ครั้ง`], [/^(.+)'s share must be more than 0$/, (m, a) => `ส่วนของ ${a} ต้องมากกว่า 0`],
  [/^(.+) cannot both pay and owe on one entry$/, (m, a) => `${a} เป็นคนจ่ายและคนค้างในรายการเดียวกันไม่ได้`],
  [/^Friends' shares \((.+)\) are more than the bill \((.+)\)$/, (m, a, b) => `ส่วนของเพื่อน (${a}) มากกว่ายอดบิล (${b})`],
  [/^Choose where the money went$/, () => 'เลือกว่าเงินเข้าที่ไหน'], [/^Choose the card$/, () => 'เลือกบัตร'], [/^Choose where the money came from$/, () => 'เลือกว่าเงินออกจากที่ไหน'],
  [/^From and to are the same$/, () => 'ต้นทางกับปลายทางเป็นที่เดียวกัน'],
  [/^That is more than you owe on the card \((.+)\)$/, (m, a) => `มากกว่ายอดที่ค้างบัตรอยู่ (${a})`],
  [/^(.+) only owes you (.+)$/, (m, a, b) => `${a} ค้างคุณแค่ ${b}`],
  [/^You don't owe (.+) anything, so this is a loan: they will owe you$/, (m, a) => `คุณไม่ได้ค้าง ${a} อยู่ ยอดนี้จะนับเป็นเงินให้ยืม ${a} จะค้างคุณ`],
  [/^You only owe (.+?) (\S+); the rest becomes money they owe you$/, (m, a, b) => `คุณค้าง ${a} แค่ ${b} ส่วนที่เกินจะกลายเป็นเงินที่เขาค้างคุณ`],
  [/^Not enough in this pocket\. It would be (.+) short\.$/, (m, a) => `เงินในกองไม่พอ ขาดอยู่ ${a}`],
  [/^(\S+) would go below zero by (.+)\. Did you forget to record income or a transfer\?$/, (m, a, b) => `${nm(a)} จะติดลบ ${b} ลืมจดเงินเข้าหรือการโอนหรือเปล่า? ถ้ายอดในบัญชีจริงมีพอ อาจเป็นเพราะยอดตอนเริ่มใช้ไม่ตรง แก้ได้ที่ ตั้งค่า → ยอดตอนเริ่มใช้`],
];
MSG_TH.unshift([/^This date is in an earlier cycle \((\d{4}-\d{2}-\d{2}) to (\d{4}-\d{2}-\d{2})\)\. It changes that cycle's totals\.$/, (m, a, b) => `วันที่นี้อยู่ในรอบก่อน (${dl(a)} – ${dl(b)}) ยอดของรอบนั้นจะเปลี่ยน ใช่วันนี้แน่ไหม?`]);
MSG_TH.unshift([/^Salary (.+) is already recorded this cycle \((\d{4}-\d{2}-\d{2})\)\. Record it again\?$/, (m, a, d) => `รอบนี้จดเงินเดือนแล้ว ${a} (${dl(d)}) ถ้าเป็นโบนัสหรือรายได้อื่น เปลี่ยนเป็นหมวดอื่นได้ จดเงินเดือนซ้ำไหม?`]);
const MSG_EN = [[/^(\S+) would go below zero by (.+)\. (.*)$/, (m, a, b, c) => `${nm(a)} would go below zero by ${b}. ${c}`]];
function tr(m) { for (const [re, f] of (L === 'th' ? MSG_TH : MSG_EN)) { const x = String(m).match(re); if (x) return f(...x); } return m; }
let undoStack = null;
function commit(entry, { editingId = null, quiet = false, msg } = {}) {
  if (editingId) {
    const i = ST.entries.findIndex(x => x.id === editingId); const old = ST.entries[i];
    ST.entries[i] = { ...entry, id: editingId, ...(old.ord != null && old.date === entry.date ? { ord: old.ord } : {}) }; undoStack = () => { ST.entries[i] = old; };
  } else {
    const e = { ...entry, id: ST.nextId++ }; ST.entries.push(e); undoStack = () => { ST.entries = ST.entries.filter(x => x.id !== e.id); };
  }
  persist(); if (!quiet) toast(msg || (editingId ? tl('Entry updated', 'แก้ไขแล้ว') : tl('Saved', 'บันทึกแล้ว')), true);
}
function removeEntry(id) {
  const i = ST.entries.findIndex(x => x.id === id); const old = ST.entries[i];
  // keep friends' repayment history coherent: block deleting a bill whose shares were already repaid past what remains
  ST.entries.splice(i, 1);
  undoStack = () => { ST.entries.splice(i, 0, old); };
  persist(); { const w = old.type === 'transfer' ? `${nm(old.from)} → ${nm(old.to)}` : old.cat ? cn(old.cat) : label(old); toast(tl(`Deleted · ${w} ฿${fm(old.amount)}`, `ลบแล้ว · ${w} ฿${fm(old.amount)}`), true); }
}
// try an entry; returns true when saved
function attempt(entry, opts = {}) {
  const v = C.validate(ST, entry, { editingId: opts.editingId || null });
  if (!v.ok) { toast(tr(v.errors[0].msg)); return false; }
  commit(entry, opts); return true;
}

// ---------- HOME ----------
const cardOwed = k => C.statements(ST, ST.today, k).reduce((s, x) => s + x.remaining, 0);
// the one number Home shows: this cycle's own money (in − out) or what the accounts can pay, whichever is less
function mainLeft(st) { const s = C.safeToSpend(st, ST.today).safe; if (!st.setupDone) return s; return Math.min(s, C.cycleStatus(st, ST.today).overview.left); }
function home() {
  const r = C.safeToSpend(ST, ST.today), cyc = r.cycle;
  $('sampleNote').hidden = !ST.sample;
  $('cycleLbl').textContent = `${tl('Cycle', 'รอบ')} ${dl(cyc.start)} – ${dly(cyc.end)}`;
  // one main number: this cycle's own money (in − out) or what the accounts can really pay, whichever is less
  const csH = C.cycleStatus(ST, ST.today), ovH = csH.overview, cl = ST.setupDone ? ovH.left : r.safe, byCycle = cl < r.safe, m = byCycle ? cl : r.safe, closedH = ST.setupDone && ovH.swept > 0 && ovH.left === 0; // after the cycle-close sweep the cycle ends at 0
  HERO_M = m;
  $('avail').textContent = fm(Math.abs(m)); $('avail').previousElementSibling.textContent = m < 0 ? '−฿' : '฿';
  $('avail').closest('.big').classList.toggle('neg', m < 0);
  { const lb = $('heroLbl'), over = byCycle && cl < 0;
    lb.dataset.en = over ? 'Over this cycle' : 'Left to spend this cycle'; lb.dataset.th = over ? 'รอบนี้ใช้เกินแล้ว' : 'รอบนี้ใช้ได้อีก'; lb.textContent = tl(lb.dataset.en, lb.dataset.th);
    const bd = $('heroBind'); bd.hidden = !ST.setupDone; bd.classList.toggle('done', closedH);
    bd.textContent = closedH ? tl(`Cycle closed · all moved to pockets · new cycle ${dl(C.addDays(cyc.end, 1))}`, `ปิดรอบแล้ว · เก็บเข้ากองครบ เริ่มรอบใหม่ ${dl(C.addDays(cyc.end, 1))}`) : over ? tl('Spent more than this cycle brought in', 'ใช้มากกว่าเงินที่ได้รับรอบนี้')
      : byCycle ? tl(`Limited by this cycle's money · in ${fm0(ovH.inTotal)} − out ${fm0(ovH.outTotal)}`, `ติดที่เงินของรอบนี้ · รับ ${fm0(ovH.inTotal)} − จ่ายแล้ว ${fm0(ovH.outTotal)}`)
      : tl(`Limited by money in accounts · this cycle still has ฿${fm0(cl)}`, `ติดที่เงินในบัญชี · เงินรอบนี้ยังเหลือ ฿${fm0(cl)}`);
    const pb = $('heroPull'); pb.hidden = !over;
    pb.onclick = () => { F = { ...blankForm(), type: 'transfer', tFrom: 'pot:cashflow', tTo: ST.spendTo, amount: (-cl / 100).toFixed(2) }; go('add'); }; }
  $('perDayLbl').textContent = r.daysLeft ? tl(`${r.daysLeft} days left in this cycle`, `อีก ${r.daysLeft} วันจบรอบ`) : tl('New cycle tomorrow', 'พรุ่งนี้เริ่มรอบใหม่');
  { const neg = liveAccts().filter(k => (r.balances[k] || 0) < 0);
    $('heroWhy').hidden = r.safe >= 0 || byCycle; $('why').hidden = false;
    if (r.safe < 0) {
      const parts = [r.cardBilled + r.cardOpen ? tl(`cards ฿${fm0(r.cardBilled + r.cardOpen)}`, `ค้างบัตร ฿${fm0(r.cardBilled + r.cardOpen)}`) : '', r.reserved ? tl(`bills set aside ฿${fm0(r.reserved)}`, `กันไว้จ่ายบิล ฿${fm0(r.reserved)}`) : '', r.iOwe ? tl(`you owe ฿${fm0(r.iOwe)}`, `ค้างคนอื่น ฿${fm0(r.iOwe)}`) : ''].filter(Boolean).join(' · ');
      $('heroWhy').innerHTML = neg.length
        ? `<span>${esc(tl(`${acct(neg[0])} is −฿${fm0(-r.balances[neg[0]])}, which cannot be right`, `${acct(neg[0])} ติดลบ ฿${fm0(-r.balances[neg[0]])} ซึ่งเป็นไปไม่ได้`) + (parts ? ' · ' + tl('also ', 'และหัก ') + parts : '') + tl(' · see To do', ' · ดูในต้องจัดการ'))}</span>`
        : `<span>${esc(tl(`Money in accounts ฿${fm0(r.liquid)} is less than ${parts}`, `เงินในบัญชี ฿${fm0(r.liquid)} น้อยกว่า ${parts}`))}</span>`;
    } }
  // payday, salary not recorded yet: the new cycle's bills are set aside but the money for them is not in, so say that instead of "short"
  const waitPay = (() => { const p = planPay(); return p <= ST.today && p >= cyc.start && !salaryIn(p) && !ST.entries.some(e => e.type === 'income' && e.cat === 'salary' && e.date >= cyc.start && e.date <= ST.today); })();
  if (r.safe < 0 && waitPay) {
    $('perDay').innerHTML = `<b>${tl('Waiting for salary', 'รอเงินเดือนเข้า')}</b>`;
    $('heroWhy').innerHTML = `<span>${esc(tl(`This cycle's salary ฿${fm0(ST.salary || 0)} is not recorded yet. When it arrives, record it with + and this turns positive.`, `ยังไม่ได้จดเงินเดือนรอบนี้ ฿${fm0(ST.salary || 0)} พอเงินเข้า จดด้วยปุ่ม + ตัวเลขจะกลับเป็นบวก`))}</span>`;
  } else if (closedH)
    $('perDay').innerHTML = r.safe > 0 ? tl(`Accounts still hold <b class="num">฿${fm0(r.safe)}</b>`, `เงินในบัญชียังมี <b class="num">฿${fm0(r.safe)}</b>`) : '';
  else if (byCycle && m < 0)
    $('perDay').innerHTML = r.safe >= 0 ? tl(`Accounts can still pay <b class="num">฿${fm0(r.safe)}</b>`, `เงินในบัญชียังพอ ใช้ได้อีก <b class="num">฿${fm0(r.safe)}</b>`) : `<b style="color:#ff9b85">${tl('Short this cycle', 'รอบนี้เงินไม่พอ')}</b>`;
  else
  $('perDay').innerHTML = r.safe < 0 ? `<b style="color:#ff9b85">${r.safe + r.reserved >= 0 ? tl('Bills set aside are more than you have', 'บิลที่กันไว้มากกว่าเงินที่มี') : tl('Short this cycle', 'รอบนี้เงินไม่พอ')}</b>` : tl(`<span class="num">฿${fm0(Math.max(0, r.perDay))}</span> a day`, `วันละ <span class="num">฿${fm0(Math.max(0, r.perDay))}</span>`);
  { const spentToday = ST.entries.filter(e => e.type === 'expense' && e.date === ST.today && !C.isPot(e.from) && !e.bill).reduce((t, e) => t + C.myShare(e), 0);
    let el = $('todaySpent'); if (!el) { el = document.createElement('div'); el.id = 'todaySpent'; el.className = 'rrow'; $('perDay').parentNode.after(el); }
    // the day's allowance is set at the start of the day (today's spending added back), so spending is taken off it once, not twice
    const day0 = r.daysLeft ? Math.max(0, Math.floor((m + spentToday) / r.daysLeft)) : Math.max(0, m), left = day0 - spentToday;
    { const n = m >= 0 && !closedH && $('perDay').querySelector('.num'); if (n) n.textContent = `฿${fm0(day0)}`; }
    el.innerHTML = m >= 0 ? `<span>${tl('Spent today', 'วันนี้ใช้ไป')} <b class="num">฿${fm0(spentToday)}</b></span><span>${left >= 0 ? tl('left today', 'เหลือของวันนี้') + ` <b class="num">฿${fm0(left)}</b>` : tl('over today by', 'เกินของวันนี้') + ` <b class="num">฿${fm0(-left)}</b>`}</span>` : '';
    el.hidden = m < 0 || closedH; }
  { // payday before the salary is recorded: say "waiting", not a red minus; afterwards always show how the main number is made
    const wait = ST.setupDone && waitPay, sal = C.planFor(ST, cyc.start).salary, sb = $('heroSal'), hc = $('heroCalc');
    sb.hidden = !wait;
    if (wait) {
      const lb = $('heroLbl'); lb.dataset.en = 'Payday · salary not recorded yet'; lb.dataset.th = 'วันเงินเดือนเข้า · ยังไม่ได้จด'; lb.textContent = tl(lb.dataset.en, lb.dataset.th);
      $('avail').previousElementSibling.textContent = tl('Waiting ฿', 'รอ ฿'); $('avail').textContent = fm(sal); $('avail').closest('.big').classList.remove('neg');
      $('heroBind').hidden = true; $('heroPull').hidden = true; $('perDay').innerHTML = ''; $('todaySpent').hidden = true;
      $('heroWhy').hidden = false; $('heroWhy').innerHTML = `<span>${esc(tl(`Once recorded, this cycle can spend ฿${fm(ovH.left)} (budgets included)`, `จดแล้ว รอบนี้จะใช้ได้ ฿${fm(ovH.left)} (รวมงบหมวด)`))}</span>`;
      sb.textContent = tl(`Record salary ฿${fm(sal)}`, `จดเงินเดือน ฿${fm(sal)}`);
      sb.onclick = () => { F = { ...blankForm(), type: 'income', incCat: 'salary', to: ST.salaryTo, amount: (sal / 100).toFixed(2), picked: true }; go('add'); };
    }
    const showC = ST.setupDone && !wait && !closedH; hc.hidden = !showC; hc.classList.toggle('shut', !CALC_OPEN);
    { const cb = $('calcBtn'), wb = $('whyBtn'), wy = $('why'); cb.hidden = !showC;
      cb.textContent = tl('How it adds up', 'คิดจากอะไร') + (CALC_OPEN ? ' ▴' : ' ▾'); cb.setAttribute('aria-expanded', String(CALC_OPEN));
      cb.onclick = () => { CALC_OPEN = !CALC_OPEN; render(); };
      wb.hidden = wy.hidden; wb.textContent = tl('Money in accounts', 'เงินในบัญชี') + (wy.open ? ' ▴' : ' ›'); wb.setAttribute('aria-expanded', String(wy.open));
      wb.onclick = () => { wy.open = !wy.open; wb.textContent = tl('Money in accounts', 'เงินในบัญชี') + (wy.open ? ' ▴' : ' ›'); wb.setAttribute('aria-expanded', String(wy.open)); };
      $('hLinks').hidden = cb.hidden && wb.hidden; }
    if (showC) {
      if (byCycle && cl >= 0) $('heroBind').hidden = true; // the lines below say it
      const inn = ovH.salary + ovH.extra + ovH.drew, row = (k, v, cls = '') => `<div class="${cls}"><span>${k}</span><span class="num">${v}</span></div>`;
      hc.innerHTML = row(ovH.extra || ovH.drew ? tl('In (salary + other)', 'รับ (เงินเดือน + อื่นๆ)') : tl('In (salary)', 'รับ (เงินเดือน)'), fm(inn))
        + (ovH.bills ? row(tl('− planned bills', '− บิลตามแผน'), fm(ovH.bills)) : '') + (ovH.pots ? row(tl('− to pockets', '− เข้ากอง'), fm(ovH.pots)) : '')
        + (ovH.invest ? row(tl('− invested', '− ลงทุน'), fm(ovH.invest)) : '') + row(tl('− paid so far', '− จ่ายไปแล้ว'), fm(ovH.spend))
        + row(tl('= this cycle can still spend', '= รอบนี้ใช้ได้อีก'), (cl < 0 ? '−' : '') + fm(Math.abs(cl)), 't')
        + (m !== cl ? `<p>${tl(`The number above is lower: money in accounts can pay ฿${fm(r.safe)}`, `เลขด้านบนน้อยกว่า เพราะเงินในบัญชีจ่ายได้แค่ ฿${fm(r.safe)}`)}</p>` : '');
    }
  }
  // how far through the cycle we are
  const span = C.daysBetween(cyc.start, cyc.end) + 1, gone = C.daysBetween(cyc.start, ST.today) + 1;

  // breakdown (folded inside the card)
  const b = r.balances, allSt = C.cardList(ST).flatMap(k => C.statements(ST, ST.today, k));
  const row = (k, v, cls = '', sub = '') => `<div class="ln"><span class="k">${k}${sub ? `<small>${sub}</small>` : ''}</span><span class="num ${cls}">${v}</span></div>`;
  const openSt = allSt.filter(s => !s.closed && s.remaining > 0).sort((a, z) => a.close.localeCompare(z.close));
  const accts = [...new Set([ST.spendTo, ...liveAccts(), ...Object.keys(b).filter(C.isLiquid)])].filter(k => !C.isInvest(ST, k)).filter(k => k === ST.spendTo || b[k]);
  const billsLeft = r.bills.filter(x => x.reserve > 0);
  const swH = C.sweep(ST, ST.today);
  const potRows = (ovH.potsExtra > 0 ? row(tl('Moved to pockets by hand (outside the plan)', 'ย้ายเข้ากองเอง (นอกแผน)'), '−' + fm(ovH.potsExtra)) + row(tl('Planned pocket top-ups', 'เข้ากองตามแผน'), '−' + fm(ovH.potsPlanned)) : '')
    + (ovH.swept > 0 ? row(tl('Moved to pockets at cycle close', 'เก็บเข้ากองตอนปิดรอบ'), fm(ovH.swept)) + row('· ' + tl("what this cycle had left", 'เงินที่เหลือของรอบนี้'), fm(ovH.swept - ovH.sweptOld))
      + (ovH.sweptOld > 0 ? row('· ' + tl('older money (not overspending)', 'เงินเก่า (ไม่ใช่ใช้เกินงบ)'), fm(ovH.sweptOld)) : '') : '');
  $('calc').innerHTML = potRows +
    `<div class="ln"><span class="k">${tl('Can my accounts pay until the cycle ends?', 'เงินในบัญชีพอจ่ายถึงจบรอบไหม')}<small>${tl('includes older money · not this cycle\'s budget', 'มีเงินเก่าปน ไม่ใช่งบรอบนี้')}</small></span><span class="num">${r.safe < 0 ? '−' : ''}${fm(Math.abs(r.safe))}</span></div>`
    + `<div class="ln"><span class="k">${tl('To put in pockets when the cycle ends', 'จบรอบต้องเก็บเข้ากองเท่าไร')}<small>${esc(acct(swH.from))} ${fm(r.balances[swH.from] || 0)}${r.balances[swH.from] - swH.amount > 0 ? ` − ${tl('kept back', 'กันไว้')} ${fm(r.balances[swH.from] - swH.amount)}` : ''}</small></span><span class="num">${fm(swH.amount)}</span></div>`
    + `<p class="calch">${tl('How the accounts number is worked out', 'เงินในบัญชีคิดยังไง')}</p>` +
    accts.map(k => row(esc(acct(k)), fm(b[k] || 0))).join('') +
    (r.cardBilled ? row(tl('Card bills, closed', 'บิลบัตรที่สรุปยอดแล้ว'), '−' + fm(r.cardBilled), 'neg') : '') +
    (r.cardOpen ? row(tl('Cards, not billed yet', 'บัตร ยังไม่สรุปยอด'), '−' + fm(r.cardOpen), 'neg', openSt.map(s => tl(`${esc(acct(s.card))} closes ${dl(s.close)}, due ${dl(s.due)}`, `${esc(acct(s.card))} สรุปยอด ${dl(s.close)} จ่าย ${dl(s.due)}`)).join(' · ')) : '') +
    (r.reserved ? row(tl('Set aside for monthly bills', 'กันไว้จ่ายรายจ่ายประจำ'), '−' + fm(r.reserved), 'neg', billsLeft.map(x => `${esc(billName(x))} ${fm0(x.reserve)}`).join(' · ')) : '') +
    (r.iOwe ? row(tl('You owe', 'ค้างจ่าย'), '−' + fm(r.iOwe), 'neg', Object.entries(r.people).filter(([, v]) => v < 0).map(([k, v]) => `${esc(person(k))} ${fm0(-v)}`).join(' · ')) : '') +
    (() => { const pb = C.potBack(ST, ST.today), t = Object.values(pb).reduce((a, v) => a + v, 0); return t ? row(tl('Card spends a pocket pays back', 'บัตรที่กองจะโอนคืน'), '+' + fm(t), '', Object.entries(pb).map(([k, v]) => `${esc(pn(potOf(k) || { n: k }))} ${fm0(v)}`).join(' · ')) : ''; })() +
    `<div class="ln sum"><span class="k">${tl('Safe to spend', 'ใช้ได้จริง')}</span><span class="num">${fm(r.safe)}</span></div>`;

  // category bars from the cycle plan
  const cs = C.cycleStatus(ST, ST.today);
  overviewCard(cs);
  homeCats(cs);
  endCard();

  // to do: everything that needs a tap, most urgent first
  const T = [];
  if (cs.belowFloor) T.push({ id: 'cfloor', cls: 'red', ico: 'i-route', t: tl(`Cash flow is below ฿${fm0(ST.cfFloor)}`, `Cash flow ต่ำกว่า ฿${fm0(ST.cfFloor)}`),
    sub: tl(`Now ฿${fm(cs.cashflow)}`, `ตอนนี้มี ฿${fm(cs.cashflow)}`), btn: tl('View', 'ดู'), fn: () => go('wallet') });
  Object.entries(cs.overStreak).filter(([, n]) => n >= 3).forEach(([id, n]) => T.push({ id: 'streak', cls: 'grey', ico: 'i-split',
    t: tl(`${cn(id)} went over budget ${n} cycles in a row`, `หมวด ${cn(id)} เกินงบ ${n} รอบติด`), sub: tl('Try changing its starting budget', 'ลองปรับค่าตั้งต้นไหม'), btn: tl('Open plan', 'เปิดแผน'), fn: () => go('plan') }));
  allSt.filter(s => s.closed && s.remaining > 0).sort((a, z) => a.due.localeCompare(z.due)).forEach(s => {
    const over = s.status === 'overdue', src = cardFrom(s.card), left = C.daysBetween(ST.today, s.due);
    T.push({ id: 'due', cls: over || left <= 3 ? 'red' : '', ico: 'i-card',
      t: over ? tl(`${acct(s.card)} bill is overdue`, `บิลบัตร ${acct(s.card)} เลยกำหนดแล้ว`) : tl(`${acct(s.card)} bill due ${dl(s.due)}`, `บิลบัตร ${acct(s.card)} ครบกำหนด ${dl(s.due)}`) + (over ? '' : tl(` (${left} days)`, ` (อีก ${left} วัน)`)),
      sub: tl(`฿${fm(s.remaining)} · pay from ${acct(src)}`, `฿${fm(s.remaining)} · จ่ายจาก ${acct(src)}`), btn: tl('Pay card bill', 'จ่ายบิลบัตร'),
      fn: () => { F = { ...blankForm(), type: 'transfer', tFrom: src, tTo: s.card, amount: (s.remaining / 100).toFixed(2) }; go('add'); } }); // opens + prefilled; nothing is recorded until Save
  });
  r.bills.filter(x => x.left > 0).forEach(x => { const due = billDue(x), soon = due && ST.today < due;
    if (due && C.daysBetween(ST.today, due) > 2) return; // a bill with a debit day is quiet until 2 days before
    T.push({ id: 'bill', ico: 'i-bolt',
    t: due ? (soon ? tl(`${dl(due)}: ${acct(x.from)} takes ${billName(x)} ฿${fm0(x.left)} · have the money ready`, `${dl(due)} ${acct(x.from)} ตัด ${billName(x)} ฿${fm0(x.left)} · เตรียมเงินไว้`)
        : tl(`${acct(x.from)} took ${billName(x)} ฿${fm0(x.left)}? Record it`, `${acct(x.from)} ตัด ${billName(x)} ฿${fm0(x.left)} แล้วไหม?`))
      : tl(`${billName(x)} not paid yet this cycle`, `${billName(x)} ยังไม่จ่ายรอบนี้`) + (x.paidUntil ? tl(` (paid ahead ran out ${ymL(x.paidUntil)})`, ` (จ่ายล่วงหน้าหมดแล้ว ${ymL(x.paidUntil)})`) : ''),
    sub: x.reserve ? tl(`฿${fm(x.left)} set aside`, `กันเงินไว้แล้ว ฿${fm(x.left)}`) : tl(`฿${fm(x.left)} from its pocket`, `฿${fm(x.left)} จ่ายจากกอง`), btn: tl('Paid now', 'จ่ายแล้ว · หักเงิน'),
    fn: () => payBill(x),
    btn2: tl('Paid before the app', 'จ่ายก่อนใช้แอป'),
    fn2: () => attempt({ type: 'expense', date: ST.today, amount: x.left, from: x.from, cat: x.cat, bill: x.id, off: true },
      { msg: tl(`${billName(x)} marked paid. No money moved. Undo in History.`, `${billName(x)} จ่ายแล้ว ไม่หักเงินในบัญชี ยกเลิกได้ในประวัติ`) }) && home() }); });
  // card spends a pocket paid for: move that money back from MAKE before the card is paid
  Object.entries(C.potBack(ST, ST.today)).forEach(([id, amt]) => { const p = potOf(id), ch = ST.entries.filter(e => e.type === 'expense' && e.potPay === id && C.isCard(e.from)).sort((a, z) => z.date.localeCompare(a.date));
    const card = ch[0] && ch[0].from, payer = (card && cardFrom(card)) || ST.spendTo, due = card ? C.cardStatementOf(ST, card, ch[0].date).due : '';
    T.unshift({ id: 'back', ico: 'i-pig', t: tl(`Move back ฿${fm0(amt)} from MAKE → ${acct(payer)} (${p ? pn(p) : id})`, `โอนคืน ฿${fm0(amt)} จาก MAKE → ${acct(payer)} (${p ? pn(p) : id})`),
      sub: due ? tl(`The card was used for it · before paying the card on ${dl(due)}`, `ใช้บัตรจ่ายไปแล้ว · โอนก่อนจ่ายบัตร ${dl(due)}`) : '', btn: tl('Record', 'จด'),
      fn: () => { F = { ...blankForm(), type: 'transfer', tFrom: 'pot:' + id, tTo: payer, amount: (amt / 100).toFixed(2), payBack: true }; go('add'); } }); });
  liveAccts().filter(k => (b[k] || 0) < 0).forEach(k => T.unshift({ id: 'neg', cls: 'danger', ico: 'i-bell',
    t: tl(`${acct(k)} is −฿${fm(-b[k])}: the app no longer matches your bank`, `${acct(k)} ติดลบ −฿${fm(-b[k])} · ตัวเลขในแอปไม่ตรงกับธนาคาร`),
    sub: tl('A starting balance is off, or an income/transfer is missing', 'ยอดตอนเริ่มใช้ไม่ตรง หรือลืมจดเงินเข้า/การโอน'), btn: tl('Fix', 'แก้ยอด'),
    fn: () => { go('set'); openFold('Starting balances'); } }));
  Object.entries(r.people).filter(([k, v]) => v > 0 && isRefund(k)).forEach(([k, v]) => T.push({ id: 'ppl', cls: 'green', ico: 'i-in', t: tl(`Waiting for a refund ฿${fm(v)} into ${acct(refundTarget(k))}`, `รอคืน ฿${fm(v)} เข้า ${acct(refundTarget(k))}`), sub: person(k), btn: tl('Came back', 'คืนแล้ว'), fn: () => { F = refundPrefill(k, v); go('add'); } }));
  const owe = Object.entries(r.people).filter(([k, v]) => v > 0 && !isRefund(k));
  if (owe.length > 1) T.push({ id: 'ppl', cls: 'green', ico: 'i-user', t: tl(`${owe.length} friends owe you ฿${fm(owe.reduce((t, [, v]) => t + v, 0))}`, `เพื่อนค้างคืน ${owe.length} คน รวม ฿${fm(owe.reduce((t, [, v]) => t + v, 0))}`),
    sub: owe.map(([k, v]) => `${person(k)} ${fm0(v)}`).join(' · '), btn: tl('View', 'ดู'), fn: () => { go('wallet'); setTimeout(() => $('pplSec').scrollIntoView({ block: 'start' }), 50); } });
  Object.entries(r.people).filter(([k, v]) => !isRefund(k) && (v < 0 || (v > 0 && owe.length === 1))).sort((a, z) => z[1] - a[1]).forEach(([k, v]) => T.push({ id: 'ppl', cls: v > 0 ? 'green' : '', ico: 'i-user',
    t: v > 0 ? tl(`${person(k)} owes you ฿${fm(v)}`, `${person(k)} ค้างคุณ ฿${fm(v)}`) : tl(`You owe ${person(k)} ฿${fm(-v)}`, `คุณค้าง${person(k)} ฿${fm(-v)}`),
    sub: v > 0 ? tl('Tap Got it, then change the amount if they paid part', 'กด ได้รับเงิน แล้วแก้ยอดได้ถ้าคืนไม่ครบ') : tl('Tap Paid, then change the amount if you paid part', 'กด จ่ายแล้ว แล้วแก้ยอดได้ถ้าจ่ายไม่ครบ'), btn: v > 0 ? tl('Received', 'ได้รับเงิน') : tl('Paid', 'จ่ายแล้ว'),
    fn: () => { const amount = (Math.abs(v) / 100).toFixed(2); F = v > 0 ? { ...blankForm(), type: 'income', incCat: '__repay', repay: k, amount } : { ...blankForm(), type: 'transfer', tFrom: ST.spendTo, tTo: 'person:' + k, amount }; go('add'); } }));
  { const pay = planPay(), salDone = salaryIn(pay);
    if ((r.daysLeft <= 2 || pay <= ST.today) && !salDone) T.unshift({ id: 'plan', ico: 'i-split', t: pay <= ST.today ? tl(`Payday ${dl(pay)}: see what to move`, `วันเงินเดือนเข้า ${dl(pay)} · ดูสิ่งที่ต้องโอน`) : tl(`New cycle ${dl(pay)}: see what to move when salary arrives`, `รอบใหม่เริ่ม ${dl(pay)} · เงินเดือนเข้าแล้วดูสิ่งที่ต้องโอน`),
      sub: tl(`฿${fm(ST.salary)} into ${acct(ST.salaryTo)}`, `฿${fm(ST.salary)} เข้า ${acct(ST.salaryTo)}`), btn: tl('Open', 'เปิด'), fn: () => go('plan') }); }
  { const pay = planPay(), left = salaryIn(pay) ? planLeft(pay) : [];
    if (left.length) T.unshift({ id: 'make', ico: 'i-pig', t: tl(`Salary is in · ${left.length} more to move`, `เงินเดือนเข้าแล้ว · ยังต้องโอนอีก ${left.length} รายการ`),
      sub: left.join(' · '), btn: tl('Open', 'เปิด'), fn: () => go('plan') }); }
  { const pv = openPrevCycle(); if (pv) T.unshift({ id: 'close', ico: 'i-split', t: tl(`Cycle ${dl(pv.start)} – ${dl(pv.end)} not closed yet`, `ยังไม่ได้ปิดรอบ ${dl(pv.start)} – ${dl(pv.end)}`),
      sub: tl('Move what was left, or skip', 'โอนเงินที่เหลือ หรือกดข้าม'), btn: tl('Close', 'ปิดรอบ'), fn: () => { END_OPEN = true; home(); $('endCard').scrollIntoView({ behavior: 'smooth', block: 'center' }); } }); }
  { const bal = C.balances(ST), mo = ST.today.slice(0, 7), nx = C.addMonths(mo, 1);
    ST.pots.filter(p => !p.arch && p.goal && p.by).forEach(p => { let by = p.by; if (p.repeat) while (by < mo) by = C.addMonths(by, 12);
      const have = bal['pot:' + p.id] || 0, paid = ST.entries.some(e => e.type === 'expense' && e.from === 'pot:' + p.id && e.date.slice(0, 7) >= C.addMonths(by, -1) && e.date.slice(0, 7) <= by);
      if ((by === mo || by === nx) && have > 0 && !paid) T.push({ id: 'potdue', ico: 'i-pig', t: tl(`${pn(p)} is due ${ymL(by)}`, `${pn(p)} ถึงกำหนดจ่าย ${ymL(by)}`),
        sub: tl(`฿${fm(have)} in the pocket · pay it from there`, `ในกองมี ฿${fm(have)} · จ่ายจากกองนี้`), btn: tl('Pay', 'จด'), fn: () => { F = { ...blankForm(), type: 'expense', from: 'POT', pot: p.id, amount: (Math.min(have, p.goal) / 100).toFixed(2) }; go('add'); } }); }); }
  // two days before the cycle closes: back up so the cycle can be checked as a statement
  const ce = C.cycleOf(ST.today, ST.payday), toEnd = C.daysBetween(ST.today, ce.end), nearEnd = !ST.sample && toEnd <= 2 && !(ST.lastBackup && ST.lastBackup >= C.addDays(ce.end, -2));
  if (nearEnd) T.push({ id: 'backup', ico: 'i-bell', t: tl(`Cycle closes ${dl(ce.end)} · back up to check it`, `ใกล้ปิดรอบ ${dl(ce.end)} · สำรองข้อมูลส่งให้ตรวจ`),
    sub: ST.lastBackup ? tl(`Last backup ${dl(ST.lastBackup)}`, `สำรองล่าสุด ${dl(ST.lastBackup)}`) : tl('Never backed up', 'ยังไม่เคยสำรอง'), btn: tl('Back up now', 'สำรองตอนนี้'), fn: exportBackup });
  else if (!ST.sample && ST.entries.length >= 10 && (!ST.lastBackup || C.daysBetween(ST.lastBackup, ST.today) > 30))
    T.push({ id: 'backup', cls: 'grey', ico: 'i-bell', t: tl('Back up your data', 'ถึงเวลาสำรองข้อมูล'), sub: tl('It lives only on this phone', 'ข้อมูลอยู่ในเครื่องนี้เท่านั้น'), btn: tl('Back up', 'สำรอง'), fn: () => { go('set'); openFold('Backup'); } });
  T.sort((x, y) => (y.cls === 'danger') - (x.cls === 'danger')); // a balance that cannot be right always comes first
  $('todoN').textContent = T.length ? String(T.length) : '';
  const SHOW = TODO_ALL ? T.length : 2;
  $('todo').innerHTML = T.length ? T.map((x, i) => `<div class="todo ${x.cls || ''}" data-todo="${x.id}"${i >= SHOW ? ' hidden' : ''}><span class="ico"><svg class="i"><use href="#${x.ico}"/></svg></span><div class="txt"><span>${esc(x.t)}</span><small>${esc(x.sub)}</small></div>${x.btn2 ? `<div class="two"><button class="ghost" data-j="${i}">${esc(x.btn2)}</button><button data-i="${i}">${esc(x.btn)}</button></div>` : `<button data-i="${i}">${esc(x.btn)}</button>`}</div>`).join('')
    + (T.length > SHOW ? `<button type="button" class="btn link" id="todoMore">${tl(`Show ${T.length - SHOW} more`, `ดูอีก ${T.length - SHOW} เรื่อง`)}</button>` : '')
    : `<p class="none">${tl('Nothing to do. All caught up.', 'ไม่มีอะไรค้าง เรียบร้อยดี')}</p>`;
  if ($('todoMore')) $('todoMore').onclick = () => { TODO_ALL = true; home(); };
  $('todo').querySelectorAll('button[data-i]').forEach(btn => btn.onclick = () => T[+btn.dataset.i].fn());
  $('todo').querySelectorAll('button[data-j]').forEach(btn => btn.onclick = () => T[+btn.dataset.j].fn2());

  // wallet strip
  const strip = [...liveAccts().map(k => [(b[k] || 0) < 0 ? 'negk' : '', acct(k), (b[k] < 0 ? '−' : '') + fm(Math.abs(b[k] || 0))]), ...liveCards().map(k => ['cardk', acct(k), (cardOwed(k) ? '−' : '') + fm(cardOwed(k))]),
    ...ST.pots.filter(p => !p.arch).map(p => ['', pn(p), fm(b['pot:' + p.id] || 0)])];
  $('strip').innerHTML = strip.map(([c, n, v]) => `<button class="${c}"><small>${esc(n)}</small><b class="num">${v}</b></button>`).join('');
  $('strip').querySelectorAll('button').forEach(x => x.onclick = () => { if (!$('strip').dataset.dragged) go('wallet'); });
  // recent
  $('recent').innerHTML = sorted().filter(e => e.date <= ST.today).slice(0, 3).map(rowHTML).join('');
  bindRows($('recent'));
}
// end-of-cycle card: last 2 days of a cycle, or the first 5 days of the next, until the leftover is moved (or dismissed when there is none)
// a transfer you recorded yourself with + (no plan tag) counts as that plan step, so the plan never asks for it twice
// the date in this cycle the bank takes a bill with a debit day (day 31 becomes the month's last day)
function billDue(x) { if (!x.day) return ''; const c = cyc(ST.today);
  const on = ym => { const [y, m] = ym.split('-').map(Number), last = new Date(y, m, 0).getDate(); return `${ym}-${String(Math.min(x.day, last)).padStart(2, '0')}`; };
  let d = on(c.start.slice(0, 7)); if (d < c.start) d = on(C.addMonths(c.start.slice(0, 7), 1)); return d <= c.end ? d : ''; }
function payBill(x, back) { const amount = ((x.left || x.amount) / 100).toFixed(2);
  F = x.to ? { ...blankForm(), type: 'transfer', bill: x.id, tFrom: x.from, tTo: x.to, amount }
    : { ...blankForm(), type: 'expense', bill: x.id, cat: x.cat, amount, ...(C.isPot(x.from) ? { from: 'POT', pot: x.from.slice(4) } : { from: x.from }) };
  if (back) { F.back = back; F.fromPlan = true; } go('add'); }
// the salary-plan lines not fully recorded yet (after the salary itself is in)
function planLeft(pay) {
  const IN = ST.salaryTo, OUT = ST.spendTo, out = [], got = C.salaryProgress(ST, { pay, IN, OUT }), end = cyc(pay).end.slice(0, 7);
  if (IN !== OUT) { const keep = (ST.bills || []).filter(b => b.from === IN && !(b.paidUntil && end <= b.paidUntil) && !(b.until && end > b.until)).reduce((s, b) => s + b.amount, 0);
    const need = (got.salary.reduce((a, e) => a + e.amount, 0) || C.planFor(ST, pay).salary) - keep - got.move.reduce((a, e) => a + e.amount, 0); if (need > 0) out.push(`${acct(IN)} → ${acct(OUT)} ฿${fm0(need)}`); }
  const m = makeLeft(pay); if (m.n) out.push(`${acct(OUT)} → MAKE ฿${fm0(m.total)}`);
  return out;
}
// what is still to move into MAKE for this payday (same amounts as the salary plan)
function makeLeft(pay) {
  const got = C.salaryProgress(ST, { pay, IN: ST.salaryTo, OUT: ST.spendTo, pots: ST.pots.filter(p => !p.arch).map(p => p.id) });
  const mine = new Set(Object.values(got.pots).flat().map(e => e.id)), bal = C.balances({ ...ST, entries: ST.entries.filter(e => !mine.has(e.id)) });
  const PP = C.planFor(ST, pay).pots, list = ST.pots.filter(p => !p.arch).map(p => ({ p, amt: (PP[p.id] || 0) - (got.pots[p.id] || []).reduce((a, e) => a + e.amount, 0) })).filter(x => x.amt > 0);
  return { list, n: list.length, total: list.reduce((t, x) => t + x.amt, 0) };
}
// the cycle before this one, when it had entries and was never closed or skipped
function openPrevCycle() {
  if (!ST.setupDone) return null;
  const cy = cyc(ST.today), pv = cyc(C.addDays(cy.start, -1)), s = pv.start;
  if (ST.startDate && ST.startDate > pv.end) return null;
  if (!ST.entries.some(e => e.date >= pv.start && e.date <= pv.end)) return null;
  if (ST.entries.some(e => e.tag === `sweep:${s}` || (e.tag || '').startsWith(`sweep:${s}:`)) || (ST.sweptZero || []).includes(s)) return null;
  return pv;
}
function endCard() {
  const el = $('endCard'), cy = cyc(ST.today); el.hidden = true;
  let tgt = null;
  if (C.daysBetween(ST.today, cy.end) <= 0) tgt = { cycle: cy, asOf: ST.today }; // only on the last day, or after payday until closed
  else { const pv = openPrevCycle(); if (pv) tgt = { cycle: pv, asOf: pv.end }; } // stays until closed or skipped, even if the app was not opened that day
  if (!tgt || !ST.setupDone) return;
  if (tgt.asOf !== ST.today && !END_OPEN) return;
  const start = tgt.cycle.start;
  if (ST.entries.some(e => e.tag === `sweep:${start}` || (e.tag || '').startsWith(`sweep:${start}:`)) || (ST.sweptZero || []).includes(start)) return;
  const sw = C.sweep(ST, tgt.asOf), bal = C.balances(ST, { asOf: tgt.asOf })[sw.from] || 0, owed = Math.max(0, bal - sw.amount);
  const cats = C.cycleStatus(ST, tgt.asOf).cats.filter(c => (c.budget > 0 || c.spent > 0) && c.left !== 0);
  const when = tgt.asOf === ST.today ? tl('today', 'วันนี้') : dl(tgt.asOf);
  const sub = `${tl('Cycle', 'รอบ')} ${dl(tgt.cycle.start)} – ${dl(tgt.cycle.end)}`;
  if (!(sw.amount > 0)) {
    el.innerHTML = `<div class="lbl">${esc(sub)}</div><div class="amt" style="font-size:22px">${tl('Nothing left this cycle', 'รอบนี้ไม่มีเงินเหลือ')}</div>`
      + `<button type="button" class="btn quiet" id="endDismiss">${tl('Got it', 'รับทราบ')}</button>`;
    $('endDismiss').onclick = () => { ST.sweptZero = [...(ST.sweptZero || []), start]; persist(); home(); };
    el.hidden = false; return;
  }
  // the first cycle began before the app did: category totals miss the days before setup, so they cannot explain the leftover
  const partial = !!ST.startDate && ST.startDate > tgt.cycle.start;
  // compare the account with what the records say this cycle left (in − out), not with category leftovers
  const recLeft = C.cycleStatus(ST, tgt.asOf).overview.leftBefore, gapAmt = sw.amount - recLeft;
  const gap = !partial && Math.abs(gapAmt) > 1000;
  const gapLn = gap ? `<div class="gapln"><span>${gapAmt > 0 ? tl(`The account has ฿${fm0(gapAmt)} more than your records · check before moving`, `ยอดในบัญชีมากกว่าที่จด ฿${fm0(gapAmt)} · ตรวจก่อนเก็บ`) : tl(`The account has ฿${fm0(-gapAmt)} less than your records · check before moving`, `ยอดในบัญชีน้อยกว่าที่จด ฿${fm0(-gapAmt)} · ตรวจก่อนเก็บ`)}</span><button type="button" id="endCheck">${tl('Check balance', 'เช็กยอด')}</button></div>` : '';
  if (END_EXP !== start) { // short card first: one number and one button; the pockets and skip come after "Start closing"
    el.innerHTML = `<div class="lbl">${tl('Close the cycle', 'ปิดรอบ')} · ${esc(sub)}</div>`
      + `<p class="from" style="font-size:15px;color:inherit">${tl('Put what is left into pockets so the new cycle starts from 0', 'เก็บเงินที่เหลือเข้ากอง ให้รอบใหม่เริ่มจาก 0')}</p>`
      + `<div class="eln"><span>${tl('Can go to pockets', 'เก็บเข้ากองได้')}</span><span class="num">${fm(sw.amount)}</span></div>` + gapLn
      + `<button type="button" class="btn" id="endStart">${tl('Start closing', 'เริ่มปิดรอบ')}</button>`;
    $('endStart').onclick = () => { END_EXP = start; endCard(); };
    if (gap) $('endCheck').onclick = () => openAcct(sw.from);
    el.hidden = false; return;
  }
  // optional: send part of the leftover to goal pockets instead of Cash flow
  const goalPots = ST.pots.filter(p => !p.arch && p.id !== 'cashflow'), balAll = C.balances(ST, { asOf: tgt.asOf });
  const xtra = Math.min(sw.amount, Math.max(0, C.extraIncome(ST, tgt.cycle) - C.cycleStatus(ST, tgt.asOf).overview.potsExtra)); // extra money already moved to a pocket is not offered again
  const topOpen = endTop.start === start ? !!endTop.open : xtra > 0;
  const topRows = goalPots.map(p => { const have = balAll['pot:' + p.id] || 0;
    return `<div class="tprow"><label for="tp_${esc(p.id)}">${esc(pn(p))}<small>${p.goal ? tl(`Has ฿${fm0(have)} / goal ฿${fm0(p.goal)}`, `มีแล้ว ฿${fm0(have)} / เป้า ฿${fm0(p.goal)}`) : tl(`Has ฿${fm0(have)}`, `มีแล้ว ฿${fm0(have)}`)}</small></label>`
      + `<input class="field" id="tp_${esc(p.id)}" data-tp="${esc(p.id)}" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0" value="${esc((endTop.v || {})[p.id] || '')}"></div>`; }).join('');
  el.innerHTML = `<div class="lbl">${tl('Left this cycle', 'รอบนี้เหลือ')} · ${esc(sub)}</div>`
    + `<div class="amt num"><small>฿</small>${fm(sw.amount)}</div>`
    + `<div class="arrow" id="endArrow"></div>`
    + `<div><div class="eln"><span>${esc(acct(sw.from))}<small>${esc(when)}</small></span><span class="num">${fm(bal)}</span></div>`
    + (owed ? `<div class="eln"><span>${tl('Card owed', 'ค้างจ่ายบัตร')}<small>${tl('kept, not moved', 'กันไว้ ไม่โอน')}</small></span><span class="num">−${fm(owed)}</span></div>` : '') + `</div>`
    + (partial ? `<p class="from">${tl(`You started the app on ${dl(ST.startDate)}, part-way through this cycle, so this comes from your account balance, not your categories.`, `เริ่มใช้แอปวันที่ ${dl(ST.startDate)} กลางรอบ ยอดนี้จึงคิดจากเงินในบัญชีจริง ไม่ได้คิดจากหมวด`)}</p>` : '')
    + (!partial && cats.length ? `<p class="from">${tl('From categories: ', 'มาจากหมวด: ')}${cats.map(c => `${esc(cn(c.id))} ${c.left < 0 ? '−' : '+'}${fm0(Math.abs(c.left))}`).join(' · ')}</p>` : '')
    + gapLn
    + (xtra > 0 ? `<p class="from"><b>${tl(`This cycle had extra money ฿${fm0(xtra)} · put it in a pocket?`, `รอบนี้มีเงินพิเศษ ฿${fm0(xtra)} · จะแบ่งเข้ากองไหม?`)}</b></p>` : '')
    + (goalPots.length ? `<button type="button" class="toptoggle" id="endTopBtn" aria-expanded="${topOpen}" aria-controls="endTopBox">${topOpen ? tl('Hide pockets', 'ซ่อนกอง') : tl('Put some in a pocket', 'แบ่งเข้ากอง')}</button>`
      + `<div class="topbox" id="endTopBox" ${topOpen ? '' : 'hidden'}>${topRows}<p class="toperr" id="endTopErr" role="alert" hidden>${tl('More than what is left. Lower an amount.', 'แบ่งรวมมากกว่าเงินที่เหลือ ลดยอดลงหน่อย')}</p></div>` : '')
    + `<button type="button" class="btn" id="endGo"></button>`
    + `<button type="button" class="btn quiet" id="endSkip">${tl('Skip: leave the money where it is', 'ข้าม · ไม่โอน เงินอยู่ที่เดิม')}</button>`;
  const tops = () => goalPots.map(p => { const i = el.querySelector(`[data-tp="${p.id}"]`), v = i && i.value.trim() !== '' ? C.toSatang(i.value) : 0; return { p, v: Number.isFinite(v) && v > 0 ? v : 0, raw: i ? i.value : '' }; });
  const paint = () => {
    const t = tops(), sum = t.reduce((s, x) => s + x.v, 0), rest = sw.amount - sum, bad = rest < 0;
    endTop.start = start; endTop.v = Object.fromEntries(t.map(x => [x.p.id, x.raw]));
    $('endArrow').textContent = sum > 0 ? tl(`฿${fm(Math.max(0, rest))} to Cash flow · ฿${fm(sum)} to pockets`, `฿${fm(Math.max(0, rest))} เข้า Cash flow · ฿${fm(sum)} เข้ากอง`) : tl('Move it to Cash flow in one go', 'โอนเข้า Cash flow ทีเดียว');
    $('endGo').textContent = tl(`Move ฿${fm(sw.amount)} · plan the new cycle`, `โอน ฿${fm(sw.amount)} · เริ่มแผนรอบใหม่`);
    $('endGo').disabled = bad; if ($('endTopErr')) $('endTopErr').hidden = !bad;
    return { t, rest };
  };
  paint();
  if (gap) $('endCheck').onclick = () => openAcct(sw.from);
  $('endSkip').onclick = ev => { const b = ev.currentTarget; if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = tl('Tap again to skip', 'แตะอีกครั้งเพื่อข้าม'); return; }
    ST.sweptZero = [...(ST.sweptZero || []), start]; endTop = {}; persist(); toast(tl('Cycle closed without moving money', 'ปิดรอบแล้ว ไม่ได้โอนเงิน')); home(); };
  if (goalPots.length) {
    $('endTopBtn').onclick = () => { endTop.start = start; endTop.open = !topOpen; endCard(); };
    el.querySelectorAll('[data-tp]').forEach(i => { i.oninput = paint; });
  }
  $('endGo').onclick = () => {
    const { t, rest } = paint(); if (rest < 0) return;
    const ok = t.filter(x => x.v > 0).every(x => attempt({ type: 'transfer', date: ST.today, amount: x.v, from: sw.from, to: 'pot:' + x.p.id, note: 'cycle close', tag: `sweep:${start}:${x.p.id}` }, { quiet: true }))
      && (rest === 0 || attempt({ type: 'transfer', date: ST.today, amount: rest, from: sw.from, to: 'pot:cashflow', note: 'cycle close', tag: `sweep:${start}` }, { quiet: true }));
    if (!ok) { persist(); home(); return; }
    if (rest === 0) ST.sweptZero = [...(ST.sweptZero || []), start];
    endTop = {}; persist();
    toast(tl(`Moved ฿${fm0(sw.amount)}`, `โอน ฿${fm0(sw.amount)} แล้ว`), true); go('plan'); };
  el.hidden = false;
}
let END_EXP = null, END_OPEN = false, CAT_ALL = false, OV_OPEN = false; // Home stays short: the close card and the full category list open on request
let HERO_M = null, CALC_OPEN = false; // home: the how-it's-made lines and the cycle overview stay folded until asked for
let endTop = {}; // the goal-pocket top-up form on the end-of-cycle card: { start, open, v: { potId: text } }
// one bar per category: grey toward the budget, marigold when nearly used, hatched red past it
// the whole cycle at a glance: categories may be over, what matters is received vs used
function overviewCard(cs) {
  const o = cs.overview, el = $('ovCard'); el.hidden = !ST.setupDone || (!CALC_OPEN && !(o.left < 0)); if (el.hidden) return; // part of "how it adds up"; always shown when the cycle is short
  const row = (k, v, sub = '') => `<div class="ln"><span class="k">${k}${sub ? `<small>${sub}</small>` : ''}</span><span class="num">${fm0(v)}</span></div>`;
  const cf = cs.cashflow, short = o.left < 0, pull = short ? Math.min(-o.left, cf) : 0;
  el.innerHTML = `<details class="ovfold"${OV_OPEN ? ' open' : ''}><summary><span class="ovt">${tl('This cycle overall', 'ภาพรวมรอบนี้')}${o.salaryIn && o.inTotal > o.salary ? `<small>${tl(`salary + other ฿${fm0(o.inTotal - o.salary)}`, `เงินเดือน + อื่นๆ ฿${fm0(o.inTotal - o.salary)}`)}</small>` : ''}</span><span class="num">${tl('in', 'รับ')} ${fm0(o.inTotal)} · ${tl('spent', 'ใช้')} ${fm0(o.spend + o.bills)}</span></summary><div class="ledger">`
    + row(tl('Received', 'ได้รับ'), o.inTotal, [o.salaryIn ? tl(`salary ${fm0(o.salary)}`, `เงินเดือน ${fm0(o.salary)}`) : tl(`salary ${fm0(o.salary)} (not in yet)`, `เงินเดือน ${fm0(o.salary)} (ยังไม่เข้า)`), o.extra ? tl(`extra ${fm0(o.extra)}`, `เงินพิเศษ ${fm0(o.extra)}`) : '', o.drew ? tl(`from Cash flow ${fm0(o.drew)}`, `ดึงจาก Cash flow ${fm0(o.drew)}`) : ''].filter(Boolean).join(' · '))
    + row(tl('Spent', 'ใช้จ่าย'), o.spend + o.bills, tl(`categories ${fm0(o.spend)} · bills ${fm0(o.bills)}`, `หมวด ${fm0(o.spend)} · บิล ${fm0(o.bills)}`))
    + row(tl('Saved to pockets', 'เก็บเข้ากอง'), o.pots, o.potsExtra > 0 ? tl(`plan ${fm0(o.potsPlanned)} · by hand ${fm0(o.potsExtra)}`, `ตามแผน ${fm0(o.potsPlanned)} · ย้ายเอง ${fm0(o.potsExtra)}`) : '')
    + (o.swept > 0 ? row(tl('Moved to pockets at cycle close', 'เก็บเข้ากองตอนปิดรอบ'), o.swept - o.sweptOld, o.sweptOld > 0 ? tl(`+ older money ${fm0(o.sweptOld)}, not counted`, `+ เงินเก่า ${fm0(o.sweptOld)} ไม่นับ`) : '') : '')
    + (o.invest ? row(tl('Into investments', 'เงินเข้าบัญชีลงทุน'), o.invest, Object.entries(o.investBy).map(([k, x]) => `${esc(acct(k))} ${fm0(x.actual)}${x.planned > x.actual ? tl(` (+${fm0(x.planned - x.actual)} due)`, ` (รอตัด ${fm0(x.planned - x.actual)})`) : ''}`).join(' · ') + tl(' · not spending', ' · ไม่ใช่รายจ่าย')) : '')
    + `<div class="ln sum"><span class="k">${short ? tl('Short this cycle (in − out)', 'รอบนี้ขาด (รับ − จ่าย)') : tl('Left this cycle (in − out)', 'รอบนี้เหลือ (รับ − จ่าย)')}</span><span class="num${short ? ' neg' : ''}">${short ? '−' : ''}${fm0(Math.abs(o.left))}</span></div></div>`
    + (() => { const S = C.billStatus(ST, ST.today); if (!S.length) return ''; const left = S.filter(x => !(x.prepaid || x.ended || !x.left));
      return `<button type="button" class="ovbills" id="ovBills"><span class="k">${left.length ? tl(`Bills this cycle: ${S.length - left.length}/${S.length} paid`, `บิลรอบนี้ จ่ายแล้ว ${S.length - left.length}/${S.length}`) : tl('Bills this cycle: all paid ✓', 'บิลรอบนี้ จ่ายครบแล้ว ✓')}<small>${left.length ? tl('Left: ', 'เหลือ ') + left.map(x => `${esc(billName(x))} ฿${fm0(x.left)}`).join(' · ') : tl('Tap to see each bill', 'แตะเพื่อดูทีละบิล')}</small></span><span class="num">›</span></button>`; })()
    + (pull > 0 ? `<button type="button" class="btn" id="ovPull">${tl(`Take ฿${fm0(pull)} from Cash flow`, `ดึงจาก Cash flow ฿${fm0(pull)}`)}</button>` : '') + '</details>';
  el.querySelector('details').ontoggle = ev => { OV_OPEN = ev.target.open; };
  if ($('ovBills')) $('ovBills').onclick = () => { go('plan'); const f = document.querySelector('#s-plan .cpfold'); if (f) { f.open = true; setTimeout(() => { const h = [...document.querySelectorAll('#cyclePlan h2')].find(x => x.textContent.includes(tl('Monthly bills', 'บิลประจำ'))); (h || f).scrollIntoView({ block: 'start' }); }, 50); } };
  if ($('ovPull')) $('ovPull').onclick = () => { F = { ...blankForm(), type: 'transfer', tFrom: 'pot:cashflow', tTo: ST.spendTo, amount: (pull / 100).toFixed(2) }; go('add'); };
}
function homeCats(cs) {
  const all = cs.cats.filter(c => c.budget > 0 || c.spent > 0), use = c => c.budget > 0 ? c.spent / c.budget : c.spent > 0 ? 9 : 0;
  const ranked = [...all].sort((a, b) => use(b) - use(a)), rows = CAT_ALL ? all : ranked.slice(0, 3); // the three nearest their budget
  $('catSec').hidden = !all.length;
  if (!rows.length) return;
  const days = C.daysBetween(ST.today, cs.cycle.end) + 1, sumLeft = all.reduce((s, c) => s + (c.budget - c.spent), 0); // the same categories as the rows below
  $('catLeft').textContent = tl(`All categories ${sumLeft < 0 ? 'over by ' : 'left '}฿${fm0(Math.abs(sumLeft))} · ${days} days`, `รวมทุกหมวด ${sumLeft < 0 ? "ใช้เกินงบ " : "เหลือ "}฿${fm0(Math.abs(sumLeft))} · อีก ${days} วัน`);
  if (sumLeft === HERO_M) $('catLeft').textContent = ''; // same as the big number above: don't say it twice
  // started part-way through this cycle: spending before the start date is only here if it was back-dated
  { const part = !!ST.startDate && ST.startDate > cs.cycle.start && ST.startDate <= cs.cycle.end, el = $('catPartial');
    el.hidden = !part; if (part) el.textContent = tl(`You started on ${dl(ST.startDate)}. Spending from ${dl(cs.cycle.start)} to before that is not counted unless you add it with its real date (it will not change your balances).`, `เริ่มใช้แอปวันที่ ${dl(ST.startDate)} รายจ่ายตั้งแต่ ${dl(cs.cycle.start)} ถึงก่อนวันนั้นยังไม่นับ จนกว่าจะจดย้อนหลังตามวันจริง (ไม่หักยอดในบัญชี)`); }
  const later = ST.coverLater && ST.coverLater.cycleStart === cs.cycle.start ? ST.coverLater.ids : [];
  const covered = id => ST.entries.reduce((s, e) => s + (e.tag === `cover:${cs.cycle.start}:${id}` ? e.amount : 0), 0);
  $('hcats').innerHTML = rows.map(c => {
    const over = c.spent - c.budget, ov = c.over, low = !ov && c.budget > 0 && c.left / c.budget < 0.15;
    const bar = ov ? `<div class="hbar over"><div class="tr" style="flex:${c.budget}"><i style="width:100%"></i></div><div class="ov" style="flex:${over}"></div><span class="tick" style="left:${(c.budget / c.spent * 100).toFixed(1)}%"></span></div>`
      : `<div class="hbar${low ? ' low' : ''}"><div class="tr"><i style="width:${(c.spent / c.budget * 100).toFixed(1)}%"></i></div></div>`;
    const head = ov ? `<span><span class="num" style="color:var(--debit);font-weight:600">−${fm0(over)}</span> <small>/ ${fm0(c.budget)}</small></span>` : `<span><span class="num">${tl('Left', 'เหลือ')} ${fm0(c.left)}</span> <small>/ ${fm0(c.budget)}</small></span>`;
    const offer = '';
    return `<div class="hc"><button type="button" class="cbtn" data-cat="${esc(c.id)}"><span class="h"><span>${esc(cn(c.id))}</span>${head}</span>${bar}</button>${offer}</div>`;
  }).join('');
  if (all.length > 3) $('hcats').insertAdjacentHTML('beforeend', `<button type="button" class="btn link" id="catMore" style="padding:8px 0">${CAT_ALL ? tl('Show the 3 closest to budget', 'แสดงแค่ 3 หมวดที่ใกล้เต็มงบ') : tl(`See all ${all.length} categories ›`, `ดูทุกหมวด (${all.length}) ›`)}</button>`);
  if ($('catMore')) $('catMore').onclick = () => { CAT_ALL = !CAT_ALL; home(); };
  $('hcats').querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { HF = 'c:' + b.dataset.cat; HC = 'cur'; go('hist'); });
  $('hcats').querySelectorAll('[data-later]').forEach(b => b.onclick = () => {
    ST.coverLater = { cycleStart: cs.cycle.start, ids: [...later, b.dataset.later] }; persist(); home(); });
  $('hcats').querySelectorAll('[data-cover]').forEach(b => b.onclick = () => {
    const id = b.dataset.cover, fresh = C.cycleStatus(ST, ST.today), f = fresh.cats.find(c => c.id === id);
    const done = ST.entries.reduce((s, e) => s + (e.tag === `cover:${fresh.cycle.start}:${id}` ? e.amount : 0), 0);
    const amt = f ? Math.min(Math.max(0, -f.left - done), fresh.cashflow) : 0;
    if (amt <= 0) { toast(tl('Nothing left to cover', 'ไม่มีส่วนที่ต้องสมทบแล้ว')); return home(); }
    attempt({ type: 'transfer', date: ST.today, amount: amt, from: 'pot:cashflow', to: ST.spendTo, note: 'cover ' + id, tag: `cover:${fresh.cycle.start}:${id}` },
      { msg: tl(`Covered ${cn(id)} from Cash flow`, `ดึง Cash flow มาสมทบ${cn(id)}แล้ว`) }) && home(); });
}
let TODO_ALL = false; // Home shows the two most urgent to-dos until asked for the rest
let RA = null; // account being checked against the bank app
let POT_OPEN = null, WSHUT = (() => { try { return JSON.parse(localStorage.getItem('wshut') || '[]'); } catch (e) { return []; } })();
const potWord = s => ({ ontime: tl('on track', 'ทันกำหนด'), late: tl('behind plan', 'ช้ากว่าแผน'), done: tl('reached ✓', 'ครบเป้าแล้ว ✓') })[s] || '';
function wallet() {
  const r = C.safeToSpend(ST, ST.today), b = r.balances;
  const accts = liveAccts();
  const isInvA = k => !!(ST.accounts.find(a => a.k === k) || {}).inv;
  $('wAcctSum').textContent = fmS(accts.filter(k => !isInvA(k)).reduce((s, k) => s + (b[k] || 0), 0));
  const wr = (hf, ico, name, sub, val, cls = '') => `<button class="wrow" data-hf="${esc(hf)}"><span class="sico" style="margin:0"><svg class="i"><use href="#${ico}"/></svg></span><span class="k">${esc(name)}${sub ? `<small>${sub}</small>` : ''}</span><b class="num ${cls}">${val}</b><span class="chev">›</span></button>`;
  $('wAccts').innerHTML = accts.map(k => wr('a:' + k, (ST.accounts.find(a => a.k === k) || {}).inv ? 'i-chart' : 'i-bank', acct(k), [isInvA(k) ? tl('investment · not in totals', 'เงินลงทุน · ไม่นับในยอดรวม') : '', k === ST.salaryTo ? tl('salary in', 'เงินเดือนเข้า') : '', k === ST.spendTo ? tl('spending', 'ใช้จ่ายประจำ') : ''].filter(Boolean).join(' · '), fm(b[k] || 0))).join('');
  const cards = liveCards();
  $('wCardSec').hidden = !cards.length;
  const owedAll = cards.reduce((s, k) => s + cardOwed(k), 0); $('wCardSum').innerHTML = owedAll > 0 ? `${tl('total used', 'ยอดใช้บัตรรวม')} <b class="neg">฿${fm(owedAll)}</b>` : tl('nothing owed', 'ไม่มียอดค้าง'); $('wCardSum').classList.remove('neg');
  $('wCards').innerHTML = cards.map(k => { const sts = C.statements(ST, ST.today, k), billed = sts.filter(s => s.closed && s.remaining > 0), open = sts.filter(s => !s.closed);
    const openAmt = open.reduce((t, s) => t + s.remaining, 0), nx = open[0] || C.cardStatementOf(ST, k, ST.today);
    // the same two numbers the bank's card app shows: the bill to pay, and what is not billed yet
    const sub = [...billed.map(s => s.status === 'overdue' ? `<span class="neg" style="font-weight:600">${tl(`Bill ฿${fm(s.remaining)} · overdue ${dl(s.due)}`, `บิล ฿${fm(s.remaining)} · เลยกำหนด ${dl(s.due)}`)}</span>` : tl(`Bill ฿${fm(s.remaining)} · pay by ${dl(s.due)}`, `บิล ฿${fm(s.remaining)} · ครบ ${dl(s.due)}`)),
      openAmt > 0 || !billed.length ? tl(`Not billed ฿${fm(openAmt)} · closes ${dl(nx.close)}`, `ยังไม่ออกบิล ฿${fm(openAmt)} · ปิด ${dl(nx.close)}`) : ''].filter(Boolean).join('<br>');
    const ow = cardOwed(k);
    return wr('a:' + k, 'i-card', acct(k), sub, ow > 0 ? `<small class="wtot">${tl('total', 'รวม')}</small>${fm(ow)}` : fm(ow), ow > 0 ? 'neg' : ''); }).join('');
  document.querySelectorAll('#s-wallet [data-hf]').forEach(x => x.onclick = () => { if (x.dataset.hf.startsWith('a:') && !C.isCard(x.dataset.hf.slice(2))) return openAcct(x.dataset.hf.slice(2)); HF = x.dataset.hf; HC = 'cur'; HB = 'last'; go('hist'); });
  // loans on bills
  const loans = (ST.bills || []).map(bl => ({ bl, x: C.loanStatus(ST, bl, ST.today) })).filter(o => o.x);
  $('wLoanSec').hidden = !loans.length;
  $('wLoanSum').textContent = tl('left ฿', 'เหลือ ฿') + fm(loans.reduce((s, o) => s + o.x.left, 0));
  $('wLoans').innerHTML = loans.map(({ bl, x }) => { const pct = Math.min(100, x.paid / x.total * 100), open = LEDGER_OPEN.has(bl.id);
    const led = open ? `<div class="ledg">${C.billLedger(ST, bl, ST.today).map(r => `<div class="lr"><span>${tl('Cycle', 'รอบ')} ${dl(r.start)} – ${dl(r.end)}</span><b class="${r.paid >= bl.amount ? 'pos' : 'neg'}">${r.paid >= bl.amount ? '✓ ' + fm0(r.paid) + (r.before ? tl(' · before the app', ' · จ่ายก่อนใช้แอป') : ' · ' + r.dates.map(dl).join(', ')) : r.paid ? tl(`part ฿${fm0(r.paid)} of ${fm0(bl.amount)}`, `จ่ายบางส่วน ฿${fm0(r.paid)} จาก ${fm0(bl.amount)}`) : tl('✗ not paid yet', '✗ ยังไม่จ่าย')}</b></div>`).join('')}</div>` : '';
    return `<div class="loan" role="button" tabindex="0" data-ledger="${esc(bl.id)}" aria-expanded="${open}"><span class="k">${esc(billName(bl))}<small>${x.left ? tl(`฿${fm0(x.perPay)} per payment · paid ${Math.min(x.nPaid, x.nTotal)} of ${x.nTotal}`, `งวดละ ฿${fm0(x.perPay)} · จ่ายแล้ว ${Math.min(x.nPaid, x.nTotal)} จาก ${x.nTotal} งวด`) : tl('Paid off. You can remove this bill in Settings.', 'ผ่อนครบแล้ว ลบบิลนี้ได้ในตั้งค่า')}</small></span>
    <span class="r"><b class="num">฿${fm0(x.left)}</b>${x.endYm ? `<small>${tl('ends ', 'หมด ')}${ymL(x.endYm)}</small>` : ''}</span>
    <div class="bar" role="img" aria-label="${Math.round(pct)}%"><i style="width:${pct}%"></i></div>${led}<small class="ledhint">${open ? tl('Hide payments', 'ซ่อนประวัติการจ่าย') : tl('See each month ›', 'ดูทีละเดือน ›')}</small></div>`; }).join('');
  $('wLoans').querySelectorAll('[data-ledger]').forEach(r => r.onclick = () => { const id = r.dataset.ledger; LEDGER_OPEN.has(id) ? LEDGER_OPEN.delete(id) : LEDGER_OPEN.add(id); wallet(); });
  // pockets
  const pots = ST.pots.filter(p => !p.arch);
  // money you hold now = cash accounts + MAKE pockets (not investments, not what people owe you); the card bill is shown under it, not taken off
  { const cash = accts.filter(k => !(ST.accounts.find(a => a.k === k) || {}).inv), hasInv = cash.length < accts.length;
    const have = cash.reduce((s, k) => s + (b[k] || 0), 0) + pots.reduce((s, p) => s + (b['pot:' + p.id] || 0), 0);
    const owe = liveCards().reduce((s, k) => s + Math.max(0, b[k] || 0), 0);
    const inA = cash.reduce((s, k) => s + (b[k] || 0), 0), inP = have - inA; void owe;
    $('wHave').innerHTML = `<small>${tl('All money in accounts', 'เงินในบัญชีทั้งหมด')}</small><b class="num">฿${fm(have)}</b>`
      + `<span>${tl('Accounts', 'บัญชี')} <span class="num">฿${fm(inA)}</span> + MAKE <span class="num">฿${fm(inP)}</span></span>`
      + `<span style="display:block;margin-top:4px;color:var(--ink-3)">${tl('Not counted: money owed to you, refunds', 'ไม่นับ: เงินที่คนค้างคุณ เงินรอคืน')}${hasInv ? tl(', investments', ' และเงินลงทุน') : ''}</span>`; }
  $('potSum').textContent = (WSHUT.includes('wPotSec') ? tl(`${pots.length} pots · `, `${pots.length} กอง · `) : '') + fmS(pots.reduce((s, p) => s + (b['pot:' + p.id] || 0), 0));
  $('pots').innerHTML = pots.map(p => { const have = b['pot:' + p.id] || 0;
    const [h0, f0] = potRef(p, have), x = C.potPlan(p, h0, f0), late = x.status === 'late';
    return `<div class="pk"${p.id === 'cashflow' ? '' : ` data-pot="${esc(p.id)}" role="button" aria-expanded="${POT_OPEN === p.id}"`}><span>${esc(pn(p))}</span><span class="num">${fm(have)}</span>${p.goal ? `<div class="meta"><div class="bar"><i style="width:${Math.max(0, Math.min(100, have / p.goal * 100))}%"></i></div><span class="num">${fm0(p.goal)}</span></div>` : ''}${p.id === 'cashflow' ? '' : POT_OPEN === p.id ? `<div class="meta" style="${late ? 'color:var(--debit)' : ''}">${esc(potLine(p, h0, f0))}</div>` : potWord(x.status) ? `<div class="meta"><span class="pst ${late ? 'late' : ''}">${potWord(x.status)}</span></div>` : ''}</div>`; }).join('');
  $('pots').querySelectorAll('.pk[data-pot]').forEach(r => r.onclick = () => { POT_OPEN = POT_OPEN === r.dataset.pot ? null : r.dataset.pot; wallet(); });
  // people
  const ppl = Object.entries(r.people).filter(([k, v]) => v !== 0 && !isRefund(k)).sort((a, z) => z[1] - a[1]), rfs = Object.entries(r.people).filter(([k, v]) => v > 0 && isRefund(k));
  $('rfSec').hidden = !rfs.length; $('rfSum').textContent = rfs.length ? tl('waiting ฿', 'รอคืน ฿') + fm(rfs.reduce((t, [, v]) => t + v, 0)) : '';
  $('rfList').innerHTML = rfs.map(([k, v]) => `<div class="prow"><div class="pl"><b>${esc(person(k))}</b><small>${tl('waiting', 'รอคืน')} <span class="num">฿${fm(v)}</span> ${tl('into', 'เข้า')} ${esc(acct(refundTarget(k)))}</small></div><button class="act" data-rf="${esc(k)}">${tl('Came back', 'คืนแล้ว')}</button></div>`).join('');
  $('rfList').querySelectorAll('[data-rf]').forEach(b => b.onclick = () => { F = refundPrefill(b.dataset.rf, r.people[b.dataset.rf]); go('add'); });
  $('pplSec').hidden = !ppl.length;
  { const t = ppl.reduce((s, [, v]) => s + (v > 0 ? v : 0), 0); const o = ppl.reduce((s, [, v]) => s + (v < 0 ? -v : 0), 0);
    $('pplSum').innerHTML = [t ? tl(`owed to you ฿${fm(t)}`, `ค้างคุณ ฿${fm(t)}`) : '', o ? `${tl('you owe', 'คุณค้าง')} <b class="neg">฿${fm(o)}</b>` : ''].filter(Boolean).join(' · '); }
  $('ppl').innerHTML = ppl.map(([k, v]) => `<div class="prow"><div class="pl"><b>${esc(person(k))}</b><small>${v > 0 ? tl('owes you', 'ค้างคุณ') : tl('you owe', 'คุณค้าง')} <span class="num${v < 0 ? ' neg' : ''}">฿${fm(Math.abs(v))}</span></small></div>
    ${v > 0 ? `<button class="act" data-settle="${esc(k)}">${tl('Settle up', 'ปิดยอด')}</button>` : ''}<button class="act" data-p="${esc(k)}" data-dir="${v > 0 ? 'in' : 'out'}">${v > 0 ? tl('Received', 'ได้รับเงิน') : tl('Paid', 'จ่ายแล้ว')}</button></div>`).join('');
  $('ppl').querySelectorAll('[data-settle]').forEach(b => b.onclick = () => openSettle(b.dataset.settle));
  $('ppl').querySelectorAll('[data-p]').forEach(btn => btn.onclick = () => {
    const k = btn.dataset.p, v = Math.abs(r.people[k] || 0), amount = (v / 100).toFixed(2);
    F = btn.dataset.dir === 'in' ? { ...blankForm(), type: 'income', incCat: '__repay', repay: k, amount } : { ...blankForm(), type: 'transfer', tFrom: ST.spendTo, tTo: 'person:' + k, amount };
    go('add'); // the entry screen shows the amount (change it for a part payment) and the account before saving
  });

  // lower sections fold; one that needs action opens itself (card bill due within 7 days, a friend owes you)
  const due7 = C.addDays(ST.today, 7), cardAct = cards.some(k => C.statements(ST, ST.today, k).some(s => s.closed && s.remaining > 0 && s.due <= due7));
  const act = { wPotSec: false, wCardSec: cardAct, pplSec: ppl.some(([, v]) => v > 0), wLoanSec: false, rfSec: false };
  for (const id in act) { const sec = $(id), h = sec.querySelector('h2'), shut = !act[id] && WSHUT.includes(id);
    sec.classList.add('foldw'); sec.classList.toggle('shut', shut); h.setAttribute('role', 'button'); h.setAttribute('aria-expanded', String(!shut)); h.classList.toggle('actdot', act[id] && id !== 'wCardSec');
    h.onclick = ev => { if (ev.target.closest('button')) return; if (act[id]) return toast(tl('Stays open: something here needs you', 'เปิดไว้เพราะมีเรื่องต้องจัดการ')); WSHUT = WSHUT.includes(id) ? WSHUT.filter(x => x !== id) : [...WSHUT, id]; try { localStorage.setItem('wshut', JSON.stringify(WSHUT)); } catch (e) {} wallet(); }; }
  // check against the bank app
}

// ---- settle with a friend (ปิดยอด): what they paid for you, and what is left (your treat, or they still owe).
// Both are expenses paid by the friend (from person:X, settle flag): their debt goes down, your category spending goes up, no account moves.
// Cash they hand back is not here: that is the + form's "friend paid back" (one way to record money coming in).
let SETTLE = null, ST_SET = {};
const liveCats = () => ST.cats.filter(c => !c.arch);
function lastCatWith(k) { const live = liveCats().map(c => c.id), e = sorted().find(x => x.type === 'expense' && live.includes(x.cat) && (x.shares || []).some(s => s.p === k)); return e ? e.cat : live[0]; }
function openSettle(k) {
  SETTLE = k; ST_SET = { cat: null, catOpen: true, treat: null, tcat: lastCatWith(k), tOpen: false };
  const owed = Math.max(0, C.balances(ST)['person:' + k] || 0), nm = person(k);
  $('stlBox').innerHTML = `<div class="stl-top"><h3>${esc(tl(`${nm} owes you`, `${nm} ค้างคุณ`))} <span class="num">฿${fm(owed)}</span></h3><button type="button" class="stl-x" id="stlClose" aria-label="${esc(tl('Close', 'ปิด'))}">✕</button></div>
    <p class="stl-q">${esc(tl(`What did ${nm} pay for you?`, `${nm}จ่ายอะไรแทนคุณ?`))}</p>
    <div class="stl-r"><input class="field" id="stlNote" type="text" placeholder="${esc(tl('e.g. trip deposit', 'เช่น มัดจำทริป'))}" aria-label="${esc(tl('What for', 'ค่าอะไร'))}"><input class="field num" id="stlAmt" type="text" inputmode="decimal" placeholder="0" aria-label="${esc(tl('Amount', 'จำนวน'))}"></div>
    <p class="stl-err" id="stlErr" hidden></p>
    <div id="stlCatW"></div>
    <div id="stlLeftW"></div>
    <div class="stl-res" id="stlRes" hidden></div>
    <button type="button" class="btn" id="stlSave"></button>`;
  $('stlSheet').hidden = false;
  $('stlClose').onclick = closeSettle;
  $('stlAmt').oninput = $('stlNote').oninput = () => drawSettle(k, owed);
  $('stlSave').onclick = () => saveSettle(k, owed);
  drawSettle(k, owed);
}
function closeSettle() { SETTLE = null; $('stlSheet').hidden = true; }
const catLine = (id, open, attr, toggle) => open
  ? `<div class="chips frow">${liveCats().map(c => `<button type="button" class="chip" ${attr}="${esc(c.id)}" aria-pressed="${id === c.id}">${esc(cn(c.id))}</button>`).join('')}</div>`
  : `<p class="stl-cat">${tl('Counts in', 'นับเข้า')} <b>${esc(cn(id))}</b> · <button type="button" class="linkbtn" ${toggle}>${tl('change', 'เปลี่ยน')}</button></p>`;
function settleRead(owed) {
  const raw = $('stlAmt').value.replace(/,/g, '').trim(), bad = raw !== '' && !(C.toSatang(raw) >= 0);
  const a = bad ? 0 : Math.max(0, C.toSatang(raw || 0) || 0), left = owed - a, note = $('stlNote').value.trim();
  return { raw, bad, a, left, note };
}
function drawSettle(k, owed) {
  const nm = person(k), { bad, a, left, note } = settleRead(owed);
  $('stlErr').hidden = !(bad || left < 0);
  $('stlErr').textContent = bad ? tl('Enter an amount like 300 or 300.50', 'ใส่จำนวนเงิน เช่น 300 หรือ 300.50') : left < 0 ? tl(`More than ${nm} owes by ฿${fm(-left)}`, `เกินที่${nm}ค้าง ฿${fm(-left)}`) : '';
  $('stlCatW').innerHTML = a > 0 ? catLine(ST_SET.cat, ST_SET.catOpen || !ST_SET.cat, 'data-sc', 'data-scx') : '';
  $('stlLeftW').innerHTML = left > 0 ? `<p class="stl-q">${esc(tl(`฿${fm(left)} still left. What about it?`, `ยังเหลือ ฿${fm(left)} — จะทำยังไง?`))}</p>
    <div class="seg seg2" role="group"><button type="button" data-tr="1" aria-pressed="${ST_SET.treat === true}">${tl('My treat', 'ฉันเลี้ยงเอง')}</button><button type="button" data-tr="0" aria-pressed="${ST_SET.treat === false}">${esc(tl(`${nm} pays later`, `ให้${nm}คืนทีหลัง`))}</button></div>
    ${ST_SET.treat ? catLine(ST_SET.tcat, ST_SET.tOpen, 'data-tc', 'data-tcx') : ''}` : '';
  // what saving does, said once in words and once on the button
  const parts = [], spend = {};
  if (a > 0 && ST_SET.cat) spend[ST_SET.cat] = (spend[ST_SET.cat] || 0) + a;
  if (left > 0 && ST_SET.treat) spend[ST_SET.tcat] = (spend[ST_SET.tcat] || 0) + left;
  for (const id in spend) parts.push(`${cn(id)} +฿${fm(spend[id])}`);
  const after = left > 0 && ST_SET.treat ? 0 : Math.max(0, left);
  const why = bad || left < 0 ? tl('Fix the amount first', 'แก้จำนวนก่อน')
    : a > 0 && !note ? tl('Say what it was for', 'ใส่ว่าค่าอะไร')
    : a > 0 && !ST_SET.cat ? tl('Pick a category', 'เลือกหมวด')
    : left > 0 && ST_SET.treat == null ? tl('Choose what happens to the rest', 'เลือกว่าจะทำยังไงกับที่เหลือ')
    : !parts.length ? tl('Enter what they paid, or treat the rest', 'ใส่ที่เขาจ่ายแทน หรือเลือกเลี้ยงที่เหลือ') : '';
  $('stlRes').hidden = !!why || !parts.length;
  $('stlRes').innerHTML = parts.length ? `<b>${esc(nm)} ${tl('owes', 'ค้าง')} ฿${fm(owed)} → ฿${fm(after)}</b><span>${esc(parts.join(' · '))}</span><span>${tl('Account balances do not change', 'เงินในบัญชีไม่เปลี่ยน')}</span>` : '';
  $('stlSave').textContent = why || tl(`Save · ${nm} owes ฿${fm(after)}`, `บันทึก · ${nm}ค้าง ฿${fm(after)}`);
  $('stlSave').classList.toggle('off', !!why); $('stlSave').setAttribute('aria-disabled', String(!!why));
  const bindRow = (sel, key, openKey) => $('stlBox').querySelectorAll(sel).forEach(b => b.onclick = () => { ST_SET[key] = b.dataset[sel === '[data-sc]' ? 'sc' : 'tc']; ST_SET[openKey] = false; drawSettle(k, owed); });
  bindRow('[data-sc]', 'cat', 'catOpen'); bindRow('[data-tc]', 'tcat', 'tOpen');
  $('stlBox').querySelectorAll('[data-scx]').forEach(b => b.onclick = () => { ST_SET.catOpen = true; drawSettle(k, owed); });
  $('stlBox').querySelectorAll('[data-tcx]').forEach(b => b.onclick = () => { ST_SET.tOpen = true; drawSettle(k, owed); });
  $('stlBox').querySelectorAll('[data-tr]').forEach(b => b.onclick = () => { ST_SET.treat = b.dataset.tr === '1'; drawSettle(k, owed); });
}
function saveSettle(k, owed) {
  if ($('stlSave').classList.contains('off')) return toast($('stlSave').textContent);
  const { a, left, note } = settleRead(owed), list = [];
  if (a > 0) list.push({ type: 'expense', date: ST.today, amount: a, from: 'person:' + k, cat: ST_SET.cat, settle: true, note });
  if (left > 0 && ST_SET.treat) list.push({ type: 'expense', date: ST.today, amount: left, from: 'person:' + k, cat: ST_SET.tcat, settle: true, treat: true, note: tl(`Treat ${person(k)}`, `เลี้ยง${person(k)}`) });
  const tmp = { ...ST, entries: [...ST.entries] };
  for (const e of list) { const v = C.validate(tmp, e); if (!v.ok) return toast(tr(v.errors[0].msg)); tmp.entries.push({ ...e, id: -1 - tmp.entries.length }); }
  const ids = list.map(e => { const x = { ...e, id: ST.nextId++ }; ST.entries.push(x); return x.id; });
  undoStack = () => { ST.entries = ST.entries.filter(x => !ids.includes(x.id)); };
  closeSettle(); persist();
  const now = Math.max(0, C.balances(ST)['person:' + k] || 0);
  toast(tl(`Saved · ${person(k)} owes ฿${fm(now)}`, `บันทึกแล้ว · ${person(k)}ค้าง ฿${fm(now)}`), true);
  wallet();
}
$('stlSheet').onclick = ev => { if (ev.target === $('stlSheet')) closeSettle(); };

// ---- account statement: where an account's balance came from, one cycle at a time
let SA = null, SC = null, SOFF = false;
const deltaFor = (e, k) => C.balances({ opening: {}, entries: [e] })[k] || 0;
function renderAcct() {
  const k = SA, cy = SC || cyc(ST.today).start, c = cyc(cy), end = c.end < ST.today ? c.end : ST.today;
  $('saTitle').textContent = acct(k);
  const all = C.balances(ST, { asOf: ST.today })[k] || 0;
  $('saNow').textContent = fmS(all);
  { const el = $('saHold'), h = C.isInvest(ST, k) ? C.holdings(ST, k) : null, names = h ? Object.entries(h.by) : [];
    el.hidden = !names.length;
    if (names.length) el.innerHTML = `<h2><span class="h">${tl('What is in it (what you put in, not market value)', 'มีอะไรอยู่ (ยอดที่ใส่ไป ไม่ใช่มูลค่าตลาด)')}</span></h2><div class="ledger">`
      + `<div class="ln"><span class="k">${tl('Cash not used yet', 'เงินสดยังไม่ได้ซื้อ')}</span><span class="num${h.cash < 0 ? ' neg' : ''}">${h.cash < 0 ? '−' : ''}${fm(Math.abs(h.cash))}</span></div>`
      + names.sort((a, b) => b[1] - a[1]).map(([n, v]) => `<div class="ln"><span class="k">${esc(n)}</span><span class="num">${fm(v)}</span></div>`).join('')
      + `</div><p class="hint">${tl('Record a purchase: + › Move › from this account › Buy a stock/fund. Selling is not supported yet.', 'จดการซื้อ: + › โอน › จากบัญชีนี้ › ซื้อหุ้น/กองทุน · ยังจดการขายไม่ได้')}</p>`; }
  // cycles with entries for this account, newest first, labelled by dates
  const starts = [...new Set(ST.entries.filter(e => e.from === k || e.to === k || e.acct === k).map(e => cyc(e.date).start).concat(cyc(ST.today).start))].filter(s => s <= ST.today).sort().reverse();
  $('saCyc').innerHTML = starts.map(s => { const x = cyc(s); return `<button class="chip" aria-pressed="${s === c.start}" data-s="${s}">${dl(x.start)} – ${dl(x.end)}</button>`; }).join('');
  $('saCyc').querySelectorAll('[data-s]').forEach(b => b.onclick = () => { SC = b.dataset.s; renderAcct(); });
  const before = C.balances(ST, { asOf: C.addDays(c.start, -1) })[k] || 0;
  const rows = ST.entries.filter(e => (e.from === k || e.to === k || e.acct === k) && e.date >= c.start && e.date <= end).sort((a, z) => a.date < z.date ? -1 : a.date > z.date ? 1 : ordK(a) - ordK(z));
  const live = rows.filter(e => !(e.pre || e.off)), off = rows.filter(e => e.pre || e.off);
  let run = before; const lines = live.map(e => { const d = deltaFor(e, k); run += d; return { e, d, run }; });
  const ln = (e, d, run) => `<div class="sl"><span class="sd">${dl(e.date)}</span><span class="sn">${esc(labelN(e))}</span><span class="sv"><b class="num ${d >= 0 ? 'pos' : ''}">${d >= 0 ? '+' : '−'}${fm(Math.abs(d))}</b>${run === null ? '' : `<small class="num">${tl('bal', 'คงเหลือ')} ${fm(run)}</small>`}</span></div>`;
  const inS = lines.filter(x => x.d > 0).reduce((t, x) => t + x.d, 0), outS = lines.filter(x => x.d < 0).reduce((t, x) => t - x.d, 0);
  $('saSum').innerHTML = `<div class="ln"><span class="k">${tl('Start of cycle', 'ยอดต้นรอบ')} ${dl(c.start)}</span><span class="num">${fm(before)}</span></div>
    <div class="ln"><span class="k">${tl('In', 'เข้า')}</span><span class="num pos">+${fm(inS)}</span></div>
    <div class="ln"><span class="k">${tl('Out', 'ออก')}</span><span class="num">−${fm(outS)}</span></div>
    <div class="ln"><span class="k"><b>${end === ST.today ? tl('Now', 'ตอนนี้') : tl('End of cycle', 'ยอดสิ้นรอบ') + ' ' + dl(end)}</b></span><b class="num">${fm(run)}</b></div>`;
  $('saList').innerHTML = (lines.length ? lines.slice().reverse().map(x => ln(x.e, x.d, x.run)).join('') : `<p class="hint" style="padding:12px 0">${tl('Nothing moved in this account this cycle.', 'รอบนี้ไม่มีเงินเข้าออกบัญชีนี้')}</p>`)
    + (off.length ? `<button type="button" class="offg" id="saOff">${tl(`Paid outside the app · balance not changed (${off.length})`, `จ่ายนอกแอป · ไม่กระทบยอด (${off.length})`)} ${SOFF ? '▴' : '▾'}</button>` + (SOFF ? `<div class="offl">${off.map(e => ln(e, -e.amount, null)).join('')}</div>` : '') : '');
  if ($('saOff')) $('saOff').onclick = () => { SOFF = !SOFF; renderAcct(); };
  // last bank check
  const ck = (ST.checks || {})[k];
  $('saCheck').innerHTML = ck ? tl(`Last checked with the bank ${dl(ck.date)}: ฿${fm(ck.bal)}`, `เช็กกับธนาคารล่าสุด ${dl(ck.date)} ยอด ฿${fm(ck.bal)}`) + (all !== ck.bal ? `<br>${tl('Changed since then', 'ยอดเปลี่ยนหลังเช็ก')} <b class="num">${all > ck.bal ? '+' : '−'}${fm(Math.abs(all - ck.bal))}</b>` : `<br>${tl('No change since then', 'ยอดไม่เปลี่ยนหลังเช็ก')}`) : tl('Not checked with the bank yet', 'ยังไม่เคยเช็กกับธนาคาร');
  RA = k; const bank = $('realScb'); if (!bank.dataset.touched) bank.value = (all / 100).toFixed(2);
  bank.setAttribute('aria-label', tl(`Balance in the ${acct(k)} app`, `ยอดในแอป ${acct(k)}`));
  reconcile();
}
function openAcct(k) { SA = k; SC = null; SOFF = false; delete $('realScb').dataset.touched; go('acct'); }
$('saBack').onclick = () => go('wallet');
function reconcile() {
  const book = C.balances(ST, { asOf: ST.today })[RA] || 0, real = C.toSatang($('realScb').value);
  if (Number.isNaN(real)) { $('diff').textContent = '—'; $('diffNote').textContent = tl(`Type the balance from the ${acct(RA)} app`, `ใส่ยอดจากแอป ${acct(RA)}`); $('adjBtn').hidden = true; return; }
  const diff = real - book, ok = diff === 0;
  $('diff').textContent = ok ? tl('Match', 'ตรง') : (diff > 0 ? '+' : '−') + fm(Math.abs(diff)); $('diff').className = 'num ' + (ok ? 'pos' : 'neg');
  $('diffNote').textContent = ok ? tl('Matches what you recorded', 'ตรงกับที่จดไว้') : tl(`Recorded ${fmS(book)} · look for a missed entry`, `ที่จดไว้ ${fmS(book)} · ลองหารายการที่ลืมจด`);
  $('adjBtn').hidden = ok; $('okBtn').hidden = !ok;
  $('okBtn').onclick = () => { ST.checks = { ...(ST.checks || {}), [RA]: { date: ST.today, bal: book } }; persist(); toast(tl('Checked: matches the bank', 'เช็กแล้ว ตรงกับธนาคาร')); renderAcct(); };
  $('adjBtn').onclick = () => {
    const e = diff < 0 ? { type: 'expense', date: ST.today, amount: -diff, from: RA, cat: 'other', note: tl('Bank adjustment', 'ปรับยอดธนาคาร') } : { type: 'income', date: ST.today, amount: diff, to: RA, cat: 'other-in', note: tl('Bank adjustment', 'ปรับยอดธนาคาร') };
    if (attempt(e, { msg: tl('Adjustment recorded', 'บันทึกการปรับยอดแล้ว') })) { ST.checks = { ...(ST.checks || {}), [RA]: { date: ST.today, bal: real } }; persist(); delete $('realScb').dataset.touched; go('acct'); }
  };
}
$('realScb').oninput = () => { $('realScb').dataset.touched = 1; reconcile(); };
document.querySelectorAll('[data-qa]').forEach(b => b.onclick = () => { const k = b.dataset.qa; if (k === 'plan') return go('plan'); F = { ...blankForm(), type: k, picked: true }; go('add'); });
$('toWallet').onclick = () => go('wallet');
// let a mouse drag the wallet strip sideways (a finger already can)
{ const el = $('strip'); let x0 = null, s0 = 0;
  el.addEventListener('pointerdown', ev => { if (ev.pointerType !== 'mouse') return; x0 = ev.clientX; s0 = el.scrollLeft; delete el.dataset.dragged; });
  addEventListener('pointermove', ev => { if (x0 === null) return; const dx = ev.clientX - x0; if (Math.abs(dx) > 4) el.dataset.dragged = 1; el.scrollLeft = s0 - dx; });
  addEventListener('pointerup', () => { x0 = null; setTimeout(() => delete el.dataset.dragged, 0); }); }
$('toPlan').onclick = () => go('plan');
document.querySelectorAll('[data-hs]').forEach(b => b.onclick = () => { const [scr, m] = b.dataset.hs.split(':'); if (m) { sumMode = m; if (m === 'm') sumCycle = cyc(ST.today).start; } go(scr); });
function markHs(s) { document.querySelectorAll('[data-hs]').forEach(b => b.setAttribute('aria-pressed', b.dataset.hs === (s === 'sum' ? 'sum:' + sumMode : s))); }
document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => go(planFrom || 'wallet'));
const SICO = { Accounts: 'i-wallet', 'Credit cards': 'i-card', 'Monthly must-pay bills': 'i-bolt', Salary: 'i-in', Pockets: 'i-pig', Categories: 'i-tag', 'Starting balances': 'i-edit', Appearance: 'i-sun', Backup: 'i-save', 'How to use': 'i-list', People: 'i-user' };
document.querySelectorAll('#s-set .fold > h2').forEach(h => {
  const t = h.querySelector('.h'), wrap = document.createElement('div'); wrap.className = 'stxt';
  h.insertBefore(wrap, t); wrap.append(t); const sub = document.createElement('small'); sub.className = 'ssub'; wrap.append(sub);
  const ic = document.createElement('span'); ic.className = 'sico'; ic.innerHTML = `<svg class="i"><use href="#${SICO[t.dataset.en] || 'i-dot'}"/></svg>`; h.prepend(ic);
  h.onclick = () => { if ($('s-set').classList.contains('sub')) return; openFold(t.dataset.en); };
});
function closeSub() { $('s-set').classList.remove('sub'); document.querySelectorAll('#s-set .fold.open').forEach(x => x.classList.remove('open')); $('setBack').hidden = true; $('setTitle').textContent = tl('Settings', 'ตั้งค่า'); }
$('setBack').onclick = () => { closeSub(); scrollTo(0, 0); };
function setSubs() {
  const n = (k, en, th) => tl(`${k} ${en}`, `${k} ${th}`);
  const sub = { Accounts: liveAccts().map(acct).join(' · '), 'Credit cards': liveCards().length ? liveCards().map(acct).join(' · ') : tl('None', 'ไม่มี'),
    'Monthly must-pay bills': n((ST.bills || []).length, 'bills', 'รายการ'), Salary: tl(`Cycle from day ${payDay().day} · `, `รอบเริ่มวันที่ ${payDay().day} · `) + `${acct(ST.salaryTo)} → ${acct(ST.spendTo)}`,
    Pockets: n(ST.pots.filter(p => !p.arch).length, 'pockets', 'กอง'), Categories: n(ST.cats.filter(c => !c.arch).length, 'categories', 'หมวด'),
    People: (fl => fl.length ? fl.slice(0, 3).map(person).join(' · ') + (fl.length > 3 ? ` +${fl.length - 3}` : '') : tl('None yet', 'ยังไม่มี'))(friendList()),
    'Starting balances': tl('Fix a typo from day one', 'แก้เลขที่กรอกผิดตอนเริ่ม'), Appearance: { system: tl('Follows the phone', 'ตามเครื่อง'), light: tl('Light', 'สว่าง'), dark: tl('Dark', 'มืด') }[PREF.theme],
    'How to use': tl(`${window.HELP_ORDER.length} topics`, `${window.HELP_ORDER.length} หัวข้อ`),
    Backup: ST.lastBackup ? tl(`Last backup ${dly(ST.lastBackup)}`, `สำรองล่าสุด ${dly(ST.lastBackup)}`) : tl('No backup yet', 'ยังไม่เคยสำรอง') };
  document.querySelectorAll('#s-set .fold > h2').forEach(h => { h.querySelector('.ssub').textContent = sub[h.querySelector('.h').dataset.en] || ''; });
}
function openFold(en) { const h = [...document.querySelectorAll('#s-set .fold > h2 .h')].find(x => x.dataset.en === en); if (!h) return; closeSub(); h.closest('.fold').classList.add('open'); $('s-set').classList.add('sub'); $('setBack').hidden = false; $('setTitle').textContent = h.textContent; scrollTo(0, 0); }

// ---------- entry rows (shared by home and history) ----------
let openId = null;
// a 'treat' = debt you let go (saved as paid by the friend so their debt drops); older ones are known by their note
const isTreat = e => !!(e.settle && C.isPerson(e.from) && (e.treat || [`เลี้ยง${e.from.slice(7)}`, `Treat ${e.from.slice(7)}`].includes(e.note)));
function payTag(e) { const X = person(e.from.slice(7)); return isTreat(e) ? tl(`let go of ${X}'s debt`, `หักจากที่${X}ค้าง`) : e.settle ? tl(`paid by ${X} · off their debt`, `${X}ออกให้ · หักจากที่ค้าง`) : tl(`paid by ${X}`, `${X}ออกให้`); }
// last day each shop was used (from entries; paid-by-friend and pocket spends do not count, same as adding a shop)
function placeUsed() { const u = {}; for (const e of ST.entries) if (e.type === 'expense' && e.place && !C.isPot(e.from) && !C.isPerson(e.from)) { const k = e.place.toLowerCase(); if (!u[k] || e.date > u[k]) u[k] = e.date; } return u; }
function rowHTML(e) {
  const st = e.type === 'expense' && e.shares ? C.shareStatus(ST, e.id) : [], wait = st.some(s => s.left > 0);
  const tags = [e.type === 'expense' ? (C.isPerson(e.from) ? payTag(e) : acct(e.from)) : e.type === 'income' || e.type === 'credit' ? acct(e.to) : e.type === 'buy' ? acct(e.acct) : '', st.length ? st.map(s => s.p).join(', ') : ''].filter(Boolean);
  const meta = [e.type === 'expense' && label(e) !== cn(e.cat) ? cn(e.cat) : '', ...tags].filter(Boolean);
  return `<div class="hwrap"><button class="crow" data-id="${e.id}" aria-expanded="${openId === e.id}"><span class="dt">${String(+e.date.slice(8)).padStart(2, '0')} ${MN()[+e.date.slice(5, 7) - 1]}</span>
    <span class="nm"><span class="n1">${esc(labelN(e))}${wait ? `<span class="dotw" title="${esc(tl('waiting refund', 'รอเพื่อนคืน'))}"></span>` : ''}${e.pre || e.off ? `<span class="pill">${e.off ? tl('paid outside', 'จ่ายนอกแอป') : tl('not deducted', 'ไม่หักยอด')}</span>` : ''}</span>${meta.length ? `<em class="n2">${esc(meta.join(' · '))}</em>` : ''}</span>${e.pre || e.off ? money(e).replace('class="num ', 'class="num prev ') : money(e)}</button>
    ${openId === e.id ? detailHTML(e) : ''}</div>`;
}
// the payment that finished paying this statement (payments settle the oldest statement first)
function stmtPayment(card, close) {
  const st = C.statements(ST, null, card); let need = 0;
  for (const s of st) { need += s.total; if (s.close === close) break; }
  let cum = 0; for (const p of ST.entries.filter(x => x.type === 'transfer' && x.to === card).sort((a, b) => a.date.localeCompare(b.date))) { cum += p.amount; if (cum >= need) return p; }
  return null;
}
function detailHTML(e) {
  const ev = [], D = dl;
  if (e.type === 'expense') {
    ev.push({ at: e.date, ok: 1, k: tl('Paid', 'จ่าย'), v: `${D(e.date)} · ${esc(acct(e.from))} ฿${fm(e.amount)}` });
    if (e.pre || e.off) ev.push({ at: e.date, ok: 1, k: tl('Balances', 'ยอดในบัญชี/บัตร'), v: e.off ? tl('Paid outside the app, not deducted here', 'จ่ายนอกแอป ไม่หักยอดในแอป') : tl('Already in your starting balances, not deducted again', 'อยู่ในยอดตอนเริ่มใช้แล้ว ไม่หักซ้ำ') });
    else if (C.isCard(e.from)) {
      const s = C.cardStatementOf(ST, e.from, e.date), closed = ST.today > s.close, p = stmtPayment(e.from, s.close);
      const src = acct(p ? p.from : cardFrom(e.from));
      ev.push({ at: s.close, ok: closed, wait: !closed, k: tl('Card bill', 'บิลบัตร'), v: `${tl('closes', 'สรุปยอด')} ${D(s.close)}` });
      const stC = !p && closed && C.statements(ST, null, e.from).find(x => x.close === s.close);
      ev.push(p ? { at: p.date, ok: 1, k: tl(`Left ${src}`, `เงินออกจาก ${src}`), v: `${D(p.date)} · ${tl('bill paid', 'จ่ายบิลแล้ว')}` } : stC && stC.remaining === 0 ? { at: s.close, ok: 1, k: tl(`Left ${src}`, `เงินออกจาก ${src}`), v: tl('covered by refunds/cash back · nothing to pay', 'หักด้วยเงินคืนแล้ว ไม่ต้องจ่าย') } : { at: '9999', wait: 1, k: tl(`Left ${src}`, `เงินออกจาก ${src}`), v: `${tl('due', 'กำหนด')} ${D(s.due)}` });
    }
    if (e.bill) { const bl = (ST.bills || []).find(x => x.id === e.bill); if (bl) ev.push({ at: e.date, ok: 1, k: tl('Monthly bill', 'รายจ่ายประจำ'), v: esc(billName(bl)) }); }
    if (isTreat(e)) ev.push({ at: '9999', k: tl(`Treat ${person(e.from.slice(7))}`, `เลี้ยง${person(e.from.slice(7))}`), v: tl('let go of what they owed you', 'ยกยอดที่เขาค้างให้') });
    else if (C.isPerson(e.from) && e.settle) ev.push({ at: '9999', k: tl(`Paid by ${person(e.from.slice(7))}`, `${person(e.from.slice(7))}ออกให้`), v: tl('taken off what they owed you', 'หักจากที่เขาค้างคุณ') });
    else if (C.isPerson(e.from)) ev.push({ at: '9999', wait: 1, k: tl(`Owed to ${person(e.from.slice(7))}`, `ค้าง${person(e.from.slice(7))}`), v: tl('settled in the next transfer', 'จ่ายรวมในการโอนครั้งถัดไป') });
    for (const s of C.shareStatus(ST, e.id)) ev.push(s.left === 0 ? { at: s.paidOn, ok: 1, k: tl(`${s.p} paid back`, `${s.p} คืนแล้ว`), v: `${D(s.paidOn)} · ฿${fm(s.amount)}` }
      : { at: '9999', wait: 1, k: tl(`${s.p} still owes`, `${s.p} ยังค้าง`), v: `฿${fm(s.left)}${s.left < s.amount ? tl(` of ${fm(s.amount)}`, ` จาก ${fm(s.amount)}`) : ''}` });
  } else {
    if (e.type === 'credit') { const s = C.cardStatementOf(ST, e.to, e.date); ev.push({ at: e.date, ok: 1, k: tl('Card cash back', 'เงินคืนเข้าบัตร'), v: `${D(e.date)} · ${tl(`${acct(e.to)} owes ฿${fm(e.amount)} less`, `ยอด${acct(e.to)}ลดลง ฿${fm(e.amount)}`)} · ${tl('bill', 'บิลรอบ')} ${D(s.close)}` }); }
    else if (e.type === 'buy') ev.push({ at: e.date, ok: 1, k: tl('Bought', 'ซื้อ'), v: `${D(e.date)} · ${esc(e.name)} ${tl('with', 'ด้วยเงินใน')} ${esc(acct(e.acct))} ฿${fm(e.amount)} · ${tl('balance unchanged', 'ยอดเงินไม่เปลี่ยน')}` });
    else if (C.isPerson(e.from) && C.isCard(e.to)) { const s = C.cardStatementOf(ST, e.to, e.date); ev.push({ at: e.date, ok: 1, k: tl(`Repaid to ${acct(e.to)}`, `คืนเข้า${acct(e.to)}`), v: `${D(e.date)} · ${tl(`${acct(e.to)} owes ฿${fm(e.amount)} less`, `ยอด${acct(e.to)}ลดลง ฿${fm(e.amount)}`)} · ${tl('bill', 'บิลรอบ')} ${D(s.close)}` }); }
    else ev.push({ at: e.date, ok: 1, k: C.isPerson(e.from) ? tl('Friend paid back', 'เพื่อนคืนเงิน') : e.type === 'income' ? tl('Received', 'ได้รับ') : tl('Moved', 'โอน'), v: `${D(e.date)} · ${e.type === 'income' ? acct(e.to) : acct(e.from) + ' → ' + acct(e.to)} ฿${fm(e.amount)}` });
  }
  ev.sort((a, b) => (!!a.wait - !!b.wait) || String(a.at).localeCompare(String(b.at)));
  const info = [];
  if (e.type === 'expense' && e.shares) info.push([tl('My share', 'ส่วนของฉัน'), `฿${fm(C.myShare(e))} ${tl('of', 'จาก')} ฿${fm(e.amount)}`]);
  if (e.type === 'expense') { const c = cyc(e.date); info.push([tl('Budget cycle', 'รอบงบ'), `${dl(c.start)} – ${dl(c.end)}`]); if (C.isPot(e.from)) info.push([tl('Budget', 'งบ'), tl('Not counted, paid from a pocket', 'ไม่นับ จ่ายจากกอง')]); }
  if (e.note && (e.type === 'transfer' || e.type === 'buy' || e.type === 'credit' || e.place)) info.push([tl('Note', 'โน้ต'), esc(noteOf(e))]);
  return `<ol class="tl">${ev.map(x => `<li class="${x.ok ? 'ok' : x.wait ? 'wait' : ''}"><span>${x.k}</span><b>${x.v}</b></li>`).join('')}</ol>
    ${info.length ? '' : '<!--'}<div class="tinfo">${info.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>${info.length ? '' : '-->'}
    <div class="racts"><button class="act" data-edit="${e.id}">${tl('Edit', 'แก้ไข')}</button><button class="act danger" data-del="${e.id}">${tl('Delete', 'ลบ')}</button></div>`;
}
// ---------- ORDER WITHIN A DAY ----------
// "Order" on a day's header: every row gets a ≡ handle (drag from it, no long press) and ▲▼ as a fallback. Only the shown order changes.
let REORD = null;
function ordRowHTML(e, i, n) {
  const st = e.type === 'expense' && e.shares ? C.shareStatus(ST, e.id) : [];
  const tags = [e.type === 'expense' ? (C.isPerson(e.from) ? payTag(e) : acct(e.from)) : e.type === 'income' || e.type === 'credit' ? acct(e.to) : e.type === 'buy' ? acct(e.acct) : '', st.length ? st.map(s => s.p).join(', ') : ''].filter(Boolean);
  const meta = [e.type === 'expense' && label(e) !== cn(e.cat) ? cn(e.cat) : '', ...tags].filter(Boolean);
  return `<div class="orow" data-id="${e.id}"><span class="grip" aria-hidden="true">≡</span><span class="nm"><span class="n1">${esc(labelN(e))}</span>${meta.length ? `<em class="n2">${esc(meta.join(' · '))}</em>` : ''}</span>${money(e)}<span class="ud"><button type="button" data-mv="-1" ${i === 0 ? 'disabled' : ''} aria-label="${esc(tl('Move up', 'เลื่อนขึ้น'))}">▲</button><button type="button" data-mv="1" ${i === n - 1 ? 'disabled' : ''} aria-label="${esc(tl('Move down', 'เลื่อนลง'))}">▼</button></span></div>`;
}
// give the day's entries the new order: they share out the keys they already had, so other days and new entries are untouched
function setDayOrder(ids) {
  const list = ids.map(id => ST.entries.find(x => x.id === id)), keys = list.map(ordK).sort((a, z) => z - a);
  if (new Set(keys).size < keys.length) keys.forEach((k, i) => { keys[i] = Math.max(...list.map(x => x.id)) + keys.length - i; }); // never two the same
  list.forEach((e, i) => { e.ord = keys[i]; }); persist();
}
function bindOrder(root) {
  root.querySelectorAll('[data-ord]').forEach(b => b.onclick = () => { REORD = REORD === b.dataset.ord ? null : b.dataset.ord; openId = null; renderHist(); });
  const box = root.querySelector('.reord'); if (!box) return;
  const ids = () => [...box.querySelectorAll('.orow')].map(r => +r.dataset.id);
  box.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => { const id = +b.closest('.orow').dataset.id, l = ids(), i = l.indexOf(id), j = i + +b.dataset.mv;
    if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; setDayOrder(l); renderHist(); });
  box.querySelectorAll('.grip').forEach(g => g.onpointerdown = ev => {
    // nothing moves in the page while dragging (moving the row lost the finger on some phones): the row follows the finger,
    // the rows it passes slide out of the way, and the new order is saved when the finger lifts
    ev.preventDefault();
    const rows = [...box.querySelectorAll('.orow')], row = g.closest('.orow'), from = rows.indexOf(row), start = ev.clientY;
    const mids = rows.map(r => { const b = r.getBoundingClientRect(); return b.top + b.height / 2; }), h = row.offsetHeight;
    let to = from; row.classList.add('lift');
    const move = m => { const dy = m.clientY - start; row.style.transform = `translateY(${dy}px)`;
      const c = mids[from] + dy; to = mids.filter((y, i) => i !== from && y < c).length;
      rows.forEach((r, i) => { if (r === row) return; r.style.transform = from < to && i > from && i <= to ? `translateY(${-h}px)` : from > to && i >= to && i < from ? `translateY(${h}px)` : ''; }); };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      rows.forEach(r => { r.style.transform = ''; }); row.classList.remove('lift');
      if (to !== from) { const l = rows.map(r => +r.dataset.id); l.splice(to, 0, l.splice(from, 1)[0]); setDayOrder(l); }
      renderHist(); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  });
}
function bindRows(root) {
  root.querySelectorAll('.crow').forEach(b => b.onclick = () => { const id = +b.dataset.id; openId = openId === id ? null : id; render(); });
  root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => startEdit(+b.dataset.edit));
  root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    if (b.dataset.armed) { removeEntry(+b.dataset.del); openId = null; render(); return; }
    const ex = ST.entries.find(x => x.id === +b.dataset.del), back = ex && ex.shares ? C.shareStatus(ST, ex.id).reduce((t, x) => t + (x.amount - x.left), 0) : 0;
    b.dataset.armed = 1; b.textContent = back ? tl(`Friends already paid back ฿${fm(back)}; that stays. Tap again to delete`, `เพื่อนคืนมาแล้ว ฿${fm(back)} (รายการคืนยังอยู่) · แตะอีกครั้งเพื่อลบ`) : tl('Tap again to delete', 'แตะอีกครั้งเพื่อลบ');
  });
}

// ---------- ADD / EDIT ----------
const blankForm = () => ({ type: 'expense', amount: '', from: ST.spendTo, pot: '', cat: 'food', place: '', note: '', date: ST.today, split: [], custom: {}, to: ST.spendTo, incCat: 'salary', tFrom: ST.salaryTo, tTo: ST.spendTo, bill: '', editingId: null, confirmed: false });
let F = blankForm();
function startEdit(id, back) {
  const e = ST.entries.find(x => x.id === id); if (!e) return;
  F = { ...blankForm(), type: e.type, amount: (e.amount / 100).toFixed(2), date: e.date, note: noteOf(e) || '', editingId: id, back };
  if (e.type === 'expense') { Object.assign(F, { from: C.isPot(e.from) ? 'POT' : e.from, pot: C.isPot(e.from) ? e.from.slice(4) : '', cat: e.cat, place: e.place || '' });
    F.split = (e.shares || []).map(s => s.p); F.custom = Object.fromEntries((e.shares || []).map(s => [s.p, (s.amount / 100).toFixed(2)])); F.bill = e.bill || ''; F.potPay = e.potPay || ''; F.settle = !!e.settle; F.treat = !!e.treat; }
    F.pre = !!e.pre; F.off = !!e.off;
  if (e.type === 'income') Object.assign(F, { to: e.to, incCat: e.cat });
  if (e.type === 'credit') Object.assign(F, { type: 'income', to: e.to, incCat: '__credit' });
  if (e.type === 'transfer') Object.assign(F, { tFrom: e.from, tTo: e.to });
  if (e.type === 'buy') Object.assign(F, { type: 'transfer', tFrom: e.acct, tTo: BUY, buyName: e.name });
  go('add');
}
function sharesFor(total) {
  const n = F.split.length; if (!n || !(total > 0)) return [];
  const each = Math.floor(total / (n + 1));
  return F.split.map(p => ({ p, amount: F.custom[p] != null && F.custom[p] !== '' ? C.toSatang(F.custom[p]) : each }));
}
// back-dated: before the start day it always is; on the start day the user says so
const isPre = () => !!ST.startDate && C.isDate(F.date) && (F.date < ST.startDate || (F.date === ST.startDate && F.pre));
function buildEntry() { flushFriend(); if (F.type === 'transfer' && F.tTo === BUY) return buyEntry(); const e = buildEntry0(); if (isPre()) e.pre = true; else if (F.off && e.type === 'expense') e.off = true; return e; } // a paid-outside entry stays one when edited
function buildEntry0() {
  const amount = C.toSatang(F.amount);
  if (F.type === 'expense') {
    const from = F.from === 'POT' ? 'pot:' + F.pot : F.from;
    const e = { type: 'expense', date: F.date, amount, from, cat: F.cat, ...(F.settle && C.isPerson(from) ? { settle: true, ...(F.treat ? { treat: true } : {}) } : {}) };
    if (F.bill) e.bill = F.bill;
    if (F.potPay && C.isCard(from)) e.potPay = F.potPay; // a pocket pays this card spend back later
    const old = F.editingId && ST.entries.find(x => x.id === F.editingId); if (old && old.tag) e.tag = old.tag; // keep the payday link when editing
    if (F.place.trim()) e.place = F.place.trim(); if (F.note.trim()) e.note = F.note.trim();
    const sh = sharesFor(amount); if (sh.length) e.shares = sh;
    return e;
  }
  if (F.type === 'income' && F.incCat === '__repay') { const owed = Math.max(0, C.balances(ST)['person:' + F.repay] || 0); return { type: 'transfer', date: F.date, amount: Math.min(amount, owed || amount), from: 'person:' + F.repay, to: F.to, ...(F.note.trim() ? { note: F.note.trim() } : {}) }; }
  if (F.type === 'income' && F.incCat === '__credit') return { type: 'credit', date: F.date, amount, to: F.to, ...(F.note.trim() ? { note: F.note.trim() } : {}) };
  if (F.type === 'income') return { type: 'income', date: F.date, amount, to: F.to, cat: F.incCat, ...(F.note.trim() ? { note: F.note.trim() } : {}) };
  const old = F.editingId && ST.entries.find(x => x.id === F.editingId);
  return { type: 'transfer', date: F.date, amount, from: F.tFrom, to: F.tTo, ...(F.bill ? { bill: F.bill } : {}), ...((F.payBack || (old && old.back)) && C.isPot(F.tFrom) ? { back: true } : {}), ...(F.note.trim() ? { note: F.note.trim() } : {}) };
}
// lists keep the value being edited even if that account was removed since, so an old entry stays editable
const withCur = (list, cur) => (cur && !list.includes(cur) ? [...list, cur] : list);
const ACCTS_SPEND = () => withCur([...liveAccts().filter(k => !C.isInvest(ST, k)), ...liveCards(), 'POT'], F.from); // investments are moved with Transfer, never spent from
const ACCTS_MOVE = () => {
  const b = C.balances(ST), people = Object.keys(b).filter(k => C.isPerson(k) && b[k]).concat(friendList().map(p => 'person:' + p));
  return [...new Set([...liveAccts(), ...(b.DIME ? ['DIME'] : []), ...ST.pots.filter(p => !p.arch).map(p => 'pot:' + p.id), ...liveCards(), ...people, F.tFrom, F.tTo])].filter(a => a && a !== '__make');
};
function seg(el, items, cur, onPick) {
  const cls = el.classList.contains('chips') ? ' class="chip"' : '';
  el.innerHTML = items.map(([k, l]) => `<button type="button"${cls} aria-pressed="${k === cur}" data-k="${esc(k)}">${l}</button>`).join('');
  el.querySelectorAll('button').forEach(b => b.onclick = () => { onPick(b.dataset.k); F.confirmed = false; renderAdd(); });
}
function renderAdd() {
  $('addTitle').textContent = F.editingId ? tl('Edit entry', 'แก้ไขรายการ') : tl('New entry', 'จดรายการ');
  { const ce = $('cancelEdit'); ce.hidden = !F.editingId && F.back !== 'plan'; const [en, th] = F.editingId ? ['Cancel', 'ยกเลิก'] : ['‹ Back to plan', '‹ กลับไปแผน']; ce.dataset.en = en; ce.dataset.th = th; ce.textContent = tl(en, th); }
  seg($('etype'), [['expense', tl('Spend', 'จ่าย')], ['income', tl('Income', 'รับ')], ['transfer', tl('Move', 'โอน')]], F.type, k => { if (k !== F.type && !F.fromPlan) { F.amount = ''; PADFRESH = false; } F.type = k; F.picked = true; }); // a new tab starts empty so an amount can't slip into the wrong kind
  // a new spend starts on the keypad; editing, income, moves and "more details" use the full form
  const quick = (!F.editingId || (F.type === 'transfer' && F.tTo === BUY)) && !F.full;
  $('quick').hidden = !quick; $('full').hidden = quick;
  $('toQuick').hidden = !(F.full && !F.editingId);
  if (F !== padF) { padF = F; PAD = false; } // the keypad comes up only when the amount is tapped
  $('s-add').classList.toggle('padon', PAD && (quick || F.type !== 'expense' || !!F.editingId));
  if (quick) { renderQuick(); if (!F.dOpen) return; }
  $('amt').value = F.amount; $('date').value = F.date; $('note').value = F.note;
  { const pad = F.type !== 'expense' || !!F.editingId; // income, moves and every edit use the same keypad as Spend
    $('fSheetPad').hidden = !pad; $('fSheetPad').classList.toggle('off', !PAD); $('amt').readOnly = pad; $('amt').inputMode = pad ? 'none' : 'decimal';
    $('amt').classList.toggle('fresh', pad && PADFRESH); $('fAmtHint').hidden = !(pad && PADFRESH); // an edit's old amount waits, dimmed: the first digit replaces it
    if (pad) drawPad($('fPad'), renderAdd); }
  const onStart = ST.startDate && F.date === ST.startDate, before = ST.startDate && C.isDate(F.date) && F.date < ST.startDate;
  $('preRow').hidden = !onStart; $('pre').checked = !!F.pre;
  $('offRow').hidden = !(F.editingId && F.type === 'expense' && (F.off || F.wasOff)); $('offT').checked = !!F.off;
  $('preNote').hidden = !isPre();
  if (isPre()) $('preNote').textContent = tl(`Not deducted: before you started on ${dl(ST.startDate)}, so your starting balances already include it. It counts in this month's spending, bills paid and friends' debts, but no account or card balance changes.`,
    `ไม่หักยอด · ก่อนเริ่มใช้แอป (${dl(ST.startDate)}) ยอดในบัญชีที่กรอกตอนเริ่มหักไปแล้ว รายการนี้นับในสรุปรายจ่าย บิลที่จ่าย และเงินที่เพื่อนค้าง แต่ไม่หักเงินในบัญชีหรือบัตรซ้ำ`);
  const isX = F.type === 'expense', isI = F.type === 'income', isT = F.type === 'transfer';
  $('gFrom').hidden = !isX; $('gCat').hidden = !isX; $('gPlace').hidden = !isX; $('gSplit').hidden = !isX; $('gPot').hidden = !(isX && F.from === 'POT');
  $('gTo').hidden = !isI; $('gInc').hidden = !isI; $('gMove').hidden = !isT;
  { const show = isX && C.isCard(F.from) && ST.pots.some(p => !p.arch); $('gPotPay').hidden = !show;
    if (show) { seg($('potPayChips'), [['', tl('No', 'ไม่ใช่')], ...ST.pots.filter(p => !p.arch || p.id === F.potPay).map(p => [p.id, esc(pn(p))])], F.potPay || '', k => { F.potPay = k; });
      $('potPayHint').hidden = !F.potPay; $('potPayHint').textContent = potPayHint(); } }
  const bills = C.billStatus(ST, F.date && C.isDate(F.date) ? F.date : ST.today);
  $('gBill').hidden = !isX || !bills.length;
  if (isX) {
    const nPaid = bills.filter(x => !x.left && x.id !== F.bill).length, shownB = F.allBills ? bills : bills.filter(x => x.left || x.id === F.bill);
    seg($('billChips'), [...shownB.map(x => [x.id, `${esc(billName(x))} <span class="pill">${x.left ? fm0(x.left) : tl('paid', 'จ่ายแล้ว')}</span>`]), ...(nPaid && !F.allBills ? [['__paid', shownB.length ? tl(`Paid (${nPaid}) ›`, `ที่จ่ายแล้ว (${nPaid}) ›`) : tl(`All paid ✓ · show (${nPaid})`, `จ่ายครบแล้ว ✓ · ดู (${nPaid})`)]] : [])], F.bill, k => {
      if (k === '__paid') { F.allBills = true; return; }
      if (F.bill === k) { F.bill = ''; return; }
      const x = bills.find(y => y.id === k); F.bill = k; F.cat = x.cat; F.dCatSet = true;
      if (C.isPot(x.from)) { F.from = 'POT'; F.pot = x.from.slice(4); } else F.from = x.from;
      if (!F.amount && x.left) F.amount = (x.left / 100).toFixed(2);
    });
    seg($('srcs'), ACCTS_SPEND().map(a => [a, a === 'POT' ? tl('Pocket', 'กอง') : esc(acct(a))]), F.from, k => { F.from = k; if (k === 'POT' && !F.pot) F.pot = ST.pots.find(p => !p.arch).id; });
    const bal = C.balances(ST, { exclude: F.editingId });
    seg($('potChips'), ST.pots.filter(p => !p.arch).map(p => [p.id, `${esc(pn(p))} <span class="pill">${fm0(bal['pot:' + p.id] || 0)}</span>`]), F.pot, k => { F.pot = k; });
    const live = ST.cats.filter(c => !c.arch || c.id === F.cat), used = {};
    for (const x of ST.entries) if (x.type === 'expense') used[x.cat] = (used[x.cat] || 0) + 1;
    const top = [...live].sort((a, z) => (used[z.id] || 0) - (used[a.id] || 0) || live.indexOf(a) - live.indexOf(z)).slice(0, 5);
    if (!top.some(c => c.id === F.cat)) { const c = live.find(c => c.id === F.cat); if (c) top.push(c); } // added at the end: the other chips never jump under the finger
    const shown = F.allCats ? live : live.filter(c => top.includes(c)); // keep the user's own order
    seg($('cats'), [...shown.map(c => [c.id, esc(L === 'th' ? c.th : c.en)]), ...(live.length > 5 ? [['__more', F.allCats ? tl('Fewer', 'ย่อ') : tl(`More (${live.length - 5})`, `ดูหมวดเพิ่ม (${live.length - 5})`)]] : [])], F.cat, k => { if (k === '__more') F.allCats = !F.allCats; else { F.cat = k; F.dCatSet = true; F.catHand = true; } });
    const mb = $('cats').querySelector('[data-k="__more"]'); if (mb) { mb.classList.add('morec'); mb.setAttribute('aria-pressed', 'false'); }
    $('place').value = F.place;
    const q = F.place.trim().toLowerCase(), pUsed = placeUsed(), old = C.addDays(ST.today, -60);
    const hits = ST.places.filter(p => q ? p.n.toLowerCase().includes(q) : F.placeDel || (pUsed[p.n.toLowerCase()] || '') >= old)
      .sort((a, z) => (pUsed[z.n.toLowerCase()] || '').localeCompare(pUsed[a.n.toLowerCase()] || '')).slice(0, F.placeDel ? 30 : 5);
    $('placeChips').innerHTML = hits.map((p, i) => F.placeDel ? `<button type="button" class="chip del" data-i="${i}" aria-label="${esc(tl(`Remove ${p.n}`, `ลบ ${p.n}`))}">✕ ${esc(p.n)}</button>` : `<button type="button" class="chip" data-i="${i}" aria-pressed="${p.n.toLowerCase() === q}">${esc(p.n)}<span class="pill">${esc(cn(p.c))}</span></button>`).join('')
      + (ST.places.length ? `<button type="button" class="linkbtn pdel" id="placeDel">${F.placeDel ? tl('Done', 'เสร็จ') : tl('Remove shops', 'ลบร้าน')}</button>` : '');
    $('placeChips').querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const p = hits[+b.dataset.i];
      if (F.placeDel) { const before = ST.places; ST.places = ST.places.filter(x => x !== p); undoStack = () => { ST.places = before; }; persist(); toast(tl(`Removed ${p.n} from suggestions`, `ลบ ${p.n} ออกจากรายการแนะนำแล้ว`), true); renderAdd(); return; }
      F.place = p.n; if (!catPicked()) { F.cat = p.c; F.dCatSet = true; } renderAdd(); }); // a shop fills the category only when none was picked by hand
    if ($('placeDel')) $('placeDel').onclick = () => { F.placeDel = !F.placeDel; renderAdd(); };
    $('people').innerHTML = withCur(friendList(), null).concat(F.split.filter(p => !friendList().includes(p))).map(p => `<button type="button" class="chip" aria-pressed="${F.split.includes(p)}" data-p="${esc(p)}">${esc(p)}</button>`).join('') + `<button type="button" class="chip addf" id="newFriendChip">${tl('+ New friend', '+ เพื่อนใหม่')}</button>`;
    $('newFriendChip').hidden = !$('friendRow').hidden; $('newFriendChip').onclick = () => { $('friendRow').hidden = false; $('newFriendChip').hidden = true; $('newFriend').focus(); };
    $('people').querySelectorAll('button[data-p]').forEach(b => b.onclick = () => { const p = b.dataset.p; F.split = F.split.includes(p) ? F.split.filter(x => x !== p) : [...F.split, p]; delete F.custom[p]; F.confirmed = false; renderAdd(); });
    const total = C.toSatang(F.amount), sh = sharesFor(total);
    $('shares').hidden = !F.split.length;
    if (F.split.length && !(total > 0)) { $('shares').innerHTML = `<p class="qhint">${tl('Enter the amount first; then each share shows here (equal by default, tap a number to change it)', 'ใส่ยอดเงินก่อน แล้วส่วนของแต่ละคนจะขึ้นตรงนี้ (หารเท่ากันให้ก่อน แตะตัวเลขเพื่อแก้ได้)')}</p>`; } else {
    const mine = total > 0 ? total - sh.reduce((s, x) => s + (x.amount || 0), 0) : 0;
    $('shares').innerHTML = `<div class="ln"><span class="k">${tl('My share', 'ส่วนของฉัน')}<small>${tl('Counted as my spending', 'นับเป็นรายจ่ายของฉัน')}</small></span><b class="num ${mine < 0 ? 'neg' : ''}">${fm(mine)}</b></div>` +
      sh.map(s => `<div class="ln"><span class="k">${esc(s.p)}<small>${tl('Owes you', 'ต้องคืนคุณ')}</small></span><input class="field" type="number" inputmode="decimal" step="0.01" data-s="${esc(s.p)}" value="${Number.isNaN(s.amount) ? '' : (s.amount / 100).toFixed(2)}"></div>`).join('');
    $('shares').querySelectorAll('[data-s]').forEach(i => i.onchange = ev => { F.custom[i.dataset.s] = ev.target.value; F.confirmed = false; renderAdd(); }); }
  }
  if (isI) {
    fixIncTo();
    seg($('incTo'), withCur(F.incCat === '__credit' ? liveCards() : [...[...liveAccts(), ...(F.incCat === '__repay' && isRefund(F.repay) ? liveCards() : [])], ...incPots()], F.to).map(a => [a, esc(C.isPot(a) ? tl('Pocket ', 'กอง ') + acct(a) : acct(a))]), F.to, k => { F.to = k; });
    seg($('incCats'), [...ST.incCats.filter(c => !c.arch || c.id === F.incCat).map(c => [c.id, esc(L === 'th' ? c.th : c.en)]), ...(liveCards().length || F.incCat === '__credit' ? [['__credit', esc(tl('Card cash back', 'เงินคืนเข้าบัตร'))]] : [])], F.incCat, k => { F.incCat = k; renderAdd(); });
    $('hoursRow').hidden = F.incCat !== 'side' || !ST.helpRate;
    $('hoursLbl').textContent = tl(`Hours × ฿${fm0(ST.helpRate)}`, `ชั่วโมง × ฿${fm0(ST.helpRate)}`);
    if (document.activeElement !== $('hours')) $('hours').value = F.hours || '';
  }
  if (isT) {
    const opt = a => `<option value="${esc(a)}">${esc(acct(a))}${C.isCard(a) ? ' (' + tl('pay bill', 'จ่ายบิล') + ')' : ''}</option>`;
    $('tFrom').innerHTML = ACCTS_MOVE().filter(a => !C.isCard(a)).map(opt).join(''); $('tTo').innerHTML = ACCTS_MOVE().map(opt).join('');
    $('tFrom').value = F.tFrom; $('tTo').value = F.tTo;
  }
  // routing preview + validation
  const e = buildEntry(), v = Number.isFinite(e.amount) && e.amount > 0 ? C.validate(ST, e, { editingId: F.editingId }) : { ok: false, errors: [], warnings: [] };
  const rows = [], r = (k, val) => rows.push(`<div class="ln"><span class="k">${k}</span><b>${val}</b></div>`);
  if (isX && e.amount > 0) {
    const c = cyc(e.date); r(tl('Budget cycle', 'รอบงบ'), C.isPot(e.from) ? tl('Not counted (pocket)', 'ไม่นับ (จ่ายจากกอง)') : `${dl(c.start)} – ${dl(c.end)}`);
    if (e.pre || e.off) {}
    else if (C.isCard(e.from)) { const s = C.cardStatementOf(ST, e.from, e.date), src = esc(acct(cardFrom(e.from)));
      r(tl('Card bill', 'บิลบัตร'), `${tl('closes', 'สรุปยอด')} ${dly(s.close)}`); r(tl(`Leaves ${src}`, `เงินออกจาก ${src}`), `${tl('by', 'ภายใน')} ${dly(s.due)}`); }
    else if (C.isPerson(e.from)) r(e.settle ? tl('Paid by', 'ออกให้โดย') : tl('Owed', 'ค้างจ่าย'), esc(person(e.from.slice(7))) + (e.settle ? tl(' · taken off their debt', ' · หักจากที่ค้างคุณ') : ''));
    else r(tl('Leaves', 'เงินออกจาก'), `${esc(acct(e.from))} · ${dl(e.date)}`);
    if (e.bill) { const x = bills.find(y => y.id === e.bill); if (x) r(tl('Monthly bill', 'รายจ่ายประจำ'), tl(`${esc(billName(x))} · no longer set aside`, `${esc(billName(x))} · เลิกกันเงินส่วนนี้`)); }
    if (e.shares) r(tl('Friends owe you', 'เพื่อนต้องคืน'), '฿' + fm(C.sharesTotal(e)));
  }
  if ((e.pre || e.off) && e.amount > 0) r(tl('Balances', 'ยอดในบัญชี/บัตร'), tl('unchanged (not deducted)', 'ไม่เปลี่ยน (ไม่หักยอด)'));
  if (isT && e.amount > 0) r(tl('Moves', 'โอน'), `${esc(acct(e.from))} → ${esc(acct(e.to))}`);
  if (isI && e.amount > 0) r(tl('Goes to', 'เข้า'), esc(acct(e.to)));
  $('where').innerHTML = rows.length ? `<h3><svg class="i" style="width:16px;height:16px"><use href="#i-route"/></svg>${tl('Where this goes', 'รายการนี้ไปที่ไหน')}</h3>${rows.join('')}` : '';
  $('where').hidden = !rows.length;
  // what Safe to spend becomes once this is saved
  if (v.ok && e.amount > 0) { const st = { ...ST, entries: [...ST.entries.filter(x => x.id !== F.editingId), { ...e, id: -1 }] };
    const now = mainLeft(ST), then = mainLeft(st);
    $('afterLbl').innerHTML = then === now ? tl('What you can spend stays the same', 'ยอดใช้ได้ไม่เปลี่ยน') : `${tl('Left to spend after this', 'หลังจดแล้วรอบนี้ใช้ได้อีก')} <b class="num ${then < 0 ? 'neg' : ''}">${then < 0 ? '−' : ''}฿${fm(Math.abs(then))}</b>`;
  } else $('afterLbl').textContent = '';
  const mo = $('moreBox'); if (!mo.dataset.bound) { mo.dataset.bound = 1; mo.ontoggle = () => { F.more = mo.open; }; }
  mo.hidden = !isX && !isI && !isT; $('moreHint').textContent = isX ? tl('place · note · friends', 'ร้าน · โน้ต · ออกให้เพื่อน') : tl('note', 'โน้ต');
mo.open = !!(F.more || F.place.trim() || F.note.trim() || F.split.length);
  $('msgs').innerHTML = v.errors.map(x => `<div class="msg err">${esc(tr(x.msg))}</div>`).join('') + v.warnings.map(x => `<div class="msg warn">${esc(tr(x.msg))}</div>`).join('');
  $('save').disabled = !v.ok;
  const W = v.ok && v.warnings.length; $('save').classList.toggle('warnbtn', !!W);
  $('warnBack').hidden = !(W && F.fromWarn && !F.editingId);
  $('save').textContent = W ? (F.editingId ? tl(`Yes, save changes ฿${fm(e.amount)}`, `ใช่ บันทึกการแก้ไข ฿${fm(e.amount)}`) : v.warnings.some(x => /^Salary .+ is already recorded this cycle/.test(x.msg)) ? tl(`Yes, record salary again ฿${fm(e.amount)}`, `ใช่ จดเงินเดือนซ้ำ ฿${fm(e.amount)}`) : tl(`Yes, save ฿${fm(e.amount)}`, `ใช่ บันทึก ฿${fm(e.amount)}`)) : F.editingId ? tl('Save changes', 'บันทึกการแก้ไข') : tl('Save entry', 'บันทึก');
  if (!v.ok && !(e.amount > 0)) $('save').textContent = tl('Enter an amount first', 'ใส่จำนวนเงินก่อน');
}
$('amt').oninput = ev => { F.amount = ev.target.value; F.confirmed = false; renderAdd(); $('amt').focus(); };
$('offT').onchange = ev => { F.wasOff = true; F.off = ev.target.checked; renderAdd(); };
$('pre').onchange = ev => { F.pre = ev.target.checked; F.confirmed = false; renderAdd(); };
$('date').oninput = ev => { F.date = ev.target.value; F.confirmed = false; renderAdd(); };
$('note').oninput = ev => { F.note = ev.target.value; };
$('hours').oninput = ev => { F.hours = ev.target.value; const h = Number(F.hours); F.amount = h > 0 ? (Math.round(h * ST.helpRate) / 100).toFixed(2) : ''; F.confirmed = false; renderAdd(); };
$('place').oninput = ev => { F.place = ev.target.value; const p = ST.places.find(x => x.n.toLowerCase() === F.place.trim().toLowerCase()); if (p && !catPicked()) { F.cat = p.c; F.dCatSet = true; } renderAdd(); $('place').focus(); };
// a typed name counts even if "Add" was never tapped (on Enter, leaving the box, Done or Save)
function flushFriend() { const v = $('newFriend').value.trim(); if (!v) return false;
  if (!friendList().includes(v)) { ST.people.push(v); persist(); }
  if (!F.split.includes(v)) F.split.push(v); $('newFriend').value = ''; return true; }
$('newFriend').onchange = () => { if (flushFriend()) { F.confirmed = false; renderAdd(); } };
$('newFriend').onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); $('newFriend').blur(); } };
$('addFriend').onclick = () => {
  const v = $('newFriend').value.trim(); if (!v) { $('newFriend').focus(); return; }
  if (!friendList().includes(v)) { ST.people.push(v); persist(); }
  if (!F.split.includes(v)) F.split.push(v);
  $('newFriend').value = ''; F.confirmed = false; renderAdd();
};
$('tFrom').onchange = ev => { F.tFrom = ev.target.value; renderAdd(); };
$('tTo').onchange = ev => { F.tTo = ev.target.value; renderAdd(); };

// ---------- keypad quick entry ----------
const CAT_ICO = { food: 'i-food', fuel: 'i-fuel', power: 'i-bolt', rent: 'i-home', car: 'i-route' };
const fmAmt = v => { if (!v) return '0'; const [a, b] = v.split('.'); return Number(a || 0).toLocaleString('en-US') + (b !== undefined ? '.' + b : ''); };
function sheet(title, items, cur, onPick, extra = '') {
  $('qsT').textContent = title;
  items = items.filter(([k]) => k !== BUY || title === tl('To', 'ไปที่')); // the buy marker is never an account to pick
  $('qsRow').innerHTML = items.map(([k, l]) => k === '' ? `<p class="qsgrp">${esc(l)}</p>` : `<button type="button" class="chip" aria-pressed="${k === cur}" data-k="${esc(k)}">${esc(l)}</button>`).join('');
  $('qsExtra').innerHTML = extra; $('qSheet').hidden = false; PAD = false; $('qSheetPad').classList.add('off'); $('fSheetPad').classList.add('off'); $('s-add').classList.remove('padon');
  $('qsRow').querySelectorAll('button').forEach(b => b.onclick = () => { onPick(b.dataset.k); });
}
const closeSheet = () => { $('qSheet').hidden = true; renderAdd(); };
$('qsDone').onclick = closeSheet;
$('qSheet').onclick = ev => { if (ev.target === $('qSheet')) closeSheet(); };
// one keypad for every entry type: edits F.amount, then redraws
const LEDGER_OPEN = new Set();
let PAD = true, padF = null; // keypad sheet open?
let PADFRESH = false; // a kept or prefilled amount: the first digit typed replaces it
function setPad(open) { if (open && F.type === 'transfer' && F.tTo === MK) return; PAD = open; renderAdd(); }
// the keypad is built once and kept: rebuilding it on every key destroyed the button under the finger and made iPhone Safari scroll the page
// while the keypad is open, add only as much room under the page as the keypad really covers (was a fixed 340px, which made the page draggable for nothing)
function fitPad() {
  const sa = $('s-add'); sa.style.setProperty('--padb', '0px');
  if (!sa.classList.contains('padon')) return;
  const sh = !$('fSheetPad').hidden && !$('fSheetPad').classList.contains('off') ? $('fSheetPad') : $('qSheetPad');
  const last = [$('qSave'), $('save')].find(b => b.offsetParent); if (!last) return;
  // the page must scroll far enough to lift Save above the keypad; add only what the page can't already scroll
  const need = last.getBoundingClientRect().bottom + window.scrollY - (window.innerHeight - sh.offsetHeight) + 12;
  const canScroll = document.documentElement.scrollHeight - window.innerHeight;
  sa.style.setProperty('--padb', Math.max(0, Math.ceil(need - canScroll)) + 'px');
}
if (window.visualViewport) visualViewport.addEventListener('resize', () => requestAnimationFrame(fitPad));
function drawPad(el, after) {
  el._after = after; fitPad();
  if (el.dataset.lang === L) return;
  el.dataset.lang = L;
  el.innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map(k => `<button type="button" class="${k === 'del' ? 'fn' : ''}" data-k="${k}" aria-label="${k === 'del' ? tl('Delete', 'ลบ') : k}">${k === 'del' ? '<svg class="i" viewBox="0 0 24 24" style="width:24px;height:24px"><path d="M9 5h11v14H9l-6-7zM12 9l5 6M17 9l-5 6"/></svg>' : k}</button>`).join('');
  el.onclick = ev => { const b = ev.target.closest('button[data-k]'); if (!b) return;
    let v = F.amount || ''; const k = b.dataset.k;
    if (PADFRESH && k !== 'del') v = ''; if (PADFRESH && k === 'del') v = v.replace(/\.0*$/, '').replace(/(\.\d*?)0+$/, '$1'); PADFRESH = false; // ⌫ on 430.00 takes a real digit (43), not the .00
    if (k === 'del') v = v.slice(0, -1);
    else if (k === '.') { if (!v.includes('.')) v = (v || '0') + '.'; }
    else { if (v.includes('.') && v.split('.')[1].length >= 2) return; if (v.replace('.', '').length >= 9) return; v = v === '0' ? k : v + k; }
    F.amount = v; F.confirmed = false; el._after();
  };
}
function renderQuick() {
  if (F.type !== 'expense') return renderQuickIO();
  $('qCats').hidden = false; $('qTo').hidden = true; $('qMore').hidden = false;
  $('qv').textContent = fmAmt(F.amount); $('qv').classList.toggle('fresh', PADFRESH); $('qAmtHint').hidden = !PADFRESH;
  const amt = C.toSatang(F.amount || 0), now = mainLeft(ST);
  const live = ST.cats.filter(c => !c.arch), used = {};
  for (const x of ST.entries) if (x.type === 'expense') used[x.cat] = (used[x.cat] || 0) + 1;
  const top = [...live].sort((a, z) => (used[z.id] || 0) - (used[a.id] || 0) || live.indexOf(a) - live.indexOf(z)).slice(0, live.length > 8 ? 7 : 8);
  if (amt > 0) {
    const e = buildEntry(); e.cat = (top[0] || {}).id;
    const then = mainLeft({ ...ST, entries: [...ST.entries, { ...e, id: -1 }] });
    $('qAfter').innerHTML = then === now ? tl('What you can spend stays the same', 'ยอดใช้ได้ไม่เปลี่ยน') : `${tl('Left to spend after this', 'หลังจดแล้วรอบนี้ใช้ได้อีก')} <b class="num ${then < 0 ? 'neg' : ''}">${then < 0 ? '−' : ''}฿${fm(Math.abs(then))}</b>`;
  } else $('qAfter').innerHTML = `${tl('Left to spend this cycle', 'รอบนี้ใช้ได้อีก')} <b class="num">${now < 0 ? '−' : ''}฿${fm(Math.abs(now))}</b>`;
  const fromName = F.from === 'POT' ? (F.pot && potOf(F.pot) ? pn(potOf(F.pot)) : tl('Pocket', 'กอง')) : acct(F.from);
  $('qFrom').innerHTML = `${tl('Paid with', 'จ่ายด้วย')} <b>${esc(fromName)}</b>`;
  { const show = C.isCard(F.from) && ST.pots.some(p => !p.arch); $('qPotPay').hidden = !show;
    if (show) $('qPotPay').innerHTML = F.potPay ? `${tl('From pocket', 'เงินจากกอง')} <b>${esc(pn(potOf(F.potPay) || { n: F.potPay }))}</b>` : tl('Money from a pocket? No', 'เงินจากกองไหม? ไม่ใช่'); }
  const dLbl = F.date === ST.today ? tl('Today', 'วันนี้') : F.date === C.addDays(ST.today, -1) ? tl('Yesterday', 'เมื่อวาน') : dl(F.date);
  $('qDate').innerHTML = `${tl('Date', 'วันที่')} <b>${esc(dLbl)}</b>${isPre() ? ' · ' + tl('not deducted', 'ไม่หักยอด') : ''}`;
  { const bl = F.bill && C.billStatus(ST, ST.today).find(x => x.id === F.bill), got = [bl ? billName(bl) : '', F.place.trim(), F.split.length ? tl('split: ', 'หาร: ') + (C.toSatang(F.amount || 0) > 0 ? sharesFor(C.toSatang(F.amount)).map(x => `${x.p} ${fm0(x.amount)}`).join(', ') + tl(' · me ', ' · ฉัน ') + fm0(C.toSatang(F.amount) - sharesFor(C.toSatang(F.amount)).reduce((t, x) => t + x.amount, 0)) : F.split.join(', ')) : '', F.note.trim() ? tl('note', 'โน้ต') : ''].filter(Boolean);
    $('qMore').innerHTML = got.length ? `<b>${esc(got.join(' · '))}</b>` : tl('+ Details: bill, shop, note, friends', '+ รายละเอียด: บิล ร้าน โน้ต เพื่อน'); }
  const picked = F.qcat && live.some(c => c.id === F.qcat) ? F.qcat : F.bill && F.cat && !F.qcat ? F.cat : ''; // a bill brings its own category, even one not shown as a tile
  $('qHint').textContent = !amt ? tl('Tap the amount to type it, then pick a category', 'แตะที่ยอดเงินเพื่อใส่ตัวเลข แล้วเลือกหมวด') : !picked ? tl('Pick a category', 'เลือกหมวด') : tl('Check, then tap Save', 'ตรวจแล้วกดบันทึก');
  $('qCats').classList.toggle('ready', amt > 0 && !picked);
  const ok = amt > 0 && picked; $('qSave').disabled = !ok;
  $('qSave').textContent = ok ? tl(`Save ${cn(picked)} ฿${fm(amt)}`, `บันทึก ${cn(picked)} ฿${fm(amt)}`) : tl('Save', 'บันทึก');
  { const pc = picked && !top.some(c => c.id === picked) && live.find(c => c.id === picked); if (pc) top[top.length - 1] = pc; } // keep a pick from "Others" visible (a bill's own category may not be in the list)
  $('qCats').innerHTML = top.map(c => `<button type="button" class="qcat" aria-pressed="${c.id === picked}" data-c="${esc(c.id)}"><svg class="i"><use href="#${CAT_ICO[c.id] || 'i-tag'}"/></svg><span>${esc(L === 'th' ? c.th : c.en)}</span></button>`).join('') +
    (live.length > top.length ? `<button type="button" class="qcat qmore" data-c="__more"><svg class="i"><use href="#i-list"/></svg><span>${tl('More', 'เพิ่มเติม')}</span></button>` : '');
  $('qCats').querySelectorAll('button').forEach(b => b.onclick = () => {
    if (b.dataset.c === '__more') return sheet(tl('Other categories', 'หมวดอื่นๆ'), live.filter(c => !top.includes(c)).map(c => [c.id, L === 'th' ? c.th : c.en]), picked, k => { F.qcat = k; closeSheet(); PAD = false; renderAdd(); });
    F.qcat = F.qcat === b.dataset.c ? '' : b.dataset.c; if (F.qcat && C.toSatang(F.amount || 0) > 0) return setPad(false); renderQuick();
  });
  $('qSheetPad').classList.toggle('off', !PAD);
  drawPad($('qPad'), renderQuick);
}
document.querySelectorAll('.padok').forEach(b => b.onclick = () => setPad(false));
// Save stays in one place above the keypad (owner's choice, beta 75); the keypad has no Save copy
document.querySelector('.qamt').onclick = () => setPad(true);
$('amt').closest('.amtwrap').addEventListener('click', () => { if ($('amt').readOnly) setPad(true); }); // the whole amount card opens the keypad, not only the digits
const dateLbl = () => `${tl('Date', 'วันที่')} <b>${esc(F.date === ST.today ? tl('Today', 'วันนี้') : F.date === C.addDays(ST.today, -1) ? tl('Yesterday', 'เมื่อวาน') : dl(F.date))}</b>${isPre() ? ' · ' + tl('not deducted', 'ไม่หักยอด') : ''}`;
const owedToMe = () => Object.entries(C.safeToSpend(ST, ST.today).people).filter(([, v]) => v > 0);
// Income and Move: same layout as Spend (amount, chips, choices, save)
// MAKE split: one save = one move per pocket (same date, same group id)
const MK = '__make', mkName = () => tl('MAKE · split into pockets', 'MAKE · แบ่งเข้ากอง');
const splitPots = () => ST.pots.filter(p => !p.arch);
const splitEntries = () => splitPots().map(p => ({ p, v: String((F.potSplit || {})[p.id] || '').trim() === '' ? 0 : C.toSatang(F.potSplit[p.id]) }))
  .filter(x => x.v !== 0).map(x => ({ type: 'transfer', date: F.date, amount: x.v, from: F.tFrom, to: 'pot:' + x.p.id, ...(F.note.trim() ? { note: F.note.trim() } : {}) }));
function checkSplit() { const list = splitEntries();
  if (list.some(e => !(e.amount > 0))) return { list, err: tl('Amounts must be more than 0', 'ยอดต้องมากกว่า 0') };
  if (!list.length) return { list, err: tl('Enter an amount for at least one pocket', 'ใส่เงินอย่างน้อย 1 กอง') };
  if (C.isPot(F.tFrom)) return { list, err: tl('Pick an account to move from', 'เลือกบัญชีต้นทาง') };
  let st = ST, warn = ''; for (const e of list) { const v = C.validate(st, e); if (!v.ok) return { list, err: tr(v.errors[0].msg) }; if (!warn && v.warnings.length) warn = tr(v.warnings[0].msg); st = { ...st, entries: [...st.entries, { ...e, id: -1 - st.entries.length }] }; }
  return { list, err: '', warn }; }
function paintSplit() { const { list, err, warn } = checkSplit(), sum = list.reduce((a, e) => a + (e.amount > 0 ? e.amount : 0), 0);
  const R = F.potRoom, rb = $('qCats').querySelector('.room');
  if (R && rb) { const used = R.done + sum, left = R.room - used; rb.classList.toggle('over', left < 0);
    rb.innerHTML = `<div><span>${tl('Salary after bills and budgets', 'เงินเดือนหลังบิลและงบหมวด')}</span><b>${R.room < 0 ? '−' : ''}${fm0(Math.abs(R.room))}</b></div>
      <div><span>${tl('Into pockets', 'ใส่ในกองแล้ว')}${R.done ? ' ' + tl(`(${fm0(R.done)} recorded before)`, `(จดไปก่อนแล้ว ${fm0(R.done)})`) : ''}</span><span>−${fm0(used)}</span></div>
      <div class="t"><b>${left < 0 ? tl('Over by', 'เกินไป') : tl('Left to split', 'เหลือแบ่งได้อีก')}</b><b>${fm0(Math.abs(left))}</b></div>
      <small>${fm0(R.sal)} − ${tl('bills', 'บิล')} ${fm0(R.bills)} − ${tl('budgets', 'งบหมวด')} ${fm0(R.sal - R.bills - R.room)}</small>`; }
  $('qv').textContent = fmAmt(sum ? (sum / 100).toFixed(2) : '');
  $('qHint').textContent = err || (warn ? '⚠ ' + warn : tl('Check each pocket, then tap Save', 'ตรวจยอดแต่ละกอง แล้วกดบันทึก'));
  $('qSave').disabled = !!err; $('qSave').textContent = err ? tl('Save', 'บันทึก') : tl(`Save ${list.length} moves ฿${fm(sum)}`, `บันทึก ${list.length} รายการ ฿${fm(sum)}`); }
function renderSplit() {
  $('qFrom').innerHTML = `${tl('From', 'จาก')} <b>${esc(acct(F.tFrom))}</b>`; $('qTo').hidden = false; $('qTo').innerHTML = `${tl('To', 'ไป')} <b>${esc(mkName())}</b>`;
  $('qDate').innerHTML = dateLbl(); $('qMore').hidden = false; $('qMore').innerHTML = F.note.trim() ? `<b>${tl('Note', 'โน้ต')}: ${esc(F.note.trim())}</b>` : tl('+ Note', '+ โน้ต');
  $('qAfter').innerHTML = F.fromPlan ? `<span class="pill">${tl('From the salary plan', 'จากแผนเงินเดือน')}</span>` : '';
  const bal = C.balances(ST);
  $('qCats').hidden = false; $('qCats').classList.remove('ready');
  $('qCats').innerHTML = `<div class="qsplit">${F.potRoom ? '<div class="room" aria-live="polite"></div>' : ''}<p class="qhint">${tl('Amount for each pocket · changes here are for this time only', 'ใส่เงินแต่ละกอง · แก้ตรงนี้มีผลครั้งนี้เท่านั้น')}</p>` + splitPots().map(p => `<label class="pp"><span>${esc(pn(p))}<small>${tl('now', 'ตอนนี้มี')} ฿${fm0(bal['pot:' + p.id] || 0)}</small>${F.potPlan ? `<small data-spl="${esc(p.id)}"></small>` : ''}</span><input class="field" type="number" inputmode="decimal" min="0" step="0.01" data-sp="${esc(p.id)}" value="${esc((F.potSplit || {})[p.id] || '')}" placeholder="0" aria-label="${esc(pn(p))}"></label>`).join('') + `</div>`;
  // from the plan: dashed box = the plan's amount, solid = typed here (this time only), ↺ puts the plan's amount back
  const mark = i => { if (!F.potPlan) return; const id = i.dataset.sp, pv = F.potPlan[id] || '', cur = String(i.value).trim(), n = x => x === '' ? 0 : C.toSatang(x) || 0, lab = $('qCats').querySelector(`[data-spl="${CSS.escape(id)}"]`);
    const same = n(cur) === n(pv); i.classList.toggle('pl', same && !!pv); lab.classList.toggle('ed', !same);
    lab.innerHTML = !same ? `${tl('Typed here', 'แก้เอง')} · <button type="button" class="rs" data-rs="${esc(id)}">↺ ${tl('plan', 'แผน')} ${fm0(n(pv))}</button>` : pv ? tl('From the plan', 'ตามแผน') : tl('Not in the plan', 'ไม่มีในแผน');
    const r = lab.querySelector('[data-rs]'); if (r) { r.onpointerdown = e => e.preventDefault(); r.onclick = e => { e.preventDefault(); i.value = pv; (F.potSplit ||= {})[id] = pv; mark(i); paintSplit(); }; } };
  $('qCats').querySelectorAll('[data-sp]').forEach(i => { mark(i); i.oninput = () => { (F.potSplit ||= {})[i.dataset.sp] = i.value; mark(i); paintSplit(); }; });
  PAD = false; $('s-add').classList.remove('padon'); paintSplit(); $('qSheetPad').classList.add('off');
}
const potPayHint = () => tl('Nothing moves now. You will be reminded to move it back from MAKE before paying the card.', 'ตอนนี้ยังไม่โอน · แอปจะเตือนให้โอนคืนจาก MAKE ก่อนจ่ายบัตร');
$('qPotPay').onclick = () => sheet(tl('Is this money from a pocket?', 'เงินนี้มาจากกองไหม?'), [['__none', tl('No', 'ไม่ใช่')], ...ST.pots.filter(p => !p.arch).map(p => [p.id, pn(p)])], F.potPay || '__none', k => { F.potPay = k === '__none' ? '' : k; closeSheet(); if (F.potPay) toast(potPayHint()); });
// a stock or fund bought with cash already in an investment account: recorded, moves no money
const BUY = '__buy', buyLabel = () => tl('Buy a stock/fund', 'ซื้อหุ้น/กองทุน');
const buyEntry = () => ({ type: 'buy', date: F.date, amount: C.toSatang(F.amount || 0), acct: F.tFrom, name: String(F.buyName || '').trim() });
function renderBuy() {
  const h = C.holdings(ST, F.tFrom, { exclude: F.editingId }), e = buyEntry(), ok0 = e.amount > 0 && e.name;
  $('qv').textContent = fmAmt(F.amount); $('qv').classList.toggle('fresh', PADFRESH); $('qAmtHint').hidden = !PADFRESH;
  $('qFrom').innerHTML = `${tl('From', 'จาก')} <b>${esc(acct(F.tFrom))}</b>`; $('qTo').hidden = false; $('qTo').innerHTML = `<b>${esc(buyLabel())}</b>`;
  $('qDate').innerHTML = dateLbl(); $('qMore').hidden = true; $('qPotPay').hidden = true;
  $('qAfter').innerHTML = tl(`${acct(F.tFrom)} balance does not change · cash not used yet ฿${fm(Math.max(0, h.cash))}`, `ยอดเงิน ${acct(F.tFrom)} ไม่เปลี่ยน · เงินสดยังไม่ได้ซื้อ ฿${fm(Math.max(0, h.cash))}`);
  const names = [...new Set(ST.entries.filter(x => x.type === 'buy' && x.acct === F.tFrom).map(x => x.name.trim()))].slice(-8);
  $('qCats').hidden = false; $('qCats').classList.remove('ready');
  $('qCats').innerHTML = `<div class="qbuy"><span>${tl('Stock/fund name', 'ชื่อหุ้น/กองทุน')}</span>${names.length ? `<div class="chips">${names.map(n => `<button type="button" class="chip" aria-pressed="${n.toLowerCase() === String(F.buyName || '').trim().toLowerCase()}" data-bn="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}<input class="note" id="qBuyName" autocomplete="off" placeholder="${tl('e.g. Apple', 'เช่น Apple')}" value="${esc(F.buyName || '')}"></div>`;
  $('qCats').querySelectorAll('[data-bn]').forEach(b => b.onclick = () => { F.buyName = b.dataset.bn; renderAdd(); });
  $('qBuyName').oninput = ev => { F.buyName = ev.target.value; paintBuy(); };
  paintBuy();
  $('qSheetPad').classList.toggle('off', !PAD); drawPad($('qPad'), renderQuick);
}
function paintBuy() { const e = buyEntry(), v = e.amount > 0 && e.name ? C.validate(ST, e, { editingId: F.editingId }) : null;
  $('qHint').textContent = !(e.amount > 0) ? tl('Tap the amount to type it', 'แตะที่ยอดเงินเพื่อใส่ตัวเลข') : !e.name ? tl('Type or pick the name', 'พิมพ์หรือเลือกชื่อหุ้น') : !v.ok ? tr(v.errors[0].msg) : v.warnings.length ? '⚠ ' + tr(v.warnings[0].msg) : tl('Check, then tap Save', 'ตรวจแล้วกดบันทึก');
  const ok = !!(v && v.ok); $('qSave').disabled = !ok; $('qSave').textContent = ok ? tl(`Save purchase ${e.name} ฿${fm(e.amount)}`, `บันทึกการซื้อ ${e.name} ฿${fm(e.amount)}`) : tl('Save', 'บันทึก'); }
function saveBuy() { const e = buyEntry(), v = C.validate(ST, e, { editingId: F.editingId }); if (!v.ok) { toast(tr(v.errors[0].msg)); return; }
  if (v.warnings.length && !F.confirmed) { F.confirmed = true; toast(tl('Check the warning, then tap Save again', 'ตรวจคำเตือน แล้วกดบันทึกอีกครั้ง')); return; }
  // same stock typed another way (apple / Apple) keeps the first spelling
  const same = ST.entries.find(x => x.type === 'buy' && x.acct === e.acct && x.name.trim().toLowerCase() === e.name.toLowerCase()); if (same) e.name = same.name.trim();
  const ed = F.editingId; commit(e, { editingId: ed, msg: tl(`Saved: bought ${e.name} ฿${fm(e.amount)}`, `บันทึกแล้ว · ซื้อ ${e.name} ฿${fm(e.amount)}`) });
  const from = F.tFrom; F = { ...blankForm(), type: 'transfer', tFrom: from, tTo: BUY }; if (ed) go('hist'); else renderAdd(); }
// card cash back goes only onto a card (one card: picked for you); every other income only into an account
// interest or a gift that lands straight in a pocket: never salary, card cash back or a friend paying back
const incPots = () => ['salary', '__credit', '__repay'].includes(F.incCat) ? [] : ST.pots.filter(p => !p.arch).map(p => 'pot:' + p.id);
function fixIncTo() {
  if (C.isPot(F.to) && !incPots().includes(F.to)) F.to = ST.spendTo;
  const old = F.editingId && ST.entries.find(x => x.id === F.editingId); if (old && old.to === F.to && (old.type === 'credit') === (F.incCat === '__credit')) return; // editing keeps where an old entry went
  if (F.incCat === '__credit') { if (!C.isCard(F.to)) F.to = liveCards().length === 1 ? liveCards()[0] : ''; }
  else if (!F.to || (C.isCard(F.to) && !(F.incCat === '__repay' && isRefund(F.repay)))) F.to = ST.spendTo;
}
function renderQuickIO() {
  if (F.type === 'transfer' && F.tTo === BUY && !C.isInvest(ST, F.tFrom)) F.tTo = ST.spendTo;
  if (F.type === 'transfer' && F.tTo === BUY) return renderBuy();
  if (F.type === 'transfer' && F.tTo === MK) return renderSplit();
  const isI = F.type === 'income', repay = isI && F.incCat === '__repay', credit = isI && F.incCat === '__credit', amt = C.toSatang(F.amount || 0), now = mainLeft(ST);
  $('qv').textContent = fmAmt(F.amount); $('qv').classList.toggle('fresh', PADFRESH); $('qAmtHint').hidden = !PADFRESH;
  if (isI) fixIncTo();
  const ready = amt > 0 && (!repay || F.repay) && (!credit || F.to) && (isI || F.tFrom !== F.tTo);
  const e = ready ? buildEntry() : null, v = e ? C.validate(ST, e) : null;
  if (credit && e && v.ok) { const st = C.cardStatementOf(ST, F.to, F.date); const cn0 = acct(F.to), cnm = /^บัตร|card/i.test(cn0) ? cn0 : tl(`${cn0} card`, `บัตร ${cn0}`); $('qAfter').innerHTML = `${tl(`${cnm} owes ฿${fm(amt)} less`, `${cnm} ลดลง ฿${fm(amt)}`)} · ${tl('bill', 'บิลรอบ')} ${dl(st.close)}<br><small>${tl('Not income: no cash came in', 'ไม่นับเป็นรายรับ เพราะไม่มีเงินสดเข้ามา')}</small>`; }
  else if (e && v.ok) { const gift = amt - e.amount, then = mainLeft({ ...ST, entries: [...ST.entries, { ...e, id: -1 }, ...(repay && gift > 0 ? [{ type: 'income', date: F.date, amount: gift, to: F.to, cat: 'other-in', id: -2 }] : [])] });
    $('qAfter').innerHTML = then === now ? tl('What you can spend stays the same', 'ยอดใช้ได้ไม่เปลี่ยน') : `${tl('Left to spend after this', 'หลังจดแล้วรอบนี้ใช้ได้อีก')} <b class="num ${then < 0 ? 'neg' : ''}">${then < 0 ? '−' : ''}฿${fm(Math.abs(then))}</b>`;
  } else $('qAfter').innerHTML = `${tl('Left to spend this cycle', 'รอบนี้ใช้ได้อีก')} <b class="num">${now < 0 ? '−' : ''}฿${fm(Math.abs(now))}</b>`;
  $('qFrom').innerHTML = credit && !F.to ? `<b>${tl('Choose the card', 'เลือกบัตร')}</b>` : isI ? `${tl('Into', 'เข้า')} <b>${esc(acct(F.to))}</b>` : `${tl('From', 'จาก')} <b>${esc(acct(F.tFrom))}</b>`;
  if (F.fromPlan) $('qAfter').innerHTML = `<span class="pill">${tl('From the salary plan', 'จากแผนเงินเดือน')}</span> ` + $('qAfter').innerHTML;
  $('qTo').hidden = isI; $('qTo').innerHTML = `${tl('To', 'ไป')} <b>${esc(acct(F.tTo))}</b>`;
  $('qDate').innerHTML = dateLbl();
  $('qMore').hidden = false; // a repayment can carry a note too (why it was short, etc.)
  $('qMore').innerHTML = F.note.trim() ? `<b>${tl('Note', 'โน้ต')}: ${esc(F.note.trim())}</b>` : isI && !repay ? tl('+ From whom / note', '+ รับจากใคร / โน้ต') : tl('+ Note', '+ โน้ต');
  let tiles = '';
  if (isI) {
    tiles = [...ST.incCats.filter(c => !c.arch).map(c => [c.id, L === 'th' ? c.th : c.en, 'i-tag']), ['__repay', tl('Friend paid back', 'เพื่อนคืนเงิน'), 'i-user'], ['__newinc', tl('+ New kind', '+ ประเภทใหม่'), 'i-plus'], ...(liveCards().length || F.incCat === '__credit' ? [['__credit', tl('Card cash back', 'เงินคืนเข้าบัตร'), 'i-card', tl('cash back / points', 'เงินคืน / แลกคะแนน')]] : [])]
      .map(([k, l, ic, sub]) => `<button type="button" class="qcat" aria-pressed="${k === F.incCat}" data-k="${esc(k)}"><svg class="i"><use href="#${ic}"/></svg><span>${esc(l)}${sub ? `<br><small>${esc(sub)}</small>` : ''}</span></button>`).join('');
    if (repay) { const ow = owedToMe();
      tiles += ow.length ? ow.map(([p, v]) => `<button type="button" class="qcat" aria-pressed="${p === F.repay}" data-p="${esc(p)}"><span><b>${esc(person(p))}</b><br><small class="num">${tl('owes', 'ค้าง')} ฿${fm(v)}</small></span></button>`).join('')
        : `<p class="qhint" style="grid-column:1/-1">${tl('No friend owes you money right now.', 'ตอนนี้ไม่มีเพื่อนค้างเงินคุณ')}</p>`; }
  }
  $('qCats').innerHTML = tiles; $('qCats').hidden = !isI; $('qCats').classList.remove('ready');
  $('qCats').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { if (b.dataset.k === '__newinc') {
      sheet(tl('New income kind', 'ประเภทรายรับใหม่'), [], '', () => {}, `<input class="note" id="qsInc" autocomplete="off" placeholder="${tl('e.g. Freelance, Sold something', 'เช่น งานพิเศษ, ขายของ')}"><button type="button" class="btn" id="qsIncAdd">${tl('Add', 'เพิ่ม')}</button>`);
      $('qsIncAdd').onclick = () => { const n = $('qsInc').value.trim(); if (!n) return $('qsInc').focus();
        const hit = ST.incCats.find(c => c.th.toLowerCase() === n.toLowerCase() || c.en.toLowerCase() === n.toLowerCase());
        if (hit) { hit.arch = false; F.incCat = hit.id; } else { const id = 'in-' + Date.now().toString(36); ST.incCats.push({ id, en: n, th: n }); F.incCat = id; }
        persist(); closeSheet(); };
      return; }
    F.incCat = b.dataset.k; if (F.incCat !== '__repay') F.repay = ''; if (F.incCat === '__credit') { F.to = ''; if (liveCards().length > 1) { renderAdd(); return $('qFrom').click(); } } if (amt > 0 && F.incCat !== '__repay') return setPad(false); renderAdd(); });
  $('qCats').querySelectorAll('[data-p]').forEach(b => b.onclick = () => { F.repay = b.dataset.p; const o = owedToMe().find(([p]) => p === F.repay); if (!amt && o) F.amount = (o[1] / 100).toFixed(2); setPad(false); });
  const extra = repay && F.repay && e ? amt - e.amount : 0;
  $('qHint').textContent = extra > 0 ? tl(`${person(F.repay)} owed ฿${fm(e.amount)}; the extra ฿${fm(extra)} is saved as income (a gift)`, `${person(F.repay)} ค้าง ฿${fm(e.amount)} · ส่วนเกิน ฿${fm(extra)} จดเป็นรายรับ (${person(F.repay)}ให้เพิ่ม)`) : v && !v.ok ? tr(v.errors[0].msg) : !amt ? tl('Tap the amount to type it', 'แตะที่ยอดเงินเพื่อใส่ตัวเลข') : repay && !F.repay ? tl('Who paid you back?', 'เพื่อนคนไหนคืน?') : !isI && F.tFrom === F.tTo ? tl('Pick a different "To"', 'เลือกปลายทางที่ไม่ใช่บัญชีเดิม') : tl('Check, then tap Save', 'ตรวจแล้วกดบันทึก');
  const ok = !!(v && v.ok); $('qSave').disabled = !ok;
  const kind = credit ? tl('card cash back', 'เงินคืนเข้าบัตร') : isI ? (repay ? (F.repay ? tl(`${person(F.repay)} paid back`, `${person(F.repay)} คืนเงิน`) : '') : ((ST.incCats.find(c => c.id === F.incCat) || {})[L === 'th' ? 'th' : 'en'] || '')) : `${acct(F.tFrom)} → ${acct(F.tTo)}`;
  $('qSave').textContent = ok && repay ? tl(`Save: from ${person(F.repay)} ฿${fm(amt)}`, `บันทึก รับจาก ${person(F.repay)} ฿${fm(amt)}`) : ok ? tl(`Save ${isI ? '' : 'move '}${kind} ฿${fm(amt)}`, `บันทึก ${isI ? 'รับ' : 'โอน'} ${kind} ฿${fm(amt)}`) : tl('Save', 'บันทึก');
  $('qSheetPad').classList.toggle('off', !PAD);
  drawPad($('qPad'), renderQuick);
}
// new money outside the salary: keep it to spend, or put it in a pocket now
function askExtra({ amt, to }) {
  const pots = ST.pots.filter(p => !p.arch);
  if (!pots.length) return;
  sheet(tl(`New money ฿${fm(amt)}: what is it for?`, `เงินเข้าใหม่ ฿${fm(amt)} จะใช้ทำอะไร`), [['__keep', tl('Keep it to spend (already counted)', 'เก็บไว้ใช้ (นับเป็นเงินใช้ได้แล้ว)')], ['', tl('Or put it in a pocket', 'หรือโอนเข้ากอง')], ...pots.map(p => ['pot:' + p.id, pn(p)])], '__keep', k => {
    closeSheet(); if (k === '__keep' || !k) return;
    attempt({ type: 'transfer', date: ST.today, amount: amt, from: to, to: k, xtra: true }, { msg: tl(`Moved ฿${fm(amt)} to ${acct(k)}. Move it in MAKE too.`, `โอน ฿${fm(amt)} เข้า ${acct(k)} แล้ว · อย่าลืมโอนในแอป MAKE ด้วย`) }); renderAdd(); });
}
function saveSplit() { const { list, err, warn } = checkSplit(); if (err) { toast(err); return; }
  if (warn && !F.splitOk) { F.splitOk = true; toast(tl('Check the warning, then tap Save again', 'ตรวจคำเตือน แล้วกดบันทึกอีกครั้ง')); return; }
  const g = Date.now(), undos = [];
  for (const e of list) { commit({ ...e, grp: g }, { quiet: true }); undos.push(undoStack); }
  undoStack = () => undos.slice().reverse().forEach(u => u());
  const sum = list.reduce((a, e) => a + e.amount, 0), back = F.fromPlan;
  toast(tl(`Saved ${list.length} moves into MAKE ฿${fm(sum)}. Move it in the MAKE app too.`, `บันทึกแล้ว · เข้า MAKE ${list.length} กอง ฿${fm(sum)} · โอนใน MAKE ด้วย`), true);
  F = { ...blankForm(), type: 'transfer' }; if (back) go('plan'); else renderAdd(); }
function quickSaveIO() {
  if (F.type === 'transfer' && F.tTo === MK) return saveSplit();
  if (F.type === 'transfer' && F.tTo === BUY) return saveBuy();
  const e = buildEntry(), v = C.validate(ST, e);
  if (!v.ok) { toast(tr(v.errors[0].msg)); return; }
  if (v.warnings.length) { F.full = true; F.fromWarn = true; F.warnAt = Date.now(); renderAdd(); $('msgs').scrollIntoView({ block: 'center' }); return; }
  const what = $('qSave').textContent.replace(/^(Save:?|บันทึก) /, '');
  const amt = C.toSatang(F.amount || 0), extra = F.type === 'income' && F.incCat === '__repay' ? amt - e.amount : 0;
  commit(e, { msg: tl(`Saved · ${what}`, `บันทึกแล้ว · ${what}`) });
  const extraMoney = e.type === 'income' && e.cat !== 'salary' && C.isSpendable(ST, e.to) ? { amt: e.amount, to: e.to } : extra > 0 ? { amt: extra, to: F.to } : null;
  if (extra > 0) { const gift = { type: 'income', date: F.date, amount: extra, to: F.to, cat: 'other-in', note: tl(`${person(F.repay)} gave extra`, `${person(F.repay)}ให้เพิ่ม`) };
    const first = undoStack; commit(gift, { msg: tl(`Saved: ฿${fm(e.amount)} paid back + ฿${fm(extra)} extra as income`, `บันทึกแล้ว · คืน ฿${fm(e.amount)} + ให้เพิ่ม ฿${fm(extra)} (รายรับ)`) });
    const second = undoStack; undoStack = () => { second(); first(); }; }
  const back = F.fromPlan; F = { ...blankForm(), type: F.picked ? F.type : 'expense', picked: F.picked, incCat: F.incCat === '__repay' || F.incCat === '__credit' ? 'salary' : F.incCat }; if (back) go('plan'); else renderAdd(); // a prefilled move returns to Spend
}
function quickSave(cat) {
  if (!(C.toSatang(F.amount || 0) > 0) || !cat) return;
  F.cat = cat; const e = buildEntry(), v = C.validate(ST, e);
  if (!v.ok) { toast(tr(v.errors[0].msg)); return; }
  if (v.warnings.length) { F.full = true; F.fromWarn = true; F.warnAt = Date.now(); F.cat = cat; renderAdd(); $('msgs').scrollIntoView({ block: 'center' }); return; } // the full form shows the warning and asks before saving
  commit(e, { msg: tl(`Saved · ${cn(cat)} ฿${fm(e.amount)}`, `บันทึกแล้ว · ${cn(cat)} ฿${fm(e.amount)}`) + (e.shares ? tl(` · friends owe ฿${fm(C.sharesTotal(e))}`, ` · เพื่อนค้าง ฿${fm(C.sharesTotal(e))}`) : '') });
  F = blankForm(); renderAdd(); // back to today and the usual account, so nothing sticks by surprise
}
$('qSave').onclick = () => (F.type === 'expense' ? quickSave(F.qcat || (F.bill ? F.cat : '')) : quickSaveIO());
const moveOpts = all => { const list = ACCTS_MOVE().filter(a => all || !C.isCard(a)), out = [];
  for (const [h, test] of [[tl('Accounts', 'บัญชี'), a => !C.isPot(a) && !C.isCard(a) && !C.isPerson(a)], [tl('Pockets', 'กอง'), C.isPot], [tl('Card bill', 'จ่ายบิลบัตร'), C.isCard], [tl('People', 'เพื่อน / คนที่ค้างกัน'), C.isPerson]]) {
    const g = list.filter(test), mk = all && test === C.isPot && splitPots().length > 1 ? [[MK, mkName()]] : [];
    if (g.length) out.push(['', h], ...mk, ...g.map(a => [a, acct(a)])); }
  return out; };
$('qTo').onclick = () => sheet(tl('To', 'ไปที่'), [...(C.isInvest(ST, F.tFrom) ? [['', tl('Inside this account', 'ในบัญชีนี้')], [BUY, buyLabel()]] : []), ...moveOpts(true)], F.tTo, k => { F.tTo = k; closeSheet(); });
$('qFrom').onclick = () => F.type === 'income' ? sheet(F.incCat === '__credit' ? tl('Onto card', 'เข้าบัตร') : tl('Into', 'เข้าบัญชี'), [...withCur(F.incCat === '__credit' ? liveCards() : [...liveAccts(), ...(F.incCat === '__repay' && isRefund(F.repay) ? liveCards() : [])], C.isPot(F.to) ? '' : F.to).map(a => [a, acct(a)]), ...(incPots().length ? [['', tl('Or straight into a pocket', 'หรือเข้ากองตรงๆ')], ...incPots().map(a => [a, acct(a)])] : [])], F.to, k => { F.to = k; closeSheet(); }, incPots().length ? `<p class="qsnote">${tl('Money put in a pocket does not count as spending money this cycle', 'เข้ากองแล้ว ไม่นับเป็นเงินใช้จ่ายรอบนี้')}</p>` : '')
  : F.type === 'transfer' ? sheet(tl('From', 'จาก'), moveOpts(false), F.tFrom, k => { F.tFrom = k; if (F.tTo === BUY && !C.isInvest(ST, k)) F.tTo = ST.spendTo; closeSheet(); }) : sheet(tl('Paid with', 'จ่ายด้วย'), ACCTS_SPEND().map(k => [k, k === 'POT' ? tl('Pocket', 'กอง') : acct(k)]), F.from, k => {
  if (k === 'POT') return sheet(tl('Which pocket', 'กองไหน'), ST.pots.filter(p => !p.arch).map(p => ['pot:' + p.id, pn(p)]), 'pot:' + F.pot, x => { F.from = 'POT'; F.pot = x.slice(4); closeSheet(); });
  F.from = k; closeSheet();
});
$('qDate').onclick = () => {
  sheet(tl('Date', 'วันที่'), [[ST.today, tl('Today', 'วันนี้')], [C.addDays(ST.today, -1), tl('Yesterday', 'เมื่อวาน')], [C.addDays(ST.today, -2), tl('2 days ago', '2 วันก่อน')]], F.date, k => { F.date = k; closeSheet(); },
    `<label class="switch"><span>${tl('Other date', 'วันอื่น')}</span><input type="date" id="qsDate" value="${esc(F.date)}"></label>`);
  $('qsDate').onchange = () => { const d = $('qsDate').value; if (C.isDate(d)) F.date = d; };
  $('qsDate').onblur = () => { if (C.isDate($('qsDate').value)) closeSheet(); };
};
// "Details" opens over the keypad; the real form parts move into the sheet and back, so nothing is lost
const D_PARTS = ['gBill', 'gPlace', 'gNote', 'gSplit'].map(id => { const n = $(id); return { n, parent: n.parentNode, next: n.nextSibling }; });
$('qMore').onclick = () => { if (F.type !== 'expense') { sheet(tl('Note', 'โน้ต'), [], '', () => {}, `<input class="note" id="qsNote" autocomplete="off" placeholder="${tl('Optional', 'ไม่บังคับ')}" value="${esc(F.note)}">`); $('qsNote').oninput = ev => { F.note = ev.target.value; }; return; } F.dOpen = true; F.dCatSet = false; if (F.qcat) F.cat = F.qcat; PAD = false; D_PARTS.forEach(x => $('dSlot').appendChild(x.n)); $('dSheet').hidden = false; renderAdd(); };
// a category the owner chose (a tile, a pick in the sheet, or the one an edited entry already has) is never replaced by a shop's remembered one
const catPicked = () => !!(F.catHand || F.qcat || F.editingId);
function closeDetails() {
  if (!F.dOpen) return; flushFriend(); $('friendRow').hidden = true; F.dOpen = false; $('dSheet').hidden = true;
  [...D_PARTS].reverse().forEach(x => x.parent.insertBefore(x.n, x.next));
  if (F.dCatSet && F.cat) F.qcat = ST.cats.some(c => c.id === F.cat && !c.arch) ? F.cat : ''; // only a bill, shop or category picked in the sheet changes the tile (an archived one falls back to the bill's own category)
  renderAdd();
}
$('dDone').onclick = closeDetails;
$('dSheet').onclick = ev => { if (ev.target === $('dSheet')) closeDetails(); };
$('toQuick').onclick = () => { F.full = false; renderAdd(); scrollTo(0, 0); };

// ---------- guide: How-to page, "?" buttons, first-run tour ----------
const H = k => { const x = window.HELP[k]; return x ? x[L === 'th' ? 'th' : 'en'] : null; };
function renderHelpList() {
  $('helpList').innerHTML = window.HELP_ORDER.map(k => { const [t, ps] = H(k);
    return `<details data-topic="${k}"><summary>${esc(t)}</summary>${ps.map(p => `<p>${esc(p)}</p>`).join('')}</details>`; }).join('');
}
let helpKey = null;
function openHelp(k) {
  const x = H(k); if (!x) return; helpKey = k;
  $('hsT').textContent = x[0]; $('hsB').innerHTML = x[1].map(p => `<p>${esc(p)}</p>`).join(''); $('helpSheet').hidden = false;
}
$('hsDone').onclick = () => { $('helpSheet').hidden = true; };
addEventListener('keydown', ev => { if (ev.key !== 'Escape') return; if (!$('helpSheet').hidden) $('helpSheet').hidden = true; else if (!$('qSheet').hidden) closeSheet(); else if (!$('tour').hidden) endTour(); });
$('helpSheet').onclick = ev => { if (ev.target === $('helpSheet')) $('helpSheet').hidden = true; };
$('hsMore').onclick = () => { $('helpSheet').hidden = true; go('set'); openFold('How to use');
  const d = document.querySelector(`#helpList [data-topic="${helpKey}"]`); if (d) { d.open = true; setTimeout(() => d.scrollIntoView({ block: 'start' }), 0); } };
// "?" next to the headings people ask about
[['.runway', 'safe', true], ['#wCardSec > h2', 'card'], ['#s-wallet .sec:has(#pots) > h2', 'pockets'], ['#s-acct .sec:has(#realScb) > h2', 'fix'], ['#s-plan .top .tbtns', 'payday'], ['#s-add .top', 'log']]
  .forEach(([sel, k, corner]) => { const el = document.querySelector(sel); if (!el) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'qbtn'; b.textContent = '?'; b.dataset.help = k;
    b.setAttribute('aria-label', L === 'th' ? 'วิธีใช้' : 'Help'); b.onclick = ev => { ev.stopPropagation(); openHelp(k); };
    if (corner) { el.style.position = 'relative'; b.style.cssText = 'position:absolute;top:6px;right:6px;margin:0'; }
    const h = !corner && el.querySelector(':scope > .h'); if (h && h.nextElementSibling) { h.after(b); b.style.margin = '-12px auto -12px -4px'; } else el.append(b); }); // "?" sits by the heading, the total stays right
// short tour, once after setup (and again from the How-to page)
let tourAt = 0;
function showTour(at = 0) { tourAt = at; const T = window.TOUR, x = T[at][L === 'th' ? 'th' : 'en'];
  $('tStep').textContent = `${at + 1} / ${T.length}`; $('tT').textContent = x[0]; $('tB').textContent = x[1];
  $('tDots').innerHTML = T.map((_, i) => `<i class="${i === at ? 'on' : ''}"></i>`).join('');
  $('tNext').textContent = at < T.length - 1 ? tl('Next', 'ถัดไป') : tl('Start using', 'เริ่มใช้เลย'); $('tSkip').hidden = at === T.length - 1;
  $('tour').hidden = false; }
const endTour = () => { $('tour').hidden = true; try { localStorage.setItem('toured', '1'); } catch (e) {} };
$('tNext').onclick = () => (tourAt < window.TOUR.length - 1 ? showTour(tourAt + 1) : endTour());
$('tSkip').onclick = endTour;
$('tourAgain').onclick = () => { go('home'); showTour(0); };
$('warnBack').onclick = () => { F.full = false; F.fromWarn = false; renderAdd(); };
$('cancelEdit').onclick = () => { const back = F.back; F = blankForm(); go(back || 'hist'); };
$('save').onclick = () => {
  const e = buildEntry(), v = C.validate(ST, e, { editingId: F.editingId });
  if (!v.ok) { renderAdd(); return; }
  if (v.warnings.length && Date.now() - (F.warnAt || 0) < 600) return; // ignore a reflex tap right after the warning appears
  if (e.type === 'expense' && e.place && !ST.places.some(p => p.n.toLowerCase() === e.place.toLowerCase()) && !C.isPot(e.from) && !C.isPerson(e.from)) ST.places.unshift({ n: e.place, c: e.cat, s: e.from });
  const wasEdit = F.editingId, back = F.back;
  const what = e.type === 'transfer' ? tl('Move ', 'โอน ') + `${nm(e.from)} → ${nm(e.to)}` : e.type === 'income' ? tl('Income ', 'รับ ') + cn(e.cat) : e.type === 'credit' ? tl('Card cash back ', 'เงินคืนเข้าบัตร ') + nm(e.to) : cn(e.cat), when = e.date !== ST.today ? ' · ' + dl(e.date) : '';
  commit(e, { editingId: F.editingId, msg: (wasEdit ? tl('Updated', 'แก้ไขแล้ว') : tl('Saved', 'บันทึกแล้ว')) + ` · ${what} ฿${fm(e.amount)}${when}` });
  F = blankForm(); go(back || (wasEdit ? 'hist' : 'home'));
};

// ---------- HISTORY ----------
let HF = 'all', HV = 'compact', HC = 'cur', HB = 'last'; // HC: which pay cycle the list shows: 'cur' (this one), 'all', or an older cycle's start date
 try { HV = localStorage.getItem('hv') || 'compact'; } catch (e) {}
const openMonths = new Set(); // cycle starts shown open in the By cycle view
function renderHist() {
  seg2($('hv'), [['detail', tl('Detailed', 'ละเอียด')], ['compact', tl('Compact', 'กระชับ')], ['month', tl('By cycle', 'รายรอบ')]], HV, k => { HV = k; try { localStorage.setItem('hv', k); } catch (e) {} $('hfPanel').hidden = true; $('hfBtn').setAttribute('aria-expanded', 'false'); renderHist(); });
  // everyone who appears in the data: friends in splits and anyone money was owed to or by (e.g. Mom in old entries)
  const persons = [...new Set([...ST.entries.flatMap(e => (e.shares || []).map(s => s.p)), ...ST.entries.flatMap(e => [e.from, e.to]).filter(C.isPerson).map(a => a.slice(7))])];
  // the people row shows only who appeared in the last 90 days (or still owes); anyone else is one search away
  const since = C.addDays(ST.today, -90), hid = ST.hiddenPeople || [];
  const recent = persons.filter(p => !hid.includes(p) && ST.entries.some(e => e.date >= since && ((e.shares || []).some(s => s.p === p) || e.from === 'person:' + p || e.to === 'person:' + p)));
  const G = {
    hfType: [['all', tl('All', 'ทั้งหมด')], ['income', tl('Income', 'รายรับ')], ['transfer', tl('Moves', 'โอน')], ['waiting', tl('Waiting refund', 'รอคืน')], ...(HF.startsWith('c:') ? [[HF, cn(HF.slice(2))]] : [])],
    hfAcct: [...new Set([...liveAccts(), ...(HF.startsWith('a:') && !C.isCard(HF.slice(2)) ? [HF.slice(2)] : [])])].map(k => ['a:' + k, acct(k)]),
    // cards get their own row, apart from the accounts: a card is money owed, not money you have
    hfCard: [...new Set([...liveCards(), ...(HF.startsWith('a:') && C.isCard(HF.slice(2)) ? [HF.slice(2)] : [])])].map(k => ['a:' + k, cardLbl(k)]),
    hfPpl: [...new Set([...recent, ...(HF.startsWith('p:') ? [HF.slice(2)] : [])])].map(p => ['p:' + p, person(p)]) };
  const all = Object.values(G).flat();
  if (!all.some(([k]) => k === HF)) HF = 'all';
  const closeF = () => { $('hfPanel').hidden = true; $('hfBtn').setAttribute('aria-expanded', 'false'); };
  for (const id in G) { $(id).innerHTML = G[id].map(([k, l]) => `<button class="chip${id === 'hfCard' ? ' cardchip' : ''}" aria-pressed="${HF === k}" data-k="${esc(k)}">${esc(l)}</button>`).join('');
    $(id).querySelectorAll('button').forEach(b => b.onclick = () => { HF = b.dataset.k; closeF(); renderHist(); }); }
  $('hfPplW').hidden = !G.hfPpl.length; $('hfCardW').hidden = !G.hfCard.length;
  $('hfBtn').onclick = () => { const open = $('hfPanel').hidden; $('hfPanel').hidden = !open; $('hfBtn').setAttribute('aria-expanded', String(open)); };
  const on = HF !== 'all', onL = (all.find(([k]) => k === HF) || [])[1];
  $('hfDot').hidden = !on;
  $('hfPill').innerHTML = on ? `<button class="chip" aria-pressed="true" id="hfClear" aria-label="${esc(tl('Clear filter', 'ล้างตัวกรอง'))}">${esc(onL)} ✕</button>` : '';
  const scoped = HF.startsWith('c:'), curStart = cyc(ST.today).start;
  if (on) $('hfClear').onclick = () => { HF = 'all'; renderHist(); };
  // cycle chips: this cycle, every cycle, or one older cycle picked from a list; the list and totals below follow the pick
  const olds = [...new Set(ST.entries.map(e => cyc(e.date).start))].filter(k => k !== curStart).sort().reverse(); // older ones, and any future-dated cycle
  if (HC !== 'cur' && HC !== 'all' && !olds.includes(HC)) HC = 'cur';
  const selC = HC === 'all' ? null : HC === 'cur' ? curStart : HC, rng = k => `${dl(k)} – ${dl(cyc(k).end)}`;
  $('hcyc').innerHTML = `<button class="chip" data-hc="all" aria-pressed="${HC === 'all'}">${tl('All cycles', 'ทุกรอบ')}</button><button class="chip" data-hc="cur" aria-pressed="${HC === 'cur'}">${tl('This cycle', 'รอบนี้')} ${rng(curStart)}</button>` +
    (olds.length ? `<label class="chip hcsel" aria-pressed="${!!selC && HC !== 'cur'}"><span>${HC !== 'cur' && selC ? rng(selC) : tl('Earlier', 'รอบก่อน')} ▾</span><select id="hcOld" aria-label="${esc(tl('Earlier cycle', 'รอบก่อน'))}"><option value="">${tl('Earlier', 'รอบก่อน')}</option>${olds.map(k => `<option value="${k}"${k === HC ? ' selected' : ''}>${rng(k)} ${cyc(k).end.slice(0, 4)}</option>`).join('')}</select></label>` : '');
  $('hcyc').querySelectorAll('[data-hc]').forEach(b => b.onclick = () => { HC = b.dataset.hc; renderHist(); });
  if ($('hcOld')) $('hcOld').onchange = e => { if (e.target.value) { HC = e.target.value; renderHist(); } };
  const q = $('hq').value.trim().toLowerCase();
  const matched = sorted().filter(e => {
    const sh = (e.shares || []).map(s => s.p);
    if (HF === 'cards' && !(C.isCard(e.from) || C.isCard(e.to))) return false;
    if (HF.startsWith('a:') && !(e.from === HF.slice(2) || e.to === HF.slice(2) || e.acct === HF.slice(2))) return false;
    if (HF.startsWith('c:') && !(e.type === 'expense' && e.cat === HF.slice(2))) return false;
    if (HF === 'income' && e.type !== 'income') return false;
    if (HF === 'transfer' && e.type !== 'transfer') return false;
    if (HF === 'waiting' && !(e.shares && C.shareStatus(ST, e.id).some(s => s.left > 0))) return false;
    if (HF.startsWith('p:') && !(sh.includes(HF.slice(2)) || e.from === 'person:' + HF.slice(2) || e.to === 'person:' + HF.slice(2))) return false;
    if (q && ![label(e), e.note, noteOf(e), cn(e.cat), ...sh, acct(e.from || ''), acct(e.to || ''), e.name || ''].join(' ').toLowerCase().includes(q)) return false;
    return true;
  });
  if (HF.startsWith('a:') && C.isCard(HF.slice(2))) return renderCardHist(HF.slice(2), matched, q);
  const rows = matched.filter(e => !selC || cyc(e.date).start === selC), elsewhere = matched.length - rows.length;
  if (selC) openMonths.add(selC);
  // grouped by pay cycle (payday to the day before the next), so a cycle's entries never mix with the one before
  const byM = {}; rows.forEach(e => { const k = cyc(e.date).start; (byM[k] = byM[k] || []).push(e); });
  if (!openMonths.size) openMonths.add(cyc(ST.today).start);
  const keys = Object.keys(byM).sort().reverse(), cycName = k => `${dl(k)} – ${dly(cyc(k).end)}`;
  const spentOf = list => list.filter(e => e.type === 'expense' && !C.isPot(e.from)).reduce((s, e) => s + C.myShare(e), 0);
  // paid for friends: the part of a split bill that is theirs (comes back later), shown for information, never added to spending
  const forThem = list => list.filter(e => e.type === 'expense' && e.shares && e.shares.length && !C.isPot(e.from) && !C.isPerson(e.from)).reduce((s, e) => s + e.amount - C.myShare(e), 0);
  const sumLbl = (list, word) => { const m = spentOf(list), t = forThem(list);
    if (!m && !t) return tl('no spending', 'ไม่มีรายจ่าย');
    if (!m) return `${tl('paid for others', 'จ่ายแทน')} ${fm(t)} · ${tl('mine', 'ส่วนฉัน')} 0`;
    return `${word} −${fm(m)}`; };
  // the chosen cycle's totals, over exactly the rows listed below (so other filters and search narrow them too)
  $('hsum').hidden = !selC;
  if (selC) { // เข้ากอง: account → pocket only (no card payments, loans, paybacks or cycle-close sweeps, same rule as the plan's pocket count)
    const inc = rows.filter(e => e.type === 'income').reduce((x, e) => x + e.amount, 0), sp = spentOf(rows),
      mv = rows.filter(e => e.type === 'transfer' && !e.pre && !e.off && !e.back && C.isPot(e.to) && !C.isPot(e.from) && !C.isPerson(e.from) && !/^sweep:/.test(e.tag || '')).reduce((x, e) => x + e.amount, 0);
    const L = [inc ? `<div><span>${tl('In', 'รับ')}</span><b class="num pos">+${fm(inc)}</b></div>` : '', sp ? `<div><span>${tl('Spent (mine)', 'จ่าย (ส่วนฉัน)')}</span><b class="num neg">−${fm(sp)}</b></div>` : '', mv ? `<div><span>${tl('To pockets', 'เข้ากอง')}</span><b class="num">${fm(mv)}</b></div>` : ''].join('');
    $('hsum').hidden = !L; $('hsum').innerHTML = `<div class="h">${tl('Cycle', 'สรุปรอบ')} ${dl(selC)} – ${dly(cyc(selC).end)}</div>${L}`; }
  const more = elsewhere && (HF !== 'all' || q) ? `<button class="btn ghost" id="hsAll">${tl(`${elsewhere} more in other cycles · see all`, `พบในรอบอื่น ${elsewhere} รายการ · ดูทุกรอบ`)}</button>` : '';
  if (!rows.length && selC) { $('hlist').innerHTML = `<p class="empty">${tl('Nothing here in this cycle yet.', 'รอบนี้ยังไม่มีรายการที่ตรงกัน')}</p>${more}`; if (more) $('hsAll').onclick = () => { HC = 'all'; renderHist(); }; return; }
  if (!rows.length) { $('hlist').innerHTML = `<p class="empty">${ST.entries.length ? tl('No entries match this filter.', 'ไม่มีรายการที่ตรงกับตัวกรองนี้') : tl('No entries yet. Tap + to record your first one.', 'ยังไม่มีรายการ · กด + เพื่อจดรายการแรก')}</p>`; return; }
  if (HV === 'detail') {
    const byD = {}; rows.forEach(e => (byD[e.date] = byD[e.date] || []).push(e));
    const canOrd = d => HF === 'all' && !q && byD[d].length > 1; if (REORD && !(byD[REORD] && canOrd(REORD))) REORD = null;
    $('hlist').innerHTML = Object.keys(byD).map(d => `<div id="m-${cyc(d).start}" style="scroll-margin-top:56px"><div class="day-h"><span>${dow(d)} ${dly(d)}</span>${REORD === d ? '' : `<span class="num">${sumLbl(byD[d], tl('mine', 'ส่วนฉัน'))}</span>`}${canOrd(d) && (REORD === d || openId === null) ? `<button type="button" class="ordbtn${REORD === d ? ' on' : ''}" data-ord="${d}">${REORD === d ? tl('Done', 'เสร็จ') : tl('Order', 'จัดลำดับ')}</button>` : ''}</div><div class="ledger detail${REORD === d ? ' reord' : ''}" data-day="${d}">${REORD === d ? byD[d].map((e, i, a) => ordRowHTML(e, i, a.length)).join('') : byD[d].map(rowHTML).join('')}</div></div>`).join('');
  } else {
    $('hlist').innerHTML = keys.map(k => { const list = byM[k], open = HV === 'compact' || openMonths.has(k);
      return `<div class="ledger" style="padding:0 14px"><button class="mon" id="m-${k}" data-m="${k}" aria-expanded="${open}" style="scroll-margin-top:56px"><span class="mt"><b>${tl('Cycle', 'รอบ')} ${dl(k)} – ${dl(cyc(k).end)}</b><small>${cyc(k).end.slice(0, 4)} · ${list.length} ${tl('entries', 'รายการ')}</small></span><span class="ms"><span class="num">${sumLbl(list, tl('mine', 'ส่วนฉัน'))}</span>${HV === 'month' ? '<span class="chev">›</span>' : ''}</span></button>${open ? list.map(rowHTML).join('') : ''}</div>`; }).join('');
    $('hlist').querySelectorAll('.mon').forEach(b => b.onclick = () => { if (HV !== 'month') return; const k = b.dataset.m; openMonths.has(k) ? openMonths.delete(k) : openMonths.add(k); renderHist(); });
  }
  if (more) { $('hlist').insertAdjacentHTML('beforeend', more); $('hsAll').onclick = () => { HC = 'all'; renderHist(); }; }
  bindRows($('hlist')); bindOrder($('hlist'));
}
// a card's history, grouped by its bills (statement close dates) instead of pay cycles, with the bank's numbers on top
function renderCardHist(card, matched, q) {
  const sts = C.statements(ST, ST.today, card), byClose = {}; sts.forEach(s => byClose[s.close] = s);
  const openS = sts.find(s => !s.closed), closedS = sts.filter(s => s.closed).sort((a, b) => b.close.localeCompare(a.close));
  const openClose = openS ? openS.close : C.cardStatementOf(ST, card, ST.today).close;
  const payBills = {}; sts.forEach(s => (s.payIds || []).forEach(id => (payBills[id] = payBills[id] || []).push(s.close)));
  const keyOf = e => { if (e.pre || e.off) return 'pre';
    if (e.type === 'transfer' && e.to === card) return payBills[e.id] ? payBills[e.id][0] : openClose;
    return C.cardStatementOf(ST, card, e.date).close; };
  const last = closedS[0] ? closedS[0].close : null, olds = closedS.slice(1).map(s => s.close);
  if (HB === 'last' && !last) HB = 'open';
  if (!['open', 'last', 'all'].includes(HB) && !olds.includes(HB)) HB = last ? 'last' : 'open';
  const sel = HB === 'all' ? null : HB === 'open' ? openClose : HB === 'last' ? last : HB;
  const bl = k => tl('Bill ', 'บิล ') + dl(k);
  $('hcyc').innerHTML = `<button class="chip" data-hb="open" aria-pressed="${HB === 'open'}">${tl('Not billed', 'ยังไม่ออกบิล')}</button>` +
    (last ? `<button class="chip" data-hb="last" aria-pressed="${HB === 'last'}">${tl('Latest bill', 'บิลล่าสุด')}</button>` : '') +
    (olds.length ? `<label class="chip hcsel" aria-pressed="${olds.includes(HB)}"><span>${olds.includes(HB) ? bl(HB) : tl('Earlier bills', 'บิลก่อน')} ▾</span><select id="hbOld" aria-label="${esc(tl('Earlier bills', 'บิลก่อน'))}"><option value="">${tl('Earlier bills', 'บิลก่อน')}</option>${olds.map(k => `<option value="${k}"${k === HB ? ' selected' : ''}>${bl(k)} ${k.slice(0, 4)}</option>`).join('')}</select></label>` : '') +
    `<button class="chip" data-hb="all" aria-pressed="${HB === 'all'}">${tl('All', 'ทั้งหมด')}</button>`;
  $('hcyc').querySelectorAll('[data-hb]').forEach(b => b.onclick = () => { HB = b.dataset.hb; renderHist(); });
  if ($('hbOld')) $('hbOld').onchange = e => { if (e.target.value) { HB = e.target.value; renderHist(); } };
  const rows = matched.filter(e => !sel || keyOf(e) === sel), elsewhere = matched.length - rows.length;
  // summary: the bill's own numbers from the statement, never the rows on screen (search only narrows the list)
  const s = sel && byClose[sel];
  const inBill = (t, k) => ST.entries.filter(e => e.type === t && (t === 'expense' ? e.from : e.to) === card && !e.pre && !e.off && e.date <= ST.today && C.cardStatementOf(ST, card, e.date).close === k).reduce((x, e) => x + e.amount, 0);
  if (sel) { const isOpen = sel === openClose, buy = inBill('expense', sel), cr = inBill('credit', sel), op = Object.entries(ST.openingStatements || {}).filter(([k]) => (k.includes('@') ? k === card + '@' + sel : card === 'CARD' && k === sel)).reduce((x, [, v]) => x + v, 0), tot = s ? s.total : 0, paid = s ? s.paid : 0, rem = s ? s.remaining : 0;
    const L = [op ? `<div><span>${tl('From before the app', 'ยอดยกมา (ก่อนใช้แอป)')}</span><b class="num">฿${fm(op)}</b></div>` : '', `<div><span>${tl('Purchases', 'ยอดซื้อ')}</span><b class="num">฿${fm(buy)}</b></div>`, cr ? `<div><span>${tl('Refunds / cash back', 'เงินคืน')}</span><b class="num pos">−฿${fm(cr)}</b></div>` : '',
      `<div style="border-top:1px solid var(--line);font-weight:700"><span>${isOpen ? tl('So far', 'ยอดสะสม') : tl('Bill', 'ยอดบิล')}</span><b class="num">฿${fm(tot)}</b></div>`,
      isOpen ? '' : `<div><span>${tl('Paid', 'จ่ายแล้ว')}</span><b class="num">฿${fm(paid)}</b></div>`,
      isOpen ? '' : `<div><span>${s && s.status === 'overdue' ? tl('Overdue', 'เลยกำหนด') : tl('Left to pay', 'ค้าง')}</span><b class="num ${rem ? 'neg' : 'pos'}">฿${fm(rem)}</b></div>`,
      q ? `<div><small class="mu">${tl('Bill numbers ignore the search', 'ตัวเลขบิลไม่รวมการค้นหา')}</small></div>` : ''].join('');
    $('hsum').hidden = false;
    $('hsum').innerHTML = `<div class="h">${isOpen ? tl('Not billed · closes ', 'ยังไม่ออกบิล · ปิด ') + dl(sel) : tl('Bill ', 'สรุปบิล ') + dl(sel) + ' · ' + tl('due ', 'ครบ ') + dl(C.cardStatementOf(ST, card, sel).due)}</div>${L}`;
  } else $('hsum').hidden = true;
  const more = elsewhere && q ? `<button class="btn ghost" id="hsAll">${tl(`${elsewhere} more in other bills · see all`, `พบในบิลอื่น ${elsewhere} รายการ · ดูทั้งหมด`)}</button>` : '';
  if (!rows.length) { $('hlist').innerHTML = `<p class="empty">${tl('Nothing in this bill yet.', 'บิลนี้ยังไม่มีรายการ')}</p>${more}`; if (more) $('hsAll').onclick = () => { HB = 'all'; renderHist(); }; return; }
  const by = {}; rows.forEach(e => { const k = keyOf(e); (by[k] = by[k] || []).push(e); });
  const keys = Object.keys(by).filter(k => k !== 'pre').sort().reverse(); if (by.pre) keys.push('pre');
  const stat = (k, b) => { if (k === openClose) return `<small>${tl('so far', 'ยอดสะสม')}</small>`; if (!b) return '';
    if (b.status === 'paid') return `<small class="pos">${b.byCredit && !b.payIds.length ? tl('covered by refunds', 'หักเงินคืนครบ') : tl('paid', 'จ่ายครบ')}</small>`;
    if (b.status === 'overdue') return `<small class="neg" style="font-weight:700">${tl('overdue', 'เลยกำหนด')} ฿${fm(b.remaining)}</small>`;
    return `<small class="neg">${b.paid ? tl(`paid ฿${fm(b.paid)} · left `, `จ่ายแล้ว ฿${fm(b.paid)} · ค้าง `) : tl('left ', 'ค้าง ')}฿${fm(b.remaining)}</small>`; };
  const tagOf = e => { if (!(e.type === 'transfer' && e.to === card) || e.pre || e.off || C.isPerson(e.from)) return '';
    const t = payBills[e.id] ? tl('pays ', 'จ่ายบิล ') + payBills[e.id].map(dl).join(' + ') : tl('paid ahead', 'จ่ายล่วงหน้า');
    return `<div class="btag">${t}</div>`; };
  $('hlist').innerHTML = keys.map(k => { const list = by[k], b = byClose[k];
    const title = k === 'pre' ? tl('Before the app', 'ก่อนใช้แอป') : k === openClose ? `${tl('Not billed · closes ', 'ยังไม่ออกบิล · ปิด ')}${dl(k)}` : bl(k);
    const sub = k === 'pre' || k === openClose ? `${list.length} ${tl('entries', 'รายการ')}` : `${tl('due ', 'ครบ ')}${dl(C.cardStatementOf(ST, card, k).due)} · ${list.length} ${tl('entries', 'รายการ')}`;
    return `<div class="ledger" style="padding:0 14px"><div class="mon bhd"><span class="mt"><b>${title}</b><small>${sub}</small></span><span class="ms">${b && k !== 'pre' ? `<span class="num">฿${fm(b.total)}</span>` : ''}${k === 'pre' ? '' : stat(k, b)}</span></div>${list.map(e => rowHTML(e) + tagOf(e)).join('')}</div>`; }).join('');
  if (more) { $('hlist').insertAdjacentHTML('beforeend', more); $('hsAll').onclick = () => { HB = 'all'; renderHist(); }; }
  bindRows($('hlist'));
}
function seg2(el, items, cur, onPick) {
  el.innerHTML = items.map(([k, l]) => `<button aria-pressed="${k === cur}" data-k="${k}">${l}</button>`).join('');
  el.querySelectorAll('button').forEach(b => b.onclick = () => onPick(b.dataset.k));
}
$('hq').oninput = renderHist;
$('seeAll').onclick = () => { HC = 'cur'; go('hist'); };

// ---------- SUMMARY ----------
let sumMode = 'm', sumCycle = cyc(ST.today).start;
function cyclesWithData() {
  const set = new Set(ST.entries.map(e => cyc(e.date).start)); set.add(cyc(ST.today).start);
  return [...set].filter(s => s <= ST.today).sort();
}
function renderSum() {
  $('sumMode').hidden = true; markHs('sum');
  // one money language with Home: category spending (your share, bills and pocket payments left out) against each cycle's own plan
  const cycles = cyclesWithData(), sumO = o => Object.values(o).reduce((x, y) => x + y, 0);
  const catOf = (f, t) => C.catSpend(ST, f, t), billsOf = (f, t) => ST.entries.reduce((x, e) => x + (e.type === 'expense' && e.bill && !C.isPot(e.from) && e.date >= f && e.date <= t ? C.myShare(e) : 0), 0);
  const vals = cycles.map(s => sumO(catOf(s, cyc(s).end))), buds = cycles.map(s => C.periodBudget(ST, [s]).total), max = Math.max(...buds, ...vals, 1);
  $('chart').style.gridTemplateColumns = `repeat(${Math.max(cycles.length, 6)},1fr)`;
  $('chart').closest('.ledger').hidden = cycles.length < 2;
  $('chart').innerHTML = cycles.map((s, i) => { const end = cyc(s).end;
    return `<button aria-pressed="${sumMode === 'm' && s === sumCycle}" data-s="${s}" aria-label="${dl(end)} ${fm0(vals[i])}"><span class="cv num">${fm0(vals[i])}</span><i style="height:${Math.max(4, vals[i] / max * 110)}px;${buds[i] && vals[i] > buds[i] ? 'background:var(--debit)' : ''}"></i>${MN()[+end.slice(5, 7) - 1]}</button>`; }).join('');
  $('chart').querySelectorAll('button').forEach(b => b.onclick = () => { sumCycle = b.dataset.s; sumMode = 'm'; renderSum(); });
  let from, to, starts;
  if (sumMode === 'm') { from = sumCycle; to = cyc(sumCycle).end; starts = [sumCycle]; $('sumSub').textContent = `${dl(from)} – ${dly(to)}`; }
  else { from = cycles[0]; to = ST.today; starts = cycles; $('sumSub').textContent = tl(`${cycles.length} cycles · ${dly(from)} – ${dly(to)}`, `${cycles.length} รอบ · ${dly(from)} – ${dly(to)}`); }
  const sp = C.spending(ST, from, to), PB = C.periodBudget(ST, starts), mine = catOf(from, to), spent = sumO(mine), bud = PB.total, billsPaid = billsOf(from, to);
  $('budgetLine').textContent = !bud ? tl('No budget set yet. Set one per category in Settings → Categories.', 'ยังไม่ได้ตั้งงบ ตั้งได้ที่ ตั้งค่า → หมวด')
    : sumMode === 'm' ? tl(`Category budget for this cycle ฿${fm0(bud)} · bills counted on their own`, `งบหมวดของรอบ ฿${fm0(bud)} · ไม่รวมบิลประจำ`)
    : tl(`Category budget about ฿${fm0(bud / starts.length)} per cycle · bills counted on their own`, `งบหมวดเฉลี่ยรอบละ ฿${fm0(bud / starts.length)} · ไม่รวมบิลประจำ`);
  $('stats').innerHTML = `<div><span>${tl('Spent', 'ใช้ในหมวด')}</span><b class="num">${fm0(spent)}</b></div><div><span>${tl('Budget', 'งบ')}</span><b class="num" style="${bud ? '' : 'font-size:13px;font-weight:500;color:var(--ink-3)'}">${bud ? fm0(bud) : tl('not set', 'ยังไม่ตั้ง')}</b></div>` +
    (sumMode === 'm' ? `<div><span>${tl('Left', 'เหลือ')}</span><b class="num ${!bud ? '' : bud - spent < 0 ? 'neg' : 'pos'}">${bud ? fm0(bud - spent) : '—'}</b></div>` : `<div><span>${tl('Income', 'รายรับ')}</span><b class="num">${fm0(sp.income)}</b></div>`);
  { const drew = sumMode === 'm' ? C.cycleStatus(ST, to < ST.today ? to : ST.today).drewCashflow : 0;
    const bits = [billsPaid > 0 ? tl(`Bills paid ฿${fm(billsPaid)} (not in the budget above)`, `จ่ายบิลประจำไป ฿${fm(billsPaid)} (นับแยก ไม่อยู่ในงบข้างบน)`) : '', drew > 0 ? tl(`Drew ฿${fm(drew)} from Cash flow this cycle`, `รอบนี้ดึง Cash flow ฿${fm(drew)}`) : ''].filter(Boolean);
    $('sumDraw').hidden = !bits.length; $('sumDraw').textContent = bits.join(' · '); }
  // the cycle before, over the same number of days; hidden when the app holds nothing for that stretch (records started later)
  { const prevEnd = sumMode === 'm' ? C.addDays(from, -1) : null, pc = prevEnd && cyc(prevEnd), last = to < ST.today ? to : ST.today, n = prevEnd ? C.daysBetween(from, last) : 0;
    const pTo = pc && (C.addDays(pc.start, n) < pc.end ? C.addDays(pc.start, n) : pc.end), full = last >= to;
    const first = ST.entries.reduce((m, e) => !m || e.date < m ? e.date : m, ''), partial = pc && first > pc.start;
    const ok = pc && ST.entries.some(e => e.type === 'expense' && e.date >= pc.start && e.date <= pTo);
    $('cmpSec').hidden = !ok;
    if (ok) { const now = mine, was = catOf(pc.start, pTo);
      const ids = [...new Set([...Object.keys(now), ...Object.keys(was)])].map(id => ({ id, a: now[id] || 0, b: was[id] || 0 })).filter(x => x.a || x.b).sort((x, y) => Math.abs(y.a - y.b) - Math.abs(x.a - x.b));
      $('cmpSub').textContent = (full ? tl(`whole cycle ${dl(pc.start)} – ${dl(pc.end)}`, `ทั้งรอบ ${dl(pc.start)} – ${dl(pc.end)}`) : tl(`first ${n + 1} days of each`, `${n + 1} วันแรกเท่ากัน`)) + (partial ? tl(` · records start ${dl(first)}`, ` · เริ่มจด ${dl(first)}`) : '');
      $('cmpList').innerHTML = ids.length ? ids.map(x => { const d = x.a - x.b;
        return `<button type="button" class="cmprow" data-cmp="${esc(x.id)}"><span>${esc(cn(x.id))}</span><span class="num">${fm0(x.a)} <small>${tl('before', 'รอบก่อน')} ${fm0(x.b)}</small></span><b class="num ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '▲ ' : d < 0 ? '▼ ' : ''}${d ? fm0(Math.abs(d)) : tl('same', 'เท่าเดิม')}</b></button>`; }).join('')
        : `<p class="empty">${tl('No spending in either cycle yet.', 'ยังไม่มีรายจ่ายทั้งสองรอบ')}</p>`;
      $('cmpList').querySelectorAll('[data-cmp]').forEach(b => b.onclick = () => { HF = 'c:' + b.dataset.cmp; HC = 'all'; HV = 'month'; openMonths.add(from); openMonths.add(pc.start); go('hist'); }); } }
  const cats = ST.cats.filter(c => mine[c.id] || PB.byCat[c.id]);
  $('catList').innerHTML = cats.map(c => { const v = mine[c.id] || 0, b = PB.byCat[c.id] || 0, over = b > 0 && v > b;
    return `<div class="cat ${over ? 'over' : ''}"><span>${esc(L === 'th' ? c.th : c.en)}${c.arch ? ` <span class="pill">${tl('archived', 'เก็บแล้ว')}</span>` : ''}</span><span class="amt num">${fm0(v)} <span class="of">/ ${b ? fm0(b) : '—'}</span></span><span class="track"><i style="width:${b ? Math.min(100, v / b * 100) : (v ? 100 : 0)}%"></i></span></div>`; }).join('') || `<p class="empty">${tl('No spending in this period yet. Tap + to record your first one.', 'ยังไม่มีรายจ่ายในช่วงนี้ · กด + เพื่อจดรายการแรก')}</p>`;
  const places = Object.entries(sp.byPlace).sort((a, b) => b[1].amount - a[1].amount), pmax = places[0] ? places[0][1].amount : 1;
  $('placeList2').innerHTML = places.map(([n, x]) => `<div class="cat"><span>${esc(n)}</span><span class="amt num">${fm0(x.amount)} <span class="of">· ${x.count}×</span></span><span class="track"><i style="width:${x.amount / pmax * 100}%"></i></span></div>`).join('') || `<p class="empty">${tl('No places yet. Add the shop under More details when you record a spend.', 'ยังไม่มีร้าน · ใส่ชื่อร้านได้ตอนจด ใน "รายละเอียดเพิ่มเติม"')}</p>`;
  $('potSpend').textContent = sp.pots ? tl(`Paid from pockets in this period: ฿${fm(sp.pots)} (not in the budget).`, `จ่ายจากกองในช่วงนี้ ฿${fm(sp.pots)} (ไม่นับในงบ)`) : '';
}

// ---------- SPLIT SALARY (each tick records a real transfer) ----------
const nextPay = () => C.addDays(cyc(ST.today).end, 1);
const salaryIn = pay => C.salaryProgress(ST, { pay, IN: ST.salaryTo, OUT: ST.spendTo }).salary.length > 0;
// The payday the split screen works on: for the first 10 days of a cycle, the payday that started it
// (so late pay and unfinished transfers can still be ticked); after that, the next one.
function planPay() { const c = cyc(ST.today); return C.daysBetween(c.start, ST.today) <= 10 && c.start > (ST.startDate || '') ? c.start : C.addDays(c.end, 1); }
function potGoalHTML(p, i, have) {
  const per = p.monthly != null ? p.monthly : p.fixed, fixed = !!per, [h0, f0] = potRef(p, have);
  return `<div class="pgoal">
    <div class="pmode" role="group"><button type="button" id="pmA${i}" aria-pressed="${!fixed}">${tl('By goal (app works it out)', 'ตามเป้า (แอปคิดให้)')}</button><button type="button" id="pmF${i}" aria-pressed="${fixed}">${tl('Fixed per month', 'ยอดคงที่/เดือน')}</button></div>
    <label>${tl('Goal ฿', 'เป้า ฿')}<input class="field" id="pg${i}" type="number" inputmode="decimal" min="0" step="0.01" value="${p.goal ? p.goal / 100 : ''}" placeholder="${tl('none', 'ไม่มี')}"></label>
    <label>${tl('Reach by', 'ครบภายใน')}<input class="field" id="pb${i}" type="month" value="${esc(p.by || '')}"></label>
    ${fixed ? `<label>${tl('Per month ฿', 'โอน/เดือน ฿')}<input class="field" id="pm${i}" type="number" inputmode="decimal" min="0" step="0.01" value="${per / 100}"></label>` : `<label>${tl('This payday', 'รอบนี้โอน')}<b class="num" style="color:var(--ink);font-size:15px;padding:8px 0">฿${fm0(C.potPlan(p, h0, f0).amount)}</b></label>`}
    <label class="rep"><input type="checkbox" id="pr${i}" ${p.repeat ? 'checked' : ''}> ${tl('Same goal every year', 'เป้าวนทุกปี')}</label>
    <span class="pline" style="${C.potPlan(p, h0, f0).status === 'late' ? 'color:var(--debit)' : ''}">${esc(potLine(p, h0, f0))}</span>${p.by ? `<span style="grid-column:1/-1"><button type="button" class="btn link" style="padding:4px 0;font-size:13px" id="pbx${i}">${tl('Clear date', 'ล้างวันที่')}</button></span>` : ''}</div>`;
}
const monthsLeft = (by, from) => { const [y, m] = by.split('-').map(Number), [fy, fmn] = from.split('-').map(Number); return Math.max(1, (y - fy) * 12 + (m - fmn) + 1); };
// a one-off amount for a single payday (set on the split screen) beats the plan; the plan itself is unchanged
// the same payday and balance the cycle plan uses, so every screen shows one monthly amount
function potRef(p, live) { const from = planPay(); if (from > ST.today || (p.goal && live >= p.goal)) return [live, from];
  return [C.balances(ST, { asOf: C.addDays(from, -1) })['pot:' + p.id] || 0, from]; }
// an account, card or pocket name already shown somewhere else (case and spaces ignored)
function nameTaken(v, exceptKey) { const t = String(v).trim().toLowerCase();
  return [...ST.accounts.map(a => [a.k, acct(a.k)]), ...(ST.cards || []).map(c => [c.k, acct(c.k)]), ...ST.pots.filter(p => !p.arch).map(p => ['pot:' + p.id, pn(p)])]
    .some(([k, n]) => k !== exceptKey && String(n).trim().toLowerCase() === t); }
const TAKEN = () => tl('That name is already used', 'มีชื่อนี้แล้ว');
// a red line right under the field it is about (the toast stays too, for when the field is off screen)
function fieldErr(el, msg) { if (!el) return toast(msg); const row = el.closest('.ed, .addrow') || el; row.parentNode.querySelectorAll('.ferr').forEach(x => x.remove());
  el.classList.add('bad'); const d = document.createElement('div'); d.className = 'ferr'; d.setAttribute('role', 'alert'); d.textContent = msg; row.after(d);
  el.addEventListener('input', () => { el.classList.remove('bad'); d.remove(); }, { once: true }); el.scrollIntoView({ block: 'center' }); el.focus(); toast(msg); }
const BLANK = () => tl('Type a name first', 'พิมพ์ชื่อก่อน');
function monthly(p, have, from) { return p.once && p.once.pay === from ? p.once.v : C.potPlan(p, have, from).amount; }
const ym = v => `${MN()[+v.slice(5) - 1]} ${v.slice(0, 4)}`;
// one line saying where a pocket's plan stands
function potLine(p, have, from, over) {
  const x = C.potPlan(p, have, from);
  if (x.status === 'none') return tl('No monthly transfer (optional)', 'ไม่ได้โอนประจำ (ไม่ใส่ก็ได้)');
  if (x.status === 'fixed') return tl(`฿${fm0(x.per)} every month`, `เดือนละ ฿${fm0(x.per)}`);
  if (x.status === 'done') return tl(`Goal ฿${fm0(x.goal)} reached`, `ครบเป้า ฿${fm0(x.goal)} แล้ว`);
  const goal = tl(`Goal ฿${fm0(x.goal)}`, `เป้า ฿${fm0(x.goal)}`);
  if (x.status === 'open' && !x.per) return `${goal} · ${tl(`have ฿${fm0(have)} · top up when there is money left`, `มีแล้ว ฿${fm0(have)} · เติมเมื่อมีเงินเหลือ`)}`;
  if (x.status === 'open') return `${goal} · ${tl(`done ${ym(x.finish)}`, `ครบ ${ym(x.finish)}`)}`;
  if (x.status === 'late') return `${goal} ${tl(`by ${ym(x.by)}`, `ภายใน ${ym(x.by)}`)} · ${tl(`${x.late} mo late, needs ฿${fm0(x.need)}/mo`, `ช้าไป ${x.late} เดือน ต้องเดือนละ ฿${fm0(x.need)}`)}`;
  const early = x.per > x.need ? tl(` · at ฿${fm0(x.per)}/mo done ${ym(x.finish)}`, ` · โอนเดือนละ ฿${fm0(x.per)} ครบ ${ym(x.finish)}`) : '';
  if (over) return `${goal} ${tl(`by ${ym(x.by)}`, `ภายใน ${ym(x.by)}`)} · ${tl(`needs ฿${fm0(x.need)}/mo · plan is over the salary`, `ต้องเดือนละ ฿${fm0(x.need)} · แผนยังเกินเงินเดือน`)}`;
  return `${goal} ${tl(`by ${ym(x.by)}`, `ภายใน ${ym(x.by)}`)} · ${tl(`on track (needs ฿${fm0(x.need)}/mo)`, `ทันกำหนด (ต้องเดือนละ ฿${fm0(x.need)})`)}${early}`;
}
// ---------- CYCLE PLAN (salary · pockets · bills · categories for one cycle) ----------
// Defaults live on state (salary, cats[].b, pots[].monthly); edits here for one cycle go to state.cyclePlans[start].
const planCardHTML = (sal, plan, parts) => { const d = sal - plan;
  // over plan: calm card that says where the money goes, with one way to fix it (red is kept for real problems)
  if (d < 0 && parts) return `<div class="pw"><span class="k">${tl(`Plan is ฿${fm0(-d)} more than the salary ฿${fm0(sal)}`, `แผนเกินเงินเดือน ฿${fm0(-d)} (เงินเดือน ${fm0(sal)})`)}</span>
    <small>${tl(`Categories ${fm0(parts.cats)} · bills ${fm0(parts.bills)} · pockets ${fm0(parts.pots)}`, `งบหมวด ${fm0(parts.cats)} · บิล ${fm0(parts.bills)} · เข้ากอง ${fm0(parts.pots)}`)}</small></div>
    <button type="button" class="pwfix" id="cpFix">${tl('Lower a budget', 'ลดงบหมวด')}</button>`;
  return `<div><span class="k">${tl(`Salary ${fm0(sal)} · plan ${fm0(plan)}`, `เงินเดือน ${fm0(sal)} · แผน ${fm0(plan)}`)}</span><b>${d < 0 ? tl('Over ', 'เกิน ') : d > 0 ? tl('Left ', 'เหลือ ') : ''}฿${fm0(Math.abs(d))}</b></div>
  <span class="k" style="text-align:right">${d === 0 ? tl('Exactly the salary', 'พอดีเงินเดือน') : d < 0 ? tl('Lower a line below', 'ลดบางรายการด้านล่าง') : tl('Not planned yet', 'ยังไม่ได้วางแผน')}<br><small>${tl('Extra money not counted', 'ไม่นับเงินพิเศษ')}</small></span>`; };
const assignHTML = left => `<div><span class="k">${tl('Left to assign', 'เหลือให้แบ่ง')}</span><b>${left < 0 ? '−' : ''}฿${fm0(Math.abs(left))}</b></div>
  <span class="k" style="text-align:right">${left === 0 ? tl('All assigned', 'แบ่งครบแล้ว') : left < 0 ? tl('Over by this much', 'แบ่งเกินไป') : tl('Must reach 0', 'ต้องเป็น 0 ถึงจะครบ')}</span>`;
// each bill for the cycle shown on the plan: paid (tap to see the entry), paid ahead, finished, or not paid (tap to record)
function billRows(start) {
  const c = cyc(ST.today), S = C.billStatus(ST, ST.today); // bills of the cycle we are in, the same one + records into
  return S.map(x => { const paid = ST.entries.filter(e => e.bill === x.id && e.date >= c.start && e.date <= c.end).sort((a, b) => a.date.localeCompare(b.date)), last = paid[paid.length - 1];
    const st = x.prepaid ? `✓ ${tl(`Paid ahead until ${ymL(x.paidUntil)}`, `จ่ายล่วงหน้าถึง ${ymL(x.paidUntil)}`)}`
      : x.ended ? tl(`Finished (last month ${ymL(x.until)})`, `จบแล้ว (จ่ายถึง ${ymL(x.until)})`)
      : !x.left ? `✓ ${x.to ? tl('Moved', 'โอนแล้ว') : tl('Paid', 'จ่ายแล้ว')} ${last ? dl(last.date) : ''}${last && last.off ? tl(' · outside the app', ' · จ่ายนอกแอป') : ''}`
      : paid.length ? `◐ ${tl(`Paid ฿${fm0(x.paid)} · ฿${fm0(x.left)} left`, `จ่ายแล้ว ฿${fm0(x.paid)} · เหลือ ฿${fm0(x.left)}`)}` : `○ ${tl(`Not paid yet ฿${fm0(x.left)}`, `ยังไม่จ่าย ฿${fm0(x.left)}`)}`;
    const ok = x.prepaid || x.ended || !x.left;
    const act = last && ok && !x.prepaid ? `data-bsee="${last.id}"` : !ok ? `data-bpay="${esc(x.id)}"` : '';
    return `<${act ? 'button type="button"' : 'div'} class="ln bstat${ok ? ' ok' : ''}" ${act}><span class="k">${esc(billName(x))}<small>${esc(st)}</small></span><span class="num">${fm0(x.amount)}${act ? ' ›' : ''}</span></${act ? 'button' : 'div'}>`; }).join('')
    || `<div class="ln"><span class="k">${tl('No monthly bills', 'ไม่มีบิลประจำ')}</span></div>`;
}
// the whole salary on one card: bills, category budgets, pockets, and what is left (goes to Cash flow at cycle close)
function paintOv(pay, sal, recorded, cats, potMap) {
  const P = C.planFor(ST, pay), end = cyc(pay).end.slice(0, 7), inN = acct(ST.salaryTo);
  const BL = (ST.bills || []).filter(b => !C.isPot(b.from)), on = b => !((b.paidUntil && end <= b.paidUntil) || (b.until && end > b.until));
  const isCardB = b => (ST.cards || []).some(c => c.k === b.from);
  const pots = ST.pots.filter(p => !p.arch && (potMap[p.id] || 0) > 0), potSum = Object.values(potMap).reduce((a, b) => a + b, 0), left = sal - P.bills - cats - potSum;
  // one bill per line, amount on the right; paid-ahead bills last, on their own muted line
  const billD = [...BL.filter(on).map(b => `<div class="li"><span>${esc(billName(b))}${isCardB(b) ? ' ' + tl('(card)', `(บัตร ${esc(acct(b.from))})`) : ''}${b.to ? ' ' + tl('(investing)', '(ลงทุน)') : ''}</span><span class="num">${fm0(b.amount)}</span></div>`),
    ...BL.filter(b => !on(b)).map(b => `<div class="li m"><span>${esc(billName(b))} ${tl('paid ahead', 'จ่ายล่วงหน้าแล้ว')}</span><span>${tl('not counted', 'ไม่นับ')}</span></div>`)].join('');
  const edT = `<span class="edt">${tl('Edit ›', 'แก้ ›')}</span>`;
  $('planOv').innerHTML = `<h3>${pay > ST.today ? tl('Next cycle overview', 'ภาพรวมรอบหน้า') : tl('This cycle overview', 'ภาพรวมรอบนี้')}</h3><p class="sub">${dl(cyc(pay).start)} – ${dl(cyc(pay).end)} · ${tl('where the salary goes', 'เงินเดือนแบ่งไปไหนบ้าง')}</p>
    <div class="r"><span>${tl(`Salary into ${inN}`, `เงินเดือนเข้า ${inN}`)}<small>${recorded ? `✓ ${tl('Recorded', 'จดแล้ว')}` : `○ ${tl('Not recorded yet', 'ยังไม่จด')}`}${sal !== ST.salary ? ' · ' + tl(`usual ${fm0(ST.salary)}`, `ปกติ ${fm0(ST.salary)}`) : ''}</small></span><b class="num">${fm0(sal)}</b></div>
    <button type="button" class="r tap" data-jump="cpBillSec"><span>${tl(`Bills (${BL.filter(on).length})`, `บิล (${BL.filter(on).length} รายการ)`)}${edT}</span><span class="num">−${fm0(P.bills)}</span></button>${billD}
    <button type="button" class="r tap" data-jump="cpCats"><span>${tl('Category budgets', 'งบใช้จ่ายตามหมวด')}${edT}</span><span class="num">−${fm0(cats)}</span></button>
    <button type="button" class="r tap" data-jump="cpPots"><span>${tl('Into MAKE pockets', 'โอนเข้ากอง MAKE')}${edT}</span><span class="num">−${fm0(potSum)}</span></button>${pots.map(p => `<div class="li"><span>${esc(pn(p))}</span><span class="num">${fm0(potMap[p.id])}</span></div>`).join('')}
    ${left < 0 ? `<div class="short"><div class="r"><span>${tl('Short · plan is over the salary', 'ขาด · แผนเกินเงินเดือน')}</span><b class="num">฿${fm0(-left)}</b></div><p>${tl(`Lower a budget or a pocket so the total stays within ${fm0(sal)}`, `ลดงบหมวดหรือยอดกองให้รวมกันไม่เกิน ${fm0(sal)}`)}</p></div>`
      : `<div class="r tot"><span>${tl('Left → Cash flow at cycle close', 'เหลือ → เก็บเข้า Cash flow ตอนปิดรอบ')}</span><b class="num okc">${fm0(left)}</b></div>`}`;
  $('planOv').querySelectorAll('[data-jump]').forEach(b => b.onclick = () => { const f = document.querySelector('#s-plan .cpfold'); if (!f) return; f.open = true; setTimeout(() => { const t = $(b.dataset.jump), bar = document.querySelector('#s-plan .assign'); if (t) scrollTo({ top: t.getBoundingClientRect().top + scrollY - (bar ? bar.offsetHeight : 0) - 16 }); }, 30); }); // land below the sticky over-plan bar
}
function renderCyclePlan() {
  const start = planPay(), c = cyc(start), P = C.planFor(ST, start), ov = (ST.cyclePlans || {})[start] || {}, ovc = ov.cats || {};
  const PD = C.planFor({ ...ST, pots: ST.pots.map(p => { const q = { ...p }; delete q.once; return q; }) }, start); // defaults, without this-cycle amounts
  const bal = C.balances(ST), sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  const pots = [...ST.pots.filter(p => !p.arch && p.id !== 'cashflow'), ...ST.pots.filter(p => p.id === 'cashflow')], cats = ST.cats.filter(x => !x.arch); // Cash flow last: an amount to keep from the start, 0 is fine
  const bills = (ST.bills || []).filter(b => !C.isPot(b.from));
  const v = n => n / 100;
  { const nx = start > ST.today, f = document.querySelector('#s-plan .cpfold > summary'); if (f) f.innerHTML = `<span>${nx ? tl('Edit next cycle plan', 'แก้แผนรอบหน้า') : tl('Edit this cycle plan', 'แก้แผนรอบนี้')}<small>${tl('Budgets · bills · pockets', 'งบหมวด · บิล · กอง')}</small></span>`; }
  $('cpSub').textContent = (start > ST.today ? tl('Next cycle ', 'รอบหน้า ') : tl('This cycle ', 'รอบนี้ ')) + `${dl(c.start)} – ${dl(c.end)}`;
  const catRow = x => { const via = P.viaBill[x.id] || 0, now = ovc[x.id] != null ? ovc[x.id] : (x.b || 0), over = ovc[x.id] != null && ovc[x.id] !== (x.b || 0);
    return `<div class="ln"><span class="k">${esc(L === 'th' ? x.th : x.en)}<small>${tl('Default', 'ค่าตั้งต้น')} ${fm0(x.b || 0)}${via ? ` · <button type="button" class="vbill" data-vbill>${tl(`bill ฿${fm0(via)} counted under bills`, `บิล ฿${fm0(via)} นับในบิลประจำแล้ว`)}</button>` : ''}</small></span>
      <span class="pin"><span class="row">${over ? `<button type="button" class="was" data-usedef="${esc(x.id)}" aria-label="${tl('Use default', 'ใช้ค่าตั้งต้น')} ${fm0(x.b || 0)}">↺ ${fm0(x.b || 0)}</button>` : ''}<input class="field${over ? ' ch' : ''}" type="number" inputmode="decimal" min="0" step="0.01" data-pc="${esc(x.id)}" data-via="${via}" value="${v(now)}" aria-label="${esc(L === 'th' ? x.th : x.en)}"></span>
      ${over ? `<button type="button" class="mkdef" data-mkdef="${esc(x.id)}">${tl('Make default', 'ตั้งเป็นค่าตั้งต้น')}</button>` : ''}</span></div>`; };
  $('cyclePlan').innerHTML = `
    <div class="ledger"><div class="ln"><span class="k">${start > ST.today ? tl('Salary next cycle', 'เงินเดือนรอบหน้า') : tl('Salary this cycle', 'เงินเดือนรอบนี้')}<small>${tl('Usual', 'ค่าปกติ')} ฿${fm0(ST.salary)}</small></span>
      <input class="field${ov.salary != null && ov.salary !== ST.salary ? ' ch' : ''}" id="cpSal" type="number" inputmode="decimal" min="0" step="0.01" value="${v(P.salary)}" aria-label="${tl('Salary this cycle', 'เงินเดือนรอบนี้')}"></div></div>
    <div class="assign" id="cpAssign"></div>
    <div class="sec" id="cpPots"><h2><span class="h">${tl('Save to MAKE', 'โอนเก็บ MAKE ต้นรอบ')}</span><span class="num" id="cpPotSum">฿${fm0(sum(P.pots))}</span></h2><div class="ledger">
      ${pots.map(p => { const over = !!(p.once && p.once.pay === start), d = PD.pots[p.id] || 0;
        return `<div class="ln"><span class="k">${esc(pn(p))}<small>${p.id === 'cashflow' ? tl('Keep leftover from the start · 0 is fine · what is left at close still comes here', 'เก็บเงินเหลือตั้งแต่ต้นรอบ · ใส่ 0 ได้ · ที่เหลือตอนปิดรอบยังเข้ากองนี้') : esc(potLine(p, bal['pot:' + p.id] || 0, start, C.leftToAssign(ST, start) < 0))}${over ? ' · ' + tl(`Default ${fm0(d)}`, `ค่าตั้งต้น ${fm0(d)}`) : ''}</small></span>
        <span class="pin"><span class="row">${over ? `<button type="button" class="was" data-usedefp="${esc(p.id)}" aria-label="${tl('Use default', 'ใช้ค่าตั้งต้น')} ${fm0(d)}">↺ ${fm0(d)}</button>` : ''}<input class="field${over ? ' ch' : ''}" type="number" inputmode="decimal" min="0" step="0.01" data-pp="${esc(p.id)}" value="${P.pots[p.id] ? v(P.pots[p.id]) : ''}" placeholder="0" aria-label="${esc(pn(p))}"></span>
        ${over ? `<button type="button" class="mkdef" data-mkdefp="${esc(p.id)}">${tl('Make default', 'ตั้งเป็นค่าตั้งต้น')}</button>` : ''}</span></div>`; }).join('') || `<div class="ln"><span class="k">${tl('No pockets yet', 'ยังไม่มีกอง')}</span></div>`}</div></div>
    <div class="sec" id="cpBillSec"><h2><span class="h">${tl('Monthly bills', 'บิลประจำ')}</span><span class="num">฿${fm0(P.bills)}</span></h2><div class="ledger">
      ${billRows(start)}</div>
      <button type="button" class="btn link" id="cpBills">${tl('Change bills in Settings ›', 'แก้บิลในตั้งค่า ›')}</button></div>
    <div class="sec" id="cpCats"><h2><span class="h">${tl('Spending categories', 'หมวดใช้จ่าย')}</span><span class="num" id="cpCatSum">฿${fm0(sum(P.cats))}</span></h2><div class="ledger">${cats.filter(x => P.cats[x.id] > 0).map(catRow).join('')}${(z => z.length ? `<details class="zfold"><summary>${tl(`${z.length} categories with no extra budget (none set, or paid as a bill)`, `หมวดที่ไม่มีงบเพิ่ม (ไม่ตั้งงบ หรือจ่ายผ่านบิล) ${z.length} หมวด`)}</summary>${z.map(catRow).join('')}</details>` : '')(cats.filter(x => !(P.cats[x.id] > 0)))}</div></div>`;
  // live total while typing; the value is stored on change
  const read = (sel, f) => [...$('cyclePlan').querySelectorAll(sel)].reduce((s, i) => { const x = String(i.value).trim() === '' ? 0 : C.toSatang(i.value); return s + (x >= 0 ? Math.max(0, x - (+i.dataset.via || 0)) : 0); }, 0); // a bill's part is already in Monthly bills
  const live = () => { const sal = C.toSatang($('cpSal').value) || 0, pp = read('[data-pp]'), cc = read('[data-pc]');
    const left = sal - pp - P.bills - cc;
    $('cpAssign').className = 'assign' + (left === 0 ? ' ok' : left < 0 ? ' warn' : ''); $('cpAssign').innerHTML = planCardHTML(sal, pp + P.bills + cc, { cats: cc, bills: P.bills, pots: pp });
    if ($('cpFix')) $('cpFix').onclick = () => { const big = [...$('cyclePlan').querySelectorAll('[data-pc]')].sort((a, b) => (C.toSatang(b.value) || 0) - (C.toSatang(a.value) || 0))[0]; if (big) { big.scrollIntoView({ block: 'center' }); big.focus(); } };
    $('cpPotSum').textContent = '฿' + fm0(pp); $('cpCatSum').textContent = '฿' + fm0(cc);
    const pm = {}; $('cyclePlan').querySelectorAll('[data-pp]').forEach(i => { const x = String(i.value).trim() === '' ? 0 : C.toSatang(i.value); pm[i.dataset.pp] = x > 0 ? x : 0; });
    if ($('planOv').innerHTML) { const gs = C.salaryProgress(ST, { pay: start, IN: ST.salaryTo, OUT: ST.spendTo, pots: [] }).salary.reduce((a, e) => a + e.amount, 0); paintOv(start, gs || sal, !!gs, cc, pm); } }; // once the salary is recorded, the card uses what really arrived
  live();
  $('cyclePlan').querySelectorAll('input').forEach(i => i.oninput = live);
  const own = () => ((ST.cyclePlans ||= {})[start] ||= {});
  const tidy = () => { const o = ST.cyclePlans && ST.cyclePlans[start]; if (!o) return; if (o.cats && !Object.keys(o.cats).length) delete o.cats; if (!Object.keys(o).length) delete ST.cyclePlans[start]; };
  // re-draw after the browser moves focus (Tab / Next), then put focus back on that same field
  const done = () => { tidy(); persist(); setTimeout(() => { const a = document.activeElement, inPlan = a && a.closest && a.closest('#cyclePlan');
    const sel = !inPlan ? null : a.id ? '#' + a.id : a.dataset.pc ? `[data-pc="${a.dataset.pc}"]` : a.dataset.pp ? `[data-pp="${a.dataset.pp}"]` : null;
    renderPlan(); const b = sel && $('cyclePlan').querySelector(sel); if (b) b.focus(); }); };
  $('cpSal').onchange = ev => { const x = C.toSatang(ev.target.value); if (!(x > 0)) { toast(tl('Enter an amount above 0', 'ใส่ยอดมากกว่า 0')); return renderPlan(); }
    if (x === ST.salary) delete own().salary; else own().salary = x; done(); };
  $('cyclePlan').querySelectorAll('[data-pc]').forEach(i => i.onchange = () => { const cat = ST.cats.find(x => x.id === i.dataset.pc), t = i.value.trim(), x = t === '' ? 0 : C.toSatang(t);
    if (!(x >= 0)) { toast(tl('Budget cannot be negative', 'งบติดลบไม่ได้')); return renderPlan(); }
    const o = own(); o.cats ||= {}; if (x === (cat.b || 0)) delete o.cats[cat.id]; else o.cats[cat.id] = x; done(); });
  $('cyclePlan').querySelectorAll('[data-mkdef]').forEach(b => b.onclick = () => { const cat = ST.cats.find(x => x.id === b.dataset.mkdef);
    const inp = $('cyclePlan').querySelector(`[data-pc="${CSS.escape(cat.id)}"]`), typed = inp ? C.toSatang(inp.value) : NaN; // use what is in the box, even if not saved yet
    cat.b = typed >= 0 ? typed : ovc[cat.id]; const o = own(); if (o.cats) delete o.cats[cat.id]; done(); toast(tl('Saved as the default for every cycle', 'ตั้งเป็นค่าตั้งต้นทุกรอบแล้ว')); });
  $('cyclePlan').querySelectorAll('[data-vbill]').forEach(b => b.onclick = () => document.getElementById('cpBills').scrollIntoView({ block: 'center' }));
  $('cyclePlan').querySelectorAll('[data-usedef],[data-mkdef],[data-usedefp],[data-mkdefp]').forEach(b => b.onpointerdown = e => e.preventDefault()); // keep field focus so the first tap counts
  $('cyclePlan').querySelectorAll('[data-usedef]').forEach(b => b.onclick = () => { const o = own(); if (o.cats) delete o.cats[b.dataset.usedef];
    done(); toast(tl(`${cn(b.dataset.usedef)}: back to the default`, `${cn(b.dataset.usedef)} ใช้ค่าตั้งต้นแล้ว`)); });
  $('cyclePlan').querySelectorAll('[data-pp]').forEach(i => i.onchange = () => { const p = ST.pots.find(x => x.id === i.dataset.pp), t = i.value.trim(), cur = P.pots[p.id] || 0;
    if (t === '') return renderPlan(); // blank: back to the shown amount
    const x = C.toSatang(t);
    if (!(x >= 0)) { toast(tl('Amounts must be 0 or more', 'ยอดต้องเป็น 0 ขึ้นไป')); return renderPlan(); }
    if (x === cur) return renderPlan();
    if (x === (PD.pots[p.id] || 0)) delete p.once; else p.once = { pay: start, v: x }; done(); }); // this cycle only; Make default keeps it
  $('cyclePlan').querySelectorAll('[data-mkdefp]').forEach(b => b.onclick = () => { const p = ST.pots.find(x => x.id === b.dataset.mkdefp);
    const inp = $('cyclePlan').querySelector(`[data-pp="${CSS.escape(p.id)}"]`), typed = inp ? C.toSatang(inp.value || '0') : NaN;
    { const cur = cyc(ST.today).start; if (cur !== start) { const oc = ((ST.cyclePlans ||= {})[cur] ||= {}); if (!oc.pots) oc.pots = { ...C.planFor(ST, cur).pots }; } } // planning the next cycle: the cycle we are in keeps its pocket amounts
    p.monthly = typed >= 0 ? typed : p.once.v; delete p.fixed; delete p.once; if (!p.monthly) delete p.monthly; done(); toast(tl('Saved as the default for every cycle', 'ตั้งเป็นค่าตั้งต้นทุกรอบแล้ว')); });
  $('cyclePlan').querySelectorAll('[data-usedefp]').forEach(b => b.onclick = () => { const p = ST.pots.find(x => x.id === b.dataset.usedefp); delete p.once;
    done(); toast(tl(`${pn(p)}: back to the default`, `${pn(p)} ใช้ค่าตั้งต้นแล้ว`)); });
  $('cpBills').onclick = () => { go('set'); openFold('Monthly must-pay bills'); };
  $('cyclePlan').querySelectorAll('[data-bpay]').forEach(b => b.onclick = () => { const x = C.billStatus(ST, ST.today).find(y => y.id === b.dataset.bpay); if (x) payBill(x, 'plan'); });
  $('cyclePlan').querySelectorAll('[data-bsee]').forEach(b => b.onclick = () => startEdit(+b.dataset.bsee, 'plan'));
}
function renderPlan() {
  renderCyclePlan();
  const pay = planPay(), SAL = C.planFor(ST, pay).salary, IN = ST.salaryTo, OUT = ST.spendTo, inN = acct(IN), outN = acct(OUT);
  const when = ST.today > pay ? ST.today : pay; // late salary: record on the day it arrives
  const potIds = ST.pots.filter(p => !p.arch).map(p => p.id);
  const got = C.salaryProgress(ST, { pay, IN, OUT, pots: potIds });
  const sumE = l => l.reduce((a, e) => a + e.amount, 0);
  // pocket amounts from balances before this payday's own pocket moves, so recording one never changes the targets
  const mine = new Set(Object.values(got.pots).flat().map(e => e.id));
  const bal = C.balances({ ...ST, entries: ST.entries.filter(e => !mine.has(e.id)) });
  const PP = C.planFor(ST, pay).pots, list = ST.pots.filter(p => !p.arch).map(p => ({ p, plan: PP[p.id] || 0, got: sumE(got.pots[p.id] || []) })).filter(x => x.plan > 0 || x.got > 0);
  const toPots = list.reduce((s, x) => s + x.plan, 0);
  const end = cyc(pay).end.slice(0, 7);
  const keepB = IN === OUT ? [] : (ST.bills || []).filter(b => b.from === IN && !(b.paidUntil && end <= b.paidUntil) && !(b.until && end > b.until));
  const keep = keepB.reduce((s, b) => s + b.amount, 0);
  { const pv = openPrevCycle(), n = $('planOld'); n.hidden = !(pv && pv.end < pay);
    if (!n.hidden) { n.innerHTML = `${tl(`Close the cycle ${dl(pv.start)} – ${dl(pv.end)} first, so its leftover is not mixed into this salary.`, `ปิดรอบ ${dl(pv.start)} – ${dl(pv.end)} ก่อน เงินที่เหลือจะได้ไม่ปนกับเงินเดือนใหม่`)} <button type="button" class="btn link" id="planOldGo">${tl('Close it ›', 'ไปปิดรอบ ›')}</button>`; $('planOldGo').onclick = () => { go('home'); setTimeout(() => $('endCard').scrollIntoView({ block: 'center' }), 50); }; } }
  $('planSub').textContent = (pay > ST.today ? tl('Next payday ', 'เงินเดือนรอบหน้า ') : tl('Payday ', 'เงินเดือนวันที่ ')) + dly(pay);
  $('planHint').textContent = tl('Move the money in your bank app, then record it with + (or tap Record here). Lines tick themselves.', 'โอนในแอปธนาคารก่อน แล้วจดด้วยปุ่ม + (หรือกด "จด" ตรงนี้) · บรรทัดจะติ๊กเอง');
  const open = f => { F = { ...blankForm(), date: when, fromPlan: true, back: 'plan', ...f }; go('add'); };
  const L0 = [{ t: tl(`Salary into ${inN}`, `เงินเดือนเข้า ${inN}`), plan: SAL, got: got.salary,
      rec: amt => open({ type: 'income', incCat: 'salary', to: IN, amount: (amt / 100).toFixed(2) }) }];
  const SALr = sumE(got.salary) || SAL; // once the salary is recorded, move what really arrived
  if (IN !== OUT) L0.push({ t: tl(`Move ${inN} → ${outN}`, `โอน ${inN} → ${outN}`), plan: SALr - keep, got: got.move,
      sub: keep ? tl(`${fm0(SALr)} − bills paid from ${inN} ${fm0(keep)}`, `${fm0(SALr)} − บิลที่จ่ายจาก ${inN} ${fm0(keep)}`) : '',
      rec: amt => open({ type: 'transfer', tFrom: IN, tTo: OUT, amount: (amt / 100).toFixed(2) }) });
  if (list.length) L0.push({ t: tl(`Move ${outN} → MAKE`, `โอน ${outN} → MAKE`), plan: toPots, got: Object.values(got.pots).flat(), pots: true,
      rec: () => { const m = Object.fromEntries(list.map(x => [x.p.id, x.plan > x.got ? ((x.plan - x.got) / 100).toFixed(2) : ''])), P = C.planFor(ST, pay);
        const room = (sumE(got.salary) || P.salary) - P.bills - Object.values(P.cats).reduce((a, b) => a + b, 0); // what the salary leaves for pockets after bills and budgets
        open({ type: 'transfer', tFrom: OUT, tTo: MK, potSplit: { ...m }, potPlan: m, potRoom: { room, done: list.reduce((a, x) => a + x.got, 0), sal: sumE(got.salary) || P.salary, bills: P.bills } }); } });
  const state = l => { const g = sumE(l.got); return !g ? 'none' : g < l.plan ? 'part' : 'done'; };
  const lineHTML = (l, n) => { const g = sumE(l.got), st = state(l), last = l.got.length ? l.got.map(e => e.date).sort().pop() : '';
    const status = st === 'none' ? `○ ${tl('Not recorded yet', 'ยังไม่จด')} ฿${fm0(l.plan)}`
      : st === 'part' ? `◐ ${tl(`Recorded ฿${fm0(g)} of ฿${fm0(l.plan)}`, `จดแล้ว ฿${fm0(g)} จาก ฿${fm0(l.plan)}`)}`
      : `✓ ${tl(`Recorded ฿${fm0(g)}`, `จดแล้ว ฿${fm0(g)}`)} · ${dl(last)}${g > l.plan ? tl(` (฿${fm0(g - l.plan)} over plan)`, ` (เกินแผน ฿${fm0(g - l.plan)})`) : ''}`;
    const pots = l.pots ? `<details class="zfold"><summary>${tl(`See each pocket (${list.length})`, `ดูทีละกอง (${list.length})`)}</summary><div class="ppots">${list.map(x => { const ge = (got.pots[x.p.id] || []), le = ge[ge.length - 1]; return `<${le ? `button type="button" data-see="${le.id}"` : 'div'} class="pp"><span>${esc(pn(x.p))}<small>${esc(potLine(x.p, bal['pot:' + x.p.id] || 0, pay))}</small></span><b class="num">${x.got ? (x.got >= x.plan ? '✓ ' : '') + fm0(x.got) + ' / ' : ''}${fm0(x.plan)}${le ? ' ›' : ''}</b></${le ? 'button' : 'div'}>`; }).join('')}</div></details>` : '';
    const btn = st === 'none' ? `<button type="button" class="btn" data-rec="${n}">${tl(`Record ฿${fm0(l.plan)}`, `จด ฿${fm0(l.plan)}`)}</button>`
      : st === 'part' ? `<button type="button" class="btn link" data-rec="${n}">${tl(`Record ฿${fm0(l.plan - g)} more`, `จดเพิ่ม ฿${fm0(l.plan - g)}`)}</button>` : '';
    const seen = l.got.length && !l.pots ? `<div class="pseen">${l.got.map(e => `<button type="button" class="btn link" data-see="${e.id}">${dl(e.date)} ${esc(e.type === 'income' ? acct(e.to) : acct(e.from) + ' → ' + acct(e.to))} ฿${fm0(e.amount)}</button>`).join('')}</div>` : '';
    return `<div class="pstep ${st === 'done' ? 'done' : ''}"><div class="ph"><span class="pn">${st === 'done' ? '✓' : n + 1}</span><span class="pt">${esc(l.t)}${l.sub ? `<small>${esc(l.sub)}</small>` : ''}<small class="pst">${status}</small></span><b class="num">฿${fm0(l.plan)}</b></div>${pots}${seen}${btn}</div>`; };
  { const P = C.planFor(ST, pay), gs = sumE(got.salary); paintOv(pay, gs || P.salary, !!gs, Object.values(P.cats).reduce((a, b) => a + b, 0), P.pots); }
  $('alloc').innerHTML = L0.map(lineHTML).join('');
  $('alloc').querySelectorAll('[data-rec]').forEach(b => b.onclick = () => { const l = L0[+b.dataset.rec]; l.rec(Math.max(0, l.plan - sumE(l.got))); });
  $('alloc').querySelectorAll('[data-see]').forEach(b => b.onclick = () => startEdit(+b.dataset.see, 'plan'));
  const nDone = L0.filter(l => state(l) === 'done').length;
  $('doneCount').textContent = nDone === L0.length ? tl('All recorded this payday', 'ครบแล้วรอบนี้') : `${nDone} / ${L0.length}`;
}

// ---------- SETTINGS ----------
const ACCENTS = [{ id: 'marigold', l: '#c9760a', d: '#f4a52a' }, { id: 'jade', l: '#1f8a64', d: '#4cc79a' }, { id: 'sky', l: '#2468c9', d: '#6aa6ff' }, { id: 'rose', l: '#c23a5c', d: '#ff7a9a' }, { id: 'violet', l: '#6d4bd1', d: '#a98bff' }, { id: 'graphite', l: '#3c4658', d: '#c9d1de' }];
let PREF = { accent: 'marigold', custom: null, theme: 'light' }; try { Object.assign(PREF, JSON.parse(localStorage.getItem('pref') || '{}')); } catch (e) {}
const savePref = () => { try { localStorage.setItem('pref', JSON.stringify(PREF)); } catch (e) {} };
const isDark = () => PREF.theme === 'dark' || (PREF.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
const inkFor = hex => { const n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#16110a' : '#ffffff'; };
function applyLook() {
  const root = document.documentElement;
  PREF.theme === 'system' ? root.removeAttribute('data-theme') : root.setAttribute('data-theme', PREF.theme);
  const x = ACCENTS.find(a => a.id === PREF.accent) || ACCENTS[0], a = PREF.accent === 'custom' && PREF.custom ? PREF.custom : (isDark() ? x.d : x.l);
  root.style.setProperty('--marigold', a); root.style.setProperty('--marigold-ink', inkFor(a));
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyLook);
function renderSet() {
  { const live = ST.incCats.filter(c => !c.arch).length;
    $('incEd').innerHTML = ST.incCats.map((c, i) => `<div class="ed"><span class="name" style="flex:1">${esc(L === 'th' ? c.th : c.en)}</span><button class="act" id="ih${i}" aria-pressed="${!!c.arch}">${c.arch ? tl('Show', 'แสดง') : tl('Hide', 'ซ่อน')}</button></div>`).join('');
    ST.incCats.forEach((c, i) => $('ih' + i).onclick = () => { if (!c.arch && live <= 1) return toast(tl('Keep at least one kind', 'ต้องเหลืออย่างน้อย 1 ประเภท'));
      c.arch = !c.arch; persist(); toast(c.arch ? tl(`Hid ${cn(c.id)}. Past entries keep it.`, `ซ่อน ${cn(c.id)} แล้ว รายการเก่ายังอยู่`) : tl(`${cn(c.id)} is back`, `แสดง ${cn(c.id)} แล้ว`)); renderSet(); }); }
  { const bal = C.balances(ST), list = [...new Set([...friendList(), ...Object.keys(bal).filter(k => C.isPerson(k) && bal[k]).map(k => k.slice(7)), ...Object.keys(ST.refunds || {})])];
    $('pplEd').innerHTML = list.length ? list.map((p, i) => { const v = bal['person:' + p] || 0;
      return `<div class="ed"><input class="name" id="pn${i}" value="${esc(p)}" aria-label="${esc(p)}"><button class="act" id="prf${i}" aria-pressed="${isRefund(p)}">${isRefund(p) ? tl('Refund ✓', 'เงินรอคืน ✓') : tl('Is a refund?', 'เป็นเงินรอคืน?')}</button><span class="hint" style="font-size:13px">${v > 0 ? (isRefund(p) ? tl('waiting', 'รอคืน') : tl('owes you', 'ค้างคุณ')) + ' ' + fm0(v) : v < 0 ? tl('you owe', 'คุณค้าง') + ' ' + fm0(-v) : tl('settled', 'ไม่มียอดค้าง')}</span>${v ? '' : `<button class="act" id="pd${i}">${tl('Remove', 'ลบ')}</button>`}</div>`; }).join('')
      : `<p class="hint">${tl('Friends appear here once you split a bill with them.', 'ชื่อเพื่อนจะขึ้นที่นี่เมื่อหารรายการกับเขา')}</p>`;
    list.forEach((p, i) => { $('pn' + i).onchange = ev => { const n = ev.target.value.trim();
        if (!n) { ev.target.value = p; return; }
        if (n !== p && list.includes(n)) { ev.target.value = p; toast(tl(`${n} already exists`, `มีชื่อ ${n} อยู่แล้ว`)); return; }
        renamePerson(p, n); toast(tl(`Renamed to ${n}`, `เปลี่ยนชื่อเป็น ${n} แล้ว`)); renderSet(); };
      $('prf' + i).onclick = () => { ST.refunds = { ...(ST.refunds || {}) }; if (isRefund(p)) { delete ST.refunds[p]; toast(tl(`${p} is a person again`, `${p} กลับเป็นคนแล้ว`)); } else { ST.refunds[p] = refundTarget(p); toast(tl(`${p} moved to Refunds pending`, `ย้าย ${p} ไปที่เงินรอคืนแล้ว`)); } persist(); renderSet(); };
      const d = $('pd' + i); if (d) d.onclick = () => { if (!d.dataset.armed) { d.dataset.armed = 1; d.textContent = tl('Tap again', 'แตะอีกครั้ง'); return; }
        const was = { people: [...ST.people], hidden: [...(ST.hiddenPeople || [])] }; undoStack = () => { ST.people = was.people; ST.hiddenPeople = was.hidden; };
        ST.people = ST.people.filter(x => x !== p); ST.hiddenPeople = [...new Set([...(ST.hiddenPeople || []), p])]; persist(); toast(tl(`Removed ${p}. Past entries keep the name.`, `ลบ ${p} แล้ว รายการเก่ายังมีชื่อนี้อยู่`), true); renderSet(); }; }); }
  // the running version = the cache this copy was loaded from (old caches are deleted when a new version takes over)
  // the version actually running = the worker in control of this page
  { const c = navigator.serviceWorker && navigator.serviceWorker.controller, el = $('verInfo');
    if (c && el) { const ch = new MessageChannel(); ch.port1.onmessage = ev => { el.textContent = tl('Version ', 'เวอร์ชัน ') + String(ev.data).replace(/^beta-runway-/, 'beta ').replace(/^runway-?/, ''); el.hidden = false; }; c.postMessage('ver', [ch.port2]); } }
  $('swatches').innerHTML = ACCENTS.map(x => `<button class="sw" style="--c:${isDark() ? x.d : x.l}" aria-pressed="${PREF.accent === x.id}" aria-label="${x.id}" data-a="${x.id}"></button>`).join('') +
    `<label class="sw custom" aria-pressed="${PREF.accent === 'custom'}" title="${tl('Custom', 'กำหนดเอง')}"><input type="color" id="customColor" value="${PREF.custom || '#c9760a'}" aria-label="${tl('Custom colour', 'สีกำหนดเอง')}"></label>`;
  $('swatches').querySelectorAll('[data-a]').forEach(b => b.onclick = () => { PREF.accent = b.dataset.a; savePref(); applyLook(); renderSet(); });
  $('customColor').oninput = ev => { PREF.accent = 'custom'; PREF.custom = ev.target.value; savePref(); applyLook(); };
  seg2($('langSeg'), [['th', 'ไทย'], ['en', 'English']], L, k => { L = k; try { localStorage.setItem('lang', L); } catch (e) {} render(); });
  seg2($('themeSeg'), [['system', tl('System', 'ตามเครื่อง')], ['light', tl('Light', 'สว่าง')], ['dark', tl('Dark', 'มืด')]], PREF.theme, k => { PREF.theme = k; savePref(); applyLook(); renderSet(); });
  // categories
  const used = id => ST.entries.filter(e => e.cat === id).length;
  $('catEd').innerHTML = ST.cats.map((c, i) => `<div class="ed ${c.arch ? 'arch' : ''}"><input class="name" id="cn${i}" value="${esc(L === 'th' ? c.th : c.en)}" ${c.arch ? 'disabled' : ''} aria-label="${tl('Category name', 'ชื่อหมวด')}">
    ${c.arch ? `<span class="hint" style="font-size:13px">${used(c.id)} ${tl('entries', 'รายการ')}</span>` : `<span class="num" style="font-size:13px;color:var(--ink-2)">${fm0(c.b)}</span>`}
    <button class="act" id="ca${i}">${c.arch ? tl('Restore', 'คืน') : tl('Archive', 'เก็บ')}</button></div>`).join('') +
    `<div class="addrow"><input id="newCat" placeholder="${tl('New category', 'หมวดใหม่')}" aria-label="${tl('New category', 'หมวดใหม่')}"><button id="addCat">${tl('Add', 'เพิ่ม')}</button></div>`;
  ST.cats.forEach((c, i) => {
    const n = $('cn' + i); if (n) n.onchange = ev => { const v = ev.target.value.trim(); if (!v) { ev.target.value = L === 'th' ? c.th : c.en; return; }
      if (ST.cats.some(x => x !== c && (x.en === v || x.th === v))) { toast(tl('That name is already used', 'มีชื่อนี้แล้ว')); ev.target.value = L === 'th' ? c.th : c.en; return; }
      L === 'th' ? (c.th = v) : (c.en = v); persist(); toast(tl('Renamed. Past entries follow.', 'เปลี่ยนชื่อแล้ว รายการเก่าเปลี่ยนตาม')); };
    $('ca' + i).onclick = () => { if (!c.arch && ST.cats.filter(x => !x.arch).length <= 1) { toast(tl('Keep at least one category', 'ต้องเหลืออย่างน้อยหนึ่งหมวด')); return; }
      c.arch = !c.arch; if (c.arch && F.cat === c.id) F.cat = ST.cats.find(x => !x.arch).id; persist(); toast(c.arch ? tl('Archived. History kept.', 'เก็บแล้ว ประวัติยังอยู่') : tl('Restored', 'กู้คืนแล้ว')); renderSet(); };
  });
  $('addCat').onclick = () => { const v = $('newCat').value.trim(); if (!v) { $('newCat').focus(); return; }
    if (ST.cats.some(x => x.en === v || x.th === v)) { toast(tl('That name is already used', 'มีชื่อนี้แล้ว')); return; }
    ST.cats.push({ id: 'c' + Date.now(), en: v, th: v, b: 0 }); persist(); toast(tl('Category added', 'เพิ่มหมวดแล้ว')); renderSet(); };
  // pockets
  const bal = C.balances(ST);
  $('potEd').innerHTML = ST.pots.map((p, i) => `<div class="ed ${p.arch ? 'arch' : ''}" style="flex-wrap:wrap"><input class="name" id="pn${i}" value="${esc(pn(p))}" ${p.arch ? 'disabled' : ''} aria-label="${tl('Pocket name', 'ชื่อกอง')}">
    <span class="num" style="font-size:13px;color:var(--ink-2)">${fm(bal['pot:' + p.id] || 0)}</span><button class="act" id="pa${i}">${p.arch ? tl('Restore', 'คืน') : tl('Archive', 'เก็บ')}</button><span class="warn" id="pw${i}" hidden></span>
    ${p.arch || p.id === 'cashflow' ? '' : potGoalHTML(p, i, bal['pot:' + p.id] || 0)}</div>`).join('') +
    `<div class="addrow"><input id="newPot" placeholder="${tl('New pocket', 'กองใหม่')}" aria-label="${tl('New pocket', 'กองใหม่')}"><button id="addPot">${tl('Add', 'เพิ่ม')}</button></div>`;
  ST.pots.forEach((p, i) => {
    const n = $('pn' + i); if (n) n.onchange = ev => { const v = ev.target.value.trim(); if (!v || nameTaken(v, 'pot:' + p.id)) { ev.target.value = pn(p); fieldErr(ev.target, v ? TAKEN() : BLANK()); return; } p.n = p.th = v; persist(); toast(tl('Renamed. Rename it in MAKE too.', 'เปลี่ยนชื่อแล้ว อย่าลืมแก้ใน MAKE')); };
    $('pa' + i).onclick = () => { const have = bal['pot:' + p.id] || 0;
      if (!p.arch && have !== 0) { const w = $('pw' + i); w.textContent = tl(`Move the ฿${fm(have)} out first`, `ย้ายเงิน ฿${fm(have)} ออกก่อน`); w.hidden = false; return; }
      p.arch = !p.arch; persist(); renderSet(); };
  });
  ST.pots.forEach((p, i) => { if (!$('pg' + i)) return;
    const money = (id, key) => $(id + i).onchange = ev => { const t = ev.target.value.trim(), v = t === '' ? null : C.toSatang(t);
      if (v !== null && !(v >= 0)) { toast(tl('Amounts must be 0 or more', 'ยอดต้องเป็น 0 ขึ้นไป')); return renderSet(); }
      if (v === null || v === 0) delete p[key]; else p[key] = v; if (key === 'monthly') delete p.fixed; delete p.once; persist(); renderSet(); };
    money('pg', 'goal'); if ($('pm' + i)) money('pm', 'monthly');
    $('pmA' + i).onclick = () => { delete p.monthly; delete p.fixed; delete p.once; persist(); renderSet(); };
    $('pmF' + i).onclick = () => { if (p.monthly || p.fixed) return; const have = C.balances(ST)['pot:' + p.id] || 0; p.monthly = C.potPlan(p, have, nextPay()).amount || 100000; delete p.once; persist(); renderSet(); };
    $('pb' + i).onchange = ev => { const v = ev.target.value; if (v) { p.by = v; persist(); } }; // no redraw while the iOS wheel is open
    $('pb' + i).onblur = () => renderSet();
    if ($('pbx' + i)) $('pbx' + i).onclick = ev => { const b0 = ev.currentTarget; if (!b0.dataset.armed) { b0.dataset.armed = 1; b0.textContent = tl('Tap again to clear', 'แตะอีกครั้งเพื่อล้าง'); return; } delete p.by; persist(); renderSet(); };
    $('pr' + i).onchange = ev => { if (ev.target.checked) p.repeat = true; else delete p.repeat; persist(); renderSet(); };
  });
  $('addPot').onclick = () => { const v = $('newPot').value.trim(); if (!v || nameTaken(v)) { fieldErr($('newPot'), v ? TAKEN() : BLANK()); return; }
    ST.pots.push({ id: 'p' + Date.now(), n: v, th: v, fixed: B(500) }); persist(); toast(tl('Pocket added. Create it in MAKE too.', 'เพิ่มกองแล้ว อย่าลืมสร้างใน MAKE')); renderSet(); };
  renderMoneySettings(bal);
  $('salaryIn').value = ST.salary / 100;
  $('salaryIn').onchange = ev => { const v = C.toSatang(ev.target.value); if (!(v > 0)) { ev.target.value = ST.salary / 100; toast(tl('Enter an amount above 0', 'ใส่ยอดมากกว่า 0')); return; } ST.salary = v; persist(); toast(tl('Salary saved', 'บันทึกเงินเดือนแล้ว')); };
  $('backupInfo').textContent = ST.lastBackup ? tl(`Last backup ${dly(ST.lastBackup)}`, `สำรองล่าสุด ${dly(ST.lastBackup)}`) : tl('No backup yet', 'ยังไม่เคยสำรอง');
  const PD = ST.payday || [], pend = PD.find(x => x.since > ST.today);
  $('paydayIn').value = PD_STEP ? PD_STEP.day : pend ? pend.day : payDay().day;
  $('paydayNote').textContent = pend && pend.prevStart ? tl(`This cycle ends ${dly(C.addDays(pend.since, -1))}. Day ${pend.day} from ${dly(pend.since)}.`, `รอบนี้จบ ${dly(C.addDays(pend.since, -1))} · เริ่มวันที่ ${pend.day} ตั้งแต่ ${dly(pend.since)}`) : pend ? (() => { const mid = cyc(C.addDays(cyc(ST.today).end, 1)); return tl(`Moves to day ${pend.day} from ${dly(pend.since)}. This cycle stays as it is; ${dl(mid.start)} – ${dl(mid.end)} is a one-off in-between cycle.`, `เปลี่ยนเป็นวันที่ ${pend.day} ตั้งแต่ ${dly(pend.since)} · รอบนี้ไม่เปลี่ยน · รอบ ${dl(mid.start)} – ${dl(mid.end)} เป็นรอบคั่นครั้งเดียว`); })()
    : tl(`For example, 24 means each cycle runs from the 24th to the 23rd. Salary counts only once you record it arriving, so a late salary never shows as money you have. In a short month, a late day becomes the month's last day.`, `เช่น ตั้ง 24 = รอบงบ 24 ถึง 23 เดือนถัดไป · เงินเดือนนับเมื่อจดว่าเข้าแล้วเท่านั้น ถ้าเลทก็ไม่นับล่วงหน้า · เดือนที่ไม่มีวันนั้นจะใช้วันสุดท้ายของเดือน`);
  $('paydayIn').onchange = ev => { const v = +ev.target.value; if (!(Number.isInteger(v) && v >= 1 && v <= 31)) { toast(tl('Day must be 1 to 31', 'วันต้องอยู่ระหว่าง 1 ถึง 31')); PD_STEP = null; return renderSet(); }
    if (v === ((ST.payday || []).filter(x => x.since <= ST.today).at(-1) || { day: 28 }).day) { C.changePayday(ST, ST.today, v); PD_STEP = null; persist(); toast(tl('Cycle day unchanged', 'วันเริ่มรอบเหมือนเดิม')); return renderSet(); }
    PD_STEP = { day: v, start: cyc(ST.today).start, end: defaultEndOn(v) }; renderPaydayStep(); };
  renderPaydayStep();
  document.querySelectorAll('#s-set [data-goplan]').forEach(b => b.onclick = () => { go('plan'); const f = document.querySelector('#s-plan .cpfold'); if (f) { f.open = true; setTimeout(() => f.scrollIntoView({ block: 'start' }), 30); } });
  renderHelpList();
  setSubs();
  $('exportBtn').onclick = exportBackup;
  $('importFile').onchange = importBackup;
  $('eraseBtn').onclick = ev => { const b = ev.currentTarget;
    if (!ST.sample && ST.entries.length && !ST.lastBackup) { toast(tl('Back up first: tap Back up, then erase', 'สำรองข้อมูลก่อน กด สำรองข้อมูล แล้วค่อยลบ')); $('exportBtn').focus(); return; } // never lose everything in three taps
    if (b.dataset.armed !== '2') { b.dataset.armed = String((+b.dataset.armed || 0) + 1); b.textContent = b.dataset.armed === '1' ? tl('This deletes every entry on this phone. Tap again', 'จะลบทุกรายการในเครื่องนี้ แตะอีกครั้ง') : tl('Last chance: tap to erase', 'แตะครั้งสุดท้ายเพื่อลบ'); return; }
    window.Store.erase().then(() => { SU = null; undoStack = null; $('toast').hidden = true; dropDraft(); ST = emptyState(); ST.today = localToday(); F = blankForm(); go('setup'); }); };
}

// first date with day-of-month `day` (clamped to month length) strictly after `d`, then the ones after it
const payDatesFrom = (day, d) => { const [y, m] = d.split('-').map(Number), out = [];
  for (let i = 0; i < 5; i++) { const t = new Date(Date.UTC(y, m - 1 + i, 1)), dim = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    const x = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(day, dim)).padStart(2, '0')}`; if (x > d) out.push(x); }
  return out; };
// the cycle open now ends the day before a new-day date that is within 14 days of where it would have ended anyway
function defaultEndOn(day) {
  const cy = cyc(ST.today), nat = C.addDays(cy.end, 1), ds = payDatesFrom(day, ST.today);
  const hit = ds.find(x => Math.abs(C.daysBetween(nat, x)) <= 14) || ds.reduce((a, x) => Math.abs(C.daysBetween(nat, x)) < Math.abs(C.daysBetween(nat, a)) ? x : a, ds[0]);
  return C.addDays(hit, -1);
}
let PD_STEP = null; // { day, start, end } while the cycle-day step is open
function renderPaydayStep() {
  const box = $('paydayStep'); if (!box) return;
  box.hidden = !PD_STEP; if (!PD_STEP) { box.innerHTML = ''; return; }
  const { day, start, end } = PD_STEP, since = C.addDays(end, 1);
  box.innerHTML = `<p class="pdt">${tl('When does this cycle run?', 'รอบนี้เริ่มและจบวันไหน?')}</p>`
    + `<label class="pdr"><span>${tl('Starts', 'เริ่มวันที่')}</span><input type="date" id="pdStart" value="${start}" max="${ST.today}"></label>`
    + `<label class="pdr"><span>${tl('Ends', 'จบวันที่')}</span><input type="date" id="pdEnd" value="${end}" min="${ST.today}"></label>`
    + `<p class="pdprev" aria-live="polite">${tl(`This cycle: ${dly(start)} – ${dly(end)}. Then day ${day} from ${dly(since)}.`, `รอบนี้เริ่มวันที่ ${dly(start)} จบวันที่ ${dly(end)} · จากนั้นรอบเริ่มวันที่ ${day} ตั้งแต่ ${dly(since)}`)}</p>`
    + `<div class="pdacts"><button type="button" class="btn ghost" id="pdCancel">${tl('Cancel', 'ยกเลิก')}</button><button type="button" class="btn" id="pdOk">${tl('Confirm', 'ยืนยัน')}</button></div>`;
  const pick = (id, key, ok, msg) => $(id).onchange = ev => { const v = ev.target.value;
    if (!C.isDate(v) || !ok(v)) { toast(msg); ev.target.value = PD_STEP[key]; return; }
    PD_STEP[key] = v; renderPaydayStep(); };
  pick('pdStart', 'start', v => v <= ST.today, tl('Start must be today or earlier', 'วันเริ่มต้องเป็นวันนี้หรือก่อนหน้า'));
  pick('pdEnd', 'end', v => v >= ST.today, tl('End must be today or later', 'วันจบต้องเป็นวันนี้หรือหลังจากนี้'));
  $('pdCancel').onclick = () => { PD_STEP = null; renderSet(); };
  $('pdOk').onclick = () => { if (start > end) { toast(tl('Start must be before the end', 'วันเริ่มต้องอยู่ก่อนวันจบ')); return; }
    const s = C.changePayday(ST, ST.today, day, { endOn: end, startFrom: start }); PD_STEP = null; persist();
    toast(tl(`Cycle ends ${dly(end)}, then day ${day} from ${dly(s)}`, `รอบนี้จบ ${dly(end)} · จากนั้นเริ่มวันที่ ${day} ตั้งแต่ ${dly(s)}`)); renderSet(); };
}

// accounts, cards, monthly bills, and where the salary goes
const opts = (keys, cur) => keys.map(k => `<option value="${esc(k)}" ${k === cur ? 'selected' : ''}>${esc(acct(k))}</option>`).join('');
const billSources = cur => withCur([...liveAccts().filter(k => !C.isInvest(ST, k)), ...liveCards(), ...ST.pots.filter(p => !p.arch).map(p => 'pot:' + p.id)], cur);
const dayOk = v => Number.isInteger(v) && v >= 1 && v <= 28;
function renderMoneySettings(bal) {
  const saved = m => { persist(); toast(m || tl('Saved', 'บันทึกแล้ว')); renderSet(); };
  // accounts
  $('acctEd').innerHTML = ST.accounts.map((a, i) => `<div class="ed ${a.arch ? 'arch' : ''}" style="flex-wrap:wrap"><input class="name" id="an${i}" value="${esc(acct(a.k))}" ${a.arch ? 'disabled' : ''} aria-label="${tl('Account name', 'ชื่อบัญชี')}">
    <span class="num" style="font-size:13px;color:var(--ink-2)">${fm(bal[a.k] || 0)}</span><button class="act" id="aa${i}">${a.arch ? tl('Restore', 'คืน') : tl('Remove', 'ลบ')}</button><span class="warn" id="aw${i}" hidden></span><label style="flex-basis:100%;font-size:13px;color:var(--ink-2);display:flex;gap:6px;align-items:center;min-height:32px"><input type="checkbox" id="ai${i}" ${a.inv || a.k === 'DIME' ? 'checked' : ''} ${a.arch || a.k === 'DIME' ? 'disabled' : ''}>${tl('Investment account. Not counted as money to spend.', 'บัญชีลงทุน ไม่นับเป็นเงินใช้ได้')}</label></div>`).join('') +
    `<div class="addrow"><input id="newAcct" placeholder="${tl('New account', 'บัญชีใหม่')}" aria-label="${tl('New account', 'บัญชีใหม่')}"><button id="addAcct">${tl('Add', 'เพิ่ม')}</button></div>`;
  ST.accounts.forEach((a, i) => {
    const n = $('an' + i); if (n) n.onchange = ev => { const v = ev.target.value.trim(); if (!v || nameTaken(v, a.k)) { ev.target.value = acct(a.k); fieldErr(ev.target, v ? TAKEN() : BLANK()); return; } a.n = v; saved(tl('Renamed. Past entries follow.', 'เปลี่ยนชื่อแล้ว รายการเก่าเปลี่ยนตาม')); };
    const iv = $('ai' + i); if (iv) iv.onchange = ev => {
      if (ev.target.checked && (a.k === ST.salaryTo || a.k === ST.spendTo)) { ev.target.checked = false; return toast(tl('Salary or spending goes here', 'บัญชีนี้รับเงินเดือนหรือใช้จ่ายอยู่')); }
      if (ev.target.checked && ((ST.bills || []).some(b => b.from === a.k) || ST.cards.some(c => !c.arch && c.from === a.k))) { ev.target.checked = false; return toast(tl('A bill or card is paid from here. Change that first.', 'มีบิลหรือบัตรที่จ่ายจากบัญชีนี้ เปลี่ยนก่อน')); }
      a.inv = ev.target.checked || undefined; saved(a.inv ? tl('Investment account. Not counted as money to spend.', 'บัญชีลงทุน ไม่นับเป็นเงินใช้ได้') : tl('Counted as money to spend', 'นับเป็นเงินใช้ได้'));
    };
    $('aa' + i).onclick = () => {
      const w = $('aw' + i), have = bal[a.k] || 0, show = m => { w.textContent = m; w.hidden = false; };
      if (!a.arch) {
        if (have !== 0) return show(tl(`Move the ฿${fm(have)} out first`, `ย้ายเงิน ฿${fm(have)} ออกก่อน`));
        if (a.k === ST.salaryTo || a.k === ST.spendTo) return show(tl('Salary or spending goes here. Pick another account below first.', 'บัญชีนี้รับเงินเดือนหรือใช้จ่ายอยู่ เปลี่ยนในหัวข้อเงินเดือนก่อน'));
        if (ST.cards.some(c => !c.arch && c.from === a.k) || (ST.bills || []).some(b => b.from === a.k)) return show(tl('A card or bill is paid from here. Change that first.', 'มีบัตรหรือรายจ่ายประจำที่จ่ายจากบัญชีนี้ เปลี่ยนก่อน'));
      }
      a.arch = !a.arch; saved(a.arch ? tl('Removed. History kept.', 'ลบแล้ว ประวัติยังอยู่') : tl('Restored', 'กู้คืนแล้ว'));
    };
  });
  $('addAcct').onclick = () => { const v = $('newAcct').value.trim(); if (!v || nameTaken(v)) { fieldErr($('newAcct'), v ? TAKEN() : BLANK()); return; }
    ST.accounts.push({ k: 'acct:a' + Date.now(), n: v }); saved(tl('Account added', 'เพิ่มบัญชีแล้ว')); };
  // cards
  const today = ST.today;
  $('cardEd').innerHTML = ST.cards.map((c, i) => {
    const cur = c.sched.filter(x => x.since <= today).at(-1) || c.sched[0], next = c.sched.find(x => x.since > today), owe = bal[c.k] || 0;
    return `<div class="ed ${c.arch ? 'arch' : ''}" style="flex-wrap:wrap;row-gap:6px"><input class="name" id="kn${i}" value="${esc(acct(c.k))}" ${c.arch ? 'disabled' : ''} aria-label="${tl('Card name', 'ชื่อบัตร')}">
      <span class="num" style="font-size:13px;color:var(--ink-2)">${owe ? '−' + fm(owe) : ''}</span><button class="act" id="ka${i}">${c.arch ? tl('Restore', 'คืน') : tl('Remove', 'ลบ')}</button>
      ${c.arch ? '' : `<div class="daygrid" style="flex-basis:100%"><label>${tl('Closes day', 'สรุปยอดวันที่')}<input class="field" id="kc${i}" type="number" inputmode="numeric" min="1" max="28" value="${(next || cur).close}"></label><label>${tl('Due day', 'ครบกำหนดวันที่')}<input class="field" id="kd${i}" type="number" inputmode="numeric" min="1" max="28" value="${(next || cur).due}"></label>
        <label style="grid-column:1/-1">${tl('Paid from', 'จ่ายจาก')}<select class="sel" id="kf${i}">${opts(withCur(liveAccts(), c.from), c.from)}</select></label></div>
        ${next ? `<span class="hint" style="flex-basis:100%;font-size:13px">${tl(`New days start ${dly(next.since)} (now day ${cur.close}, due ${cur.due})`, `วันใหม่เริ่ม ${dly(next.since)} (ตอนนี้วันที่ ${cur.close} ครบกำหนด ${cur.due})`)}</span>` : ''}`}
      <span class="warn" id="kw${i}" hidden></span></div>`; }).join('') +
    `<div class="addrow"><input id="newCard" placeholder="${tl('New card', 'บัตรใหม่')}" aria-label="${tl('New card', 'บัตรใหม่')}"><button id="addCard">${tl('Add', 'เพิ่ม')}</button></div>`;
  ST.cards.forEach((c, i) => {
    const n = $('kn' + i); if (n) n.onchange = ev => { const v = ev.target.value.trim(); if (!v || nameTaken(v, c.k)) { ev.target.value = acct(c.k); fieldErr(ev.target, v ? TAKEN() : BLANK()); return; } c.n = v; saved(); };
    $('ka' + i).onclick = () => { const owe = bal[c.k] || 0;
      if (!c.arch && owe !== 0) { const w = $('kw' + i); w.textContent = tl(`Pay off the ฿${fm(owe)} first`, `จ่ายยอด ฿${fm(owe)} ให้หมดก่อน`); w.hidden = false; return; }
      c.arch = !c.arch; saved(c.arch ? tl('Removed. History kept.', 'ลบแล้ว ประวัติยังอยู่') : tl('Restored', 'กู้คืนแล้ว')); };
    if (c.arch) return;
    const days = () => {
      const cl = +$('kc' + i).value, du = +$('kd' + i).value;
      if (!dayOk(cl) || !dayOk(du)) { toast(tl('Days must be 1 to 28', 'วันต้องอยู่ระหว่าง 1 ถึง 28')); renderSet(); return; }
      const used = ST.entries.some(e => e.from === c.k || e.to === c.k) || ST.opening[c.k] || Object.keys(ST.openingStatements || {}).some(k => k.startsWith(c.k + '@') || (c.k === 'CARD' && !k.includes('@')));
      if (!used) { c.sched = [{ since: '0000-01-01', close: cl, due: du }]; saved(); return; } // nothing recorded yet: apply straight away
      const since = C.changeCardDates(c, today, cl, du);
      saved(tl(`Saved. Starts ${dly(since)}; earlier statements stay as they were.`, `บันทึกแล้ว เริ่ม ${dly(since)} บิลก่อนหน้าไม่เปลี่ยน`));
    };
    $('kc' + i).onchange = days; $('kd' + i).onchange = days;
    $('kf' + i).onchange = ev => { c.from = ev.target.value; saved(); };
  });
  $('addCard').onclick = () => { const v = $('newCard').value.trim(); if (!v || nameTaken(v)) { fieldErr($('newCard'), v ? TAKEN() : BLANK()); return; }
    ST.cards.push({ k: 'card:c' + Date.now(), n: v, from: ST.spendTo, start: ST.today, sched: [{ since: '0000-01-01', close: 17, due: 2 }] }); saved(tl('Card added. Set its days below.', 'เพิ่มบัตรแล้ว ตั้งวันสรุปยอดด้านล่าง')); };
  // monthly bills
  ST.bills = ST.bills || [];
  const BOPEN = window.BOPEN ||= {};
  const loanOpen = b => (b.id in LOANUI ? LOANUI[b.id] : !!b.loan);
  const loanVal = v => (v ? String(v / 100) : '');
  $('billEd').innerHTML = ST.bills.map((b, i) => `<div class="ed" style="flex-wrap:wrap;row-gap:6px"><input class="name" id="bn${i}" value="${esc(billName(b))}" aria-label="${tl('Bill name', 'ชื่อรายการ')}">
    <input class="field" id="ba${i}" type="number" min="0" step="0.01" value="${b.amount / 100}" aria-label="${tl('Amount', 'ยอด')}">
    <span class="lnsub" style="flex-basis:100%">${tl('Paid from', 'จ่ายจาก')} <select class="sel" id="bf${i}">${opts(billSources(b.from), b.from)}</select></span>
    <details class="bmore" style="flex-basis:100%" ${b.until || b.paidUntil || b.to || b.day || BOPEN[b.id] ? 'open' : ''} data-bm="${esc(b.id)}"><summary>${tl('More options', 'ตัวเลือกเพิ่ม')} <small>${[b.day ? tl(`day ${b.day}`, `ตัดวันที่ ${b.day}`) : '', b.until ? tl(`until ${ymL(b.until)}`, `ถึง ${ymL(b.until)}`) : '', b.paidUntil ? tl(`paid ahead to ${ymL(b.paidUntil)}`, `ล่วงหน้าถึง ${ymL(b.paidUntil)}`) : '', b.to ? tl(`to ${acct(b.to)}`, `ไป ${acct(b.to)}`) : '', b.loan ? tl('loan', 'ผ่อน') : ''].filter(Boolean).join(' · ')}</small></summary>
    <span class="lnsub" style="flex-basis:100%">${tl('Bank takes it on day', 'ตัดทุกวันที่')} <input class="field mini" id="bd${i}" type="number" inputmode="numeric" min="1" max="31" value="${b.day || ''}" placeholder="-" style="width:64px"> <small>${tl('optional · reminds you that day', 'ไม่บังคับ · เตือนตามวันนั้น')}</small></span>
    <span class="lnsub" style="flex-basis:100%">${tl('Last month', 'จ่ายถึงเดือน')} <input class="field" id="bz${i}" type="month" value="${esc(b.until || '')}" style="min-width:150px" aria-label="${tl('Last month', 'จ่ายถึงเดือน')}">${b.until ? ` <button type="button" class="btn link" style="padding:4px 0;font-size:13px" id="bzx${i}">${tl('Clear', 'ล้าง')}</button>` : ''}</span>
    <span class="lnsub" style="flex-basis:100%">${tl('Paid ahead until', 'จ่ายล่วงหน้าแล้วถึง')} <input class="field" id="bu${i}" type="month" value="${esc(b.paidUntil || '')}" style="min-width:150px" aria-label="${tl('Paid ahead until', 'จ่ายล่วงหน้าแล้วถึง')}">${b.paidUntil ? ` <button type="button" class="btn link" style="padding:4px 0;font-size:13px" id="bux${i}">${tl('Clear', 'ล้าง')}</button>` : ''}</span>
    ${invAccts().length && !C.isPot(b.from) ? `<span class="lnsub" style="flex-basis:100%">${tl('Goes to', 'เงินไปที่')} <select class="sel" id="bv${i}"><option value="">${tl('Spent (an expense)', 'จ่ายออก (เป็นรายจ่าย)')}</option>${invAccts().map(k => `<option value="${esc(k)}" ${b.to === k ? 'selected' : ''}>${esc(acct(k))} ${tl('(a move, not spending)', '(นับเป็นการโอน ไม่ใช่รายจ่าย)')}</option>`).join('')}</select></span>` : ''}
    ${loanHTML(i, loanOpen(b), `id="bl${i}"`, `<input class="field" id="bt${i}" type="number" inputmode="decimal" min="0" step="0.01" value="${loanVal(b.loan && b.loan.total)}">`, `<input class="field" id="bp${i}" type="number" inputmode="decimal" min="0" step="0.01" value="${loanVal(b.loan && b.loan.paidBefore)}">`)}<button type="button" class="bdel" id="bx${i}">${tl('Remove this bill', 'ลบรายการนี้')}</button></details></div>`).join('') +
    (invAccts().length ? '' : `<p class="hint" style="padding:8px 16px">${tl('A bill that is money going to an investment (e.g. a monthly fund buy): tick "Investment account" in Settings > Accounts first, then pick it under More options > Goes to.', 'บิลที่เป็นเงินไปลงทุน (เช่น ซื้อกองทุนทุกเดือน): ติ๊ก "บัญชีลงทุน" ที่ ตั้งค่า > บัญชี ก่อน แล้วเลือกที่ ตัวเลือกเพิ่ม > เงินไปที่')}</p>`) +
    `<div class="addrow"><input id="newBill" placeholder="${tl('New bill, e.g. Rent', 'รายการใหม่ เช่น ค่าหอ')}" aria-label="${tl('New bill', 'รายการใหม่')}"><button id="addBill">${tl('Add', 'เพิ่ม')}</button></div>`;
  $('billEd').querySelectorAll('[data-bm]').forEach(d => d.ontoggle = () => { BOPEN[d.dataset.bm] = d.open; });
  ST.bills.forEach((b, i) => {
    $('bn' + i).onchange = ev => { const v = ev.target.value.trim(); if (!v) { ev.target.value = billName(b); return; } b.n = v; saved(); };
    $('ba' + i).onchange = ev => { const v = C.toSatang(ev.target.value); if (!(v > 0)) { toast(tl('Enter an amount above 0', 'ใส่ยอดมากกว่า 0')); renderSet(); return; } b.amount = v; saved(); };
    $('bf' + i).onchange = ev => { b.from = ev.target.value; saved(); };
    $('bu' + i).onchange = ev => { const v = ev.target.value; if (v) { b.paidUntil = v; persist(); } };
    $('bu' + i).onblur = () => renderSet();
    $('bd' + i).onchange = ev => { const v = Math.round(Number(ev.target.value)); if (ev.target.value.trim() === '') delete b.day; else if (v >= 1 && v <= 31) b.day = v; else { toast(tl('Day 1 to 31', 'วันที่ 1 ถึง 31')); return renderSet(); } saved(); };
    $('bz' + i).onchange = ev => { const v = ev.target.value; if (v) { b.until = v; persist(); } };
    $('bz' + i).onblur = () => renderSet();
    if ($('bzx' + i)) $('bzx' + i).onclick = ev => { const b0 = ev.currentTarget; if (!b0.dataset.armed) { b0.dataset.armed = 1; b0.textContent = tl('Tap again to clear', 'แตะอีกครั้งเพื่อล้าง'); return; } delete b.until; saved(); };
    if ($('bux' + i)) $('bux' + i).onclick = ev => { const b0 = ev.currentTarget; if (!b0.dataset.armed) { b0.dataset.armed = 1; b0.textContent = tl('Tap again to clear', 'แตะอีกครั้งเพื่อล้าง'); return; } delete b.paidUntil; saved(); };
    if ($('bv' + i)) $('bv' + i).onchange = ev => { if (ev.target.value) b.to = ev.target.value; else delete b.to; saved(); };
    $('bl' + i).onclick = () => { LOANUI[b.id] = !loanOpen(b); renderSet(); };
    if ($('bt' + i)) {
      const line = () => { const l = document.querySelector(`#billEd [data-lline="${i}"]`); l.textContent = loanLine(b, sat0($('bt' + i).value), sat0($('bp' + i).value)); };
      $('bt' + i).oninput = $('bp' + i).oninput = line; line();
      $('bt' + i).onchange = $('bp' + i).onchange = () => {
        const t = sat0($('bt' + i).value), p = sat0($('bp' + i).value);
        if (!(t >= 0) || !(p >= 0)) { toast(tl('Enter 0 or more', 'ใส่ 0 ขึ้นไป')); return; }
        if (t > 0 && p > t) { fieldErr($('bp' + i), tl('Paid so far is more than the loan total', 'ยอดที่จ่ายไปแล้วมากกว่ายอดผ่อนทั้งหมด')); return; }
        if (t > 0) b.loan = { total: t, paidBefore: p }; else delete b.loan; // an empty total removes the loan
        persist(); toast(tl('Saved', 'บันทึกแล้ว')); line();
      };
    }
    $('bx' + i).onclick = ev => { const el = ev.currentTarget; if (!el.dataset.armed) { el.dataset.armed = 1; el.classList.add('armed'); el.textContent = tl(`Tap again to remove ${billName(b)}`, `แตะอีกครั้งเพื่อลบ ${billName(b)}`); return; }
      const gone = ST.bills.splice(i, 1)[0]; undoStack = () => { ST.bills.splice(Math.min(i, ST.bills.length), 0, gone); }; // a mis-tap can be taken back for 8 seconds
      persist(); renderSet(); toast(tl(`Removed ${billName(gone)} · past entries stay`, `ลบแล้ว · ${billName(gone)} (รายการที่จดไว้ยังอยู่)`), true); };
  });
  $('addBill').onclick = () => { const v = $('newBill').value.trim(); if (!v) { $('newBill').focus(); return; }
    ST.bills.push({ id: 'b' + Date.now(), n: v, amount: 0, from: ST.spendTo, cat: catFor(v) }); persist(); renderSet();
    const i = ST.bills.length - 1; $('ba' + i).value = ''; $('ba' + i).focus(); toast(tl('Now enter the amount', 'ใส่ยอดต่อเดือน')); };
  // starting balances: what each account, pocket and card held before the first entry
  const field = (id, v) => `<input class="field" id="${id}" type="number" inputmode="decimal" step="0.01" min="0" value="${(v / 100).toFixed(2)}">`;
  const live = [...liveAccts().map(k => [k, acct(k)]), ...ST.pots.filter(p => !p.arch).map(p => ['pot:' + p.id, pn(p)])];
  $('openEd').innerHTML = live.map(([k, n], i) => `<div class="ed"><span style="flex:1">${esc(n)}</span>${field('oa' + i, (ST.opening || {})[k] || 0)}</div>`).join('') +
    liveCards().map((k, i) => { const o = C.cardOpening(ST, k), st = C.cardStatementOf(ST, k, C.cardStart(ST, k)).close;
      return `<div class="ed" style="flex-wrap:wrap"><span style="flex-basis:100%;font-weight:600">${esc(acct(k))}</span>
        <span style="flex:1;font-size:13px;color:var(--ink-2)">${tl('Bill already closed, unpaid', 'บิลที่สรุปแล้วยังไม่จ่าย')}</span>${field('ob' + i, o.billed)}
        <span style="flex-basis:100%;height:0"></span><span style="flex:1;font-size:13px;color:var(--ink-2)">${tl(`Spent since then (bills ${dl(st)})`, `รูดหลังจากนั้น (รอบ ${dl(st)})`)}</span>${field('ou' + i, o.unbilled)}</div>`; }).join('');
  // apply a change only if nothing would end up below zero today
  const tryOpening = (change, input) => {
    const copy = JSON.parse(JSON.stringify(ST)); change(copy);
    const b = C.balances(copy, { asOf: ST.today }), bad = Object.entries(b).find(([k, v]) => v < 0 && (C.isAsset(k) || C.isCard(k)));
    if (bad) { toast(tl(`That would make ${acct(bad[0])} go below zero (${fm(bad[1])}). Check the number.`, `ทำให้ ${acct(bad[0])} ติดลบ (${fm(bad[1])}) ตรวจตัวเลขอีกครั้ง`)); renderSet(); return; }
    change(ST); saved(tl('Starting balance saved. Everything is recalculated.', 'บันทึกยอดตอนเริ่มแล้ว คำนวณใหม่ทั้งหมด'));
  };
  const val = id => { const v = C.toSatang($(id).value || 0); return Number.isNaN(v) || v < 0 ? null : v; };
  live.forEach(([k], i) => $('oa' + i).onchange = () => { const v = val('oa' + i); if (v == null) { toast(tl('Enter 0 or more', 'ใส่ 0 ขึ้นไป')); renderSet(); return; }
    tryOpening(s => { s.opening = s.opening || {}; if (v) s.opening[k] = v; else delete s.opening[k]; }); });
  liveCards().forEach((k, i) => { const go2 = () => { const b = val('ob' + i), u = val('ou' + i); if (b == null || u == null) { toast(tl('Enter 0 or more', 'ใส่ 0 ขึ้นไป')); renderSet(); return; }
    tryOpening(s => C.setCardOpening(s, k, b, u)); }; $('ob' + i).onchange = go2; $('ou' + i).onchange = go2; });
  // Cash flow floor
  $('cfFloorIn').value = ST.cfFloor ? (ST.cfFloor / 100).toFixed(2) : '';
  $('cfFloorIn').onchange = ev => { const v = ev.target.value.trim() === '' ? 0 : C.toSatang(ev.target.value); if (Number.isNaN(v) || v < 0) { toast(tl('Enter 0 or more', 'ใส่ 0 ขึ้นไป')); renderSet(); return; } ST.cfFloor = v; saved(); };
  // salary
  $('salaryTo').innerHTML = opts(withCur(liveAccts(), ST.salaryTo), ST.salaryTo); $('spendTo').innerHTML = opts(withCur(liveAccts(), ST.spendTo), ST.spendTo);
  $('salaryTo').onchange = ev => { ST.salaryTo = ev.target.value; saved(); };
  $('spendTo').onchange = ev => { ST.spendTo = ev.target.value; saved(); };
}
// a category for a new bill: reuse one with the same name, else make one
function catFor(name) {
  const lc = name.toLowerCase(), hit = ST.cats.find(c => c.en.toLowerCase() === lc || c.th.toLowerCase() === lc);
  if (hit) { hit.arch = false; return hit.id; }
  const id = 'c' + Date.now() + Math.floor(Math.random() * 1000); ST.cats.push({ id, en: name, th: name, b: 0 }); return id;
}

// ---------- backup ----------
function exportBackup() {
  const copy = { ...ST }; delete copy.today;
  const blob = new Blob([JSON.stringify({ app: 'payday-runway', schema: SCHEMA, exportedAt: new Date().toISOString(), state: copy }, null, 1)], { type: 'application/json' });
  const name = `payday-runway-backup-${ST.today}.json`, file = new File([blob], name, { type: 'application/json' });
  const done = () => { ST.lastBackup = ST.today; persist(); render(); };
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: name }).then(done).catch(err => { if (err && err.name !== 'AbortError') toast(tl('Sharing failed. Try again.', 'แชร์ไม่สำเร็จ ลองใหม่')); });
  } else {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); done();
  }
}
function importBackup(ev) {
  const f = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (!f) return;
  f.text().then(txt => {
    let data; try { data = JSON.parse(txt); } catch (e) { toast(tl('That file is not a backup from this app.', 'ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอปนี้')); return; }
    const st = migrate(data && data.app === 'payday-runway' ? data.state : null);
    if (!st) { toast(tl('That file is not a backup from this app.', 'ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอปนี้')); return; }
    if (data.schema > SCHEMA) { toast(tl('This backup is from a newer version. Update the app first.', 'ไฟล์นี้มาจากเวอร์ชันใหม่กว่า อัปเดตแอปก่อน')); return; }
    const bad = st.entries.find(e => !['expense', 'income', 'transfer', 'buy', 'credit'].includes(e.type) || !C.isDate(e.date) || !Number.isInteger(e.amount));
    if (bad) { toast(tl('The backup has a damaged entry. Nothing was changed.', 'ไฟล์สำรองมีรายการเสีย ไม่ได้เปลี่ยนอะไร')); return; }
    if (ev.target.id === 'importFile2') { ST = st; ST.today = localToday(); F = blankForm(); persist(); toast(tl('Backup restored', 'กู้คืนข้อมูลแล้ว')); go('home'); return; }
    $('importInfo').textContent = tl(`Backup from ${typeof data.exportedAt === 'string' ? data.exportedAt.slice(0, 10) : 'an unknown date'} with ${st.entries.length} entries. This replaces everything on this phone.`, `ไฟล์สำรองวันที่ ${typeof data.exportedAt === 'string' ? data.exportedAt.slice(0, 10) : 'ไม่ทราบ'} มี ${st.entries.length} รายการ จะแทนที่ข้อมูลทั้งหมดในเครื่องนี้`);
    $('importConfirm').hidden = false;
    $('importConfirm').onclick = () => { ST = st; ST.today = localToday(); F = blankForm(); persist(); $('importConfirm').hidden = true; $('importInfo').textContent = ''; toast(tl('Backup restored', 'กู้คืนข้อมูลแล้ว')); go('home'); };
  });
}

// ---------- first-run setup ----------
const prevMonth = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 2, dd)).toISOString().slice(0, 10); };
let SU = null; // the setup form while it is being filled in
// keep the half-filled setup across a reload (an app update reloads the page); per path, so beta and real stay apart
const DRAFT = 'setupDraft:' + location.pathname;
const saveDraft = () => { try { if (SU) localStorage.setItem(DRAFT, JSON.stringify(SU)); } catch (e) {} };
const loadDraft = () => { try { const d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); return d && Array.isArray(d.accts) ? d : null; } catch (e) { return null; } };
const dropDraft = () => { try { localStorage.removeItem(DRAFT); } catch (e) {} };
function freshSetup() {
  return {
    step: 1,
    accts: [{ k: 'SCB', n: 'SCB', bal: '' }, { k: 'CASH', n: '', bal: '' }], // blank name = follows the language
    pots: ST.pots.filter(p => !p.arch).map(p => ({ id: p.id, name: pn(p), bal: '', monthly: '', goal: '', by: '', repeat: false })),
    cards: [{ k: 'CARD', n: '', close: '17', due: '2', from: 'SCB', billed: '', unbilled: '' }],
    bills: [], // the owner names each bill; a bill named like a category takes that category off this list
    cats: ST.cats.filter(c => !c.arch).map(c => ({ id: c.id, name: L === 'th' ? c.th : c.en, b: c.b ? String(c.b / 100) : '' })),
    make: '',
    salaryTo: 'SCB', spendTo: 'SCB', salary: ST.salary ? String(ST.salary / 100) : '', payday: '28',
  };
}
function readSetup() {
  document.querySelectorAll('[data-su]').forEach(i => { const [list, idx, f] = i.dataset.su.split('.'); SU[list][+idx][f] = i.type === 'checkbox' ? i.checked : i.value; });
  SU.salaryTo = $('setupSalaryTo').value || SU.salaryTo; SU.spendTo = $('setupSpendTo').value || SU.spendTo; SU.salary = $('setupSalary').value; SU.payday = $('setupPayday').value; SU.make = $('setupMake').value;
  saveDraft();
}
const suName = a => a.n.trim() || acct(a.k);
// statements for a card with these days, as of today: the one that closed last and the one open now
function setupStatements(c) {
  const d = { close: +c.close, due: +c.due };
  if (!dayOk(d.close) || !dayOk(d.due)) return null;
  const open = C.statementOf(ST.today, d), last = prevMonth(open.close);
  return { open: open.close, openDue: open.due, last, lastDue: C.statementOf(last, d).due };
}
// a pocket's goal fields show when asked for, or when they already hold a value
const LOANUI = {}; // bill id -> loan block shown or hidden (default: shown when the bill has a loan)
const potOpen = p => p.open !== undefined ? !!p.open : !!(String(p.goal || '').trim() || p.by || p.repeat);
// the status line under a pocket's per-month input: goal progress, or what it takes to make the month
function setupPotStatus(p) {
  const g = sat0(p.goal) || 0, m = sat0(p.monthly) || 0, bal = sat0(p.bal) || 0;
  if (!(g >= 0 && m >= 0 && bal >= 0)) return tl('Amounts must be 0 or more', 'ยอดต้องเป็น 0 ขึ้นไป');
  return potLine({ goal: g, by: p.by || '', repeat: !!p.repeat, ...(m ? { monthly: m } : {}) }, bal, nextPay());
}
function renderSetup() {
  if (!SU) SU = loadDraft() || freshSetup();
  // a bill and a spending category with the same name would budget the same money twice: the bill wins
  const billNames = new Set(SU.bills.map(b => b.n.trim().toLowerCase()).filter(Boolean));
  SU.cats = SU.cats.filter(c => !billNames.has(c.name.trim().toLowerCase()));
  $('setupStep1').hidden = $('setupNav1').hidden = SU.step !== 1; $('setupStep2').hidden = $('setupNav2').hidden = SU.step !== 2;
  $('setupTitle').textContent = SU.step === 1 ? tl('Where your money is today', 'เงินอยู่ที่ไหนวันนี้') : tl("This cycle's plan", 'แผนรอบ');
  $('setupLead').textContent = SU.step === 1 ? tl("Copy today's balances from your bank apps. Leave blank for 0.", 'ดูยอดวันนี้จากแอปธนาคาร ช่องที่ไม่มีเว้นว่างได้') : tl('Split your salary until nothing is left to assign.', 'แบ่งเงินเดือนลงแต่ละส่วนจนเหลือ 0');
  $('setupStepLbl').textContent = tl(`Step ${SU.step} of 2`, `ขั้น ${SU.step} จาก 2`);
  const num = (list, i, f, v, ph = '0', w = '') => `<input class="field${w}" type="number" inputmode="decimal" step="0.01" min="0" data-su="${list}.${i}.${f}" value="${esc(v)}" placeholder="${ph}">`;
  const txt = (list, i, f, v, ph = '') => `<input class="note" style="flex:1;min-width:0;padding:7px 10px" data-su="${list}.${i}.${f}" value="${esc(v)}" placeholder="${esc(ph)}">`;
  const del = (list, i) => `<button type="button" class="xbtn" data-del="${list}.${i}" aria-label="${tl('Remove', 'ลบ')}">×</button>`;
  const acctKeys = SU.accts.filter(a => !a.inv || a.k === SU.salaryTo || a.k === SU.spendTo).map(a => a.k); // an investment account never takes salary or pays bills
  const sel = (list, i, f, keys, cur, names) => `<select class="sel" data-su="${list}.${i}.${f}">${keys.map(k => `<option value="${esc(k)}" ${k === cur ? 'selected' : ''}>${esc(names(k))}</option>`).join('')}</select>`;
  const aName = k => { const a = SU.accts.find(x => x.k === k); return !a ? acct(k) : C.isAcct(k) && !a.n.trim() ? tl('New account (no name yet)', 'บัญชีใหม่ (ยังไม่ตั้งชื่อ)') : suName(a); };
  const cardish = n => /\b(ktc|visa|master|amex|jcb|uob|citi|card)\b|บัตร|เครดิต|first ?choice/i.test(n || '');
  $('setupAccts').innerHTML = SU.accts.map((a, i) => `<div class="ln" style="gap:6px;flex-wrap:wrap">${txt('accts', i, 'n', a.n, a.k === 'CASH' ? tl('Cash in wallet', 'เงินสดในกระเป๋า') : tl('Account name', 'ชื่อบัญชี'))}${num('accts', i, 'bal', a.bal, '0', '" style="width:96px')}${del('accts', i)}<label style="flex-basis:100%;font-size:13px;color:var(--ink-2);display:flex;gap:6px;align-items:center;min-height:32px"><input type="checkbox" data-su="accts.${i}.inv" ${a.inv ? 'checked' : ''}>${tl('Investment account (e.g. Dime). Not counted as money to spend.', 'บัญชีลงทุน (เช่น DIME) ไม่นับเป็นเงินใช้ได้')}</label>
    ${cardish(a.n) ? `<span class="warnline">${tl('Is this a credit card? Put cards under Credit cards below, or money you owe will count as money you have.', 'นี่คือบัตรเครดิตหรือเปล่า? ถ้าใช่ ให้ใส่ในส่วนบัตรเครดิตด้านล่าง ไม่งั้นแอปจะนับยอดค้างบัตรเป็นเงินที่มี')}</span>` : ''}</div>`).join('');
  $('setupSalaryTo').innerHTML = acctKeys.map(k => `<option value="${esc(k)}" ${k === SU.salaryTo ? 'selected' : ''}>${esc(aName(k))}</option>`).join('');
  $('setupSpendTo').innerHTML = acctKeys.map(k => `<option value="${esc(k)}" ${k === SU.spendTo ? 'selected' : ''}>${esc(aName(k))}</option>`).join('');
  if (SU.salaryTo !== SU.spendTo) $('setupMulti').open = true; // two accounts in use: keep the choice visible
  $('setupSalary').value = SU.salary; $('setupPayday').value = SU.payday; $('setupMake').value = SU.make;
  $('setupPotPlan').innerHTML = SU.pots.map((p, i) => { if (p.id === 'cashflow') return '';
    const open = potOpen(p), nm = esc(p.name.trim() || tl('Pocket (no name yet)', 'กอง (ยังไม่ตั้งชื่อ)'));
    return `<div class="ln" style="flex-wrap:wrap;gap:6px"><span class="k">${nm}</span>${num('pots', i, 'monthly', p.monthly, '0', '" style="width:110px" aria-label="' + nm)}
    <div class="pgoal" style="padding-left:0"><span class="pline" data-pst="${i}">${esc(setupPotStatus(p))}</span>
      <button type="button" class="btn link" style="grid-column:1/-1;justify-self:start;padding:6px 0" data-open="${i}" aria-expanded="${open}">${open ? tl('Hide goal', 'ซ่อนเป้า') : tl('Goal', 'เป้า')}</button>${open ? `
      <label>${tl('Goal ฿', 'เป้า ฿')}<input class="field" type="number" inputmode="decimal" step="0.01" min="0" data-su="pots.${i}.goal" data-redraw="1" value="${esc(p.goal)}" placeholder="${tl('none', 'ไม่มี')}"></label>
      <label>${tl('Reach by', 'ครบภายใน')}<input class="field" type="month" data-su="pots.${i}.by" data-redraw="1" value="${esc(p.by)}"></label>${p.by ? `<span style="grid-column:1/-1"><button type="button" class="btn link" style="padding:4px 0;font-size:13px" data-clearby="${i}">${tl('Clear date', 'ล้างวันที่')}</button></span>` : ''}
      <label class="rep"><input type="checkbox" data-su="pots.${i}.repeat" data-redraw="1" ${p.repeat ? 'checked' : ''}> ${tl('Same goal every year', 'เป้าวนทุกปี')}</label>` : ''}
    </div></div>`; }).join('') || `<div class="ln"><span class="k">${tl('No pockets yet', 'ยังไม่มีกอง')}</span></div>`;
  $('setupCats').innerHTML = SU.cats.map((c, i) => `<div class="ln" style="gap:6px">${txt('cats', i, 'name', c.name, tl('Category name', 'ชื่อหมวด'))}${num('cats', i, 'b', c.b, '0', '" style="width:96px')}${del('cats', i)}</div>`).join('');
  $('setupPots').innerHTML = SU.pots.map((p, i) => { const cf = p.id === 'cashflow';
    return `<div class="ln" style="flex-wrap:wrap;gap:6px"><input class="note" style="flex:1;min-width:0;padding:7px 10px" data-su="pots.${i}.name" value="${esc(p.name)}" placeholder="${tl('Pocket name', 'ชื่อกอง')}" aria-label="${tl('Pocket name', 'ชื่อกอง')}" ${cf ? 'readonly' : ''}>${num('pots', i, 'bal', p.bal, '0', '" style="width:96px')}${cf ? '' : del('pots', i)}
    ${cf ? `<span class="pline" style="flex-basis:100%;font-size:13px;color:var(--ink-2)">${tl('Holds what is left (or covers what is short) at the end of each cycle. The app uses it, so it has no goal and cannot be renamed.', 'กองพักเงินเหลือ/ขาดตอนจบแต่ละรอบ แอปใช้เอง จึงไม่มีเป้าและเปลี่ยนชื่อไม่ได้')}</span>` : ''}</div>`; }).join('');
  $('setupCards').innerHTML = SU.cards.map((c, i) => { const st = setupStatements(c);
    return `<div class="ledger">
    <div class="ln" style="gap:6px">${txt('cards', i, 'n', c.n, tl('Card name, e.g. SCB card', 'ชื่อบัตร เช่น บัตร SCB'))}${del('cards', i)}</div>
    <div class="ln"><div class="daygrid"><label>${tl('Closes day', 'สรุปยอดวันที่')}<input class="field" type="number" inputmode="numeric" min="1" max="28" data-su="cards.${i}.close" data-redraw="1" value="${esc(c.close)}"></label>
      <label>${tl('Due day', 'ครบกำหนดวันที่')}<input class="field" type="number" inputmode="numeric" min="1" max="28" data-su="cards.${i}.due" data-redraw="1" value="${esc(c.due)}"></label></div></div>
    <div class="ln"><span class="k">${tl('Paid from', 'จ่ายจาก')}</span>${sel('cards', i, 'from', acctKeys, c.from, aName)}</div>
    ${st ? `<div class="ln"><span class="k">${tl('Billed, not paid yet', 'บิลที่สรุปแล้ว ยังไม่จ่าย')}<small>${tl(`closed ${dl(st.last)} · due ${dl(st.lastDue)}`, `สรุป ${dl(st.last)} · ครบกำหนด ${dl(st.lastDue)}`)}${st.lastDue < ST.today ? tl(' · already due: put 0 if you paid it', ' · เลยกำหนดแล้ว ถ้าจ่ายแล้วใส่ 0') : ''}</small></span>${num('cards', i, 'billed', c.billed)}</div>
    <div class="ln"><span class="k">${tl('Spent, not billed yet', 'ยอดรูดที่ยังไม่ออกบิล')}<small>${st.open === ST.today ? tl(`today is closing day: count today's new bill here, it becomes a bill tomorrow`, `วันนี้เป็นวันสรุปยอด: บิลที่เพิ่งออกวันนี้ใส่ช่องนี้ พรุ่งนี้แอปย้ายเป็นบิลให้เอง`) : tl(`will close ${dl(st.open)} · due ${dl(st.openDue)}`, `จะสรุป ${dl(st.open)} · ครบกำหนด ${dl(st.openDue)}`)}</small></span>${num('cards', i, 'unbilled', c.unbilled)}</div>`
      : `<div class="ln"><span class="k" style="color:var(--debit)">${tl('Days must be 1 to 28', 'วันต้องอยู่ระหว่าง 1 ถึง 28')}</span></div>`}</div>`; }).join('');
  const billFrom = [...acctKeys, ...SU.cards.map(c => c.k)];
  const bfName = k => C.isPot(k) ? (SU.pots.find(p => 'pot:' + p.id === k) || {}).name || '' : C.isCard(k) ? (SU.cards.find(c => c.k === k) || {}).n || acct(k) : aName(k);
  const sLoanOpen = b => (b.lopen !== undefined ? b.lopen : !!String(b.ltotal || '').trim());
  $('setupBills').innerHTML = SU.bills.map((b, i) => `<div class="ln brow">${txt('bills', i, 'n', b.n, tl('Bill name', 'ชื่อรายการ'))}${num('bills', i, 'amount', b.amount, '0', '" style="width:84px')}${del('bills', i)}
    <span class="bfrom">${tl('from', 'จ่ายจาก')} ${sel('bills', i, 'from', billFrom, b.from, bfName)}</span>
    <label style="flex-basis:100%;font-size:13px;color:var(--ink-2);display:flex;gap:6px;align-items:center;min-height:32px"><input type="checkbox" data-su="bills.${i}.paid" ${b.paid ? 'checked' : ''}>${tl('Already paid this cycle (before today)', 'จ่ายไปแล้วรอบนี้ (ก่อนวันนี้)')}</label>
    ${loanHTML(i, sLoanOpen(b), `data-lopen="${i}"`, num('bills', i, 'ltotal', b.ltotal || '', '0'), num('bills', i, 'lbefore', b.lbefore || '', '0'))}</div>`).join('');
  document.querySelectorAll('#s-setup [data-lopen]').forEach(x => x.onclick = () => { readSetup(); const b = SU.bills[+x.dataset.lopen]; b.lopen = !sLoanOpen(b); renderSetup(); });
  document.querySelectorAll('#s-setup [data-clearby]').forEach(b => b.onpointerdown = ev => { ev.preventDefault(); readSetup(); SU.pots[+b.dataset.clearby].by = ''; renderSetup(); });
  document.querySelectorAll('#s-setup [data-open]').forEach(b => b.onclick = () => { readSetup(); const q = SU.pots[+b.dataset.open]; q.open = !potOpen(q); renderSetup(); });
  // wiring: any edit is read back into SU; a few need a redraw (names feed the dropdowns, days feed the card labels)
  const isPicker = i => i.type === 'month' || i.type === 'date';
  document.querySelectorAll('#s-setup [data-su]').forEach(i => {
    i.onchange = () => { readSetup(); if (isPicker(i)) return; if (i.dataset.redraw || i.dataset.su.endsWith('.n') || i.dataset.su.endsWith('.name')) setTimeout(() => { const nx = document.activeElement, key = nx && nx !== i && nx.dataset && nx.dataset.su, val = nx && nx.value; renderSetup(); if (key) { const t = document.querySelector(`[data-su="${key}"]`); if (t) { if (val != null && t.value !== val) t.value = val; t.focus(); } } }, 0); }; // wait until the tap has moved focus, then put it back after redrawing
    if (isPicker(i)) i.onblur = () => { readSetup(); renderSetup(); };
  });
  document.querySelectorAll('#s-setup [data-su], #setupMake, #setupSalary, #setupPayday').forEach(i => { i.oninput = setupLive; });
  $('setupMake').onchange = setupLive;
  setupLive();
  document.querySelectorAll('#s-setup [data-del]').forEach(b => b.onclick = () => { readSetup(); const [list, i] = b.dataset.del.split('.');
    if (list === 'cats' && SU.cats.length <= 1) { toast(tl('Keep at least one category', 'ต้องเหลืออย่างน้อยหนึ่งหมวด')); return; }
    if (list === 'accts' && SU.accts.length <= 1) { toast(tl('Keep at least one account', 'ต้องมีอย่างน้อยหนึ่งบัญชี')); return; }
    const snap = JSON.parse(JSON.stringify(SU)); // setup × deletes at once: keep a copy so it can be taken back
    const gone = SU[list].splice(+i, 1)[0];
    const fix = k => (k === gone.k ? SU.accts[0].k : k);
    if (list === 'accts') { SU.salaryTo = fix(SU.salaryTo); SU.spendTo = fix(SU.spendTo); SU.cards.forEach(c => { c.from = fix(c.from); }); }
    if (list === 'accts' || list === 'cards') SU.bills.forEach(x => { if (x.from === gone.k) x.from = SU.accts[0].k; });
    undoStack = () => { Object.keys(SU).forEach(k => delete SU[k]); Object.assign(SU, snap); };
    renderSetup(); toast(tl('Removed', 'ลบแล้ว'), true); });
  $('addSetupAcct').onclick = () => { readSetup(); SU.accts.push({ k: 'acct:a' + Date.now(), n: '', bal: '' }); renderSetup(); document.querySelector(`[data-su="accts.${SU.accts.length - 1}.n"]`).focus(); };
  $('addSetupPot').onclick = () => { readSetup(); SU.pots.push({ id: 'p' + Date.now(), name: '', bal: '', monthly: '', goal: '', by: '', repeat: false }); renderSetup(); document.querySelector(`[data-su="pots.${SU.pots.length - 1}.name"]`).focus(); };
  $('addSetupCard').onclick = () => { readSetup(); SU.cards.push({ k: SU.cards.some(c => c.k === 'CARD') ? 'card:c' + Date.now() : 'CARD', n: '', close: '17', due: '2', from: SU.spendTo, billed: '', unbilled: '' }); renderSetup(); };
  $('addSetupCat').onclick = () => { readSetup(); SU.cats.push({ id: 'c' + Date.now() + SU.cats.length, name: '', b: '' }); renderSetup(); document.querySelector(`[data-su="cats.${SU.cats.length - 1}.name"]`).focus(); };
  $('addSetupBill').onclick = () => { readSetup(); SU.bills.push({ n: '', amount: '', from: SU.spendTo }); renderSetup(); document.querySelector(`[data-su="bills.${SU.bills.length - 1}.n"]`).focus(); };
}
// live numbers on the first-run page: MAKE total still to split across pockets, and the plan's left to assign
const sat0 = v => (String(v ?? '').trim() === '' ? 0 : C.toSatang(v));
const pos = v => { const x = sat0(v); return x >= 0 ? x : 0; };
function setupNumbers() {
  const unsplit = pos(SU.make) - SU.pots.reduce((s, p) => s + pos(p.bal), 0);
  const potSum = SU.pots.reduce((s, p) => s + (p.id === 'cashflow' ? 0 : pos(p.monthly)), 0);
  const billSum = SU.bills.reduce((s, b) => s + (C.isPot(b.from || '') ? 0 : pos(b.amount)), 0), catSum = SU.cats.reduce((s, c) => s + pos(c.b), 0);
  return { unsplit, potSum, billSum, catSum, left: pos(SU.salary) - potSum - billSum - catSum };
}
function setupLive() {
  readSetup(); saveDraft(); const n = setupNumbers(), u = $('setupUnsplit');
  u.className = 'unsplit' + (n.unsplit === 0 ? ' ok' : '');
  u.innerHTML = n.unsplit === 0 ? `<span>${tl('MAKE total is fully split', 'แบ่งยอด MAKE ครบแล้ว')}</span><b>฿0</b>`
    : n.unsplit > 0 ? `<span>${tl('Not split into pockets yet', 'ยังไม่ได้แบ่ง')}</span><b>฿${fm(n.unsplit)}</b>`
    : `<span>${tl('Pockets add up to more than the total', 'กองรวมเกินยอดรวม')}</span><b>฿${fm(-n.unsplit)}</b>`;
  $('nextBtn').disabled = n.unsplit !== 0;
  const noSal = !(pos(SU.salary) > 0);
  $('setupAssign').className = 'assign' + (!noSal && n.left === 0 ? ' ok' : ''); $('setupAssign').innerHTML = noSal ? `<div><span class="k">${tl('Enter your salary first', 'ใส่เงินเดือนก่อน')}</span></div>` : assignHTML(n.left);
  $('startBtn').disabled = noSal || n.left !== 0; $('startWhy').hidden = !$('startBtn').disabled; $('startWhy').textContent = noSal ? tl('Enter your salary first', 'ใส่เงินเดือนก่อน') : n.left > 0 ? tl(`฿${fm0(n.left)} not split yet`, `ยังไม่ได้แบ่ง ฿${fm0(n.left)}`) : tl(`Split is ฿${fm0(-n.left)} over the salary`, `แบ่งเกินเงินเดือน ฿${fm0(-n.left)}`); // the salary is split until nothing is left, before the app starts
  document.querySelectorAll('#s-setup [data-lline]').forEach(e => { const b = SU.bills[+e.dataset.lline]; if (b) e.textContent = loanLine({ amount: sat0(b.amount) }, sat0(b.ltotal), sat0(b.lbefore)); });
  document.querySelectorAll('#s-setup [data-pst]').forEach(e => { const p = SU.pots[+e.dataset.pst]; if (p) e.textContent = setupPotStatus(p); });
  $('setupPotSum').textContent = '฿' + fm0(n.potSum); $('setupBillSum').textContent = '฿' + fm0(n.billSum); $('setupCatSum').textContent = '฿' + fm0(n.catSum);
}
// what step 1 asks for, checked before moving on ('' when fine); the account filter matches Start's
const keepAcct = a => !(C.isAcct(a.k) && !a.n.trim() && !String(a.bal ?? '').trim() && a.k !== SU.salaryTo && a.k !== SU.spendTo);
function step1Error() {
  readSetup(); const nCats = SU.cats.length; // read the page first, so row numbers still match
  SU.cats = SU.cats.filter(c => c.name.trim() || String(c.b ?? '').trim()); // an empty row someone added and left is just dropped
  if (SU.cats.length !== nCats) { saveDraft(); renderSetup(); } // redraw so the page rows match again
  readSetup();
  const kept = SU.accts.filter(keepAcct), names = kept.map(a => suName(a).toLowerCase());
  const pots = SU.pots.map(p => ({ name: p.name.trim(), any: sat0(p.bal) || sat0(p.monthly) || sat0(p.goal) })).filter(p => p.name || p.any);
  const cards = SU.cards.map(c => ({ n: c.n.trim(), close: +c.close, due: +c.due }));
  const nums = [...SU.accts.map(a => a.bal), ...SU.pots.map(p => p.bal), ...SU.cards.flatMap(c => [c.billed, c.unbilled]), SU.make].map(sat0);
  if (nums.some(v => Number.isNaN(v) || v < 0)) return tl('Amounts must be numbers of 0 or more.', 'ยอดต้องเป็นตัวเลข 0 ขึ้นไป');
  if (setupNumbers().unsplit !== 0) return tl('Split the MAKE total across pockets until nothing is left.', 'แบ่งยอดรวม MAKE ลงกองให้ครบก่อน');
  if (kept.some(a => C.isAcct(a.k) && !a.n.trim())) return tl('Every account you added needs a name.', 'บัญชีที่เพิ่มต้องมีชื่อ');
  if (new Set(names).size !== names.length) return tl('Two accounts have the same name.', 'มีบัญชีชื่อซ้ำกัน');
  if (pots.some(p => !p.name)) return tl('Every pocket needs a name.', 'ทุกกองต้องมีชื่อ');
  if (new Set(pots.map(p => p.name.toLowerCase())).size !== pots.length) return tl('Two pockets have the same name.', 'มีกองชื่อซ้ำกัน');
  if (cards.some(c => !dayOk(c.close) || !dayOk(c.due))) return tl('Card days must be 1 to 28.', 'วันของบัตรต้องอยู่ระหว่าง 1 ถึง 28');
  if (cards.some(c => !c.n)) return tl('Give each card a name, e.g. KTC.', 'ตั้งชื่อบัตร เช่น KTC');
  const cnames = SU.cats.map(c => c.name.trim().toLowerCase());
  if (cnames.some(n => !n)) return tl('Every category needs a name.', 'ทุกหมวดต้องมีชื่อ');
  if (new Set(cnames).size !== cnames.length) return tl('Two categories have the same name.', 'มีหมวดชื่อซ้ำกัน');
  if (new Set(cards.map(c => c.n.toLowerCase())).size !== cards.length) return tl('Give each card its own name.', 'ตั้งชื่อบัตรแต่ละใบให้ไม่ซ้ำกัน');
  return '';
}
$('nextBtn') && ($('nextBtn').onclick = () => {
  const e = step1Error(); $('setupMsg').textContent = e; if (e) return;
  SU.step = 2; saveDraft(); renderSetup(); window.scrollTo(0, 0);
});
$('backBtn') && ($('backBtn').onclick = () => { readSetup(); $('setupMsg').textContent = ''; SU.step = 1; renderSetup(); window.scrollTo(0, 0); });
$('startBtn') && ($('startBtn').onclick = () => {
  readSetup();
  SU.accts = SU.accts.filter(keepAcct);
  const msg = m => { $('setupMsg').textContent = m; };
  const sat = v => (String(v ?? '').trim() === '' ? 0 : C.toSatang(v));
  const accts = SU.accts.map(a => ({ k: a.k, n: suName(a), balS: sat(a.bal) }));
  const pots = SU.pots.map(p => ({ ...p, name: p.name.trim(), balS: sat(p.bal), monS: sat(p.monthly), goalS: sat(p.goal) })).filter(p => p.name || p.balS || p.monS || p.goalS);
  const cards = SU.cards.map(c => ({ ...c, n: c.n.trim(), close: +c.close, due: +c.due, billedS: sat(c.billed), unbilledS: sat(c.unbilled) }));
  const bills = SU.bills.map(b => ({ ...b, n: b.n.trim(), amountS: sat(b.amount), ltS: sat(b.ltotal), lbS: sat(b.lbefore) })).filter(b => b.amountS);
  const salary = sat(SU.salary), pday = +SU.payday, catB = SU.cats.map(c => sat(c.b));
  const e1 = step1Error(); if (e1) { SU.step = 1; renderSetup(); window.scrollTo(0, 0); return msg(e1); }
  if (!(Number.isInteger(pday) && pday >= 1 && pday <= 31)) return msg(tl('Cycle start must be a day from 1 to 31.', 'วันเริ่มรอบต้องอยู่ระหว่าง 1 ถึง 31'));
  const all = [salary, ...accts.map(a => a.balS), ...pots.flatMap(p => [p.balS, p.monS, p.goalS]), ...cards.flatMap(c => [c.billedS, c.unbilledS]), ...bills.map(b => b.amountS), ...bills.flatMap(b => [b.ltS, b.lbS]), ...catB, sat(SU.make)];
  if (all.some(v => Number.isNaN(v) || v < 0)) return msg(tl('Amounts must be numbers of 0 or more.', 'ยอดต้องเป็นตัวเลข 0 ขึ้นไป'));
  if (!(salary > 0)) return msg(tl('Enter your monthly salary.', 'ใส่เงินเดือน'));
  { const left = setupNumbers().left; if (left > 0) return msg(tl(`฿${fm(left)} of the salary is not assigned yet. Put it in categories or pockets first.`, `ยังเหลือ ฿${fm(left)} ที่ยังไม่ได้แบ่ง ใส่ในหมวดหรือกองให้ครบก่อน`));
    if (left < 0) return msg(tl(`Assigned ฿${fm(-left)} more than the salary. Lower a category or pocket.`, `แบ่งเกินไป ฿${fm(-left)} ลดในหมวดหรือกอง`)); }
  if (bills.some(b => !b.n)) return msg(tl('Every bill with an amount needs a name.', 'รายการที่มียอดต้องมีชื่อ'));
  if (!pots.some(p => p.id === 'cashflow')) pots.unshift({ id: 'cashflow', name: 'Cash flow', balS: 0, monS: 0 });
  const potKeys = pots.map(p => 'pot:' + p.id), acctKeys = accts.map(a => a.k), cardKeys = cards.map(c => c.k);
  const invKeys = SU.accts.filter(a => a.inv).map(a => a.k);
  if (invKeys.includes(SU.salaryTo) || invKeys.includes(SU.spendTo)) return msg(tl('Salary or spending cannot go to an investment account. Untick "Investment" or pick another account.', 'บัญชีลงทุนรับเงินเดือนหรือใช้จ่ายไม่ได้ เอาติ๊ก "บัญชีลงทุน" ออก หรือเลือกบัญชีอื่น'));
  if (bills.some(b => invKeys.includes(b.from)) || cards.some(c => invKeys.includes(c.from))) return msg(tl('A bill or card is paid from an investment account. Pick another account for it.', 'มีบิลหรือบัตรที่จ่ายจากบัญชีลงทุน เลือกบัญชีอื่นให้'));
  if (bills.some(b => ![...acctKeys, ...cardKeys, ...potKeys].includes(b.from))) return msg(tl('A bill is paid from something that was removed. Pick again.', 'มีรายการที่เลือกที่จ่ายซึ่งถูกลบไปแล้ว เลือกใหม่'));
  ST.pots = pots.map(p => ({ id: p.id || 'p' + Date.now() + Math.random().toString(36).slice(2, 6), n: p.name, th: p.name, ...(p.monS ? { monthly: p.monS } : {}), ...(p.goalS ? { goal: p.goalS } : {}), ...(p.by ? { by: p.by } : {}), ...(p.repeat ? { repeat: true } : {}) }));
  // a built-in account left unnamed keeps following the language (Cash / เงินสด)
  ST.accounts = SU.accts.map(a => ({ k: a.k, n: a.n.trim(), ...(a.inv ? { inv: true } : {}) }));
  ST.cards = cards.map(c => ({ k: c.k, n: c.n, from: c.from, start: ST.today, sched: [{ since: '0000-01-01', close: c.close, due: c.due }] }));
  ST.salaryTo = SU.salaryTo; ST.spendTo = SU.spendTo; ST.salary = salary; ST.helpRate = 0;
  ST.bills = bills.map((b, i) => ({ id: 'b' + i, n: b.n, amount: b.amountS, from: b.from, cat: catFor(b.n), ...(b.ltS ? { loan: { total: b.ltS, paidBefore: b.lbS } } : {}) }));
  const o = {}, os = {};
  accts.forEach(a => { if (a.balS) o[a.k] = a.balS; });
  pots.forEach(p => { if (p.balS) o['pot:' + p.id] = p.balS; });
  cards.forEach(c => {
    const st = setupStatements(c), key = d => (c.k === 'CARD' ? d : c.k + '@' + d);
    if (c.billedS) os[key(st.last)] = c.billedS;
    if (c.unbilledS) os[key(st.open)] = c.unbilledS;
    if (c.billedS + c.unbilledS) o[c.k] = c.billedS + c.unbilledS;
  });
  const billSum = bills.reduce((t, b) => t + b.amountS, 0);
  if (billSum > salary && SU.okBills !== billSum) { SU.okBills = billSum; return msg(tl(`Monthly bills add up to ฿${fm(billSum)}, more than your salary ฿${fm(salary)}. Check for a typo, then tap Start again.`, `รายจ่ายประจำรวม ฿${fm(billSum)} มากกว่าเงินเดือน ฿${fm(salary)} ตรวจว่าพิมพ์ผิดไหม ถ้าถูกแล้วกดเริ่มใช้งานอีกครั้ง`)); }
  // categories come from the form: kept ones follow its name and budget, new ones are created, removed ones are archived (history stays)
  const keep = new Set(SU.cats.map(c => c.id));
  ST.cats.forEach(k => { if (!keep.has(k.id)) k.arch = true; });
  SU.cats.forEach((c, i) => { const nm = c.name.trim(), x = ST.cats.find(k => k.id === c.id);
    if (x) { x.en = nm; x.th = nm; x.b = catB[i]; delete x.arch; } else ST.cats.push({ id: c.id, en: nm, th: nm, b: catB[i] }); });
  ST.payday = pday === 28 ? [] : [{ since: '0000-01-01', day: pday }];
  bills.forEach((b, i) => { if (b.paid) ST.entries.push({ id: ST.nextId++, type: 'expense', date: ST.today, amount: b.amountS, from: b.from, cat: ST.bills[i].cat, bill: ST.bills[i].id, off: true }); }); // paid before the app started: no money moves
  Object.assign(ST, { opening: o, openingStatements: os, setupDone: true, startDate: ST.today, sample: false });
  SU = null; undoStack = null; dropDraft(); persist(); toast(tl('All set. Record your first entry with +', 'พร้อมแล้ว กด + เพื่อจดรายการแรก')); go('home'); let seen = false; try { seen = !!localStorage.getItem('toured'); } catch (e) {} if (!seen) showTour(0);
});
$('importFile2').onchange = importBackup;
$('sampleBtn') && ($('sampleBtn').onclick = () => window.__app.loadSample());

// ---------- chrome ----------
function applyText() {
  document.documentElement.lang = L;
  document.querySelectorAll('[data-en]').forEach(el => { el.textContent = L === 'th' ? el.dataset.th : el.dataset.en; });
  document.querySelectorAll('[data-ph-en]').forEach(el => { el.placeholder = L === 'th' ? el.dataset.phTh : el.dataset.phEn; });
  document.querySelectorAll('[data-al-en]').forEach(el => el.setAttribute('aria-label', L === 'th' ? el.dataset.alTh : el.dataset.alEn));
  $('langLbl').textContent = L === 'en' ? 'ไทย' : 'EN';
}
// money fields in Settings, the plan and setup show 1,000.00 when not being typed in; tapping one gives the plain number back
var MONEY_IN = '#s-set input.field[type="number"][step="0.01"], #s-plan input.field[type="number"][step="0.01"], #s-setup input.field[type="number"][step="0.01"], #s-set input[data-money], #s-plan input[data-money], #s-setup input[data-money]';
function moneyFmt(v) { const t = String(v).trim(); if (t === '') return ''; const n = C.toSatang(t); return Number.isFinite(n) && n >= 0 ? fm(n) : t; } // empty stays empty; odd text is left as typed
function moneyFields() { if (typeof MONEY_IN === "undefined") return; // the first draw runs before these lines load
  document.querySelectorAll(MONEY_IN).forEach(i => { if (!i.dataset.money) { i.type = 'text'; i.inputMode = 'decimal'; i.dataset.money = '1'; i.autocomplete = 'off'; }
    if (document.activeElement !== i) i.value = moneyFmt(i.value); });
}
document.addEventListener('focusin', e => { const i = e.target; if (!(i instanceof HTMLInputElement) || !i.dataset.money) return;
  i.value = i.value.replace(/,/g, ''); setTimeout(() => { try { i.setSelectionRange(i.value.length, i.value.length); } catch (x) {} }, 0); });
document.addEventListener('focusout', e => { const i = e.target; if (i instanceof HTMLInputElement && i.dataset.money) setTimeout(() => { if (document.activeElement !== i && i.isConnected) i.value = moneyFmt(i.value); }, 0); });
// a keypad whose decimal key is a comma would turn 533,93 into 53,393: a comma that is not thousands grouping becomes the decimal point
document.addEventListener('input', e => { const i = e.target; if (!(i instanceof HTMLInputElement) || !i.dataset.money || !i.value.includes(',')) return;
  if (!/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(i.value)) i.value = i.value.replace(/,/g, '.').replace(/\.(?=.*\.)/g, ''); }, true);
{ let q = false; const mo = new MutationObserver(() => { if (q) return; q = true; queueMicrotask(() => { q = false; moneyFields(); }); }); // parts redrawn on their own (the plan after a change, settings panels) get formatted too
  ['s-set', 's-plan', 's-setup'].forEach(id => { const el = document.getElementById(id); if (el) mo.observe(el, { childList: true, subtree: true }); }); }
let cur = 'home';
function render(s = cur) { cur = s; applyText(); ({ home, wallet, acct: renderAcct, add: renderAdd, plan: renderPlan, sum: renderSum, set: renderSet, hist: renderHist, setup: renderSetup })[s](); moneyFields(); }
let planFrom = 'wallet'; // the screen the plan was opened from; its Back returns there (a trip to + and back keeps it)
function go(s) {
  if (s === 'plan' && cur && cur !== 'plan' && cur !== 'add' && cur !== 'setup') planFrom = cur;
  ['home', 'wallet', 'acct', 'sum', 'add', 'plan', 'set', 'hist', 'setup'].forEach(x => $('s-' + x).hidden = x !== s);
  document.querySelector('nav.bar').hidden = s === 'setup';
  document.querySelectorAll('nav.bar button').forEach(b => b.dataset.go === (s === 'sum' ? 'hist' : s === 'plan' || s === 'acct' ? 'wallet' : s) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  if (s !== 'add' && F.editingId) F = blankForm();
  if (s !== 'add' && cur === 'add') F.leftAt = Date.now();
  if (s === 'add' && F.leftAt && Date.now() - F.leftAt > 10 * 60000 && !F.fromPlan) F = blankForm(); // an old unsaved amount doesn't come back after 10 minutes
  PADFRESH = s === 'add' && !!F.amount; // a kept, prefilled or edited amount: the first digit typed replaces it
  if (s !== 'add') { F.full = false; PAD = false; $('qSheet').hidden = true; closeDetails(); } // a half-written entry is kept for when you come back
  $('helpSheet').hidden = true;
  if (s === 'set') closeSub();
  markHs(s);
  document.body.classList.toggle('on-add', s === 'add');
  // a red dot on Wallet while any account is below zero
  { const b = C.balances(ST, { asOf: ST.today }), bad = (ST.setupDone && liveAccts().some(k => (b[k] || 0) < 0));
    const w = document.querySelector('nav.bar [data-go="wallet"]'); let d = w.querySelector('.dot'); if (bad && !d) { d = document.createElement('i'); d.className = 'dot'; w.append(d); } if (!bad && d) d.remove(); }
  render(s); scrollTo(0, 0);
}
document.querySelectorAll('nav.bar button').forEach(b => b.onclick = () => go(b.dataset.go));
$('histBack').onclick = () => go('home');
$('lang2').onclick = () => {
  // names still at their built-in default follow the new language; anything the owner typed stays as typed
  readSetup(); const was = L;
  $('lang').onclick();
  if (L === was || !SU) return;
  const swap = (cur, d) => (d && cur === (was === 'th' ? d.th : (d.en || d.n)) ? (L === 'th' ? d.th : (d.en || d.n)) : cur);
  SU.cats.forEach(c => { c.name = swap(c.name, ST.cats.find(k => k.id === c.id)); });
  SU.pots.forEach(p => { p.name = swap(p.name, ST.pots.find(k => k.id === p.id)); });
  saveDraft(); renderSetup();
};
$('lang').onclick = () => { L = L === 'en' ? 'th' : 'en'; try { localStorage.setItem('lang', L); } catch (e) {} render(); };
// swipe right from the left edge goes back, like iOS
{ let sx = null, sy = 0;
  addEventListener('touchstart', ev => { const t = ev.touches[0]; sx = t.clientX < 28 ? t.clientX : null; sy = t.clientY; }, { passive: true });
  addEventListener('touchend', ev => { if (sx === null) return; const t = ev.changedTouches[0], dx = t.clientX - sx, dy = Math.abs(t.clientY - sy); sx = null;
    if (dx < 70 || dy > 60) return;
    if (cur === 'set' && $('s-set').classList.contains('sub')) { closeSub(); scrollTo(0, 0); }
    else if (cur === 'plan') go('wallet'); else if (cur === 'add' && F.editingId) { F = blankForm(); go('hist'); } else if (cur !== 'home' && cur !== 'setup') go('home'); }, { passive: true }); }
let tt;
function toast(m, withUndo = false) {
  const el = $('toast'); el.innerHTML = `<span>${esc(m)}</span>${withUndo && undoStack ? `<button id="undoBtn">${tl('Undo', 'เลิกทำ')}</button>` : ''}`; el.hidden = false; el.onclick = ev => { if (!ev.target.closest('#undoBtn')) el.hidden = true; }; // tap to dismiss
  if (withUndo && undoStack) $('undoBtn').onclick = () => { const u = undoStack; undoStack = null; u(); persist(); el.hidden = true; render(); };
  clearTimeout(tt); tt = setTimeout(() => { el.hidden = true; }, withUndo ? 8000 : 2600);
}
applyLook();
if (!ST.setupDone) go('setup'); else go('home');
window.Store.persistStorage();
window.__app = { get ST() { return ST; }, go, F: () => F, setF: f => { F = { ...blankForm(), full: true, ...f }; }, renderAdd, C,
  loadSample() { ST = migrate(sampleState()); ST.today = '2026-11-23'; F = blankForm(); persist(); go('home'); } };
})();

// while the phone keyboard is up, the bottom bar hides so the fields stay in view (it comes back when the keyboard closes)
{ const typing = el => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'range', 'color', 'file'].includes(el.type)));
  document.addEventListener('focusin', e => { if (typing(e.target)) document.body.classList.add('kb'); });
  document.addEventListener('focusout', () => setTimeout(() => { if (!typing(document.activeElement)) document.body.classList.remove('kb'); }, 50)); }
