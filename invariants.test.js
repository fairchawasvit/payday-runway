// Run: node invariants.test.js [runs]
// Random but realistic histories, checked against rules that must always hold.
// Each rule is recomputed here independently of core.js, so a bug in core shows up as a mismatch.
const C = require('./core.js');
const RUNS = +process.argv[2] || 3000;
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = a => a[Math.floor(rnd() * a.length)];
const amt = () => Math.round(rnd() * 500000) + 1; // up to ฿5,000 in satang
const fails = {};
const fail = (rule, info) => { if (!fails[rule]) fails[rule] = { n: 0, ex: info }; fails[rule].n++; };

function makeState() {
  const start = pick(['2026-11-03', '2026-11-26', '2026-10-29', '2026-12-10']);
  const s = {
    today: start, startDate: start, payday: rnd() < 0.5 ? [] : [{ since: '0000-01-01', day: 29 }],
    accounts: [{ k: 'SCB', n: 'SCB' }, { k: 'KPLUS', n: 'K+' }, { k: 'CASH', n: '' }, { k: 'acct:dime', n: 'DIME', inv: true }],
    cards: [{ k: 'card:ktc', n: 'KTC', from: 'SCB', start, sched: [{ since: '0000-01-01', close: 17, due: 2 }] }],
    pots: [{ id: 'cashflow' }, { id: 'ins', goal: 3000000 }, { id: 'car', monthly: 170000 }],
    cats: [{ id: 'food', b: 330000 }, { id: 'fuel', b: 200000 }, { id: 'personal', b: 1030100 }],
    bills: [{ id: 'b0', n: 'Power', amount: 100000, from: 'SCB', cat: 'power' }, { id: 'b1', n: 'Car', amount: 500000, from: 'pot:car', cat: 'car' },
      { id: 'b2', n: 'Loan', amount: 300000, from: 'card:ktc', cat: 'loan', loan: { total: 3000000, paidBefore: 600000 } }],
    opening: { SCB: 572027, KPLUS: 0, 'acct:dime': 1000000, 'pot:cashflow': 296477, 'pot:ins': 750000, 'pot:car': 680000 },
    openingStatements: {}, entries: [], salary: 3300000,
  };
  return s;
}
const ASSET = ['SCB', 'KPLUS', 'CASH', 'acct:dime', 'pot:cashflow', 'pot:ins', 'pot:car'];
const SPEND = ['SCB', 'KPLUS', 'CASH', 'card:ktc', 'pot:car'];
let id = 0;
function randomEntry(s) {
  const back = rnd() < 0.25; // back-dated, before the start
  const date = back ? C.addDays(s.startDate, -Math.ceil(rnd() * 30)) : C.addDays(s.startDate, Math.floor(rnd() * 70));
  const r = rnd(), e = { id: ++id, date };
  if (r < 0.5) Object.assign(e, { type: 'expense', amount: amt(), from: pick(SPEND), cat: pick(['food', 'fuel', 'personal', 'other']) });
  else if (r < 0.6) { const b = pick(s.bills); Object.assign(e, { type: 'expense', amount: b.amount, from: b.from, cat: b.cat, bill: b.id }); }
  else if (r < 0.75) Object.assign(e, { type: 'transfer', amount: amt(), from: pick(ASSET), to: pick([...ASSET, 'card:ktc']) });
  else if (r < 0.85) Object.assign(e, { type: 'income', amount: amt(), to: pick(['SCB', 'KPLUS', 'CASH']), cat: 'side' });
  else { Object.assign(e, { type: 'expense', amount: amt() + 2000, from: 'SCB', cat: 'food' }); e.shares = [{ p: 'Ben', amount: Math.floor(e.amount / 2) }]; }
  if (e.type === 'transfer' && e.from === e.to) e.to = 'SCB' === e.from ? 'KPLUS' : 'SCB';
  if (back) e.pre = true; else if (e.bill && rnd() < 0.4) e.off = true;
  return e;
}

// independent re-implementations of the rules
function expectedBalances(s, asOf) {
  const b = { ...s.opening };
  const add = (k, v) => { b[k] = (b[k] || 0) + v; };
  for (const e of s.entries) {
    if (asOf && e.date > asOf) continue;
    const person = k => k.startsWith('person:');
    const A = e.pre || e.off ? (k, v) => { if (person(k)) add(k, v); } : add;
    if (e.type === 'expense') { A(e.from, e.from.startsWith('card:') ? e.amount : -e.amount); for (const x of e.shares || []) A('person:' + x.p, x.amount); }
    if (e.type === 'income') A(e.to, e.amount);
    if (e.type === 'transfer') { A(e.from, -e.amount); A(e.to, e.to.startsWith('card:') ? -e.amount : e.amount); }
  }
  return b;
}

