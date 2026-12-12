const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config({ override: true });

const app = express();
app.set("trust proxy", 1);
app.use(cors());
app.use(express.json({ limit: "50kb" }));
app.use(express.static("public"));

/* ---------- simple rate limit ---------- */
const hits = new Map();
app.use("/api", (req, res, next) => {
  const now = Date.now();
  const list = (hits.get(req.ip) || []).filter(t => now - t < 10 * 60 * 1000);
  if (list.length >= 50)
    return res.status(429).json({ error: "Too many requests. Please wait a few minutes." });
  list.push(now);
  hits.set(req.ip, list);
  next();
});

/* ---------- config ---------- */
const MODELS = [...new Set([
  ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []),
  "gemini-3.5-flash-lite",
  "gemini-3-flash-preview",
  "gemini-2.5-flash",
])];
const IGNORE =
  /(^|\/)(node_modules|dist|build|\.git|\.github|assets|images|vendor)\/|\.(png|jpg|jpeg|gif|svg|ico|lock|map|woff2?|ttf|pdf|zip)$|package-lock\.json$/i;
const MANIFEST =
  /^(package\.json|requirements\.txt|pyproject\.toml|go\.mod|Cargo\.toml|pom\.xml|composer\.json|Gemfile|build\.gradle)$/;
const LEVELS = {
  beginner:
    "a complete beginner who has never coded. Explain every technical word in super simple everyday language, avoid jargon, and give concrete relatable examples.",
  intermediate:
    "a developer with basic programming knowledge. Explain clearly how components connect, why it is structured this way, and give practical details.",
  expert:
    "an experienced engineer. Be thorough and precise, covering architecture patterns, data flow, trade-offs, and concrete improvements."
};
const LANGS = {
  en: "English",
  hi: "Hindi (Devanagari script)",
  hinglish: "Hinglish (Hindi written in Roman/English letters)"
};

/* The teaching voice used by every prompt */
const STYLE = `WRITING STYLE (very important):
- Write like a friendly teacher talking to one person. Say "you". Use short, clear sentences.
- Never leave a technical word unexplained. The first time you use one, add its meaning in plain words, for example: "an API (a way for two programs to talk to each other)".
- Prefer concrete examples over abstract statements. Mention real file names, folders and commands from the context.
- When something happens in steps, say which file or part does each step.
- Be encouraging and make it interesting to read. Avoid dry, textbook sentences.
- Use only facts from the context. If something is not stated, say you are not sure instead of guessing.`;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const repos = new Map();
const analyses = new Map();

/* ---------- disk cache: finished guides survive server restarts ---------- */
const fs = require("fs");
const nodePath = require("path");
const CACHE_DIR = nodePath.join(__dirname, ".cache");
const CACHE_FILE = nodePath.join(CACHE_DIR, "analyses-v4.json");
try {
  for (const [k, v] of JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"))) analyses.set(k, v);
  console.log(`Loaded ${analyses.size} saved guides from disk cache`);
} catch {}
let saveTimer = null;
const _setAnalysis = analyses.set.bind(analyses);
analyses.set = (k, v) => {
  _setAnalysis(k, v);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      fs.writeFileSync(CACHE_FILE, JSON.stringify([...analyses].slice(-80)));
    } catch {}
  }, 2000);
  return analyses;
};
const fileCache = new Map();
const inFlight = new Map();

/* keep memory small: the oldest items are dropped when a limit is reached */
function capMap(map, max) {
  const _set = map.set.bind(map);
  map.set = (k, v) => {
    _set(k, v);
    while (map.size > max) map.delete(map.keys().next().value);
    return map;
  };
}
capMap(repos, 40);
capMap(analyses, 150);
capMap(fileCache, 300);

const GH = { Accept: "application/vnd.github+json", "User-Agent": "RepoSage-AI" };
if (process.env.GITHUB_TOKEN) GH.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
const ghSoft = (path, ms = 4500) =>
  fetch(`https://api.github.com/${path}`, { headers: GH, signal: AbortSignal.timeout(ms) }).catch(() => null);
