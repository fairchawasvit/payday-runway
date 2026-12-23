// Run: node mockup/core.test.js   (expected values are worked out by hand, in satang)
const C = require('./core.js');
const assert = require('node:assert/strict');
let n = 0, failed = 0;
function t(name, fn) { n++; try { fn(); } catch (e) { failed++; console.log('FAIL', name, '\n  ', e.message); } }
const B = x => Math.round(x * 100);
let seq = 0;
const ex = (date, amount, from, cat, extra = {}) => ({ id: ++seq, type: 'expense', date, amount: B(amount), from, cat, ...extra });
const inc = (date, amount, to, cat = 'salary') => ({ id: ++seq, type: 'income', date, amount: B(amount), to, cat });
const tr = (date, amount, from, to, extra = {}) => ({ id: ++seq, type: 'transfer', date, amount: B(amount), from, to, ...extra });
const base = () => ({ today: '2026-11-23', opening: { SCB: B(10000), 'pot:trip': B(500) }, pots: [{ id: 'trip' }, { id: 'cash' }], entries: [] });

// ---- money parsing ----
t('toSatang rounds to the satang and strips commas', () => {
  assert.equal(C.toSatang('1,234.56'), 123456);
  assert.equal(C.toSatang('0.1'), 10);
  assert.equal(C.toSatang(0.1 + 0.2), 30); // float noise does not leak
  assert.ok(Number.isNaN(C.toSatang('abc')));
});

// ---- calendar rules ----
t('budget cycle runs 28th to 27th', () => {
  assert.deepEqual(C.cycleOf('2026-11-23'), { start: '2026-10-28', end: '2026-11-27' });
  assert.deepEqual(C.cycleOf('2026-11-28'), { start: '2026-11-28', end: '2026-12-27' });
  assert.deepEqual(C.cycleOf('2026-11-27'), { start: '2026-10-28', end: '2026-11-27' });
  assert.deepEqual(C.cycleOf('2027-01-05'), { start: '2026-12-28', end: '2027-01-27' });
  assert.deepEqual(C.cycleOf('2027-02-28'), { start: '2027-02-28', end: '2027-03-27' });
});
t('card statement closes 17th, due 2nd of next month', () => {
  assert.deepEqual(C.statementOf('2026-11-17'), { close: '2026-11-17', due: '2026-12-02' });
  assert.deepEqual(C.statementOf('2026-11-18'), { close: '2026-12-17', due: '2027-01-02' });
  assert.deepEqual(C.statementOf('2026-12-20'), { close: '2027-01-17', due: '2027-02-02' });
  assert.deepEqual(C.statementOf('2026-10-05'), { close: '2026-10-17', due: '2026-11-02' });
});
t('date validation rejects impossible dates', () => {
  assert.ok(C.isDate('2026-02-28')); assert.ok(!C.isDate('2026-02-30')); assert.ok(!C.isDate('2026-2-3'));
});

// ---- balances ----
t('SCB expense lowers SCB', () => {
  const s = base(); s.entries.push(ex('2026-11-20', 120, 'SCB', 'food'));
  assert.equal(C.balances(s).SCB, B(9880));
});
t('card expense raises card debt, not SCB', () => {
  const s = base(); s.entries.push(ex('2026-11-20', 45, 'CARD', 'food'));
  const b = C.balances(s); assert.equal(b.SCB, B(10000)); assert.equal(b.CARD, B(45));
});
t('card payment moves SCB to the card', () => {
  const s = base(); s.entries.push(ex('2026-11-10', 600, 'CARD', 'food'), tr('2026-12-01', 600, 'SCB', 'CARD'));
  const b = C.balances(s); assert.equal(b.SCB, B(9400)); assert.equal(b.CARD, 0);
});
t('split bill: friends owe their shares, my spend is the rest', () => {
  const s = base(); const e = ex('2026-11-14', 1650, 'SCB', 'travel', { shares: [{ p: 'Alex', amount: B(750) }, { p: 'Ben', amount: B(400) }] });
  s.entries.push(e);
  const b = C.balances(s);
  assert.equal(b.SCB, B(8350)); assert.equal(b['person:Alex'], B(750)); assert.equal(b['person:Ben'], B(400));
  assert.equal(C.myShare(e), B(500));
  assert.equal(C.spending(s, '2026-10-28', '2026-11-27').mine, B(500));
});
t('partial repayment keeps the rest owed', () => {
  const s = base(); s.entries.push(ex('2026-11-14', 900, 'SCB', 'travel', { shares: [{ p: 'Chai', amount: B(300) }] }), tr('2026-11-20', 100, 'person:Chai', 'SCB'));
  const b = C.balances(s); assert.equal(b['person:Chai'], B(200)); assert.equal(b.SCB, B(9200));
});
t('pocket spend lowers the pocket, not SCB, and not the cycle budget', () => {
  const s = base(); s.entries.push(ex('2026-11-10', 300, 'pot:trip', 'travel'));
  const b = C.balances(s); assert.equal(b['pot:trip'], B(200)); assert.equal(b.SCB, B(10000));
  const sp = C.spending(s, '2026-10-28', '2026-11-27'); assert.equal(sp.mine, 0); assert.equal(sp.pots, B(300));
});
t('Mom: rent owed + help income net out, then one transfer settles', () => {
  const s = base();
  s.entries.push(ex('2026-11-01', 1000, 'person:Mom', 'rent'), ex('2026-11-01', 400, 'person:Mom', 'power'),
    inc('2026-11-15', 1600, 'person:Mom', 'side'));
  assert.equal(C.balances(s)['person:Mom'], B(200)); // Mom owes me 200 net
  s.entries.push(tr('2026-11-20', 200, 'person:Mom', 'SCB'));
  const b = C.balances(s); assert.equal(b['person:Mom'], 0); assert.equal(b.SCB, B(10200));
  assert.equal(C.spending(s, '2026-10-28', '2026-11-27').mine, B(1400));
});
t('Mom: when I owe more, I pay the net', () => {
  const s = base(); s.entries.push(ex('2026-11-01', 6000, 'person:Mom', 'car'), inc('2026-11-15', 1500, 'person:Mom', 'side'), tr('2026-11-28', 4500, 'SCB', 'person:Mom'));
  const b = C.balances(s); assert.equal(b['person:Mom'], 0); assert.equal(b.SCB, B(5500));
});
t('salary split: transfers move money, total unchanged', () => {
  const s = base(); s.entries.push(inc('2026-11-28', 30000, 'KPLUS'), tr('2026-11-28', 12000, 'KPLUS', 'pot:trip'), tr('2026-11-28', 18000, 'KPLUS', 'SCB'));
  const b = C.balances(s); assert.equal(b.KPLUS, 0); assert.equal(b['pot:trip'], B(12500)); assert.equal(b.SCB, B(28000));
});
t('editing excludes the old version', () => {
  const s = base(); const e = ex('2026-11-20', 9000, 'SCB', 'food'); s.entries.push(e);
  const v = C.validate(s, { ...e, amount: B(9500) }, { editingId: e.id });
  assert.ok(v.ok); assert.equal(v.warnings.length, 0); // 10000 - 9500 still >= 0
});

// ---- statements ----
t('statements split by close date and payments settle oldest first', () => {
  const s = base();
  s.entries.push(ex('2026-10-05', 99, 'CARD', 'food'), ex('2026-11-02', 600, 'CARD', 'food'), ex('2026-11-20', 45, 'CARD', 'food'),
    tr('2026-11-02', 99, 'SCB', 'CARD'));
  const st = C.statements(s, '2026-11-23');
  assert.deepEqual(st.map(x => [x.close, x.total, x.remaining, x.status]), [
    ['2026-10-17', B(99), 0, 'paid'], ['2026-11-17', B(600), B(600), 'due'], ['2026-12-17', B(45), B(45), 'open']]);
});
t('on the 17th itself the statement is still open (closes at end of day)', () => {
  const s = base(); s.entries.push(ex('2026-11-17', 50, 'CARD', 'food'));
  assert.equal(C.statements(s, '2026-11-17')[0].status, 'open');
  assert.equal(C.statements(s, '2026-11-18')[0].status, 'due');
  assert.equal(C.safeToSpend(s, '2026-11-17').cardBilled, 0);
});
t('overdue when past the due date', () => {
  const s = base(); s.entries.push(ex('2026-10-05', 99, 'CARD', 'food'));
  assert.equal(C.statements(s, '2026-11-03')[0].status, 'overdue');
});

// ---- safe to spend ----
t('safe to spend = liquid - all card debt - what I owe; refunds not counted', () => {
  const s = base();
  s.entries.push(ex('2026-11-02', 600, 'CARD', 'food'), ex('2026-11-20', 45, 'CARD', 'food'),
    ex('2026-11-14', 900, 'SCB', 'travel', { shares: [{ p: 'Chai', amount: B(300) }] }), ex('2026-11-01', 1000, 'person:Mom', 'rent'));
  const r = C.safeToSpend(s, '2026-11-23');
  // SCB 10000-900 = 9100; card 645; I owe Mom 1000; Chai owes me 300 (ignored)
  assert.equal(r.liquid, B(9100)); assert.equal(r.card, B(645)); assert.equal(r.cardBilled, B(600)); assert.equal(r.cardOpen, B(45));
  assert.equal(r.iOwe, B(1000)); assert.equal(r.owedToMe, B(300)); assert.equal(r.safe, B(7455));
  assert.equal(r.daysLeft, 5); assert.equal(r.perDay, B(1491));
});
t('paying the card does not change safe to spend', () => {
  const s = base(); s.entries.push(ex('2026-11-02', 600, 'CARD', 'food'));
  const a = C.safeToSpend(s, '2026-11-23').safe; s.entries.push(tr('2026-11-23', 600, 'SCB', 'CARD'));
  assert.equal(C.safeToSpend(s, '2026-11-23').safe, a);
});
t('pocket money is not safe to spend', () => {
  const s = base(); assert.equal(C.safeToSpend(s, '2026-11-23').safe, B(10000));
});
t('future-dated entries do not count yet', () => {
  const s = base(); s.entries.push(ex('2026-11-25', 500, 'SCB', 'food'));
  assert.equal(C.safeToSpend(s, '2026-11-23').safe, B(10000));
});

