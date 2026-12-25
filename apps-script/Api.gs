/**
 * Web app for the page. Signing up needs no verification by design: the page sends the chosen name.
 * Admin actions need a key, see Auth.gs.
 * Replies are always JSON: {ok: true, data} or {ok: false, error}.
 */

var UPCOMING_LIMIT = 12;
var HISTORY_LIMIT = 200;

function doGet() {
  return reply(function () { return handle({ action: 'overview' }); });
}

function doPost(e) {
  return reply(function () { return handle(JSON.parse(e.postData.contents)); });
}

function reply(job) {
  var body;
  try {
    body = { ok: true, data: job() };
  } catch (error) {
    body = { ok: false, error: String(error.message || error) };
  }
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

function handle(request) {
  var action = ACTIONS[request.action];
  if (!action) throw new Error('Unknown action: ' + request.action);
  return withLock(function () {
    var ctx = openAttendance();
    if (request.action === 'history') return readHistory(ctx, request);
    if (action.owner) requireOwner(ctx, request);
    if (action.admin) requireAdmin(ctx, request);
    if (action.reply) return action.reply(ctx, request);
    var synced = syncSheet(ctx, 'tabuľka', '');
    if (request.action !== 'overview') {
      var actor = findPerson(synced.grid.people, request.actor).name;
      var noteChange = action.run(ctx, synced.grid, request);
      SpreadsheetApp.flush();
      synced = syncSheet(ctx, 'appka', actor, synced.state, noteChange);
    }
    return overview(ctx, synced.grid, synced.state);
  });
}

/** Functions from other files are wrapped, because Google may load this file before them. */
var ACTIONS = {
  overview: {},
  history: {},
  login: { reply: function (ctx, request) { return login(ctx, request); } },
  googleLogin: { reply: function (ctx, request) { return googleLogin(ctx, request); } },
  accounts: { reply: function (ctx, request) { return listAccounts(ctx, request); }, owner: true },
  setAccount: { reply: function (ctx, request) { return setAccount(ctx, request); }, owner: true },
  answer: { run: writeAnswer },
  addGuest: { run: addGuest },
  removeGuest: { run: removeGuest },
  setStatus: { run: setStatus, admin: true },
  addDate: { run: addDate, admin: true },
  addCottage: { run: addCottage, admin: true },
  setPassword: { run: function (ctx, grid, request) { setPassword(ctx, request); }, owner: true }
};

/** The last write wins. Returns the hover note before and after, for the log. */
function writeAnswer(ctx, grid, request) {
  var person = findPerson(grid.people, request.player);
  var date = findDate(grid, request.date);
  var cell = ctx.sheet.getRange(person.row, date.column);
  var hover = parseHover(cell.getNote());
  var written = formatAnswer(request.answer, request.note);
  cell.setValue(written.value);
  cell.setNote(formatHover(hover.number, written.hoverText));
  return { name: person.name, dateKey: date.key, value: written.value, oldNote: hover.text, newNote: written.hoverText };
}

function addGuest(ctx, grid, request) {
  var column = findDate(grid, request.date).column;
  var free = grid.guests.filter(function (slot) { return !cleanText(grid.shown[slot.row - 1][column - 1]); })[0];
  if (!free) throw new Error('GUESTS_FULL');
  ctx.sheet.getRange(free.row, column).setValue(formatGuest(request.guest, request.actor));
}

function removeGuest(ctx, grid, request) {
  var slot = findPerson(grid.guests, request.slot);
  ctx.sheet.getRange(slot.row, findDate(grid, request.date).column).clearContent();
}

/** status 'NEBUDE', or a time with an optional place. Sign-ups stay, so a cancelled date can be restored. */
function setStatus(ctx, grid, request) {
  var status = request.status === 'NEBUDE' ? 'NEBUDE' : formatStatus(request.time, request.place);
  ctx.sheet.getRange(STATUS_ROW, findDate(grid, request.date).column).setValue(status);
}

function addDate(ctx, grid, request) {
  var day = String(request.day || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Invalid date: ' + day);
  if (grid.dates.some(function (date) { return date.day === day; })) throw new Error('DATE_EXISTS');
  insertDate(ctx, grid, day, formatStatus(request.time, request.place));
}

function addCottage(ctx, grid, request) {
  var day = String(request.day || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || nearestFriday(day) !== day) throw new Error('NOT_FRIDAY');
  if (grid.dates.some(function (date) { return date.kind === 'cottage' && date.day === day; })) throw new Error('DATE_EXISTS');
  insertCottage(ctx, grid, day);
}

function readAdmins(ctx) {
  var tab = ctx.book.getSheetByName(ADMIN_TAB);
  return tab.getRange(1, 1, tab.getLastRow(), 1).getDisplayValues().slice(1)
    .map(function (row) { return cleanText(row[0]); }).filter(String);
}

function overview(ctx, grid, state) {
  var hidden = hiddenRows(ctx, grid);
  var from = today(ctx);
  var usual = gridTime(grid);
  var dates = grid.dates.filter(function (date) {
    return date.day >= from && (date.kind === 'cottage' || Date.now() < endOf(ctx, date, usual));
  }).slice(0, UPCOMING_LIMIT);
  var active = grid.people.filter(function (person) { return !hidden[person.row]; });
  var notes = readNotes(ctx, grid, dates);
  return {
    min: MIN_PLAYERS, max: MAX_PLAYERS,
    names: active.map(function (person) { return person.name; }),
    admins: readAdmins(ctx), friday: currentFriday(ctx, grid),
    dates: dates.map(function (date) { return describeDate(ctx, grid, state, date, notes, usual); })
  };
}

function describeDate(ctx, grid, state, date, notes, usual) {
  var when = parseStatus(date.status);
  var numbers = orderFor(grid, state, date.key);
  var players = [];
  grid.people.forEach(function (person) {
    var parsed = parseCell(grid.shown[person.row - 1][date.column - 1]);
    if (!parsed) return;
    var hover = parseHover(notes(person.row, date.column)).text;
    players.push({
      name: person.name, answer: parsed.answer, order: numbers[person.name] || null,
      note: [parsed.text, hover].filter(String).join(' · ')
    });
  });
  var guests = [];
  grid.guests.forEach(function (slot) {
    var parsed = parseCell(grid.shown[slot.row - 1][date.column - 1]);
    if (!parsed) return;
    var guest = parseGuestText(parsed.text);
    guests.push({
      slot: slot.name, name: guest.name, addedBy: guest.addedBy, answer: parsed.answer,
      since: ((state[slot.name] || {})[date.key] || {}).since || 0
    });
  });
  if (date.kind === 'cottage') players.forEach(function (player) { player.order = null; });
  guests.sort(function (a, b) { return a.since - b.since; });
  return {
    key: date.key, day: date.day, status: date.status, kind: date.kind,
    time: when.time, place: when.place, timeChanged: !!when.time && when.time !== usual,
    until: endOf(ctx, date, usual),
    total: Number(grid.shown[grid.totalRow - 1][date.column - 1]) || 0,
    players: players, guests: guests
  };
}

function readNotes(ctx, grid, dates) {
  if (!dates.length) return function () { return ''; };
  var first = dates[0].column;
  var width = dates[dates.length - 1].column - first + 1;
  var notes = ctx.sheet.getRange(1, first, grid.totalRow, width).getNotes();
  return function (row, column) { return notes[row - 1][column - first]; };
}

/** Hidden rows are people who no longer play. Asking Google for each row is slow, so the answer is cached. */
function hiddenRows(ctx, grid) {
  var cache = CacheService.getScriptCache();
  var key = 'hidden:' + grid.people.length + ':' + grid.totalRow;
  var stored = cache.get(key);
  if (stored) return JSON.parse(stored);
  var hidden = {};
  grid.people.forEach(function (person) { if (ctx.sheet.isRowHiddenByUser(person.row)) hidden[person.row] = true; });
  cache.put(key, JSON.stringify(hidden), 600);
  return hidden;
}

/** Newest first by time, because people sort the tab as they like. Optional filters: player, date. */
function readHistory(ctx, request) {
  var log = ctx.book.getSheetByName(LOG_TAB);
  var last = log.getLastRow();
  if (last < 2) return { entries: [] };
  var range = log.getRange(2, 1, last - 1, 7);
  var rows = range.getValues();
  // Google turns a logged "15:00" into a time, so texts are taken as they are shown.
  var shown = range.getDisplayValues();
  var order = rows.map(function (row, i) { return i; }).filter(function (i) { return rows[i][0] instanceof Date; })
    .sort(function (a, b) { return rows[b][0].getTime() - rows[a][0].getTime() || b - a; });
  var entries = [];
  for (var n = 0; n < order.length && entries.length < HISTORY_LIMIT; n++) {
    var i = order[n];
    var row = rows[i];
    var day = row[4] instanceof Date ? Utilities.formatDate(row[4], ctx.zone, 'yyyy-MM-dd') : String(row[4]);
    if (request.player && row[3] !== request.player) continue;
    if (request.date && day !== request.date) continue;
    if (row[3] === TOTAL_LABEL) continue;
    entries.push({
      time: row[0].getTime(), name: String(row[3]), day: day,
      oldValue: shown[i][5], newValue: shown[i][2], source: shown[i][6],
      // Rows of the original script have no source, and their "User" is an e-mail address, which stays out of the app.
      actor: shown[i][6] ? shown[i][1] : ''
    });
  }
  return { entries: entries };
}
