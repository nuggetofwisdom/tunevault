// YouTube Data API v3. Search costs 100 quota units, video and playlist lookups cost 1.
const YT_API = "https://www.googleapis.com/youtube/v3/";

function youtubeError(status, body) {
  const reason = body?.error?.errors?.[0]?.reason || "";
  if (!status) return "network";
  if (/quota|rateLimit/i.test(reason)) return "quota";
  if (/key|forbidden|accessNotConfigured/i.test(reason) || status === 401) return "key";
  return "other";
}

function playlistIdFrom(input) {
  const text = String(input || "").trim();
  if (/^[A-Za-z0-9_-]{6,}$/.test(text)) return text;
  try {
    return new URL(text).searchParams.get("list") || "";
  } catch {
    return "";
  }
}

async function ytGet(endpoint, params) {
  const key = typeof YT_KEY === "string" ? YT_KEY : "";
  if (!key) throw Object.assign(new Error("No YouTube key"), { kind: "key" });
  let response;
  try {
    response = await fetch(`${YT_API}${endpoint}?${new URLSearchParams({ ...params, key })}`);
  } catch {
    throw Object.assign(new Error("Network error"), { kind: "network" });
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(`YouTube ${response.status}`), { kind: youtubeError(response.status, body) });
  return body;
}

const toSong = item => ({
  id: item.id,
  title: item.snippet.title,
  channel: item.snippet.channelTitle,
  seconds: parseISODuration(item.contentDetails.duration),
  thumb: item.snippet.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${item.id}/mqdefault.jpg`
});

// Full details for up to any number of ids, in their order; videos that block embedding are left out.
async function ytVideos(ids) {
  const songs = [];
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    const body = await ytGet("videos", { part: "snippet,contentDetails,status", id: batch.join(","), maxResults: 50 });
    const byId = new Map(body.items.filter(v => v.status?.embeddable).map(v => [v.id, toSong(v)]));
    batch.forEach(id => byId.has(id) && songs.push(byId.get(id)));
  }
  return songs;
}

async function ytSearch(query) {
  const q = query.trim().toLowerCase();
  const cache = store.get("tv-search-cache", {});
  if (cache[q]) return cache[q];
  const body = await ytGet("search", { part: "snippet", type: "video", videoEmbeddable: "true", maxResults: 10, q: query.trim() });
  const songs = await ytVideos(body.items.map(item => item.id.videoId));
  // keep the newest 30 queries; object keys keep insertion order
  const next = Object.fromEntries([...Object.entries(cache).filter(([k]) => k !== q), [q, songs]].slice(-30));
  store.set("tv-search-cache", next);
  return songs;
}

async function ytPlaylist(input) {
  const playlistId = playlistIdFrom(input);
  if (!playlistId) throw Object.assign(new Error("Not a playlist link"), { kind: "other" });
  const ids = [];
  let pageToken = "";
  do {
    const body = await ytGet("playlistItems", { part: "contentDetails", playlistId, maxResults: 50, ...(pageToken && { pageToken }) });
    body.items.forEach(item => ids.push(item.contentDetails.videoId));
    pageToken = body.nextPageToken || "";
  } while (pageToken && ids.length < 500); // shortcut: stops at 500 songs, raise if people import bigger playlists
  const songs = await ytVideos(ids);
  return { songs, skipped: ids.length - songs.length };
}
