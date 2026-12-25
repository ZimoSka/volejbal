/** Reading the attendance tab. Rows are found by the labels in column A, dates by row 1. */

var ATTENDANCE_TAB = 'zapis sa a nic nemaz';
var LOG_TAB = 'Log';
var STATE_TAB = 'app_stav';
var ADMIN_TAB = 'Admini';
var STATUS_ROW = 4;
var FIRST_PERSON_ROW = 5;
var FIRST_DATE_COLUMN = 4;
var TOTAL_LABEL = 'Spolu hráčov';
var STATUS_NAME = 'Termín';

function openAttendance() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(ATTENDANCE_TAB);
  if (!sheet) throw new Error('Tab not found: ' + ATTENDANCE_TAB);
  return { book: book, sheet: sheet, zone: book.getSpreadsheetTimeZone() };
}

/** Reads the whole tab in one step and describes its rows and columns. */
function readGrid(ctx) {
  var range = ctx.sheet.getRange(1, 1, ctx.sheet.getLastRow(), ctx.sheet.getLastColumn());
  var shown = range.getDisplayValues();
  var header = ctx.sheet.getRange(1, 1, 1, range.getNumColumns()).getValues()[0];
  var grid = { shown: shown, people: [], guests: [], dates: [], totalRow: 0 };
  for (var r = FIRST_PERSON_ROW - 1; r < shown.length; r++) {
    var label = cleanText(shown[r][0]);
    if (label === TOTAL_LABEL) { grid.totalRow = r + 1; break; }
    if (!label) continue;
    (/^host\s*\d/i.test(label) ? grid.guests : grid.people).push({ name: label, row: r + 1 });
  }
  if (!grid.totalRow) throw new Error('Row not found: ' + TOTAL_LABEL);
  var seen = {};
  for (var c = FIRST_DATE_COLUMN - 1; c < header.length; c++) {
    if (!(header[c] instanceof Date)) continue;
    var day = Utilities.formatDate(header[c], ctx.zone, 'yyyy-MM-dd');
    seen[day] = (seen[day] || 0) + 1;
    var status = cleanText(shown[STATUS_ROW - 1][c]);
    grid.dates.push({
      key: seen[day] === 1 ? day : day + '#' + seen[day],
      day: day, column: c + 1, status: status, kind: dateKind(status)
    });
  }
  return grid;
}

/** {name: {dateKey: text}} for people, guests and the time row. */
function gridCells(grid) {
  var cells = {};
  var rows = grid.people.concat(grid.guests, [{ name: STATUS_NAME, row: STATUS_ROW }]);
  rows.forEach(function (person) {
    cells[person.name] = {};
    grid.dates.forEach(function (date) {
      cells[person.name][date.key] = String(grid.shown[person.row - 1][date.column - 1]).trim();
    });
  });
  return cells;
}

function today(ctx) {
  return Utilities.formatDate(new Date(), ctx.zone, 'yyyy-MM-dd');
}

function findDate(grid, key) {
  var found = grid.dates.filter(function (date) { return date.key === key; })[0];
  if (!found) throw new Error('Date not found: ' + key);
  return found;
}

function findPerson(list, name) {
  var found = list.filter(function (person) { return person.name === name; })[0];
  if (!found) throw new Error('Name not found: ' + name);
  return found;
}