const gh = path =>
  fetch(`https://api.github.com/${path}`, { headers: GH, signal: AbortSignal.timeout(20000) });

function parseJsonSafe(raw) {
  const cleaned = String(raw || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error("Invalid JSON returned by Gemini");
  }
}

function getRetryDelayMs(response, data, attempt) {
  const headerSec = Number(response?.headers?.get("retry-after"));
  if (Number.isFinite(headerSec) && headerSec > 0) return Math.min(headerSec * 1000, 8000);
  const details = Array.isArray(data?.error?.details) ? data.error.details : [];
  for (const d of details) {
    const m = String(d?.retryDelay || "").match(/^(\d+(?:\.\d+)?)s$/);
    if (m) return Math.min(Math.ceil(Number(m[1]) * 1000), 8000);
  }
  return attempt * 1500;
}

/* ---------- Gemini helper ---------- */
async function askGemini(prompt, json = true, maxTokens = 16384) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is missing. Add it to your .env file.");

  let lastReason = "Gemini is busy right now. Please try again in a minute.";
  let hadBusy = false;

   for (const model of MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      console.log(`Gemini: ${model} attempt ${attempt}`);
      const thinkingConfig = /^gemini-3/i.test(model) ? { thinkingLevel: "minimal" } : { thinkingBudget: 0 };
      const generationConfig = json
        ? { responseMimeType: "application/json", maxOutputTokens: maxTokens, thinkingConfig }
        : { maxOutputTokens: maxTokens, thinkingConfig };

      let response, data;
      try {
        response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig }),
            signal: AbortSignal.timeout(30000)
          }
        );
        const rawBody = await response.text();
        try {
          data = JSON.parse(rawBody);
        } catch {
          data = { error: { message: rawBody.slice(0, 200) } };
        }
      } catch (netErr) {
        console.warn(`Gemini ${model} network/timeout error:`, netErr.message);
        lastReason = "Connection to Gemini timed out. Please try again.";
        if (attempt < 2) await sleep(1500);
        continue;
      }

      if (response.ok) {
        const candidate = data.candidates?.[0];
        const text =
          candidate?.content?.parts?.filter(p => !p.thought).map(p => p.text || "").join("") || "";
        if (!text) {
          console.warn(`Gemini ${model} empty response, finishReason:`, candidate?.finishReason);
          lastReason = "Gemini returned an empty response. Please try again.";
          continue;
        }
        if (!json) return text.trim();
        try {
          return parseJsonSafe(text);
        } catch (parseErr) {
          console.warn(`Gemini ${model} JSON parse failed (${candidate?.finishReason}):`, parseErr.message);
          lastReason = "Gemini output was incomplete. Please try again.";
          continue;
        }
      }

      const apiMsg = data?.error?.message || `HTTP ${response.status}`;
      console.warn(`Gemini ${model} failed (${response.status}): ${apiMsg}`);

      if (response.status === 404 || /no longer available|not found/i.test(apiMsg)) {
  if (!hadBusy) lastReason = apiMsg;
  break;
}
      if ([400, 401, 403].includes(response.status)) throw new Error(apiMsg);
      if (![408, 429, 500, 502, 503, 504].includes(response.status)) throw new Error(apiMsg);
      
      hadBusy = true;
      lastReason =
        response.status === 429
          ? "Gemini rate limit reached. Wait 15–30 seconds and click Try again."
          : "Gemini servers are temporarily busy. Click Try again in a few seconds.";

      if (response.status === 503 || (response.status === 429 && /PerDay|Daily|limit:\s*0/i.test(apiMsg))) break;
      if (attempt < 2) await sleep(getRetryDelayMs(response, data, attempt));
    }
  }
  throw new Error(lastReason);
}

function dedupe(key, fn) {
  if (inFlight.has(key)) return inFlight.get(key);
  const p = fn().finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}

