// Minimal in-memory stand-in for the Google services the backend uses.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const pad = (n) => String(n).padStart(2, '0');
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

class Cell { constructor(value = '') { this.value = value; this.note = ''; this.formula = ''; } }

class Sheet {
  constructor(name, rows = [], maxRows = 1000) {
    this.name = name; this.maxRows = maxRows; this.hiddenRows = new Set(); this.hidden = false;
    this.cells = rows.map((row) => row.map((v) => new Cell(v)));
    this.colourWrites = 0;
  }
  cell(r, c) {
    if (r > this.maxRows) throw new Error('Row out of bounds: ' + r);
    while (this.cells.length < r) this.cells.push([]);
    const row = this.cells[r - 1];
    while (row.length < c) row.push(new Cell());
    return row[c - 1];
  }
  getName() { return this.name; }
  getMaxRows() { return this.maxRows; }
  insertRowsAfter(_after, count) { this.maxRows += count; }
  getLastRow() { for (let r = this.cells.length; r; r--) if (this.cells[r - 1].some((c) => c.value !== '')) return r; return 0; }
  getLastColumn() { return Math.max(0, ...this.cells.map((row) => { for (let c = row.length; c; c--) if (row[c - 1].value !== '') return c; return 0; })); }
  getRange(r, c, h = 1, w = 1) { return new Range(this, r, c, h, w); }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  clearContents() { this.cells = []; }
  getProtections() { return this.protection ? [this.protection] : []; }
  /** Like Google: after protect() everybody who can edit the file is still an editor, until removed. */
  protect() {
    const p = this.protection = { editors: ['everybody'], setDescription: () => p, getEditors: () => p.editors.slice(), removeEditors: (list) => { p.editors = p.editors.filter((e) => !list.includes(e)); } };
    return p;
  }
  hideSheet() { this.hidden = true; return this; }
  isRowHiddenByUser(r) { return this.hiddenRows.has(r); }
  insertColumnBefore(c) { this.cells.forEach((row) => { while (row.length < c - 1) row.push(new Cell()); row.splice(c - 1, 0, new Cell()); }); }
  insertColumnAfter(c) { this.insertColumnBefore(c + 1); }
}

class Range {
  constructor(sheet, r, c, h, w) { Object.assign(this, { sheet, r, c, h, w }); this.each((cell) => cell); }
  each(fn) { const out = []; for (let i = 0; i < this.h; i++) { const row = []; for (let j = 0; j < this.w; j++) row.push(fn(this.sheet.cell(this.r + i, this.c + j), i, j)); out.push(row); } return out; }
  getSheet() { return this.sheet; }
  getRow() { return this.r; }
  getNumRows() { return this.h; }
  /** Merged areas of one column, remembered on their first cell. */
  getMergedRanges() { const out = []; this.each((c, i, j) => { if (c.merged) out.push(this.sheet.getRange(this.r + i, this.c + j, c.merged, 1)); }); return out; }
  merge() { this.sheet.cell(this.r, this.c).merged = this.h; return this; }
  getNumColumns() { return this.w; }
  /** The only formula the backend copies is the total: =COUNTIF(..."a*") with an optional + n. */
  read(c, j) {
    const count = /^=COUNTIF\(.*\)(?:\s*\+\s*(\d+))?$/.exec(c.formula);
    if (!count) return c.value;
    const column = this.sheet.cells.slice(/R5C/.test(c.formula) ? 4 : 1).map((row) => row[this.c + j - 1]).filter((x) => x && x !== c && /^a/i.test(x.value));
    return column.length + Number(count[1] || 0);
  }
  getValues() { return this.each((c, i, j) => this.read(c, j)); }
  getValue() { return this.getValues()[0][0]; }
  getDisplayValues() { return this.each((c, i, j) => { const v = this.read(c, j); return Object.prototype.toString.call(v) === '[object Date]' ? isoDay(v) : String(v); }); }
  getDisplayValue() { return this.getDisplayValues()[0][0]; }
  setValues(rows) { if (rows.length !== this.h || rows[0].length !== this.w) throw new Error('Size mismatch'); this.each((c, i, j) => { c.value = rows[i][j]; }); return this; }
  setValue(v) { this.each((c) => { c.value = /^\d{4}-\d\d-\d\d$/.test(v) ? new Date(v + 'T00:00:00') : v; }); return this; }
  clearContent() { return this.setValue(''); }
  getNotes() { return this.each((c) => c.note); }
  getNote() { return this.getNotes()[0][0]; }
  setNotes(rows) { this.each((c, i, j) => { c.note = rows[i][j]; }); return this; }
  setNote(n) { this.each((c) => { c.note = n; }); return this; }
  getFormulaR1C1() { return this.sheet.cell(this.r, this.c).formula; }
  setFormulaR1C1(f) { const c = this.sheet.cell(this.r, this.c); c.formula = f; c.value = 0; return this; }
  setNumberFormat() { return this; }
  setFontColor() { this.sheet.colourWrites++; return this; }
  setBackground() { this.sheet.colourWrites++; return this; }
}

