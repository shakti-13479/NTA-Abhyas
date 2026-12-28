import fs from "node:fs";
import path from "node:path";

let DatabaseSyncCtor = null;
async function getDatabaseSync() {
  if (DatabaseSyncCtor !== null) return DatabaseSyncCtor;
  try {
    const mod = await import("node:sqlite");
    DatabaseSyncCtor = mod?.DatabaseSync || false;
  } catch {
    DatabaseSyncCtor = false;
  }
  return DatabaseSyncCtor;
}

const SUBJECTS = ["biology", "chemistry", "physics"];
const SUBJECT_LABELS = { biology: "Biology", chemistry: "Chemistry", physics: "Physics" };
const ROOT = process.cwd();
const DATA_DIRS = [
  path.join(ROOT, "data", "memoneet"),
  path.join(ROOT, "Database")
];

const cache = new Map(); // subject -> { db, ncertMap, tree, uidToMeta, pageIndex22, pageIndex23, npcmCount }

function findSubjectPaths(subject) {
  for (const dir of DATA_DIRS) {
    const dbPath = path.join(dir, `memoneet_${subject}.db`);
    if (fs.existsSync(dbPath)) {
      const jsonPath = path.join(dir, "ncert_pages", `${subject}.json`);
      return { dbPath, jsonPath: fs.existsSync(jsonPath) ? jsonPath : null };
    }
  }
  return null;
}

function normPageTokens(raw) {
  const s = String(raw || "").trim();
  if (!s) return [];
  // Formats seen: "11-004", "11-7,8", "12-139", "11-011"
  const m = s.match(/^(11|12)\s*[-–]\s*(.+)$/);
  if (m) {
    const cls = m[1];
    return m[2]
      .split(/[,;&\s]+/)
      .map(tok => tok.replace(/[^0-9]/g, ""))
      .filter(Boolean)
      .map(num => `${cls}-${String(Number(num)).padStart(3, "0")}`);
  }
  const nums = s.split(/[,;&\s]+/).map(t => t.replace(/[^0-9]/g, "")).filter(Boolean);
  return nums.length ? nums.map(n => String(Number(n)).padStart(3, "0")) : [];
}

function normType(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s || s === "mcq" || s === "multiple choice") return "mcq";
  if (s.includes("match")) return "match";
  if (s.includes("fill")) return "fillup";
  if (s.includes("flash")) return "flashcard";
  if (s.includes("order")) return "order";
  if (s.includes("video")) return "video";
  if (s.includes("note") || s.includes("podcast")) return "notes";
  return s;
}

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return req.body;
}