/* ---------- GitHub loader ---------- */
async function loadRepo(owner, name) {
  const key = `${owner}/${name}`.toLowerCase();
  const cached = repos.get(key);
  if (cached && Date.now() - cached.t < 20 * 60 * 1000) return cached;

  const dRes = await gh(`repos/${owner}/${name}`);
  if (dRes.status === 404)
    throw new Error("Repository not found. Check the link and make sure it is public.");
  if (dRes.status === 403 || dRes.status === 429)
    throw new Error("GitHub rate limit reached. Add GITHUB_TOKEN in .env or try again later.");
  if (!dRes.ok) throw new Error(`GitHub error ${dRes.status}.`);
  const d = await dRes.json();
  const base = `repos/${d.full_name}`;

  const [rR, tR, lR, iR] = await Promise.all([
    gh(`${base}/readme`),
    gh(`${base}/git/trees/${encodeURIComponent(d.default_branch)}?recursive=1`),
    gh(`${base}/languages`),
    ghSoft(`search/issues?q=${encodeURIComponent(`repo:${d.full_name} label:"good first issue" state:open is:issue`)}&per_page=5`)
  ]);
  if (!tR.ok) throw new Error(`Could not read the file tree (${tR.status}).`);

  const tree = await tR.json();
  const files = (tree.tree || [])
    .filter(f => f.type === "blob" && !IGNORE.test(f.path))
    .slice(0, 110)
    .map(f => f.path);

  let readme = "README not available.";
  if (rR.ok) readme = Buffer.from((await rR.json()).content, "base64").toString("utf8");

  const languages = lR.ok ? await lR.json() : {};
  const issues = iR && iR.ok
    ? ((await iR.json()).items || []).map(i => ({ title: i.title, url: i.html_url, number: i.number }))
    : [];

  const manifestTargets = files.filter(f => !f.includes("/") && MANIFEST.test(f)).slice(0, 3);
  const manifestResults = await Promise.all(
    manifestTargets.map(async p => {
      try {
        const r = await fetch(`https://raw.githubusercontent.com/${d.full_name}/${d.default_branch}/${p}`, {
          signal: AbortSignal.timeout(10000)
        });
        if (r.ok) return `\n--- ${p} ---\n${(await r.text()).slice(0, 2200)}`;
      } catch {}
      return "";
    })
  );
  const manifests = manifestResults.join("");

  const ctx = `Repository: ${d.full_name}
Description: ${d.description || "none"}
Main language: ${d.language || "unknown"}
Topics: ${(d.topics || []).join(", ") || "none"}
README:
${readme.slice(0, 4500)}
Dependency / manifest files:${manifests || " none found"}
File list:
${files.join("\n")}`;

  const out = { t: Date.now(), key, details: d, files, languages, issues, ctx };
  repos.set(key, out);
  return out;
}
const publicRepo = d => ({
  full_name: d.full_name,
  name: d.name,
  description: d.description,
  html_url: d.html_url,
  owner: { login: d.owner?.login, avatar_url: d.owner?.avatar_url },
  stargazers_count: d.stargazers_count,
  forks_count: d.forks_count,
  open_issues_count: d.open_issues_count,
  language: d.language,
  license: d.license?.spdx_id || null,
  topics: d.topics || [],
  updated_at: d.pushed_at || d.updated_at,
  created_at: d.created_at,
  size: d.size
});

const pick = (v, map, fallback) => (Object.prototype.hasOwnProperty.call(map, v) ? v : fallback);

/* ---------- API: analyze ----------
   The big guide is split into 3 smaller requests that run AT THE SAME TIME.
   Each one writes less text, so the whole thing finishes about 2-3x faster. */
const INTRO = (level, lang, ctx) => `You are RepoSage, the world's most patient and inspiring software teacher. Your explanations make people say "wow, now I finally get it!".
Explain this GitHub repository for ${LEVELS[level]}
Write ALL text values in ${LANGS[lang]}. Keep JSON keys, file paths, commands and technology names in English.

${STYLE}

${ctx}

`;

