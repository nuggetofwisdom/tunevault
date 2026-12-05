# TuneVault Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current TuneVault site with a Spotify-style, single-page YouTube player, and add a link-based Python CLI that people can reach over SSH, both ready for a class demo on 2026-12-07.

**Architecture:**
- **Website:** one `index.html` with hash routes. A single `YT.Player` lives in the Now playing panel and is never reloaded, so music keeps playing while you move between views. Pure logic (`scripts/lib.js`) is kept apart from the DOM, so `check.html` can test it.
- **CLI:** one Python file. It never plays audio; it builds `#/play` links that the website understands.

**Tech Stack:**
- Website: vanilla HTML/CSS/JS with classic `defer` scripts, no build step. YouTube IFrame Player API and YouTube Data API v3.
- CLI: Python 3.10+, standard library only.

**Spec:** `docs/superpowers/specs/2026-12-05-tunevault-prototype-design.md`. Read it first: the layout, routes, data keys, copy rules and anti-goals live there.

## Global Constraints

- **Repo and site:** the repo is `C:\Users\jacob\wdd131\tunevault`, served at `https://nuggetofwisdom.github.io/tunevault/`.
- **Commits:** commit as Jacob (repo-local identity already set) with no Claude attribution. **Ask Jacob before every commit and push.** Each task ends at a "ready to commit" checkpoint.
- **Colors:** Midnight #0F1420, Graphite #1E2636, Brass #F2A93B, Signal #5CC8D6, Paper #F3F1EC, Muted #9AA3B2. Hairlines are `rgb(243 241 236 / 0.08)`.
- **Brass is used only for:** play buttons, the playing song's title, and the playing light dot.
- **Fonts:** Space Grotesk 500 for headings, Inter 400/500 for body, and the mono stack `ui-monospace, "SF Mono", Consolas, monospace` with `tabular-nums` for times and counts.
- **Icons:** Lucide, inline SVG, 16 px, stroke 1.5, `currentColor`. No emoji.
- **Spacing and radii:** a 4 px grid. Radii are 8 for controls, 12 for panes and cards, and 4 for thumbnails.
- **Never use:** gradients, glows, uppercase tracked labels, weight 700 or more, italics, `!` in copy, trailing periods on labels, or greeting headlines.
- **Motion:** color, background, opacity and transform only, at 160 ms `cubic-bezier(0.22, 1, 0.36, 1)`. No loops.
- **YouTube player:** the player viewport is always at least 200 × 200 px and is never hidden while a video is loaded. No yt-dlp, mpv or downloading anywhere.
- **Escaping:** all text from YouTube or the user goes through `esc()` before it reaches `innerHTML`.
- **Link format, shared by the website and the CLI:** `#/play?ids=<id>,<id>&name=<percent-encoded text>`.
  - Ids must match `/^[A-Za-z0-9_-]{11}$/`.
  - At most 50 ids. Invalid ids are dropped.

## Review Focus

1. **A video that blocks embedding (player error 101 or 150) partway through the queue.** It shows the toast and skips to the next song. If every song in the queue fails, playback stops with the toast and never loops forever. Test: `nextPlayable` in Task 1.
2. **Search quota runs out during the demo (HTTP 403, reason `quotaExceeded`).** The search view shows "Search is resting until tomorrow. Starter playlists still play" and playback keeps working. Test: `youtubeError` in Task 2.
3. **A malformed `#/play` link** (empty, bad ids, more than 50 ids, a missing name). The good ids still load. With no good ids, it shows the not-found view. Test: `parsePlayHash` in Task 1, and `build_link` round-trip in Task 8.
4. **HTML in a playlist name or a YouTube title** (`<img onerror>`) shows as text. Test: `esc` in Task 1, plus a manual check in Task 6.
5. **Deleting or reordering the playlist that's playing.** The current song keeps playing, and the queue keeps its own copy of the songs. Test: `moveItem` returns a new array in Task 1, plus a manual check in Task 5.