function loadSubject(subject, DatabaseSync) {
  const subj = String(subject || "").toLowerCase();
  if (!SUBJECTS.includes(subj)) throw new Error(`Invalid subject: ${subject}`);
  if (cache.has(subj)) return cache.get(subj);

  const found = findSubjectPaths(subj);
  if (!found) throw new Error(`MemoNEET database not found for ${subj}`);

  const db = new DatabaseSync(found.dbPath, { readOnly: true });
  let ncertMap = {};
  if (found.jsonPath) {
    try { ncertMap = JSON.parse(fs.readFileSync(found.jsonPath, "utf8")) || {}; } catch {}
  }

  const chapters = db.prepare(`SELECT uid, name, "index" AS idx, section FROM chapters WHERE COALESCE(is_hidden,0)=0 ORDER BY section, "index", name`).all();
  const topics = db.prepare(`SELECT uid, chapter_uid, name, "index" AS idx FROM topics ORDER BY "index", name`).all();
  const subtopics = db.prepare(`SELECT uid, chapter_uid, topic_uid, name, "index" AS idx, uids FROM subtopics ORDER BY "index", name`).all();
  const qMeta = db.prepare(`SELECT unique_id, ncert22_page, ncert23_page, quiz_type, difficulty_level, q_image, q_video FROM questions`).all();
  const npcmCount = Number(db.prepare(`SELECT COUNT(*) AS c FROM npcm`).get()?.c || 0);

  const chMap = new Map(chapters.map(c => [c.uid, { ...c, topics: [], totalQs: 0 }]));
  const tpMap = new Map(topics.map(t => [t.uid, { ...t, subtopics: [], totalQs: 0 }]));
  const uidToMeta = new Map(); // unique_id -> { chapterUid, chapterName, topicUid, topicName, subtopicUid, subtopicName, section }

  const pageIndex22 = new Map(); // pageKey -> Set<unique_id>
  const pageIndex23 = new Map(); // pageKey -> Set<unique_id>
  const allUidSet = new Set();

  for (const q of qMeta) {
    const uid = String(q.unique_id);
    allUidSet.add(uid);
    const over = ncertMap[uid];
    const p22Raw = String(q.ncert22_page || "").trim() || (Array.isArray(over) ? String(over[0] || "").trim() : "");
    const p23Raw = String(q.ncert23_page || "").trim() || (Array.isArray(over) ? String(over[1] || "").trim() : "");
    for (const tok of normPageTokens(p22Raw)) {
      if (!pageIndex22.has(tok)) pageIndex22.set(tok, new Set());
      pageIndex22.get(tok).add(uid);
    }
    for (const tok of normPageTokens(p23Raw)) {
      if (!pageIndex23.has(tok)) pageIndex23.set(tok, new Set());
      pageIndex23.get(tok).add(uid);
    }
  }

  for (const st of subtopics) {
    let uids = [];
    try {
      const parsed = JSON.parse(st.uids || "[]");
      if (Array.isArray(parsed)) uids = parsed.map(x => String(x)).filter(u => allUidSet.has(u));
    } catch {}
    const ch = chMap.get(st.chapter_uid);
    const tp = tpMap.get(st.topic_uid);
    for (const u of uids) {
      if (!uidToMeta.has(u)) {
        uidToMeta.set(u, {
          chapterUid: st.chapter_uid,
          chapterName: ch?.name || "",
          section: ch?.section || "",
          topicUid: st.topic_uid,
          topicName: tp?.name || "",
          subtopicUid: st.uid,
          subtopicName: st.name
        });
      }
    }
    if (tp) {
      tp.subtopics.push({ uid: st.uid, name: st.name, count: uids.length, uids });
      tp.totalQs += uids.length;
    }
  }

  for (const tp of tpMap.values()) {
    const ch = chMap.get(tp.chapter_uid);
    if (ch) {
      ch.topics.push({ uid: tp.uid, name: tp.name, count: tp.totalQs, subtopics: tp.subtopics.map(s => ({ uid: s.uid, name: s.name, count: s.count })) });
      ch.totalQs += tp.totalQs;
    }
  }

  const tree = {
    subject: subj,
    label: SUBJECT_LABELS[subj],
    totalQuestions: qMeta.length,
    npcmCount,
    pages23Count: pageIndex23.size,
    pages22Count: pageIndex22.size,
    chapters: [...chMap.values()].map(c => ({
      uid: c.uid,
      name: c.name,
      section: c.section || "Class XI",
      count: c.totalQs,
      topics: c.topics
    }))
  };

  // Keep raw subtopic UID lists for fast set lookups
  const subtopicUids = new Map(subtopics.map(s => {
    let uids = [];
    try { uids = JSON.parse(s.uids || "[]").map(String); } catch {}
    return [s.uid, uids];
  }));
  const topicUids = new Map();
  const chapterUids = new Map();
  for (const st of subtopics) {
    const list = subtopicUids.get(st.uid) || [];
    if (!topicUids.has(st.topic_uid)) topicUids.set(st.topic_uid, []);
    topicUids.get(st.topic_uid).push(...list);
    if (!chapterUids.has(st.chapter_uid)) chapterUids.set(st.chapter_uid, []);
    chapterUids.get(st.chapter_uid).push(...list);
  }

  const entry = { db, ncertMap, tree, uidToMeta, pageIndex22, pageIndex23, subtopicUids, topicUids, chapterUids, npcmCount, qMetaCount: qMeta.length };
  cache.set(subj, entry);
  return entry;
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function formatTextHtml(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/<[a-z][\s\S]*>/i.test(s)) return s;
  return escapeHtml(s).replace(/\r?\n/g, "<br>");
}

function isDummyOption(val) {
  const s = String(val ?? "").trim();
  if (!s) return true;
  return /^(null|undefined|option\s*[a-d1-4]|not\s*provided|-+|n\/a)$/i.test(s);
}

function splitMatchPair(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  const commaIdx = s.indexOf(",");
  if (commaIdx > 0 && commaIdx < s.length - 1) {
    return [s.slice(0, commaIdx).trim(), s.slice(commaIdx + 1).trim()];
  }
  const dashMatch = s.match(/^(.+?)\s*[-–—]\s*(.+)$/);
  if (dashMatch) return [dashMatch[1].trim(), dashMatch[2].trim()];
  return null;
}

