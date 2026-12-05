#!/usr/bin/env python3
"""TuneVault in a terminal.

It never plays audio. You pick songs here and it gives you a TuneVault link that plays them in a browser.
Standard library only. Run `python3 tunevault.py --self-check` to test it.

Environment:
  TUNEVAULT_YT_KEY  YouTube Data API key; without it, Search is off and the rest still works
  TUNEVAULT_URL     the website the links point to (default https://nuggetofwisdom.github.io/tunevault/)
"""
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path

DEFAULT_URL = "https://nuggetofwisdom.github.io/tunevault/"
YT_API = "https://www.googleapis.com/youtube/v3/"
DATA_DIR = Path.home() / ".tunevault"
PLAYLISTS = DATA_DIR / "playlists.json"
SEARCH_CACHE = DATA_DIR / "search-cache.json"
MAX_LINK_IDS = 50  # the website reads at most 50 ids from a link


class QuotaError(Exception):
    """The YouTube key used up today's quota."""


class YouTubeError(Exception):
    """Any other YouTube failure, with a message fit to print."""


# ---------- pure helpers ----------

def build_link(base, ids, name):
    """Same link as buildPlayHash() in scripts/lib.js."""
    return f"{base}#/play?ids={','.join(ids)}&name={urllib.parse.quote(name, safe='')}"


def should_open_browser(env, platform=sys.platform):
    """Over SSH, or on Linux with no display, there's no browser to open, so the link gets printed."""
    if env.get("SSH_CONNECTION") or env.get("SSH_TTY"):
        return False
    if platform.startswith("linux") and not (env.get("DISPLAY") or env.get("WAYLAND_DISPLAY")):
        return False
    return True


def clean(text):
    """Drop control characters, so a song title or a name someone typed can't send escape codes to a shared terminal."""
    return re.sub(r"[\x00-\x1f\x7f-\x9f]", "", str(text))


def fmt(seconds):
    s = int(seconds or 0)
    h, m, ss = s // 3600, s % 3600 // 60, s % 60
    return f"{h}:{m:02}:{ss:02}" if h else f"{m}:{ss:02}"