---

### Task 1: Pure logic and self-check

**Files:**
- Create: `scripts/lib.js`, `scripts/store.js`
- Rewrite: `check.html`

**Interfaces:**
- **Produces (globals):**
  - `esc(text) -> string`
  - `fmt(seconds) -> "m:ss"`, which returns `"0:00"` for non-finite input
  - `parseISODuration("PT3M31S") -> 211`
  - `shuffle(array) -> new array`
  - `isVideoId(s) -> bool`
  - `buildPlayHash(ids: string[], name: string) -> string`
  - `parsePlayHash(hash: string) -> { ids: string[], name: string } | null`
  - `nextIndex(i, length, repeat: "off"|"all"|"one") -> number`, which returns -1 at the end when repeat is off
  - `nextPlayable(i, length, repeat, failed: Set<number>) -> number`, which returns -1 when nothing playable is left
  - `moveItem(array, from, to) -> new array`
  - `addRecent(list, song, max = 10) -> new list`
  - `store.get(key, fallback)` and `store.set(key, value)`, which keep the current behavior: arrays drop falsy entries, and a wrong type falls back
- **Song shape:** `{ id, title, channel, seconds, thumb }`

- [ ] **Step 1: Write failing asserts in `check.html`.** Load `scripts/store.js` and `scripts/lib.js`, then assert:
  - `esc('<img onerror=x>') === '&#60;img onerror=x&#62;'`
  - `fmt(211) === "3:31"` and `fmt(NaN) === "0:00"`
  - `parseISODuration("PT1H2M3S") === 3723` and `parseISODuration("PT45S") === 45`
  - `shuffle([1,2,3,4]).sort().join() === "1,2,3,4"`
  - `buildPlayHash(["dQw4w9WgXcQ"], "Road trip") === "#/play?ids=dQw4w9WgXcQ&name=Road%20trip"`
  - `parsePlayHash("#/play?ids=dQw4w9WgXcQ,bad,dQw4w9WgXcQ&name=A%26B")` deep-equals `{ ids: ["dQw4w9WgXcQ","dQw4w9WgXcQ"], name: "A&B" }`
  - `parsePlayHash("#/play?ids=bad")` returns `null`, and 60 valid ids parse to a length of 50
  - `nextIndex(2, 3, "off") === -1`, `nextIndex(2, 3, "all") === 0`, `nextIndex(1, 3, "one") === 1`
  - `nextPlayable(0, 3, "all", new Set([1,2,0])) === -1` and `nextPlayable(0, 3, "off", new Set([1])) === 2`
  - `moveItem(a, 0, 2)` returns `[b, c, a]` for `a = [a, b, c]`, and leaves `a` unchanged
  - `addRecent` keeps 10 entries, newest first, with no duplicate ids
  - storage fallbacks: bad JSON, `[null]` and the wrong type, as the current `check.html` tests them

  The last line of the page logs `"self-check passed"` only if every assert holds.
- [ ] **Step 2:** Serve the repo with `python -m http.server 8131` and open `/check.html`. Expected: assertion errors, with no "self-check passed".
- [ ] **Step 3:** Implement the functions in `scripts/lib.js` and `scripts/store.js`. Port `store` and `esc` from the current `scripts/player.js`. `nextPlayable` walks `nextIndex` at most `length` times.
- [ ] **Step 4:** Reload `/check.html`. Expected: the console shows `self-check passed` and no errors.
- [ ] **Step 5:** Ready to commit: "Add pure logic and self-check for prototype".

### Task 2: YouTube Data API client

**Files:**
- Create: `scripts/config.js`, `scripts/youtube.js`
- Test: `check.html`

