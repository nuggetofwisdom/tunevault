// Views and wiring. render() redraws <main> from the hash. The player lives outside <main>, so music never stops on a view change.
const main = document.getElementById("view");
const menu = document.getElementById("menu");
let starters = [];
const startersReady = fetch("data/starter.json")
  .then(r => (r.ok ? r.json() : []))
  .then(data => { starters = Array.isArray(data) ? data : []; })
  .catch(() => {});

let renderId = 0;
// What the song rows in <main> refer to, for the row buttons and the menu.
let view = { songs: [], id: "", kind: "", name: "" };
let menuOpener = null;
let dragFrom = -1;

let toastTimer;
function toast(message, ms = 4000) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), ms);
}

const libraryChanged = () => document.dispatchEvent(new Event("librarychange"));
const songCount = n => `${n} ${n === 1 ? "song" : "songs"}`;
const songsMeta = songs => songCount(songs.length) + (songs.length ? ` · ${totalTime(songs.reduce((t, s) => t + s.seconds, 0))}` : "");
const errorText = kind => ({
  quota: "Search is resting until tomorrow. Starter playlists still play",
  key: "Search needs a YouTube key. See the README",
  network: "Couldn't reach YouTube. Check your connection"
}[kind] || "YouTube sent back an error. Try again in a minute");
const footText = () => `© ${new Date().getFullYear()} TuneVault · Updated ${new Date(document.lastModified).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;

// Album art repeats on every track, so starter albums use one image; playlists get a 2×2 mosaic of their first four songs.
function cover(songs, cls = "", single = false) {
  const thumbs = songs.slice(0, 4).map(s => s.thumb);
  if (!thumbs.length) return `<span class="cover ${cls}">${icon("music")}</span>`;
  if (single || thumbs.length < 4) return `<span class="cover ${single ? "album " : ""}${cls}"><img src="${esc(thumbs[0])}" alt="" loading="lazy"></span>`;
  return `<span class="cover mosaic ${cls}">${thumbs.map(t => `<img src="${esc(t)}" alt="" loading="lazy">`).join("")}</span>`;
}
const likedCover = cls => `<span class="cover liked ${cls}">${icon("heart")}</span>`;

function setMain(html, title) {
  main.innerHTML = html;
  document.title = `${title} · TuneVault`;
}

const searchForm = (q = "", autofocus = false) => `
  <form class="search-form" role="search">
    <label class="sr-only" for="q">Search YouTube</label>
    ${icon("search")}
    <input id="q" name="q" type="search" placeholder="Songs or artists" value="${esc(q)}" autocomplete="off"${autofocus ? " autofocus" : ""}>
  </form>`;

const cards = items => `<ul class="cards">${items.map(c => `
  <li class="card"><a href="${c.href}">
    ${c.cover}
    <span class="card-name">${esc(c.name)}</span>
    <span class="card-meta mono">${esc(c.meta)}</span>
  </a></li>`).join("")}</ul>`;

function songRows(songs, editable = false) {
  return `<ol class="songs">${songs.map((s, i) => `
    <li class="song" data-i="${i}" data-song="${esc(s.id)}"${editable ? ' draggable="true"' : ""}>
      <span class="song-num mono">${i + 1}</span>
      <img class="thumb" src="${esc(s.thumb)}" alt="" loading="lazy" width="40" height="40">
      <span class="song-text">
        <button class="song-title" type="button" data-action="play-row">${esc(s.title)}</button>
        <span class="song-channel">${esc(s.channel)}</span>
      </span>
      <button class="icon-btn like" type="button" data-action="like" data-like="${esc(s.id)}" aria-pressed="${Library.isLiked(s.id)}" aria-label="Like ${esc(s.title)}">${icon("heart")}</button>
      <span class="song-time mono">${fmt(s.seconds)}</span>
      <button class="icon-btn" type="button" data-action="menu" aria-haspopup="menu" aria-label="More for ${esc(s.title)}">${icon("more")}</button>
    </li>`).join("")}</ol>`;
}

function playlistLinks(currentId) {
  const playingFrom = Player.current()?.sourceId;
  const row = (id, href, name, meta, art) => `
    <li><a class="pl" href="${href}" data-pl="${esc(id)}"${id === currentId ? ' aria-current="page"' : ""}>
      ${art}
      <span class="pl-text"><span class="pl-name">${esc(name)}</span><span class="pl-meta">${esc(meta)}</span></span>
      <span class="dot"${id === playingFrom ? "" : " hidden"}></span>
    </a></li>`;
  return row("liked", "#/liked", "Liked songs", songCount(Library.liked().length), likedCover("")) +
    Library.all().map(p => row(p.id, `#/playlist/${encodeURIComponent(p.id)}`, p.name, songCount(p.songs.length), cover(p.songs))).join("");
}

