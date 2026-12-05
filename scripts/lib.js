// Pure helpers shared by the app. No DOM here, so tests/selfcheck.js can test them in Node.

const esc = text => String(text ?? "").replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);

const fmt = seconds => {
  if (!Number.isFinite(seconds)) return "0:00";
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

function parseISODuration(iso) {
  const [, h = 0, m = 0, s = 0] = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || "") || [];
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const isVideoId = s => /^[A-Za-z0-9_-]{11}$/.test(s);

const buildPlayHash = (ids, name) => `#/play?ids=${ids.join(",")}&name=${encodeURIComponent(name)}`;

function parsePlayHash(hash) {
  const params = new URLSearchParams(String(hash).split("?")[1] || "");
  const ids = (params.get("ids") || "").split(",").filter(isVideoId).slice(0, 50);
  return ids.length ? { ids, name: params.get("name") || "Shared playlist" } : null;
}

function nextIndex(i, length, repeat) {
  if (repeat === "one") return i;
  if (i + 1 < length) return i + 1;
  return repeat === "all" ? 0 : -1;
}

// Skips songs that failed to play; -1 when nothing playable is left, so a fully blocked queue can't loop forever.
function nextPlayable(i, length, repeat, failed) {
  let j = i;
  for (let tries = 0; tries < length; tries++) {
    j = nextIndex(j, length, repeat === "one" ? "all" : repeat);
    if (j === -1) return -1;
    if (!failed.has(j)) return j;
  }
  return -1;
}

function moveItem(items, from, to) {
  const copy = [...items];
  copy.splice(to, 0, copy.splice(from, 1)[0]);
  return copy;
}

// v1 of TuneVault stored volume as 0-1 under the same key; read that as a percentage
const volumeFrom = v => Math.round(Math.min(100, Math.max(0, v > 0 && v <= 1 ? v * 100 : v)));

// Keeps only real songs, so v1's [{song, playlist}] entries or junk in localStorage never render as blank rows
const songsOnly = list => list.filter(s => isVideoId(s?.id));

// Stands in for a song whose details couldn't load; the player only needs the id
const placeholderSong = id => ({ id, title: "YouTube video", channel: "Title couldn't load", seconds: 0, thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` });

const addRecent = (list, song, max = 10) => [song, ...list.filter(s => s.id !== song.id)].slice(0, max);

const totalTime = seconds => {
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} hr ${m} min` : `${h} hr`;
};

// Hash routes: #/, #/search?q=, #/playlist/<id>, #/liked, #/import, #/server, #/library, #/play?ids=
function route(hash) {
  const [path, query = ""] = String(hash || "").replace(/^#/, "").split("?");
  const parts = path.split("/").filter(Boolean);
  const views = ["search", "playlist", "liked", "import", "server", "library", "play"];
  if (!parts.length) return { view: "home", param: "" };
  if (!views.includes(parts[0]) || (parts[0] === "playlist" && !parts[1])) return { view: "notfound", param: "" };
  if (parts[0] === "search") return { view: "search", param: new URLSearchParams(query).get("q") || "" };
  return { view: parts[0], param: parts[1] ? decodeURIComponent(parts[1]) : "" };
}