// ---- validation ----
const errs = v => v.errors.map(e => e.code);
t('rejects zero, negative, NaN amounts', () => {
  const s = base();
  for (const a of [0, -5000, NaN, 12.5]) assert.ok(!C.validate(s, { type: 'expense', date: '2026-11-20', amount: a, from: 'SCB', cat: 'food' }).ok, String(a));
});
t('rejects friend shares larger than the bill', () => {
  const s = base(); const v = C.validate(s, { type: 'expense', date: '2026-11-20', amount: B(300), from: 'SCB', cat: 'food', shares: [{ p: 'Alex', amount: B(500) }] });
  assert.deepEqual(errs(v), ['share']);
});
t('allows paying entirely for a friend (my share 0)', () => {
  const s = base(); assert.ok(C.validate(s, { type: 'expense', date: '2026-11-20', amount: B(300), from: 'SCB', cat: 'food', shares: [{ p: 'Alex', amount: B(300) }] }).ok);
});
t('rejects the same friend twice', () => {
  const s = base(); const v = C.validate(s, { type: 'expense', date: '2026-11-20', amount: B(300), from: 'SCB', cat: 'food', shares: [{ p: 'Chai', amount: B(50) }, { p: 'Chai', amount: B(50) }] });
  assert.ok(errs(v).includes('share'));
});
t('blocks overspending a pocket', () => {
  const s = base(); const v = C.validate(s, { type: 'expense', date: '2026-11-20', amount: B(1000), from: 'pot:trip', cat: 'travel' });
  assert.deepEqual(errs(v), ['pot']);
});
t('warns (does not block) when SCB would go negative', () => {
  const s = base(); const v = C.validate(s, { type: 'expense', date: '2026-11-20', amount: B(12000), from: 'SCB', cat: 'food' });
  assert.ok(v.ok); assert.deepEqual(v.warnings.map(w => w.code), ['negative']);
});
t('blocks paying the card more than owed', () => {
  const s = base(); s.entries.push(ex('2026-11-02', 600, 'CARD', 'food'));
  assert.deepEqual(errs(C.validate(s, { type: 'transfer', date: '2026-11-23', amount: B(700), from: 'SCB', to: 'CARD' })), ['card']);
});
t('blocks a refund larger than what the friend owes', () => {
  const s = base(); s.entries.push(ex('2026-11-14', 900, 'SCB', 'travel', { shares: [{ p: 'Chai', amount: B(300) }] }));
  assert.deepEqual(errs(C.validate(s, { type: 'transfer', date: '2026-11-20', amount: B(400), from: 'person:Chai', to: 'SCB' })), ['repay']);
});
t('rejects transfer to the same account', () => {
  const s = base(); assert.ok(errs(C.validate(s, { type: 'transfer', date: '2026-11-20', amount: B(1), from: 'SCB', to: 'SCB' })).includes('to'));
});
t('rejects unknown pocket', () => {
  const s = base(); assert.ok(errs(C.validate(s, { type: 'expense', date: '2026-11-20', amount: B(1), from: 'pot:nope', cat: 'x' })).includes('from'));
});
t('warns on future date', () => {
  const s = base(); assert.deepEqual(C.validate(s, { type: 'expense', date: '2026-12-25', amount: B(1), from: 'SCB', cat: 'food' }).warnings.map(w => w.code), ['future']);
});
t('rejects impossible date', () => {
  const s = base(); assert.ok(errs(C.validate(s, { type: 'expense', date: '2026-02-30', amount: B(1), from: 'SCB', cat: 'food' })).includes('date'));
});

// ---- refund tracking per bill ----
t('repayments clear oldest debts first and record the date', () => {
  const s = base();
  const a = ex('2026-11-02', 600, 'SCB', 'food', { shares: [{ p: 'Chai', amount: B(300) }] });
  const b = ex('2026-11-14', 900, 'SCB', 'travel', { shares: [{ p: 'Chai', amount: B(300) }] });
  s.entries.push(a, b, tr('2026-11-05', 300, 'person:Chai', 'SCB'), tr('2026-11-20', 100, 'person:Chai', 'SCB'));
  assert.deepEqual(C.shareStatus(s, a.id), [{ p: 'Chai', amount: B(300), left: 0, paidOn: '2026-11-05' }]);
  assert.deepEqual(C.shareStatus(s, b.id), [{ p: 'Chai', amount: B(300), left: B(200), paidOn: null }]);
});
t('deleting an entry removes all its effects', () => {
  const s = base(); const e = ex('2026-11-14', 900, 'SCB', 'travel', { shares: [{ p: 'Chai', amount: B(300) }] });
  s.entries.push(e); s.entries = s.entries.filter(x => x.id !== e.id);
  const b = C.balances(s); assert.equal(b.SCB, B(10000)); assert.equal(b['person:Chai'] || 0, 0);
});

// ---- accounts you add yourself ----
t('an added bank account works like SCB and counts as spendable', () => {
  const s = { ...base(), accounts: [{ k: 'acct:b1', n: 'Bangkok Bank' }] };
  s.opening['acct:b1'] = B(2000);
  s.entries.push(ex('2026-11-10', 500, 'acct:b1', 'food'));
  assert.equal(C.balances(s)['acct:b1'], B(1500));
  assert.equal(C.safeToSpend(s, '2026-11-23').safe, B(11500)); // 10,000 SCB + 1,500; the pocket is not spendable
  assert.ok(C.validate(s, { type: 'expense', date: '2026-11-23', amount: B(10), from: 'acct:b1', cat: 'food' }).ok);
  assert.ok(!C.validate(s, { type: 'expense', date: '2026-11-23', amount: B(10), from: 'acct:nope', cat: 'food' }).ok);
});

// ---- cards you add yourself, each with its own dates ----
t('statement dates follow the card settings', () => {
  assert.deepEqual(C.statementOf('2026-11-20', { close: 25, due: 10 }), { close: '2026-11-25', due: '2026-12-10' });
  assert.deepEqual(C.statementOf('2026-11-26', { close: 25, due: 10 }), { close: '2026-12-25', due: '2027-01-10' });
  // due day after close day: due the same month
  assert.deepEqual(C.statementOf('2026-11-03', { close: 5, due: 25 }), { close: '2026-11-05', due: '2026-11-25' });
});
t('changing card dates starts after the current statement closes', () => {
  const card = { k: 'CARD', sched: [{ since: '0000-01-01', close: 17, due: 2 }] };
  C.changeCardDates(card, '2026-11-23', 25, 12);
  assert.deepEqual(card.sched.at(-1), { since: '2026-12-18', close: 25, due: 12 });
  const s = { cards: [card] };
  assert.deepEqual(C.cardStatementOf(s, 'CARD', '2026-12-10'), { close: '2026-12-17', due: '2027-01-02' }); // old rules
  assert.deepEqual(C.cardStatementOf(s, 'CARD', '2026-12-18'), { close: '2026-12-25', due: '2027-01-12' });
  assert.deepEqual(C.cardStatementOf(s, 'CARD', '2026-10-05'), { close: '2026-10-17', due: '2026-11-02' }); // past untouched
  // changing again before it starts replaces the pending change instead of stacking
  C.changeCardDates(card, '2026-11-24', 20, 5);
  assert.equal(card.sched.length, 2); assert.deepEqual(card.sched.at(-1), { since: '2026-12-18', close: 20, due: 5 });
});
t('two cards: each has its own statements and payments', () => {
  const s = { ...base(), cards: [{ k: 'CARD', sched: [{ since: '0000-01-01', close: 17, due: 2 }] }, { k: 'card:k', sched: [{ since: '0000-01-01', close: 25, due: 10 }] }] };
  delete s.opening['pot:trip'];
  s.entries.push(ex('2026-11-10', 1000, 'CARD', 'food'), ex('2026-11-20', 300, 'card:k', 'food'));
  let r = C.safeToSpend(s, '2026-11-23');
  assert.equal(r.safe, B(8700)); assert.equal(r.card, B(1300)); assert.equal(r.cardBilled, B(1000)); assert.equal(r.cardOpen, B(300));
  s.entries.push(tr('2026-11-23', 300, 'SCB', 'card:k'));
  r = C.safeToSpend(s, '2026-11-23');
  assert.equal(r.safe, B(8700)); assert.equal(r.card, B(1000));
  assert.equal(C.statements(s, '2026-11-23', 'card:k')[0].remaining, 0);
  assert.equal(C.statements(s, '2026-11-23', 'CARD')[0].remaining, B(1000)); // paying card:k does not touch CARD
  assert.ok(!C.validate(s, tr('2026-11-23', 1, 'SCB', 'card:k')).ok); // nothing left to pay on card:k
});
t('opening statement for an added card', () => {
  const s = { ...base(), cards: [{ k: 'card:k', sched: [{ since: '0000-01-01', close: 25, due: 10 }] }], openingStatements: { 'card:k@2026-11-25': B(400), '2026-11-17': B(50) } };
  s.opening['card:k'] = B(400); s.opening.CARD = B(50);
  const st = C.statements(s, '2026-11-23', 'card:k');
  assert.equal(st.length, 1); assert.equal(st[0].total, B(400)); assert.equal(st[0].closed, false);
  assert.equal(C.statements(s, '2026-11-23', 'CARD')[0].total, B(50));
});

