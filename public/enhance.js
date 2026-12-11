/* RepoSage AI — Premium Layer (runs AFTER your main script).
   Remove the <script> line for this file anytime to go back to normal. */
(() => {
  const $ = id => document.getElementById(id);
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FINE = matchMedia("(hover:hover) and (pointer:fine)").matches;
  window.__rsExtras = window.__rsExtras || { key: "", guide: null, story: null };

  /* 1. Live server status in the top bar */
  (async () => {
    const pill = document.querySelector(".status-pill");
    if (!pill) return;
    pill.innerHTML = '<i></i><span>Checking server…</span>';
    const t0 = performance.now();
    try {
      const r = await fetch("/health", { cache: "no-store" });
      if (!r.ok) throw 0;
      pill.querySelector("span").textContent = `Server online · ${Math.round(performance.now() - t0)} ms`;
    } catch {
      pill.classList.add("off");
      pill.querySelector("span").textContent = "Server offline";
    }
  })();

  /* 2. Cursor spotlight on cards + subtle 3D tilt on feature cards */
  if (FINE && !RM) {
    let raf = 0;
    document.addEventListener("pointermove", e => {
      const t = e.target.closest && e.target.closest(".card,.feat div,.sx");
      if (!t || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = t.getBoundingClientRect();
        t.style.setProperty("--cx", e.clientX - r.left + "px");
        t.style.setProperty("--cy", e.clientY - r.top + "px");
      });
    }, { passive: true });

    document.querySelectorAll(".feat div").forEach(c => {
      c.addEventListener("pointermove", e => {
        const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        c.style.transform = `perspective(700px) rotateY(${x * 9}deg) rotateX(${-y * 9}deg) translateY(-4px)`;
      });
      c.addEventListener("pointerleave", () => (c.style.transform = ""));
    });
  }

  /* 3. Tech marquee */
  const feat = document.querySelector(".feat");
  if (feat && !document.querySelector(".mq")) {
    const techs = [["JavaScript", "#f59e0b"], ["TypeScript", "#3b82f6"], ["Python", "#10b981"], ["Go", "#06b6d4"], ["Rust", "#ec4899"], ["Java", "#ef4444"], ["C++", "#6366f1"], ["C#", "#8b5cf6"], ["PHP", "#818cf8"], ["Ruby", "#f43f5e"], ["Swift", "#f97316"], ["Kotlin", "#a855f7"]];
    const row = techs.map(([n, c]) => `<span style="--c:${c}"><i></i>${n}</span>`).join("");
    const mq = document.createElement("div");
    mq.className = "mq";
    mq.setAttribute("aria-hidden", "true");
    mq.innerHTML = `<div class="mq-t">Works with public repositories in any language</div><div class="mq-w"><div class="mq-r">${row}${row}</div></div>`;
    feat.parentNode.insertBefore(mq, feat);
  }

  /* 4. Floating code glyphs in the background */
  const fx = document.querySelector(".bg-fx");
  if (fx && !RM) {
    const g = ["{ }", "</>", "=>", "( )", "[ ]", "&&", "0x", "//", "fn", "#!", "::", "++"];
    for (let i = 0; i < 16; i++) {
      const s = document.createElement("span");
      s.className = "glyph" + (i % 3 === 1 ? " c2" : i % 3 === 2 ? " c3" : "");
      s.textContent = g[i % g.length];
      s.style.cssText = `left:${(i * 6.4 + Math.random() * 4) % 98}%;--s:${14 + Math.random() * 16}px;--d:${22 + Math.random() * 20}s;--dl:${-Math.random() * 30}s;--o:${.08 + Math.random() * .1}`;
      fx.appendChild(s);
    }
  }

  /* 5. Count-up animation for numbers in the Overview cards */
  const countUp = el => {
    const raw = el.textContent.trim();
    if (!/^[\d,]+$/.test(raw)) return;
    const target = parseInt(raw.replace(/,/g, ""), 10);
    if (!target || RM) return;
    const t0 = performance.now(), D = 900;
    const step = t => {
      const p = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * e).toLocaleString();
      if (p < 1) requestAnimationFrame(step);
    };
    el.textContent = "0";
    requestAnimationFrame(step);
  };
  const panes = $("panes");
  if (panes) new MutationObserver(() => panes.querySelectorAll(".sx b").forEach(countUp)).observe(panes, { childList: true });

  /* 6. Helpful tips while the analysis is loading */
  const loading = $("loading");
  if (loading) {
    const tips = [
      "A project's README is usually the best place to start reading.",
      "Look for package.json or requirements.txt to see which libraries a project uses.",
      "Folders like src, lib or app usually hold the main source code.",
      "Tests show how the code is meant to be used.",
      "You can switch the explanation to Hindi or Hinglish at any time.",
      "Click any block in the architecture map to see its files and connections."
    ];
    let timer = 0, i = 0, box = null;
    const show = () => { box.innerHTML = `<b>Tip</b><span>${tips[i++ % tips.length]}</span>`; };
    new MutationObserver(() => {
      clearInterval(timer);
      if (loading.hidden) return;
      const card = loading.querySelector(".ld");
      if (!card) return;
      box = card.querySelector(".tip") || card.appendChild(Object.assign(document.createElement("div"), { className: "tip" }));
      i = Math.floor(Math.random() * tips.length);
      show();
      timer = setInterval(show, 4500);
    }).observe(loading, { attributes: true, attributeFilter: ["hidden"] });
  }

  /* 7. Back-to-top button */
  const top = document.createElement("button");
  top.className = "to-top";
  top.type = "button";
  top.setAttribute("aria-label", "Back to top");
  top.textContent = "↑";
  top.onclick = () => scrollTo({ top: 0, behavior: RM ? "auto" : "smooth" });
  document.body.appendChild(top);
  addEventListener("scroll", () => top.classList.toggle("show", scrollY > 520), { passive: true });

  /* 8. Keyboard shortcut: press "/" to jump to the link box */
  const url = $("url");
  const hint = document.querySelector(".kbd-hint");
  if (hint) hint.textContent = "Press / to focus · Enter to analyze";
  addEventListener("keydown", e => {
    const tag = (e.target.tagName || "").toLowerCase();
    if (e.key === "/" && tag !== "input" && tag !== "textarea" && tag !== "select" && url && !$("home").hidden) {
      e.preventDefault();
      url.focus();
      url.select();
    }
    if (e.key === "Escape" && document.activeElement === url) url.blur();
  });

  /* 9. Premium footer */
  const footer = document.querySelector("footer");
  if (footer) {
    footer.classList.add("pro");
    footer.innerHTML = `<div class="wrap">
      <div class="ft-brand"><span class="mk">◈</span>RepoSage AI</div>
      <p>Turn any public GitHub repository into a clear, interactive guide with architecture maps, file explanations and an AI assistant.</p>
      <div class="ft-badges"><span>GitHub API</span><span>Google Gemini</span><span>Node.js</span><span>Express</span></div>
      <div class="ft-word" aria-hidden="true">RepoSage</div>
      <small>© ${new Date().getFullYear()} RepoSage AI · Built for developers who want to learn faster</small>
    </div>`;
  }
})();


