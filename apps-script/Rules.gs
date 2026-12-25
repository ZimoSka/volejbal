/**
 * Pure rules: how a cell is read and written, and how the order is built.
 * Nothing here touches the spreadsheet, so all of it is covered by tests/.
 */

var ANSWERS = { YES: 'yes', LIKELY: 'likely', UNLIKELY: 'unlikely', NO: 'no', UNDECIDED: 'undecided', UNCLEAR: 'unclear' };
var CELL_CODES = { yes: 'a', likely: 'a?', unlikely: 'n?', no: 'n' };
var MAX_PLAYERS = 12;
var MIN_PLAYERS = 8;

function cleanText(value, maxLength) {
  return String(value === null || value === undefined ? '' : value).replace(/\s+/g, ' ').trim().slice(0, maxLength || 80);
}

/** Reads a cell. Returns null for an empty one, otherwise {answer, text}; text is the note or the guest's name. */
function parseCell(raw) {
  var value = cleanText(raw, 200);
  if (!value) return null;
  var word = value.match(/^(áno|ano|nie)(?![0-9a-záäčďéíĺľňóôŕšťúýž])/i);
  var code = word ? word[0] : (value.match(/^[an]/i) || [''])[0];
  if (!code) {
    if (value.charAt(0) === '?') return { answer: ANSWERS.UNDECIDED, text: stripSeparator(value.slice(1)) };
    return { answer: ANSWERS.UNCLEAR, text: value };
  }
  var positive = /^[aá]/i.test(code);
  var rest = value.slice(code.length);
  var unsure = /^\s*\?/.test(rest);
  if (unsure) rest = rest.replace(/^\s*\?/, '');
  var answer = positive ? (unsure ? ANSWERS.LIKELY : ANSWERS.YES) : (unsure ? ANSWERS.UNLIKELY : ANSWERS.NO);
  return { answer: answer, text: stripSeparator(rest) };
}

function stripSeparator(text) {
  return text.replace(/^[\s,;:_.\-–]+/, '').trim();
}

function takesPlace(parsed) {
  return !!parsed && (parsed.answer === ANSWERS.YES || parsed.answer === ANSWERS.LIKELY);
}

/**
 * What to write for a player's answer. A note on a "no" goes to the hover note, because the sheet
 * colours every cell that contains the letter "a" green.
 */
function formatAnswer(answer, note) {
  var code = CELL_CODES[answer];
  if (!code) throw new Error('Unknown answer: ' + answer);
  var text = cleanText(note, 80);
  var positive = answer === ANSWERS.YES || answer === ANSWERS.LIKELY;
  return { value: positive && text ? code + ', ' + text : code, hoverText: positive ? '' : text };
}

function formatGuest(name, addedBy) {
  var guest = cleanText(name, 40);
  if (!guest) throw new Error('Guest name is missing');
  return 'a ' + guest + (addedBy ? ' (' + cleanText(addedBy, 40) + ')' : '');
}

function parseGuestText(text) {
  var match = text.match(/^(.*?)\s*\(([^()]*)\)$/);
  return match ? { name: match[1], addedBy: match[2] } : { name: text, addedBy: '' };
}

/** The hover note holds the sign-up number on its first line and, optionally, a text below it. */
function parseHover(note) {
  var match = String(note || '').match(/^\s*(\d+)(?:\.0+)?\s*(?:\n([\s\S]*))?$/);
  if (match) return { number: Number(match[1]), text: (match[2] || '').trim() };
  return { number: null, text: String(note || '').trim() };
}

function formatHover(number, text) {
  if (!number) return text || '';
  return text ? number + '\n' + text : String(number);
}

/** entries: [{name, row, since}] that take a place. Earlier time first, then the row. Returns {name: number}. */
function buildOrder(entries) {
  var numbers = {};
  entries.slice().sort(function (a, b) {
    return (a.since - b.since) || (a.row - b.row);
  }).forEach(function (entry, index) { numbers[entry.name] = index + 1; });
  return numbers;
}

