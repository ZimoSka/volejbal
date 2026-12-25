/**
 * Verification of admins. Everybody else uses the app without signing in, by the owner's decision.
 *
 * An admin proves who they are once per device and gets a key. The key is signed here, so the backend does
 * not have to store it. It stops working after KEY_DAYS or when the person's password changes.
 * Passwords are kept only as salted hashes in the script's private properties, never in the sheet.
 */

var KEY_DAYS = 180;
var PASSWORD_MIN = 8;
var PASSWORD_ROUNDS = 300;
var MAX_WRONG = 5;
var LOCK_SECONDS = 15 * 60;

/** The first name in the admin tab. Only the owner of the sheet can edit that tab. */
function ownerName(ctx) { return readAdmins(ctx)[0]; }

function requireAdmin(ctx, request) {
  var name = cleanText(request.actor);
  if (readAdmins(ctx).indexOf(name) < 0) throw new Error('ADMIN_ONLY');
  if (!isValidKey(name, request.key)) throw new Error('NEED_LOGIN');
}

function requireOwner(ctx, request) {
  requireAdmin(ctx, request);
  if (cleanText(request.actor) !== ownerName(ctx)) throw new Error('OWNER_ONLY');
}

/** Returns a key for this device. Wrong attempts are counted per name; too many lock that name for a while. */
function login(ctx, request) {
  var name = cleanText(request.actor);
  if (readAdmins(ctx).indexOf(name) < 0) throw new Error('ADMIN_ONLY');
  var cache = CacheService.getScriptCache();
  var counter = 'wrong:' + name;
  var wrong = Number(cache.get(counter)) || 0;
  if (wrong >= MAX_WRONG) throw new Error('LOCKED');
  var stored = JSON.parse(PropertiesService.getScriptProperties().getProperty('password:' + name) || 'null');
  if (!stored) throw new Error('NO_PASSWORD');
  if (hashPassword(String(request.password || ''), stored.salt) !== stored.hash) {
    cache.put(counter, String(wrong + 1), LOCK_SECONDS);
    throw new Error('WRONG_PASSWORD');
  }
  cache.remove(counter);
  return { key: issueKey(name) };
}

/** An empty password removes it. Either way the person's devices have to sign in again. */
function setPassword(ctx, request) {
  var name = cleanText(request.name);
  if (readAdmins(ctx).indexOf(name) < 0) throw new Error('ADMIN_ONLY');
  savePassword(name, String(request.password || ''));
}

function savePassword(name, password) {
  if (password && password.length < PASSWORD_MIN) throw new Error('SHORT_PASSWORD');
  var properties = PropertiesService.getScriptProperties();
  if (password) {
    var salt = Utilities.getUuid();
    properties.setProperty('password:' + name, JSON.stringify({ salt: salt, hash: hashPassword(password, salt) }));
  } else {
    properties.deleteProperty('password:' + name);
  }
  signOutDevices(name);
  CacheService.getScriptCache().remove('wrong:' + name);
}

/** Keys issued so far stop working. */
function signOutDevices(name) {
  PropertiesService.getScriptProperties().setProperty('version:' + name, Utilities.getUuid());
}

function hashPassword(password, salt) {
  var value = password;
  for (var i = 0; i < PASSWORD_ROUNDS; i++) value = sign(value, salt);
  return value;
}

/** Key: name|expiry|version|signature */
function issueKey(name) {
  var content = [encodeURIComponent(name), Date.now() + KEY_DAYS * 24 * 3600 * 1000, privateValue('version:' + name)].join('|');
  return content + '|' + sign(content, privateValue('secret'));
}

function isValidKey(name, key) {
  var parts = String(key || '').split('|');
  if (parts.length !== 4) return false;
  return parts[0] === encodeURIComponent(name) && Number(parts[1]) > Date.now() &&
    parts[2] === privateValue('version:' + name) &&
    parts[3] === sign(parts.slice(0, 3).join('|'), privateValue('secret'));
}

/** A random value created on first use and known only to the script. */
function privateValue(id) {
  var properties = PropertiesService.getScriptProperties();
  var value = properties.getProperty(id);
  if (!value) {
    value = Utilities.getUuid() + Utilities.getUuid();
    properties.setProperty(id, value);
  }
  return value;
}

function sign(text, secret) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(text, secret, Utilities.Charset.UTF_8));
}