// ---- monthly bills: money set aside until you record paying them ----
t('unpaid bills this cycle are set aside from safe to spend', () => {
  const s = { ...base(), bills: [{ id: 'rent', n: 'Rent', amount: B(1200), from: 'SCB', cat: 'rent' }, { id: 'ins', n: 'Ins', amount: B(500), from: 'pot:trip', cat: 'other' }] };
  let r = C.safeToSpend(s, '2026-11-23');
  assert.equal(r.reserved, B(1200)); assert.equal(r.safe, B(8800)); // bill paid from a pocket is not set aside
  s.entries.push(ex('2026-10-20', 1200, 'SCB', 'rent', { bill: 'rent' })); // last cycle: does not count
  s.entries.push(ex('2026-11-01', 1000, 'SCB', 'rent', { bill: 'rent' }));
  r = C.safeToSpend(s, '2026-11-23');
  assert.equal(r.reserved, B(200)); assert.equal(r.safe, B(10000 - 1200 - 1000 - 200)); // 7,600
  s.entries.push(ex('2026-11-02', 300, 'SCB', 'rent', { bill: 'rent' })); // overpaid: never negative
  r = C.safeToSpend(s, '2026-11-23');
  assert.equal(r.reserved, 0); assert.equal(r.safe, B(10000 - 1200 - 1300));
});
t('a bill paid ahead sets nothing aside until it runs out', () => {
  const s = { ...base(), bills: [{ id: 'yt', n: 'YouTube', amount: B(300), from: 'SCB', cat: 'other', paidUntil: '2026-12' }] };
  assert.equal(C.safeToSpend(s, '2026-11-23').reserved, 0);
  s.bills[0].paidUntil = '2026-10';
  assert.equal(C.safeToSpend(s, '2026-11-23').reserved, B(300));
});
t('a bill with an end month stops after it', () => {
  const s = { ...base(), bills: [{ id: 'dca', n: 'Fund', amount: B(1000), from: 'SCB', cat: 'other', until: '2026-10' }] };
  assert.equal(C.safeToSpend(s, '2026-11-23').reserved, 0);
  s.bills[0].until = '2027-10';
  assert.equal(C.safeToSpend(s, '2026-11-23').reserved, B(1000));
});
t('a bill paid as a move (e.g. a monthly fund buy) counts as paid', () => {
  const s = { ...base(), bills: [{ id: 'dca', n: 'Fund', amount: B(1000), from: 'SCB', to: 'DIME', cat: 'other' }] };
  assert.equal(C.safeToSpend(s, '2026-11-23').reserved, B(1000));
  s.entries.push({ id: 900, type: 'transfer', date: '2026-11-01', amount: B(1000), from: 'SCB', to: 'DIME', bill: 'dca' });
  assert.equal(C.safeToSpend(s, '2026-11-23').reserved, 0);
});
t('old payday bill entries count as paid for that bill', () => {
  const s = { ...base(), bills: [{ id: 'b1', n: 'Rent', amount: B(1200), from: 'SCB', cat: 'rent' }] };
  s.entries.push(ex('2026-10-28', 1200, 'person:Mom', 'rent', { tag: 'plan:2026-10-28:mom-bills:0' }));
  assert.equal(C.safeToSpend(s, '2026-11-23').reserved, 0);
});

// ---- changing starting balances later ----
t('card starting balance splits into the closed bill and the open statement', () => {
  const s = { ...base(), cards: [{ k: 'card:k', start: '2026-11-24', sched: [{ since: '0000-01-01', close: 25, due: 10 }] }] };
  C.setCardOpening(s, 'card:k', B(400), B(150));
  assert.deepEqual(s.openingStatements, { 'card:k@2026-10-25': B(400), 'card:k@2026-11-25': B(150) });
  assert.equal(s.opening['card:k'], B(550));
  assert.deepEqual(C.cardOpening(s, 'card:k'), { billed: B(400), unbilled: B(150) });
  // changing it replaces, never adds
  C.setCardOpening(s, 'card:k', 0, B(100));
  assert.deepEqual(s.openingStatements, { 'card:k@2026-11-25': B(100) }); assert.equal(s.opening['card:k'], B(100));
  C.setCardOpening(s, 'card:k', 0, 0);
  assert.deepEqual(s.openingStatements, {}); assert.equal(s.opening['card:k'], undefined);
});
t('the first card keeps its plain date keys', () => {
  const s = { ...base(), openingStatements: { '2026-10-17': B(500), 'card:k@2026-11-25': B(9) }, cards: [{ k: 'CARD', start: '2026-11-01', sched: [{ since: '0000-01-01', close: 17, due: 2 }] }] };
  s.opening.CARD = B(500);
  assert.deepEqual(C.cardOpening(s, 'CARD'), { billed: B(500), unbilled: 0 });
  C.setCardOpening(s, 'CARD', B(600), B(50));
  assert.deepEqual(s.openingStatements, { 'card:k@2026-11-25': B(9), '2026-10-17': B(600), '2026-11-17': B(50) });
  assert.equal(C.safeToSpend(s, '2026-11-23').card, B(650));
});

t('clearing a legacy card start keeps the original start date', () => {
  const s = { ...base(), openingStatements: { '2026-09-17': B(2800) }, cards: [{ k: 'CARD', sched: [{ since: '0000-01-01', close: 17, due: 2 }] }] };
  s.opening.CARD = B(2800);
  assert.deepEqual(C.cardOpening(s, 'CARD'), { billed: B(2800), unbilled: 0 });
  C.setCardOpening(s, 'CARD', 0, B(50));
  assert.deepEqual(s.openingStatements, { '2026-10-17': B(50) }); // still the statement open on 18 Sep
});

t('pocket goals: AIA 29,820 in 12 months', () => {
  const p = { goal: B(29820), by: '2027-11' };
  const a = C.potPlan(p, 0, '2026-12-28');
  assert.equal(a.n, 12); assert.equal(a.need, B(2485)); assert.equal(a.amount, B(2485)); assert.equal(a.status, 'ontime');
  const b = C.potPlan({ ...p, monthly: B(2500) }, 0, '2026-12-28');
  assert.equal(b.amount, B(2500)); assert.equal(b.finish, '2027-11'); assert.equal(b.status, 'ontime');
  // the last month only tops up to the goal
  assert.equal(C.potPlan({ ...p, monthly: B(2500) }, B(28000), '2027-11-28').amount, B(1820));
  assert.equal(C.potPlan({ ...p, monthly: B(2500) }, B(29820), '2027-11-28').status, 'done');
  assert.equal(C.potPlan({ ...p, monthly: B(2500) }, B(29820), '2027-11-28').amount, 0);
});
t('pocket goals: 40,000 at 2,000 a month finishes in 20 months', () => {
  const a = C.potPlan({ goal: B(40000), monthly: B(2000) }, 0, '2026-12-28');
  assert.equal(a.finish, '2028-07'); assert.equal(a.status, 'open'); assert.equal(a.amount, B(2000));
});
t('pocket goals: too little per month is late, by how many months', () => {
  const a = C.potPlan({ goal: B(40000), by: '2028-07', monthly: B(1500) }, 0, '2026-12-28');
  assert.equal(a.status, 'late'); assert.equal(a.need, B(2000)); assert.equal(a.finish, '2029-02'); assert.equal(a.late, 7);
});
t('pocket goals: money already in the pocket counts', () => {
  const a = C.potPlan({ goal: B(50000), by: '2028-07' }, B(10000), '2026-12-28');
  assert.equal(a.left, B(40000)); assert.equal(a.need, B(2000));
});
t('pocket goals: a yearly goal rolls to next year once its month passes', () => {
  const a = C.potPlan({ goal: B(29820), by: '2026-06', repeat: true }, 0, '2026-12-28');
  assert.equal(a.by, '2027-06'); assert.equal(a.n, 7);
  const b = C.potPlan({ goal: B(29820), by: '2026-06' }, 0, '2026-12-28');
  assert.equal(b.n, 1); assert.equal(b.need, B(29820)); // a one-off goal that is overdue asks for the rest now
});
t('pocket goals: no goal means a plain monthly amount, old fixed still works', () => {
  assert.equal(C.potPlan({ monthly: B(500) }, 0, '2026-12-28').amount, B(500));
  assert.equal(C.potPlan({ fixed: B(700) }, 0, '2026-12-28').amount, B(700));
  assert.equal(C.potPlan({}, 0, '2026-12-28').status, 'none');
});