function renderChrome(name, param) {
  const tab = ["playlist", "liked", "server", "library"].includes(name) ? "library" : name;
  document.querySelectorAll(".nav [data-nav]").forEach(a => a.toggleAttribute("aria-current", a.dataset.nav === name));
  document.querySelectorAll(".tabs [data-nav]").forEach(a => a.toggleAttribute("aria-current", a.dataset.nav === tab));
  document.querySelectorAll("[aria-current]").forEach(a => a.setAttribute("aria-current", "page"));
  document.getElementById("side-playlists").innerHTML = playlistLinks(name === "liked" ? "liked" : name === "playlist" ? param : "");
}

// The brass playing light: on the rows of the song that's playing, and on the playlist it came from.
function markPlaying() {
  const now = Player.current();
  document.querySelectorAll(".song").forEach(li => li.classList.toggle("on", li.dataset.song === now?.song.id));
  document.querySelectorAll(".pl[data-pl] .dot").forEach(dot => { dot.hidden = dot.closest(".pl").dataset.pl !== now?.sourceId; });
}

// ---------- views ----------

function home() {
  const mine = Library.all();
  const recent = songsOnly(store.get("tv-recent", []));
  view = { songs: recent, id: "recent", kind: "recent", name: "Recently played" };
  setMain(`
    <div class="view-head"><h1 tabindex="-1">Home</h1>${searchForm()}</div>
    ${mine.length ? `<h2 class="section-title">Your playlists</h2>${cards(mine.map(p => ({
      href: `#/playlist/${encodeURIComponent(p.id)}`, name: p.name, meta: songCount(p.songs.length), cover: cover(p.songs, "card-cover")
    })))}` : ""}
    <h2 class="section-title">Starter albums</h2>
    ${cards(starters.map(a => ({ href: `#/playlist/${a.id}`, name: a.name, meta: a.artist, cover: cover(a.songs, "card-cover", true) })))}
    <h2 class="section-title">Recently played</h2>
    ${recent.length ? songRows(recent) : `<p class="note">Songs you play show up here</p>`}`, "Home");
}

function playlistPage(p) {
  view = { songs: p.songs, id: p.id, kind: p.kind, name: p.name };
  const label = { own: "Playlist", starter: `Album · ${p.artist}`, liked: "Playlist", shared: "Shared link" }[p.kind];
  const extra = {
    own: `<button class="btn" type="button" data-action="rename">${icon("pencil")}Rename</button>
          <button class="btn" type="button" data-action="delete">${icon("trash")}Delete</button>`,
    starter: `<button class="btn" type="button" data-action="copy">${icon("copy")}Save a copy</button>`,
    shared: `<button class="btn" type="button" data-action="save-shared">${icon("plus")}Save as playlist</button>`,
    liked: ""
  }[p.kind];
  const empty = p.kind === "liked"
    ? `<p class="note">Tap the heart on any song and it shows up here</p>`
    : `<p class="note">This playlist is empty. Find songs in <a href="#/search">Search</a></p>`;
  setMain(`
    <header class="pl-head">
      ${p.kind === "liked" ? likedCover("cover-lg") : cover(p.songs, "cover-lg", p.kind === "starter")}
      <div>
        <p class="kind">${esc(label)}</p>
        <h1 tabindex="-1">${esc(p.name)}</h1>
        <p class="mono">${songsMeta(p.songs)}</p>
      </div>
    </header>
    <div class="actions">
      <button class="play-btn" type="button" data-action="play-all" aria-label="Play ${esc(p.name)}"${p.songs.length ? "" : " disabled"}>${icon("play")}</button>
      <button class="icon-btn" type="button" data-action="shuffle-all" aria-label="Shuffle ${esc(p.name)}"${p.songs.length ? "" : " disabled"}>${icon("shuffle")}</button>
      ${extra}
    </div>
    ${p.songs.length ? songRows(p.songs, p.kind === "own") : empty}`, p.name);
}

function playlist(id) {
  const starter = starters.find(a => a.id === id);
  if (starter) return playlistPage({ ...starter, kind: "starter" });
  const own = Library.get(id);
  if (own) return playlistPage({ ...own, kind: "own" });
  notfound();
}

const liked = () => playlistPage({ id: "liked", name: "Liked songs", songs: Library.liked(), kind: "liked" });

async function search(q, token) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  // starter songs match for free, so search still shows something without a key or quota
  const local = !words.length ? [] : starters.flatMap(a => a.songs.filter(s => {
    const text = `${s.title} ${s.channel} ${a.name}`.toLowerCase();
    return words.every(w => text.includes(w));
  }));
  setMain(`
    <div class="view-head"><h1 tabindex="-1">Search</h1></div>
    ${searchForm(q, !q)}
    <div class="results">${q ? `<p class="note">Searching YouTube</p>` : `<p class="note">Find any song on YouTube and add it to your playlists</p>`}</div>`, q ? `Search: ${q}` : "Search");
  if (!q) return;
  let found = [];
  let error = "";
  try {
    found = await ytSearch(q);
  } catch (err) {
    error = errorText(err.kind);
  }
  if (token !== renderId) return;
  const seen = new Set();
  const songs = [...local, ...found].filter(s => !seen.has(s.id) && seen.add(s.id));
  view = { songs, id: "search", kind: "search", name: "Search" };
  main.querySelector(".results").innerHTML =
    (error ? `<p class="note">${esc(error)}</p>` : "") +
    (songs.length ? songRows(songs) : error ? "" : `<p class="note">No songs match "${esc(q)}"</p>`);
  markPlaying();
}

function importView() {
  setMain(`
    <div class="view-head"><h1 tabindex="-1">Import</h1></div>
    <form class="form-block" id="import-link">
      <h2 class="section-title">From a YouTube playlist</h2>
      <label for="link">Playlist link</label>
      <input id="link" name="link" type="url" placeholder="https://www.youtube.com/playlist?list=…" required>
      <p class="hint">Songs that can't play outside YouTube are skipped</p>
      <button class="btn solid" type="submit">Import playlist</button>
      <p class="status" role="status"></p>
    </form>
    <form class="form-block" id="import-list">
      <h2 class="section-title">From a list of songs</h2>
      <label for="list">Song names, one per line</label>
      <textarea id="list" name="list" rows="6" placeholder="Nikes Frank Ocean&#10;Wish You Were Here Pink Floyd" required></textarea>
      <p class="hint">Up to 10 lines. Each line is searched on YouTube and the top match is kept</p>
      <button class="btn solid" type="submit">Import list</button>
      <p class="status" role="status"></p>
    </form>`, "Import");
}

async function importLink(form) {
  const status = form.querySelector(".status");
  if (!playlistIdFrom(form.link.value)) {
    status.textContent = "That doesn't look like a YouTube playlist link";
    return;
  }
  form.querySelector("button").disabled = true;
  status.textContent = "Importing";
  try {
    const { songs, skipped } = await ytPlaylist(form.link.value);
    if (!songs.length) {
      status.textContent = "None of the songs in that playlist can play here";
      return;
    }
    const p = Library.create("Imported playlist", songs);
    libraryChanged();
    toast(`Imported ${songCount(songs.length)}${skipped ? `, skipped ${skipped} that can't play outside YouTube` : ""}`, 6000);
    location.hash = `#/playlist/${p.id}`;
  } catch (err) {
    status.textContent = errorText(err.kind);
  } finally {
    form.querySelector("button").disabled = false;
  }
}

