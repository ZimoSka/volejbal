'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { googleToken, Sheet, loadBackend } = require('./fake-sheets');

const MAIN = 'zapis sa a nic nemaz';
const PEOPLE = Array.from({ length: 14 }, (_, i) => 'P' + (i + 1));
const FIRST = 5, D1 = '2027-01-01', D2 = '2027-01-08', COL = { [D1]: 5, [D2]: 6 };
const day = (s) => new Date(s + 'T00:00:00');

function world({ fill } = {}) {
  const rows = [['', 'S', 'Cas', day('2026-12-25'), day(D1), day(D2)], ['', '', '', '', '', ''], ['', '', '', '', '', ''], ['', '', '', '15:00', '15:00', '15:00']];
  ['Zimo', ...PEOPLE].forEach((n) => rows.push([n, '', '', '', '', '']));
  for (let i = 1; i <= 6; i++) rows.push([`Host${i} meno do pozn.`, '', '', '', '', '']);
  rows.push(['', '', '', '', '', ''], ['Spolu hráčov', '', '', 0, 0, 0]);
  const main = new Sheet(MAIN, rows);
  const total = rows.length;
  [4, 5, 6].forEach((c) => { main.cell(total, c).formula = '=COUNTIF(R2C[0]:R49C[0],"a*")'; });
  const sheets = [main, new Sheet('Log', [['Datum', 'User', 'co zapisal', 'Prihlaseny', '']])];
  if (fill) fill(main);
  const clock = { now: day('2026-12-28').getTime() };
  const { context, triggers, properties, cache } = loadBackend(sheets, clock);
  context.setup();
  const row = (name) => main.cells.findIndex((r) => r[0] && r[0].value === name) + 1;
  return {
    main, clock, triggers, properties, cache, context, sheets, total,
    type(name, date, value) { clock.now += 60000; main.cell(row(name), COL[date]).value = value; },
    note: (name, date) => main.cell(row(name), COL[date]).note,
    value: (name, date) => main.cell(row(name), COL[date]).value,
    timer: () => context.syncFromSheet(),
    edited: () => context.onSheetEdited({ range: main.getRange(1, 1) }),
    log: () => sheets[1].cells.slice(1).map((r) => [2, 3, 4, 5, 6, 1].map((i) => (r[i] || { value: '' }).value)),
    /** Zimo's device is signed in, everybody else's only when the test sends a key. */
    call(request) { clock.now += 60000; if (request.actor === 'Zimo' && request.key === undefined) request = { ...request, key: context.issueKey('Zimo') }; const r = JSON.parse(context.doPost({ postData: { contents: JSON.stringify(request) } }).text); if (!r.ok) throw new Error(r.error); return r.data; },
    get: () => JSON.parse(context.doGet().text).data,
    date(data, key) { return data.dates.find((d) => d.key === key); },
    setup: () => context.setup()
  };
}

test('an edit nobody reported is found by the timer, logged and numbered', () => {
  const w = world();
  w.type('P1', D1, 'a');
  w.timer();
  assert.deepStrictEqual(w.log(), [['a', 'P1', D1, '', 'tabuľka', '']]);
  assert.strictEqual(w.note('P1', D1), '1');
  w.timer();
  assert.strictEqual(w.log().length, 1);
});

test('several cells filled at once are all logged and numbered', () => {
  const w = world();
  w.type('P1', D1, 'a'); w.type('P1', D2, 'a'); w.type('P2', D1, 'A'); w.type('P3', D1, 'a + Eva');
  w.edited();
  assert.strictEqual(w.log().length, 4);
  assert.deepStrictEqual([w.note('P1', D1), w.note('P2', D1), w.note('P3', D1), w.note('P1', D2)], ['1', '2', '3', '1']);
});

test('order: repeating keeps the place, signing off frees it, coming back goes last', () => {
  const w = world();
  for (const p of ['P3', 'P1', 'P2']) { w.type(p, D1, 'a'); w.edited(); }
  w.type('P3', D1, 'a?'); w.edited();
  assert.deepStrictEqual(['P3', 'P1', 'P2'].map((p) => w.note(p, D1)), ['1', '2', '3']);
  w.type('P3', D1, 'n'); w.edited();
  assert.deepStrictEqual(['P3', 'P1', 'P2'].map((p) => w.note(p, D1)), ['', '1', '2']);
  w.type('P3', D1, 'a'); w.edited();
  assert.deepStrictEqual(['P3', 'P1', 'P2'].map((p) => w.note(p, D1)), ['3', '1', '2']);
});

