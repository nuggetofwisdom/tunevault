// Demo library. The real site would load this from the team's server (stretch goal).
const team = ["Jacob", "Maya", "Priya", "Tanner"];

const lastSync = "3:04 AM, Nov 28";

const credit = {
  text: "Demo audio made for TuneVault, CC0 1.0",
  url: "https://creativecommons.org/publicdomain/zero/1.0/"
};

// duration is in seconds
const songs = [
  { id: "low-tide", title: "Low Tide", artist: "Ember Hollow", album: "Shoreline", duration: 46 },
  { id: "mile-marker-9", title: "Mile Marker 9", artist: "The Overpass", album: "Exit Ramps", duration: 43 },
  { id: "snake-river-light", title: "Snake River Light", artist: "Juniper Kay", album: "Eastern Idaho", duration: 40 },
  { id: "night-shift", title: "Night Shift", artist: "Ember Hollow", album: "Shoreline", duration: 38 },
  { id: "porch-lights", title: "Porch Lights", artist: "Juniper Kay", album: "Eastern Idaho", duration: 38 },
  { id: "late-library", title: "Late Library", artist: "The Overpass", album: "Exit Ramps", duration: 41 }
].map(song => ({ ...song, file: `audio/${song.id}.mp3`, credit }));

const findSong = id => songs.find(song => song.id === id);

const library = [
  { id: "road-trip", name: "Road Trip Mix", owner: "Jacob", trackIds: ["mile-marker-9", "snake-river-light", "low-tide", "porch-lights"] },
  { id: "late-night", name: "Late Night Study", owner: "Maya", trackIds: ["late-library", "night-shift", "low-tide"] },
  { id: "sunday", name: "Sunday Morning", owner: "Priya", trackIds: ["porch-lights", "snake-river-light", "late-library"] },
  { id: "deep-focus", name: "Deep Focus", owner: "Tanner", trackIds: ["night-shift", "late-library", "low-tide", "mile-marker-9"] }
].map(playlist => ({
  ...playlist,
  cover: `images/cover-${playlist.id}.svg`,
  tracks: playlist.trackIds.map(findSong)
}));
