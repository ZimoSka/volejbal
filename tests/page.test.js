'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { PASSWORD, createWorld, createServer, SAMPLE } = require('./dev-server');

const { googleToken } = require('./fake-sheets');

let playwright = null;
try { playwright = require('playwright'); } catch (e) { /* the browser tests are skipped without Playwright */ }
const options = { skip: playwright ? false : 'Playwright is not installed' };

/** Google's script is replaced by a button that hands over a token for the given e-mail. */
const googleScript = (claims) => `window.google = { accounts: { id: {
  initialize(o) { this.o = o; }, prompt() {},
  renderButton(box) { const b = document.createElement('button'); b.textContent = 'Google'; b.onclick = () => this.o.callback({ credential: '${googleToken(claims)}' }); box.appendChild(b); }
} } };`;

async function open(t, world, viewport = { width: 375, height: 740 }, claims = { sub: '1', email: 'owner@example.com' }, now = '2026-12-28T09:00:00') {
  const server = createServer(world);
  await new Promise((resolve) => server.listen(0, resolve));
  const browser = await playwright.chromium.launch();
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(now));
  const errors = [];
  await page.route('https://accounts.google.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: googleScript(claims) }));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (dialog) => dialog.accept());
  t.after(async () => { await browser.close(); server.close(); });
  await page.goto(`http://localhost:${server.address().port}/`);
  const idle = () => page.waitForFunction(() => !document.querySelector('.info'));
  await idle();
  return {
    page, errors, idle,
    as: (name) => page.selectOption('#me', name),
    click: async (name, scope = 'main') => { await page.locator(scope).getByRole('button', { name, exact: true }).click(); await page.evaluate(() => new Promise((r) => setTimeout(r, 0))); await idle(); },
    enter: async (password) => { await page.fill('#password', password); await page.locator('main').getByRole('button', { name: 'Overiť' }).click(); await idle(); },
    text: (selector) => page.locator(selector).innerText()
  };
}

test('page 1: pick a name, answer, add a note; the name is remembered', options, async (t) => {
  const world = createWorld(SAMPLE);
  const { page, as, click, text, idle, errors } = await open(t, world);
  assert.match(await text('#app'), /Kto si\?/);
  await as('Zimo');
  assert.match(await text('main'), /Piatok 1\.\s1\. o 15:00[\s\S]*HRÁ SA[\s\S]*13 \/ 12/);
  assert.doesNotMatch(await text('main'), /Lucia/);
  await click('Áno');
  assert.match(await text('main'), /Si náhradník č\. 1\./);
  await click('Pridať poznámku');
  await page.fill('input[aria-label="Poznámka"]', 'prídem neskôr');
  await click('Uložiť');
  assert.strictEqual(world.main.cell(5, 4).value, 'a, prídem neskôr');
  await click('Nie');
  assert.strictEqual(world.main.cell(5, 4).value, 'n');
  assert.strictEqual(world.main.cell(5, 4).note, '');
  await page.reload();
  await idle();
  assert.strictEqual(await page.inputValue('#me'), 'Zimo');
  assert.deepStrictEqual(errors, []);
});

test('page 1: remembered data does not bring back a finished game', options, async (t) => {
  const { page, as, text, idle } = await open(t, createWorld(SAMPLE));
  await as('Zimo');
  await page.route('**/*', (route) => route.request().method() === 'POST' ? route.abort() : route.fallback());
  await page.clock.setFixedTime(new Date('2027-01-01T15:59:00'));
  await page.reload(); await idle();
  assert.match(await text('main'), /Piatok 1\.\s1\./);
  await page.clock.setFixedTime(new Date('2027-01-01T16:00:00'));
  await page.reload(); await idle();
  assert.match(await text('main'), /Piatok 8\.\s1\./);
});