function deterministicShuffle(arr, seed) {
  const out = [...arr];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  for (let i = out.length - 1; i > 0; i--) {
    h = (h * 1103515245 + 12345) | 0;
    const j = Math.abs(h) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function rowToQHubQuestion(row, subj, entry, isNpcm = false) {
  const uid = String(row.unique_id);
  const meta = entry.uidToMeta.get(uid) || {};
  const over = entry.ncertMap[uid];
  const ncert22 = String(row.ncert22_page || "").trim() || (Array.isArray(over) ? String(over[0] || "").trim() : "");
  const ncert23 = String(row.ncert23_page || "").trim() || (Array.isArray(over) ? String(over[1] || "").trim() : "");
  const rawAns = String(row.answer || "").trim();
  const rawAnsLower = rawAns.toLowerCase();
  const optsAll = [
    ["A", row.option_a],
    ["B", row.option_b],
    ["C", row.option_c],
    ["D", row.option_d]
  ];
  const optsReal = optsAll.filter(([, v]) => !isDummyOption(v));
  const diff = String(row.difficulty_level || "").trim();
  const qType = isNpcm ? "npcm" : normType(row.quiz_type);

  const explHtml = formatTextHtml(row.explanation || "");
  const eImg = String(row.e_image || "").trim();
  const eImgHtml = eImg ? `<div style="margin-top:8px"><img src="${escapeHtml(eImg)}" alt="Explanation diagram" loading="lazy" style="max-width:100%;border-radius:4px;border:1px solid #cbd5e1"></div>` : "";
  const qImg = String(row.q_image || "").trim();
  const mediaHtml = qImg ? `<img src="${escapeHtml(qImg)}" alt="Question diagram" loading="lazy" style="max-width:100%;border-radius:4px;border:1px solid #cbd5e1">` : "";

  let bodyHtml = formatTextHtml(row.question || "");
  let fullExpl = explHtml + eImgHtml;
  let answers = [];
  let typeBadge = "";
  let matchPairs = null;
  let matchRight = null;
  let flashAnswer = "";

  // ===== 1. FILL-IN-THE-BLANK (strip scrambled letter chunks & dummy Option B/C/D) =====
  if (qType === "fillup") {
    typeBadge = "FILL-UP";
    const ansBox = rawAns && !isDummyOption(rawAns)
      ? `<div style="padding:7px 10px;margin-bottom:8px;background:#dcfce7;border:1.5px solid #2e8b4a;color:#14532d;border-radius:4px;font-weight:700">Answer: ${formatTextHtml(rawAns)}</div>`
      : "";
    fullExpl = ansBox + fullExpl;
    answers = [];
  }
  // ===== 2. MATCH THE FOLLOWING (build real 2-column HTML table, strip "null" / dummy options) =====
  else if (qType === "match") {
    typeBadge = "MATCH";
    const pairs = optsReal.map(([, v]) => splitMatchPair(v)).filter(Boolean);
    if (pairs.length >= 2) {
      const letters = ["A", "B", "C", "D", "E", "F"];
      const romans = ["i", "ii", "iii", "iv", "v", "vi"];
      const rightShuffled = deterministicShuffle(pairs.map((p, idx) => ({ text: p[1], origIdx: idx })), uid);
      matchPairs = pairs.map(p => ({ left: p[0], right: p[1] }));
      matchRight = rightShuffled;
      const rowsHtml = pairs.map((pair, idx) => {
        const rItem = rightShuffled[idx];
        return `<tr>
          <td style="padding:6px 9px;border:1px solid #c8b89a;font-weight:600;vertical-align:top"><b>(${letters[idx] || idx + 1})</b> ${formatTextHtml(pair[0])}</td>
          <td style="padding:6px 9px;border:1px solid #c8b89a;vertical-align:top"><b>(${romans[idx] || idx + 1})</b> ${formatTextHtml(rItem.text)}</td>
        </tr>`;
      }).join("");
      bodyHtml += `<div style="overflow-x:auto;margin-top:8px"><table style="width:100%;border-collapse:collapse;font-size:12.5px;background:#fffdf6;border:2px solid #1e1a17">
        <thead><tr style="background:#27201c;color:#e0b24a">
          <th style="padding:6px 9px;border:1px solid #1e1a17;text-align:left">Column I</th>
          <th style="padding:6px 9px;border:1px solid #1e1a17;text-align:left">Column II</th>
        </tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table></div>`;
      // Exact correct pairing answer table in explanation
      const solRows = pairs.map((pair, idx) => {
        const rPos = rightShuffled.findIndex(r => r.origIdx === idx);
        return `<li><b>(${letters[idx] || idx + 1})</b> ${formatTextHtml(pair[0])} &nbsp;→&nbsp; <b>(${romans[rPos] || rPos + 1})</b> ${formatTextHtml(pair[1])}</li>`;
      }).join("");
      fullExpl = `<div style="padding:7px 10px;margin-bottom:8px;background:#dcfce7;border:1.5px solid #2e8b4a;color:#14532d;border-radius:4px"><b>Correct Matching:</b><ul style="margin:4px 0 0 18px;padding:0">${solRows}</ul></div>` + fullExpl;
    } else if (rawAns && !isDummyOption(rawAns)) {
      fullExpl = `<div style="padding:7px 10px;margin-bottom:8px;background:#dcfce7;border:1.5px solid #2e8b4a;color:#14532d;border-radius:4px;font-weight:700">Answer: ${formatTextHtml(rawAns)}</div>` + fullExpl;
    }
    answers = [];
  }
  // ===== 3. ORDER / ARRANGE IN SEQUENCE =====
  else if (qType === "order") {
    typeBadge = "ORDER";
    const items = optsReal.map(([, v]) => String(v || "").replace(/^\s*\d+\s*[,.)]\s*/, "").trim()).filter(Boolean);
    if (items.length >= 2) {
      const shuf = deterministicShuffle(items, uid);
      bodyHtml += `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">${shuf.map((it, i) => `<span style="padding:4px 9px;border:1.5px solid #1e1a17;background:#fffdf6;font-weight:700;font-size:12px">${i + 1}. ${formatTextHtml(it)}</span>`).join("")}</div>`;
    }
    if (rawAns && !isDummyOption(rawAns)) {
      fullExpl = `<div style="padding:7px 10px;margin-bottom:8px;background:#dcfce7;border:1.5px solid #2e8b4a;color:#14532d;border-radius:4px;font-weight:700">Correct Order: ${formatTextHtml(rawAns)}</div>` + fullExpl;
    }
    answers = [];
  }
  // ===== 4. FLASHCARD (ALL MemoNEET flashcards become real interactive Flip Cards) =====
  else if (qType === "flashcard") {
    typeBadge = "FLASHCARD";
    flashAnswer = (rawAns && !isDummyOption(rawAns)) ? rawAns : "";
    if (flashAnswer) {
      fullExpl = `<div style="padding:7px 10px;margin-bottom:8px;background:#dbeafe;border:1.5px solid #2563eb;color:#1e3a8a;border-radius:4px;font-weight:700">Key Answer: ${formatTextHtml(flashAnswer)}</div>` + fullExpl;
    }
    answers = [];
  }
  // ===== 5. STANDARD MCQ (also filters out any stray "null" / dummy Option D) =====
  else {
    let matchedIdx = optsReal.findIndex(([, v]) => String(v).trim().toLowerCase() === rawAnsLower);
    if (matchedIdx < 0 && /^[a-d]$/i.test(rawAns)) {
      const letterIdx = rawAns.toUpperCase().charCodeAt(0) - 65;
      matchedIdx = optsReal.findIndex(([lbl]) => lbl.charCodeAt(0) - 65 === letterIdx);
    }
    answers = optsReal.map(([label, val], idx) => ({
      code: label,
      label,
      body: formatTextHtml(val),
      body_html: formatTextHtml(val),
      correct: idx === matchedIdx,
      is_correct: idx === matchedIdx,
      explanation: fullExpl,
      explanation_html: fullExpl
    }));
  }

  const ncertBadges = [
    ncert23 ? `NCERT '23: ${ncert23}` : "",
    ncert22 && ncert22 !== ncert23 ? `NCERT '22: ${ncert22}` : ""
  ].filter(Boolean);
  const badgeHtmlParts = [];
  if (typeBadge) {
    const tc = typeBadge === "MATCH" ? "#1e40af;background:#dbeafe;border-color:#2563eb"
      : typeBadge === "FILL-UP" ? "#7e22ce;background:#f3e8ff;border-color:#9333ea"
      : typeBadge === "ORDER" ? "#0f766e;background:#ccfbf1;border-color:#0d9488"
      : "#9a3412;background:#ffedd5;border-color:#ea580c";
    badgeHtmlParts.push(`<span style="display:inline-block;padding:2px 7px;margin-right:5px;margin-bottom:4px;color:${tc};border:1px solid;border-radius:3px;font-size:10px;font-weight:800;letter-spacing:.04em">${typeBadge}</span>`);
  }
  if (ncertBadges.length) {
    badgeHtmlParts.push(`<span style="display:inline-block;padding:2px 7px;margin-bottom:4px;background:#fef3c7;color:#92400e;border:1px solid #d97706;border-radius:3px;font-size:10px;font-weight:700">${escapeHtml(ncertBadges.join(" · "))}</span>`);
  }

  return {
    id: `${subj}:${isNpcm ? "npcm:" : ""}${uid}`,
    uid,
    subject: SUBJECT_LABELS[subj],
    subjectId: subj,
    section: meta.chapterName || SUBJECT_LABELS[subj],
    chapter: meta.chapterName || row.topic_name || "General",
    chapterUid: meta.chapterUid || "",
    topic: meta.topicName || row.topic_name || "",
    topicUid: meta.topicUid || "",
    subtopic: meta.subtopicName || "",
    subtopicUid: meta.subtopicUid || "",
    question_code: `MN-${subj.slice(0, 3).toUpperCase()}-${uid}`,
    pmarks: 4,
    nmarks: 1,
    body: bodyHtml,
    body_html: bodyHtml,
    directive: badgeHtmlParts.join(""),
    explanation_html: fullExpl,
    aakashSolution: fullExpl,
    mediaHtml,
    qImage: qImg,
    eImage: eImg,
    videoUrl: String(row.q_video || row.e_video || "").trim(),
    ncert22,
    ncert23,
    difficulty: diff,
    quizType: qType,
    isNpcm,
    answers,
    answerText: rawAns,
    ...(matchPairs ? { matchPairs, matchRight } : {}),
    ...(flashAnswer ? { flashAnswer } : {})
  };
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).send("");

  try {
    const DatabaseSync = await getDatabaseSync();
    if (!DatabaseSync) {
      return res.status(501).json({ ok: false, fallback: "static", error: "node:sqlite unavailable on this runtime; using static .json.gz data" });
    }
    const q = req.query || {};
    const body = req.method === "POST" ? parseBody(req) : {};
    const action = String(body.action || q.action || "summary").toLowerCase();

    if (action === "summary") {
      const subjects = [];
      for (const s of SUBJECTS) {
        try {
          const e = loadSubject(s, DatabaseSync);
          subjects.push({
            id: s,
            label: SUBJECT_LABELS[s],
            totalQuestions: e.qMetaCount,
            chapters: e.tree.chapters.length,
            npcmCount: e.npcmCount,
            pages23Count: e.tree.pages23Count,
            pages22Count: e.tree.pages22Count
          });
        } catch (err) {
          subjects.push({ id: s, label: SUBJECT_LABELS[s], error: err.message, totalQuestions: 0 });
        }
      }
      return res.status(200).json({ ok: true, subjects });
    }

    if (action === "tree") {
      const subj = String(q.subject || body.subject || "biology").toLowerCase();
      const e = loadSubject(subj, DatabaseSync);
      return res.status(200).json({ ok: true, ...e.tree });
    }

    if (action === "crossword_clues") {
      const rawUrl = String(q.url || body.url || "").trim();
      let parsed;
      try { parsed = new URL(rawUrl); } catch { return res.status(400).json({ ok: false, error: "Invalid crossword URL" }); }
      if (!/(^|\.)crosswordlabs\.com$/i.test(parsed.hostname)) {
        return res.status(400).json({ ok: false, error: "Only crosswordlabs.com URLs allowed" });
      }
      const r = await fetch(parsed.toString(), { signal: AbortSignal.timeout(10000) });
      if (!r.ok) return res.status(502).json({ ok: false, error: `HTTP ${r.status}` });
      const html = await r.text();
      const extractList = id => {
        const m = html.match(new RegExp(`<ol[^>]*id=["']${id}["'][^>]*>([\\s\\S]*?)<\\/ol>`, "i"));
        if (!m) return [];
        return [...m[1].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map(x =>
          x[1].replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim()
        ).filter(Boolean);
      };
      return res.status(200).json({ ok: true, across: extractList("across"), down: extractList("down") });
    }

    if (action === "npcm_hub") {
      const subj = String(q.subject || body.subject || "biology").toLowerCase();
      const e = loadSubject(subj, DatabaseSync);
      const rows = e.db.prepare(`SELECT unique_id, topic_name, question, option_a, option_b, option_c, option_d, quiz_type FROM npcm ORDER BY topic_name, unique_id`).all();
      const normNpcmType = t => {
        const s = String(t || "").trim().toLowerCase();
        if (s.includes("cross")) return "crossword";
        if (s.includes("grid")) return "gridlock";
        if (s.includes("pod")) return "podcast";
        if (s.includes("note")) return "notes";
        if (s.includes("meme")) return "meme";
        return s || "notes";
      };
      const counts = { crossword: 0, gridlock: 0, podcast: 0, notes: 0, meme: 0, video: 0, pyq_video: 0 };
      const items = rows.map(r => {
        const t = normNpcmType(r.quiz_type);
        counts[t] = (counts[t] || 0) + 1;
        const parts = String(r.topic_name || "").split(">>").map(x => x.trim()).filter(Boolean);
        const ch = parts[0] || "General";
        const ti = parts[parts.length - 1] || ch;
        const rawQ = String(r.question || "").trim();
        let url = "";
        let codes = [];
        let grid = null;
        if (t === "crossword" && /^https?:\/\//i.test(rawQ)) {
          url = rawQ.replace("crosswordlabs.com/view/", "crosswordlabs.com/embed/");
        } else if (t === "gridlock") {
          grid = [r.option_a, r.option_b, r.option_c, r.option_d].map(x => String(x || "").trim()).filter(Boolean);
        } else if (t === "notes" || t === "meme" || t === "podcast") {
          codes = rawQ.split(/[\s,]+/).map(x => x.trim()).filter(Boolean);
        }
        return {
          id: `${subj}:npcm:${r.unique_id}`,
          t,
          ch,
          ti,
          ...(url ? { u: url } : {}),
          ...(codes.length ? { c: codes.length, c0: codes[0], c1: codes[codes.length - 1], codes } : {}),
          ...(grid && grid.length ? { g: grid } : {})
        };
      });
      // Add real local video solutions from questions table (q_video / e_video)
      const vidRows = e.db.prepare(`SELECT unique_id, question, option_a, option_b, option_c, option_d, answer, explanation, topic_name, q_video, e_video, q_image FROM questions WHERE (q_video IS NOT NULL AND TRIM(q_video) != '') OR (e_video IS NOT NULL AND TRIM(e_video) != '') ORDER BY topic_name, unique_id`).all();
      const stripHtml = s => String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      for (const vr of vidRows) {
        const uid = String(vr.unique_id);
        const meta = e.uidToMeta.get(uid) || {};
        const rawTopic = String(vr.topic_name || "").trim();
        const ch = meta.chapterName || rawTopic.split(">>")[0].trim() || "General";
        const ti = meta.topicName || rawTopic.split(">>").pop().trim() || ch;
        const vUrl = String(vr.q_video || vr.e_video || "").trim();
        const stem = stripHtml(vr.question);
        const isBareYt = /^[A-Za-z0-9_-]{11}$/.test(stem.trim());
        // Filter out MemoNEET developer test junk rows (#test, Test(for testing Purpose), "test", "null", "fasdf")
        const isJunk = /^(#?test\b|test\s*\(for testing)/i.test(ch)
          || /^(#?test\b|test\s*\(for testing)/i.test(rawTopic)
          || /^(test|null|q|m|fasdf|dasd|asdsad|faerfsd|dasfds|fadsfadsf)$/i.test(stem.trim());
        if (!vUrl || isJunk) continue;
        const rawOpts = [vr.option_a, vr.option_b, vr.option_c, vr.option_d].map(stripHtml);
        const opts = rawOpts.filter(o => o && o.toLowerCase() !== "null");
        const rawAns = stripHtml(vr.answer);
        let ansIdx = opts.findIndex(o => o.toLowerCase() === rawAns.toLowerCase());
        if (ansIdx < 0 && /^[a-d]$/i.test(rawAns)) ansIdx = rawAns.toUpperCase().charCodeAt(0) - 65;
        counts.video++;
        items.push({
          id: `${subj}:vid:${uid}`,
          t: "video",
          ch,
          ti,
          u: vUrl,
          q: isBareYt ? "" : stem.slice(0, 600),
          a: rawAns.slice(0, 180),
          ...(opts.length >= 2 ? { opts, ai: ansIdx } : {}),
          ...(vr.q_image ? { qi: String(vr.q_image).trim() } : {}),
          ...(stripHtml(vr.explanation) ? { ex: stripHtml(vr.explanation).slice(0, 600) } : {})
        });
      }
      // Add real PYQ topic entries (renamed to PYQ — no video required)
      for (const ch of (e.tree.chapters || [])) {
        for (const tp of (ch.topics || [])) {
          const nm = String(tp.name || "").toLowerCase();
          if (nm.includes("pyq") && nm.includes("video")) {
            counts.pyq_video++;
            items.push({ id: `${subj}:pyq:${tp.uid}`, t: "pyq_video", ch: ch.name, ti: tp.name, tpUid: tp.uid, c: tp.count });
          }
        }
      }
      return res.status(200).json({ ok: true, subject: subj, label: SUBJECT_LABELS[subj], counts, total: items.length, items });
    }

    if (action === "pages") {
      const subj = String(q.subject || body.subject || "biology").toLowerCase();
      const edition = String(q.edition || body.edition || "23") === "22" ? "22" : "23";
      const clsFilter = String(q.class || body.class || "").trim();
      const e = loadSubject(subj, DatabaseSync);
      const idx = edition === "22" ? e.pageIndex22 : e.pageIndex23;
      const pages = [];
      for (const [pageKey, uidSet] of idx.entries()) {
        if (clsFilter && !pageKey.startsWith(`${clsFilter}-`)) continue;
        // Infer primary chapter name for this page
        const chCounts = new Map();
        for (const u of uidSet) {
          const cn = e.uidToMeta.get(u)?.chapterName || "";
          if (cn) chCounts.set(cn, (chCounts.get(cn) || 0) + 1);
        }
        let chapterName = "";
        let best = 0;
        for (const [cn, c] of chCounts.entries()) {
          if (c > best) { best = c; chapterName = cn; }
        }
        pages.push({ page: pageKey, count: uidSet.size, chapterName });
      }
      pages.sort((a, b) => a.page.localeCompare(b.page));
      return res.status(200).json({ ok: true, subject: subj, edition, pages });
    }

    if (action === "page") {
      const subj = String(q.subject || body.subject || "biology").toLowerCase();
      const edition = String(q.edition || body.edition || "23") === "22" ? "22" : "23";
      const pageKey = String(q.page || body.page || "").trim();
      const e = loadSubject(subj, DatabaseSync);
      const idx = edition === "22" ? e.pageIndex22 : e.pageIndex23;
      const uidSet = idx.get(pageKey);
      if (!uidSet || !uidSet.size) return res.status(200).json({ ok: true, subject: subj, edition, page: pageKey, questions: [], keyLines: [] });
      const uids = [...uidSet];
      const placeholders = uids.map(() => "?").join(",");
      const rows = e.db.prepare(`SELECT * FROM questions WHERE CAST(unique_id AS TEXT) IN (${placeholders})`).all(...uids);
      const questions = rows.map(r => rowToQHubQuestion(r, subj, e, false));
      // Extract clean highlighted NCERT lines / references for the textbook reader view
      const keyLines = [];
      const seenLines = new Set();
      for (const qItem of questions) {
        const plainExp = String(qItem.explanation_html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        const firstSent = plainExp.split(/(?<=[.!?])\s+/)[0] || "";
        if (firstSent && firstSent.length >= 25 && firstSent.length <= 240) {
          const lk = firstSent.toLowerCase();
          if (!seenLines.has(lk)) {
            seenLines.add(lk);
            keyLines.push({
              qid: qItem.id,
              topic: qItem.topic || qItem.chapter,
              text: firstSent,
              difficulty: qItem.difficulty
            });
          }
        }
      }
      const chapterName = questions.find(x => x.chapter)?.chapter || SUBJECT_LABELS[subj];
      return res.status(200).json({ ok: true, subject: subj, edition, page: pageKey, chapterName, questions, keyLines: keyLines.slice(0, 24) });
    }

    if (action === "counts") {
      const reqSubjects = Array.isArray(body.subjects) && body.subjects.length
        ? body.subjects.map(s => String(s).toLowerCase()).filter(s => SUBJECTS.includes(s))
        : ["biology"];
      const diffFilter = Array.isArray(body.difficulty) && body.difficulty.length ? new Set(body.difficulty.map(String)) : null;
      const typeFilter = Array.isArray(body.types) && body.types.length ? new Set(body.types.map(x => normType(x))) : null;
      const hasImageOnly = Boolean(body.hasImage);
      const hasVideoOnly = Boolean(body.hasVideo);
      const searchKw = String(body.search || "").trim().toLowerCase();
      const excludeSet = new Set((Array.isArray(body.excludeIds) ? body.excludeIds : []).map(String));
      const byChapter = {};
      const byTopic = {};
      for (const subj of reqSubjects) {
        const e = loadSubject(subj, DatabaseSync);
        const rows = e.db.prepare(`SELECT unique_id, difficulty_level, quiz_type, q_image, q_video, e_video${searchKw ? ", question, explanation, topic_name" : ""} FROM questions`).all();
        for (const row of rows) {
          const uid = String(row.unique_id);
          const fullId = `${subj}:${uid}`;
          if (excludeSet.has(fullId) || excludeSet.has(uid)) continue;
          if (diffFilter && !diffFilter.has(String(row.difficulty_level || "").trim())) continue;
          if (typeFilter && !typeFilter.has(normType(row.quiz_type))) continue;
          if (hasImageOnly && !String(row.q_image || "").trim()) continue;
          if (hasVideoOnly && !String(row.q_video || row.e_video || "").trim()) continue;
          if (searchKw && !`${row.question || ""} ${row.explanation || ""} ${row.topic_name || ""}`.toLowerCase().includes(searchKw)) continue;
          const m = e.uidToMeta.get(uid);
          if (m?.chapterUid) byChapter[m.chapterUid] = (byChapter[m.chapterUid] || 0) + 1;
          if (m?.topicUid) byTopic[m.topicUid] = (byTopic[m.topicUid] || 0) + 1;
        }
      }
      return res.status(200).json({ ok: true, byChapter, byTopic });
    }

    if (action === "questions") {
      const reqSubjects = Array.isArray(body.subjects) && body.subjects.length
        ? body.subjects.map(s => String(s).toLowerCase()).filter(s => SUBJECTS.includes(s))
        : (body.subject && SUBJECTS.includes(String(body.subject).toLowerCase()) ? [String(body.subject).toLowerCase()] : ["biology"]);
      const chapterUids = Array.isArray(body.chapterUids) ? body.chapterUids.map(String).filter(Boolean) : [];
      const topicUids = Array.isArray(body.topicUids) ? body.topicUids.map(String).filter(Boolean) : [];
      const subtopicUids = Array.isArray(body.subtopicUids) ? body.subtopicUids.map(String).filter(Boolean) : [];
      const diffFilter = Array.isArray(body.difficulty) && body.difficulty.length ? new Set(body.difficulty.map(String)) : null;
      const typeFilter = Array.isArray(body.types) && body.types.length ? new Set(body.types.map(x => normType(x))) : null;
      const hasImageOnly = Boolean(body.hasImage);
      const hasVideoOnly = Boolean(body.hasVideo);
      const includeNpcm = Boolean(body.includeNpcm || typeFilter?.has("npcm"));
      const npcmOnly = Boolean(typeFilter && typeFilter.size === 1 && typeFilter.has("npcm"));
      const searchKw = String(body.search || "").trim().toLowerCase();
      const excludeSet = new Set((Array.isArray(body.excludeIds) ? body.excludeIds : []).map(String));
      const doShuffle = Boolean(body.shuffle);
      const limit = Number(body.limit) > 0 ? Math.min(500, Number(body.limit)) : 300;
      const edition = String(body.edition || "23") === "22" ? "22" : "23";
      const pagesFilter = Array.isArray(body.pages) ? body.pages.map(String).filter(Boolean) : [];

      const results = [];
      const dedupe = new Set();
      let excludedCount = 0;

      for (const subj of reqSubjects) {
        const e = loadSubject(subj, DatabaseSync);

        if (!npcmOnly) {
          let targetUids = null;
          if (subtopicUids.length || topicUids.length || chapterUids.length || pagesFilter.length) {
            const set = new Set();
            for (const st of subtopicUids) (e.subtopicUids.get(st) || []).forEach(u => set.add(u));
            for (const tp of topicUids) (e.topicUids.get(tp) || []).forEach(u => set.add(u));
            for (const ch of chapterUids) (e.chapterUids.get(ch) || []).forEach(u => set.add(u));
            if (pagesFilter.length) {
              const pIdx = edition === "22" ? e.pageIndex22 : e.pageIndex23;
              for (const pk of pagesFilter) (pIdx.get(pk) || new Set()).forEach(u => set.add(u));
            }
            targetUids = [...set];
          }

          let rows = [];
          if (targetUids !== null) {
            if (targetUids.length) {
              // Chunk IN queries to stay comfortably below SQLite bind limit
              for (let i = 0; i < targetUids.length; i += 400) {
                const slice = targetUids.slice(i, i + 400);
                const ph = slice.map(() => "?").join(",");
                rows.push(...e.db.prepare(`SELECT * FROM questions WHERE CAST(unique_id AS TEXT) IN (${ph})`).all(...slice));
              }
            }
          } else {
            rows = e.db.prepare(`SELECT * FROM questions`).all();
          }

          for (const row of rows) {
            const uid = String(row.unique_id);
            const fullId = `${subj}:${uid}`;
            if (dedupe.has(fullId)) continue;
            if (excludeSet.has(fullId) || excludeSet.has(uid)) { excludedCount++; continue; }
            if (diffFilter && !diffFilter.has(String(row.difficulty_level || "").trim())) continue;
            const qt = normType(row.quiz_type);
            if (typeFilter && !typeFilter.has(qt)) continue;
            if (hasImageOnly && !String(row.q_image || "").trim()) continue;
            if (hasVideoOnly && !String(row.q_video || row.e_video || "").trim()) continue;
            if (searchKw) {
              const hay = `${row.question || ""} ${row.explanation || ""} ${row.topic_name || ""}`.toLowerCase();
              if (!hay.includes(searchKw)) continue;
            }
            dedupe.add(fullId);
            results.push(rowToQHubQuestion(row, subj, e, false));
          }
        }

        if (includeNpcm) {
          const nRows = e.db.prepare(`SELECT * FROM npcm`).all();
          for (const row of nRows) {
            const uid = String(row.unique_id);
            const fullId = `${subj}:npcm:${uid}`;
            if (dedupe.has(fullId)) continue;
            if (excludeSet.has(fullId)) { excludedCount++; continue; }
            if (!String(row.option_a || "").trim() && !String(row.question || "").trim()) continue;
            if (searchKw && !`${row.question || ""} ${row.explanation || ""}`.toLowerCase().includes(searchKw)) continue;
            dedupe.add(fullId);
            results.push(rowToQHubQuestion(row, subj, e, true));
          }
        }
      }

      if (doShuffle) shuffleInPlace(results);
      const totalMatched = results.length;
      const questions = results.slice(0, limit);
      return res.status(200).json({ ok: true, totalMatched, excludedCount, returned: questions.length, questions });
    }

    return res.status(400).json({ ok: false, error: `Unknown action: ${action}` });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "MemoNEET API error" });
  }
}