for (let run = 0; run < RUNS; run++) {
  const s = makeState();
  const n = 5 + Math.floor(rnd() * 40);
  for (let i = 0; i < n; i++) s.entries.push(randomEntry(s));
  for (const asOf of [s.startDate, C.addDays(s.startDate, 15), C.addDays(s.startDate, 45)]) {
    s.today = asOf;
    let got;
    try { got = C.safeToSpend(s, asOf); } catch (err) { fail('safeToSpend throws', { err: err.message, asOf }); continue; }
    const exp = expectedBalances(s, asOf);
    // 1. balances match an independent replay
    for (const k of new Set([...Object.keys(exp), ...Object.keys(got.balances)])) if ((exp[k] || 0) !== (got.balances[k] || 0)) fail('balance replay', { k, exp: exp[k], got: got.balances[k], asOf });
    // 2. back-dated entries never move a balance (people excepted)
    const noPre = { ...s, entries: s.entries.filter(e => !e.pre && !e.off) }, bNo = C.balances(noPre, { asOf });
    for (const k of Object.keys(bNo)) if (!k.startsWith('person:') && (bNo[k] || 0) !== (got.balances[k] || 0)) fail('pre moves balance', { k });
    // 3. safe = spendable cash - card owed - I owe - reserved; investments never count
    let liquid = 0; for (const [k, v] of Object.entries(got.balances)) if (['SCB', 'KPLUS', 'CASH'].includes(k)) liquid += v;
    if (liquid !== got.liquid) fail('liquid includes wrong accounts', { liquid, got: got.liquid });
    const card = Math.max(0, got.balances['card:ktc'] || 0);
    if (got.safe !== liquid - card - got.iOwe - got.reserved) fail('safe formula', { got: got.safe });
    // 4. reserves: only bills not paid from a pocket, never negative, never above the bill
    for (const b of got.bills) { if (b.left < 0 || b.left > b.amount) fail('bill left out of range', b); if (C.isPot(b.from) && b.reserve) fail('pocket bill reserved', b); }
    // a bill entry (real, back-dated or paid outside) in this cycle up to today pays it
    for (const b of got.bills) { let p = 0; for (const e of s.entries) if (e.type === 'expense' && e.bill === b.id && e.date >= got.cycle.start && e.date <= asOf) p += e.amount; if (b.left !== Math.max(0, b.amount - p)) fail('bill paid amount', { id: b.id, p, left: b.left }); }
    // 5. category spending = my share of non-bill, non-pocket expenses in the cycle (back-dated included)
    const cs = C.cycleStatus(s, asOf);
    for (const c of cs.cats) {
      let e2 = 0; for (const e of s.entries) if (e.type === 'expense' && !e.bill && !C.isPot(e.from) && e.cat === c.id && e.date >= cs.cycle.start && e.date <= cs.cycle.end) e2 += e.amount - (e.shares || []).reduce((a, x) => a + x.amount, 0);
      if (e2 !== c.spent) fail('category spent', { cat: c.id, exp: e2, got: c.spent });
    }
    // 6. card statements add up to what is owed on the card (from entries after the start)
    const st = C.statements(s, asOf, 'card:ktc'), stSum = st.reduce((a, x) => a + x.remaining, 0);
    if (Math.max(0, got.balances['card:ktc'] || 0) !== stSum && (got.balances['card:ktc'] || 0) >= 0) fail('card statements vs balance', { bal: got.balances['card:ktc'], stSum });
    // 7. no NaN anywhere
    if ([got.safe, got.perDay, got.reserved, got.liquid].some(v => !Number.isFinite(v))) fail('NaN', {});
    // 8. loan never counts below zero or past the total
    const L = C.loanStatus(s, s.bills[2], asOf); if (L && (L.left < 0 || L.paid < 0 || L.nPaid > L.nTotal + 50)) fail('loan out of range', L);
  }
}
const keys = Object.keys(fails);
if (!keys.length) console.log(`${RUNS} random histories: every rule held`);
for (const k of keys) console.log('FAIL', k, '×' + fails[k].n, JSON.stringify(fails[k].ex).slice(0, 300));
process.exitCode = keys.length ? 1 : 0;