test('guests get no number and do not move players', () => {
  const w = world();
  w.call({ action: 'addGuest', actor: 'P1', date: D1, guest: 'Marek' });
  const d = w.date(w.call({ action: 'answer', actor: 'P2', player: 'P2', date: D1, answer: 'yes' }), D1);
  assert.strictEqual(d.players[0].order, 1);
  assert.deepStrictEqual([d.guests[0].name, d.guests[0].addedBy], ['Marek', 'P1']);
  assert.strictEqual(w.note('Host1 meno do pozn.', D1), '');
  for (let i = 0; i < 5; i++) w.call({ action: 'addGuest', actor: 'P1', date: D1, guest: 'G' + i });
  assert.throws(() => w.call({ action: 'addGuest', actor: 'P1', date: D1, guest: 'X' }), /GUESTS_FULL/);
  assert.strictEqual(w.date(w.call({ action: 'removeGuest', actor: 'P1', date: D1, slot: 'Host1 meno do pozn.' }), D1).guests.length, 5);
});

test('answers and notes from the app', () => {
  const w = world();
  let d = w.date(w.call({ action: 'answer', actor: 'P1', player: 'P1', date: D1, answer: 'likely', note: 'prídem 15:30' }), D1);
  assert.strictEqual(w.value('P1', D1), 'a?, prídem 15:30');
  assert.deepStrictEqual(d.players[0], { name: 'P1', answer: 'likely', order: 1, note: 'prídem 15:30' });
  d = w.date(w.call({ action: 'answer', actor: 'P1', player: 'P1', date: D1, answer: 'no', note: 'práca' }), D1);
  assert.deepStrictEqual([w.value('P1', D1), w.note('P1', D1)], ['n', 'práca']);
  assert.strictEqual(d.players[0].note, 'práca');
  w.call({ action: 'answer', actor: 'P1', player: 'P1', date: D1, answer: 'no', note: 'choroba' });
  assert.deepStrictEqual(w.log().slice(-2)[0], ['n, práca', 'P1', D1, 'a?, prídem 15:30', 'appka', 'P1']);
  assert.deepStrictEqual(w.log().slice(-1)[0], ['n, choroba', 'P1', D1, 'n, práca', 'appka', 'P1']);
});

test('log tells the app from the sheet, also when both change before one run', () => {
  const w = world();
  w.type('P2', D1, 'n');
  w.call({ action: 'answer', actor: 'Zimo', player: 'P1', date: D1, answer: 'yes' });
  assert.deepStrictEqual(w.log(), [['n', 'P2', D1, '', 'tabuľka', ''], ['a', 'P1', D1, '', 'appka', 'Zimo']]);
  const h = w.call({ action: 'history', player: 'P1' }).entries;
  assert.deepStrictEqual(h.map((e) => [e.name, e.newValue, e.actor]), [['P1', 'a', 'Zimo']]);
});

test('history goes by time, however the log is sorted, and shows no e-mail', () => {
  const w = world();
  const log = w.sheets[1];
  log.getRange(2, 1, 1, 5).setValues([[new Date(2025, 0, 16, 12), 'owner@example.com', 'a', 'P9', '2025-01-17']]);
  w.call({ action: 'answer', actor: 'P1', player: 'P1', date: D1, answer: 'yes' });
  w.type('P2', D1, 'n'); w.timer();
  const expected = [['P2', 'tabuľka', ''], ['P1', 'appka', 'P1'], ['P9', '', '']];
  const history = () => w.call({ action: 'history' }).entries.map((e) => [e.name, e.source, e.actor]);
  assert.deepStrictEqual(history(), expected);
  log.cells = [log.cells[0], ...log.cells.slice(1).reverse()];
  assert.deepStrictEqual(history(), expected);
});

test('last write wins', () => {
  const w = world();
  w.type('P1', D1, 'n');
  w.call({ action: 'answer', actor: 'P1', player: 'P1', date: D1, answer: 'yes' });
  assert.strictEqual(w.value('P1', D1), 'a');
});

