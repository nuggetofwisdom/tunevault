const main = document.querySelector("#playlist-main");
const id = new URLSearchParams(location.search).get("id");
const playlist = library.find(p => p.id === id);

function totalTime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return hours ? `${hours} hr ${minutes} min` : `${minutes} min`;
}

const favButton = (favId, label) => {
  const on = isFavorite(favId);
  return `<button class="ghost fav${on ? " on" : ""}" type="button" data-fav="${favId}" aria-pressed="${on}" aria-label="${label}">${icon("heart")}</button>`;
};

if (!playlist) {
  main.insertAdjacentHTML("beforeend", `
    <section class="not-found">
      <h1>We couldn't find that playlist</h1>
      <p>It may still be syncing, so check back after tonight's sync.</p>
      <p><a href="index.html#playlists">Back to all playlists</a></p>
    </section>`);
} else {
  document.title = `${playlist.name} | TuneVault`;
  const seconds = playlist.tracks.reduce((sum, track) => sum + track.duration, 0);
  const playlistFav = isFavorite(`playlist:${playlist.id}`);

  main.insertAdjacentHTML("beforeend", `
    <section class="playlist-head">
      <img class="cover" src="${playlist.cover}" alt="${playlist.name} cover art" width="240" height="240">
      <div>
        <p class="kicker">Playlist</p>
        <h1>${playlist.name}</h1>
        <p class="meta">Synced by ${playlist.owner} · ${playlist.tracks.length} songs · ${totalTime(seconds)}</p>
        <p class="sync-light">Synced ${lastSync}</p>
        <div class="actions">
          <button class="primary" id="play-all" type="button">${icon("play")}Play</button>
          <button class="secondary" id="shuffle" type="button">${icon("shuffle")}Shuffle</button>
          <button class="secondary fav${playlistFav ? " on" : ""}" type="button" data-fav="playlist:${playlist.id}" aria-pressed="${playlistFav}">${icon("heart")}Favorite</button>
        </div>
      </div>
    </section>

    <table class="tracks">
      <thead>
        <tr><th scope="col">#</th><th scope="col">Title</th><th scope="col">Artist</th><th scope="col">Album</th><th scope="col" class="time">Time</th><th scope="col"><span class="visually-hidden">Favorite</span></th></tr>
      </thead>
      <tbody>
        ${playlist.tracks.map((track, i) => `
          <tr data-index="${i}" data-song="${track.id}">
            <td class="num">${i + 1}</td>
            <td>
              <button class="track-title" type="button">${track.title}</button>
              <a class="credit" href="${track.credit.url}" rel="license noopener">${track.credit.text}</a>
            </td>
            <td class="artist">${track.artist}</td>
            <td class="album">${track.album}</td>
            <td class="time">${fmt(track.duration)}</td>
            <td>${favButton(track.id, `Favorite ${track.title}`)}</td>
          </tr>`).join("")}
      </tbody>
    </table>
    <p class="section-note">Want to change this playlist? Edit it on Spotify. Changes show up here after the next nightly sync.</p>`);

  const play = tracks => playQueue(tracks, 0, playlist.id);
  document.querySelector("#play-all").addEventListener("click", () => play(playlist.tracks));
  document.querySelector("#shuffle").addEventListener("click", () => play(shuffle(playlist.tracks)));

  main.addEventListener("click", event => {
    const fav = event.target.closest("[data-fav]");
    if (fav) {
      const on = toggleFavorite(fav.dataset.fav);
      fav.classList.toggle("on", on);
      fav.setAttribute("aria-pressed", on);
      return;
    }
    const row = event.target.closest("tbody tr");
    if (row && !event.target.closest("a")) playQueue(playlist.tracks, Number(row.dataset.index), playlist.id);
  });

  // highlight by song id so it still works after Shuffle reorders the queue
  document.addEventListener("trackchange", event => {
    document.querySelectorAll(".tracks tbody tr").forEach(row =>
      row.classList.toggle("active", row.dataset.song === event.detail.id));
  });
}
