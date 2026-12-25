// Runs the page together with the real backend code on top of an in-memory sheet.
// Try it by hand with: node tests/dev-server.js, then open http://localhost:8080
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const { Sheet, loadBackend } = require('./fake-sheets');

const PASSWORD = 'skusobne heslo';
const WEB = path.join(__dirname, '..', 'web');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const NAMES = ['Zimo', 'Jana', 'Peter', 'Karol', 'Eva', 'Ivan', 'Lucia', 'Marek', 'Tomáš', 'Nina', 'Oto', 'Filip', 'Dana', 'Rudo', 'Soňa'];

/** Weekly dates from 2027-01-01; "today" is 2026-12-28. entries: [[name, column index, value]] */
function createWorld(entries = [], status = {}) {
  const days = Array.from({ length: 6 }, (_, i) => new Date(2027, 0, 1 + 7 * i));
  const blank = days.map(() => '');
  const rows = [['', '', '', ...days], ['', '', '', ...blank], ['', '', '', ...blank], ['', '', '', ...days.map((_, i) => status[i] || '15:00')]];
  NAMES.forEach((name) => rows.push([name, '', '', ...blank]));
  for (let i = 1; i <= 6; i++) rows.push([`Host${i} meno do pozn.`, '', '', ...blank]);
  rows.push(['', '', '', ...blank], ['Spolu hráčov', '', '', ...blank]);
  const main = new Sheet('zapis sa a nic nemaz', rows);
  days.forEach((_, i) => { main.cell(rows.length, 4 + i).formula = '=COUNTIF(R2C[0]:R49C[0],"a*")'; });
  const clock = { now: new Date(2026, 11, 28, 9, 0).getTime() };
  const { context } = loadBackend([main, new Sheet('Log')], clock);
  context.setup();
  context.savePassword('Zimo', PASSWORD);
  const type = (name, index, value) => {
    clock.now += 60000;
    main.cell(rows.findIndex((row) => row[0] === name) + 1, 4 + index).value = value;
    context.syncFromSheet();
  };
  entries.forEach((entry) => type(...entry));
  return { main, type, post: (body) => { clock.now += 60000; return context.doPost({ postData: { contents: body } }).text; } };
}

function createServer(world) {
  return http.createServer((request, response) => {
    if (request.method === 'POST') {
      let body = '';
      request.on('data', (chunk) => { body += chunk; });
      request.on('end', () => { response.setHeader('Content-Type', 'application/json'); response.end(world.post(body)); });
      return;
    }
    const name = path.basename(request.url.split('?')[0]) || 'index.html';
    if (name === 'config.js') { response.setHeader('Content-Type', 'text/javascript'); response.end("var VOLEJBAL_API = '/api'; var VOLEJBAL_GOOGLE_CLIENT = 'test-client';"); return; }
    const file = path.join(WEB, name);
    if (!fs.existsSync(file)) { response.statusCode = 404; response.end(); return; }
    response.setHeader('Content-Type', TYPES[path.extname(file)] + '; charset=utf-8');
    response.end(fs.readFileSync(file));
  });
}

const SAMPLE = NAMES.slice(1, 14).map((name) => [name, 0, 'a']).concat([['Karol', 0, 'a?, prídem 15:30'], ['Rudo', 0, 'n'], ['Host1 meno do pozn.', 0, 'a Miro (Eva)'], ['Jana', 1, 'a'], ['Peter', 1, 'a + Hana'], ['Eva', 1, 'n?'], ['Ivan', 1, '?']]);

module.exports = { PASSWORD, createWorld, createServer, SAMPLE };
if (require.main === module) createServer(createWorld(SAMPLE, { 2: 'NEBUDE', 3: 'AGO' })).listen(8080, () => console.log('http://localhost:8080'));
