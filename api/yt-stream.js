// Playlist metadata lookup only (yt-dlp stream extraction removed).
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

  const CHAPTER_CACHE = globalThis.__qhubChapterCache || (globalThis.__qhubChapterCache = new Map());
  if (action === "chapters") {
    const id = String(q.id || urlObj.searchParams.get("id") || "").trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) {
      return res.status(400).json({ ok: false, error: "Invalid YouTube video ID" });
    }
    const hit = CHAPTER_CACHE.get(id);
    if (hit && Date.now() - hit.ts < 6 * 60 * 60 * 1000) {
      return res.status(200).json({ ok: true, id, chapters: hit.chapters, cached: true });
    }
    const parseTimeSec = (s) => {
      const parts = String(s || "").trim().split(":").map(Number);
      if (!parts.length || parts.some(n => !Number.isFinite(n))) return 0;
      return parts.reduce((acc, n) => acc * 60 + n, 0);
    };
    const collectMarkers = (obj, out = [], seen = new Set()) => {
      if (!obj || typeof obj !== "object") return out;
      if (obj.macroMarkersListItemRenderer) {
        const mk = obj.macroMarkersListItemRenderer;
        const title = mk.title?.simpleText || mk.title?.runs?.map(x => x.text).join("") || "";
        const timeStr = mk.timeDescription?.simpleText || mk.timeDescription?.runs?.map(x => x.text).join("") || "";
        const thumbs = mk.thumbnail?.thumbnails || [];
        const thumb = thumbs.length ? (thumbs[thumbs.length - 1].url || "") : "";
        const t = parseTimeSec(timeStr);
        if (title && timeStr && !seen.has(t + ":" + title)) {
          seen.add(t + ":" + title);
          out.push({ t, timeStr, title, thumb });
        }
        return out;
      }
      if (Array.isArray(obj)) obj.forEach(x => collectMarkers(x, out, seen));
      else for (const k of Object.keys(obj)) collectMarkers(obj[k], out, seen);
      return out;
    };
    try {
      const r = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(id)}&hl=en`, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          "Accept-Language": "en-US,en;q=0.9"
        }
      });
      const html = await r.text();
      let chapters = [];
      const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
      if (m) {
        const data = JSON.parse(m[1]);
        chapters = collectMarkers(data);
      }
      // Fallback: parse timestamp lines from description inside ytInitialPlayerResponse
      if (!chapters.length) {
        const pm = html.match(/var ytInitialPlayerResponse = (\{.*?\});(?:var |<\/script>)/s);
        if (pm) {
          const pr = JSON.parse(pm[1]);
          const desc = String(pr?.videoDetails?.shortDescription || "");
          const seen = new Set();
          for (const line of desc.split(/\r?\n/)) {
            const lm = line.match(/^\s*(?:[-•*]\s*)?((?:\d{1,2}:)?\d{1,2}:\d{2})\s+[-–—:]?\s*(.+?)\s*$/);
            if (!lm) continue;
            const timeStr = lm[1];
            const title = lm[2].trim();
            const t = parseTimeSec(timeStr);
            if (title && !seen.has(t)) {
              seen.add(t);
              chapters.push({ t, timeStr, title, thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` });
            }
          }
        }
      }
      chapters.sort((a, b) => a.t - b.t);
      if (CHAPTER_CACHE.size > 150) {
        const oldest = CHAPTER_CACHE.keys().next().value;
        if (oldest) CHAPTER_CACHE.delete(oldest);
      }
      CHAPTER_CACHE.set(id, { chapters, ts: Date.now() });
      return res.status(200).json({ ok: true, id, chapters, cached: false });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Chapter fetch failed" });
    }
  }

  return res.status(410).json({
    ok: false,
    error: "yt-dlp stream extraction has been removed; use the official YouTube IFrame Player."
  });
}
