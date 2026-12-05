// Runs tests/selfcheck.js in Node: `node tests/run.js`. Loads the browser scripts into one context with a fake localStorage.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
// Stored items are own enumerable props, like the browser's, so `{ ...localStorage }` works.
class FakeStorage {
  getItem(k) { return Object.hasOwn(this, k) ? this[k] : null; }
  setItem(k, v) { this[k] = String(v); }
  removeItem(k) { delete this[k]; }
  clear() { Object.keys(this).forEach(k => delete this[k]); }
}

const context = vm.createContext({ localStorage: new FakeStorage(), console, URL, URLSearchParams, Date, Math, JSON, Set, Map });
const files = ["scripts/store.js", "scripts/lib.js", "scripts/youtube.js", "scripts/library.js", "tests/more-checks.js", "tests/selfcheck.js"];
for (const f of files) {
  const p = path.join(root, f);
  if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, "utf8"), context, { filename: f });
}
const failures = vm.runInContext("runSelfCheck()", context);
if (failures.length) {
  failures.forEach(f => console.error("FAIL:", f));
  process.exit(1);
}
console.log("self-check passed");