t('payday day: default 28 unchanged, 30 and 31 clamp in short months', () => {
  assert.deepEqual(C.cycleOf('2026-11-23', []), { start: '2026-10-28', end: '2026-11-27' });
  const d30 = [{ since: '0000-01-01', day: 30 }], d31 = [{ since: '0000-01-01', day: 31 }];
  assert.deepEqual(C.cycleOf('2027-02-15', d30), { start: '2027-01-30', end: '2027-02-27' });
  assert.deepEqual(C.cycleOf('2027-02-28', d30), { start: '2027-02-28', end: '2027-03-29' });
  assert.deepEqual(C.cycleOf('2028-02-29', d31), { start: '2028-02-29', end: '2028-03-30' });
  assert.deepEqual(C.cycleOf('2027-04-30', d31), { start: '2027-04-30', end: '2027-05-30' });
});
t('payday change 28 -> 24: open cycle kept, one shorter cycle, then the 24th', () => {
  const s = { payday: [] };
  assert.equal(C.changePayday(s, '2026-11-24', 24), '2026-12-24');
  assert.deepEqual(C.cycleOf('2026-11-24', s.payday), { start: '2026-10-28', end: '2026-11-27' }); // open cycle untouched
  assert.deepEqual(C.cycleOf('2026-12-01', s.payday), { start: '2026-11-28', end: '2026-12-23' }); // one shorter cycle
  assert.deepEqual(C.cycleOf('2026-12-24', s.payday), { start: '2026-12-24', end: '2027-01-23' });
  assert.deepEqual(C.cycleOf('2027-01-24', s.payday), { start: '2027-01-24', end: '2027-02-23' });
});
t('payday change 28 -> 30: the in-between cycle is longer, never 2 days', () => {
  const s = { payday: [] };
  assert.equal(C.changePayday(s, '2026-12-05', 30), '2027-01-30');
  assert.deepEqual(C.cycleOf('2027-01-10', s.payday), { start: '2026-12-28', end: '2027-01-29' });
  assert.deepEqual(C.cycleOf('2027-01-28', s.payday), { start: '2026-12-28', end: '2027-01-29' }); // 28 Jan is not a 2-day cycle
  assert.deepEqual(C.cycleOf('2027-02-27', s.payday), { start: '2027-01-30', end: '2027-02-27' });
  assert.deepEqual(C.cycleOf('2027-02-28', s.payday), { start: '2027-02-28', end: '2027-03-29' });
});
t('payday: changing again replaces a pending change; going back cancels it', () => {
  const s = { payday: [] };
  C.changePayday(s, '2026-11-24', 24); C.changePayday(s, '2026-11-24', 25);
  assert.deepEqual(s.payday, [{ since: '0000-01-01', day: 28 }, { since: '2026-12-25', day: 25 }]);
  assert.equal(C.changePayday(s, '2026-11-24', 28), null);
  assert.deepEqual(s.payday, [{ since: '0000-01-01', day: 28 }]);
  assert.deepEqual(C.cycleOf('2027-01-25', s.payday), { start: '2026-12-28', end: '2027-01-27' });
});
t('payday change: every day belongs to exactly one cycle, none skipped', () => {
  for (const day of [5, 24, 25, 30, 31, 1]) { const s = { payday: [] }; C.changePayday(s, '2026-11-24', day);
  let d = '2026-10-28', prevEnd = '2026-10-27';
  while (d < '2027-06-01') { const c = C.cycleOf(d, s.payday); assert.equal(c.start, C.addDays(prevEnd, 1)); assert.ok(c.end >= c.start); prevEnd = c.end; d = C.addDays(c.end, 1); assert.ok(C.daysBetween(c.start, c.end) >= 13, `${day}: ${c.start}-${c.end}`); } }
});
t('payday stretch: endOn extends the current cycle, new rule starts the day after', () => {
  const s = { payday: [{ since: '0000-01-01', day: 25 }] };
  assert.equal(C.changePayday(s, '2026-11-25', 29, { endOn: '2026-11-28' }), '2026-11-29');
  assert.deepEqual(C.cycleOf('2026-11-26', s.payday), { start: '2026-11-25', end: '2026-11-28' });
  const c = C.cycleOf('2026-11-29', s.payday);
  assert.equal(c.start, '2026-11-29'); assert.equal(c.end, '2026-12-28');
});
t('payday shorten: endOn cuts the current cycle', () => {
  const s = { payday: [{ since: '0000-01-01', day: 25 }] };
  assert.equal(C.changePayday(s, '2026-11-05', 11, { endOn: '2026-11-10' }), '2026-11-11');
  assert.equal(C.cycleOf('2026-11-08', s.payday).end, '2026-11-10');
  assert.equal(C.cycleOf('2026-11-11', s.payday).start, '2026-11-11');
});
t('payday: endOn before today throws', () => {
  const s = { payday: [{ since: '0000-01-01', day: 25 }] };
  assert.throws(() => C.changePayday(s, '2026-11-25', 29, { endOn: '2026-11-24' }), Error);
});
t('payday shorten does not merge the previous cycle', () => {
  const s = { payday: [{ since: '0000-01-01', day: 25 }] };
  C.changePayday(s, '2026-10-30', 1, { endOn: '2026-10-31' });
  assert.deepEqual(C.cycleOf('2026-10-30', s.payday), { start: '2026-10-25', end: '2026-10-31' });
  assert.equal(C.cycleOf('2026-10-10', s.payday).end, '2026-10-24');
  assert.deepEqual(C.cycleOf('2026-11-05', s.payday), { start: '2026-11-01', end: '2026-11-30' });
});
t('payday endOn: no overlap when the new day is not endOn+1', () => {
  const s = { payday: [{ since: '0000-01-01', day: 25 }] };
  C.changePayday(s, '2026-11-26', 3, { endOn: '2026-11-28' });
  const c = C.cycleOf('2026-11-30', s.payday);
  assert.equal(c.start, '2026-11-29'); assert.equal(c.end, '2026-12-02');
  assert.equal(C.cycleOf('2026-12-03', s.payday).start, '2026-12-03');
});
t('payday endOn with startFrom: the ended cycle starts where the user says', () => {
  const s = { payday: [{ since: '0000-01-01', day: 24 }] };
  C.changePayday(s, '2026-11-25', 29, { endOn: '2026-11-28', startFrom: '2026-10-25' });
  assert.deepEqual(C.cycleOf('2026-11-01', s.payday), { start: '2026-10-25', end: '2026-11-28' });
  assert.deepEqual(C.cycleOf('2026-11-29', s.payday), { start: '2026-11-29', end: '2026-12-28' });
  assert.throws(() => C.changePayday({ payday: [] }, '2026-11-25', 29, { endOn: '2026-11-28', startFrom: '2026-11-26' }), Error);
});
t('payday: safe to spend follows the schedule', () => {
  const s = { ...base(), payday: [{ since: '0000-01-01', day: 24 }] };
  const r = C.safeToSpend(s, '2026-11-24');
  assert.deepEqual(r.cycle, { start: '2026-11-24', end: '2026-12-23' }); assert.equal(r.daysLeft, 30);
});

