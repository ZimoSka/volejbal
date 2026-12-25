/** Keeps the date columns complete: the nearest Friday always has a column and every column has a date. */

var AUTOMATIC = 'automaticky';

/** Returns the grid, read again after a repair. Adds what was repaired to fixes, for the log. */
function repairDates(ctx, grid, state, fixes) {
  if (repairHeader(ctx, grid, state, fixes)) {
    SpreadsheetApp.flush();
    grid = readGrid(ctx);
  }
  var friday = nearestFriday(today(ctx));
  if (grid.dates.some(function (date) { return date.day === friday && date.kind !== 'cottage'; })) return grid;
  var status = usualTime(grid.dates.map(function (date) { return date.status; }));
  insertDate(ctx, grid, friday, status);
  fixes.push({ name: STATUS_NAME, dateKey: friday, oldValue: '', newValue: status });
  SpreadsheetApp.flush();
  return readGrid(ctx);
}

/**
 * Each date is a formula "previous + 7", so deleting a column leaves #REF! in all the later ones.
 * The first broken cell gets its date back as a plain value; the formulas after it then recover.
 */
function repairHeader(ctx, grid, state, fixes) {
  var header = grid.shown[0];
  var broken = -1;
  var count = 0;
  for (var c = FIRST_DATE_COLUMN - 1; c < header.length; c++) {
    if (String(header[c]).charAt(0) !== '#') continue;
    if (broken < 0) broken = c;
    count++;
  }
  if (broken < 0) return false;
  var previous = grid.dates.filter(function (date) { return date.column <= broken; }).slice(-1)[0];
  if (!previous) return false;
  // Known Fridays that the sheet no longer shows: first the deleted ones, then one for each broken column.
  // Only the weekly Fridays are formulas, so other dates cannot break.
  var shown = {};
  grid.dates.forEach(function (date) { shown[date.key] = true; });
  var lost = Object.keys(state[STATUS_NAME] || {}).filter(function (key) { return key > previous.key && !shown[key] && nearestFriday(key.slice(0, 10)) === key; }).sort();
  var day = lost[lost.length - count] || nearestFriday(addDays(previous.day, 1));
  ctx.sheet.getRange(1, broken + 1).setValue(day);
  fixes.push({ name: STATUS_NAME, dateKey: day, oldValue: header[broken], newValue: 'opravený dátum' });
  return true;
}

/** Changes made by a repair are logged as automatic, not as somebody's edit. */
function markFixes(changes, fixes) {
  fixes.forEach(function (fix) {
    var same = changes.filter(function (change) { return change.name === fix.name && change.dateKey === fix.dateKey; })[0];
    if (!same) changes.push(same = fix);
    same.source = AUTOMATIC;
  });
}

/** A cottage weekend: one column per night, Friday to Saturday and Saturday to Sunday. */
function insertCottage(ctx, grid, friday) {
  insertDate(ctx, grid, friday, 'AGO');
  SpreadsheetApp.flush();
  insertDate(ctx, readGrid(ctx), addDays(friday, 1), 'AGO');
}

/** Inserts a column in date order. Google keeps the "previous + 7" formulas pointing at the same dates. */
function insertDate(ctx, grid, day, status) {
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
  copyMerges(ctx, grid.totalRow, next && model.column >= column ? model.column + 1 : model.column, column);
  ctx.sheet.getRange(1, column).setValue(day);
  ctx.sheet.getRange(STATUS_ROW, column).setValue(status);
  // The usual total also covers the time row, where AGO starts with "a" and would count as a person.
  if (dateKind(status) === 'cottage') formula = '=COUNTIF(R' + FIRST_PERSON_ROW + 'C[0]:R[-1]C[0],"a*")';
  ctx.sheet.getRange(grid.totalRow, column).setFormulaR1C1(formula);
}

/** An inserted column does not get the merged cells of its neighbours, for example under the total. */
function copyMerges(ctx, totalRow, from, to) {
  ctx.sheet.getRange(1, from, totalRow, 1).getMergedRanges().forEach(function (merged) {
    if (merged.getNumColumns() === 1) ctx.sheet.getRange(merged.getRow(), to, merged.getNumRows(), 1).merge();
  });
}
