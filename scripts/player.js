// Shared by both pages: storage, icons, the audio player bar, the menu and the footer.
// shortcut: the queue lives in memory, so playback stops when you change pages; save queue and position to localStorage if that matters.

const store = {
  get(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(fallback)) return Array.isArray(value) ? value.filter(Boolean) : fallback;
      return typeof value === typeof fallback ? value : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // storage is full or blocked: the site still works, it just won't remember
    }
  }
};

const esc = text => String(text).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);

const iconPaths = {
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  pause: '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
  back: '<polygon points="19 20 9 12 19 4 19 20"/><line x1="5" x2="5" y1="19" y2="5"/>',
  next: '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" x2="19" y1="5" y2="19"/>',
  shuffle: '<path d="m18 14 4 4-4 4"/><path d="m18 2 4 4-4 4"/><path d="M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22"/><path d="M2 6h1.972a4 4 0 0 1 3.6 2.2"/><path d="M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>'
};

const icon = name => `<svg class="icon icon-${name}" viewBox="0 0 24 24" aria-hidden="true">${iconPaths[name]}</svg>`;

const fmt = seconds => {
  if (!Number.isFinite(seconds)) return "0:00";
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function shuffle(tracks) {
  const copy = [...tracks];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const isFavorite = id => store.get("tv-favorites", []).includes(id);

function toggleFavorite(id) {
  const favorites = store.get("tv-favorites", []);
  const next = favorites.includes(id) ? favorites.filter(f => f !== id) : [...favorites, id];
  store.set("tv-favorites", next);
  return next.includes(id);
}

// ---------- player

const audio = new Audio();
let queue = [];
let current = 0;
let queuePlaylist = "";
let seeking = false;

const savedVolume = store.get("tv-volume", 0.8);
audio.volume = savedVolume >= 0 && savedVolume <= 1 ? savedVolume : 0.8;

document.body.insertAdjacentHTML("beforeend", `
  <section class="player" aria-label="Player">
    <div class="now">
      <img class="now-cover" src="images/tunevault-icon.svg" alt="" width="48" height="48">
      <div>
        <p class="now-title">Nothing playing</p>
        <p class="now-artist"></p>
      </div>
    </div>
    <div class="transport">
      <div class="buttons">
        <button class="ghost" id="prev" type="button" aria-label="Previous song" disabled>${icon("back")}</button>
        <button class="play" id="toggle" type="button" aria-label="Play" disabled>${icon("play")}</button>
        <button class="ghost" id="next" type="button" aria-label="Next song" disabled>${icon("next")}</button>
      </div>
      <div class="progress">
        <span class="time" id="elapsed">0:00</span>
        <input id="seek" type="range" min="0" max="0" step="0.1" value="0" aria-label="Seek" disabled>
        <span class="time" id="length">0:00</span>
      </div>
    </div>
    <label class="volume">${icon("volume")}<span class="visually-hidden">Volume</span>
      <input id="volume" type="range" min="0" max="1" step="0.05" value="${audio.volume}">
    </label>
  </section>`);

const $ = selector => document.querySelector(selector);
const toggleBtn = $("#toggle");
const seek = $("#seek");

function playQueue(tracks, start = 0, playlistId = "") {
  queue = tracks;
  current = start;
  queuePlaylist = playlistId;
  document.querySelectorAll(".player button, #seek").forEach(el => (el.disabled = false));
  loadTrack();
}

function loadTrack() {
  const track = queue[current];
  audio.src = track.file;
  audio.play().catch(() => {}); // blocked autoplay or a fast skip; the play button still works
  $(".now-title").textContent = track.title;
  $(".now-artist").textContent = track.artist;
  const playlist = library.find(p => p.id === queuePlaylist);
  $(".now-cover").src = playlist ? playlist.cover : "images/tunevault-icon.svg";

  const recent = store.get("tv-recent", []).filter(r => r.song !== track.id);
  store.set("tv-recent", [{ song: track.id, playlist: queuePlaylist }, ...recent].slice(0, 5));
  document.dispatchEvent(new CustomEvent("trackchange", { detail: track }));
}

const currentTrackId = () => queue[current]?.id;

toggleBtn.addEventListener("click", () => (audio.paused ? audio.play().catch(() => {}) : audio.pause()));

function step(by) {
  current = (current + by + queue.length) % queue.length;
  loadTrack();
}

$("#next").addEventListener("click", () => step(1));
audio.addEventListener("ended", () => step(1));
$("#prev").addEventListener("click", () => {
  if (audio.currentTime > 3 || current === 0) audio.currentTime = 0;
  else step(-1);
});

const setPlaying = playing => {
  toggleBtn.innerHTML = icon(playing ? "pause" : "play");
  toggleBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
};
audio.addEventListener("play", () => setPlaying(true));
audio.addEventListener("pause", () => setPlaying(false));

audio.addEventListener("loadedmetadata", () => {
  seek.max = audio.duration;
  $("#length").textContent = fmt(audio.duration);
});
audio.addEventListener("timeupdate", () => {
  if (!seeking) seek.value = audio.currentTime;
  $("#elapsed").textContent = fmt(audio.currentTime);
});
seek.addEventListener("input", () => {
  seeking = true;
  $("#elapsed").textContent = fmt(seek.value);
});
seek.addEventListener("change", () => {
  audio.currentTime = seek.value;
  seeking = false;
});

$("#volume").addEventListener("input", event => {
  audio.volume = event.target.value;
  store.set("tv-volume", audio.volume);
});

// ---------- menu and footer

const menuBtn = $(".menu-toggle");
menuBtn.addEventListener("click", () => {
  const open = $("#site-nav").classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", open);
});

$("#year").textContent = new Date().getFullYear();
$("#modified").textContent = document.lastModified;
