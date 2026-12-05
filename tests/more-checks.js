// Checks for later tasks, called from runSelfCheck().
function runMoreChecks(ok, same) {
  ok(fmt(3723) === "1:02:03", "fmt shows hours");

  // Task 2: youtube.js
  ok(youtubeError(403, { error: { errors: [{ reason: "quotaExceeded" }] } }) === "quota", "youtubeError quota");
  ok(youtubeError(400, { error: { errors: [{ reason: "keyInvalid" }] } }) === "key", "youtubeError key");
  ok(youtubeError(0, null) === "network", "youtubeError network");
  ok(playlistIdFrom("https://www.youtube.com/playlist?list=PLabc123") === "PLabc123", "playlistIdFrom URL");
  ok(playlistIdFrom("https://youtube.com/watch?v=dQw4w9WgXcQ&list=PLxyz_9") === "PLxyz_9", "playlistIdFrom watch URL");
  ok(playlistIdFrom("PLabc123") === "PLabc123" && playlistIdFrom("not a link") === "", "playlistIdFrom bare id and junk");

  // Task 4: routes and total time
  ok(same(route("#/"), { view: "home", param: "" }) && same(route(""), { view: "home", param: "" }), "route home");
  ok(same(route("#/playlist/abc"), { view: "playlist", param: "abc" }), "route playlist");
  ok(same(route("#/search?q=x%20y"), { view: "search", param: "x y" }), "route search");
  ok(route("#/play?ids=dQw4w9WgXcQ").view === "play", "route play");
  ok(route("#/nope").view === "notfound" && route("#/playlist").view === "notfound", "route not found");
  ok(totalTime(4920) === "1 hr 22 min" && totalTime(200) === "3 min", "totalTime");
  ok(totalTime(3599) === "1 hr" && totalTime(3570) === "1 hr" && totalTime(3540) === "59 min", "totalTime rounds before splitting hours");

  // Final review: v1 left tv-volume as 0-1 and tv-recent as [{song, playlist}] on the same origin
  ok(volumeFrom(0.8) === 80 && volumeFrom(55) === 55 && volumeFrom(500) === 100 && volumeFrom(0) === 0, "volumeFrom reads v1 volumes");
  ok(same(songsOnly([{ song: {}, playlist: "x" }, { id: "fahxSXoXlsA", title: "Nikes" }, null]).map(s => s.id), ["fahxSXoXlsA"]), "songsOnly drops v1 recent entries");
  const ph = placeholderSong("dMV31MWIjLE");
  ok(ph.id === "dMV31MWIjLE" && ph.title === "YouTube video" && ph.thumb.includes("dMV31MWIjLE"), "placeholderSong");

  // Task 5: Library (runs on the cleared localStorage selfcheck sets up)
  const s1 = { id: "aaaaaaaaaaa", title: "One", channel: "A", seconds: 60, thumb: "" };
  const s2 = { id: "bbbbbbbbbbb", title: "Two", channel: "B", seconds: 90, thumb: "" };
  const p = Library.create("Mix");
  Library.rename(p.id, "Road trip");
  Library.addSong(p.id, s1);
  Library.addSong(p.id, s2);
  Library.move(p.id, 0, 1);
  ok(same(Library.get(p.id).songs.map(s => s.id), [s2.id, s1.id]), "Library move");
  Library.removeSong(p.id, 0);
  ok(Library.get(p.id).name === "Road trip" && same(Library.get(p.id).songs.map(s => s.id), [s1.id]), "Library rename and removeSong");
  ok(Library.toggleLike(s1) === true && Library.isLiked(s1.id) && Library.toggleLike(s1) === false && !Library.isLiked(s1.id), "Library likes toggle");
  const copy = Library.copyStarter({ id: "blonde", name: "Blonde", songs: [s1, s2] });
  ok(copy.name === "Blonde" && copy.songs.length === 2 && copy.id !== "blonde", "Library copyStarter");
  Library.remove(p.id);
  ok(Library.get(p.id) === undefined && Library.all().length === 1, "Library remove");
}