def parse_duration(iso):
    match = re.match(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", iso or "")
    h, m, s = (int(x or 0) for x in match.groups()) if match else (0, 0, 0)
    return h * 3600 + m * 60 + s


def load_json(path, fallback):
    """The saved value, or the fallback when the file is missing, broken or the wrong type."""
    try:
        with open(path, encoding="utf-8") as f:
            value = json.load(f)
    except (OSError, ValueError):
        return fallback
    return value if isinstance(value, type(fallback)) else fallback


def save_json_atomic(path, data):
    """Write a temporary file and swap it in, so a crash or a second user never leaves a half-written file."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=path.name, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=1)
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def append_song(path, playlist_id, song):
    """Re-read the shared file right before saving, so playlists others changed meanwhile survive. Returns the name, or None if it's gone."""
    playlists = load_json(path, [])
    for p in playlists:
        if isinstance(p, dict) and p.get("id") == playlist_id and isinstance(p.get("songs"), list):
            p["songs"].append(song)
            save_json_atomic(path, playlists)
            return p.get("name", "")
    return None


# ---------- YouTube ----------

def yt_get(endpoint, params, key):
    url = f"{YT_API}{endpoint}?{urllib.parse.urlencode({**params, 'key': key})}"
    try:
        with urllib.request.urlopen(url, timeout=15) as response:
            return json.load(response)
    except urllib.error.HTTPError as err:
        try:
            reason = json.load(err)["error"]["errors"][0]["reason"]
        except (ValueError, KeyError, IndexError, TypeError):
            reason = ""
        if re.search("quota|rateLimit", reason, re.I):
            raise QuotaError() from None
        if re.search("key|forbidden|accessNotConfigured", reason, re.I) or err.code == 401:
            raise YouTubeError("YouTube turned down the key on this machine") from None
        raise YouTubeError(f"YouTube sent back an error ({err.code}). Try again in a minute") from None
    except (urllib.error.URLError, TimeoutError, OSError):
        raise YouTubeError("Couldn't reach YouTube. Check the connection") from None


def videos(ids, key):
    """Song details for the ids, in order, leaving out videos that block embedding."""
    songs = []
    for i in range(0, len(ids), 50):
        batch = ids[i:i + 50]
        body = yt_get("videos", {"part": "snippet,contentDetails,status", "id": ",".join(batch), "maxResults": 50}, key)
        by_id = {
            v["id"]: {
                "id": v["id"],
                "title": v["snippet"]["title"],
                "channel": v["snippet"]["channelTitle"],
                "seconds": parse_duration(v["contentDetails"]["duration"]),
                "thumb": v["snippet"].get("thumbnails", {}).get("medium", {}).get("url") or f"https://i.ytimg.com/vi/{v['id']}/mqdefault.jpg",
            }
            for v in body.get("items", [])
            if v.get("status", {}).get("embeddable")
        }
        songs += [by_id[x] for x in batch if x in by_id]
    return songs


def search(query, key, cache_path):
    """Up to 10 songs. A search costs 100 of the key's 10,000 daily units, so answers are cached (newest 30 queries)."""
    q = query.strip().lower()
    cache = load_json(cache_path, {})
    if q in cache:
        return cache[q]
    body = yt_get("search", {"part": "snippet", "type": "video", "videoEmbeddable": "true", "maxResults": 10, "q": query.strip()}, key)
    songs = videos([item["id"]["videoId"] for item in body.get("items", [])], key)
    cache.pop(q, None)
    cache[q] = songs
    save_json_atomic(cache_path, dict(list(cache.items())[-30:]))
    return songs


def load_starters(base):
    """data/starter.json from this repo, or from the website when the CLI was copied on its own."""
    local = Path(__file__).resolve().parent.parent / "data" / "starter.json"
    if local.exists():
        return load_json(local, [])
    try:
        with urllib.request.urlopen(f"{base}data/starter.json", timeout=15) as response:
            data = json.load(response)
        return data if isinstance(data, list) else []
    except (urllib.error.URLError, TimeoutError, OSError, ValueError):
        return []


# ---------- the menu ----------

def ask(prompt):
    return input(prompt).strip()


def choose(title, options, back="Back"):
    """Numbered menu. Returns the chosen index, or None for the last option (Back or Quit)."""
    while True:
        print(f"\n{clean(title)}")
        for n, label in enumerate(options, 1):
            print(f"  {n}. {clean(label)}")
        print(f"  {len(options) + 1}. {back}")
        answer = ask("> ")
        if answer.isdigit() and 1 <= int(answer) <= len(options) + 1:
            n = int(answer)
            return None if n == len(options) + 1 else n - 1
        print("Type one of the numbers above")


def count(n):
    return f"{n} song" if n == 1 else f"{n} songs"


def song_label(song):
    return f"{song['title']} · {song['channel']}  {fmt(song['seconds'])}"


class App:
    def __init__(self, env):
        self.env = env
        self.base = env.get("TUNEVAULT_URL") or DEFAULT_URL
        self.key = env.get("TUNEVAULT_YT_KEY", "")
        self.starters = load_starters(self.base)

    # shortcut: everyone over SSH shares one playlists file and the last save wins; per-person files if the team grows
    def playlists(self):
        return [p for p in load_json(PLAYLISTS, []) if isinstance(p, dict) and isinstance(p.get("songs"), list)]

    def save(self, playlists):
        save_json_atomic(PLAYLISTS, playlists)

    def give_link(self, ids, name):
        if len(ids) > MAX_LINK_IDS:
            print(f"The link holds the first {MAX_LINK_IDS} songs")
        link = build_link(self.base, ids[:MAX_LINK_IDS], clean(name))
        if should_open_browser(self.env):
            webbrowser.open(link)
            print(f"\nOpened in your browser:\n{link}")
        else:
            print(f"\nOpen this link on your computer or phone to play:\n{link}")

    def new_playlist(self, songs=()):
        name = clean(ask("Name for the new playlist: "))[:100] or "New playlist"
        playlists = load_json(PLAYLISTS, [])  # read after the prompt, so others' changes survive
        playlists.append({"id": "p" + format(int(time.time() * 1000), "x"), "name": name, "songs": list(songs)})
        self.save(playlists)
        print(f"Made {name}")

    def add_to_playlist(self, song):
        playlists = self.playlists()
        pick = choose("Add to which playlist?", [p["name"] for p in playlists] + ["New playlist"])
        if pick is None:
            return
        if pick == len(playlists):
            return self.new_playlist([song])
        name = append_song(PLAYLISTS, playlists[pick]["id"], song)
        print("That playlist was just deleted" if name is None else f"Added to {clean(name)}")

    def song_menu(self, song, playlist_id=None, index=None):
        options = ["Play now", "Add to playlist"] + (["Remove from this playlist"] if playlist_id else [])
        pick = choose(song_label(song), options)
        if pick == 0:
            self.give_link([song["id"]], song["title"])
        elif pick == 1:
            self.add_to_playlist(song)
        elif pick == 2:
            playlists = self.playlists()
            for p in playlists:
                if p["id"] == playlist_id and index < len(p["songs"]) and p["songs"][index]["id"] == song["id"]:
                    p["songs"].pop(index)
                    self.save(playlists)
                    print("Removed")

    def playlist_menu(self, name, songs, playlist_id=None):
        """playlist_id is set for your own playlists, which can be edited."""
        while True:
            options = ["Play all", "Pick a song"] + (["Delete this playlist"] if playlist_id else [])
            pick = choose(f"{name} · {count(len(songs))}", options)
            if pick is None:
                return
            if pick == 0 and songs:
                self.give_link([s["id"] for s in songs], name)
            elif pick == 0:
                print("This playlist is empty")
            elif pick == 1:
                song = choose("Pick a song", [song_label(s) for s in songs])
                if song is not None:
                    self.song_menu(songs[song], playlist_id, song)
                    if playlist_id:
                        fresh = next((p for p in self.playlists() if p["id"] == playlist_id), None)
                        songs = fresh["songs"] if fresh else []
            elif pick == 2 and ask(f"Delete {clean(name)}? Type yes to delete: ").lower() == "yes":
                self.save([p for p in self.playlists() if p["id"] != playlist_id])
                print("Deleted")
                return

    def search_menu(self):
        if not self.key:
            print("Search is off: no YouTube key on this machine")
            return
        query = ask("Search for: ")
        if not query:
            return
        try:
            songs = search(query, self.key, SEARCH_CACHE)
        except QuotaError:
            print("Search is resting until tomorrow. Starter playlists still work")
            return
        except YouTubeError as err:
            print(err)
            return
        if not songs:
            print(f'No songs match "{clean(query)}"')
            return
        pick = choose(f'Results for "{query}"', [song_label(s) for s in songs])
        if pick is not None:
            self.song_menu(songs[pick])

    def starter_menu(self):
        if not self.starters:
            print("Couldn't load the starter albums")
            return
        pick = choose("Starter albums", [f"{a['name']} · {a['artist']}" for a in self.starters])
        if pick is not None:
            album = self.starters[pick]
            self.playlist_menu(album["name"], album["songs"])

    def my_menu(self):
        playlists = self.playlists()
        pick = choose("My playlists", [f"{p['name']} · {count(len(p['songs']))}" for p in playlists] + ["New playlist"])
        if pick is None:
            return
        if pick == len(playlists):
            return self.new_playlist()
        p = playlists[pick]
        self.playlist_menu(p["name"], p["songs"], p["id"])

    def run(self):
        print("TuneVault\nPick songs here, then open the link to play them in a browser.")
        actions = [self.search_menu, self.starter_menu, self.my_menu]
        while True:
            pick = choose("Main menu", ["Search YouTube", "Starter playlists", "My playlists"], back="Quit")
            if pick is None:
                return
            actions[pick]()


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    try:
        App(dict(os.environ)).run()
    except (KeyboardInterrupt, EOFError):
        print()
    print("Bye")
    return 0


def self_check():
    assert build_link("https://x/", ["dQw4w9WgXcQ"], "Road trip") == "https://x/#/play?ids=dQw4w9WgXcQ&name=Road%20trip", "build_link"
    assert should_open_browser({"SSH_CONNECTION": "1 2 3 4"}) is False, "no browser over SSH"
    assert should_open_browser({}, platform="linux") is False, "no browser without a display"
    assert should_open_browser({"DISPLAY": ":0"}, platform="linux") is True, "browser on a Linux desktop"
    assert clean("Song\x1b[2J") == "Song[2J", "escape codes are dropped"
    assert count(1) == "1 song" and count(2) == "2 songs", "plurals"
    assert fmt(3723) == "1:02:03" and fmt(65) == "1:05" and parse_duration("PT4M13S") == 253, "times"
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, "sub", "p.json")
        save_json_atomic(path, [{"id": "p1", "name": "Mix", "songs": []}])
        assert load_json(path, []) == [{"id": "p1", "name": "Mix", "songs": []}], "json round trip"
        assert load_json(path, {}) == {}, "wrong type falls back"
        with open(path, "w", encoding="utf-8") as f:
            f.write("{not json")
        assert load_json(path, []) == [], "corrupt file falls back"
        assert os.listdir(os.path.dirname(path)) == ["p.json"], "no temp files left behind"
        # someone else adds a playlist while this user is choosing; appending must keep it
        shared = os.path.join(tmp, "shared.json")
        save_json_atomic(shared, [{"id": "a", "name": "Mine", "songs": []}])
        stale = load_json(shared, [])
        save_json_atomic(shared, stale + [{"id": "b", "name": "Theirs", "songs": []}])
        assert append_song(shared, "a", {"id": "fahxSXoXlsA"}) == "Mine", "append_song returns the name"
        after = load_json(shared, [])
        assert [p["id"] for p in after] == ["a", "b"] and after[0]["songs"] == [{"id": "fahxSXoXlsA"}], "append keeps others' playlists"
        assert append_song(shared, "gone", {"id": "x"}) is None, "append to a deleted playlist"
    print("self-check passed")


if __name__ == "__main__":
    if "--self-check" in sys.argv:
        self_check()
    else:
        sys.exit(main())