/** "NEBUDE v MD" means that the game is on, only not in the usual gym (MD = Mlynská Dolina). */
var PLAYED_ELSEWHERE = /^nebude\s+v\s+(\S.*)$/i;

/**
 * Splits the time row: "17:00 Karlovka" is {time: '17:00', place: 'Karlovka'}. A place is written only
 * when it is not the usual gym. The time goes first, because the sheet's total also counts cells of this
 * row that start with "a".
 */
function parseStatus(status) {
  var match = cleanText(status).match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?[\s,]*(.*)$/);
  if (match) return { time: match[1] + ':' + match[2], place: match[3] };
  var elsewhere = cleanText(status).match(PLAYED_ELSEWHERE);
  return { time: '', place: elsewhere ? 'nie v ' + elsewhere[1] : '' };
}

function formatStatus(time, place) {
  var match = cleanText(time).match(/^(\d{1,2}):(\d{2})$/);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) throw new Error('Invalid time: ' + time);
  var where = cleanText(place, 40);
  return Number(match[1]) + ':' + match[2] + (where ? ' ' + where : '');
}

/** The most frequent start time. A date with another time is announced as a change. */
function usualTime(statuses) {
  var counts = {};
  var best = '15:00';
  statuses.forEach(function (status) {
    var time = parseStatus(status).time;
    if (!time) return;
    counts[time] = (counts[time] || 0) + 1;
    if (counts[time] > (counts[best] || 0)) best = time;
  });
  return best;
}

/** Days are texts such as 2027-01-31. */
function addDays(day, count) {
  var p = day.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2] + count)).toISOString().slice(0, 10);
}

/** Today, if it is Friday. */
function nearestFriday(day) {
  return addDays(day, (5 - new Date(day + 'T00:00:00Z').getUTCDay() + 7) % 7);
}

/** Kind of a date, from the text in the time row. */
function dateKind(status) {
  var text = cleanText(status);
  if (PLAYED_ELSEWHERE.test(text)) return 'game';
  if (/^nebude/i.test(text)) return 'cancelled';
  if (/^ago/i.test(text)) return 'cottage';
  return /^\d{1,2}[:.]\d{2}/.test(text) || !text ? 'game' : 'other';
}

/**
 * Compares two states. A state is {name: {dateKey: {value, since}}}.
 * Returns the new state and the list of changes. "since" survives as long as the person keeps a place.
 */
function diffStates(before, cells, now) {
  var after = {};
  var changes = [];
  var renames = findRename(before, cells);
  Object.keys(cells).forEach(function (name) {
    var old = before[renames[name] || name] || {};
    after[name] = {};
    if (renames[name]) changes.push({ name: name, dateKey: '', oldValue: renames[name], newValue: name });
    Object.keys(cells[name]).forEach(function (dateKey) {
      var value = cells[name][dateKey];
      var previous = old[dateKey] || { value: '', since: 0 };
      if (value !== previous.value) changes.push({ name: name, dateKey: dateKey, oldValue: previous.value, newValue: value });
      if (!value) return;
      var since = 0;
      if (takesPlace(parseCell(value))) since = takesPlace(parseCell(previous.value)) && previous.since ? previous.since : now;
      after[name][dateKey] = { value: value, since: since };
    });
  });
  return { state: after, changes: changes };
}

/** One name gone and one new in the same step is a renamed row, not fifty sign-offs and sign-ups. */
function findRename(before, cells) {
  var gone = Object.keys(before).filter(function (name) { return !cells[name]; });
  var added = Object.keys(cells).filter(function (name) { return !before[name]; });
  var renames = {};
  if (gone.length === 1 && added.length === 1) {
    var old = before[gone[0]];
    var fresh = cells[added[0]];
    var keys = Object.keys(old);
    if (keys.length && keys.every(function (key) { return fresh[key] === old[key].value; })) renames[added[0]] = gone[0];
  }
  return renames;
}