async function importList(form) {
  const status = form.querySelector(".status");
  const lines = form.list.value.split("\n").map(l => l.trim()).filter(Boolean);
  if (lines.length > 10) {
    status.textContent = "Paste 10 songs or fewer. Each line uses part of the daily search limit";
    return;
  }
  form.querySelector("button").disabled = true;
  const found = [];
  const missed = [];
  try {
    for (const [k, line] of lines.entries()) {
      status.textContent = `Searching ${k + 1} of ${lines.length}`;
      try {
        const results = await ytSearch(line);
        if (results[0]) found.push(results[0]);
        else missed.push(line);
      } catch (err) {
        status.textContent = errorText(err.kind);
        if (!found.length) return;
        missed.push(...lines.slice(k));
        break;
      }
    }
    if (!found.length) {
      status.textContent = `No matches for: ${missed.join(", ")}`;
      return;
    }
    const p = Library.create("Imported list", found);
    libraryChanged();
    toast(missed.length ? `Imported ${songCount(found.length)}. No match for: ${missed.join(", ")}` : `Imported ${songCount(found.length)}`, 8000);
    location.hash = `#/playlist/${p.id}`;
  } finally {
    form.querySelector("button").disabled = false;
  }
}

function server() {
  const sample = starters.flatMap(a => a.songs.slice(0, 3).map(s => ({ ...s, album: a.name, artist: a.artist })));
  setMain(`
    <div class="view-head"><h1 tabindex="-1">Team server · preview</h1></div>
    <p class="note">Next, TuneVault gets a small Linux server that our team runs. It will keep each song as a file and play it here without ads, for team members only. It isn't built yet, so this page shows the idea with songs from the starter albums.</p>
    <h2 class="section-title">On the server</h2>
    <ol class="server-list">${sample.map(s => `
      <li>
        <img class="thumb" src="${esc(s.thumb)}" alt="" loading="lazy" width="40" height="40">
        <span class="song-text"><span>${esc(s.title)}</span><span class="song-channel">${esc(s.artist)} · ${esc(s.album)}</span></span>
        <span class="mono">Opus · ${fmt(s.seconds)}</span>
      </li>`).join("")}</ol>`, "Team server");
}

