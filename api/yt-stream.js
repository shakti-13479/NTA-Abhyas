import { execFile } from "node:child_process";

const STREAM_CACHE = new Map();
const CACHE_TTL_MS = 2 * 60 * 60 * 1000;

function validVideoId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{11}$/.test(id);
}

function resolveWithYtDlp(videoId, maxHeight) {
  // Strongly prefer hardware-decoded H.264 (avc1) + AAC (m4a) instead of AV1!
  // AV1 causes severe buffering/stuttering at 2.5x–4x on mobile/tablet WebViews.
  const fmt = [
    `b[ext=mp4][vcodec^=avc1][height<=${maxHeight}]`,
    `b[ext=mp4][height<=${maxHeight}]`,
    `bv*[ext=mp4][vcodec^=avc1][height<=${maxHeight}]+ba[ext=m4a]`,
    `bv*[ext=mp4][vcodec^=avc][height<=${maxHeight}]+ba[ext=m4a]`,
    `bv*[ext=mp4][height<=${maxHeight}]+ba[ext=m4a]`,
    "b[ext=mp4]",
    "b"
  ].join("/");
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  return new Promise((resolve, reject) => {
    execFile(
      "yt-dlp",
      [
        "--no-warnings",
        "--no-playlist",
        "--socket-timeout", "10",
        "--no-check-certificates",
        "-f", fmt,
        "-g", watchUrl
      ],
      { timeout: 22000, maxBuffer: 1024 * 512 },
      (err, stdout, stderr) => {
        if (err) return reject(new Error(String(stderr || err.message || "yt-dlp failed").slice(0, 260)));
        const lines = String(stdout || "")
          .split(/\r?\n/)
          .map(s => s.trim())
          .filter(s => /^https?:\/\//.test(s));
        if (!lines.length) return reject(new Error("No playable stream URL returned"));
        resolve({ videoUrl: lines[0], audioUrl: lines[1] || null });
      }
    );
  });
}

function extractLockups(obj, out = [], seen = new Set()) {
  if (!obj || typeof obj !== "object") return out;
  if (obj.lockupViewModel) {
    const lv = obj.lockupViewModel;
    const id = lv.contentId || "";
    const title = lv.metadata?.lockupMetadataViewModel?.title?.content || "";
    const json = JSON.stringify(lv);
    const durM = json.match(/"text":"(\d+:\d+(?::\d+)?)"/);
    const dur = durM ? durM[1] : "";
    if (id && title && !seen.has(id)) {
      seen.add(id);
      out.push({ id, dur, title });
    }
    return out;
  }
  if (obj.playlistVideoRenderer) {
    const v = obj.playlistVideoRenderer;
    const id = v.videoId || "";
    const title = v.title?.runs?.map(x => x.text).join("") || v.title?.simpleText || "";
    const dur = v.lengthText?.simpleText || "";
    if (id && title && !seen.has(id)) {
      seen.add(id);
      out.push({ id, dur, title });
    }
    return out;
  }
  if (Array.isArray(obj)) obj.forEach(x => extractLockups(x, out, seen));
  else for (const k of Object.keys(obj)) extractLockups(obj[k], out, seen);
  return out;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  const urlObj = new URL(req.url || "/", "http://localhost");
  const q = req.query || {};
  const action = String(q.action || urlObj.searchParams.get("action") || "stream");

  // Fetch metadata for any user-added YouTube playlist URL
  if (action === "playlist") {
    const rawList = String(q.list || urlObj.searchParams.get("list") || "");
    const listMatch = rawList.match(/([a-zA-Z0-9_-]{8,})/);
    const listId = listMatch ? listMatch[1] : "";
    if (!listId) return res.status(400).json({ ok: false, error: "Invalid playlist ID" });
    try {
      const r = await fetch(`https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}`, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          "Accept-Language": "en-US,en;q=0.9"
        }
      });
      const html = await r.text();
      const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
      if (!m) return res.status(502).json({ ok: false, error: "Could not read playlist page" });
      const data = JSON.parse(m[1]);
      const title =
        data?.metadata?.playlistMetadataRenderer?.title ||
        data?.header?.playlistHeaderRenderer?.title?.simpleText ||
        `Playlist ${listId}`;
      const videos = extractLockups(data);
      return res.status(200).json({ ok: true, listId, title, videos });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Playlist fetch failed" });
    }
  }

  // Resolve direct playable MP4 stream for true >2× playback via yt-dlp
  const id = String(q.id || urlObj.searchParams.get("id") || "").trim();
  const qRaw = parseInt(String(q.q || urlObj.searchParams.get("q") || "720"), 10);
  const maxHeight = [360, 480, 720, 1080].includes(qRaw) ? qRaw : 720;

  if (!validVideoId(id)) {
    return res.status(400).json({ ok: false, error: "Invalid YouTube video ID" });
  }

  const cacheKey = `${id}::${maxHeight}`;
  const hit = STREAM_CACHE.get(cacheKey);
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
    return res.status(200).json({ ok: true, url: hit.videoUrl, audioUrl: hit.audioUrl, quality: maxHeight, cached: true });
  }

  try {
    const resolved = await resolveWithYtDlp(id, maxHeight);
    if (STREAM_CACHE.size > 120) {
      const oldestKey = STREAM_CACHE.keys().next().value;
      if (oldestKey) STREAM_CACHE.delete(oldestKey);
    }
    STREAM_CACHE.set(cacheKey, { ...resolved, ts: Date.now() });
    return res.status(200).json({ ok: true, url: resolved.videoUrl, audioUrl: resolved.audioUrl, quality: maxHeight, cached: false });
  } catch (e) {
    return res.status(200).json({
      ok: false,
      fallback: "iframe",
      error: e?.message || "yt-dlp unavailable"
    });
  }
}
