# TuneVault prototype: design

* **Author:** Jacob Mumford
* **Date:** 2026-12-05
* **Due:** class presentation on 2026-12-07 (two days from now)

## Intent

TuneVault is for people who want Spotify's features without paying for Spotify. Jacob's team presents it in class in two days. They need a working prototype to show, not a production service.

Two things must work live in the presentation:

1. **The website:** a Spotify-like player that searches YouTube, keeps playlists, and plays Blonde by Frank Ocean.
2. **A Linux CLI:** anyone can reach it over SSH. It lets them search and build playlists, then hands playback to the website through a link.

This replaces the current site in this repo (`C:\Users\jacob\wdd131\tunevault`, live at https://nuggetofwisdom.github.io/tunevault/). The old two-page player, the Creative Commons MP3s and the request form all go.

## Goals

- **Search:** a search box returns YouTube results as a song list. From each result you can play it, add it to a playlist, or add it to the queue.
- **Playlists:**
  - Create, rename and delete.
  - Add and remove songs.
  - Reorder by dragging, with Move up and Move down buttons for keyboard users.
- **Liked songs:** a heart on every song, and the liked songs form their own playlist.
- **Queue:**
  - Play next, and Add to queue.
  - The queue shows in the Now playing panel.
- **Play bar:** shuffle, previous, play/pause, next, repeat (off, all, one), a seek bar, and volume.
- **Import:**
  - Paste a YouTube playlist link.
  - Or paste a song list, one song per line, with each line searched on YouTube. This is capped at 10 lines because of quota.
- **Starter playlists:** they're built in, so a first-time visitor and the demo can play music without using any search quota. One of them is Blonde by Frank Ocean.
- **Server mode preview:** one screen that shows what the team server version will be. It's clearly labeled as a preview and makes no network calls.
- **CLI:** a numbered-menu program over SSH. Search, starter playlists, build a playlist, then get a link that plays it on the website.
- **New wireframes:** Home and Playlist, each at desktop and phone size, saved as SVGs in `images/`. They replace the current `wireframe-home.svg` and `wireframe-playlist.svg` in this repo.
- **README.md** for GitHub.

## Non-goals

- Accounts, or syncing between devices. Everything lives in the browser's localStorage.
- Artist and album pages. YouTube doesn't give clean artist or album data.
- Lyrics, podcasts, social features and recommendations.
- Real downloads to a server. Saving songs to the team's Linux server (Navidrome, private over Tailscale) is a later phase, brainstormed separately.
- Offline playback in the browser.
- Spotify login and the Spotify Web API. Development mode allows only 5 allowlisted users, and Spotify's developer policy bars mixing Spotify content with another service's streams.

## Anti-goals (a failure even if it technically works)

- **Hiding the YouTube player, shrinking it below 200 × 200 px, or stripping its ads.** Free listening is legitimate only through YouTube's own visible embedded player.
- **Any yt-dlp or mpv playback, or any downloading, in either the website or the CLI.**
- **A screen or copy that suggests the site downloads songs or hands out copies.** The Server mode preview says plainly that it's for the team's private server and isn't built yet.
- **Copying Spotify's branding or look.** Only the layout patterns are borrowed. TuneVault keeps its own colors, fonts and logo.
- **A public SSH login that gives anyone a shell.**

## Constraints

- About two days of build time.
- **Static site on GitHub Pages:** vanilla HTML, CSS and JS, with no framework and no build step. This is still Jacob's WDD 131 course.
- **YouTube Data API v3 quota:** 10,000 units a day per project.
  - Search costs 100 units per call, so about 100 searches a day.
  - Looking up video details costs 1 unit.
  - Reading a playlist costs 1 unit per 50 songs.
  - The browser key is visible in the page source. Locking it to the site's address keeps others from using it.
- **YouTube player:** the player must stay visible with a viewport of at least 200 × 200 px. Some videos block embedding, and the player reports those as error 101 or 150.
- **Git:** commit as Jacob with no Claude attribution (see CLAUDE.md). Ask before committing or pushing.

## Approaches

**Website (chosen: A)**

- **A. One page that swaps views in place, vanilla JS, with hash routes (chosen).** The YouTube player lives in a panel that's never reloaded, so music keeps playing as you navigate, as in Spotify. There's no build step, which fits the course.
- **B. Separate HTML pages, like the current site.** Rejected: every navigation reloads the page and stops the music.
- **C. A framework such as React with a build step.** Rejected: more setup, possibly against course rules, and no payoff in two days.

**CLI (chosen: link-based)**

- **Link-based (chosen).** The CLI never plays audio. Picking a song or playlist produces a website link.
  - On a machine with a display it opens the link in the browser.
  - Over SSH it prints the link.
  - It's one code path that stays within YouTube's rules.
- **A full-screen terminal interface.** Rejected for time: about a day of extra work.
- **mpv and yt-dlp playback.** Rejected: it skips YouTube's player and its ads (an anti-goal).
- **Playing audio over SSH.** Not possible: SSH carries text, so the sound would play on the server's speakers.

## Visual direction (agreed with Jacob, applying the unslop skill)

- **Product:** a free music player that finds songs on YouTube and keeps your playlists in your browser, for people who want Spotify's features without paying for it.
- **Character:** after hours, exact, a little warm.
- **World:** the logo's vault. Dark metal, brass hardware and small status lights, like a server shelf at night. The existing colors, fonts and logo stay.
- **Moments:**
  - The Now playing panel: the video, and the song title set large under it.
  - Playlist covers: a 2×2 grid of the first four songs' YouTube thumbnails. A playlist with fewer than four songs shows the first thumbnail full size, and an empty one shows a plain Graphite tile with the vault mark.
- **Signature:** a brass playing light. It's a small brass dot wherever the current song shows: its row, its playlist in the sidebar, and the queue. It appears nowhere else.

**Design tokens** (from CLAUDE.md, unchanged):

- **Colors:** Midnight #0F1420, Graphite #1E2636, Brass #F2A93B, Signal #5CC8D6, Paper #F3F1EC, Muted #9AA3B2. Hairlines are Paper at 8%.
- **Brass is used only for:** the play buttons, the playing song's title, and the playing light.
- **Fonts:** Space Grotesk 500 for headings, Inter 400/500 for body, and a monospace stack with tabular figures for times and counts.
- **Icons:** Lucide, 16 px, 1.5 stroke, in the color of the nearby text. No emoji.
- **Spacing and shape:** a 4 px grid. Radii are 8 for controls, 12 for panes and cards, and 4 for thumbnails.
- **Never use:** gradients, glows, uppercase tracked labels, weight 700 or more, italics, exclamation marks, trailing periods on labels, or a greeting headline. The Home title is "Home".
- **Motion:** color, background, opacity and transform only, at 120–200 ms with `cubic-bezier(0.22, 1, 0.36, 1)`. No loops.

The approved mockup is `.superpowers/brainstorm/1756-1796506734/content/layout-a-v2.html`. That folder is gitignored, so open it locally.

## Layout

**Desktop (1024 px and up):** a three-column shell that fills the viewport, with a play bar along the bottom.

- **Left sidebar, 240 px:**
  - The brand: the vault mark and "TuneVault".
  - Navigation: Home, Search, Import, Server.
  - "Your playlists": Liked songs first, then the user's playlists. Each row shows its cover, name and song count. The playing light sits on the playlist the current song came from.
  - A "New playlist" button.
- **Middle:** the current view, which scrolls on its own.
- **Right Now playing panel, 320 px:**
  - The YouTube player box, at least 288 × 200. The video is letterboxed inside the box, so the 200 px minimum always holds.
  - The title, set large, and the channel name.
  - A heart button.
  - "Next in queue".
- **Play bar:**
  - Left: the current song's thumbnail, title and channel.
  - Middle: shuffle, previous, play/pause (brass), next and repeat, with the time, the seek bar (Signal blue) and the duration under them.
  - Right: a queue toggle that scrolls the right panel to the queue, and volume.

**Phone (under 768 px):** one column.

- The video sits in a full-width box under the header whenever a song is loaded. At 360 px wide it's 360 × 203, so the 200 px minimum holds and the player is never hidden.
- Tabs along the bottom: Home, Search, Import, Library. Library lists the playlists and Server.
- Play controls sit above the tabs.
- Tapping the song title opens a full-screen Now playing view with the queue.

This changes the approved mockup on one point. The mockup showed a mini player without the video, and the video can't be hidden while it plays.

**Tablet (768–1023 px):** the sidebar collapses to icons (64 px), and the right panel stays.

## Views and routes

| Route | View |
|---|---|
| `#/` | **Home.** Your playlists as cover cards, then the starter playlists, then "Recently played" (the last 10 songs). |
| `#/search?q=…` | **Search.** One search box and a song list of up to 10 results. Each row shows the thumbnail, title, channel, length, and a heart and a menu: Play next, Add to queue, Add to playlist. |
| `#/playlist/<id>` | **Playlist.** The header has the cover, name, song count, total length, Play (brass), Shuffle, Rename and Delete. Below it is the song table. Starter playlists are read-only, and a "Save a copy" button makes an editable copy. |
| `#/liked` | **Liked songs.** The same view as a playlist. |
| `#/import` | **Import.** Two forms: a YouTube playlist link, and a pasted song list of up to 10 lines. Either creates a new playlist and opens it. |
| `#/server` | **Server mode preview.** A static screen titled "Team server · preview". It explains that songs will be saved to the team's private Linux server and played without ads, for team members only, and that this isn't built yet. It shows a sample library list. No network calls. |
| `#/play?ids=<id,id,…>&name=<text>` | **Link from the CLI.** Loads those videos as the queue and shows them as a temporary playlist with a "Save as playlist" button. Playback starts when the user presses Play, because browsers block autoplay with sound. |

An unknown route or playlist id shows "We couldn't find that page" with a link to Home.

## Data (localStorage)

- **A song:** `{ id: <YouTube video id>, title, channel, seconds, thumb }`.
- **Keys:**

| Key | Holds |
|---|---|
| `tv-playlists` | `[{ id, name, songs: [song] }]` |
| `tv-liked` | `[song]` |
| `tv-recent` | `[song]`, the newest 10, with no duplicates |
| `tv-volume` | 0–100 |
| `tv-shuffle` | on or off |
| `tv-repeat` | `off`, `all` or `one` |
| `tv-search-cache` | `{ "<lowercase query>": [song] }`, keeping the last 30 queries |

- Every read falls back to a default on bad JSON or the wrong shape, as the current `store.get` does.
- Writes that fail because storage is full or blocked are ignored, so the app keeps working.
- Starter playlists live in `data/starter.json`. The website (with `fetch`) and the CLI both read that same file.

## YouTube

- **Search:** `search.list` with `part=snippet`, `type=video`, `videoEmbeddable=true` and `maxResults=10`. Then one `videos.list` call with `part=contentDetails` gets the lengths. Results are cached by query in localStorage, so repeating a search costs nothing.
- **Import a playlist:** `playlistItems.list` pages of 50, then `videos.list` in batches of 50 for lengths and embeddability. Videos that block embedding are left out, and the user is told how many were skipped.
- **Player:** one `YT.Player` from the IFrame API, created once in the Now playing panel. The play bar drives it with play, pause, seek, volume and load.
  - When a song ends, next follows the shuffle and repeat settings.
  - On error 101 or 150, it shows "This video can't play outside YouTube" and moves to the next song.
- **When the quota is used up (HTTP 403 quotaExceeded):** it shows "Search is resting until tomorrow. Starter playlists still play" and leaves playback working.
- **The key:** stored in `scripts/config.js`.

## CLI

- **File:** `cli/tunevault.py`. Python 3.10+ with only the standard library, so there's nothing to install.
- **The menu, in plain numbered choices:**
  1. Search YouTube
  2. Starter playlists
  3. My playlists
  4. Quit
- **Search:** uses the same API calls as the website. The key comes from the `TUNEVAULT_YT_KEY` environment variable. Without a key, Search says it's off and the rest still works.
- **Songs and playlists:** a chosen song can be played now (makes a link) or added to a playlist. Playlists are saved in `~/.tunevault/playlists.json`.
- **The link:** `<base>/#/play?ids=…&name=…`. The base comes from `TUNEVAULT_URL` and defaults to https://nuggetofwisdom.github.io/tunevault/.
- **Opening or printing the link:**
  - If `SSH_CONNECTION` is set, or there's no display, it prints the link.
  - Otherwise it opens the link with Python's `webbrowser` module.
- **SSH access:** a dedicated `tunevault` user whose `sshd_config` `Match User` block sets `ForceCommand python3 /opt/tunevault/cli/tunevault.py` and turns off forwarding, so the connection can never become a shell. The README gives the setup steps.

## Self-check

`check.html` is rewritten to test the new pure logic with `console.assert` and print "self-check passed". It covers:

- the queue order with shuffle and repeat
- the next and previous rules
- reading and building the `#/play` link
- turning ISO 8601 lengths into m:ss
- storage falling back to defaults
- the playlist add, remove and move helpers

The CLI gets a `--self-check` flag that tests its link building.

## Files

- **Rewritten:** `index.html`, `styles/tunevault.css`, `scripts/*.js` (split by job, for example `store.js`, `youtube.js`, `player.js`, `views.js`, `app.js`), and `check.html`.
- **New:** `data/starter.json`, `scripts/config.js`, `cli/tunevault.py`, `README.md`, and the new wireframe SVGs.
- **Removed:** `playlist.html`, `audio/`, and the old cover SVGs.
- **Kept as is:** `site-plan.html`, `styles/site-plan.css`, and the logo and icon SVGs.

## README

The README covers:

- what TuneVault is, and that it's a class prototype
- the live link
- a screenshot
- the features
- how to run it locally (`python -m http.server`) and add a YouTube key
- the CLI: running it locally, and over SSH
- the SSH server setup
- how YouTube playback works and why the player stays visible
- that Server mode is a preview
- credits and the course

There are no badges and no hype words.

## Decided after review

- **The graded plan doesn't bind the build.** Jacob confirmed that the instructor doesn't require the final site to match the plan, and told us to set the old wireframes aside. The graded plan stays live in the old repo, `nuggetofwisdom.github.io/wdd131/tunevault/site-plan.html`. The copy of `site-plan.html` in this repo stays untouched.
- **Wireframe file names (my call):** the new files are `images/wireframe-prototype-home.svg` and `images/wireframe-prototype-playlist.svg`. The old two stay, so the local plan copy doesn't break.
- **Course JS kept (my call):** the bottom of the sidebar shows "© <year> TuneVault · Last modified <document.lastModified>", filled in by JS. On phone it sits at the bottom of the Library tab.
- **CLI playlists (my call):** everyone who connects over SSH shares one playlists file, as a shared team library. Writes go to a temporary file that is then renamed into place, so two sessions can't leave a half-written file. If two people save at the same moment, the last save wins.
- **API keys (my call):** two Google Cloud projects, one for the website and one for the CLI, so each gets its own 10,000-unit daily quota. The CLI caches searches in `~/.tunevault/search-cache.json`, the same way the website does.
- **Build order, if time runs out (my call):**
  1. The player, starter playlists, search, the `#/play` link and the CLI.
  2. Playlists, liked songs and the queue.
  3. Import, the Server preview, the tablet layout, the wireframes and the README.

  Anything from step 3 that isn't done becomes a labeled stub.

- **SSH login (Jacob):** a shared password announced in class, for the single `tunevault` user. `PasswordAuthentication yes` applies only inside that user's `Match` block. No forwarding, no TTY tricks, and no shell.
- **Starter playlists (Jacob):** Blonde (Frank Ocean), Wish You Were Here (Pink Floyd) and Astroworld (Travis Scott). Each is the album's tracks, in album order, as embeddable YouTube videos. Tracks that block embedding are left out and listed in the README.

## Left to the builder

- **The JS file split, and how views render.** Template literals into one `<main>` element are fine. Escape all text from YouTube or the user.
- **The exact copy for empty states and toasts,** following the copy rules above.
- **Drag-and-drop details,** as long as Move up and Move down buttons exist for keyboard users.
- **Wireframe drawing style,** as long as it matches the layout above.

## Open questions for Jacob

1. **Where the SSH CLI runs, so classmates can reach it during class.**
   - Options: a small cloud VM, the presenting laptop on the classroom network, or the home server.
   - Opening the home server to the internet is the riskiest option.
2. **The YouTube API key.** Jacob creates a Google Cloud project, turns on YouTube Data API v3, and makes two keys:
   - a browser key locked to `nuggetofwisdom.github.io/*` and `localhost`
   - a CLI key for the SSH machine
3. **Blonde.** The starter playlist needs video ids for Blonde tracks that allow embedding. They can only be checked once a key exists. If none embed, the demo needs another album.