**Interfaces:**
- **Consumes:** `store`, `parseISODuration` and `isVideoId` from Task 1.
- **Produces:**
  - `YT_KEY`, a string from `config.js`
  - `youtubeError(status, body) -> "quota"|"key"|"network"|"other"`
  - `async ytSearch(query) -> song[]`: up to 10 embeddable songs, cached in `tv-search-cache` (the last 30 queries)
  - `async ytVideos(ids) -> song[]`: batches of 50, keeping only `status.embeddable` videos
  - `async ytPlaylist(playlistIdOrUrl) -> { songs: song[], skipped: number }`
  - Each one throws `Error` with `.kind` set to the `youtubeError` result.

- [ ] **Step 1: Add asserts to `check.html`:**
  - `youtubeError(403, { error: { errors: [{ reason: "quotaExceeded" }] } }) === "quota"`
  - `youtubeError(400, { error: { errors: [{ reason: "keyInvalid" }] } }) === "key"`
  - `youtubeError(0, null) === "network"`
  - A playlist URL `https://www.youtube.com/playlist?list=PLabc123` resolves to the id `PLabc123` through an exported `playlistIdFrom(input)`.
- [ ] **Step 2:** Reload `check.html`. Expected: these asserts fail.
- [ ] **Step 3:** Implement the functions with `fetch` against `https://www.googleapis.com/youtube/v3/`.
  - **Search:** `search?part=snippet&type=video&videoEmbeddable=true&maxResults=10&q=…`, then `videos?part=snippet,contentDetails,status&id=…`.
  - **Thumbnails:** take `snippet.thumbnails.medium.url`.
  - **Cache:** the key is the lowercased, trimmed query.
  - **Config:** `config.js` sets `const YT_KEY = "";` and is committed empty. Jacob pastes his referrer-restricted browser key into it.
- [ ] **Step 4:** Reload `check.html`. Expected: `self-check passed`.
- [ ] **Step 5:** Ready to commit: "Add YouTube Data API client".

### Task 3: Starter albums data

**Files:**
- Create: `cli/build_starter.py`, `data/starter.json`

**Interfaces:**
- **Produces:** `data/starter.json` = `[{ id: "blonde"|"wish-you-were-here"|"astroworld", name, artist, songs: [song] }]`, in album track order.
- **Consumes:** `search(query, key, cache_path)` from Task 8. If Task 8 isn't done yet, write that function first in `cli/tunevault.py`, because this script imports it.

- [ ] **Step 1:** Write the track lists into `cli/build_starter.py` as constants:
  - Blonde (Frank Ocean, 17 tracks)
  - Wish You Were Here (Pink Floyd, 5 tracks)
  - Astroworld (Travis Scott, 17 tracks)

  For each track the script searches `"<artist> <title>"` and takes the first embeddable result whose channel name contains the artist name, or ends with "- Topic". It prints the tracks it skipped. Running it with a key costs about 3,900 quota units, once.
- [ ] **Step 2:** Run `TUNEVAULT_YT_KEY=<cli key> python cli/build_starter.py > data/starter.json`. Expected: valid JSON with 3 albums. The skip list prints to stderr.
- [ ] **Step 3:** Open 3 ids from each album in the embedded player test from Task 4, or in `https://www.youtube.com/embed/<id>`. Expected: they play.
- [ ] **Step 4:** Ready to commit: "Add starter albums". The README lists skipped tracks.

**Blocked until Jacob creates the API keys.** Do Tasks 4–8 first if needed, using a hand-made `data/starter.json` with 2–3 known embeddable ids.

### Task 4: App shell, router and player

**Files:**
- Rewrite: `index.html`, `styles/tunevault.css`
- Create: `scripts/player.js`, `scripts/app.js`
- Delete: `playlist.html`, `audio/`, `scripts/home.js`, `scripts/playlist.js`, `scripts/library.js`, `images/cover-*.svg`

**Interfaces:**
- **Consumes:** Tasks 1–2.
- **Produces:**
  - `Player.playQueue(songs, startIndex, sourceId)`
  - `Player.playNext(song)`
  - `Player.addToQueue(song)`
  - `Player.current() -> { song, sourceId } | null`
  - `document` event `"trackchange"` with `detail: { song, sourceId }`
  - `route(hash) -> { view: "home"|"search"|"playlist"|"liked"|"import"|"server"|"play"|"notfound", param }`, a pure function in `lib.js` with asserts added to `check.html`
  - `render()` in `app.js`, which redraws `<main>` from the current hash on `hashchange`