test('page 2: who plays, who does not, guests after all players', options, async (t) => {
  const { page, as, click, text } = await open(t, createWorld(SAMPLE));
  await as('Jana');
  await click('Kto hrá', 'nav');
  assert.match(await text('.lists'), /Hráči[\s\S]*Lucia[\s\S]*Neprídu\s+Rudo[\s\S]*Nevyjadrili sa\s+Zimo, Soňa/);
  await page.fill('input[aria-label="Meno hosťa"]', 'Laura');
  await click('Pridať hosťa');
  assert.match(await text('.lists'), /Náhradníci[\s\S]*Miro \(hosť, zapísané: Eva\)[\s\S]*Laura \(hosť, zapísané: Jana\)/);
  await click('Odhlásiť hosťa Laura');
  assert.doesNotMatch(await text('.lists'), /Laura/);
});

test('page 3: one tap for yes or no; a tap on the date shows who plays', options, async (t) => {
  const { page, as, click, text } = await open(t, createWorld(SAMPLE, { 2: 'NEBUDE', 3: 'NEBUDE v MD' }));
  await as('Dana');
  assert.strictEqual(await page.getByRole('button', { name: 'Admin', exact: true }).count(), 0);
  await click('Ďalšie', 'nav');
  await click('Áno', '.row >> nth=0');
  assert.match(await text('.row >> nth=0'), /3 \/ 12/);
  assert.strictEqual(await page.locator('.row >> nth=0').locator('.yes').getAttribute('aria-pressed'), 'true');
  await click('Nie', '.row >> nth=0');
  assert.match(await text('.row >> nth=0'), /2 \/ 12/);
  assert.match(await text('.row >> nth=1'), /NEHRÁ SA/);
  assert.strictEqual(await page.locator('.row >> nth=1').locator('.answer').count(), 0);
  assert.match(await text('.row >> nth=2'), /Iná telocvičňa: nie v MD/);
  await page.locator('.rowdate >> nth=0').click();
  assert.match(await text('.lists'), /Peter\s+\+ Hana/);
  await page.goBack();
  assert.strictEqual(await page.locator('.row').count(), 5);
});

test('page 4: admin cancels, restores, sets a place, adds a date', options, async (t) => {
  const { page, as, click, text, enter } = await open(t, createWorld(SAMPLE), { width: 1280, height: 800 });
  await as('Zimo');
  await click('Admin', 'nav');
  await enter('zle heslo');
  assert.match(await text('.messages'), /Nesprávne heslo/);
  await enter(PASSWORD);
  await click('Nehrá sa');
  assert.match(await text('.banner'), /NEHRÁ SA[\s\S]*Telocvičňa nie je k dispozícii/);
  await page.fill('main input[type=time] >> nth=0', '16:30');
  await page.getByLabel(/^Miesto/).fill('Karlovka');
  await click('Telocvičňa je k dispozícii');
  await click('Piatok', 'nav');
  assert.match(await text('main'), /o 16:30[\s\S]*HRÁ SA\s+Hrá sa v inej telocvični a[\s\S]*Iná telocvičňa: Karlovka · Iný čas: 16:30/);
  await click('Admin', 'nav');
  await page.fill('#newDay', '2027-01-05');
  await click('Pridať');
  await click('Ďalšie', 'nav');
  assert.match(await text('.row >> nth=0'), /Utorok 5\.\s1\./);
});

test('history shows who changed what', options, async (t) => {
  const { page, as, click, text, idle } = await open(t, createWorld(SAMPLE));
  await as('Jana');
  await click('Skôr nie');
  await click('História', 'nav');
  await idle();
  assert.match(await text('main li >> nth=0'), /Jana na 1\.\s1\.\s+Áno → Skôr nie\s+cez appku/);
  await page.selectOption('#filter-player', 'Karol');
  await idle();
  assert.match(await text('main li >> nth=0'), /Karol[\s\S]*Skôr áno, prídem 15:30/);
});

test('an unreachable backend is reported in words', options, async (t) => {
  const { page, as, click, text } = await open(t, createWorld(SAMPLE));
  await as('Jana');
  await page.route('**/api', (route) => route.abort());
  await click('Nie');
  assert.match(await text('.messages'), /Nepodarilo sa spojiť s tabuľkou/);
});