const PART_A = `Return ONLY valid JSON with exactly this shape:
{
 "eli5": "under 60 words, zero jargon, as if talking to a curious friend: what this project is and what it does for people",
 "analogy": "a vivid real-world analogy (2-3 sentences) that makes the whole project click, e.g. compare parts of it to people or places in a restaurant, post office or school",
 "difficulty": "Beginner or Intermediate or Advanced",
 "whatItDoes": "6-8 sentences: what goes in, what the main features are, what happens behind the scenes, and what comes out. Include one tiny concrete example, like 'if you type X, the project does Y'",
 "purpose": "4-5 sentences: what problem it solves (describe life without it), who uses it, and 2 real-world situations where it helps",
 "techStack": [{"name":"","category":"Language|Framework|Database|Tool|Library|Service","why":"3 sentences: what it is in plain words, what job it does in THIS project, and what would be harder without it"}],
 "glossary": [{"term":"","meaning":"1-2 sentences in everyday words, then 'For example: ...'"}],
 "insights": {"strengths":["detailed strength with a reason"],"improvements":["detailed improvement with a reason"]},
 "suggestedQuestions": ["4 curious questions a newcomer would really ask about this repo"]
}
Counts: 4-8 techStack, 8-12 glossary, 3-4 strengths, 3-4 improvements, 4 suggestedQuestions.
No markdown symbols.`;

const PART_B = `Return ONLY valid JSON with exactly this shape:
{
 "folderMap": [{"folder":"top-level folder name or root","purpose":"2-3 sentences with a 'think of it as ...' comparison","keyFiles":["1-3 real file paths inside it"]}],
 "architecture": {"overview":"4-5 sentences: the big picture of how all parts work together, as a short story",
   "parts":[{"name":"","role":"3 sentences: what this part does, how it talks to the other parts, and a tiny example","files":["real paths from the file list"]}],
   "flow":["each item: one friendly sentence telling what happens at that moment AND which file or part does it, from the very start to the final result"]},
 "diagram": {
   "nodes":[{"id":"short_id","label":"clear name (2-3 words)","sublabel":"main file or short role","kind":"client|server|data|external|tool","description":"3 simple sentences: what this block is, what it does, and why the project needs it","files":["1-3 real paths from the file list"]}],
   "edges":[{"from":"id","to":"id","label":"simple action (2-3 words)"}]
 }
}
Counts: 3-6 folderMap, 4-6 parts, 6-8 flow, diagram 6-9 well-connected nodes forming a clear left-to-right map.
Use only real file paths from the file list. No markdown symbols.`;

const PART_C = `Return ONLY valid JSON with exactly this shape:
{
 "keyFiles": [{"path":"must be in the file list","role":"2-3 word label","explain":"4 sentences: what is inside this file, when you would open it, how it connects to other files, and whether a beginner can safely edit it"}],
 "howToRun": [{"title":"","detail":"say what this step does and why it is needed, in 2 sentences, so even a first-timer can follow along","command":"command or empty string"}],
 "roadmap": [{"title":"","detail":"3 sentences: what to read or try, why it helps, and roughly how long it takes"}],
 "tryThis": [{"title":"hands-on mini experiment","detail":"exact, safe, beginner-friendly instructions with the expected result"}]
}
Counts: 6-10 keyFiles, 4-7 howToRun, 5-7 roadmap, 3 tryThis.
Use only real file paths from the file list. No markdown symbols.`;

async function buildAnalysis(R, level, lang) {
  const intro = INTRO(level, lang, R.ctx);
  const run = (part, max) => {
    const prompt = intro + part;
    return askGemini(prompt, true, max).catch(() => askGemini(prompt, true, max)); // one extra try per part
  };
  const t0 = Date.now();
  const [a, b, c] = await Promise.all([run(PART_A, 7000), run(PART_B, 7000), run(PART_C, 6000)]);
  console.log(`Analysis of ${R.key} built in ${((Date.now() - t0) / 1000).toFixed(1)}s (3 parallel Gemini calls)`);
  const out = { ...a, ...b, ...c };
  if (!out.eli5 || !out.architecture || !Array.isArray(out.keyFiles))
    throw new Error("Gemini returned an incomplete guide. Please click Try again.");
  return out;
}

/* After the main guide is sent, quietly prepare the Story tabs so they open instantly */
function prewarmExtras(key, level, lang) {
  if (process.env.PREWARM === "0") return;
  const base = `http://127.0.0.1:${process.env.PORT || 3000}`;
  const body = JSON.stringify({ repo: key, level, lang });
  const post = p => fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json" }, body }).catch(() => {});
  // the Story guide tab is already requested by the page itself, so only warm the second tab
  setTimeout(() => post("/api/story"), 12000);
}

