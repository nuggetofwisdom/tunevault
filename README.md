# TuneVault

A music player in your browser for people who want Spotify's basics without paying for them. Search YouTube, make playlists, like songs and keep a queue. Nothing to install and no account.

TuneVault is a class prototype: the final project for WDD 131 (Dynamic Web Fundamentals) at BYU-Idaho, by Jacob Mumford and team.

**Live site:** https://nuggetofwisdom.github.io/tunevault/

![TuneVault playing Blonde by Frank Ocean, with the sidebar, the song list, the YouTube player in the Now playing panel and the play bar](images/screenshot.jpg)

## What it does

- **Home:** your playlists, three starter albums and the last 10 songs you played.
- **Search:** up to 10 songs from YouTube per search. Songs from the starter albums also match, and those need no key.
- **Playlists:** make, rename and delete them. Reorder songs by dragging, or with Move up and Move down. Starter albums are read-only; "Save a copy" makes one you can edit.
- **Liked songs:** the heart on any song.
- **Queue:** Play next, Add to queue, shuffle, and repeat (all or one song). The Now playing panel lists what's next.
- **Import:** paste a YouTube playlist link, or a list of up to 10 song names that are each searched on YouTube.
- **Links:** `#/play?ids=<id>,<id>&name=<name>` opens those songs as a temporary playlist. The CLI makes these.
- **Phone and tablet:** tabs along the bottom on phones, an icon sidebar on tablets.

Your playlists, likes and recently played songs are saved in your browser's `localStorage`. Clearing site data removes them.

## Starter albums

- *Blonde*, Frank Ocean (17 songs)
- *Wish You Were Here*, Pink Floyd (5 songs)
- *Astroworld*, Travis Scott (17 songs)

Every track of each album is included, taken from the official uploads on the artists' YouTube channels (their Topic or VEVO channels). If YouTube later blocks one of them from playing outside youtube.com, the player skips it and says so.

## How playback works

Every song plays in YouTube's own embedded player, through the [IFrame Player API](https://developers.google.com/youtube/iframe_api_reference). TuneVault doesn't download, store or re-host any audio.

YouTube's rules for embedded players say the player has to stay visible, at least 200 × 200 pixels, with its ads left alone. So the video always shows: in the Now playing panel on desktop (at least 288 × 200), and full width under the header on phones while a song is loaded. Videos whose owners turn off embedding can't play here, so search and import leave them out.

## Run it on your computer

```
python -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` straight from the folder won't work, because the YouTube player needs a web address.

`check.html` runs the self-check in the browser; open it and read the console. The same check runs in Node with `node tests/run.js`.

## YouTube API keys

Search, import, and links with songs outside the starter albums use the YouTube Data API v3. Without a key, everything else still works: the starter albums, playlists, likes and the queue.

There are two keys from two Google Cloud projects, one for the website and one for the CLI, so each gets its own quota of 10,000 units a day. A search costs 100 units, so that's about 100 searches a day each. Looking up videos costs 1 unit per 50. Both the website and the CLI remember the last 30 searches, so repeating one costs nothing.

**Website key**