test('cottage: an admin adds it, everyone answers for each night', options, async (t) => {
  const { page, as, click, text, enter } = await open(t, createWorld(SAMPLE));
  await as('Zimo');
  await click('Admin', 'nav');
  await enter(PASSWORD);
  await page.fill('#cottageDay', '2027-01-08');
  await click('Pridať chatu');
  await click('Ďalšie', 'nav');
  assert.match(await text('.row >> nth=1'), /Chata: noc piatok\/sobota 8\.\s1\.\s+0 ľudí/);
  await click('Áno', '.row >> nth=2');
  assert.match(await text('.row >> nth=2'), /noc sobota\/nedeľa 9\.\s1\.\s+1 človek/);
  await page.locator('.rowdate >> nth=2').click();
  assert.match(await text('.lists'), /Idú\s+Zimo/);
});

test('lists of options: closed after a choice, not redrawn while open', options, async (t) => {
  const { page, as } = await open(t, createWorld(SAMPLE));
  await as('Jana');
  assert.notStrictEqual(await page.evaluate(() => document.activeElement.tagName), 'SELECT');
  await page.route('**/api', async (route) => { await new Promise((r) => setTimeout(r, 500)); await route.continue(); });
  await page.reload();
  await page.focus('#me');
  await page.evaluate(() => { document.getElementById('me').marked = true; });
  await page.waitForTimeout(900);
  assert.strictEqual(await page.evaluate(() => document.getElementById('me').marked), true);
  await page.evaluate(() => document.activeElement.blur());
  await page.waitForFunction(() => !document.querySelector('.info') && !document.getElementById('me').marked);
});

test('the owner sets a password for another admin, a reload keeps the device signed in', options, async (t) => {
  const world = createWorld(SAMPLE);
  world.main.cell(6, 1).value = 'Milan B.';
  const { page, as, click, text, idle, enter } = await open(t, world);
  await as('Zimo');
  await click('Admin', 'nav');
  await enter(PASSWORD);
  await page.reload();
  await idle();
  await page.getByLabel('Nové heslo: Milan B.').fill('milanovo heslo');
  await page.locator('form', { has: page.getByLabel('Nové heslo: Milan B.') }).getByRole('button').click();
  await idle();
  assert.match(await text('.messages'), /Heslo je nastavené: Milan B\./);
  await as('Milan B.');
  assert.match(await text('main'), /Overenie admina/);
  await enter('milanovo heslo');
  assert.match(await text('main'), /Termín a miesto/);
  assert.doesNotMatch(await text('main'), /Heslá adminov/);
});

test('sign in with Google: no name to pick, the owner is an admin and edits the accounts', options, async (t) => {
  const { page, click, text, idle } = await open(t, createWorld(SAMPLE));
  await page.getByRole('button', { name: 'Google' }).click();
  await idle();
  assert.strictEqual(await page.inputValue('#me'), 'Zimo');
  await click('Admin', 'nav');
  assert.match(await text('main'), /Termín a miesto/);
  await click('Zobraziť účty');
  assert.strictEqual(await page.inputValue('input[aria-label="E-mail: Zimo"]'), 'owner@example.com');
  await page.fill('input[aria-label="E-mail: Jana"]', 'jana@example.com');
  await page.locator('form', { has: page.getByLabel('E-mail: Jana') }).getByRole('button').click();
  await idle();
  assert.match(await text('.messages'), /Uložené: Jana/);
});

test('an unknown Google account still picks a name', options, async (t) => {
  const { page, as, text, idle } = await open(t, createWorld(SAMPLE), undefined, { sub: '5', email: 'cudzi@example.com' });
  await page.getByRole('button', { name: 'Google' }).click();
  await idle();
  assert.match(await text('.messages'), /nie je v zozname/);
  await as('Jana');
  assert.match(await text('main'), /HRÁ SA/);
});
