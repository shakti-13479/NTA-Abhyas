/**
 * Exports data/memoneet/*.db (+ ncert_pages/*.json) into compact per-chapter
 * static JSON files under public/data/memoneet/ for zero-lag deployment on
 * Vercel, Railway, Netlify, or any static host (no SQLite runtime required).
 *
 * Usage: node scripts/export-memoneet-json.mjs
 */
import fs from "node:fs";
import path from "node:path";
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

fs.mkdirSync(OUT_DIR, { recursive: true });

const summary = await callApi("GET", { action: "summary" });
fs.writeFileSync(path.join(OUT_DIR, "summary.json"), JSON.stringify(summary));
console.log("Wrote summary.json");

for (const subj of SUBJECTS) {
  const tree = await callApi("GET", { action: "tree", subject: subj });
  fs.writeFileSync(path.join(OUT_DIR, `tree-${subj}.json`), JSON.stringify(tree));
  console.log(`Wrote tree-${subj}.json (${tree.chapters.length} chapters)`);

  for (const ed of ["23", "22"]) {
    const pages = await callApi("GET", { action: "pages", subject: subj, edition: ed });
    fs.writeFileSync(path.join(OUT_DIR, `pages-${subj}-${ed}.json`), JSON.stringify(pages));
  }

  const chDir = path.join(OUT_DIR, subj);
  fs.mkdirSync(chDir, { recursive: true });
  for (const ch of tree.chapters) {
    const qRes = await callApi("POST", {}, {
      action: "questions",
      subject: subj,
      chapterUids: [ch.uid],
      limit: 5000
    });
    const safeUid = String(ch.uid).replace(/[^a-zA-Z0-9_-]/g, "_");
    fs.writeFileSync(path.join(chDir, `${safeUid}.json`), JSON.stringify(qRes));
  }
  const npcm = await callApi("POST", {}, {
    action: "questions",
    subject: subj,
    types: ["npcm"],
    includeNpcm: true,
    limit: 5000
  });
  fs.writeFileSync(path.join(chDir, "_npcm.json"), JSON.stringify(npcm));
  console.log(`Exported ${subj} chapter slices + NPCM`);
}

console.log(`Done! Static MemoNEET export written to ${OUT_DIR}`);