test('admin: cancel, restore, new date; others are refused', () => {
  const w = world();
  w.call({ action: 'answer', actor: 'P1', player: 'P1', date: D2, answer: 'yes' });
  assert.throws(() => w.call({ action: 'setStatus', actor: 'P1', date: D2, status: 'NEBUDE' }), /ADMIN_ONLY/);
  assert.strictEqual(w.date(w.call({ action: 'setStatus', actor: 'Zimo', date: D2, status: 'NEBUDE' }), D2).kind, 'cancelled');
  const back = w.date(w.call({ action: 'setStatus', actor: 'Zimo', date: D2, time: '16:00', place: 'Karlovka' }), D2);
  assert.deepStrictEqual([back.kind, back.status, back.time, back.place, back.timeChanged, back.players.length], ['game', '16:00 Karlovka', '16:00', 'Karlovka', true, 1]);
  w.main.getRange(w.total, 6, 2, 1).merge();
  const data = w.call({ action: 'addDate', actor: 'Zimo', day: '2027-01-05', time: '17:00' });
  assert.deepStrictEqual(data.dates.map((d) => d.key), [D1, '2027-01-05', D2]);
  assert.strictEqual(w.date(data, D2).players[0].order, 1);
  assert.strictEqual(w.main.cell(w.total, 6).formula, '=COUNTIF(R2C[0]:R49C[0],"a*")');
  assert.strictEqual(w.main.cell(w.total, 6).merged, 2);
  assert.throws(() => w.call({ action: 'addDate', actor: 'Zimo', day: D1, time: '17:00' }), /DATE_EXISTS/);
});

test('setup keeps the numbers people have today and closes gaps', () => {
  const w = world({ fill: (m) => { const put = (r, v, n) => { m.cell(r, 5).value = v; m.cell(r, 5).note = n; }; put(6, 'a', '3'); put(7, 'a', ''); put(8, 'a', '1'); put(9, 'n', 'text ostane'); } });
  assert.deepStrictEqual(['P1', 'P2', 'P3', 'P4'].map((p) => w.note(p, D1)), ['2', '3', '1', 'text ostane']);
  w.setup();
  assert.strictEqual(w.triggers.length, 2);
  assert.strictEqual(w.log().length, 0);
});

test('a renamed row keeps its order and makes one log entry', () => {
  const w = world();
  w.type('P1', D1, 'a'); w.edited(); w.type('P2', D1, 'a'); w.edited();
  w.main.cells.find((r) => r[0].value === 'P1')[0].value = 'P1 nový';
  w.timer();
  assert.strictEqual(w.log().length, 3);
  assert.deepStrictEqual(w.date(w.get(), D1).players.map((p) => [p.name, p.order]), [['P1 nový', 1], ['P2', 2]]);
});

test('no colours are ever written and unknown names are refused', () => {
  const w = world();
  for (const p of PEOPLE) w.call({ action: 'answer', actor: p, player: p, date: D1, answer: 'yes' });
  assert.strictEqual(w.note('P13', D1), '13');
  assert.strictEqual(w.main.colourWrites, 0);
  assert.throws(() => w.call({ action: 'answer', actor: '=HACK()', player: 'P1', date: D1, answer: 'yes' }), /Name not found/);
});

test('a missing nearest Friday is added once, with the usual time, and logged as automatic', () => {
  const w = world();
  w.type('P1', D2, 'a'); w.timer();
  w.main.cells.forEach((r) => r.splice(COL[D1] - 1, 1));
  w.timer(); w.timer();
  assert.deepStrictEqual(w.get().dates.map((d) => [d.key, d.kind, d.status]), [[D1, 'game', '15:00'], [D2, 'game', '15:00']]);
  assert.strictEqual(w.get().friday, D1);
  assert.strictEqual(w.date(w.get(), D2).players[0].order, 1);
  assert.deepStrictEqual(w.log().slice(1), [['15:00', 'Termín', D1, '', 'automaticky', '']]);
});

test('one hour after the start the next Friday takes over', () => {
  const w = world();
  const at = (time) => { w.clock.now = new Date('2026-12-25T' + time).getTime(); const d = w.get(); return [d.friday, d.dates[0].key]; };
  const D0 = '2026-12-25';
  assert.deepStrictEqual(at('15:59:59'), [D0, D0]);
  assert.deepStrictEqual(at('16:00:00'), [D1, D1]);
  for (const [status, before, after] of [['17:30 Karlovka', '18:29:00', '18:30:00'], ['9:00', '09:59:00', '10:00:00'], ['NEBUDE', '15:59:00', '16:00:00']]) {
    w.main.cell(4, 4).value = status;
    assert.deepStrictEqual(at(before), [D0, D0], status);
    assert.deepStrictEqual(at(after), [D1, D1], status);
  }
  w.main.cell(4, 4).value = 'AGO';
  w.main.cells.forEach((r) => r.splice(COL[D1] - 1, 1));
  w.clock.now = new Date('2026-12-25T19:10:00').getTime();
  w.timer(); w.timer();
  assert.deepStrictEqual(w.get().dates.map((d) => [d.key, d.kind]), [[D0, 'cottage'], [D1, 'game'], [D2, 'game']]);
  assert.strictEqual(w.get().friday, D1);
});