t('a card purchase dated after today is not owed yet', () => {
  const s = { ...base(), cards: [{ k: 'CARD', start: '2026-11-01', sched: [{ since: '0000-01-01', close: 17, due: 2 }] }] };
  s.entries.push(ex('2026-12-25', 1000, 'CARD', 'food'));
  assert.deepEqual(C.statements(s, '2026-11-23', 'CARD'), []);
  assert.equal(C.statements(s, '2026-12-26', 'CARD')[0].remaining, B(1000));
});
t('paid outside the app: bill paid, loan counted once, no money moves, survives a payday change', () => {
  const s = { ...base(), bills: [{ id: 'b', n: 'Car', cat: 'car', amount: B(5000), from: 'SCB', loan: { total: B(50000), paidBefore: B(10000) } }],
    cards: [{ k: 'CARD', start: '2026-11-01', sched: [{ since: '0000-01-01', close: 17, due: 2 }] }] };
  const b0 = C.balances(s);
  s.entries.push({ id: 1, type: 'expense', date: '2026-11-23', amount: B(5000), from: 'SCB', cat: 'car', bill: 'b', off: true });
  assert.deepEqual({ ...C.balances(s) }, { ...b0 });
  assert.equal(C.billStatus(s, '2026-11-23')[0].left, 0);
  const L = C.loanStatus(s, s.bills[0], '2026-11-23'); assert.equal(L.paid, B(15000)); assert.equal(L.nPaid, 3);
  s.payday = [{ since: '0000-01-01', day: 20 }];
  assert.equal(C.billStatus(s, '2026-11-23')[0].left, 0); // the entry's own date still falls in the current cycle
  assert.equal(C.loanStatus(s, s.bills[0], '2026-11-23').paid, B(15000));
  // a card bill paid outside the app is not a card purchase
  s.entries.push({ id: 2, type: 'expense', date: '2026-11-23', amount: B(70), from: 'CARD', cat: 'yt', off: true });
  assert.deepEqual(C.statements(s, '2026-11-23', 'CARD'), []);
});
t('a back-dated loan payment in this cycle moves the end month like a real one', () => {
  const s = { ...base(), startDate: '2026-11-23', bills: [{ id: 'b', n: 'Car', cat: 'car', amount: B(5000), from: 'SCB', loan: { total: B(50000), paidBefore: B(15000) } }] };
  const real = { ...s, entries: [{ id: 1, type: 'expense', date: '2026-11-20', amount: B(5000), from: 'SCB', cat: 'car', bill: 'b' }], bills: [{ ...s.bills[0], loan: { total: B(50000), paidBefore: B(10000) } }] };
  const pre = { ...s, entries: [{ id: 1, type: 'expense', date: '2026-11-20', amount: B(5000), from: 'SCB', cat: 'car', bill: 'b', pre: true }] };
  assert.equal(C.loanStatus(pre, pre.bills[0], '2026-11-23').endYm, C.loanStatus(real, real.bills[0], '2026-11-23').endYm);
});
t('back-dated entries: balances today stay exactly as entered', () => {
  const s = { ...base(), startDate: '2026-11-24', today: '2026-11-24', bills: [{ id: 'b0', n: 'Rent', cat: 'rent', amount: B(5000), from: 'SCB' }],
    cards: [{ k: 'CARD', start: '2026-11-24', sched: [{ since: '0000-01-01', close: 17, due: 2 }] }], openingStatements: { '2026-11-17': B(500), '2026-12-17': B(300) } };
  s.opening = { SCB: B(1000), KPLUS: B(500), CARD: B(800) };
  const b0 = C.balances(s), safe0 = C.safeToSpend(s, '2026-11-24');
  assert.equal(safe0.reserved, B(5000));
  s.entries.push({ id: 1, type: 'expense', date: '2026-11-01', amount: B(5000), from: 'SCB', cat: 'rent', bill: 'b0', pre: true });
  s.entries.push({ id: 2, type: 'expense', date: '2026-11-20', amount: B(120), from: 'CARD', cat: 'food', pre: true });
  s.entries.push({ id: 3, type: 'income', date: '2026-10-28', amount: B(30000), to: 'KPLUS', cat: 'salary', pre: true });
  s.entries.push({ id: 4, type: 'transfer', date: '2026-10-28', amount: B(20000), from: 'KPLUS', to: 'SCB', pre: true });
  s.entries.push({ id: 5, type: 'transfer', date: '2026-11-02', amount: B(900), from: 'SCB', to: 'CARD', pre: true });
  assert.deepEqual({ ...C.balances(s) }, { ...b0 });
  // the card still shows exactly the two amounts typed at setup
  const st = C.statements(s, '2026-11-24', 'CARD');
  assert.deepEqual(st.map(x => [x.close, x.remaining]), [['2026-11-17', B(500)], ['2026-12-17', B(300)]]);
  // the rent bill is paid for this cycle, so Safe to spend goes up by the reserve and nothing else
  const safe1 = C.safeToSpend(s, '2026-11-24');
  assert.equal(safe1.reserved, 0); assert.equal(safe1.safe, safe0.safe + B(5000));
  // the month's spending includes them
  assert.equal(C.spending(s, '2026-10-28', '2026-11-27').mine, B(5120));
  assert.equal(C.spending(s, '2026-10-28', '2026-11-27').income, B(30000));
  // category budgets count them too, so a first cycle started mid-way shows what is really left
  assert.equal(C.cycleStatus(s, '2026-11-24').cats.find(c => c.id === 'food').spent, B(120));
  // no negative-balance warning for a back-dated entry
  assert.deepEqual(C.validate(s, { type: 'expense', date: '2026-11-03', amount: B(9000), from: 'SCB', cat: 'food', pre: true }).warnings, []);
});
t('back-dated entries: a friend share still counts as money owed', () => {
  const s = { ...base(), startDate: '2026-11-24', today: '2026-11-24' }; s.opening = { SCB: B(1000) };
  s.entries.push({ id: 1, type: 'expense', date: '2026-11-10', amount: B(600), from: 'SCB', cat: 'food', shares: [{ p: 'Ben', amount: B(300) }], pre: true });
  const b = C.balances(s); assert.equal(b.SCB, B(1000)); assert.equal(b['person:Ben'], B(300));
  assert.equal(C.spending(s, '2026-10-28', '2026-11-27').mine, B(300));
  // Ben pays back after the start: that money is new, so it lands in SCB
  s.entries.push({ id: 2, type: 'transfer', date: '2026-11-25', amount: B(300), from: 'person:Ben', to: 'SCB' });
  const b2 = C.balances(s); assert.equal(b2.SCB, B(1300)); assert.equal(b2['person:Ben'], 0);
});
t('back-dated entries: only up to the start day, and normal entries still move money', () => {
  const s = { ...base(), startDate: '2026-11-24', today: '2026-11-26' }; s.opening = { SCB: B(1000) };
  assert.equal(C.validate(s, { type: 'expense', date: '2026-11-25', amount: B(10), from: 'SCB', cat: 'food', pre: true }).ok, false);
  assert.equal(C.validate(s, { type: 'expense', date: '2026-11-24', amount: B(10), from: 'SCB', cat: 'food', pre: true }).ok, true);
  s.entries.push({ id: 1, type: 'expense', date: '2026-11-25', amount: B(100), from: 'SCB', cat: 'food' });
  assert.equal(C.balances(s).SCB, B(900));
});
// ---- per-cycle plan ----
const planState = () => ({ ...base(), salary: B(30000),
  cats: [{ id: 'food', en: 'Food', th: 'x', b: B(10000) }, { id: 'fun', en: 'Fun', th: 'x', b: B(9000) }, { id: 'old', en: 'Old', th: 'x', b: B(500), arch: true }],
  pots: [{ id: 'trip', n: 'Trip', monthly: B(3000) }, { id: 'rent', n: 'Rent', monthly: B(1200) }, { id: 'cashflow' }],
  bills: [{ id: 'b1', n: 'Mom', amount: B(5000), from: 'SCB' }, { id: 'b2', n: 'Net', amount: B(1800), from: 'SCB' }, { id: 'b3', n: 'Paid from pot', amount: B(700), from: 'pot:rent' }],
  entries: [inc('2026-10-28', 30000, 'SCB', 'salary')] });
t('planFor uses defaults then overrides', () => {
  const s = planState();
  let p = C.planFor(s, '2026-10-28');
  assert.equal(p.salary, B(30000)); assert.deepEqual(p.cats, { food: B(10000), fun: B(9000) });
  assert.deepEqual(p.pots, { trip: B(3000), rent: B(1200) }); assert.equal(p.bills, B(6800));
  s.cyclePlans = { '2026-10-28': { salary: B(32000), cats: { food: B(12000) } } };
  p = C.planFor(s, '2026-10-28');
  assert.equal(p.salary, B(32000)); assert.deepEqual(p.cats, { food: B(12000), fun: B(9000) });
  p = C.planFor(s, '2026-11-28'); assert.equal(p.salary, B(30000)); assert.equal(p.cats.food, B(10000));
});
t('leftToAssign is 0 when everything is split', () => {
  const s = planState(); s.pots = [{ id: 'trip', monthly: B(3000) }, { id: 'rent', monthly: B(1200) }]; // 4,200
  assert.equal(C.leftToAssign(s, '2026-10-28'), 0); // 30,000 - 4,200 - 6,800 - 19,000
});
t('side income shows as unassigned', () => {
  const s = planState(); s.pots = [{ id: 'trip', monthly: B(3000) }, { id: 'rent', monthly: B(1200) }];
  s.entries.push(inc('2026-11-05', 1500, 'SCB', 'side'));
  s.entries.push({ ...inc('2026-10-20', 999, 'SCB', 'side'), pre: true });
  s.entries.push(inc('2026-11-28', 777, 'SCB', 'side'));
  assert.equal(C.extraIncome(s, { start: '2026-10-28', end: '2026-11-27' }), B(1500));
  assert.equal(C.leftToAssign(s, '2026-10-28'), B(1500));
});

// ---- cycle status ----
const csState = () => { const s = planState(); s.pots = [{ id: 'trip', monthly: B(3000) }, { id: 'rent', monthly: B(1200) }, { id: 'cashflow' }]; return s; };
t('category over shows negative left', () => {
  const s = csState(); s.cats[0].b = B(2000); s.entries.push(ex('2026-11-05', 4000, 'SCB', 'food'));
  const st = C.cycleStatus(s, '2026-11-10'), f = st.cats.find(c => c.id === 'food');
  assert.equal(f.budget, B(2000)); assert.equal(f.spent, B(4000)); assert.equal(f.left, -B(2000)); assert.equal(f.over, true);
  assert.equal(st.cats.find(c => c.id === 'fun').over, false);
  assert.ok(!st.cats.some(c => c.id === 'old'));
  assert.deepEqual(st.cycle, { start: '2026-10-28', end: '2026-11-27' });
  // left = 30000 + 0 - 4200 - 6800 - 4000
  assert.equal(st.left, B(15000));
});
t('bill payments are not counted twice in left', () => {
  const s = csState(); s.entries.push(ex('2026-11-02', 5000, 'SCB', 'food', { bill: 'b1' }));
  const st = C.cycleStatus(s, '2026-11-10');
  assert.equal(st.cats.find(c => c.id === 'food').spent, 0); assert.equal(st.left, B(19000));
});
t('legacy mom-bills payments are not counted in category spending', () => {
  const s = csState(); s.entries.push(ex('2026-11-02', 5000, 'SCB', 'food', { tag: 'plan:2026-10-28:mom-bills' }));
  assert.equal(C.cycleStatus(s, '2026-11-10').cats.find(c => c.id === 'food').spent, 0);
});
t('budget 0 with spending is over', () => {
  const s = csState(); s.entries.push(ex('2026-11-05', 300, 'SCB', 'taxi'));
  const x = C.cycleStatus(s, '2026-11-10').cats.find(c => c.id === 'taxi');
  assert.equal(x.budget, 0); assert.equal(x.spent, B(300)); assert.equal(x.left, -B(300)); assert.equal(x.over, true);
});
t('card swipe counts on swipe date, not on card payment', () => {
  const s = csState();
  s.entries.push(ex('2026-11-20', 1000, 'CARD', 'food'), tr('2026-12-05', 1000, 'SCB', 'CARD'));
  assert.equal(C.cycleStatus(s, '2026-11-25').cats.find(c => c.id === 'food').spent, B(1000));
  const dec = C.cycleStatus(s, '2026-12-10');
  assert.equal(dec.cats.find(c => c.id === 'food').spent, 0);
  assert.equal(dec.left, B(30000 - 4200 - 6800)); // salary row is not in entries for this cycle; plan salary counts
});
t('drewCashflow sums cover transfers', () => {
  const s = csState(); s.opening['pot:cashflow'] = B(5000);
  s.entries.push(tr('2026-11-03', 700, 'pot:cashflow', 'SCB'), tr('2026-11-08', 300, 'pot:cashflow', 'SCB'), tr('2026-11-20', 900, 'pot:cashflow', 'SCB'), tr('2026-10-20', 111, 'pot:cashflow', 'SCB'));
  const st = C.cycleStatus(s, '2026-11-10');
  assert.equal(st.drewCashflow, B(1000)); assert.equal(st.cashflow, B(3889)); assert.equal(st.belowFloor, false);
});
t('belowFloor when cashflow 1,500 and floor 2,000', () => {
  const s = csState(); s.opening['pot:cashflow'] = B(1500); s.cfFloor = B(2000);
  assert.equal(C.cycleStatus(s, '2026-11-10').belowFloor, true);
  s.cfFloor = 0; assert.equal(C.cycleStatus(s, '2026-11-10').belowFloor, false);
  s.cfFloor = B(1500); assert.equal(C.cycleStatus(s, '2026-11-10').belowFloor, false);
});
t('overStreak counts 3 cycles', () => {
  const s = csState();
  s.entries.push(ex('2026-10-05', 11000, 'SCB', 'food'), ex('2026-09-05', 12000, 'SCB', 'food'), ex('2026-08-05', 10001, 'SCB', 'food'), ex('2026-07-05', 9000, 'SCB', 'food'), ex('2026-06-05', 15000, 'SCB', 'food'));
  const st = C.cycleStatus(s, '2026-11-10');
  assert.deepEqual(st.overStreak, { food: 3 });
  // an over current cycle does not count until it has ended
  s.entries.push(ex('2026-11-05', 20000, 'SCB', 'food'));
  assert.deepEqual(C.cycleStatus(s, '2026-11-10').overStreak, { food: 3 });
  assert.deepEqual(C.cycleStatus(s, '2026-11-30').overStreak, { food: 4 });
});

