/* Slovak texts and formatting. No page elements here, so tests can load this file on its own. */
var VolejbalText = (function () {
  'use strict';

  var ANSWERS = { yes: 'Áno', likely: 'Skôr áno', unlikely: 'Skôr nie', no: 'Nie', undecided: 'Nevie', unclear: '' };
  var CODES = { 'a': 'Áno', 'a?': 'Skôr áno', 'n?': 'Skôr nie', 'n': 'Nie', '?': 'Nevie' };
  var DAYS = ['nedeľa', 'pondelok', 'utorok', 'streda', 'štvrtok', 'piatok', 'sobota'];
  var ERRORS = {
    GUESTS_FULL: 'Všetky miesta pre hostí sú obsadené.',
    ADMIN_ONLY: 'Toto môže urobiť iba admin.',
    GOOGLE_FAILED: 'Google prihlásenie sa nepodarilo overiť. Skús to znova.',
    INVALID_EMAIL: 'Toto nie je platná e-mailová adresa.',
    EMAIL_USED: 'Tento e-mail už má v tabuľke niekto iný.',
    WRONG_PASSWORD: 'Nesprávne heslo.',
    NO_PASSWORD: 'Heslo ešte nemáš nastavené. Nastaví ti ho vlastník tabuľky.',
    LOCKED: 'Príliš veľa zlých pokusov. Skús to znova o 15 minút.',
    NEED_LOGIN: 'Najprv sa over ako admin.',
    OWNER_ONLY: 'Heslá mení iba vlastník tabuľky.',
    SHORT_PASSWORD: 'Heslo musí mať aspoň 8 znakov.',
    NOT_FRIDAY: 'Chata sa začína v piatok. Vyber piatkový dátum.',
    DATE_EXISTS: 'Tento termín už v tabuľke je.',
    NETWORK: 'Nepodarilo sa spojiť s tabuľkou. Skontroluj internet a skús to znova.'
  };

  function parts(day) {
    var p = day.split('-');
    return { year: Number(p[0]), month: Number(p[1]), date: Number(p[2]) };
  }

  function shortDate(day) {
    var p = parts(day);
    return p.date + '.\u00a0' + p.month + '.';
  }

  function weekday(day) {
    var p = parts(day);
    return DAYS[new Date(p.year, p.month - 1, p.date).getDay()];
  }

  function longDate(day) {
    var name = weekday(day);
    return name.charAt(0).toUpperCase() + name.slice(1) + ' ' + shortDate(day);
  }

  /* 1 hráč, 2 to 4 hráči, 5 and more hráčov */
  function plural(count, one, few, many) {
    return count + ' ' + (count === 1 ? one : count > 1 && count < 5 ? few : many);
  }

  /* A cottage column is one night: 'Chata: noc piatok/sobota 1. 1.' */
  function night(day) {
    var p = parts(day);
    var next = DAYS[(new Date(p.year, p.month - 1, p.date).getDay() + 1) % 7];
    return 'Chata: noc ' + weekday(day) + '/' + next + ' ' + shortDate(day);
  }

  /* What a visitor needs to see first: {type, icon, title, detail}. The type is also the colour. */
  function gameState(date, min) {
    if (date.kind === 'cancelled') {
      var reason = date.status.toUpperCase() === 'NEBUDE' ? '' : ' (' + date.status + ')';
      return { type: 'off', icon: '✕', title: 'NEHRÁ SA', detail: 'Telocvičňa nie je k dispozícii' + reason };
    }
    if (date.kind === 'cottage') return { type: 'other', icon: '', title: 'CHATA', detail: 'Prihlasuje sa na každú noc zvlášť' };
    var gym = date.place ? 'Hrá sa v inej telocvični' : 'Telocvičňa je k dispozícii';
    if (date.total >= min) return { type: 'on', icon: '✓', title: 'HRÁ SA', detail: gym + ' a hráčov je dosť' };
    var missing = min - date.total;
    return {
      type: 'few', icon: '!', title: 'ZATIAĽ MÁLO ĽUDÍ',
      detail: gym + ', ' + (missing > 1 && missing < 5 ? 'chýbajú ' : 'chýba ') + plural(missing, 'hráč', 'hráči', 'hráčov')
    };
  }

  /* 'Iná telocvičňa: Karlovka · Iný čas: 17:00', or '' for the usual place and time. */
  function changes(date) {
    if (date.kind === 'other') return date.status;
    if (date.kind !== 'game') return '';
    return [date.place && 'Iná telocvičňa: ' + date.place, date.timeChanged && 'Iný čas: ' + date.time].filter(Boolean).join(' · ');
  }

  /* 'a, meškám' becomes 'Áno, meškám'. Anything typed differently is shown as written. */
  function cell(value) {
    var match = value.match(/^\s*([an]\??|\?)\s*(?:,\s*(.*))?$/i);
    if (!match) return value || 'prázdne';
    return CODES[match[1].toLowerCase()] + (match[2] ? ', ' + match[2] : '');
  }

  function stamp(milliseconds) {
    var d = new Date(milliseconds);
    var minutes = d.getMinutes();
    return d.getDate() + '. ' + (d.getMonth() + 1) + '. ' + d.getHours() + ':' + (minutes < 10 ? '0' : '') + minutes;
  }

  function error(code) {
    return ERRORS[code] || 'Nepodarilo sa to uložiť: ' + code;
  }

  return {
    ANSWERS: ANSWERS, shortDate: shortDate, longDate: longDate, night: night, plural: plural,
    gameState: gameState, changes: changes, cell: cell, stamp: stamp, error: error
  };
})();
