/**
 * Exports data/memoneet/*.db (+ ncert_pages/*.json) into compact, deduplicated,
 * gzipped per-chapter JSON slices under public/data/memoneet/ (~8-12 MB total)
 * for instant zero-lag serving on Vercel, Railway, Netlify, or any static host.
 *
 * Usage: node scripts/export-memoneet-json.mjs
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import handler from "../api/memoneet.js";

const OUT_DIR = path.join(process.cwd(), "public", "data", "memoneet");
const SUBJECTS = ["biology", "chemistry", "physics"];

function callApi(method, query, body) {
  return new Promise((resolve, reject) => {
    const res = {
      code: 200,
      setHeader() {},
      status(c) { this.code = c; return this; },
      json(o) { this.code >= 400 ? reject(new Error(o?.error || `HTTP ${this.code}`)) : resolve(o); return this; },
      send(o) { resolve(o); return this; }
    };
    Promise.resolve(handler({ method, query, body }, res)).catch(reject);
  });
}

// Compact tuple schema (zero duplication — explanation stored ONCE per question)
function compactQuestion(q) {
  const opts = (q.answers || []).map(a => a.body || a.body_html || "");
  const ci = (q.answers || []).findIndex(a => a.correct);
  return {
    i: q.id,
    u: q.uid,
    c: q.chapterUid || "",
    cn: q.chapter || "",
    t: q.topicUid || "",
    tn: q.topic || "",
    b: q.body || "",
    o: opts,
    a: ci,
    e: q.explanation_html || "",
    qi: q.qImage || "",
    ei: q.eImage || "",
    v: q.videoUrl || "",
    p2: q.ncert22 || "",
    p3: q.ncert23 || "",
    d: q.difficulty || "",
    y: q.quizType || "mcq",
    n: q.isNpcm ? 1 : 0,
    ...(q.matchPairs ? { mp: q.matchPairs, mr: q.matchRight } : {}),
    ...(q.flashAnswer ? { fa: q.flashAnswer } : {})
  };
}

function writeGz(filePath, obj) {
  const buf = zlib.gzipSync(Buffer.from(JSON.stringify(obj)), { level: 9 });
  fs.writeFileSync(filePath, buf);
  return buf.length;
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

let totalBytes = 0;

const summary = await callApi("GET", { action: "summary" });
totalBytes += writeGz(path.join(OUT_DIR, "summary.json.gz"), summary);

for (const subj of SUBJECTS) {
  const tree = await callApi("GET", { action: "tree", subject: subj });
  totalBytes += writeGz(path.join(OUT_DIR, `tree-${subj}.json.gz`), tree);

  for (const ed of ["23", "22"]) {
    const pages = await callApi("GET", { action: "pages", subject: subj, edition: ed });
    totalBytes += writeGz(path.join(OUT_DIR, `pages-${subj}-${ed}.json.gz`), pages);
  }

  const chDir = path.join(OUT_DIR, subj);
  fs.mkdirSync(chDir, { recursive: true });
  const exportedIds = new Set();
  for (const ch of tree.chapters) {
    const qRes = await callApi("POST", {}, {
      action: "questions",
      subject: subj,
      chapterUids: [ch.uid],
      limit: 5000
    });
    const safeUid = String(ch.uid).replace(/[^a-zA-Z0-9_-]/g, "_");
    const list = qRes.questions || [];
    for (const q of list) exportedIds.add(q.id);
    totalBytes += writeGz(path.join(chDir, `${safeUid}.json.gz`), list.map(compactQuestion));
  }
  // Export any unmapped questions (e.g. 406 Physics flashcards & 29 Chemistry flashcards not in subtopics.uids)
  const allFc = await callApi("POST", {}, { action: "questions", subject: subj, types: ["flashcard"], limit: 5000 });
  const extraFc = (allFc.questions || []).filter(q => !exportedIds.has(q.id));
  if (extraFc.length) {
    totalBytes += writeGz(path.join(chDir, "_flashcards.json.gz"), extraFc.map(compactQuestion));
    console.log(`  + exported ${extraFc.length} extra unmapped flashcards for ${subj}`);
  }
  const npcm = await callApi("POST", {}, {
    action: "questions",
    subject: subj,
    types: ["npcm"],
    includeNpcm: true,
    limit: 5000
  });
  totalBytes += writeGz(path.join(chDir, "_npcm.json.gz"), (npcm.questions || []).map(compactQuestion));
  const npcmHub = await callApi("GET", { action: "npcm_hub", subject: subj });
  totalBytes += writeGz(path.join(chDir, "_npcm_hub.json.gz"), {
    subject: npcmHub.subject,
    label: npcmHub.label,
    counts: npcmHub.counts,
    total: npcmHub.total,
    items: npcmHub.items || []
  });
  console.log(`Exported ${subj} (${tree.chapters.length} chapters + ${npcmHub.total} NPCM hub items)`);
}

console.log(`Done! Total compact gzipped size: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
