const grid = document.querySelector("#grid");
const noResults = document.querySelector("#no-results");
const form = document.querySelector("#request-form");
const formMsg = document.querySelector("#form-msg");
const spotifyPrefix = "https://open.spotify.com/playlist/";

function renderPlaylists(list, term = "") {
  noResults.hidden = list.length > 0;
  noResults.textContent = `No playlists match "${term}"`;
  grid.innerHTML = list.map(p => `
    <article class="card playlist-card">
      <a class="card-link" href="playlist.html?id=${p.id}">
        <img src="${p.cover}" alt="" width="240" height="240" loading="lazy">
        <h3>${p.name}</h3>
      </a>
      <p class="meta">${p.tracks.length} songs · by ${p.owner}</p>
      <p class="sync-light">Synced ${lastSync}</p>
      <button class="play card-play" type="button" data-id="${p.id}" aria-label="Play ${p.name}">${icon("play")}</button>
    </article>`).join("");
}

grid.addEventListener("click", event => {
  const button = event.target.closest(".card-play");
  if (!button) return;
  const playlist = library.find(p => p.id === button.dataset.id);
  playQueue(playlist.tracks, 0, playlist.id);
});

document.querySelector("#search").addEventListener("input", event => {
  const term = event.target.value.trim().toLowerCase();
  const matches = library.filter(p =>
    p.name.toLowerCase().includes(term) ||
    p.tracks.some(t => t.title.toLowerCase().includes(term) || t.artist.toLowerCase().includes(term))
  );
  renderPlaylists(matches, event.target.value.trim());
});

function renderRecent() {
  const recent = store.get("tv-recent", [])
    .map(r => ({ song: findSong(r.song), playlist: library.find(p => p.id === r.playlist) }))
    .filter(r => r.song);
  document.querySelector("#recent").innerHTML = recent.length
    ? recent.map(({ song, playlist }) => `
        <li class="${song.id === currentTrackId() ? "active" : ""}">
          <span class="song">${playlist ? `<a href="playlist.html?id=${playlist.id}">${song.title}</a>` : song.title}</span>
          <span class="artist">${song.artist}</span>
          <span class="time">${fmt(song.duration)}</span>
        </li>`).join("")
    : `<li class="empty">Nothing yet. Play a song and it will show up here.</li>`;
}

function renderRequests() {
  const requests = store.get("tv-requests", []);
  document.querySelector("#requests").innerHTML = requests.length
    ? requests.map(r => `
        <tr>
          <td><a href="${esc(r.link)}" rel="noopener">${esc(r.playlist)}</a></td>
          <td>${esc(r.name)}</td>
          <td class="time">${esc(r.date)}</td>
          <td>${esc(r.status)}</td>
        </tr>`).join("")
    : `<tr><td colspan="4" class="empty">No requests yet</td></tr>`;
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const { name, playlist, link } = Object.fromEntries(new FormData(form));
  const fields = [form.elements.name, form.elements.playlist, form.elements.link];
  fields.forEach(f => f.removeAttribute("aria-invalid"));
  formMsg.classList.remove("ok");

  const empty = fields.filter(f => !f.value.trim());
  if (empty.length) {
    empty.forEach(f => f.setAttribute("aria-invalid", "true"));
    formMsg.textContent = "Fill in every field";
    return;
  }
  if (!link.trim().startsWith(spotifyPrefix)) {
    form.elements.link.setAttribute("aria-invalid", "true");
    formMsg.textContent = `That doesn't look like a Spotify playlist link. It should start with ${spotifyPrefix}`;
    return;
  }

  const date = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
  store.set("tv-requests", [...store.get("tv-requests", []), { name, playlist: playlist.trim(), link: link.trim(), date, status: "Queued" }]);
  renderRequests();
  formMsg.textContent = `"${playlist.trim()}" is queued for tonight's sync`;
  formMsg.classList.add("ok");
  form.reset();
});

form.elements.name.insertAdjacentHTML("beforeend", team.map(member => `<option>${member}</option>`).join(""));
document.addEventListener("trackchange", renderRecent);
renderPlaylists(library);
renderRecent();
renderRequests();