/** Loads the backend into its own context, on top of the given tabs. */
function loadBackend(sheets, clock) {
  const triggers = [];
  const cache = new Map();
  const properties = new Map();
  const book = {
    getSheetByName: (name) => sheets.find((s) => s.name === name) || null,
    insertSheet: (name) => { const s = new Sheet(name); sheets.push(s); return s; },
    deleteSheet: (sheet) => { sheets.splice(sheets.indexOf(sheet), 1); },
    getNumSheets: () => sheets.length,
    getSpreadsheetTimeZone: () => 'Europe/Paris'
  };
  const trigger = (handler) => ({ getHandlerFunction: () => handler });
  const builder = (handler) => {
    const b = { create: () => triggers.push(trigger(handler)) };
    ['forSpreadsheet', 'onEdit', 'timeBased', 'everyMinutes'].forEach((m) => { b[m] = () => b; });
    return b;
  };
  let locked = false;
  const context = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => book, ProtectionType: { SHEET: 'SHEET' }, flush: () => {} },
    LockService: { getScriptLock: () => ({ waitLock: () => { if (locked) throw new Error('Nested lock'); locked = true; }, releaseLock: () => { locked = false; } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) || null, put: (k, v) => cache.set(k, v), remove: (k) => cache.delete(k) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => properties.get(k) || null, setProperty: (k, v) => properties.set(k, v), deleteProperty: (k) => properties.delete(k) }) },
    ScriptApp: { getProjectTriggers: () => triggers.slice(), deleteTrigger: (t) => triggers.splice(triggers.indexOf(t), 1), newTrigger: builder },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text) => ({ text, setMimeType() { return this; } }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'Owner@example.com' }) },
    UrlFetchApp: { fetch: () => ({ getContentText: () => JSON.stringify({ keys: [GOOGLE.jwk] }) }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, computeDigest: (name, text) => [...new Int8Array(crypto.createHash(name).update(text).digest())],
      base64DecodeWebSafe: (text) => [...new Int8Array(Buffer.from(text, 'base64url'))], newBlob: (bytes) => ({ getDataAsString: () => Buffer.from(bytes).toString('utf8') }),
      formatDate: (d) => isoDay(d), parseDate: (text) => new Date(text.replace(/ (\d):/, ' 0$1:').replace(' ', 'T')), getUuid: () => crypto.randomUUID(), Charset: { UTF_8: 'utf8' },
      computeHmacSha256Signature: (text, key) => crypto.createHmac('sha256', key).update(text).digest(),
      base64EncodeWebSafe: (bytes) => bytes.toString('base64url')
    }
  });
  const dir = path.join(__dirname, '..', 'apps-script');
  fs.readdirSync(dir).filter((f) => f.endsWith('.gs')).forEach((f) => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), context, { filename: f }));
  // The backend must see the test's clock and the same Date class as the fake cells.
  class FakeDate extends Date { constructor(...a) { if (a.length) super(...a); else super(clock.now); } static now() { return clock.now; } static [Symbol.hasInstance](v) { return Object.prototype.toString.call(v) === '[object Date]'; } }
  context.Date = FakeDate;
  context.GOOGLE_CLIENT_ID = GOOGLE.clientId;
  return { context, triggers, properties, cache };
}

/** Stands in for Google: signs tokens the way Google does. */
const pair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const GOOGLE = { clientId: 'test-client', jwk: { ...pair.publicKey.export({ format: 'jwk' }), kid: 'k1' } };
function googleToken(claims, header = {}) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const text = encode({ alg: 'RS256', kid: 'k1', ...header }) + '.' + encode({ iss: 'https://accounts.google.com', aud: GOOGLE.clientId, email_verified: true, exp: 4102444800, ...claims });
  return text + '.' + crypto.sign('sha256', Buffer.from(text), pair.privateKey).toString('base64url');
}

module.exports = { googleToken, Sheet, loadBackend };
