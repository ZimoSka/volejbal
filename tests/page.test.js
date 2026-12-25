'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createWorld, createServer, SAMPLE } = require('./dev-server');

let playwright = null;
try { playwright = require('playwright'); } catch (e) { /* the browser tests are skipped without Playwright */ }
const options = { skip: playwright ? false : 'Playwright is not installed' };

async function open(t, world, viewport = { width: 375, height: 740 }) {
  const server = createServer(world);
  await new Promise((resolve) => server.listen(0, resolve));
  const browser = await playwright.chromium.launch();
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (dialog) => dialog.accept());
  t.after(async () => { await browser.close(); server.close(); });
  await page.goto(`http://localhost:${server.address().port}/`);
  const idle = () => page.waitForFunction(() => !document.querySelector('.info'));
  await idle();
  return {
    page, errors, idle,
    as: (name) => page.selectOption('#me', name),
    click: async (name, scope = '.nearest') => { await page.locator(scope).getByRole('button', { name, exact: true }).click(); await idle(); },
    text: (selector) => page.locator(selector).innerText()
  };
}

test('pick a name, answer, add a note; the name is remembered', options, async (t) => {
  const world = createWorld(SAMPLE);
  const { page, as, click, text, idle, errors } = await open(t, world);
  assert.match(await text('#app'), /Kto si\?/);
  await as('Zimo');
  await click('Áno');
  assert.match(await text('.nearest'), /Si náhradník č\. 1\./);
  await page.fill('.nearest input[aria-label="Poznámka"]', 'prídem neskôr');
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

test('guests stand after all players and can be removed', options, async (t) => {
  const { page, as, click, text } = await open(t, createWorld(SAMPLE));
  await as('Jana');
  await page.fill('.nearest input[aria-label="Meno hosťa"]', 'Laura');
  await click('Pridať hosťa');
  assert.match(await text('.nearest .lists'), /Náhradníci[\s\S]*Miro \(hosť, zapísané: Eva\)[\s\S]*Laura \(hosť, zapísané: Jana\)/);
  await click('Odhlásiť hosťa Laura');
  assert.doesNotMatch(await text('.nearest .lists'), /Laura/);
});

test('further dates: quick sign-up, cancelled date, no admin tools for others', options, async (t) => {
  const { page, as, click, text } = await open(t, createWorld(SAMPLE, { 2: 'NEBUDE' }));
  await as('Dana');
  await click('Idem', '.row >> nth=0');
  assert.match(await text('.row >> nth=0'), /3 \/ 12[\s\S]*Áno/);
  assert.match(await text('.row >> nth=1'), /NEHRÁ SA/);
  assert.strictEqual(await page.locator('.admin').count(), 0);
});

test('admin on a computer: cancel, restore, new date', options, async (t) => {
  const { page, as, click, text } = await open(t, createWorld(SAMPLE), { width: 1280, height: 800 });
  await as('Zimo');
  assert.match(await text('.nearest'), /HRÁ SA/);
  await click('Nehrá sa');
  assert.match(await text('.nearest'), /NEHRÁ SA[\s\S]*Telocvičňa nie je k dispozícii/);
  await page.fill('.nearest input[type=time]', '16:30');
  await page.fill('.nearest input[aria-label="Iná telocvičňa"]', 'Karlovka');
  await click('Telocvičňa je k dispozícii');
  assert.match(await text('.nearest'), /o 16:30[\s\S]*ZMENA[\s\S]*Iná telocvičňa: Karlovka · Iný čas: 16:30/);
  await page.fill('#newDay', '2027-01-05');
  await click('Pridať', '.others');
  assert.match(await text('.row >> nth=0'), /Utorok 5\.\s1\./);
});

test('history shows who changed what', options, async (t) => {
  const { page, as, click, text, idle } = await open(t, createWorld(SAMPLE));
  await as('Jana');
  await click('Skôr nie');
  await click('História', 'nav');
  assert.match(await text('.history li >> nth=0'), /Jana na 1\.\s1\.\s+Áno → Skôr nie\s+cez appku/);
  await page.selectOption('#filter-player', 'Karol');
  await idle();
  assert.match(await text('.history li >> nth=0'), /Karol[\s\S]*Skôr áno, prídem 15:30/);
});

test('an unreachable backend is reported in words', options, async (t) => {
  const { page, as, click, text } = await open(t, createWorld(SAMPLE));
  await as('Jana');
  await page.route('**/api', (route) => route.abort());
  await click('Nie');
  assert.match(await text('.messages'), /Nepodarilo sa spojiť s tabuľkou/);
});