test('dates broken by a deleted column are repaired without losing anyone', () => {
  const w = world();
  w.type('P1', D2, 'a'); w.timer();
  w.main.cells.forEach((r) => r.splice(COL[D1] - 1, 1));
  w.main.cell(1, 5).value = '#REF!';
  w.timer();
  assert.deepStrictEqual(w.get().dates.map((d) => d.key), [D1, D2]);
  assert.strictEqual(w.date(w.get(), D2).players[0].name, 'P1');
  assert.ok(w.log().slice(1).every((row) => row[4] === 'automaticky'));
});

test('the repair is not confused by extra dates typed as plain values', () => {
  const w = world();
  w.call({ action: 'addDate', actor: 'Zimo', day: '2027-01-12', time: '17:00' });
  w.main.cells.forEach((r) => r.splice(4, 1)); // the column of 1. 1. is deleted, the extra date keeps its value
  w.main.cell(1, 5).value = '#REF!';
  w.timer();
  assert.deepStrictEqual(w.get().dates.map((d) => d.key), [D1, D2, '2027-01-12']);
});

test('the repair ignores extra dates that somebody deleted earlier', () => {
  const w = world();
  w.call({ action: 'addDate', actor: 'Zimo', day: '2027-01-12', time: '17:00' });
  w.main.cells.forEach((r) => { r.splice(6, 1); r.splice(4, 1); }); // the extra date and 1. 1. go at once
  w.main.cell(1, 5).value = '#REF!';
  w.timer();
  assert.deepStrictEqual(w.get().dates.map((d) => d.key), [D1, D2]);
});

test('cottage: two nights, no order, right total, the game stays', () => {
  const w = world();
  const add = (day) => w.call({ action: 'addCottage', actor: 'Zimo', day });
  assert.throws(() => add('2027-01-09'), /NOT_FRIDAY/);
  assert.deepStrictEqual(add(D2).dates.map((d) => [d.key, d.kind]), [[D1, 'game'], [D2, 'game'], [D2 + '#2', 'cottage'], ['2027-01-09', 'cottage']]);
  assert.throws(() => add(D2), /DATE_EXISTS/);
  const data = w.call({ action: 'answer', actor: 'P1', player: 'P1', date: '2027-01-09', answer: 'yes' });
  const night = w.date(data, '2027-01-09');
  assert.deepStrictEqual([night.total, night.players[0].order, w.date(data, D2).total], [1, null, 0]);
});

test('the admin list has its own tab that only the owner can edit', () => {
  const w = world();
  w.setup();
  const tab = w.sheets.find((s) => s.name === 'Admini');
  assert.deepStrictEqual(tab.protection.editors, []);
  assert.deepStrictEqual([...w.get().admins], ['Zimo', 'Milan B.']);
});

test('answers lost with a deleted column are logged once', () => {
  const w = world();
  w.type('P1', D2, 'a'); w.timer();
  w.main.cells.forEach((r) => r.splice(COL[D2] - 1, 1));
  w.timer(); w.timer();
  assert.deepStrictEqual(w.log().slice(1), [['zmazaný stĺpec', 'P1', D2, 'a', 'tabuľka', ''], ['zmazaný stĺpec', 'Termín', D2, '15:00', 'tabuľka', '']]);
});

test('admin actions need a key, the name alone is not enough', () => {
  const w = world({ fill: (m) => { m.cell(6, 1).value = 'Milan B.'; } });
  const cancel = (actor, key) => w.call({ action: 'setStatus', actor, key, date: D2, status: 'NEBUDE' });
  assert.throws(() => cancel('Zimo', ''), /NEED_LOGIN/);
  assert.throws(() => cancel('Milan B.', w.context.issueKey('Zimo')), /NEED_LOGIN/);
  assert.throws(() => cancel('Zimo', w.context.issueKey('Zimo') + 'x'), /NEED_LOGIN/);
  assert.throws(() => cancel('P2', w.context.issueKey('P2')), /ADMIN_ONLY/);
  assert.strictEqual(w.date(w.get(), D2).kind, 'game');
  w.call({ action: 'answer', actor: 'P2', player: 'P2', date: D2, answer: 'yes' });
});

