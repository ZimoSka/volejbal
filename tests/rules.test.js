'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadBackend } = require('./fake-sheets');
const { context: b } = loadBackend([], { now: 0 });
const plain = (value) => JSON.parse(JSON.stringify(value));

test('cells as people really type them', () => {
  const cases = {
    'a': ['yes', ''], 'A': ['yes', ''], ' a ': ['yes', ''], 'áno': ['yes', ''], 'n': ['no', ''], 'N': ['no', ''], ' n': ['no', ''], 'nie': ['no', ''],
    'a?': ['likely', ''], 'a ?': ['likely', ''], 'n?': ['unlikely', ''], '?': ['undecided', ''],
    'a, prídem 15:30': ['yes', 'prídem 15:30'], 'a?, možno meškám': ['likely', 'možno meškám'],
    'a + pes': ['yes', '+ pes'], 'apiatok': ['yes', 'piatok'], 'a-zťp': ['yes', 'zťp'], 'n_bol': ['no', 'bol'], 'n-divák': ['no', 'divák'],
    'aJana': ['yes', 'Jana'], 'a Jana': ['yes', 'Jana'], 'aNora': ['yes', 'Nora'], 'Boro16:': ['unclear', 'Boro16:']
  };
  for (const [cell, [answer, text]] of Object.entries(cases)) assert.deepStrictEqual(plain(b.parseCell(cell)), { answer, text }, cell);
  assert.strictEqual(b.parseCell('  '), null);
});

test('a written answer reads back the same', () => {
  for (const answer of ['yes', 'likely', 'unlikely', 'no']) {
    const { value, hoverText } = b.formatAnswer(answer, 'meškám, asi 15 min');
    const parsed = b.parseCell(value);
    assert.strictEqual(parsed.answer, answer);
    assert.strictEqual(parsed.text || hoverText, 'meškám, asi 15 min');
  }
});

test('the sheet counts and colours written answers correctly', () => {
  const counted = (v) => /^a/i.test(v);
  const green = (v) => /a/i.test(v);
  for (const answer of ['yes', 'likely']) { const v = b.formatAnswer(answer, 'x').value; assert.ok(counted(v) && green(v)); }
  for (const answer of ['unlikely', 'no']) { const v = b.formatAnswer(answer, 'práca a rodina').value; assert.ok(!counted(v) && !green(v)); }
});

test('guest keeps the name and who added them', () => {
  const cell = b.formatGuest('Marek', 'Zimo');
  assert.strictEqual(cell, 'a Marek (Zimo)');
  assert.deepStrictEqual(plain(b.parseGuestText(b.parseCell(cell).text)), { name: 'Marek', addedBy: 'Zimo' });
  assert.throws(() => b.formatGuest('  ', 'Zimo'));
});

test('hover note keeps a text next to the number', () => {
  assert.deepStrictEqual(plain(b.parseHover('7')), { number: 7, text: '' });
  assert.deepStrictEqual(plain(b.parseHover('7.0')), { number: 7, text: '' });
  assert.deepStrictEqual(plain(b.parseHover('3\nprídem v sobotu')), { number: 3, text: 'prídem v sobotu' });
  assert.deepStrictEqual(plain(b.parseHover('2 deti so mnou')), { number: null, text: '2 deti so mnou' });
  assert.strictEqual(b.formatHover(4, 'prídem v sobotu'), '4\nprídem v sobotu');
});

test('kind of a date', () => {
  assert.deepStrictEqual(['15:00', '15:00:00', '', 'NEBUDE', 'NEBUDE v MD', 'AGO', 'turnaj'].map(b.dateKind), ['game', 'game', 'game', 'cancelled', 'game', 'cottage', 'other']);
});

test('time row: time, other gym, usual time, nearest Friday', () => {
  assert.deepStrictEqual(plain(b.parseStatus('17:00 Karlovka')), { time: '17:00', place: 'Karlovka' });
  assert.deepStrictEqual(plain(b.parseStatus('15:00:00')), { time: '15:00', place: '' });
  assert.deepStrictEqual(plain(b.parseStatus('NEBUDE v MD')), { time: '', place: 'nie v MD' });
  assert.strictEqual(b.formatStatus('09:30', ' Hala A '), '9:30 Hala A');
  assert.throws(() => b.formatStatus('25:00', ''));
  assert.strictEqual(b.usualTime(['17:00', '15:00', '15:00', 'NEBUDE']), '15:00');
  assert.deepStrictEqual(['2026-12-25', '2026-12-26', '2026-12-31'].map(b.nearestFriday), ['2026-12-25', '2027-01-01', '2027-01-01']);
});
