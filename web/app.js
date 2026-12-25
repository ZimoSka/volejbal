/*
 * The page. It keeps the last data in memory, redraws everything after each change and never decides
 * about order or places itself: that comes from the backend.
 * Written without recent browser features on purpose, because one admin's browser version is unknown.
 */
(function () {
  'use strict';

  var T = VolejbalText;
  var MAIN_ANSWERS = ['yes', 'no'];
  var RARE_ANSWERS = ['likely', 'unlikely'];
  var ANSWER_KEYS = MAIN_ANSWERS.concat(RARE_ANSWERS);
  var TIMEOUT_MS = 40000;
  var root = document.getElementById('app');

  var ui = {
    data: load('volejbal.data'), me: load('volejbal.name') || '', view: 'dates',
    open: {}, drafts: {}, busy: '', pending: null, message: '', failed: false, history: null, filter: { player: '', date: '' }
  };

  /* ---------- storage and server ---------- */

  function load(key) {
    try { return JSON.parse(window.localStorage.getItem(key)); } catch (e) { return null; }
  }

  function save(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode: works without memory */ }
  }

  /* No Google account is sent (credentials: omit). A plain text body avoids a preflight request. */
  function call(request) {
    var timeout = new Promise(function (resolve, reject) {
      setTimeout(function () { reject(new Error('NETWORK')); }, TIMEOUT_MS);
    });
    var answer = fetch(VOLEJBAL_API, { method: 'POST', credentials: 'omit', body: JSON.stringify(request) })
      .then(function (response) { return response.json(); })
      .catch(function () { throw new Error('NETWORK'); });
    return Promise.race([answer, timeout]).then(function (body) {
      if (!body.ok) throw new Error(body.error);
      return body.data;
    });
  }

  function send(request, busyText, done) {
    if (ui.busy) return;
    ui.busy = busyText;
    ui.message = '';
    draw();
    call(request).then(function (data) {
      ui.busy = '';
      ui.pending = null;
      ui.failed = false;
      if (request.action === 'history') {
        ui.history = data.entries;
      } else {
        ui.data = data;
        save('volejbal.data', data);
      }
      if (done) done();
      draw();
    }, function (error) {
      ui.busy = '';
      ui.pending = null;
      ui.failed = true;
      ui.message = T.error(error.message);
      draw();
    });
  }

  function change(action, fields, done) {
    var request = { action: action, actor: ui.me };
    Object.keys(fields).forEach(function (key) { request[key] = fields[key]; });
    send(request, 'Ukladám…', done);
  }

  function refresh() { send({ action: 'overview' }, 'Aktualizujem…'); }

  function loadHistory() {
    send({ action: 'history', player: ui.filter.player, date: ui.filter.date }, 'Načítavam históriu…');
  }

  /* ---------- small helpers ---------- */

  /* h('button', {class: 'x', onclick: fn}, 'text', node, [nodes]) */
  function h(tag, attributes) {
    var node = document.createElement(tag);
    Object.keys(attributes || {}).forEach(function (key) {
      var value = attributes[key];
      if (value === false || value === null || value === undefined) return;
      if (key.slice(0, 2) === 'on') node.addEventListener(key.slice(2), value);
      else if (key === 'value') node.value = value;
      else node.setAttribute(key, value === true ? '' : value);
    });
    add(node, Array.prototype.slice.call(arguments, 2));
    return node;
  }

  function add(node, children) {
    children.forEach(function (child) {
      if (Array.isArray(child)) add(node, child);
      else if (child || child === 0) node.appendChild(typeof child === 'object' ? child : document.createTextNode(String(child)));
    });
  }

  function button(label, className, onclick, extra) {
    var attributes = { type: 'button', 'class': className, onclick: onclick, disabled: !!ui.busy };
    Object.keys(extra || {}).forEach(function (key) { attributes[key] = extra[key]; });
    return h('button', attributes, label);
  }

  /* An input whose text survives a redraw. */
  function field(key, initial, attributes) {
    var value = ui.drafts[key] === undefined ? initial : ui.drafts[key];
    var all = { id: key, value: value, disabled: !!ui.busy, oninput: function (e) { ui.drafts[key] = e.target.value; } };
    Object.keys(attributes).forEach(function (name) { all[name] = attributes[name]; });
    return h('input', all);
  }

  function select(attributes, options, chosen) {
    var node = h('select', attributes, options.map(function (option) {
      return h('option', { value: option[0] }, option[1]);
    }));
    node.value = chosen;
    return node;
  }

  function isAdmin() { return ui.data.admins.indexOf(ui.me) >= 0; }

  function mine(date) {
    return date.players.filter(function (player) { return player.name === ui.me; })[0] || null;
  }

  function takesPlace(entry) { return entry.answer === 'yes' || entry.answer === 'likely'; }

  function byOrder(a, b) { return a.order - b.order; }

  /* ---------- actions ---------- */

  function answer(date, key) {
    if (ui.busy) return;
    ui.pending = { date: date.key, answer: key };
    var draftKey = 'note:' + date.key;
    var before = mine(date);
    var note = ui.drafts[draftKey];
    if (note === undefined) {
      /* An old note stays only when the answer stays on the same side. */
      note = before && takesPlace(before) === takesPlace({ answer: key }) ? before.note : '';
    }
    change('answer', { player: ui.me, date: date.key, answer: key, note: note }, function () { delete ui.drafts[draftKey]; });
  }

  function addGuest(date) {
    var key = 'guest:' + date.key;
    var name = (ui.drafts[key] || '').trim();
    if (!name) return;
    change('addGuest', { date: date.key, guest: name }, function () { delete ui.drafts[key]; });
  }

  function removeGuest(date, guest) {
    if (window.confirm('Odhlásiť hosťa ' + guest.name + '?')) change('removeGuest', { date: date.key, slot: guest.slot });
  }

  function cancel(date) {
    if (!window.confirm('Naozaj sa ' + T.longDate(date.day) + ' nehrá?')) return;
    change('setStatus', { date: date.key, status: 'NEBUDE' }, function () { forgetTerms(date); });
  }

  function saveTerms(date, time, place) {
    change('setStatus', { date: date.key, time: time, place: place }, function () { forgetTerms(date); });
  }

  function forgetTerms(date) {
    delete ui.drafts['time:' + date.key];
    delete ui.drafts['place:' + date.key];
  }

  function addDate() {
    var day = ui.drafts.newDay || '';
    var time = ui.drafts.newTime || '15:00';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{1,2}:\d{2}$/.test(time)) {
      ui.message = 'Zadaj dátum v tvare 2027-01-31 a čas v tvare 15:00.';
      ui.failed = false;
      draw();
      return;
    }
    change('addDate', { day: day, time: time }, function () {
      ui.drafts.newDay = undefined;
      ui.drafts.newTime = undefined;
      ui.open[day] = true;
    });
  }

  function chooseName(name) {
    ui.me = name;
    ui.drafts = {};
    save('volejbal.name', name);
    draw();
  }

  /* ---------- drawing ---------- */

  function draw() {
    var focused = document.activeElement && document.activeElement.id;
    var page = [];
    if (ui.data) {
      if (ui.data.names.indexOf(ui.me) < 0) ui.me = '';
      page = [header(), messages(), ui.me ? (ui.view === 'history' ? history() : dates()) : welcome()];
    } else {
      page = [h('h1', {}, 'Volejbal'), messages()];
    }
    root.innerHTML = '';
    add(root, page);
    if (focused && document.getElementById(focused)) document.getElementById(focused).focus();
  }

  function messages() {
    return h('div', { 'class': 'messages', role: 'status' },
      ui.busy && h('p', { 'class': 'info' }, ui.busy),
      ui.message && h('p', { 'class': 'error' }, ui.message, ui.failed && button('Načítať znova', 'link', refresh)));
  }

  function nameSelect() {
    var options = [['', 'Vyber svoje meno']].concat(ui.data.names.slice().sort(function (a, b) {
      return a.localeCompare(b, 'sk');
    }).map(function (name) { return [name, name]; }));
    return select({ id: 'me', 'aria-label': 'Tvoje meno', onchange: function (e) { chooseName(e.target.value); } }, options, ui.me);
  }

  function header() {
    if (!ui.me) return h('header', {}, h('h1', {}, 'Volejbal'));
    function tab(view, label) {
      return button(label, 'tab' + (ui.view === view ? ' active' : ''), function () {
        ui.view = view;
        if (view === 'history') loadHistory(); else draw();
      }, { 'aria-pressed': ui.view === view ? 'true' : 'false' });
    }
    return h('header', {}, h('h1', {}, 'Volejbal'), nameSelect(),
      h('nav', {}, tab('dates', 'Termíny'), tab('history', 'História'),
        button('Obnoviť', 'tab right', ui.view === 'history' ? loadHistory : refresh)));
  }

  function welcome() {
    return h('section', { 'class': 'card' }, h('h2', {}, 'Kto si?'),
      h('p', {}, 'Vyber svoje meno. Toto zariadenie si ho zapamätá.'), nameSelect());
  }

  function dates() {
    var all = ui.data.dates;
    if (!all.length) return h('p', {}, 'V tabuľke nie je žiadny ďalší termín.');
    /* The nearest Friday always comes first, also when nobody plays. The backend makes sure it exists. */
    var fridays = all.filter(function (date) { return date.day === ui.data.friday; });
    var nearest = fridays.filter(function (date) { return date.kind !== 'cottage'; })[0] || fridays[0] || all[0];
    var others = all.filter(function (date) { return date !== nearest; });
    return h('main', {},
      h('section', { 'class': 'card nearest' }, h('h2', {}, T.longDate(nearest.day), nearest.time && nearest.kind !== 'cancelled' && ' o ' + nearest.time), details(nearest)),
      h('section', { 'class': 'others' }, h('h2', {}, 'Ostatné termíny'), others.map(row), isAdmin() && newDate()));
  }

  function row(date) {
    var open = !!ui.open[date.key];
    var me = mine(date);
    var usable = date.kind === 'game' || date.kind === 'other';
    var game = T.gameState(date, ui.data.min);
    var state = usable ? date.total + ' / ' + ui.data.max : game.title;
    return h('div', { 'class': 'card row' + (date.kind === 'cancelled' ? ' cancelled' : '') },
      h('div', { 'class': 'rowhead' },
        h('button', {
          type: 'button', 'class': 'toggle', 'aria-expanded': open ? 'true' : 'false',
          onclick: function () { ui.open[date.key] = !open; draw(); }
        }, h('span', { 'class': 'arrow', 'aria-hidden': 'true' }, open ? '▾' : '▸'), h('b', {}, T.longDate(date.day)), h('span', { 'class': 'state text-' + game.type }, state)),
        usable && (me ? h('span', { 'class': 'badge ' + me.answer }, T.ANSWERS[me.answer] || me.note)
          : button('Idem', 'quick', function () { answer(date, 'yes'); }))),
      !open && T.changes(date) && h('p', { 'class': 'rowchange' }, T.changes(date)),
      open && details(date));
  }

  function details(date) {
    if (date.kind === 'cottage') return h('div', {}, banner(date), h('p', {}, 'Na chatu sa zatiaľ zapisuj priamo v tabuľke.'));
    if (date.kind === 'cancelled') {
      return h('div', {}, banner(date), isAdmin() && admin(date));
    }
    var me = mine(date);
    return h('div', {}, banner(date),
      h('div', { 'class': 'summary' },
        h('span', { 'class': 'count' }, date.total, h('small', {}, ' / ' + ui.data.max)),
        myPlace(me)),
      h('div', { role: 'group', 'aria-label': 'Prídeš?' }, answerRow(MAIN_ANSWERS, 'main'), answerRow(RARE_ANSWERS, 'rare')),
      noteForm(date, me), lists(date), guestForm(date), isAdmin() && admin(date));

    function answerRow(keys, className) {
      return h('div', { 'class': 'answers ' + className }, keys.map(function (key) {
        /* The tapped answer is highlighted at once; Google needs a few seconds to save it. */
        var chosen = ui.pending && ui.pending.date === date.key ? ui.pending.answer === key : !!me && me.answer === key;
        return button(T.ANSWERS[key], 'answer ' + key + (chosen ? ' chosen' : ''), function () { answer(date, key); }, { 'aria-pressed': chosen ? 'true' : 'false' });
      }));
    }
  }

  /* The most visible part of a date: is there a game, and is anything different from usual? */
  function banner(date) {
    var game = T.gameState(date, ui.data.min);
    var changed = T.changes(date);
    return h('div', {},
      h('div', { 'class': 'banner ' + game.type }, game.icon && h('span', { 'class': 'icon', 'aria-hidden': 'true' }, game.icon),
        h('span', {}, h('b', {}, game.title), game.detail && h('span', { 'class': 'detail' }, game.detail))),
      changed && h('div', { 'class': 'banner changed' }, h('span', {}, h('b', {}, 'ZMENA'), h('span', { 'class': 'detail' }, changed))));
  }

  function myPlace(me) {
    if (!me || !me.order) return null;
    if (me.order <= ui.data.max) return h('p', { 'class': 'place' }, 'Tvoje poradie: ' + me.order + '.');
    return h('p', { 'class': 'place substitute' }, 'Si náhradník č. ' + (me.order - ui.data.max) + '.');
  }

  function noteForm(date, me) {
    if (!me || ANSWER_KEYS.indexOf(me.answer) < 0) return null;
    return h('form', { 'class': 'line', onsubmit: function (e) { e.preventDefault(); answer(date, me.answer); } },
      field('note:' + date.key, me.note, { type: 'text', maxlength: 80, placeholder: 'Poznámka', 'aria-label': 'Poznámka' }),
      h('button', { type: 'submit', disabled: !!ui.busy }, 'Uložiť'));
  }

  function person(number, name, extra, note, action) {
    return h('li', { 'class': name === ui.me ? 'me' : '' },
      h('span', { 'class': 'number' }, number), h('span', { 'class': 'who' }, name, extra && h('i', {}, ' ' + extra),
        note && h('span', { 'class': 'note' }, note)), action);
  }

  function group(title, items) {
    return items.length ? h('div', { 'class': 'group' }, h('h3', {}, title), h('ul', {}, items)) : null;
  }

  function lists(date) {
    var going = date.players.filter(function (player) { return player.order; }).sort(byOrder);
    var guests = date.guests.filter(takesPlace);
    function player(entry) {
      return person(entry.order + '.', entry.name, entry.answer === 'likely' && '(skôr áno)', entry.note);
    }
    function rest(answers) {
      return date.players.filter(function (entry) { return answers.indexOf(entry.answer) >= 0; }).map(function (entry) {
        return person('', entry.name, entry.answer === 'unlikely' && '(skôr nie)', entry.note);
      });
    }
    var unnamed = date.total - going.length - guests.length;
    return h('div', { 'class': 'lists' },
      group('Hráči', going.slice(0, ui.data.max).map(player)),
      group('Náhradníci', going.slice(ui.data.max).map(player).concat(guests.map(function (guest, index) {
        return person((going.length + index + 1) + '.', guest.name || 'Hosť bez mena', '(hosť' + (guest.addedBy ? ', zapísané: ' + guest.addedBy : '') + ')', '',
          button('Odhlásiť', 'link', function () { removeGuest(date, guest); }, { 'aria-label': 'Odhlásiť hosťa ' + guest.name }));
      }))),
      unnamed > 0 && h('p', { 'class': 'unnamed' }, 'V tabuľke je započítaných ešte +' + unnamed + ' bez mena.'),
      group('Nevedia', rest(['undecided', 'unclear'])),
      group('Neprídu', rest(['unlikely', 'no'])));
  }

  function guestForm(date) {
    return h('form', { 'class': 'line', onsubmit: function (e) { e.preventDefault(); addGuest(date); } },
      field('guest:' + date.key, '', { type: 'text', maxlength: 40, placeholder: 'Meno hosťa', 'aria-label': 'Meno hosťa' }),
      h('button', { type: 'submit', disabled: !!ui.busy }, 'Pridať hosťa'));
  }

  function admin(date) {
    var cancelled = date.kind === 'cancelled';
    var time = field('time:' + date.key, twoDigits(date.time) || '15:00', { type: 'time', 'aria-label': 'Čas začiatku' });
    var place = field('place:' + date.key, date.place, { type: 'text', maxlength: 40, placeholder: 'Iná telocvičňa (inak prázdne)', 'aria-label': 'Iná telocvičňa' });
    return h('div', { 'class': 'admin' }, h('h3', {}, 'Správa termínu (iba admin)'),
      h('form', { 'class': 'line', onsubmit: function (e) { e.preventDefault(); saveTerms(date, time.value, place.value); } }, time, place,
        h('button', { type: 'submit', disabled: !!ui.busy }, cancelled ? 'Telocvičňa je k dispozícii' : 'Uložiť zmenu'),
        !cancelled && button('Nehrá sa', 'danger', function () { cancel(date); })));
  }

  /* A time input accepts 09:00, not 9:00. */
  function twoDigits(time) { return time && time.length === 4 ? '0' + time : time; }

  function newDate() {
    return h('div', { 'class': 'card admin' }, h('h3', {}, 'Pridať mimoriadny termín'),
      h('form', { 'class': 'line', onsubmit: function (e) { e.preventDefault(); addDate(); } },
        field('newDay', '', { type: 'date', 'aria-label': 'Dátum' }), field('newTime', '15:00', { type: 'time', 'aria-label': 'Čas' }),
        h('button', { type: 'submit', disabled: !!ui.busy }, 'Pridať')));
  }

  function history() {
    function filter(key, label, options) {
      return select({
        'aria-label': label, id: 'filter-' + key, disabled: !!ui.busy,
        onchange: function (e) { ui.filter[key] = e.target.value; loadHistory(); }
      }, [['', label]].concat(options), ui.filter[key]);
    }
    var entries = ui.history || [];
    return h('main', { 'class': 'history' }, h('div', { 'class': 'line' },
      filter('player', 'Všetci', ui.data.names.map(function (name) { return [name, name]; })),
      filter('date', 'Všetky termíny', ui.data.dates.map(function (date) { return [date.day, T.longDate(date.day)]; }))),
    h('ul', {}, entries.map(entry)), ui.history && !entries.length && h('p', {}, 'Žiadne zmeny.'));
  }

  function entry(item) {
    /* Rows from before the new backend have no source and no old value. */
    var values = (item.source ? T.cell(item.oldValue) + ' → ' : '') + T.cell(item.newValue);
    var origin = item.source === 'appka' ? 'cez appku' + (item.actor && item.actor !== item.name ? ', zapísané: ' + item.actor : '') : item.source === 'tabuľka' ? 'v tabuľke' : item.source;
    return h('li', {}, h('span', { 'class': 'when' }, T.stamp(item.time)),
      h('span', { 'class': 'who' }, h('b', {}, item.name), item.day && ' na ' + T.shortDate(item.day), h('span', { 'class': 'note' }, values),
        origin && h('small', {}, origin)));
  }

  /* ---------- start ---------- */

  document.addEventListener('visibilitychange', function () {
    var typing = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (!document.hidden && !typing && ui.view === 'dates') refresh();
  });
  refresh();
})();