t('sweep subtracts everything owed on cards', () => {
  const s = csState(); s.spendTo = 'SCB'; s.cards = [{ k: 'card:k', n: 'K', from: 'SCB' }, { k: 'card:o', n: 'O', from: 'KBank' }];
  s.entries.push(ex('2026-11-05', 1000, 'card:k', 'food'), ex('2026-11-06', 700, 'card:o', 'food'), ex('2026-11-07', 200, 'CARD', 'fun'));
  const w = C.sweep(s, '2026-11-10');
  assert.equal(w.from, 'SCB'); assert.equal(w.amount, B(40000 - 1000 - 200 - 6800)); // minus the unpaid SCB bills
  assert.equal(w.fromCats, B(10000 - 1700 + 9000 - 200)); assert.equal(w.gap, w.amount - w.fromCats);
});
t('sweep gap shows unlogged money', () => {
  const s = csState(); s.spendTo = 'SCB';
  const w = C.sweep(s, '2026-11-10');
  assert.equal(w.amount, B(40000 - 6800)); assert.equal(w.fromCats, B(19000)); assert.equal(w.gap, B(33200 - 19000));
  s.entries.push(ex('2026-11-05', 12000, 'SCB', 'food')); // food over by 2000: its left counts as 0
  const o = C.sweep(s, '2026-11-10');
  assert.equal(o.fromCats, B(9000)); assert.equal(o.gap, B(40000 - 6800 - 12000 - 9000));
});
t('sweep never negative', () => {
  const s = csState(); s.spendTo = 'SCB'; s.cards = [{ k: 'card:k', n: 'K', from: 'SCB' }];
  s.entries.push(ex('2026-11-05', 90000, 'card:k', 'food'));
  const w = C.sweep(s, '2026-11-10');
  assert.equal(w.amount, 0); assert.ok(w.fromCats >= 0);
});