function library() {
  setMain(`
    <div class="view-head"><h1 tabindex="-1">Your library</h1>
      <button class="btn" type="button" data-action="new-playlist">${icon("plus")}New playlist</button></div>
    <ul class="pls">${playlistLinks("")}</ul>
    <h2 class="section-title">Coming next</h2>
    <ul class="pls"><li><a class="pl" href="#/server"><span class="cover">${icon("server")}</span>
      <span class="pl-text"><span class="pl-name">Team server</span><span class="pl-meta">Preview</span></span></a></li></ul>
    <p class="foot mono">${esc(footText())}</p>`, "Your library");
}

// #/play?ids=…&name=… links come from the CLI. Starter songs load for free; anything else costs 1 quota unit per 50 ids.
async function play(_, token) {
  const link = parsePlayHash(location.hash);
  if (!link) return notfound();
  const known = new Map(starters.flatMap(a => a.songs).map(s => [s.id, s]));
  let songs;
  if (link.ids.every(id => known.has(id))) {
    songs = link.ids.map(id => known.get(id));
  } else {
    setMain(`<p class="note">Loading the shared songs</p>`, link.name);
    try {
      songs = await ytVideos(link.ids);
    } catch {
      // the player needs no quota, so the songs still play; only their titles are missing
      songs = link.ids.map(id => known.get(id) || placeholderSong(id));
      if (token === renderId) toast("Some song titles couldn't load, but the songs still play", 6000);
    }
    if (token !== renderId) return;
  }
  if (!songs.length) return setMain(`<h1 tabindex="-1">${esc(link.name)}</h1><p class="note">None of the songs in this link can play here</p>`, link.name);
  playlistPage({ id: "shared", name: link.name, songs, kind: "shared" });
}

function notfound() {
  view = { songs: [], id: "", kind: "", name: "" };
  setMain(`<h1 tabindex="-1">We couldn't find that page</h1><p class="note"><a href="#/">Go to Home</a></p>`, "Not found");
}

const views = { home, search, playlist, liked, import: importView, server, library, play, notfound };

