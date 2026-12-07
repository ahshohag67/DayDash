const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'www');
function fresh(opts = {}) {
  const store = {}; let failSave = false;
  const el = () => new Proxy(function () {}, { get: (t, k) => k === 'classList' ? { add() {}, remove() {}, toggle() {} } : (k === 'style' || k === 'dataset') ? {} : el(), apply: () => el(), set: () => true });
  const sandbox = {
    console, Date, Math, JSON, Intl, Number, String, Array, Object, Set, Map, Promise, Error, RegExp, isNaN, parseFloat, setTimeout, clearTimeout,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { if (failSave) throw new Error('quota'); store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: { addEventListener() {}, documentElement: { lang: '', dataset: {} }, querySelector: () => null, querySelectorAll: () => [], createElement: el, body: el(), head: el() },
    window: { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {} },
    navigator: {}, location: { hash: '' }, alert() {}, confirm: () => true, requestAnimationFrame() {}, indexedDB: undefined, TextEncoder, TextDecoder
  };
  sandbox.window.indexedDB = undefined; sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const f of ["i18n.js", "store.js", "ui.js", "planner.js", "habits.js", "notes.js", "focus.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  const run = code => vm.runInContext(code, ctx);
  return { run, store, failSave: v => { failSave = v; } };
}

module.exports = { fresh, root };