- [ ] **Step 1:** Add `route` asserts to `check.html`:
  - `route("#/") → home`
  - `route("#/playlist/abc") → { view: "playlist", param: "abc" }`
  - `route("#/search?q=x") → { view: "search", param: "x" }`
  - `route("#/nope") → notfound`
  - `route("") → home`

  Run them and confirm they fail, then implement `route` and confirm they pass.
- [ ] **Step 2:** Build `index.html`: the sidebar, `<main id="view">`, the Now playing aside containing `<div id="yt-player">`, and the play bar. Load the IFrame API from `https://www.youtube.com/iframe_api`. Follow the Layout section of the spec and the approved mockup `.superpowers/brainstorm/1756-1796506734/content/layout-a-v2.html`.
- [ ] **Step 3:** Implement `player.js`:
  - **Queue:** keep a copy of the songs.
  - **Order:** keep a play order, shuffled when `tv-shuffle` is on.
  - **Controls:** previous restarts the song if more than 3 s have played.
  - **When a song ends:** move on with `nextPlayable`.
  - **On error 101 or 150:** add the index to `failed`, show the toast, and skip.
  - **Volume:** set from `tv-volume`.
  - **Seek bar:** a range input, updated every 250 ms while playing.
  - **Recently played:** on each `trackchange`, `addRecent` writes to `tv-recent`.
  - **Playing light:** the brass dot follows `trackchange`.
- [ ] **Step 4:** Make Home render starter albums from `fetch("data/starter.json")`, then Recently played. Make the playlist view render starter albums read-only.
- [ ] **Step 5: Verify in the browser** (preview server):
  - Play Blonde: the video shows in the panel, the play bar updates, and next, previous, shuffle and repeat behave.
  - Navigate to another view and back: playback never stops.
  - The console has no errors, and `check.html` still passes.
- [ ] **Step 6:** Ready to commit: "Rebuild TuneVault as a single-page YouTube player".

### Task 5: Playlists, liked songs and queue actions

**Files:**
- Create: `scripts/library.js` (new contents: user playlists and liked songs)
- Modify: `scripts/app.js`, `styles/tunevault.css`

**Interfaces:**
- **Consumes:** `store`, `moveItem`, `Player`.
- **Produces:**
  - `Library.all() -> playlist[]`
  - `Library.create(name) -> playlist`
  - `Library.rename(id, name)`
  - `Library.remove(id)`
  - `Library.addSong(id, song)`
  - `Library.removeSong(id, index)`
  - `Library.move(id, from, to)`
  - `Library.copyStarter(starter) -> playlist`
  - `Library.isLiked(songId)` and `Library.toggleLike(song) -> bool`
  - **Ids:** each playlist id is `"p" + Date.now().toString(36)`.

- [ ] **Step 1:** Add asserts to `check.html`, using a cleared `localStorage`:
  - create, then rename, then addSong twice, then move(0, 1), then removeSong(0) leaves the second song alone
  - toggleLike twice leaves it unliked
  - remove deletes the playlist

  Save and restore `localStorage` around them, as the current check does. Run them and confirm they fail.
- [ ] **Step 2:** Implement `Library`. Run `check.html` again. Expected: passes.
- [ ] **Step 3:** Wire up the UI:
  - **Sidebar:** the "New playlist" button.
  - **Playlist header:** Rename and Delete. Delete asks with `confirm()`.
  - **Every song row:** a heart, and a menu with Play next, Add to queue, Add to playlist, and Remove (in your own playlists only).
  - **Reordering:** drag rows to reorder, plus Move up and Move down buttons.
  - **Starter albums:** a "Save a copy" button.
  - **Queue:** the queue list in the Now playing panel.
