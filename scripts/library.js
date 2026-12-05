// Your playlists and liked songs, kept in localStorage (tv-playlists, tv-liked).
const Library = {
  all: () => store.get("tv-playlists", []),
  get: id => Library.all().find(p => p.id === id),
  save(playlists) {
    store.set("tv-playlists", playlists);
    return playlists;
  },
  // Applies change(playlist) to one playlist and saves; returns the updated playlist.
  update(id, change) {
    const playlists = Library.all();
    const p = playlists.find(x => x.id === id);
    if (!p) return undefined;
    change(p);
    Library.save(playlists);
    return p;
  },
  create(name, songs = []) {
    // id gets a counter so two playlists made in the same millisecond stay apart
    const p = { id: "p" + Date.now().toString(36) + (Library.all().length).toString(36), name: name.trim() || "New playlist", songs };
    Library.save([...Library.all(), p]);
    return p;
  },
  rename: (id, name) => Library.update(id, p => { p.name = name.trim() || p.name; }),
  remove: id => Library.save(Library.all().filter(p => p.id !== id)),
  addSong: (id, song) => Library.update(id, p => { p.songs.push(song); }),
  removeSong: (id, index) => Library.update(id, p => { p.songs.splice(index, 1); }),
  move: (id, from, to) => Library.update(id, p => { p.songs = moveItem(p.songs, from, to); }),
  copyStarter: starter => Library.create(starter.name, starter.songs.map(s => ({ ...s }))),

  liked: () => store.get("tv-liked", []),
  isLiked: songId => Library.liked().some(s => s.id === songId),
  // Returns true when the song is now liked.
  toggleLike(song) {
    const liked = Library.liked();
    const now = !liked.some(s => s.id === song.id);
    store.set("tv-liked", now ? [song, ...liked] : liked.filter(s => s.id !== song.id));
    return now;
  }
};
