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
    data: load('volejbal.data'), me: load('volejbal.name') || '',
    key: load('volejbal.key'), accounts: null, who: '', managed: '', noteOpen: '', drafts: {}, busy: '', pending: null, message: '', failed: false, history: null, filter: { player: '', date: '' }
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
      } else if (request.action === 'login') {
        setKey({ name: request.actor, key: data.key });
      } else if (request.action === 'googleLogin') {
        welcomePerson(data);
      } else if (data.accounts) {
        ui.accounts = data.accounts;
      } else {
        ui.data = data;
        save('volejbal.data', data);
      }
      if (done) done();
      if (ui.data && currentPage().load && !ui.history) currentPage().load(); else drawWhenFree();
    }, function (error) {
      ui.busy = '';
      ui.pending = null;
      ui.failed = true;
      if (error.message === 'NEED_LOGIN') setKey(null);
      ui.message = T.error(error.message);
      drawWhenFree();
    });
  }

  function change(action, fields, done) {
    var request = { action: action, actor: ui.me, key: hasKey() ? ui.key.key : undefined };
    Object.keys(fields).forEach(function (key) { request[key] = fields[key]; });
    send(request, 'Ukladám…', done);
  }

  /* The key proves that this device belongs to an admin. The backend checks it with every admin action. */
  function setKey(key) {
    ui.key = key;
    save('volejbal.key', key);
  }

  function hasKey() { return !!ui.key && ui.key.name === ui.me; }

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

  function openSelect() {
    var active = document.activeElement;
    return active && active.tagName === 'SELECT' ? active : null;
  }

  /* For data that arrive on their own: waits while the user is choosing from a list. */
  function drawWhenFree() {
    var list = openSelect();
    if (!list) return draw();
    list.addEventListener('blur', function () { setTimeout(draw, 0); });
  }

  /* An input whose text survives a redraw. */
  function field(key, initial, attributes) {
    var value = ui.drafts[key] === undefined ? initial : ui.drafts[key];
    var all = { id: key, value: value, disabled: !!ui.busy, oninput: function (e) { ui.drafts[key] = e.target.value; } };
    Object.keys(attributes).forEach(function (name) { all[name] = attributes[name]; });
    return h('input', all);
  }

  /*
   * A phone shows the options in its own window. If the list is redrawn or gets focus while that window
   * is open, the window stays on the screen. So the choice first closes it, and only then the page changes.
   */
  function select(attributes, options, chosen) {
    var onchange = attributes.onchange;
    attributes.onchange = function (e) {
      var event = { target: { value: e.target.value } };
      e.target.blur();
      setTimeout(function () { onchange(event); }, 0);
    };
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
    change('answer', { player: ui.me, date: date.key, answer: key, note: note }, function () {
      delete ui.drafts[draftKey];
      ui.noteOpen = '';
    });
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
      ui.managed = day;
    });
  }

  function addCottage() {
    if (!ui.drafts.cottageDay) return;
    change('addCottage', { day: ui.drafts.cottageDay }, function () { delete ui.drafts.cottageDay; });
  }

  /* ---------- sign in with Google ---------- */

  var googleBox = document.createElement('div');

  function startGoogle() {
    if (!VOLEJBAL_GOOGLE_CLIENT) return;
    var script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = function () {
      var google = window.google.accounts.id;
      google.initialize({
        client_id: VOLEJBAL_GOOGLE_CLIENT, auto_select: true,
        callback: function (answer) { send({ action: 'googleLogin', credential: answer.credential }, 'Overujem účet Google…'); }
      });
      google.renderButton(googleBox, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', locale: 'sk' });
      /* Google offers the account on its own only to somebody the page does not know yet. */
      if (!ui.me) google.prompt();
    };
    document.head.appendChild(script);
  }

  function welcomePerson(person) {
    if (!person.name) {
      ui.message = 'Tento účet Google zatiaľ nie je v zozname. Vyber si meno, alebo požiadaj vlastníka tabuľky, aby ho pridal.';
      return;
    }
    ui.me = person.name;
    ui.drafts = {};
    save('volejbal.name', person.name);
    setKey(person);
  }

  function setAccount(name) {
    var draft = 'account:' + name;
    if (ui.drafts[draft] === undefined) return;
    change('setAccount', { name: name, email: ui.drafts[draft].trim() }, function () {
      delete ui.drafts[draft];
      ui.message = 'Uložené: ' + name;
    });
  }

  function login() {
    var password = ui.drafts.password || '';
    delete ui.drafts.password;
    if (password) change('login', { password: password });
  }

  function setPassword(name) {
    var draft = 'password:' + name;
    var password = ui.drafts[draft] || '';
    if (!password && !window.confirm('Zrušiť heslo, ktoré má ' + name + '?')) return;
    change('setPassword', { name: name, password: password }, function () {
      delete ui.drafts[draft];
      ui.message = password ? 'Heslo je nastavené: ' + name : 'Heslo je zrušené: ' + name;
    });
  }

  function chooseName(name) {
    ui.me = name;
    ui.drafts = {};
    save('volejbal.name', name);
    draw();
  }

  /* ---------- pages ---------- */

  /* The page is kept in the address (#kto), so the phone's back button works. */
  var PAGES = [
    { id: '', label: 'Piatok', draw: friday },
    { id: 'kto', label: 'Kto hrá', draw: people },
    { id: 'terminy', label: 'Ďalšie', draw: laterDates },
    { id: 'historia', label: 'História', draw: history, load: loadHistory },
    { id: 'admin', label: 'Admin', draw: adminPage, adminOnly: true }
  ];

  function currentPage() {
    var id = window.location.hash.slice(1);
    return PAGES.filter(function (page) { return page.id === id && (!page.adminOnly || isAdmin()); })[0] || PAGES[0];
  }

  function go(id) {
    ui.message = '';
    if (window.location.hash.slice(1) === id) draw(); else window.location.hash = id;
  }

  function draw() {
    var focused = document.activeElement && document.activeElement.id;
    var content;
    if (!ui.data) {
      content = [h('header', {}, h('h1', {}, 'Volejbal')), messages()];
    } else {
      dropFinished();
      if (ui.data.names.indexOf(ui.me) < 0) ui.me = '';
      content = ui.me ? [header(), tabs(), messages(), currentPage().draw()] : [h('header', {}, h('h1', {}, 'Volejbal')), messages(), welcome()];
    }
    root.innerHTML = '';
    add(root, content);
    var again = focused && document.getElementById(focused);
    if (again && again.tagName !== 'SELECT') again.focus();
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
    return h('header', {}, h('h1', {}, 'Volejbal'), nameSelect(),
      button('↻', 'refresh', currentPage().load || refresh, { 'aria-label': 'Obnoviť', title: 'Obnoviť' }));
  }

  function tabs() {
    var current = currentPage();
    return h('nav', {}, PAGES.filter(function (page) { return !page.adminOnly || isAdmin(); }).map(function (page) {
      return h('button', {
        type: 'button', 'class': 'tab' + (page === current ? ' active' : ''), 'aria-current': page === current ? 'page' : false,
        onclick: function () {
          ui.who = '';
          go(page.id);
        }
      }, page.label);
    }));
  }

  function welcome() {
    return h('section', { 'class': 'card' }, h('h2', {}, 'Kto si?'),
      VOLEJBAL_GOOGLE_CLIENT && [googleBox, h('p', { 'class': 'or' }, 'alebo')],
      h('p', {}, 'Vyber svoje meno. Toto zariadenie si ho zapamätá.'), nameSelect(),
      h('p', { 'class': 'small' }, h('a', { href: 'sukromie.html' }, 'Ochrana súkromia')));
  }

  /* The nearest Friday, also when nobody plays. The backend makes sure it exists. */
  function nearest() {
    return ui.data.dates.filter(function (date) {
      return date.kind !== 'cottage' && new Date(date.day + 'T00:00:00Z').getUTCDay() === 5;
    })[0] || ui.data.dates[0];
  }

  /* Remembered data may be older than the last game, so a finished date is left out before the server replies. */
  function dropFinished() {
    var left = ui.data.dates.filter(function (date) { return !date.until || Date.now() < date.until; });
    if (left.length) ui.data.dates = left;
  }

  function pick(key) {
    return ui.data.dates.filter(function (date) { return date.key === key; })[0] || nearest();
  }

  function isOpen(date) { return date.kind !== 'cancelled'; }

  /* A cottage has no limit, so it shows only the number of people. The sheet's own total may be missing there. */
  function headcount(date) {
    if (date.kind !== 'cottage') return date.total + ' / ' + ui.data.max;
    return T.plural(date.players.concat(date.guests).filter(takesPlace).length, 'človek', 'ľudia', 'ľudí');
  }

  function title(date) {
    if (date.kind === 'cottage') return T.night(date.day);
    return T.longDate(date.day) + (date.time && isOpen(date) ? ' o ' + date.time : '');
  }

  function dateSelect(id, date, onchange) {
    return select({ id: id, 'class': 'dateselect', 'aria-label': 'Termín', onchange: function (e) { onchange(e.target.value); draw(); } },
      ui.data.dates.map(function (other) { return [other.key, title(other)]; }), date.key);
  }

  /* ---------- page 1: is there a game, how many people, sign up ---------- */

  function friday() {
    var date = nearest();
    return h('main', { 'class': 'card' }, h('h2', {}, title(date)), banner(date), date.kind !== 'cottage' && isOpen(date) && signUp(date));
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

  function signUp(date) {
    var me = mine(date);
    return h('div', {},
      h('div', { 'class': 'summary' },
        h('span', { 'class': 'count' }, date.total, h('small', {}, ' / ' + ui.data.max)),
        h('span', {}, 'prihlásených', myPlace(me))),
      h('div', { role: 'group', 'aria-label': 'Prídeš?' }, answerRow(date, MAIN_ANSWERS, 'main'), answerRow(date, RARE_ANSWERS, 'rare')),
      note(date, me));
  }

  function answerRow(date, keys, className) {
    return h('div', { 'class': 'answers ' + className }, keys.map(function (key) { return answerButton(date, key); }));
  }

  function answerButton(date, key) {
    var me = mine(date);
    /* The tapped answer is highlighted at once; Google needs a few seconds to save it. */
    var chosen = ui.pending && ui.pending.date === date.key ? ui.pending.answer === key : !!me && me.answer === key;
    return button(T.ANSWERS[key], 'answer ' + key + (chosen ? ' chosen' : ''), function () { answer(date, key); }, { 'aria-pressed': chosen ? 'true' : 'false' });
  }

  function myPlace(me) {
    if (!me || !me.order) return null;
    if (me.order <= ui.data.max) return h('b', { 'class': 'place' }, 'Tvoje poradie: ' + me.order + '.');
    return h('b', { 'class': 'place substitute' }, 'Si náhradník č. ' + (me.order - ui.data.max) + '.');
  }

  function note(date, me) {
    if (!me || ANSWER_KEYS.indexOf(me.answer) < 0) return null;
    if (ui.noteOpen !== date.key) {
      return h('p', { 'class': 'mynote' }, me.note && h('span', { 'class': 'note' }, me.note),
        button(me.note ? 'Upraviť poznámku' : 'Pridať poznámku', 'link', function () { ui.noteOpen = date.key; draw(); }));
    }
    return h('form', { 'class': 'line', onsubmit: function (e) { e.preventDefault(); answer(date, me.answer); } },
      field('note:' + date.key, me.note, { type: 'text', maxlength: 80, placeholder: 'Poznámka', 'aria-label': 'Poznámka' }),
      h('button', { type: 'submit', disabled: !!ui.busy }, 'Uložiť'));
  }

  /* ---------- page 2: who plays ---------- */

  function people() {
    var date = pick(ui.who);
    return h('main', { 'class': 'card' }, dateSelect('who', date, function (key) { ui.who = key; }),
      isOpen(date) ? [lists(date), guestForm(date)] : banner(date));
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
        var rare = entry.answer === 'unlikely' || entry.answer === 'likely';
        return person('', entry.name, rare && '(' + T.ANSWERS[entry.answer].toLowerCase() + ')', entry.note);
      });
    }
    var silent = ui.data.names.filter(function (name) {
      return !date.players.some(function (entry) { return entry.name === name; });
    });
    var cottage = date.kind === 'cottage';
    var unnamed = cottage ? 0 : date.total - going.length - guests.length;
    return h('div', { 'class': 'lists' },
      cottage ? group('Idú', rest(['yes', 'likely'])) : group('Hráči', going.slice(0, ui.data.max).map(player)),
      group(cottage ? 'Hostia' : 'Náhradníci', going.slice(ui.data.max).map(player).concat(guests.map(function (guest, index) {
        return person(cottage ? '' : (going.length + index + 1) + '.', guest.name || 'Hosť bez mena', '(hosť' + (guest.addedBy ? ', zapísané: ' + guest.addedBy : '') + ')', '',
          button('Odhlásiť', 'link', function () { removeGuest(date, guest); }, { 'aria-label': 'Odhlásiť hosťa ' + guest.name }));
      }))),
      unnamed > 0 && h('p', { 'class': 'unnamed' }, 'V tabuľke je započítaných ešte +' + unnamed + ' bez mena.'),
      group('Nevedia', rest(['undecided', 'unclear'])),
      group('Neprídu', rest(['unlikely', 'no'])),
      silent.length > 0 && h('div', { 'class': 'group' }, h('h3', {}, 'Nevyjadrili sa'), h('p', {}, silent.join(', '))));
  }

  function guestForm(date) {
    return h('form', { 'class': 'line', onsubmit: function (e) { e.preventDefault(); addGuest(date); } },
      field('guest:' + date.key, '', { type: 'text', maxlength: 40, placeholder: 'Meno hosťa', 'aria-label': 'Meno hosťa' }),
      h('button', { type: 'submit', disabled: !!ui.busy }, 'Pridať hosťa'));
  }

  /* ---------- page 3: later dates, one tap for yes or no ---------- */

  function laterDates() {
    var first = nearest();
    return h('main', {}, ui.data.dates.filter(function (date) { return date !== first; }).map(laterDate));
  }

  function laterDate(date) {
    var game = T.gameState(date, ui.data.min);
    var me = mine(date);
    var rare = me && MAIN_ANSWERS.indexOf(me.answer) < 0 ? T.ANSWERS[me.answer] || me.note : '';
    return h('div', { 'class': 'card row' },
      h('button', { type: 'button', 'class': 'rowdate', 'aria-label': T.longDate(date.day) + ', kto hrá', onclick: function () { ui.who = date.key; go('kto'); } },
        h('b', {}, date.kind === 'cottage' ? T.night(date.day) : T.longDate(date.day)),
        h('span', { 'class': 'text-' + game.type }, isOpen(date) ? headcount(date) : game.title, rare && ' · ' + rare),
        T.changes(date) && h('span', { 'class': 'rowchange' }, T.changes(date))),
      isOpen(date) && MAIN_ANSWERS.map(function (key) { return answerButton(date, key); }));
  }

  /* ---------- page 4: admin of dates and places ---------- */

  function adminPage() {
    if (!hasKey()) return loginForm();
    var date = pick(ui.managed);
    return h('main', {},
      h('section', { 'class': 'card' }, h('h2', {}, 'Termín a miesto'),
        dateSelect('managed', date, function (key) { ui.managed = key; }), banner(date), date.kind !== 'cottage' && terms(date)),
      newDate(), newCottage(), ui.me === ui.data.admins[0] && [accounts(), passwords()],
      h('p', {}, button('Odhlásiť admina na tomto zariadení', 'link', function () { setKey(null); draw(); })));
  }

  function loginForm() {
    return h('main', { 'class': 'card' }, h('h2', {}, 'Overenie admina'),
      VOLEJBAL_GOOGLE_CLIENT && [googleBox, h('p', { 'class': 'or' }, 'alebo')],
      h('p', {}, 'Zadaj svoje heslo. Toto zariadenie si ťa zapamätá.'),
      h('form', { 'class': 'line', onsubmit: function (e) { e.preventDefault(); login(); } },
        field('password', '', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Heslo' }),
        h('button', { type: 'submit', 'class': 'primary', disabled: !!ui.busy }, 'Overiť')));
  }

  function accounts() {
    return h('section', { 'class': 'card' }, h('h2', {}, 'Účty Google'),
      h('p', {}, 'Kto sa prihlási cez Google s týmto e-mailom, nemusí si vyberať meno. E-maily vidíš iba ty.'),
      !ui.accounts ? button('Zobraziť účty', '', function () { change('accounts', {}); }) : ui.data.names.map(function (name) {
        return h('form', { onsubmit: function (e) { e.preventDefault(); setAccount(name); } },
          h('label', {}, name), h('div', { 'class': 'line' },
            field('account:' + name, ui.accounts[name] || '', { type: 'text', inputmode: 'email', autocapitalize: 'none', autocomplete: 'off', placeholder: 'e-mail', 'aria-label': 'E-mail: ' + name }),
            h('button', { type: 'submit', disabled: !!ui.busy }, 'Uložiť')));
      }));
  }

  function passwords() {
    return h('section', { 'class': 'card' }, h('h2', {}, 'Heslá adminov'),
      h('p', {}, 'Aspoň 8 znakov. Zmena odhlási všetky zariadenia daného admina. Prázdne pole heslo zruší.'),
      ui.data.admins.map(function (name) {
        return h('form', { onsubmit: function (e) { e.preventDefault(); setPassword(name); } },
          h('label', {}, name), h('div', { 'class': 'line' },
            field('password:' + name, '', { type: 'password', autocomplete: 'new-password', 'aria-label': 'Nové heslo: ' + name }),
            h('button', { type: 'submit', disabled: !!ui.busy }, 'Uložiť heslo')));
      }));
  }

  function terms(date) {
    var cancelled = date.kind === 'cancelled';
    var time = field('time:' + date.key, twoDigits(date.time) || '15:00', { type: 'time' });
    var place = field('place:' + date.key, date.place, { type: 'text', maxlength: 40, placeholder: 'Mlynská Dolina' });
    return h('form', { onsubmit: function (e) { e.preventDefault(); saveTerms(date, time.value, place.value); } },
      h('label', {}, 'Čas', time), h('label', {}, 'Miesto (vyplň, iba ak sa hrá inde)', place),
      h('div', { 'class': 'line' }, h('button', { type: 'submit', 'class': 'primary', disabled: !!ui.busy }, cancelled ? 'Telocvičňa je k dispozícii' : 'Uložiť čas a miesto'),
        !cancelled && button('Nehrá sa', 'danger', function () { cancel(date); })));
  }

  /* A time input accepts 09:00, not 9:00. */
  function twoDigits(time) { return time && time.length === 4 ? '0' + time : time; }

  function newDate() {
    return h('section', { 'class': 'card' }, h('h2', {}, 'Pridať mimoriadny termín'),
      h('form', { 'class': 'line', onsubmit: function (e) { e.preventDefault(); addDate(); } },
        field('newDay', '', { type: 'date', 'aria-label': 'Dátum' }), field('newTime', '15:00', { type: 'time', 'aria-label': 'Čas' }),
        h('button', { type: 'submit', disabled: !!ui.busy }, 'Pridať')));
  }

  function newCottage() {
    return h('section', { 'class': 'card' }, h('h2', {}, 'Pridať chatu'),
      h('p', {}, 'Vyber piatok. Pribudnú dva stĺpce: noc piatok/sobota a noc sobota/nedeľa.'),
      h('form', { 'class': 'line', onsubmit: function (e) { e.preventDefault(); addCottage(); } },
        field('cottageDay', '', { type: 'date', 'aria-label': 'Piatok chaty' }),
        h('button', { type: 'submit', disabled: !!ui.busy }, 'Pridať chatu')));
  }

  /* ---------- history ---------- */

  function history() {
    function filter(key, label, options) {
      return select({
        'aria-label': label, id: 'filter-' + key, disabled: !!ui.busy,
        onchange: function (e) { ui.filter[key] = e.target.value; loadHistory(); }
      }, [['', label]].concat(options), ui.filter[key]);
    }
    var entries = ui.history || [];
    return h('main', { 'class': 'card' }, h('div', { 'class': 'line' },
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
    if (!document.hidden && !typing && !openSelect() && !currentPage().load) refresh();
  });
  window.addEventListener('hashchange', function () {
    window.scrollTo(0, 0);
    if (ui.data && currentPage().load) currentPage().load(); else draw();
  });
  startGoogle();
  refresh();
})();
