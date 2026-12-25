/** Run once by hand after installing the code. It is safe to run again. */
function setup() {
  withLock(function () {
    var ctx = openAttendance();
    prepareTabs(ctx);
    if (ctx.book.getSheetByName(STATE_TAB).getLastRow() < 2) seedState(ctx);
  });
  installTriggers();
}

function prepareTabs(ctx) {
  var log = ctx.book.getSheetByName(LOG_TAB) || ctx.book.insertSheet(LOG_TAB, ctx.book.getNumSheets());
  if (!log.getRange(1, 1).getValue()) log.getRange(1, 1, 1, 5).setValues([['Datum', 'User', 'co zapisal', 'Prihlaseny', 'Termín']]);
  log.getRange(1, 6, 1, LOG_COLUMNS.length).setValues([LOG_COLUMNS]);
  if (!ctx.book.getSheetByName(STATE_TAB)) ctx.book.insertSheet(STATE_TAB, ctx.book.getNumSheets()).hideSheet();
  if (!ctx.book.getSheetByName(SETTINGS_TAB)) {
    ctx.book.insertSheet(SETTINGS_TAB, ctx.book.getNumSheets()).getRange(1, 1, 2, 1).setValues([['Admini'], ['Zimo']]);
  }
}

/** Existing sign-ups keep the order of their current numbers; those without one follow in row order. */
function seedState(ctx) {
  var grid = readGrid(ctx);
  var start = Date.now() - 1000000;
  var state = diffStates({}, gridCells(grid), start).state;
  var last = grid.people[grid.people.length - 1].row;
  var notes = ctx.sheet.getRange(1, 1, last, ctx.sheet.getLastColumn()).getNotes();
  grid.people.forEach(function (person) {
    grid.dates.forEach(function (date) {
      var cell = state[person.name][date.key];
      if (!cell || !cell.since) return;
      cell.since = start + (parseHover(notes[person.row - 1][date.column - 1]).number || 500) * 1000;
    });
  });
  writeState(ctx, state);
  var from = today(ctx);
  renumber(ctx, grid, state, grid.dates.filter(function (date) { return date.day >= from; }).map(function (date) { return date.key; }));
}

function installTriggers() {
  var handlers = ['onSheetEdited', 'syncFromSheet'];
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (handlers.indexOf(trigger.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger('onSheetEdited').forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet()).onEdit().create();
  ScriptApp.newTrigger('syncFromSheet').timeBased().everyMinutes(5).create();
}
