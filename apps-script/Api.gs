/**
 * Web app for the page. There is no sign-in by design: the page sends the name chosen by the person.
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
    var synced = syncSheet(ctx, 'tabuľka', '');
    if (request.action !== 'overview') {
      if (action.admin) requireAdmin(ctx, request.actor);
      var actor = findPerson(synced.grid.people, request.actor).name;
      var noteChange = action.run(ctx, synced.grid, request);
      SpreadsheetApp.flush();
      synced = syncSheet(ctx, 'appka', actor, synced.state, noteChange);
    }
    return overview(ctx, synced.grid, synced.state);
  });
}

var ACTIONS = {
  overview: {},
  history: {},
  answer: { run: writeAnswer },
  addGuest: { run: addGuest },
  removeGuest: { run: removeGuest },
  setStatus: { run: setStatus, admin: true },
  addDate: { run: addDate, admin: true }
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

/** status: 'NEBUDE' or a time such as 15:00. Sign-ups stay, so a cancelled date can be restored. */
function setStatus(ctx, grid, request) {
  var status = cleanText(request.status, 40);
  if (!/^nebude/i.test(status) && !isTime(status)) throw new Error('Invalid status: ' + status);
  ctx.sheet.getRange(STATUS_ROW, findDate(grid, request.date).column).setValue(status);
}

function isTime(text) {
  var match = text.match(/^(\d{1,2}):(\d{2})$/);
  return !!match && Number(match[1]) < 24 && Number(match[2]) < 60;
}

/** Google keeps the "previous + 7" formulas of the other columns pointing at the same dates. */
function addDate(ctx, grid, request) {
  var day = String(request.day || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !isTime(cleanText(request.time))) throw new Error('Invalid date or time');
  if (grid.dates.some(function (date) { return date.day === day; })) throw new Error('DATE_EXISTS');
  var model = grid.dates.filter(function (date) {
    return ctx.sheet.getRange(grid.totalRow, date.column).getFormulaR1C1();
  }).slice(-1)[0];
  var formula = ctx.sheet.getRange(grid.totalRow, model.column).getFormulaR1C1();
  var next = grid.dates.filter(function (date) { return date.day > day; })[0];
  var column;
  if (next) {
    ctx.sheet.insertColumnBefore(next.column);
    column = next.column;
  } else {
    column = grid.dates[grid.dates.length - 1].column + 1;
    ctx.sheet.insertColumnAfter(column - 1);
  }
  var modelColumn = next && model.column >= column ? model.column + 1 : model.column;
  copyMerges(ctx, grid.totalRow, modelColumn, column);
  ctx.sheet.getRange(1, column).setValue(day);
  ctx.sheet.getRange(STATUS_ROW, column).setValue(cleanText(request.time));
  ctx.sheet.getRange(grid.totalRow, column).setFormulaR1C1(formula);
}

/** An inserted column does not get the merged cells of its neighbours, for example under the total. */
function copyMerges(ctx, totalRow, from, to) {
  ctx.sheet.getRange(1, from, totalRow, 1).getMergedRanges().forEach(function (merged) {
    if (merged.getNumColumns() === 1) ctx.sheet.getRange(merged.getRow(), to, merged.getNumRows(), 1).merge();
  });
}

function readAdmins(ctx) {
  var tab = ctx.book.getSheetByName(SETTINGS_TAB);
  return tab.getRange(1, 1, tab.getLastRow(), 1).getDisplayValues().slice(1)
    .map(function (row) { return cleanText(row[0]); }).filter(String);
}

function requireAdmin(ctx, actor) {
  if (readAdmins(ctx).indexOf(cleanText(actor)) < 0) throw new Error('ADMIN_ONLY');
}

function overview(ctx, grid, state) {
  var hidden = hiddenRows(ctx, grid);
  var from = today(ctx);
  var dates = grid.dates.filter(function (date) { return date.day >= from; }).slice(0, UPCOMING_LIMIT);
  var active = grid.people.filter(function (person) { return !hidden[person.row]; });
  var notes = readNotes(ctx, grid, dates);
  return {
    min: MIN_PLAYERS, max: MAX_PLAYERS,
    names: active.map(function (person) { return person.name; }),
    admins: readAdmins(ctx),
    dates: dates.map(function (date) { return describeDate(grid, state, date, notes); })
  };
}

function describeDate(grid, state, date, notes) {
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
  guests.sort(function (a, b) { return a.since - b.since; });
  return {
    key: date.key, day: date.day, status: date.status, kind: date.kind,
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

/** Newest first. Optional filters: player, date. */
function readHistory(ctx, request) {
  var log = ctx.book.getSheetByName(LOG_TAB);
  var last = log.getLastRow();
  if (last < 2) return { entries: [] };
  var range = log.getRange(2, 1, last - 1, 8);
  var rows = range.getValues();
  // Google turns a logged "15:00" into a time, so texts are taken as they are shown.
  var shown = range.getDisplayValues();
  var entries = [];
  for (var i = rows.length - 1; i >= 0 && entries.length < HISTORY_LIMIT; i--) {
    var row = rows[i];
    var day = row[4] instanceof Date ? Utilities.formatDate(row[4], ctx.zone, 'yyyy-MM-dd') : String(row[4]);
    if (request.player && row[3] !== request.player) continue;
    if (request.date && day !== request.date) continue;
    if (!(row[0] instanceof Date) || row[3] === TOTAL_LABEL) continue;
    entries.push({
      time: row[0].getTime(), name: String(row[3]), day: day,
      oldValue: shown[i][5], newValue: shown[i][2], source: shown[i][6], actor: shown[i][7]
    });
  }
  return { entries: entries };
}