1. In the [Google Cloud console](https://console.cloud.google.com/), make a project, for example `tunevault-web`.
2. Go to APIs & Services, then Library, and turn on **YouTube Data API v3**.
3. Go to Credentials, then Create credentials, then **API key**.
4. Edit the key:
   - Application restrictions: **Websites**, with `https://nuggetofwisdom.github.io/*` and `http://localhost:*`.
   - API restrictions: **YouTube Data API v3** only.
5. Paste it into `scripts/config.js`: `const YT_KEY = "your key";`

A browser key is always readable in the page source. The website restriction is what keeps other sites from spending its quota.

**CLI key**

Make a second project, for example `tunevault-cli`, the same way. Restrict it by **IP address** to your server's public address, and to YouTube Data API v3. This key lives only on the server (see below), never in the repo.

## The CLI

`cli/tunevault.py` is TuneVault in a terminal. It needs Python 3.10 or newer and nothing else.

It never plays sound. You pick songs in the terminal and it gives you a TuneVault link; opening the link plays them on the website. On a desktop it opens the link in your browser. Over SSH, or on a machine with no display, it prints the link, and most terminals let you click it.

```
python3 cli/tunevault.py
```

```
TuneVault
Pick songs here, then open the link to play them in a browser.

Main menu
  1. Search YouTube
  2. Starter playlists
  3. My playlists
  4. Quit
> 2

Starter albums
  1. Blonde · Frank Ocean
  2. Wish You Were Here · Pink Floyd
  3. Astroworld · Travis Scott
  4. Back
> 1

Blonde · 17 songs
  1. Play all
  2. Pick a song
  3. Back
> 1

Open this link on your computer or phone to play:
https://nuggetofwisdom.github.io/tunevault/#/play?ids=fahxSXoXlsA,x6QJPJO2w40,…&name=Blonde
```

Any song can be played now or added to a playlist. Playlists are saved in `~/.tunevault/playlists.json`, and searches are cached in `~/.tunevault/search-cache.json`.

| Variable | What it does |
|---|---|
| `TUNEVAULT_YT_KEY` | The CLI's YouTube key. Without it, Search says it's off and the rest works. |
| `TUNEVAULT_URL` | The website the links point to. Defaults to `https://nuggetofwisdom.github.io/tunevault/`. Use `http://localhost:8000/` to test locally. |

`python3 cli/tunevault.py --self-check` runs its tests.

## Hosting the CLI over SSH

This lets the class run `ssh tunevault@<server>` with one shared password and land straight in the menu. The account can't get a shell, forward ports or copy files.

Everyone shares one Linux account, so everyone shares one set of CLI playlists, like a team library. Saves are written to a temporary file and then swapped in, so a file is never left half-written, but if two people save at the same moment, the last save wins.

On a Debian or Ubuntu server:

```
sudo apt install python3 git
sudo adduser tunevault
sudo git clone https://github.com/nuggetofwisdom/tunevault.git /opt/tunevault
```

`adduser` asks for the password; that's the shared one you give the class.

Put the CLI key in a file only root and the `tunevault` user can read, instead of in `sshd_config`, which every user on the server can read:

```
echo 'export TUNEVAULT_YT_KEY=your-cli-key' | sudo tee /etc/tunevault.env
sudo chown root:tunevault /etc/tunevault.env
sudo chmod 640 /etc/tunevault.env
```

Add this block at the **end** of `/etc/ssh/sshd_config`:

```
Match User tunevault
    PasswordAuthentication yes
    ForceCommand /bin/sh -c '. /etc/tunevault.env && exec /usr/bin/python3 -I /opt/tunevault/cli/tunevault.py'
    DisableForwarding yes
    PermitTunnel no
    PermitUserRC no
```

`DisableForwarding` turns off every kind of forwarding (ports, Unix sockets, X11 and the agent), so the account can't be used as a tunnel even without running the menu. `python3 -I` ignores the user's own Python packages and settings.

`ForceCommand` runs the menu whatever command the person asks for, including `sftp`, so the account can only ever run TuneVault. Check the file and reload:

```
sudo sshd -t
sudo systemctl reload ssh
```

A shared password on a server open to the internet will draw login attempts from bots. Keep the server on the class network or a private network such as Tailscale, or install `fail2ban`.

To update the CLI later: `sudo git -C /opt/tunevault pull`.

## Team server (preview)

The Server page shows the next step we have in mind: a small Linux server our team runs, which keeps each song as a file and plays it without ads, for team members only. It isn't built. The page is a static preview with no network calls.

## Files

```
index.html            the whole app (one page, hash routes like #/playlist/blonde)
styles/tunevault.css
scripts/config.js     the website's YouTube key
scripts/store.js      localStorage reads that fall back to defaults
scripts/lib.js        pure helpers: times, routes, links, queue order
scripts/youtube.js    YouTube Data API calls and the search cache
scripts/library.js    playlists and liked songs
scripts/icons.js      Lucide icons
scripts/player.js     the YouTube player and the queue
scripts/app.js        the views
data/starter.json     the three starter albums
cli/tunevault.py      the terminal version
check.html, tests/    the self-check
site-plan.html        the original graded site plan
images/               logo, screenshot and wireframes
```

The wireframes for this version are [`images/wireframe-prototype-home.svg`](images/wireframe-prototype-home.svg) and [`images/wireframe-prototype-playlist.svg`](images/wireframe-prototype-playlist.svg). The two older ones belong to the original site plan.

## Credits

- Built by Jacob Mumford and team for WDD 131, Dynamic Web Fundamentals, at BYU-Idaho.
- Music plays from the artists' official YouTube uploads. The songs and album art belong to the artists and their labels.
- Icons: [Lucide](https://lucide.dev) (ISC license).
- Fonts: [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk) and [Inter](https://fonts.google.com/specimen/Inter) (SIL Open Font License).