app.post("/api/analyze", async (req, res) => {
  try {
    const url = String(req.body.url || "").trim();
    const m = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/?#]+?)(?:\.git)?(?:[/?#].*)?$/);
    if (!m) return res.status(400).json({ error: "Please enter a valid GitHub repository link." });

    const level = pick(req.body.level, LEVELS, "beginner");
    const lang = pick(req.body.lang, LANGS, "en");

    const R = await loadRepo(m[1], m[2]);
    const ak = `analyze:${R.key}|${level}|${lang}`;
    let analysis = analyses.get(ak);

    if (!analysis) {
      analysis = await dedupe(ak, async () => {
        const out = await buildAnalysis(R, level, lang);
        analyses.set(ak, out);
        return out;
      });
    }

    res.json({
      repository: publicRepo(R.details),
      files: R.files,
      languages: R.languages,
      issues: R.issues,
      analysis,
      meta: { level, lang }
    });
    prewarmExtras(R.key, level, lang);
  } catch (err) {
    console.error("Analyze error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

/* ---------- API: story guide + analogy map + quiz (loaded when the user opens the tab) ---------- */
app.post("/api/story", async (req, res) => {
  try {
    const R = repos.get(String(req.body.repo || "").toLowerCase());
    if (!R) return res.status(404).json({ error: "Please analyze this repository again (the server was restarted)." });
    const level = pick(req.body.level, LEVELS, "beginner");
    const lang = pick(req.body.lang, LANGS, "en");
    const ak = `story:${R.key}|${level}|${lang}`;

    let out = analyses.get(ak);
    if (!out) {
      out = await dedupe(ak, async () => {
        const result = await askGemini(
          `You are RepoSage, a gifted teacher who explains software through stories, analogies and games.
Teach this repository to ${LEVELS[level]}
Write ALL text values in ${LANGS[lang]}. Keep JSON keys, file paths and commands in English.

${STYLE}

${R.ctx}

Return ONLY valid JSON with exactly this shape:
{
 "analogyTitle": "a fun one-line title like: Think of this project as a busy restaurant",
 "analogyMap": [{"icon":"one emoji","real":"the everyday thing, e.g. The waiter","project":"the matching part of this project, e.g. Express routes","why":"one friendly sentence explaining the match"}],
 "story": [{"title":"short chapter title","text":"3-4 sentences telling what happens at this moment like a little story, in plain words","files":["real paths from the file list that play a role here"]}],
 "prerequisites": [{"skill":"","why":"one sentence on why it helps","level":"Basic or Helpful or Optional"}],
 "readingOrder": [{"path":"real path from the file list","minutes":5,"why":"one sentence on why to read it at this point"}],
 "changeGuide": [{"goal":"I want to ... (a realistic change a newcomer might try)","file":"real path to edit","how":"2 sentences: what to change and what you will see"}],
 "gotchas": [{"mistake":"a common beginner mistake or confusing thing in this project","fix":"how to avoid or fix it"}],
 "quiz": [{"q":"a friendly question that tests understanding of this project","options":["option A","option B","option C","option D"],"answer":0,"why":"1-2 sentences explaining the correct answer"}]
}
The "story" must follow ONE real example from start to finish (for instance: a user does something, and we follow what the project does step by step), mentioning real files.
Counts: 5-7 analogyMap, 5-7 story chapters, 3-5 prerequisites, 4-6 readingOrder, 3-5 changeGuide, 3-4 gotchas, exactly 5 quiz questions with exactly 4 options each and "answer" as the 0-based number of the correct option (vary the position of the correct answer).
Use only real file paths from the file list. No markdown symbols.`,
          true,
          12000
        );
        // make the quiz safe for the frontend
        result.quiz = (Array.isArray(result.quiz) ? result.quiz : [])
          .filter(q => q && q.q && Array.isArray(q.options) && q.options.length >= 2)
          .map(q => {
            const options = q.options.slice(0, 4).map(String);
            const a = Number(q.answer);
            return { q: String(q.q), options, answer: Number.isInteger(a) && a >= 0 && a < options.length ? a : 0, why: String(q.why || "") };
          });
        analyses.set(ak, result);
        return result;
      });
    }
    res.json(out);
  } catch (err) {
    console.error("Story error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

/* ---------- API: ask a question about the repo ---------- */
app.post("/api/ask", async (req, res) => {
  try {
    const R = repos.get(String(req.body.repo || "").toLowerCase());
    if (!R) return res.status(404).json({ error: "Please analyze this repository again (the server was restarted)." });
    const question = String(req.body.question || "").slice(0, 500);
    if (!question) return res.status(400).json({ error: "Please type a question." });
    const lang = pick(req.body.lang, LANGS, "en");
    const level = pick(req.body.level, LEVELS, "beginner");
    const history = (Array.isArray(req.body.history) ? req.body.history : [])
      .slice(-4)
      .map(h => `Q: ${String(h.q).slice(0, 300)}\nA: ${String(h.a).slice(0, 600)}`)
      .join("\n");

    const answer = await askGemini(
      `You are Sage, a warm and encouraging teacher helping ${LEVELS[level]}
${STYLE}
Answer ONLY from the context below. Structure your answer like this, in plain text without markdown: first a one-sentence direct answer, then a short simple explanation with a tiny example, then mention the real file or folder to look at. Maximum 220 words. Reply in ${LANGS[lang]}.

${R.ctx}

Earlier conversation:
${history || "none"}

Question: ${question}`,
      false,
      1500
    );
    res.json({ answer });
  } catch (err) {
    console.error("Ask error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

/* ---------- API: deep-dive into one real file ---------- */
app.post("/api/explain-file", async (req, res) => {
  try {
    const R = repos.get(String(req.body.repo || "").toLowerCase());
    if (!R) return res.status(404).json({ error: "Please analyze this repository again." });
    const path = String(req.body.path || "");
    if (!R.files.includes(path)) return res.status(400).json({ error: "File not found in this repository." });
    const level = pick(req.body.level, LEVELS, "beginner");
    const lang = pick(req.body.lang, LANGS, "en");

    const ck = `file:${R.key}|${path}|${level}|${lang}`;
    if (fileCache.has(ck)) return res.json(fileCache.get(ck));

    const out = await dedupe(ck, async () => {
      const raw = await fetch(
        `https://raw.githubusercontent.com/${R.details.full_name}/${R.details.default_branch}/${path}`,
        { signal: AbortSignal.timeout(15000) }
      );
      if (!raw.ok) throw new Error("Could not download this file.");
      const code = await raw.text();
      if (code.includes("\u0000")) throw new Error("This looks like a binary file, so it cannot be explained.");

      const resJson = await askGemini(
        `You are RepoSage, a friendly teacher. Explain this source file for ${LEVELS[level]}
${STYLE}
Write text values in ${LANGS[lang]}; keep keys, code names and paths in English.
Repository: ${R.details.full_name}
File: ${path}

${code.slice(0, 12000)}

Return ONLY JSON: {"summary":"4 sentences: what this file does, why it exists, and a tiny everyday comparison","role":"its role in the project in 2-4 words","keyParts":[{"name":"function/class/section","explain":"2-3 sentences: what it does in plain words and when it runs"}],"connectsTo":["other real files or modules it works with"],"tip":"one practical, encouraging tip for someone reading this file for the first time"}
Give 3-6 keyParts. Use only what is in the code. No markdown.`,
        true,
        3072
      );
      fileCache.set(ck, resJson);
      return resJson;
    });
    res.json(out);
  } catch (err) {
    console.error("Explain-file error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

/* ---------- API: story guide (friendly deep explanation for beginners) ---------- */
app.post("/api/guide", async (req, res) => {
  try {
    const R = repos.get(String(req.body.repo || "").toLowerCase());
    if (!R) return res.status(404).json({ error: "Please analyze this repository again." });
    const level = pick(req.body.level, LEVELS, "beginner");
    const lang = pick(req.body.lang, LANGS, "en");

    const gk = `guide:${R.key}|${level}|${lang}`;
    if (analyses.has(gk)) return res.json(analyses.get(gk));

    const out = await dedupe(gk, async () => {
      const prompt = `You are RepoSage, the most patient and engaging programming teacher in the world. Teach this GitHub repository to ${LEVELS[level]}
Tone: warm, encouraging and a little playful. Talk to the reader as "you". Use short sentences. Explain every technical word the first time it appears. Always prefer a concrete example over an abstract statement. Use real names and real file paths from the repository.
Write ALL text values in ${LANGS[lang]}. Keep JSON keys, file paths, commands and code names in English.

${R.ctx}

Return ONLY valid JSON with exactly this shape:
{
 "hook": "1-2 curiosity-sparking sentences about why this project is interesting",
 "readTime": "e.g. 12 minutes",
 "story": "a friendly mini-story of 7-10 sentences: start with a relatable everyday problem, then introduce this project as the solution, and explain in simple words what it does. Separate 2-3 short paragraphs with a blank line",
 "fiveQuestions": {"what":"what is it, in 2 simple sentences","why":"why was it built","who":"who uses it and for what","how":"how does it work in simple words","where":"where should a newcomer start looking"},
 "prerequisites": [{"topic":"a thing worth knowing first","why":"explain it in one simple sentence so the reader does not need to look it up"}],
 "journey": {"scenario":"one concrete example of using this project (e.g. 'Imagine someone types X and presses Y...')",
   "steps":[{"title":"short step name","what":"what happens at this moment, in plain words (2-3 sentences)","where":"the real file path or component where it happens","example":"a tiny concrete example of the data or command at this step"}]},
 "concepts": [{"name":"a core idea needed to understand this project","emoji":"one emoji","simple":"explain it from zero in 2-3 sentences","analogy":"a real-life comparison","inProject":"how exactly it appears in THIS project (mention a real file if possible)","whyItMatters":"one sentence"}],
 "readingOrder": [{"path":"real path from the file list","why":"why read this file at this point","lookFor":"what to notice inside it"}],
 "confusions": [{"question":"a question or misunderstanding that beginners commonly have about this project","answer":"a clear, kind answer"}],
 "cheatSheet": [{"label":"short label","value":"a real command, path or term","note":"what it is for"}],
 "quiz": [{"q":"a question that checks real understanding of THIS project","options":["A","B","C","D"],"answer":0,"explain":"why the right answer is right, in one or two sentences"}]
}
Counts: 3-4 prerequisites, 6-8 journey steps, 5-7 concepts, 5-8 readingOrder (ordered from easiest to deepest), 4-6 confusions, 8-10 cheatSheet, 5 quiz questions (4 options each, "answer" is the 0-based index of the correct option, spread the correct answers across different positions).
Rules: use only facts from the context above; readingOrder paths must exist in the file list; if unsure, say so honestly; no markdown symbols.`;
      const g = await askGemini(prompt, true, 12000);
      analyses.set(gk, g);
      return g;
    });
    res.json(out);
  } catch (err) {
    console.error("Guide error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// Lightweight URL for uptime monitors and the live status pill
app.get("/health", (req, res) => res.send("ok"));

const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log("--------------------------------");
  console.log(" RepoSage AI is running");
  console.log(` Laptop : http://localhost:${PORT}`);
  console.log(" Phone  : http://<your-laptop-ip>:" + PORT + "  (same WiFi)");
  console.log("--------------------------------");
  console.log("Gemini API key loaded:", !!process.env.GEMINI_API_KEY);
  setTimeout(warmup, 2500);
});

/* Optional: put WARM_REPOS=expressjs/express,pallets/flask in .env to have them ready before the demo */
async function warmup() {
  const list = String(process.env.WARM_REPOS || "").split(",").map(s => s.trim()).filter(Boolean);
  for (const r of list) {
    try {
      await fetch(`http://127.0.0.1:${process.env.PORT || 3000}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: `https://github.com/${r}`, level: "beginner", lang: "en" })
      });
      console.log("Warmed up:", r);
    } catch {}
    await sleep(8000);
  }
}