async function render(moveFocus = false) {
  const token = ++renderId;
  closeMenu();
  await startersReady;
  if (token !== renderId) return;
  const { view: name, param } = route(location.hash);
  view = { songs: [], id: "", kind: "", name: "" };
  renderChrome(name, param);
  const scroll = main.scrollTop;
  await views[name](param, token);
  if (token !== renderId) return;
  markPlaying();
  if (moveFocus) {
    main.scrollTop = 0;
    main.querySelector("h1")?.focus({ preventScroll: true });
  } else {
    main.scrollTop = scroll;
  }
}

// ---------- the song menu ----------

const menuItem = (action, label) => `<button type="button" role="menuitem" data-menu="${esc(action)}">${esc(label)}</button>`;

function openMenu(button, i) {
  const others = Library.all().filter(p => p.id !== view.id);
  let html = menuItem("next", "Play next") + menuItem("queue", "Add to queue") +
    `<hr><p class="menu-label">Add to playlist</p>` + others.map(p => menuItem(`add:${p.id}`, p.name)).join("") + menuItem("new-with", "New playlist");
  if (view.kind === "own") {
    html += "<hr>" + (i > 0 ? menuItem("up", "Move up") : "") + (i < view.songs.length - 1 ? menuItem("down", "Move down") : "") + menuItem("remove", "Remove from this playlist");
  }
  if (view.kind === "liked") html += "<hr>" + menuItem("remove", "Remove from Liked songs");
  menu.innerHTML = html;
  menu.dataset.i = i;
  menu.hidden = false;
  const r = button.getBoundingClientRect();
  const top = r.bottom + 4 + menu.offsetHeight > innerHeight ? Math.max(8, r.top - 4 - menu.offsetHeight) : r.bottom + 4;
  menu.style.top = `${top}px`;
  menu.style.left = `${Math.max(8, Math.min(r.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8))}px`;
  button.setAttribute("aria-expanded", "true");
  menuOpener = button;
  menu.querySelector("button").focus();
}

function closeMenu(returnFocus = false) {
  if (menu.hidden) return;
  menu.hidden = true;
  menuOpener?.setAttribute("aria-expanded", "false");
  if (returnFocus) menuOpener?.focus();
  menuOpener = null;
}

function menuAction(action) {
  const i = Number(menu.dataset.i);
  const song = view.songs[i];
  closeMenu(true);
  if (!song) return;
  if (action === "next") {
    Player.playNext(song);
    toast("Plays next");
  } else if (action === "queue") {
    Player.addToQueue(song);
    toast("Added to queue");
  } else if (action.startsWith("add:")) {
    const p = Library.addSong(action.slice(4), song);
    if (p) toast(`Added to ${p.name}`);
    libraryChanged();
  } else if (action === "new-with") {
    const p = Library.create(`My playlist #${Library.all().length + 1}`, [{ ...song }]);
    toast(`Added to ${p.name}`);
    libraryChanged();
  } else if (action === "up" || action === "down") {
    Library.move(view.id, i, action === "up" ? i - 1 : i + 1);
    libraryChanged();
  } else if (action === "remove") {
    if (view.kind === "liked") Library.toggleLike(song);
    else Library.removeSong(view.id, i);
    libraryChanged();
  }
}

// ---------- events ----------

document.addEventListener("click", e => {
  const item = e.target.closest("#menu [data-menu]");
  if (item) return menuAction(item.dataset.menu);
  const button = e.target.closest("[data-action]");
  const toggling = button?.dataset.action === "menu" && button === menuOpener;
  if (!e.target.closest("#menu")) closeMenu();
  const row = e.target.closest(".song");
  const i = row ? Number(row.dataset.i) : -1;
  if (!button) {
    if (row && !e.target.closest("a, button")) Player.playQueue(view.songs, i, view.id);
    return;
  }
  switch (button.dataset.action) {
    case "play-row": return Player.playQueue(view.songs, i, view.id);
    case "play-all": return Player.playQueue(view.songs, 0, view.id);
    case "shuffle-all":
      Player.setShuffle(true);
      return Player.playQueue(view.songs, Math.floor(Math.random() * view.songs.length), view.id);
    case "like":
      Library.toggleLike(view.songs[i]);
      return libraryChanged();
    case "menu": return toggling ? undefined : openMenu(button, i);
    case "new-playlist": {
      const p = Library.create(`My playlist #${Library.all().length + 1}`);
      libraryChanged();
      location.hash = `#/playlist/${p.id}`;
      return;
    }
    case "rename": {
      const name = prompt("Playlist name", view.name);
      if (name && name.trim()) {
        Library.rename(view.id, name.trim().slice(0, 100));
        libraryChanged();
      }
      return;
    }
    case "delete":
      if (confirm(`Delete "${view.name}"? This can't be undone.`)) {
        Library.remove(view.id);
        libraryChanged();
        location.hash = "#/";
      }
      return;
    case "copy": {
      const p = Library.copyStarter(starters.find(a => a.id === view.id));
      libraryChanged();
      toast("Saved a copy to your playlists");
      location.hash = `#/playlist/${p.id}`;
      return;
    }
    case "save-shared": {
      const p = Library.create(view.name, view.songs.map(s => ({ ...s })));
      libraryChanged();
      location.hash = `#/playlist/${p.id}`;
      return;
    }
  }
});