- [ ] **Step 4: Verify in the browser:**
  - Delete the playlist that's playing: the song keeps playing.
  - Reorder while playing: the playing light stays on the right row.
  - A playlist named `<img src=x onerror=alert(1)>` shows as text.
- [ ] **Step 5:** Ready to commit: "Add playlists, liked songs and queue actions".

### Task 6: Search, Import, Server preview and the CLI link view

**Files:**
- Modify: `scripts/app.js`, `styles/tunevault.css`

**Interfaces:**
- **Consumes:** `ytSearch`, `ytPlaylist`, `ytVideos`, `parsePlayHash`, `Library`, `Player`.

- [ ] **Step 1: Search view.** Submitting the box sets `#/search?q=…`, and the results render as song rows.
  - **Errors:** on `kind === "quota"`, show "Search is resting until tomorrow. Starter playlists still play". On `"key"`, show "Search needs a YouTube key. See the README".
  - **Empty results:** show `No songs match "<query>"`.
- [ ] **Step 2: Import view.** Two forms:
  - **A playlist link:** goes to `ytPlaylist` and creates a playlist named "Imported playlist", which the user can rename. It says how many songs it skipped.
  - **A pasted list:** each non-empty line, up to 10, goes to `ytSearch` and takes the first result. Lines with no result are listed back to the user.
  - Both open the new playlist when they finish.
- [ ] **Step 3: Server view.** Static copy titled "Team server · preview", following the spec, with a sample list built from the starter data. It makes no network calls.
- [ ] **Step 4: `#/play` view.** It calls `parsePlayHash`, then `ytVideos(ids)`, or uses the starter data when the ids are all in it, which costs no quota. It shows a temporary playlist with Play and "Save as playlist". It doesn't autoplay.
- [ ] **Step 5: Verify in the browser:**
  - A search with a key returns rows and plays.
  - Repeating the same search makes no network request (check the network log).
  - Opening `#/play?ids=<two starter ids>&name=Test` shows the two songs.
  - Opening `#/play?ids=bad` shows the not-found view.
- [ ] **Step 6:** Ready to commit: "Add search, import, server preview and CLI links".

### Task 7: Phone and tablet layouts

**Files:**
- Modify: `styles/tunevault.css`, `index.html`, `scripts/app.js`

- [ ] **Step 1:** Under 768 px:
  - One column, with tabs along the bottom: Home, Search, Import, Library.
  - The `#yt-player` box sits full width under the header whenever a song is loaded (aspect 16:9, `min-height: 200px`).
  - The controls sit above the tabs.
  - Tapping the title opens a full-screen Now playing view with the queue.
  - The footer line with the year and last-modified date goes in Library.

  Between 768 and 1023 px: an icon-only sidebar, 64 px wide.
- [ ] **Step 2: Verify:**
  - Resize to 375 × 812 and 800 × 1024.
  - The player box measures at least 200 px tall (`getBoundingClientRect`).
  - Nothing overflows sideways.
  - Playback continues across tab switches.
- [ ] **Step 3:** Ready to commit: "Add phone and tablet layouts".

### Task 8: CLI

**Files:**
- Create: `cli/tunevault.py`

**Interfaces:**
- **Produces (module functions):**
  - `build_link(base: str, ids: list[str], name: str) -> str`, which gives the same hash as the JS `buildPlayHash` (`urllib.parse.quote(name, safe="")`)
  - `should_open_browser(env: dict) -> bool`, which is False when `SSH_CONNECTION` is set or `DISPLAY` and `WAYLAND_DISPLAY` are both unset on Linux
  - `load_json(path, fallback)`
  - `save_json_atomic(path, data)`, which writes a temporary file, then `os.replace`
  - `search(query, key, cache_path) -> list[dict]`, which uses the same endpoints as `youtube.js`, keeps the last 30 queries in its cache, and raises `QuotaError` on quotaExceeded
  - `main()`
