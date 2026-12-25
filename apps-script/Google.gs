/**
 * Sign in with Google. The page gets a signed token from Google and sends it here. The token is checked and
 * its e-mail is looked up in the owner's table of accounts, which gives the person's name.
 * The table is in the script's private properties, because everybody with the link can read the sheet.
 */

/** Public by design; the page uses the same one (web/config.js). */
var GOOGLE_CLIENT_ID = '437074604172-hb6fgoilcqcjs047q5mcpjcbtij4ui0e.apps.googleusercontent.com';
var GOOGLE_KEYS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

/** Returns {name, key}, or an empty name when the account is not in the table. */
function googleLogin(ctx, request) {
  var person = readToken(String(request.credential || ''));
  var accounts = readAccounts();
  var name = Object.keys(accounts).filter(function (key) {
    var account = accounts[key];
    return account.id ? account.id === person.sub : sameEmail(account.email, person.email);
  })[0];
  if (!name || !readGrid(ctx).people.some(function (row) { return row.name === name; })) return { name: '' };
  if (!accounts[name].id) {
    // Google's advice: an e-mail can change hands, the account's number cannot.
    accounts[name].id = person.sub;
    writeAccounts(accounts);
  }
  return { name: name, key: issueKey(name) };
}

/** {name: {email, id}} */
function readAccounts() {
  return JSON.parse(PropertiesService.getScriptProperties().getProperty('accounts') || '{}');
}

function writeAccounts(accounts) {
  PropertiesService.getScriptProperties().setProperty('accounts', JSON.stringify(accounts));
}

/** For the owner only: {name: email}. */
function listAccounts() {
  var accounts = readAccounts();
  var emails = {};
  Object.keys(accounts).forEach(function (name) { emails[name] = accounts[name].email; });
  return { accounts: emails };
}

/** An empty e-mail removes the account. A change signs out the person's devices. */
function setAccount(ctx, request) {
  var name = findPerson(readGrid(ctx).people, request.name).name;
  var email = cleanText(request.email, 100).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('INVALID_EMAIL');
  var accounts = readAccounts();
  if (Object.keys(accounts).some(function (other) { return other !== name && email && sameEmail(accounts[other].email, email); })) throw new Error('EMAIL_USED');
  if ((accounts[name] || { email: '' }).email === email) return listAccounts();
  if (email) accounts[name] = { email: email }; else delete accounts[name];
  writeAccounts(accounts);
  signOutDevices(name);
  return listAccounts();
}

/** Gmail ignores dots and capital letters in the name. */
function sameEmail(a, b) {
  function plain(email) {
    var parts = String(email).toLowerCase().split('@');
    return (/^(gmail|googlemail)\.com$/.test(parts[1]) ? parts[0].replace(/\./g, '') + '@gmail.com' : parts.join('@'));
  }
  return plain(a) === plain(b);
}

/** Checks Google's token as Google prescribes: signature, audience, issuer and expiry. */
function readToken(token) {
  var parts = token.split('.');
  if (!GOOGLE_CLIENT_ID || parts.length !== 3) throw new Error('GOOGLE_FAILED');
  var header;
  var content;
  try {
    header = JSON.parse(decodeText(parts[0]));
    content = JSON.parse(decodeText(parts[1]));
  } catch (error) {
    throw new Error('GOOGLE_FAILED');
  }
  var key = header.alg === 'RS256' && googleKey(header.kid);
  var valid = key && hasSignature(parts[0] + '.' + parts[1], parts[2], key) &&
    content.aud === GOOGLE_CLIENT_ID &&
    /^(https:\/\/)?accounts\.google\.com$/.test(content.iss) &&
    Number(content.exp) * 1000 > Date.now() && content.email_verified === true;
  if (!valid) throw new Error('GOOGLE_FAILED');
  return content;
}

/** Google changes its keys now and then, so an unknown one is looked up again. */
function googleKey(id) {
  var cache = CacheService.getScriptCache();
  function find(text) { return JSON.parse(text).keys.filter(function (key) { return key.kid === id; })[0]; }
  var stored = cache.get('google-keys');
  if (stored && find(stored)) return find(stored);
  var fresh = UrlFetchApp.fetch(GOOGLE_KEYS_URL).getContentText();
  cache.put('google-keys', fresh, 3600);
  return find(fresh);
}

/** RSA signature (RS256). Apps Script can create such a signature but has no function to check one. */
function hasSignature(text, signature, key) {
  var modulus = toNumber(decodeBytes(key.n));
  var power = toNumber(decodeBytes(key.e));
  var base = toNumber(decodeBytes(signature));
  if (base >= modulus) return false;
  var result = BigInt(1);
  while (power > 0) {
    if (power & BigInt(1)) result = result * base % modulus;
    base = base * base % modulus;
    power >>= BigInt(1);
  }
  var hash = toHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
  var ending = '003031300d060960864801650304020105000420' + hash;
  var length = decodeBytes(key.n).length * 2;
  return result.toString(16) === '1' + new Array(length - ending.length - 3).join('f') + ending;
}

function decodeBytes(text) { return Utilities.base64DecodeWebSafe(text + '==='.slice((text.length + 3) % 4)); }

function decodeText(text) { return Utilities.newBlob(decodeBytes(text)).getDataAsString('UTF-8'); }

function toHex(bytes) {
  return bytes.map(function (byte) { return ('0' + (byte & 255).toString(16)).slice(-2); }).join('');
}

function toNumber(bytes) { return BigInt('0x' + toHex(bytes)); }