/* ======================= STORY GUIDE (placed right below Run it) ======================= */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const L = a => Array.isArray(a) ? a : [];
  const Q5 = [["what", "🧩", "What is it?"], ["why", "🎯", "Why was it built?"], ["who", "👥", "Who is it for?"], ["how", "⚙️", "How does it work?"], ["where", "🧭", "Where do I start?"]];
  const skeleton = () => `<div class="card"><span class="k">Your story guide</span><div class="gd-bar w60"></div><div class="gd-bar"></div><div class="gd-bar w80"></div><div class="gd-bar"></div></div><div class="card"><div class="gd-bar w80"></div><div class="gd-bar"></div><div class="gd-bar w60"></div></div><p class="mut" style="text-align:center"><span class="sp"></span>Writing your personal story guide… (about 20–40 seconds)</p>`;
  const errHTML = m => `<div class="card"><span class="k">Story guide</span><p style="color:#e11d48;margin-bottom:12px">${esc(m)}</p><button type="button" class="btn sm p gd-retry">Try again</button></div>`;
  const mkChip = files => { const fs = new Set(files || []); return p => fs.has(p) ? `<button type="button" class="fp" data-open="${esc(p)}">${esc(p)}</button>` : `<span class="fp" style="cursor:default">${esc(p)}</span>`; };
  const norm = g => {
    const quiz = L(g.quiz).filter(q => q && q.q && L(q.options).length >= 2).slice(0, 8).map(q => {
      const opts = q.options.map(String);
      let a = q.answer;
      if (typeof a === "string" && /^[A-Za-z]$/.test(a.trim())) a = a.trim().toUpperCase().charCodeAt(0) - 65;
      a = Number(a);
      if (!Number.isInteger(a) || a < 0 || a >= opts.length) a = 0;
      return { q: q.q, options: opts, answer: a, explain: q.explain || "" };
    });
    return { steps: L(g.journey?.steps), quiz, ro: L(g.readingOrder), cf: L(g.confusions), cs: L(g.cheatSheet), cc: L(g.concepts), pre: L(g.prerequisites) };
  };
  const stepHTML = (s, i, n, chip) => `<div class="gd-sn">Step ${i + 1} of ${n}</div><h3>${esc(s.title)}</h3><p>${esc(s.what)}</p>${s.where ? `<div class="gd-wh"><b>Where it happens</b>${chip(String(s.where))}</div>` : ""}${s.example ? `<div class="gd-ex"><b>A tiny example</b><code>${esc(s.example)}</code></div>` : ""}`;
  const build = (g, files, saved) => {
    const chip = mkChip(files), n = norm(g), q5 = g.fiveQuestions || {};
    return `
    <div class="card hl"><span class="k">Your story guide</span><p class="lead">${esc(g.hook)}</p><div class="gd-meta"><span>⏱ ${esc(g.readTime || "10 min read")}</span><span>🌱 No experience needed</span><span>🎮 Includes a mini quiz</span></div></div>
    <div class="card"><span class="k">The story</span><p class="gd-story">${esc(g.story)}</p></div>
    <div class="card"><span class="k">The five big questions</span><div class="gd-q5">${Q5.map(([k, e, t], i) => q5[k] ? `<div class="gd-tile t${i}"><span>${e}</span><h4>${t}</h4><p>${esc(q5[k])}</p></div>` : "").join("")}</div></div>
    ${n.pre.length ? `<div class="card"><span class="k">Good to know first (don't worry, it's short)</span><div class="gd-pre">${n.pre.map(p => `<div><b>${esc(p.topic)}</b><p>${esc(p.why)}</p></div>`).join("")}</div></div>` : ""}
    ${n.steps.length ? `<div class="card"><span class="k">A journey, step by step</span><p class="mut">${esc(g.journey?.scenario)}</p><div class="gd-dots">${n.steps.map((_, i) => `<button type="button" class="gd-dot${i ? "" : " on"}" data-i="${i}" aria-label="Go to step ${i + 1}">${i + 1}</button>`).join("")}</div><div class="gd-step">${stepHTML(n.steps[0], 0, n.steps.length, chip)}</div><div class="gd-nav"><button type="button" class="btn sm gd-prev" disabled>← Back</button><button type="button" class="btn sm p gd-next">Next →</button></div></div>` : ""}
    ${n.cc.length ? `<div class="card"><span class="k">Ideas you'll meet (explained from zero)</span><div class="gd-cc">${n.cc.map((c, i) => `<details class="gd-c"${i === 0 ? " open" : ""}><summary><span class="gd-e">${esc(c.emoji || "💡")}</span><div><h4>${esc(c.name)}</h4><p>${esc(c.simple)}</p></div></summary><div class="gd-cb"><div><b>🪄 Think of it like…</b><p>${esc(c.analogy)}</p></div><div><b>📍 In this project</b><p>${esc(c.inProject)}</p></div><div><b>⭐ Why it matters</b><p>${esc(c.whyItMatters)}</p></div></div></details>`).join("")}</div></div>` : ""}
    ${n.ro.length ? `<div class="card"><span class="k">Your reading path (follow this order)</span>${n.ro.map((r, i) => `<label class="gd-ro"><input type="checkbox" data-i="${i}"${saved && saved[i] ? " checked" : ""}><div><span class="gd-rn">${i + 1}</span>${chip(String(r.path))}<p><b>Why now:</b> ${esc(r.why)}</p>${r.lookFor ? `<p class="mut"><b>Look for:</b> ${esc(r.lookFor)}</p>` : ""}</div></label>`).join("")}</div>` : ""}
    ${n.cf.length ? `<div class="card"><span class="k">"Wait, what?" — common confusions</span><div class="gd-cc">${n.cf.map(c => `<details class="gd-f"><summary>${esc(c.question)}</summary><p>${esc(c.answer)}</p></details>`).join("")}</div></div>` : ""}
    ${n.cs.length ? `<div class="card"><span class="k">Cheat sheet (tap to copy)</span><div class="gd-cs">${n.cs.map(c => `<button type="button" class="gd-copy" data-c="${esc(c.value)}"><b>${esc(c.label)}</b><code>${esc(c.value)}</code>${c.note ? `<small>${esc(c.note)}</small>` : ""}</button>`).join("")}</div></div>` : ""}
    ${n.quiz.length ? `<div class="card"><span class="k">Mini quiz: did it click?</span><p class="gd-score">0 / ${n.quiz.length} correct</p>${n.quiz.map((q, qi) => `<div class="gd-qq" data-q="${qi}"><h4>${qi + 1}. ${esc(q.q)}</h4><div class="gd-opts">${q.options.map((o, oi) => `<button type="button" class="gd-opt" data-o="${oi}">${esc(o)}</button>`).join("")}</div><p class="gd-exp" hidden></p></div>`).join("")}<div class="gd-final" hidden></div></div>` : ""}`;
  };

  const wire = (pane, g, files, key) => {
    const n = norm(g), chip = mkChip(files);
    let cur = 0, correct = 0, answered = 0;
    const go = i => {
      cur = Math.max(0, Math.min(n.steps.length - 1, i));
      const box = pane.querySelector(".gd-step");
      if (!box) return;
      box.innerHTML = stepHTML(n.steps[cur], cur, n.steps.length, chip);
      box.style.animation = "none"; box.offsetWidth; box.style.animation = "";
      pane.querySelectorAll(".gd-dot").forEach((d, k) => { d.classList.toggle("on", k === cur); d.classList.toggle("done", k < cur); });
      pane.querySelector(".gd-prev").disabled = cur === 0;
      const nx = pane.querySelector(".gd-next");
      nx.disabled = cur === n.steps.length - 1;
      nx.textContent = cur === n.steps.length - 2 ? "Last step →" : "Next →";
    };
    pane.onclick = async e => {
      const t = e.target;
      const op = t.closest("[data-open]");
      if (op) { if (typeof window.openFile === "function") window.openFile(op.dataset.open); return; }
      const cp = t.closest(".gd-copy");
      if (cp) {
        const el = cp.querySelector("b"), old = el.textContent;
        try { await navigator.clipboard.writeText(cp.dataset.c); el.textContent = "Copied ✓"; } catch { el.textContent = "Select & copy"; }
        setTimeout(() => (el.textContent = old), 1400); return;
      }
      const dot = t.closest(".gd-dot"); if (dot) return go(+dot.dataset.i);
      if (t.closest(".gd-next")) return go(cur + 1);
      if (t.closest(".gd-prev")) return go(cur - 1);
      const o = t.closest(".gd-opt");
      if (o) {
        const box = o.closest(".gd-qq");
        if (!box || box.dataset.done) return;
        box.dataset.done = "1";
        const q = n.quiz[+box.dataset.q], picked = +o.dataset.o;
        box.querySelectorAll(".gd-opt").forEach((b, i) => { b.disabled = true; if (i === q.answer) b.classList.add("ok"); else if (i === picked) b.classList.add("bad"); });
        const ex = box.querySelector(".gd-exp");
        ex.textContent = (picked === q.answer ? "✅ Correct! " : "❌ Not quite. ") + q.explain;
        ex.hidden = false;
        answered++; if (picked === q.answer) correct++;
        pane.querySelector(".gd-score").textContent = `${correct} / ${n.quiz.length} correct`;
        if (answered === n.quiz.length) {
          const r = correct / n.quiz.length, fin = pane.querySelector(".gd-final");
          fin.textContent = r === 1 ? "🏆 Perfect score! You really understand this project." : r >= .6 ? "🎉 Great job! A quick re-read of the weak spots and you're there." : "🌱 Good start! Re-read the story and the journey, then try again.";
          fin.hidden = false;
        }
      }
    };
    pane.onchange = e => {
      if (!e.target.matches(".gd-ro input")) return;
      const all = [...pane.querySelectorAll(".gd-ro input")].map(b => b.checked);
      try { localStorage.setItem(key, JSON.stringify(all)); } catch {}
    };
  };

  const orig = window.render;
  if (typeof orig !== "function") return;
  let token = 0;
  window.render = function (d) {
    orig.apply(this, arguments);
    try { setup(d); } catch (e) { console.error("Story guide setup failed", e); }
  };

  function setup(d) {
    const my = ++token, tabs = $("tabs"), panes = $("panes");
    if (!tabs || !panes) return;
    const first = tabs.querySelector(".tab");
    if (!first) return;
    const runTab = tabs.querySelector('[data-k="run"]') || [...tabs.querySelectorAll(".tab")].find(t => /run\s*it/i.test(t.textContent));
    const storyTab = tabs.querySelector('[data-k="story"]');
    const btn = document.createElement("button");
    btn.className = "tab"; btn.dataset.k = "guide";
    btn.innerHTML = '<span>✦</span>Story guide<em class="gd-new">NEW</em>';
    if (storyTab) storyTab.before(btn);
    else if (runTab) runTab.after(btn);
    else first.after(btn);

    const pane = document.createElement("div");
    pane.className = "pane"; pane.id = "p-guide";
    panes.appendChild(pane);

    const ov = $("p-overview");
    if (ov) {
      ov.insertAdjacentHTML("afterbegin", '<div class="gd-banner"><div><b>New to coding? Start here 👋</b><span>A friendly story, a step-by-step journey, simple examples and a mini quiz.</span></div><button type="button" class="btn p sm">Open story guide →</button></div>');
      ov.querySelector(".gd-banner button").onclick = () => btn.click();
    }

    const dk = `${d.repository.full_name}|${d.meta?.level}|${d.meta?.lang}`;
    if (window.__rsExtras.key !== dk) window.__rsExtras = { key: dk, guide: null, story: null };

    const key = "rs_ro:" + d.repository.full_name;
    const load = async () => {
      pane.innerHTML = skeleton();
      try {
        const r = await fetch("/api/guide", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ repo: d.repository.full_name, level: d.meta?.level, lang: d.meta?.lang }) });
        let j;
        try { j = await r.json(); } catch { throw new Error("Story guide is not available yet. Please add the /api/guide block to server.js and restart the server."); }
        if (!r.ok) throw new Error(j.error || "Could not build the story guide.");
        if (my !== token) return;
        window.__rsExtras.guide = j;
        let saved = [];
        try { saved = JSON.parse(localStorage.getItem(key)) || []; } catch {}
        pane.innerHTML = build(j, d.files, saved);
        wire(pane, j, d.files, key);
      } catch (e) {
        if (my !== token) return;
        pane.innerHTML = errHTML(e instanceof TypeError ? "Server not reachable." : e.message);
        pane.querySelector(".gd-retry").onclick = load;
      }
    };
    load();
  }
})();

/* ===== Analogy & Quiz tab (placed right below Story guide / Run it) ===== */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const L = a => (Array.isArray(a) ? a : []);
  const panes = $("panes"), tabs = $("tabs");
  if (!panes || !tabs) return;

  const getD = () => { try { return D; } catch { return null; } };
  let cache = { d: null, data: null, busy: false };

  const inject = () => {
    if ($("p-story") || !panes.querySelector(".pane")) return;
    const tb = document.createElement("button");
    tb.className = "tab";
    tb.dataset.k = "story";
    tb.innerHTML = "<span>✧</span>Analogy &amp; Quiz";
    const guideTab = tabs.querySelector('[data-k="guide"]');
    const runTab = tabs.querySelector('[data-k="run"]') || [...tabs.querySelectorAll(".tab")].find(t => /run\s*it/i.test(t.textContent));
    const ask = tabs.querySelector('[data-k="ask"]');
    if (guideTab) guideTab.after(tb);
    else if (runTab) runTab.after(tb);
    else if (ask) tabs.insertBefore(tb, ask);
    else tabs.appendChild(tb);

    const p = document.createElement("div");
    p.className = "pane";
    p.id = "p-story";
    p.innerHTML = `<div class="card sty-intro" id="stIntro"><span class="k">Learn it like a story</span>
      <h3>Understand this project the fun way</h3>
      <p class="mut">Gemini will write a real-life comparison, a step-by-step story, what to learn first, where to change things, common mistakes and a 5-question quiz.</p>
      <button class="btn p" id="stGo" type="button">✦ Create my story guide</button></div><div id="stOut"></div>`;
    panes.appendChild(p);
    $("stGo").onclick = load;
    tb.addEventListener("click", () => { const d = getD(); if (d && !(cache.d === d && cache.data) && !cache.busy) load(); });
  };
  new MutationObserver(inject).observe(panes, { childList: true });

  async function load() {
    const d = getD();
    if (!d || cache.busy) return;
    const out = $("stOut"), intro = $("stIntro");
    if (cache.d === d && cache.data) return;
    cache.busy = true;
    if ($("stGo")) $("stGo").disabled = true;
    out.innerHTML = `<div class="card"><p><span class="sp"></span>Gemini is writing your story guide… this takes about 15–30 seconds.</p></div>`;
    try {
      const r = await fetch("/api/story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo: d.repository.full_name, level: d.meta?.level || "beginner", lang: d.meta?.lang || "en" })
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Something went wrong.");
      if (getD() !== d) return;
      cache = { d, data: j, busy: false };
      const dk = `${d.repository.full_name}|${d.meta?.level}|${d.meta?.lang}`;
      if (window.__rsExtras.key === dk) window.__rsExtras.story = j;
      if (intro) intro.hidden = true;
      draw(j, d);
    } catch (e) {
      out.innerHTML = `<div class="card"><p class="st-err">${esc(e instanceof TypeError ? "Server not reachable." : e.message)}</p><button class="btn" id="stRetry" type="button" style="margin-top:10px">Try again</button></div>`;
      $("stRetry").onclick = load;
    } finally {
      cache.busy = false;
      if ($("stGo")) $("stGo").disabled = false;
    }
  }

  const fileChip = (p, d) => L(d.files).includes(p)
    ? `<button type="button" class="fp" data-open="${esc(p)}">${esc(p)}</button>`
    : `<span class="fp" style="cursor:default">${esc(p)}</span>`;
  const head = (icon, t, sub) => `<div class="sty-h"><i>${icon}</i>${t}</div>${sub ? `<p class="sty-sub">${sub}</p>` : ""}`;

  function quizHTML(items) {
    return items.map((q, i) => `<div class="qz" data-i="${i}"><div class="qz-q"><b>${i + 1}</b><span>${esc(q.q)}</span></div>
      <div class="qz-o">${q.options.map((o, k) => `<button type="button" class="qz-b" data-k="${k}">${esc(o)}</button>`).join("")}</div>
      <div class="qz-w" hidden>${esc(q.why)}</div></div>`).join("") + `<div class="qz-s" id="qzS" hidden></div>`;
  }

  function draw(j, d) {
    const map = L(j.analogyMap), story = L(j.story), pre = L(j.prerequisites), order = L(j.readingOrder), chg = L(j.changeGuide), gt = L(j.gotchas), quiz = L(j.quiz);
    let html = "";
    if (map.length) html += `<div class="card">${head("🧩", esc(j.analogyTitle || "Think of it like this"), "Every part of this project matches something from everyday life.")}
      ${map.map(m => `<div class="mp"><div class="ic">${esc(m.icon || "•")}</div><div><div class="mp-t"><span>${esc(m.real)}</span><span class="ar">→</span><span class="pj">${esc(m.project)}</span></div><p>${esc(m.why)}</p></div></div>`).join("")}</div>`;
    if (story.length) html += `<div class="card">${head("📖", "The story of one real action", "Follow what the project does, one chapter at a time.")}
      ${story.map((s, i) => `<div class="chap" data-n="${i + 1}"><h4>${esc(s.title)}</h4><p>${esc(s.text)}</p>${L(s.files).map(f => fileChip(f, d)).join("")}</div>`).join("")}</div>`;
    if (pre.length) html += `<div class="card">${head("🎒", "Before you start", "Helpful things to know. You do not need to be perfect at any of them.")}
      <div class="pre-g">${pre.map(x => `<div class="pre"><b>${esc(x.skill)}<small>${esc(x.level || "Helpful")}</small></b><p>${esc(x.why)}</p></div>`).join("")}</div></div>`;
    if (order.length) html += `<div class="card">${head("🧭", "Read the code in this order", "Click a file to see Gemini explain it.")}
      ${order.map((o, i) => `<div class="rd"><span class="n">${i + 1}</span><div style="min-width:0">${fileChip(o.path, d)}<p>${esc(o.why)}</p></div><span class="mn">~${esc(o.minutes || 5)} min</span></div>`).join("")}</div>`;
    if (chg.length) html += `<div class="card">${head("🛠", "Want to change something? Start here")}
      ${chg.map(c => `<div class="cg"><b>${esc(c.goal)}</b>${fileChip(c.file, d)}<p>${esc(c.how)}</p></div>`).join("")}</div>`;
    if (gt.length) html += `<div class="card">${head("⚠️", "Common beginner traps")}<div class="gt">${gt.map(g => `<div><b>${esc(g.mistake)}</b><p>✅ ${esc(g.fix)}</p></div>`).join("")}</div></div>`;
    if (quiz.length) html += `<div class="card" id="qzCard">${head("🎯", "Quick quiz", "5 questions. Tap an answer to see if you got it right.")}<div id="qzBody">${quizHTML(quiz)}</div></div>`;
    $("stOut").innerHTML = html || `<div class="card"><p class="mut">Nothing could be generated. Please try again.</p></div>`;
  }

  panes.addEventListener("click", e => {
    const st = e.target.closest("#p-story");
    if (!st) return;
    const op = e.target.closest("[data-open]");
    if (op && typeof openFile === "function") { openFile(op.dataset.open); return; }

    const b = e.target.closest(".qz-b");
    if (b) {
      const qEl = b.closest(".qz"), data = cache.data, q = L(data?.quiz)[+qEl.dataset.i];
      if (!q || qEl.dataset.done) return;
      qEl.dataset.done = "1";
      const pick = +b.dataset.k;
      qEl.querySelectorAll(".qz-b").forEach(x => {
        x.disabled = true;
        if (+x.dataset.k === q.answer) x.classList.add("ok");
      });
      if (pick !== q.answer) b.classList.add("bad"); else qEl.dataset.right = "1";
      const w = qEl.querySelector(".qz-w");
      if (w) w.hidden = false;

      const all = [...st.querySelectorAll(".qz")];
      if (all.every(x => x.dataset.done)) {
        const right = all.filter(x => x.dataset.right).length, n = all.length;
        const msg = right === n ? "🎉 Perfect score! You really understand this project."
          : right >= n * .6 ? "👏 Great job! You understand the main ideas."
          : "💪 Good start! Re-read the story above and try again.";
        const s = $("qzS");
        s.hidden = false;
        s.innerHTML = `${msg}<div style="font-size:30px;margin-top:6px">${right} / ${n}</div><button class="btn p" type="button" id="qzAgain">Try the quiz again</button>`;
        $("qzAgain").onclick = () => { $("qzBody").innerHTML = quizHTML(L(cache.data.quiz)); };
        s.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }
  });
})();


/* ===== DECORATIVE FULL PDF REPORT (New Page Per Topic, No Appendix) + CELEBRATION ===== */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const L = a => (Array.isArray(a) ? a : []);
  const getD = () => { try { return D; } catch { return null; } };
  const getHist = () => { try { return Array.isArray(hist) ? hist : []; } catch { return []; } };
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const LV = { beginner: "Beginner", intermediate: "Intermediate", expert: "Expert" };
  const LG = { en: "English", hi: "Hindi", hinglish: "Hinglish" };
  const fmt = n => Number(n || 0).toLocaleString();
  const COL = ["#6366f1", "#06b6d4", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6"];
  const keyOf = d => `${d.repository.full_name}|${d.meta?.level}|${d.meta?.lang}`;
  let prevTheme = null;

  const para = t => String(t ?? "").split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join("");
  const tags = a => L(a).map(f => `<span class="pr-t">${esc(f)}</span>`).join("");
  const ansIdx = q => {
    let a = q.answer;
    if (typeof a === "string" && /^[A-Za-z]$/.test(a.trim())) a = a.trim().toUpperCase().charCodeAt(0) - 65;
    a = Number(a);
    return Number.isInteger(a) && a >= 0 && a < L(q.options).length ? a : 0;
  };
  const quizHTML = items => L(items).filter(q => q && q.q && L(q.options).length >= 2).map((q, i) => {
    const a = ansIdx(q);
    return `<div class="pr-i pr-q"><b>${i + 1}. ${esc(q.q)}</b><ol type="A">${q.options.map((o, k) => `<li class="${k === a ? "ok" : ""}">${esc(o)}${k === a ? " ✓" : ""}</li>`).join("")}</ol><p class="pr-ans"><b>Answer (${String.fromCharCode(65 + a)}):</b> ${esc(q.explain || q.why || "")}</p></div>`;
  }).join("");

  function report(d, x) {
    x = x || {};
    const r = d.repository, a = d.analysis || {}, g = x.guide, s = x.story;
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem("rs:" + r.full_name)) || []; } catch {}
    const secs = [];
    const add = (icon, title, body) => { if (body && String(body).replace(/<[^>]*>/g, "").trim()) secs.push([icon, title, body]); };

    const tot = Object.values(d.languages || {}).reduce((p, c) => p + c, 0);
    const lg = tot ? Object.entries(d.languages).sort((p, c) => c[1] - p[1]).slice(0, 6) : [];
    const upd = r.updated_at ? new Date(r.updated_at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—";
    add("◎", "Overview", `
      ${a.eli5 ? `<div class="pr-call"><small>IN SIMPLE WORDS</small>${esc(a.eli5)}</div>` : ""}
      <div class="pr-stats">${[["★ Stars", fmt(r.stargazers_count)], ["⑂ Forks", fmt(r.forks_count)], ["◎ Open issues", fmt(r.open_issues_count)], ["⚖ License", r.license || "—"], ["🕒 Last push", upd], ["✦ Difficulty", a.difficulty || "—"]].map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join("")}</div>
      ${a.whatItDoes ? `<div class="pr-two"><div><h3>What it does</h3>${para(a.whatItDoes)}</div><div><h3>Why it exists &amp; who uses it</h3>${para(a.purpose)}</div></div>` : ""}
      ${a.analogy ? `<div class="pr-call alt"><small>REAL-WORLD ANALOGY</small>${esc(a.analogy)}</div>` : ""}
      ${lg.length ? `<h3>Languages</h3><div class="pr-lb">${lg.map(([n, v], i) => `<i style="width:${v / tot * 100}%;background:${COL[i]}"></i>`).join("")}</div><p class="pr-lg">${lg.map(([n, v], i) => `<span><u style="background:${COL[i]}"></u>${esc(n)} ${(v / tot * 100).toFixed(1)}%</span>`).join("")}</p>` : ""}
      ${a.insights ? `<div class="pr-two"><div class="pr-box ok"><h3>✓ Strengths</h3><ul>${L(a.insights.strengths).map(t => `<li>${esc(t)}</li>`).join("")}</ul></div><div class="pr-box warn"><h3>↗ Could be improved</h3><ul>${L(a.insights.improvements).map(t => `<li>${esc(t)}</li>`).join("")}</ul></div></div>` : ""}`);

    let diagram = "";
    const svgEl = $("archSvg");
    if (svgEl && svgEl.cloneNode) {
      const c = svgEl.cloneNode(true);
      c.removeAttribute("id"); c.removeAttribute("width");
      c.setAttribute("style", "width:100%;height:auto");
      c.querySelectorAll(".active,.dim").forEach(e => e.classList.remove("active", "dim"));
      diagram = c.outerHTML.replace(/id="ar"/g, 'id="ar-pr"').replace(/url\(#ar\)/g, "url(#ar-pr)");
    }
    const nodes = L(a.diagram?.nodes);
    add("⌘", "Architecture & Map", `
      ${a.architecture?.overview ? para(a.architecture.overview) : ""}
      ${diagram ? `<div class="pr-dg">${diagram}</div>` : ""}
      ${L(a.folderMap).length ? `<h3>Project folder map</h3><div class="pr-grid2">${a.folderMap.map(f => `<div class="pr-i"><b>📁 ${esc(f.folder)}</b><p>${esc(f.purpose)}</p>${tags(f.keyFiles)}</div>`).join("")}</div>` : ""}
      ${nodes.length ? `<h3>The blocks in the map</h3><div class="pr-grid2">${nodes.map(n => `<div class="pr-i"><b>${esc(n.label || n.id)}</b> <span class="pr-cat">${esc(n.kind || "")}</span><p>${esc(n.description || "")}</p>${tags(n.files)}</div>`).join("")}</div>` : ""}
      ${L(a.architecture?.parts).length ? `<h3>Main parts</h3>${a.architecture.parts.map(p => `<div class="pr-i"><b>${esc(p.name)}</b><p>${esc(p.role)}</p>${tags(p.files)}</div>`).join("")}` : ""}
      ${L(a.architecture?.flow).length ? `<h3>Step-by-step: what happens when it runs</h3><ol class="pr-flow">${a.architecture.flow.map(t => `<li>${esc(t)}</li>`).join("")}</ol>` : ""}`);

    add("❖", "Tech Stack", `<div class="pr-grid2">${L(a.techStack).map(t => `<div class="pr-i"><b>${esc(t.name)}</b> <span class="pr-cat">${esc(t.category || "")}</span><p>${esc(t.why)}</p></div>`).join("")}</div>`);
    add("▤", "Key Files Explained", L(a.keyFiles).map(f => `<div class="pr-i"><span class="pr-t big">${esc(f.path)}</span> <span class="pr-cat">${esc(f.role || "")}</span><p>${esc(f.explain)}</p></div>`).join(""));
    add("▶", "How to Run It", L(a.howToRun).map((t, i) => `<div class="pr-i"><div class="pr-step-h"><span>${i + 1}</span><b>${esc(t.title)}</b></div><p>${esc(t.detail)}</p>${t.command ? `<pre class="pr-c">${esc(t.command)}</pre>` : ""}</div>`).join(""));

    if (g) {
      const q5 = g.fiveQuestions || {};
      const Q = [["what", "🧩 What is it?"], ["why", "🎯 Why was it built?"], ["who", "👥 Who is it for?"], ["how", "⚙️ How does it work?"], ["where", "🧭 Where do I start?"]];
      add("✦", "Story Guide", `
        ${g.hook ? `<div class="pr-call">${esc(g.hook)}</div>` : ""}
        ${g.readTime ? `<p class="pr-mut">⏱ ${esc(g.readTime)} · Beginner Friendly</p>` : ""}
        ${g.story ? `<h3>The story</h3>${para(g.story)}` : ""}
        ${Q.some(([k]) => q5[k]) ? `<h3>The five big questions</h3><div class="pr-grid2">${Q.filter(([k]) => q5[k]).map(([k, t]) => `<div class="pr-i"><b>${t}</b><p>${esc(q5[k])}</p></div>`).join("")}</div>` : ""}
        ${L(g.prerequisites).length ? `<h3>Good to know first</h3><div class="pr-grid2">${g.prerequisites.map(p => `<div class="pr-i"><b>${esc(p.topic)}</b><p>${esc(p.why)}</p></div>`).join("")}</div>` : ""}
        ${L(g.journey?.steps).length ? `<h3>A journey, step by step</h3>${g.journey.scenario ? `<p class="pr-mut">${esc(g.journey.scenario)}</p>` : ""}${g.journey.steps.map((t, i) => `<div class="pr-i"><div class="pr-step-h"><span>${i + 1}</span><b>${esc(t.title)}</b></div><p>${esc(t.what)}</p>${t.where ? `<p><span class="pr-mut">Where:</span> <span class="pr-t">${esc(t.where)}</span></p>` : ""}${t.example ? `<pre class="pr-c">${esc(t.example)}</pre>` : ""}</div>`).join("")}` : ""}
        ${L(g.concepts).length ? `<h3>Ideas you will meet</h3>${g.concepts.map(c => `<div class="pr-i"><b>${esc(c.emoji || "💡")} ${esc(c.name)}</b><p>${esc(c.simple)}</p><p><b>Think of it like:</b> ${esc(c.analogy)}</p><p><b>In this project:</b> ${esc(c.inProject)}</p><p><b>Why it matters:</b> ${esc(c.whyItMatters)}</p></div>`).join("")}` : ""}
        ${L(g.readingOrder).length ? `<h3>Reading path</h3>${g.readingOrder.map((t, i) => `<div class="pr-i"><b>${i + 1}.</b> <span class="pr-t big">${esc(t.path)}</span><p>${esc(t.why)}</p>${t.lookFor ? `<p class="pr-mut">Look for: ${esc(t.lookFor)}</p>` : ""}</div>`).join("")}` : ""}
        ${L(g.confusions).length ? `<h3>Common confusions</h3>${g.confusions.map(c => `<div class="pr-i"><b>${esc(c.question)}</b><p>${esc(c.answer)}</p></div>`).join("")}` : ""}
        ${L(g.cheatSheet).length ? `<h3>Cheat sheet</h3><table class="pr-tb">${g.cheatSheet.map(c => `<tr><td><b>${esc(c.label)}</b></td><td><code>${esc(c.value)}</code></td><td>${esc(c.note || "")}</td></tr>`).join("")}</table>` : ""}
        ${L(g.quiz).length ? `<h3>Mini quiz (with answers)</h3>${quizHTML(g.quiz)}` : ""}`);
    }

    if (s) {
      add("✧", "Analogy & Quiz", `
        ${L(s.analogyMap).length ? `<h3>${esc(s.analogyTitle || "Think of it like this")}</h3><table class="pr-tb">${s.analogyMap.map(m => `<tr><td>${esc(m.icon || "")} <b>${esc(m.real)}</b></td><td>→ ${esc(m.project)}</td><td>${esc(m.why)}</td></tr>`).join("")}</table>` : ""}
        ${L(s.story).length ? `<h3>The story of one real action</h3>${s.story.map((c, i) => `<div class="pr-i"><b>${i + 1}. ${esc(c.title)}</b><p>${esc(c.text)}</p>${tags(c.files)}</div>`).join("")}` : ""}
        ${L(s.prerequisites).length ? `<h3>Before you start</h3><div class="pr-grid2">${s.prerequisites.map(p => `<div class="pr-i"><b>${esc(p.skill)}</b> <span class="pr-cat">${esc(p.level || "")}</span><p>${esc(p.why)}</p></div>`).join("")}</div>` : ""}
        ${L(s.readingOrder).length ? `<h3>Read the code in this order</h3>${s.readingOrder.map((t, i) => `<div class="pr-i"><b>${i + 1}.</b> <span class="pr-t big">${esc(t.path)}</span> <span class="pr-mut">~${esc(t.minutes || 5)} min</span><p>${esc(t.why)}</p></div>`).join("")}` : ""}
        ${L(s.changeGuide).length ? `<h3>Want to change something? Start here</h3>${s.changeGuide.map(c => `<div class="pr-i"><b>${esc(c.goal)}</b><p><span class="pr-t">${esc(c.file)}</span></p><p>${esc(c.how)}</p></div>`).join("")}` : ""}
        ${L(s.gotchas).length ? `<h3>Common beginner traps</h3>${s.gotchas.map(c => `<div class="pr-i"><b>${esc(c.mistake)}</b><p>✅ ${esc(c.fix)}</p></div>`).join("")}` : ""}
        ${L(s.quiz).length ? `<h3>Quick quiz (with answers)</h3>${quizHTML(s.quiz)}` : ""}`);
    }

    add("✦", "Learning Path & Practice", `
      ${L(a.roadmap).length ? `<h3>Your learning path</h3>${a.roadmap.map((t, i) => `<div class="pr-i"><b>${saved[i] ? "☑" : "☐"} ${esc(t.title)}</b><p>${esc(t.detail)}</p></div>`).join("")}` : ""}
      ${L(a.tryThis).length ? `<h3>Try it yourself</h3>${a.tryThis.map((t, i) => `<div class="pr-i"><b>${i + 1}. ${esc(t.title)}</b><p>${esc(t.detail)}</p></div>`).join("")}` : ""}
      ${L(d.issues).length ? `<h3>Good first issues to contribute</h3><ul>${d.issues.map(i => `<li>#${esc(i.number)} ${esc(i.title)} <span class="pr-mut">${esc(i.url)}</span></li>`).join("")}</ul>` : ""}`);
    add("📖", "Glossary", L(a.glossary).length ? `<dl class="pr-dl">${a.glossary.map(t => `<dt>${esc(t.term)}</dt><dd>${esc(t.meaning)}</dd>`).join("")}</dl>` : "");

    const h = getHist();
    add("✉", "Ask AI — Your Questions", h.length ? h.map(m => `<div class="pr-i"><b>Q: ${esc(m.q)}</b><p>${esc(m.a)}</p></div>`).join("") : "");

    const num = i => String(i + 1).padStart(2, "0");
    return `
      <div class="pr-cover">
        <div class="pr-bar"></div>
        <div class="pr-brand"><span>◈</span><b>RepoSage AI</b><small>REPOSITORY GUIDE</small></div>
        <h1>${esc(r.full_name)}</h1>
        <p class="pr-desc">${esc(r.description || "")}</p>
        ${L(r.topics).length ? `<div class="pr-topics">${r.topics.slice(0, 8).map(t => `<span>#${esc(t)}</span>`).join("")}</div>` : ""}
        <div class="pr-meta">
          <span>🎓 ${esc(LV[d.meta?.level] || "Beginner")}</span>
          <span>🌍 ${esc(LG[d.meta?.lang] || "English")}</span>
          ${r.language ? `<span>💻 ${esc(r.language)}</span>` : ""}
          <span>📅 ${new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}</span>
        </div>
        <p class="pr-link">${esc(r.html_url)}</p>
        <div class="pr-toc-box">
          <h3 class="pr-ctitle">Table of Contents</h3>
          <ol class="pr-toc">${secs.map(([ic, t], i) => `<li><span>${num(i)}</span>${ic} ${esc(t)}</li>`).join("")}</ol>
        </div>
        <p class="pr-gen">Generated by RepoSage AI · Powered by Google Gemini</p>
      </div>
      ${secs.map(([ic, t, b], i) => `<section class="pr-s"><div class="pr-sh"><span>${num(i)}</span><h2>${ic} ${esc(t)}</h2></div>${b}</section>`).join("")}`;
  }

  window.__rsReport = report;

  const host = document.createElement("div");
  host.id = "printReport";
  document.body.appendChild(host);

  function prep() {
    const d = getD();
    if (!d) return;
    if (prevTheme === null) prevTheme = document.documentElement.dataset.theme || "light";
    document.documentElement.dataset.theme = "light";
    const ex = window.__rsExtras && window.__rsExtras.key === keyOf(d) ? window.__rsExtras : {};
    host.innerHTML = report(d, ex);
  }
  addEventListener("beforeprint", prep);
  addEventListener("afterprint", () => {
    if (prevTheme !== null) document.documentElement.dataset.theme = prevTheme;
    prevTheme = null; host.innerHTML = "";
  });

  async function prefetch(d) {
    const k = keyOf(d);
    if (window.__rsExtras.key !== k) window.__rsExtras = { key: k, guide: null, story: null };
    const body = JSON.stringify({ repo: d.repository.full_name, level: d.meta?.level, lang: d.meta?.lang });
    const post = p => fetch(p, { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: AbortSignal.timeout(70000) })
      .then(r => (r.ok ? r.json() : null)).catch(() => null);
    const [guide, story] = await Promise.all([
      window.__rsExtras.guide ? Promise.resolve(window.__rsExtras.guide) : post("/api/guide"),
      window.__rsExtras.story ? Promise.resolve(window.__rsExtras.story) : post("/api/story")
    ]);
    if (guide) window.__rsExtras.guide = guide;
    if (story) window.__rsExtras.story = story;
  }

  const prt = $("prt");
  if (prt) prt.onclick = async () => {
    const d = getD();
    if (!d) return print();
    const old = prt.textContent;
    prt.disabled = true; prt.textContent = "Preparing full report…";
    await prefetch(d);
    prt.disabled = false; prt.textContent = old;
    prep(); print();
  };

  /* ---------- celebration (no certificate) ---------- */
  function confetti() {
    if (RM) return;
    const c = document.createElement("canvas");
    c.className = "cf-canvas";
    document.body.appendChild(c);
    const ctx = c.getContext("2d"), dpr = Math.min(devicePixelRatio || 1, 2);
    const W = innerWidth, H = innerHeight;
    c.width = W * dpr; c.height = H * dpr; ctx.scale(dpr, dpr);
    const pal = ["#4f46e5", "#06b6d4", "#9333ea", "#ec4899", "#f59e0b", "#10b981", "#ffffff"];
    const P = [];
    const mk = (x, y, vx, vy) => P.push({ x, y, vx, vy, w: 6 + Math.random() * 7, h: 4 + Math.random() * 5, a: Math.random() * 6.28, va: (Math.random() - .5) * .35, c: pal[Math.random() * pal.length | 0], r: Math.random() < .3, life: 0 });
    for (let i = 0; i < 70; i++) {
      mk(0, H, 6 + Math.random() * 10, -(12 + Math.random() * 12));
      mk(W, H, -(6 + Math.random() * 10), -(12 + Math.random() * 12));
    }
    let frame = 0;
    (function tick() {
      frame++;
      if (frame < 70 && frame % 2 === 0) for (let i = 0; i < 4; i++) mk(Math.random() * W, -12, (Math.random() - .5) * 3, 2 + Math.random() * 3);
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      for (const p of P) {
        p.vy += .32; p.vx *= .992; p.vy *= .992; p.x += p.vx; p.y += p.vy; p.a += p.va; p.life++;
        if (p.y > H + 20) continue;
        alive++;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
        ctx.globalAlpha = Math.max(0, 1 - p.life / 300);
        ctx.fillStyle = p.c;
        if (p.r) { ctx.beginPath(); ctx.arc(0, 0, p.h / 1.4, 0, 6.28); ctx.fill(); } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (alive && frame < 360) requestAnimationFrame(tick); else c.remove();
    })();
  }

  function closeCel() {
    const el = $("cel");
    if (el) el.remove();
    document.removeEventListener("keydown", onKey);
  }
  const onKey = e => { if (e.key === "Escape") closeCel(); };

  function celebrate(steps) {
    const d = getD();
    if (!d || $("cel")) return;
    const r = d.repository;
    const el = document.createElement("div");
    el.className = "cel"; el.id = "cel";
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "celT");
    el.innerHTML = `<div class="cel-card">
      <div class="cel-badge" aria-hidden="true"><svg viewBox="0 0 100 100"><circle class="cel-ring" cx="50" cy="50" r="44"/><path class="cel-tick" d="M30 52 L45 66 L71 36"/></svg></div>
      <span class="k">Learning path complete</span>
      <h2 id="celT">Congratulations! 🎉</h2>
      <p class="cel-sub">You completed all <b>${steps} steps</b> for <b>${esc(r.name)}</b>. You've built a solid understanding of how this project works!</p>
      <div class="cel-stats"><span>✅ ${steps} / ${steps} steps</span><span>🎓 ${esc(LV[d.meta?.level] || "Beginner")} level</span><span>🌍 ${esc(LG[d.meta?.lang] || "English")}</span></div>
      <p class="cel-quote">“Every expert was once a beginner.”</p>
      <div class="cel-act"><button type="button" class="btn p" id="celQuiz">🎯 Take the Story Quiz</button><button type="button" class="btn" id="celClose">✨ Keep exploring</button></div>
    </div>`;
    document.body.appendChild(el);
    confetti();
    $("celClose").onclick = closeCel;
    el.addEventListener("click", e => { if (e.target === el) closeCel(); });
    document.addEventListener("keydown", onKey);
    $("celQuiz").onclick = () => { closeCel(); const t = document.querySelector('.tab[data-k="guide"]') || document.querySelector('.tab[data-k="story"]'); if (t) t.click(); };
  }

  const panes = $("panes");
  if (panes) panes.addEventListener("change", e => {
    const t = e.target;
    if (!t || !t.matches || !t.matches('#p-learn .rm input[type="checkbox"]') || !t.checked) return;
    const all = [...document.querySelectorAll('#p-learn .rm input[type="checkbox"]')];
    if (all.length && all.every(b => b.checked)) celebrate(all.length);
  });
})();