- **Environment:** `TUNEVAULT_YT_KEY`, and `TUNEVAULT_URL` (default `https://nuggetofwisdom.github.io/tunevault/`).
- **Data:** `~/.tunevault/playlists.json` and `~/.tunevault/search-cache.json`. Starter data comes from `data/starter.json` next to the repo root, or is fetched from `<TUNEVAULT_URL>data/starter.json`.

- [ ] **Step 1:** Write `self_check()`, run by `--self-check`. It asserts:
  - `build_link("https://x/", ["dQw4w9WgXcQ"], "Road trip") == "https://x/#/play?ids=dQw4w9WgXcQ&name=Road%20trip"`
  - `should_open_browser({"SSH_CONNECTION": "1 2 3 4"})` is False
  - `save_json_atomic` then `load_json` round-trips in a temporary directory
  - `load_json` on a corrupt file returns the fallback

  It prints `self-check passed`.
- [ ] **Step 2:** Run `python cli/tunevault.py --self-check`. Expected: it fails, because the functions are missing.
- [ ] **Step 3:** Implement the module and `main()`, a numbered menu:
  1. Search YouTube
  2. Starter playlists
  3. My playlists
  4. Quit

  - Pick a song or playlist, then: Play now (gives a link), Add to playlist, or Back.
  - Without a key, Search prints "Search is off: no YouTube key on this machine".
  - Any bad input reprints the menu. Ctrl-C and EOF exit cleanly.
- [ ] **Step 4:** Run `python cli/tunevault.py --self-check`. Expected: `self-check passed`.
- [ ] **Step 5:** Run it by hand:
  - With `SSH_CONNECTION=x`, choosing a starter album prints a link. Opening the link in the browser plays that album.
  - Without `SSH_CONNECTION`, on a desktop, it opens the browser.
- [ ] **Step 6:** Ready to commit: "Add link-based TuneVault CLI".

### Task 9: README, SSH setup, wireframes and wrap-up

**Files:**
- Create: `README.md`, `images/wireframe-prototype-home.svg`, `images/wireframe-prototype-playlist.svg`
- Modify: `CLAUDE.md` (gitignored: the status section only)

- [ ] **Step 1: Write `README.md`.** Use the sections listed in the spec. It also covers:
  - **API key setup:** two Google Cloud projects, YouTube Data API v3 turned on, the browser key restricted to `https://nuggetofwisdom.github.io/*` and `http://localhost:*`, and where each key goes.
  - **SSH setup on a Debian or Ubuntu VM:**
    - `adduser tunevault`, then set the shared password.
    - Clone to `/opt/tunevault`.
    - Add an `/etc/ssh/sshd_config` block:

      ```
      Match User tunevault
          PasswordAuthentication yes
          ForceCommand /usr/bin/python3 /opt/tunevault/cli/tunevault.py
          AllowTcpForwarding no
          X11Forwarding no
          PermitTunnel no
          AllowAgentForwarding no
      ```

    - Put `TUNEVAULT_YT_KEY` in the forced environment. Running `env TUNEVAULT_YT_KEY=… /usr/bin/python3 …` inside the ForceCommand is fine.
    - Run `sudo systemctl reload ssh`.
  - **The tracks** skipped from the starter albums.
  - **A statement** that the site plays through YouTube's embedded player and downloads nothing.
- [ ] **Step 2: Draw the two wireframe SVGs**, desktop and 360 px phone side by side, in the same style as the existing wireframes. Follow the spec's Layout section.
- [ ] **Step 3: Final checks:**
  - Run the unslop checklist on every view.
  - Grep for banned patterns: `gradient|uppercase|letter-spacing|font-weight: *[6-9]00|italic|@keyframes|infinite|!` in the copy.
  - `check.html` passes, and `python cli/tunevault.py --self-check` passes.
  - Run the ponytail review.
- [ ] **Step 4:** Ready to commit: "Add README, SSH setup and prototype wireframes". Push only with Jacob's OK.