t('sweep leaves unpaid bill money', () => {
  const s = csState(); s.spendTo = 'SCB';
  assert.equal(C.sweep(s, '2026-11-10').amount, B(40000 - 6800)); // b1 5000 + b2 1800 from SCB; the pot bill is not counted
  s.entries.push(ex('2026-11-02', 5000, 'SCB', 'rent', { bill: 'b1' })); // paid: its money is gone from SCB and no longer reserved
  assert.equal(C.sweep(s, '2026-11-10').amount, B(40000 - 5000 - 1800));
});
t('sweep leaves early salary', () => {
  const s = csState(); s.spendTo = 'SCB'; s.bills = []; s.payday = [{ since: '0000-01-01', day: 29 }];
  assert.equal(C.cycleOf('2026-12-28', s.payday).end, '2026-12-28');
  const before = C.sweep(s, '2026-12-28').amount;
  s.entries.push(inc('2026-12-28', 30000, 'SCB'));
  assert.equal(C.sweep(s, '2026-12-28').amount, before); // next cycle's salary is not free money
  s.entries.push(inc('2026-12-10', 500, 'SCB', 'other')); // other income still counts
  assert.equal(C.sweep(s, '2026-12-28').amount, before + B(500));
});
t('planFor leaves the cashflow pot out', () => {
  const s = { ...base(), pots: [{ id: 'cashflow', fixed: B(1000) }, { id: 'a', monthly: B(500) }], cats: [], bills: [] };
  assert.deepEqual(C.planFor(s, '2026-11-28').pots, { a: B(500) });
});
t('planFor pockets match the transfer checklist (fixed and goal pockets)', () => {
  const s = { ...base(), pots: [{ id: 'a', fixed: B(2000) }, { id: 'g', goal: B(12000), by: '2027-04' }], cats: [], bills: [] };
  assert.deepEqual(C.planFor(s, '2026-11-28').pots, { a: B(2000), g: B(2000) }); // 12,000 over Nov..Apr
});
// ---- schema 3 migration invariant: adding the new fields changes no number ----
function ownerState() {
  return {
    today: '2026-11-25', schema: 2, payday: [{ since: '0000-01-01', day: 24 }],
    opening: { SCB: B(20000), 'pot:cashflow': B(2514.77), 'pot:emerg': B(5000) },
    pots: [{ id: 'cashflow' }, { id: 'emerg' }], cats: [{ id: 'food', b: B(5000) }, { id: 'rent', b: B(6000) }],
    cards: [{ k: 'CARD', n: '', from: 'SCB', sched: [{ since: '0000-01-01', close: 17, due: 2 }] }],
    bills: [{ id: 'b0', n: '', cat: 'rent', amount: B(6000), from: 'SCB' }], accounts: [{ k: 'SCB', n: 'SCB' }], salaryTo: 'SCB', spendTo: 'SCB',
    entries: [
      inc('2026-10-25', 30000, 'SCB'),
      ex('2026-10-28', 250, 'SCB', 'food'),
      ex('2026-11-03', 900, 'CARD', 'food'), // card swipe, not yet paid
      ex('2026-11-05', 6000, 'SCB', 'rent', { bill: 'b0' }), // bill payment
      tr('2026-11-10', 3000, 'SCB', 'pot:emerg'),
      ex('2026-11-18', 400, 'SCB', 'food'),
      ex('2026-11-25', 120, 'SCB', 'food'),
    ],
  };
}
t('schema 3 fields leave safeToSpend and balances unchanged', () => {
  const a = ownerState(), b = ownerState();
  b.schema = 3; b.cyclePlans = {}; b.cfFloor = 0; b.coverLater = null; b.sweptZero = [];
  assert.deepEqual(C.safeToSpend(b, '2026-11-25'), C.safeToSpend(a, '2026-11-25'));
  assert.deepEqual(C.balances(b), C.balances(a));
});
t('choosing end 28 Nov keeps 25 Oct..25 Nov entries in one cycle', () => {
  const s = ownerState();
  C.changePayday(s, '2026-11-25', 29, { endOn: '2026-11-28', startFrom: '2026-10-25' });
  for (const e of s.entries) { const c = C.cycleOf(e.date, s.payday); assert.equal(c.start, '2026-10-25', e.date); assert.equal(c.end, '2026-11-28', e.date); }
});
// ---- loans on bills ----
const loanState = (loan, pay = []) => ({ ...base(), bills: [{ id: 'car', n: 'Car', amount: B(7800), from: 'SCB', ...(loan ? { loan } : {}) }], entries: pay.map(d => ex(d, 7800, 'SCB', 'car', { bill: 'car' })) });
t('loanStatus counts paidBefore and payments', () => {
  const s = loanState({ total: B(374400), paidBefore: B(140400) }, ['2026-11-05']);
  const r = C.loanStatus(s, s.bills[0], '2026-11-23');
  assert.equal(r.paid, B(148200)); assert.equal(r.left, B(226200)); assert.equal(r.perPay, B(7800));
  assert.equal(r.nPaid, 19); assert.equal(r.nTotal, 48); assert.equal(r.nLeft, 29);
  assert.equal(r.endYm, '2029-03'); // 29 payments, first in the next cycle (starts 28 Nov 2026)
});
t('loanStatus ignores pre-app entries and later dates', () => {
  const s = loanState({ total: B(78000), paidBefore: 0 }, ['2026-11-05']);
  s.entries.push(ex('2026-11-03', 7800, 'SCB', 'car', { bill: 'car', pre: true }), ex('2026-11-30', 7800, 'SCB', 'car', { bill: 'car' }));
  assert.equal(C.loanStatus(s, s.bills[0], '2026-11-23').paid, B(7800));
});
t('loanStatus left never negative', () => {
  const s = loanState({ total: B(10000), paidBefore: B(9000) }, ['2026-11-05']);
  const r = C.loanStatus(s, s.bills[0], '2026-11-23');
  assert.equal(r.left, 0); assert.equal(r.nLeft, 0); assert.equal(r.endYm, null);
});
t('loanStatus first payment is this cycle when none is made yet', () => {
  const s = loanState({ total: B(15600), paidBefore: 0 });
  assert.equal(C.loanStatus(s, s.bills[0], '2026-11-23').endYm, '2026-12'); // 2 left: the cycle ending 27 Nov, then the next
});
t('bill without loan → null', () => {
  const s = loanState(null);
  assert.equal(C.loanStatus(s, s.bills[0], '2026-11-23'), null);
});
// ---- salary checklist reads entries made with + ----
t('salary checklist sees salary, K+ to SCB and pocket moves recorded any way', () => {
  const s = { ...base(), payday: [{ day: 28 }], entries: [
    inc('2026-11-27', 33000, 'KPLUS'), tr('2026-11-28', 30000, 'KPLUS', 'SCB'), tr('2026-11-29', 3000, 'KPLUS', 'SCB'),
    tr('2026-11-29', 2500, 'SCB', 'pot:trip'), tr('2026-11-30', 100, 'SCB', 'pot:trip', { xtra: true }),
    tr('2026-12-27', 500, 'SCB', 'pot:cash', { tag: 'sweep:2026-11-28' }), tr('2026-11-20', 999, 'KPLUS', 'SCB'), tr('2026-12-28', 1, 'KPLUS', 'SCB'),
    tr('2026-11-29', 50, 'pot:cash', 'pot:trip')] };
  const r = C.salaryProgress(s, { pay: '2026-11-28', IN: 'KPLUS', OUT: 'SCB', pots: ['trip', 'cash'] });
  assert.equal(r.salary.length, 1);
  assert.equal(r.move.reduce((a, e) => a + e.amount, 0), B(33000));
  assert.equal(r.pots.trip.length, 1); assert.equal(r.pots.cash.length, 0);
  s.entries.push(tr('2026-11-29', 700, 'KPLUS', 'SCB', { bill: 'x' }), tr('2026-11-29', 40, 'DIME', 'pot:trip'));
  const r2 = C.salaryProgress(s, { pay: '2026-11-28', IN: 'KPLUS', OUT: 'SCB', pots: ['trip'] });
  assert.equal(r2.move.length, 2); assert.equal(r2.pots.trip.length, 1);
});
t('salary checklist with one account has no move line matches', () => {
  const s = { ...base(), entries: [tr('2026-11-29', 10, 'SCB', 'SCB')] };
  assert.equal(C.salaryProgress(s, { pay: '2026-11-28', IN: 'SCB', OUT: 'SCB' }).move.length, 0);
});
// ---- card spends paid by a pocket ----
t('a card spend paid by a pocket is owed back, kept out of budgets and Safe to spend', () => {
  const s = { ...base(), payday: [{ day: 28 }], cards: [{ k: 'CARD', from: 'SCB' }], cats: [{ id: 'ins', b: 0 }], entries: [] };
  const before = C.safeToSpend(s, '2026-11-23').safe;
  s.entries.push(ex('2026-11-20', 3000, 'CARD', 'ins', { potPay: 'trip' }));
  assert.deepEqual(C.potBack(s, '2026-11-23'), { trip: B(3000) });
  assert.equal(C.safeToSpend(s, '2026-11-23').safe, before);
  assert.equal(C.cycleStatus(s, '2026-11-23').overview.spend, 0);
  s.entries.push(tr('2026-11-22', 1000, 'pot:trip', 'SCB', { back: true }));
  assert.deepEqual(C.potBack(s, '2026-11-23'), { trip: B(2000) });
  s.entries.push(tr('2026-11-22', 5000, 'pot:trip', 'SCB', { back: true }));
  assert.deepEqual(C.potBack(s, '2026-11-23'), {});
});
t('cycle overview: received vs spent vs saved', () => {
  const s = { ...base(), payday: [{ day: 28 }], salary: B(33000), cats: [{ id: 'food', b: B(4000) }], pots: [{ id: 'trip', monthly: B(2000) }, { id: 'cashflow' }], opening: { SCB: B(1000), 'pot:cashflow': B(5000) }, entries: [
    ex('2026-11-01', 4500, 'SCB', 'food'), inc('2026-11-02', 600, 'SCB', 'other-in'), tr('2026-11-03', 700, 'pot:cashflow', 'SCB')] };
  const o = C.cycleStatus(s, '2026-11-23').overview;
  assert.equal(o.inTotal, B(33000 + 600 + 700)); assert.equal(o.spend, B(4500)); assert.equal(o.pots, B(2000));
  assert.equal(o.left, B(33000 + 600 + 700 - 4500 - 2000));
});
t('paying Cash flow back for a card spend is not a pull', () => {
  const s = { ...base(), payday: [{ day: 28 }], cards: [{ k: 'CARD', from: 'SCB' }], pots: [{ id: 'cashflow' }], opening: { SCB: B(1000), 'pot:cashflow': B(5000) }, entries: [
    ex('2026-11-01', 300, 'CARD', 'other', { potPay: 'cashflow' }), tr('2026-11-02', 300, 'pot:cashflow', 'SCB', { back: true })] };
  assert.equal(C.cycleStatus(s, '2026-11-23').overview.drew, 0);
});
t('buying a stock inside an investment account moves no money', () => {
  const s = { ...base(), accounts: [{ k: 'DIME', n: 'DIME', inv: true }], opening: { SCB: B(10000) }, entries: [tr('2026-11-01', 5000, 'SCB', 'DIME')] };
  const bal0 = C.balances(s);
  const buy = { id: 999, type: 'buy', date: '2026-11-10', amount: B(2000), acct: 'DIME', name: 'Apple' };
  assert.ok(C.validate(s, buy).ok);
  s.entries.push(buy, { id: 998, type: 'buy', date: '2026-11-11', amount: B(1500), acct: 'DIME', name: ' apple ' });
  assert.deepEqual(C.balances(s), bal0);
  const h = C.holdings(s, 'DIME'); assert.equal(h.cash, B(1500)); assert.equal(h.by.Apple, B(3500));
  assert.equal(C.validate(s, { type: 'buy', date: '2026-11-12', amount: B(2000), acct: 'DIME', name: 'X' }).warnings.length, 1);
  assert.equal(C.validate(s, { type: 'buy', date: '2026-11-12', amount: B(1), acct: 'SCB', name: 'X' }).ok, false);
  assert.equal(C.invested(s, '2026-10-28', '2026-11-27').total, B(5000));
});
t('overview: investing is its own line, still subtracted', () => {
  const s = { ...base(), payday: [{ day: 28 }], salary: B(33000), accounts: [{ k: 'FUND', n: 'Fund', inv: true }, { k: 'DIME', n: 'DIME', inv: true }], bills: [{ id: 'sp', amount: B(5000), from: 'SCB', to: 'FUND', cat: 'x' }, { id: 'ne', amount: B(600), from: 'SCB', cat: 'net' }],
    entries: [tr('2026-11-05', 2000, 'SCB', 'DIME'), tr('2026-11-01', 5000, 'SCB', 'FUND', { bill: 'sp' })] };
  const o = C.cycleStatus(s, '2026-11-23').overview;
  assert.equal(o.bills, B(600)); assert.equal(o.invest, B(7000)); assert.equal(o.left, B(33000 - 600 - 7000));
});
t('an investment bill paid with a plain move is not counted twice', () => {
  const s = { ...base(), payday: [{ day: 28 }], salary: B(33000), accounts: [{ k: 'FUND', n: 'Fund', inv: true }], bills: [{ id: 'sp', amount: B(5000), from: 'SCB', to: 'FUND', cat: 'x' }], entries: [tr('2026-11-01', 5000, 'SCB', 'FUND')] };
  assert.equal(C.cycleStatus(s, '2026-11-23').overview.invest, B(5000));
});
t('a second salary in the same cycle warns; another cycle, or editing it, does not', () => {
  const s = { ...base(), entries: [{ id: 1, type: 'income', date: '2026-10-28', amount: B(30000), to: 'SCB', cat: 'salary' }] };
  const e = { type: 'income', date: '2026-11-05', amount: B(30000), to: 'SCB', cat: 'salary' };
  assert.ok(C.validate(s, e).warnings.some(w => w.code === 'salary2'));
  assert.ok(!C.validate(s, { ...e, date: '2026-11-28' }).warnings.some(w => w.code === 'salary2'));
  assert.ok(!C.validate(s, { ...e, date: '2026-10-28' }, { editingId: 1 }).warnings.some(w => w.code === 'salary2'));
  assert.ok(!C.validate(s, { ...e, cat: 'side' }).warnings.some(w => w.code === 'salary2'));
});
t('plan counts a bill once even when its category also has a budget', () => {
  const s = { ...base(), salary: B(30000), cats: [{ id: 'net', b: B(800) }, { id: 'food', b: B(3000) }], bills: [{ id: 'b1', cat: 'net', amount: B(600), from: 'SCB' }, { id: 'b2', cat: 'food', amount: B(100), from: 'pot:trip' }] };
  const p = C.planFor(s, '2026-10-28');
  assert.equal(p.bills, B(600)); assert.equal(p.cats.net, B(200)); assert.equal(p.cats.food, B(3000));
});
t('period budget uses each cycle own plan, not base x n', () => {
  const s = { ...base(), salary: B(30000), cats: [{ id: 'food', b: B(3300) }, { id: 'net', b: B(800) }, { id: 'old', b: B(500), arch: true }, { id: 'gift', b: 0 }],
    bills: [{ id: 'b1', cat: 'net', amount: B(600), from: 'SCB' }], cyclePlans: { '2026-10-28': { cats: { food: B(3770), gift: B(200) } } } };
  const one = C.periodBudget(s, ['2026-10-28']);
  assert.equal(one.byCat.food, B(3770)); assert.equal(one.byCat.net, B(200)); assert.equal(one.byCat.gift, B(200)); assert.ok(!('old' in one.byCat));
  assert.equal(one.total, B(4170));
  const two = C.periodBudget(s, ['2026-09-28', '2026-10-28']);
  assert.equal(two.byCat.food, B(3300 + 3770)); assert.equal(two.total, B(3300 + 200 + 0) + B(4170));
});
t('period budget for one cycle equals Home category budgets', () => {
  const s = { ...base(), salary: B(30000), cats: [{ id: 'food', b: B(3300) }], cyclePlans: { '2026-10-28': { cats: { food: B(3770) } } } };
  const cs = C.cycleStatus(s, '2026-11-02');
  assert.equal(C.periodBudget(s, [cs.cycle ? cs.cycle.start : '2026-10-28']).total, cs.cats.reduce((a, c) => a + c.budget, 0));
});
t('category spend leaves out bill payments', () => {
  const s = { ...base(), cats: [{ id: 'net', b: B(800) }], entries: [{ id: 1, type: 'expense', date: '2026-10-29', amount: B(600), from: 'SCB', cat: 'net', bill: 'b1' }, { id: 2, type: 'expense', date: '2026-10-30', amount: B(50), from: 'SCB', cat: 'net' }] };
  assert.equal(C.catSpend(s, '2026-10-28', '2026-11-27').net, B(50));
});
t('settling a friend debt with what they paid for you and a treat zeroes it, accounts untouched', () => {
  const s = { ...base(), cats: [{ id: 'food', b: B(3000) }, { id: 'travel', b: B(8000) }], entries: [
    { id: 1, type: 'expense', date: '2026-10-29', amount: B(1282), from: 'SCB', cat: 'food', shares: [{ p: 'Ta', amount: B(641) }] },
    { id: 2, type: 'transfer', date: '2026-10-30', amount: B(300), from: 'person:Ta', to: 'SCB' }] };
  const scb0 = C.balances(s).SCB;
  const dep = { id: 3, type: 'expense', date: '2026-10-31', amount: B(300), from: 'person:Ta', cat: 'travel', note: 'deposit', settle: true };
  const treat = { id: 4, type: 'expense', date: '2026-10-31', amount: B(41), from: 'person:Ta', cat: 'food', settle: true };
  assert.deepEqual(C.validate(s, dep).errors, []);
  s.entries.push(dep); assert.deepEqual(C.validate(s, treat).errors, []); s.entries.push(treat);
  const b = C.balances(s); assert.equal(b['person:Ta'] || 0, 0); assert.equal(b.SCB, scb0);
  const by = C.catSpend(s, '2026-10-28', '2026-11-27'); assert.equal(by.travel, B(300)); assert.equal(by.food, B(641 + 41));
  assert.ok(C.shareStatus(s, 1).every(x => x.left === 0));
  assert.ok(C.validate(s, { ...treat, amount: B(1) }, { editingId: 4 }).ok);
  assert.ok(!C.validate(s, { ...treat, amount: B(100) }, { editingId: 4 }).ok);
});