menu.addEventListener("keydown", e => {
  const items = [...menu.querySelectorAll("button")];
  const at = items.indexOf(document.activeElement);
  if (e.key === "Escape") closeMenu(true);
  else if (e.key === "ArrowDown") items[(at + 1) % items.length].focus();
  else if (e.key === "ArrowUp") items[(at - 1 + items.length) % items.length].focus();
  else return;
  e.preventDefault();
});
main.addEventListener("scroll", () => closeMenu(), { passive: true });
addEventListener("resize", () => closeMenu());

document.addEventListener("submit", e => {
  const form = e.target;
  e.preventDefault();
  if (form.matches(".search-form")) {
    const q = form.q.value.trim();
    if (q) location.hash = `#/search?q=${encodeURIComponent(q)}`;
  } else if (form.id === "import-link") importLink(form);
  else if (form.id === "import-list") importList(form);
});

// Reorder your own playlists by dragging rows.
main.addEventListener("dragstart", e => {
  const row = e.target.closest(".song[draggable]");
  if (!row) return;
  dragFrom = Number(row.dataset.i);
  row.classList.add("dragging");
  e.dataTransfer.effectAllowed = "move";
});
main.addEventListener("dragover", e => {
  if (dragFrom >= 0 && e.target.closest(".song")) e.preventDefault();
});
main.addEventListener("drop", e => {
  const row = e.target.closest(".song");
  if (dragFrom < 0 || !row) return;
  e.preventDefault();
  const to = Number(row.dataset.i);
  if (to !== dragFrom) {
    Library.move(view.id, dragFrom, to);
    libraryChanged();
  }
});
main.addEventListener("dragend", () => {
  dragFrom = -1;
  main.querySelector(".dragging")?.classList.remove("dragging");
});

const phone = matchMedia("(max-width: 767px)");
document.getElementById("bar-open").addEventListener("click", () => {
  if (!Player.current()) return;
  if (phone.matches) return document.body.classList.add("np-open");
  const id = Player.current().sourceId;
  if (id === "liked") location.hash = "#/liked";
  else if (starters.some(a => a.id === id) || Library.get(id)) location.hash = `#/playlist/${id}`;
});
document.getElementById("np-close").addEventListener("click", () => document.body.classList.remove("np-open"));
document.getElementById("btn-queue").addEventListener("click", () => document.getElementById("queue-label").scrollIntoView({ behavior: "smooth", block: "start" }));

document.addEventListener("trackchange", markPlaying);
document.addEventListener("librarychange", () => {
  const { view: name } = route(location.hash);
  // search and #/play would fetch again on a full redraw, so they only update their hearts
  if (name === "search" || name === "play") {
    document.querySelectorAll("[data-like]").forEach(b => b.setAttribute("aria-pressed", Library.isLiked(b.dataset.like)));
    renderChrome(name, "");
    markPlaying();
  } else {
    render();
  }
});
addEventListener("hashchange", () => {
  document.body.classList.remove("np-open");
  render(true);
});

document.querySelectorAll("[data-icon]").forEach(span => { span.outerHTML = icon(span.dataset.icon); });
document.querySelector(".side .foot").textContent = footText();
render();