test('password: set by the owner, remembered by the device, cancelled by a change', () => {
  const w = world({ fill: (m) => { m.cell(6, 1).value = 'Milan B.'; } });
  const enter = (password) => w.call({ action: 'login', actor: 'Milan B.', password }).key;
  const set = (password, actor = 'Zimo', key) => w.call({ action: 'setPassword', actor, key, name: 'Milan B.', password });
  const cancel = (key) => w.call({ action: 'setStatus', actor: 'Milan B.', key, date: D2, status: 'NEBUDE' });
  assert.throws(() => enter('čokoľvek'), /NO_PASSWORD/);
  assert.throws(() => set('krátke'), /SHORT_PASSWORD/);
  set('dlhé heslo');
  assert.ok(![...w.properties.values()].some((v) => v.includes('dlhé heslo')));
  assert.ok(!w.sheets.some((s) => s.cells.some((r) => r.some((c) => String(c.value).includes('dlhé heslo')))));
  const key = enter('dlhé heslo');
  cancel(key);
  assert.throws(() => set('moje vlastné', 'Milan B.', key), /OWNER_ONLY/);
  set('nové heslo 2');
  assert.throws(() => cancel(key), /NEED_LOGIN/);
  const second = enter('nové heslo 2');
  w.clock.now += 181 * 24 * 3600 * 1000;
  assert.throws(() => cancel(second), /NEED_LOGIN/);
});

test('five wrong passwords lock the name, also for the right one', () => {
  const w = world({ fill: (m) => { m.cell(6, 1).value = 'Milan B.'; } });
  w.call({ action: 'setPassword', actor: 'Zimo', name: 'Milan B.', password: 'dlhé heslo' });
  const enter = (password) => w.call({ action: 'login', actor: 'Milan B.', password });
  for (let i = 0; i < 5; i++) assert.throws(() => enter('zle'), /WRONG_PASSWORD/);
  assert.throws(() => enter('dlhé heslo'), /LOCKED/);
  w.cache.clear(); // 15 minutes later
  assert.ok(enter('dlhé heslo').key);
});

test('Google account: the owner is known from setup, others from the private table', () => {
  const w = world();
  const enter = (claims, header) => w.call({ action: 'googleLogin', credential: googleToken(claims, header) });
  const owner = enter({ sub: '1', email: 'owner@example.com' });
  assert.strictEqual(owner.name, 'Zimo');
  w.call({ action: 'setStatus', actor: 'Zimo', key: owner.key, date: D2, status: 'NEBUDE' });
  assert.strictEqual(enter({ sub: '2', email: 'pavel.novy@gmail.com' }).name, '');
  w.call({ action: 'setAccount', actor: 'Zimo', name: 'P2', email: 'PavelNovy@gmail.com' });
  assert.strictEqual(enter({ sub: '2', email: 'pavel.novy@gmail.com' }).name, 'P2');
  assert.strictEqual(enter({ sub: '3', email: 'pavel.novy@gmail.com' }).name, '');
  assert.strictEqual(w.call({ action: 'accounts', actor: 'Zimo' }).accounts.P2, 'pavelnovy@gmail.com');
  assert.throws(() => w.call({ action: 'accounts', actor: 'P2' }), /ADMIN_ONLY/);
  assert.throws(() => w.call({ action: 'setAccount', actor: 'Zimo', name: 'P3', email: 'pavelnovy@gmail.com' }), /EMAIL_USED/);
  assert.ok(!JSON.stringify(w.get()).includes('@'));
  assert.ok(!w.sheets.some((s) => s.cells.some((r) => r.some((c) => String(c.value).includes('@')))));
});

test('forged or foreign Google tokens are refused', () => {
  const w = world();
  const good = { sub: '1', email: 'owner@example.com' };
  const refused = (credential) => assert.throws(() => w.call({ action: 'googleLogin', credential }), /GOOGLE_FAILED/);
  refused(googleToken({ ...good, aud: 'another-page' }));
  refused(googleToken({ ...good, exp: 1000 }));
  refused(googleToken({ ...good, iss: 'https://example.com' }));
  refused(googleToken({ ...good, email_verified: false }));
  refused(googleToken(good, { alg: 'none' }));
  const [head, , signature] = googleToken({ sub: '9', email: 'x@example.com' }).split('.');
  refused([head, googleToken(good).split('.')[1], signature].join('.'));
  refused('nonsense');
  refused('a.b.c');
});
