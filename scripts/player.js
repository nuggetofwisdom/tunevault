// The one YouTube player and the queue. YouTube's embed rules: the player stays visible, at least 200 px tall, ads untouched.
const Player = (() => {
  const el = id => document.getElementById(id);
  let yt = null;
  let ytReady = false;
  let apiReady = false;
  let playing = false;
  let seeking = false;
  let source = [];   // the songs in the order they were given
  let order = [];    // the songs in play order (shuffled or not); same objects as source
  let index = -1;
  let sourceId = "";
  const failed = new Set(); // ids of songs that refused to play in the embed

  let shuffleOn = store.get("tv-shuffle", false);
  let repeat = store.get("tv-repeat", "off");
  if (!["off", "all", "one"].includes(repeat)) repeat = "off";
  const volume = () => volumeFrom(store.get("tv-volume", 80));

  const failedIndexes = () => new Set(order.flatMap((s, i) => (failed.has(s.id) ? [i] : [])));

  function ensurePlayer() {
    if (yt || !apiReady) return;
    yt = new YT.Player("yt-player", {
      width: "100%",
      height: "100%",
      playerVars: { playsinline: 1, rel: 0 },
      events: {
        onReady() {
          ytReady = true;
          yt.setVolume(volume());
          if (index >= 0) yt.loadVideoById(order[index].id);
        },
        onStateChange(e) {
          if (e.data === YT.PlayerState.ENDED) return next(true);
          if (e.data === YT.PlayerState.PLAYING) playing = true;
          if (e.data === YT.PlayerState.PAUSED) playing = false;
          paint();
        },
        onError(e) {
          const why = e.data === 101 || e.data === 150 ? "can't play outside YouTube" : e.data === 100 ? "was removed from YouTube" : "wouldn't play";
          failed.add(order[index].id);
          const j = nextPlayable(index, order.length, repeat, failedIndexes());
          playing = false;
          if (j === -1) {
            toast("None of the songs left in the queue can play here");
            return paint();
          }
          toast(`${order[index].title} ${why}, so it was skipped`);
          load(j);
        }
      }
    });
  }

  function load(i) {
    index = i;
    const song = order[i];
    document.body.classList.add("has-song");
    if (ytReady) yt.loadVideoById(song.id);
    else ensurePlayer();
    store.set("tv-recent", addRecent(songsOnly(store.get("tv-recent", [])), song));
    document.dispatchEvent(new CustomEvent("trackchange", { detail: { song, sourceId } }));
    paint();
  }

  // auto: the song ended on its own, so repeat-one replays it
  function next(auto = false) {
    if (index < 0) return;
    if (auto && repeat === "one") {
      yt.seekTo(0, true);
      return yt.playVideo();
    }
    const j = nextPlayable(index, order.length, repeat, failedIndexes());
    if (j === -1) {
      playing = false;
      return paint();
    }
    load(j);
  }

  function prev() {
    if (index < 0) return;
    if (!ytReady || index === 0 || yt.getCurrentTime() > 3) return ytReady && yt.seekTo(0, true);
    load(index - 1);
  }

  function playQueue(songs, start = 0, id = "") {
    if (!songs.length) return;
    source = songs.map(s => ({ ...s }));
    failed.clear();
    sourceId = id;
    const first = source[start];
    order = shuffleOn ? [first, ...shuffle(source.filter(s => s !== first))] : [...source];
    load(shuffleOn ? 0 : start);
  }

  function playNext(song) {
    if (index < 0) return playQueue([song]);
    const copy = { ...song };
    order.splice(index + 1, 0, copy);
    source.splice(source.indexOf(order[index]) + 1, 0, copy);
    paint();
  }

  function addToQueue(song) {
    if (index < 0) return playQueue([song]);
    const copy = { ...song };
    order.push(copy);
    source.push(copy);
    paint();
  }

  function setShuffle(on) {
    shuffleOn = on;
    store.set("tv-shuffle", on);
    if (index >= 0) {
      const current = order[index];
      order = on ? [current, ...shuffle(source.filter(s => s !== current))] : [...source];
      index = order.indexOf(current);
    }
    paint();
  }

  function togglePlay() {
    if (index < 0 || !ytReady) return;
    if (playing) yt.pauseVideo();
    else yt.playVideo();
  }

  function setIcon(button, name) {
    button.innerHTML = icon(name);
  }

  function paint() {
    const song = order[index];
    el("bar-title").textContent = song ? song.title : "Nothing playing";
    el("bar-channel").textContent = song ? song.channel : "";
    el("bar-thumb").src = song ? song.thumb : "images/tunevault-icon.svg";
    el("np-title").textContent = song ? song.title : "Nothing playing";
    el("np-channel").textContent = song ? song.channel : "";
    el("np-like").hidden = !song;
    if (song) {
      el("np-like").setAttribute("aria-pressed", Library.isLiked(song.id));
      el("np-like").setAttribute("aria-label", `Like ${song.title}`);
    }
    setIcon(el("btn-play"), playing ? "pause" : "play");
    el("btn-play").setAttribute("aria-label", playing ? "Pause" : "Play");
    el("btn-shuffle").setAttribute("aria-pressed", shuffleOn);
    setIcon(el("btn-repeat"), repeat === "one" ? "repeat-1" : "repeat");
    el("btn-repeat").setAttribute("aria-pressed", repeat !== "off");
    el("btn-repeat").setAttribute("aria-label", { off: "Repeat off", all: "Repeat all", one: "Repeat this song" }[repeat]);

    const upcoming = index < 0 ? [] : order.slice(index + 1);
    el("queue").innerHTML =
      upcoming.slice(0, 30).map((s, k) => `
        <li><button class="q-row" type="button" data-q="${index + 1 + k}">
          <img class="thumb small" src="${esc(s.thumb)}" alt="" loading="lazy" width="32" height="32">
          <span class="q-text"><span class="q-title">${esc(s.title)}</span><span class="q-channel">${esc(s.channel)}</span></span>
        </button></li>`).join("") +
      (upcoming.length > 30 ? `<li class="q-more mono">and ${upcoming.length - 30} more</li>` : "") +
      (upcoming.length ? "" : `<li class="q-empty">${song ? "Nothing after this song" : "Songs you play line up here"}</li>`);
  }

  function showTime(current, duration) {
    el("t-cur").textContent = fmt(current);
    el("t-dur").textContent = fmt(duration);
  }

  setInterval(() => {
    if (!ytReady || index < 0 || !playing || seeking) return;
    const duration = yt.getDuration() || order[index].seconds;
    const current = yt.getCurrentTime() || 0;
    el("seek").max = Math.floor(duration);
    el("seek").value = Math.floor(current);
    showTime(current, duration);
  }, 250);

  el("btn-play").addEventListener("click", togglePlay);
  el("btn-next").addEventListener("click", () => next());
  el("btn-prev").addEventListener("click", prev);
  el("btn-shuffle").addEventListener("click", () => setShuffle(!shuffleOn));
  el("btn-repeat").addEventListener("click", () => {
    repeat = { off: "all", all: "one", one: "off" }[repeat];
    store.set("tv-repeat", repeat);
    paint();
  });
  el("seek").addEventListener("input", e => {
    seeking = true;
    showTime(Number(e.target.value), Number(e.target.max));
  });
  el("seek").addEventListener("change", e => {
    seeking = false;
    if (ytReady && index >= 0) yt.seekTo(Number(e.target.value), true);
  });
  el("volume").value = volume();
  el("volume").addEventListener("input", e => {
    store.set("tv-volume", Number(e.target.value));
    if (ytReady) yt.setVolume(Number(e.target.value));
  });
  el("np-like").addEventListener("click", () => {
    Library.toggleLike(order[index]);
    document.dispatchEvent(new Event("librarychange"));
  });
  el("queue").addEventListener("click", e => {
    const row = e.target.closest("[data-q]");
    if (row) load(Number(row.dataset.q));
  });
  document.addEventListener("librarychange", paint);
  paint();

  return {
    playQueue,
    playNext,
    addToQueue,
    setShuffle,
    current: () => (index < 0 ? null : { song: order[index], sourceId }),
    // made up front, so a later click loads the video inside the click and the browser allows sound
    apiReady() {
      apiReady = true;
      ensurePlayer();
    }
  };
})();

// Called by https://www.youtube.com/iframe_api once it loads.
function onYouTubeIframeAPIReady() {
  Player.apiReady();
}
