/**
 * The heart of the backend. It compares the sheet with the last known state, logs every difference and
 * renumbers the affected dates. It never relies on the details of a single edit, so it does not matter
 * who changed the sheet, how, or whether Google reported the edit at all.
 */

var LOG_COLUMNS = ['Pôvodná hodnota', 'Odkiaľ'];

/** Runs one job at a time. It queues work, it never refuses an entry because of someone else's. */
function withLock(job) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    return job();
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

/**
 * source: 'appka' or 'tabuľka'; actor: the name chosen in the app. Call inside withLock.
 * known: the state from a sync earlier in the same run, which saves reading it again.
 * noteChange: see writeAnswer.
 */
function syncSheet(ctx, source, actor, known, noteChange) {
  var before = known || readState(ctx);
  var fixes = [];
  var grid = repairDates(ctx, readGrid(ctx), before, fixes);
  var now = Date.now();
  var result = diffStates(before, gridCells(grid), now);
  var lost = lostEntries(ctx, before, grid);
  result.changes = result.changes.concat(lost);
  markFixes(result.changes, fixes);
  addNoteToLog(result.changes, noteChange);
  if (result.changes.length) {
    appendLog(ctx, grid, result.changes, now, source, actor);
    renumber(ctx, grid, result.state, changedDates(ctx, grid, result.changes));
  }
  if (result.changes.length || lostKeys(before, grid).length) writeState(ctx, result.state);
  return { grid: grid, state: result.state, changes: result.changes };
}

/** Hover notes are not part of the compared cells, so an answer's note is added to its log entry here. */
function addNoteToLog(changes, noteChange) {
  if (!noteChange) return;
  var entry = changes.filter(function (change) {
    return change.name === noteChange.name && change.dateKey === noteChange.dateKey;
  })[0];
  if (!entry) {
    if (noteChange.oldNote === noteChange.newNote) return;
    entry = { name: noteChange.name, dateKey: noteChange.dateKey, oldValue: noteChange.value, newValue: noteChange.value };
    changes.push(entry);
  }
  if (noteChange.oldNote) entry.oldValue += ', ' + noteChange.oldNote;
  if (noteChange.newNote) entry.newValue += ', ' + noteChange.newNote;
}

/** Installable edit trigger. */
function onSheetEdited(e) {
  var tab = e && e.range ? e.range.getSheet().getName() : ATTENDANCE_TAB;
  if (tab !== ATTENDANCE_TAB) return;
  syncFromSheet();
}

/** Timer: catches every edit the trigger missed. */
function syncFromSheet() {
  withLock(function () { syncSheet(openAttendance(), 'tabuľka', ''); });
}

/** Dates whose column was deleted. They leave no changed cells behind, but the saved state must forget them. */
function lostKeys(before, grid) {
  return Object.keys(before[STATUS_NAME] || {}).filter(function (key) { return !hasDate(grid, key); });
}

function hasDate(grid, key) {
  return grid.dates.some(function (date) { return date.key === key; });
}

/** Log entries for a deleted column. Past dates are left out, so tidying up old columns does not flood the log. */
function lostEntries(ctx, before, grid) {
  var from = today(ctx);
  var changes = [];
  lostKeys(before, grid).forEach(function (key) {
    if (key.slice(0, 10) < from) return;
    Object.keys(before).forEach(function (name) {
      if (before[name][key]) changes.push({ name: name, dateKey: key, oldValue: before[name][key].value, newValue: 'zmazaný stĺpec' });
    });
  });
  return changes;
}

function changedDates(ctx, grid, changes) {
  var from = today(ctx);
  var keys = {};
  changes.forEach(function (change) { if (change.dateKey.slice(0, 10) >= from && hasDate(grid, change.dateKey)) keys[change.dateKey] = true; });
  return Object.keys(keys);
}

/** Writes the sign-up numbers into the hover notes. Texts in the notes stay. No colours are touched. */
function renumber(ctx, grid, state, dateKeys) {
  if (!grid.people.length) return;
  var first = grid.people[0].row;
  var height = grid.people[grid.people.length - 1].row - first + 1;
  dateKeys.forEach(function (key) {
    var date = findDate(grid, key);
    if (date.kind === 'cottage') return;
    var numbers = orderFor(grid, state, key);
    var range = ctx.sheet.getRange(first, date.column, height, 1);
    var notes = range.getNotes();
    var changed = false;
    grid.people.forEach(function (person) {
      var current = notes[person.row - first][0];
      var next = formatHover(numbers[person.name], parseHover(current).text);
      if (next !== current) { notes[person.row - first][0] = next; changed = true; }
    });
    if (changed) range.setNotes(notes);
  });
}

function orderFor(grid, state, dateKey) {
  var entries = [];
  grid.people.forEach(function (person) {
    var cell = (state[person.name] || {})[dateKey];
    if (cell && cell.since) entries.push({ name: person.name, row: person.row, since: cell.since });
  });
  return buildOrder(entries);
}

/** Columns A to E keep the meaning they had in the original script. "User" is the name chosen in the app; for an edit in the sheet it stays empty. */
function appendLog(ctx, grid, changes, now, source, actor) {
  var log = ctx.book.getSheetByName(LOG_TAB);
  ensureRows(log, log.getLastRow() + changes.length);
  var time = new Date(now);
  var rows = changes.map(function (change) {
    return [time, change.source ? '' : actor || '', change.newValue, change.name, change.dateKey.slice(0, 10), change.oldValue, change.source || source];
  });
  log.getRange(log.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

function ensureRows(tab, count) {
  var missing = count - tab.getMaxRows();
  if (missing > 0) tab.insertRowsAfter(tab.getMaxRows(), missing + 200);
}

/** The state tab has one row per filled cell: name, date key, value, time of the sign-up. */
function readState(ctx) {
  var tab = ctx.book.getSheetByName(STATE_TAB);
  if (!tab) throw new Error('Run setup first');
  var state = {};
  tab.getDataRange().getValues().slice(1).forEach(function (row) {
    var name = String(row[0]);
    if (!name) return;
    state[name] = state[name] || {};
    if (row[1]) state[name][String(row[1])] = { value: String(row[2]), since: Number(row[3]) || 0 };
  });
  return state;
}

function writeState(ctx, state) {
  var rows = [['name', 'date', 'value', 'since']];
  Object.keys(state).forEach(function (name) {
    rows.push([name, '', '', '']);
    Object.keys(state[name]).forEach(function (key) {
      rows.push([name, key, state[name][key].value, state[name][key].since || '']);
    });
  });
  var tab = ctx.book.getSheetByName(STATE_TAB);
  ensureRows(tab, rows.length);
  var filled = tab.getLastRow();
  while (rows.length < filled) rows.push(['', '', '', '']);
  tab.getRange(1, 1, rows.length, 4).setNumberFormat('@').setValues(rows);
}