// ---- card credits (cash back / points): lower the card, placed in the statement by date, never income ----
const cr = (date, amount, to = 'CARD', extra = {}) => ({ id: ++seq, type: 'credit', date, amount: B(amount), to, ...extra });
const ktc = () => ({ today: '2026-12-24', opening: { SCB: B(20000), CARD: B(3018.42) }, openingStatements: { '2026-12-17': B(3018.42) },
  pots: [], cards: [{ k: 'CARD', sched: [{ since: '0000-01-01', close: 17, due: 2 }] }], entries: [] });
t('owner KTC 17 Dec 2026: 3,018.42 + 7,832.50 - cash back 22 = 10,828.92', () => {
  const s = ktc();
  s.entries.push(ex('2026-12-01', 7183.50, 'CARD', 'food'), ex('2026-12-05', 649, 'CARD', 'food', { shares: [{ p: 'Refund', amount: B(649) }] }));
  s.entries.push(cr('2026-12-17', 12), cr('2026-12-17', 10));
  const st = C.statements(s, '2026-12-24').find(x => x.close === '2026-12-17');
  assert.equal(st.total, B(10828.92));
  s.entries.push(tr('2026-12-17', 649, 'person:Refund', 'CARD'), tr('2026-12-20', 10179.92, 'SCB', 'CARD'));
  const st2 = C.statements(s, '2026-12-24').find(x => x.close === '2026-12-17');
  assert.equal(st2.remaining, 0);
  assert.equal(C.balances(s).CARD, 0);
});
t('credit after the close goes into the next statement; this one stays', () => {
  const s = ktc();
  s.entries.push(ex('2026-12-10', 1000, 'CARD', 'food'), ex('2026-12-21', 3472, 'CARD', 'travel'), cr('2026-12-23', 60));
  const L = C.statements(s, '2026-12-24');
  assert.equal(L.find(x => x.close === '2026-12-17').total, B(4018.42));
  assert.equal(L.find(x => x.close === '2027-01-17').total, B(3412));
  assert.equal(C.balances(s).CARD, B(3018.42 + 1000 + 3472 - 60));
});
t('a card credit is not income and does not add money to spend', () => {
  const s = ktc(); s.entries.push(ex('2026-12-10', 500, 'CARD', 'food'));
  const sp0 = C.spending(s, '2026-11-29', '2026-12-28'), safe0 = C.safeToSpend(s, '2026-12-24');
  s.entries.push(cr('2026-12-20', 22));
  const sp1 = C.spending(s, '2026-11-29', '2026-12-28');
  assert.equal(sp1.income, sp0.income); assert.equal(sp1.mine, sp0.mine);
  assert.equal(C.balances(s).SCB, B(20000));
  assert.equal(C.safeToSpend(s, '2026-12-24').card, safe0.card - B(22));
});
t('a card credit more than what is owed is blocked; to must be a card', () => {
  const s = ktc();
  assert.ok(C.validate(s, cr('2026-12-20', 3018.42)).ok);
  assert.ok(!C.validate(s, cr('2026-12-20', 3018.43)).ok);
  assert.ok(!C.validate(s, cr('2026-12-20', 10, 'SCB')).ok);
  s.entries.push(cr('2026-12-20', 3000, 'CARD', { id: 900 }));
  assert.ok(C.validate(s, cr('2026-12-20', 3018.42), { editingId: s.entries.at(-1).id }).ok); // editing replaces, not adds
});
t('a credit bigger than its statement carries into the next one', () => {
  const s = { ...ktc(), opening: { SCB: B(1000) }, openingStatements: {} };
  s.entries.push(ex('2026-12-10', 30, 'CARD', 'food'), cr('2026-12-15', 100), ex('2026-12-20', 200, 'CARD', 'food'));
  const L = C.statements(s, '2026-12-24');
  assert.equal(L.find(x => x.close === '2026-12-17').total, 0);
  assert.equal(L.find(x => x.close === '2027-01-17').remaining, B(130));
  assert.ok(L.every(x => x.remaining >= 0));
});
t('two cards: a credit on one never moves the other', () => {
  const s = { ...ktc(), cards: [...ktc().cards, { k: 'card:b', sched: [{ since: '0000-01-01', close: 25, due: 10 }] }] };
  s.entries.push(ex('2026-12-10', 500, 'card:b', 'food'), cr('2026-12-12', 50, 'card:b'));
  const b = C.balances(s);
  assert.equal(b['card:b'], B(450)); assert.equal(b.CARD, B(3018.42));
  assert.equal(C.statements(s, '2026-12-24', 'card:b')[0].total, B(450));
  assert.equal(C.statements(s, '2026-12-24', 'CARD').find(x => x.close === '2026-12-17').total, B(3018.42));
});
t('a back-dated card credit moves nothing', () => {
  const s = { ...ktc(), startDate: '2026-11-25' };
  s.entries.push(cr('2026-11-20', 22, 'CARD', { pre: true }));
  assert.equal(C.balances(s).CARD, B(3018.42));
  assert.equal(C.statements(s, '2026-12-24').find(x => x.close === '2026-12-17').total, B(3018.42));
});
t('a credit in a statement with no purchases pays down the older one', () => {
  const s = ktc(); s.entries.push(cr('2026-12-23', 60));
  const L = C.statements(s, '2026-12-24');
  assert.equal(L.find(x => x.close === '2026-12-17').remaining, B(2958.42));
  assert.ok(L.every(x => x.paid >= 0 && x.remaining >= 0 && x.total >= 0));
});
t('a credit in a middle statement pays the oldest unpaid one first', () => {
  const s = { ...ktc(), today: '2027-02-20', opening: { SCB: B(5000) }, openingStatements: {} };
  s.entries.push(ex('2026-12-10', 1000, 'CARD', 'food'), cr('2027-01-05', 50), ex('2027-01-20', 500, 'CARD', 'food'));
  const L = C.statements(s, '2027-02-20');
  assert.equal(L.find(x => x.close === '2026-12-17').remaining, B(950));
  assert.equal(L.find(x => x.close === '2027-02-17').remaining, B(500));
});
console.log(`${n - failed}/${n} passed`);
process.exit(failed ? 1 : 0);
