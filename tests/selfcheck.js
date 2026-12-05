// Assert-based self-check for TuneVault's pure logic. Runs in check.html and in tests/run.js.
function runSelfCheck() {
  const failures = [];
  const ok = (cond, msg) => { if (!cond) failures.push(msg); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const saved = { ...localStorage };
  localStorage.clear();

  // lib.js
  ok(esc("<img onerror=x>") === "&#60;img onerror=x&#62;", "esc escapes HTML");
  ok(fmt(211) === "3:31" && fmt(NaN) === "0:00", "fmt formats m:ss and handles NaN");
  ok(parseISODuration("PT1H2M3S") === 3723 && parseISODuration("PT45S") === 45, "parseISODuration");
  ok(shuffle([1, 2, 3, 4]).sort().join() === "1,2,3,4", "shuffle keeps every item");
  ok(buildPlayHash(["dQw4w9WgXcQ"], "Road trip") === "#/play?ids=dQw4w9WgXcQ&name=Road%20trip", "buildPlayHash");
  ok(same(parsePlayHash("#/play?ids=dQw4w9WgXcQ,bad,dQw4w9WgXcQ&name=A%26B"), { ids: ["dQw4w9WgXcQ", "dQw4w9WgXcQ"], name: "A&B" }), "parsePlayHash drops bad ids");
  ok(parsePlayHash("#/play?ids=bad") === null, "parsePlayHash with no good ids is null");
  ok(parsePlayHash("#/play?ids=" + Array(60).fill("dQw4w9WgXcQ").join(",")).ids.length === 50, "parsePlayHash caps at 50");
  ok(nextIndex(2, 3, "off") === -1 && nextIndex(2, 3, "all") === 0 && nextIndex(1, 3, "one") === 1, "nextIndex");
  ok(nextPlayable(0, 3, "all", new Set([1, 2, 0])) === -1, "nextPlayable stops when all failed");
  ok(nextPlayable(0, 3, "off", new Set([1])) === 2, "nextPlayable skips failed");
  const abc = ["a", "b", "c"];
  ok(same(moveItem(abc, 0, 2), ["b", "c", "a"]) && same(abc, ["a", "b", "c"]), "moveItem returns a new array");
  let recent = [];
  for (let i = 0; i < 12; i++) recent = addRecent(recent, { id: "s" + i });
  recent = addRecent(recent, { id: "s5" });
  ok(recent.length === 10 && recent[0].id === "s5" && recent.filter(s => s.id === "s5").length === 1, "addRecent keeps 10, newest first, no duplicates");

  // store.js
  localStorage.setItem("tv-x", "{bad json");
  ok(same(store.get("tv-x", []), []), "store: bad JSON falls back");
  localStorage.setItem("tv-x", "[null]");
  ok(store.get("tv-x", []).length === 0, "store: null entries dropped");
  localStorage.setItem("tv-x", '"loud"');
  ok(store.get("tv-x", 80) === 80, "store: wrong type falls back");

  // later tasks add their asserts below this line
  if (typeof runMoreChecks === "function") runMoreChecks(ok, same);

  localStorage.clear();
  Object.entries(saved).forEach(([k, v]) => localStorage.setItem(k, v));
  return failures;
}
