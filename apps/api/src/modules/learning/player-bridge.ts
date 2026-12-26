/**
 * qademy-site.js: loaded by the course player (after content.js, before js/player.js) when the site serves it.
 * It replaces the package's old browser-side scripts (access-gate.js, learning-record.js, dashboard-return.js):
 *
 *  - Ticks: this course's entries in the player's 'qademy:visited' list are replaced by the pages the server has
 *    recorded as complete, so the contents list shows the same progress on every device.
 *  - Progress bars: the player counts every page it has opened since it loaded, quizzes not passed included, and never
 *    hears of a quiz passed on the server. For an enrolled learner, its ticks and its module and course percentages are
 *    redrawn from the pages that are complete, so they agree with the bar of the /learn page around it.
 *  - Resume: with no #page in the address, the player opens the page the learner was last on.
 *  - Progress: for an enrolled learner, each page opened is reported to POST progress (next to this file).
 *  - Quizzes (FR-LRN-007): for an enrolled learner they are marked on the server (finding F-12). The questions come
 *    without their answers; js/player.js, as the site serves it (player-quiz.ts), calls window.__qademyQuiz when a try
 *    starts (POST quiz/start, so the server counts the time limit) and when it is submitted (POST quiz/submit). The
 *    server marks the answers and records the score; the result, and the right answers and explanations for the answer
 *    review, are what it returns. The best score the player shows ('qademy:best:<page id>') is the server's (S.best),
 *    and a score kept only in the browser is never sent.
 *  - Durations (FR-LRN-004): the contents list shows each page's length, and the total of each lesson and module.
 *  - Assignments (FR-LRN-008): an assignment page is not complete when opened, only once the work handed in passes.
 *  - Labs with checks (FR-LRN-011): not complete when opened, only once the checks pass (qademy-checks.js).
 *  - Videos (FR-LRN-003): a page with a video (S.videos) is not complete when opened. qademy-video.js reports what was
 *    watched and offers Mark as complete, through window.__qademyProgress.
 *  - The /learn page around the player hears about each page and the course progress through postMessage
 *    (same origin only).
 *  - Prev and Next that lead nowhere are marked disabled and leave the Tab order (FR-LRN-013).
 *  - Theme (FR-LRN-013): the player shows the site's theme (the qademy-theme cookie, or the system setting): Midnight
 *    when the site is dark, the default otherwise, and changes at once when the page around it changes theme. Its colour
 *    menu offers the site's System, Light and Dark in place of the package's five themes, and choosing there sets the
 *    site's theme.
 *
 * Kept as a string so it ships with the compiled API without a build step for assets.
 */
export const PLAYER_BRIDGE = String.raw`/* Qademy site bridge for the course player. Served by the API; see apps/api/src/modules/learning/player-bridge.ts */
(() => {
  "use strict";
  const S = window.QADEMY_SITE, Q = window.QADEMY;
  if (!S || !Q) return;
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem("qademy:" + k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem("qademy:" + k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } };

  // Theme (FR-LRN-013): the player shows the site's theme, Light or Dark (its Midnight theme), and its colour menu offers
  // the site's choices, System, Light and Dark, in place of the package's own five themes. A choice there is the site's
  // choice (the qademy-theme cookie), so the page around the player and every other page follow it too.
  const THEME_COOKIE = "qademy-theme";
  let host = null;
  try { host = window.parent !== window && window.parent.document ? window.parent : null; } catch (e) { /* another origin */ }
  // The cookie is read and written through the page around the player: Chrome updates another page's document.cookie
  // a moment after a write, so reading the player's own copy just after the page wrote it (or the other way round)
  // could see the old theme.
  const cookieDoc = () => (host ? host.document : document);
  const siteChoice = () => {
    const c = new RegExp("(?:^|; )" + THEME_COOKIE + "=(light|dark)(?:;|$)").exec(cookieDoc().cookie);
    return c ? c[1] : "system";
  };
  const siteDark = () => siteChoice() === "dark" || (siteChoice() === "system" && !!(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches));
  const playerTheme = () => (siteDark() ? "midnight" : "classic");
  // Before js/player.js reads it: the theme it starts with (one picked earlier from the old menu is replaced).
  write("theme", playerTheme());
  try { localStorage.removeItem("qademy:site-theme"); } catch (e) { /* storage blocked */ }

  const CHOICES = [
    { id: "system", name: "System", note: "Follows your device", sw: ["classic", "midnight"] },
    { id: "light", name: "Light", note: "Qademy light", sw: ["classic"] },
    { id: "dark", name: "Dark", note: "Easy on the eyes", sw: ["midnight"] },
  ];
  const markChoice = () => document.querySelectorAll("#theme-menu .theme-item").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.id === siteChoice())));
  const showTheme = () => {
    const theme = playerTheme();
    write("theme", theme);
    document.documentElement.setAttribute("data-theme", theme);
    const logo = document.querySelector(".brand img");
    if (logo) logo.src = theme === "midnight" ? "img/logo-dark.svg" : "img/logo.svg";
    markChoice();
  };
  const choose = (id) => {
    cookieDoc().cookie = id === "system"
      ? THEME_COOKIE + "=; path=/; max-age=0; SameSite=Lax"
      : THEME_COOKIE + "=" + id + "; path=/; max-age=31536000; SameSite=Lax";
    if (host) {
      // The page around the player applies it and tells its listeners, this player among them (showTheme).
      try { if (host.__qademyTheme) host.__qademyTheme(); host.dispatchEvent(new Event("qademy-theme")); } catch (e) { showTheme(); }
    } else showTheme();
  };
  if (host) host.addEventListener("qademy-theme", showTheme);
  else if (window.matchMedia) matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (siteChoice() === "system") showTheme(); });

  // The menu: rebuilt once js/player.js has made its own (it runs before DOMContentLoaded). Its keyboard handling
  // (arrows, Home, End, Escape, Tab) works on these items too; choosing is handled here, before the player's own click.
  document.addEventListener("DOMContentLoaded", () => {
    const menu = document.getElementById("theme-menu"), button = document.getElementById("theme-btn");
    if (!menu || !button) return;
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    menu.setAttribute("aria-label", "Theme");
    button.setAttribute("aria-label", "Theme");
    button.title = "Theme";
    const swatch = (c) => c.sw.map((t) => '<span data-theme="' + t + '" style="display:flex;flex:1"><i></i><i></i>' + (c.sw.length === 1 ? "<i></i><i></i>" : "") + "</span>").join("");
    menu.innerHTML = '<div class="tm-head">Theme</div>' + CHOICES.map((c) =>
      '<button class="theme-item" role="menuitemradio" aria-checked="false" data-id="' + c.id + '">' +
      '<span class="sw" aria-hidden="true">' + swatch(c) + "</span>" +
      '<span class="nm">' + esc(c.name) + "<small>" + esc(c.note) + '</small></span><span class="ck" aria-hidden="true">&#10003;</span>' +
      "</button>").join("");
    markChoice();
    menu.addEventListener("click", (e) => {
      const item = e.target.closest(".theme-item");
      if (!item) return;
      e.stopPropagation();
      choose(item.dataset.id);
      menu.classList.add("hidden");
      button.classList.remove("active");
      button.setAttribute("aria-expanded", "false");
      button.focus();
    }, true);
    // Opening the menu puts focus on the current choice.
    button.addEventListener("click", () => {
      if (menu.classList.contains("hidden")) return;
      const on = menu.querySelector('.theme-item[aria-checked="true"]');
      if (on) on.focus();
    });
  });

  // Prev and Next on the first and last page (FR-LRN-013): the player only dims them (class "off"), so mark them
  // disabled for screen readers and take them out of the Tab order while they lead nowhere.
  ["top-prev", "foot-prev", "top-next", "foot-next"].forEach((id) => {
    const a = document.getElementById(id);
    if (!a) return;
    const sync = () => {
      const off = a.classList.contains("off");
      if (off) { a.setAttribute("aria-disabled", "true"); a.setAttribute("tabindex", "-1"); }
      else { a.removeAttribute("aria-disabled"); a.removeAttribute("tabindex"); }
    };
    sync();
    new MutationObserver(sync).observe(a, { attributes: true, attributeFilter: ["class"] });
  });

  // What the player draws for each page (NFR-012): a quiz's Prev on its first question is disabled, a question has the
  // quiz's title as its main heading, and boxes that scroll (code, tables, a program's output) can be scrolled by keyboard.
  const tidy = () => {
    const prev = document.getElementById("q-prev");
    if (prev && prev.classList.contains("off") && !prev.disabled) prev.disabled = true;
    const question = prev && document.querySelector(".quiz-q");
    if (question && !question.querySelector("h1")) {
      const h = document.createElement("h1"), at = byId.get(decodeURIComponent(location.hash.slice(1)));
      h.textContent = (at && at.title) || "Quiz";
      h.style.cssText = "position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
      question.prepend(h);
    }
    document.querySelectorAll("pre:not([tabindex])").forEach((el) => {
      if (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1) return;
      el.setAttribute("tabindex", "0");
      if (el.id === "console" && !el.hasAttribute("aria-label")) { el.setAttribute("role", "log"); el.setAttribute("aria-label", "Output"); }
    });
  };
  let tidying = 0;
  const later = () => { if (!tidying) tidying = setTimeout(() => { tidying = 0; tidy(); }, 100); };
  document.addEventListener("DOMContentLoaded", () => { later(); new MutationObserver(later).observe(document.body, { childList: true, subtree: true }); });
  window.addEventListener("resize", later);

  const pages = [];
  Q.modules.forEach((m) => m.sections.forEach((s) => s.pages.forEach((p) => pages.push(p))));
  const byId = new Map(pages.map((p) => [p.id, p]));
  const locked = new Set(S.locked || []);
  const quizIds = pages.filter((p) => p.type === "quiz" && !locked.has(p.id)).map((p) => p.id);

  // Ticks from the server (enrolled learners only; a preview keeps the browser's own record).
  if (S.enrolled) {
    const others = read("visited", []).filter((id) => !byId.has(id));
    write("visited", others.concat(S.completed || []));
  }
  // Best quiz scores (FR-LRN-007): for an enrolled learner, the best score the server has recorded, so the score is the
  // same on every device; one kept only in this browser (from a preview, or from before quizzes were marked on the
  // server) is dropped.
  const showBest = (id, pct) => {
    if (typeof pct === "number") write("best:" + id, pct);
    else { try { localStorage.removeItem("qademy:best:" + id); } catch (e) { /* storage blocked */ } }
  };
  if (S.enrolled && S.markOnServer) quizIds.forEach((id) => showBest(id, (S.best || {})[id]));

  // Resume where the learner left off, unless the address names a page.
  if (!byId.has(decodeURIComponent(location.hash.slice(1))) && S.resume && byId.has(S.resume)) {
    history.replaceState(null, "", "#" + encodeURIComponent(S.resume));
  }

  // Inside the site, the /learn page's bar shows the logo; locked pages get a lock icon in the contents list.
  if (window.parent !== window) document.documentElement.classList.add("in-site");
  const markLocked = () => document.querySelectorAll(".toc-page[data-id]").forEach((a) => a.classList.toggle("locked", locked.has(a.dataset.id)));

  // How long each page, lesson and module takes (FR-LRN-004): added once js/player.js has drawn the contents list.
  document.addEventListener("DOMContentLoaded", () => {
    const times = S.times || { pages: {}, modules: [] };
    const add = (to, text) => {
      if (!to || !text) return;
      const span = document.createElement("span");
      span.className = "toc-time";
      span.title = "Estimated time";
      span.textContent = text;
      to.appendChild(span);
    };
    document.querySelectorAll(".toc-page[data-id]").forEach((a) => add(a, times.pages[a.dataset.id]));
    document.querySelectorAll(".toc-module").forEach((m, i) => {
      const t = times.modules[i];
      if (!t) return;
      add(m.querySelector("button"), t.time);
      m.querySelectorAll(".toc-section").forEach((s, k) => add(s.querySelector("button"), t.lessons[k]));
    });
  });

  const tell = (msg) => { if (window.parent !== window) window.parent.postMessage(msg, location.origin); };

  // The player's ticks and progress bars, from the pages that are complete: the server's list, each page without a quiz,
  // an assignment or a video as it opens, and the others once the server says they are passed, graded as a pass or watched. js/player.js keeps its own list, which can't be
  // reached from here, so what it draws is corrected as soon as it draws it (before the browser shows it).
  const done = new Set(S.completed || []);
  const videos = new Set(S.videos || []);
  // Already there in the reader's language (player-language.ts) counts too: writing it again would never end.
  const setText = (el, text) => {
    if (!el || el.textContent === text) return;
    const inLanguage = window.__qademyTranslate && window.__qademyTranslate(text);
    if (!inLanguage || el.textContent !== inLanguage) el.textContent = text;
  };
  const bar = (name, title, list) => {
    const pct = list.length ? Math.round((100 * list.filter((p) => done.has(p.id)).length) / list.length) : 0;
    setText(document.getElementById(name + "-label"), title + " \u00b7 " + pct + "%");
    const fill = document.getElementById(name + "-bar");
    if (fill) fill.style.width = pct + "%";
  };
  const drawProgress = () => {
    const now = document.querySelector(".toc-page.current[data-id]");
    if (!S.enrolled || !now) return;
    document.querySelectorAll(".toc-page[data-id]").forEach((a) => setText(a.querySelector(".tick"), done.has(a.dataset.id) ? "\u2713" : ""));
    const m = Q.modules.find((x) => x.sections.some((s) => s.pages.some((p) => p.id === now.dataset.id)));
    if (m) bar("mod", m.short || m.title, m.sections.flatMap((s) => s.pages));
    bar("course", "Course", pages);
  };
  const courseLabel = document.getElementById("course-label");
  if (S.enrolled && courseLabel) {
    // The player writes this label last, each time it shows a page.
    new MutationObserver(() => {
      const now = document.querySelector(".toc-page.current[data-id]");
      const page = now && byId.get(now.dataset.id);
      if (page && page.type !== "quiz" && !page.assignment && !page.checks && !page.exam && !page.project && !videos.has(page.id)) done.add(page.id);
      drawProgress();
    }).observe(courseLabel, { childList: true });
  }

  const watchers = [];
  /** The server's answer about a page: its tick, the bars and the /learn page around the player follow it. */
  const apply = (pageId, d) => {
    if (d.pageCompleted) { done.add(pageId); drawProgress(); }
    tell({ type: "qademy:progress", progressPct: d.progressPct, completedAt: d.completedAt });
    watchers.forEach((fn) => fn());
  };
  let queue = Promise.resolve();
  /** Report to the server, one at a time; resolves to whether it was saved. */
  const send = (body) => {
    if (!S.enrolled) return Promise.resolve(false);
    queue = queue.then(() =>
      fetch("progress", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify(body) })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d) return false;
          apply(body.pageId, d);
          return true;
        })
        .catch(() => false /* offline: the next page view reports again */));
    return queue;
  };
  // For qademy-video.js (FR-LRN-003).
  if (S.enrolled) {
    window.__qademyProgress = {
      isVideo: (id) => videos.has(id),
      isDone: (id) => done.has(id),
      complete: (id) => send({ pageId: id, complete: true }),
      apply: apply,
      onChange: (fn) => watchers.push(fn),
    };
  }

  // Quizzes marked on the server (FR-LRN-007), for js/player.js as the site serves it (player-quiz.ts).
  if (S.enrolled && S.markOnServer) {
    const post = (path, body) =>
      fetch(path, { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify(body) })
        .then((r) => r.json().catch(() => ({})).then((d) => (r.ok ? d : Promise.reject(d))));
    /** A short note in the quiz, under its top bar or in the result. */
    const note = (where, text, cls) => {
      const old = document.querySelector("#quiz-view .qademy-quiz-note");
      if (old) old.remove();
      const box = document.querySelector(where);
      if (!box) return;
      const p = document.createElement("p");
      p.className = "qademy-quiz-note " + cls;
      p.setAttribute("role", cls === "fail" ? "alert" : "status");
      p.textContent = text;
      box.appendChild(p);
    };
    window.__qademyQuiz = {
      // A try starts: the server counts the time limit from now. If this fails, handing in says the time is unknown.
      start: (page) => { post("quiz/start", { pageId: page.id }).catch(() => { /* offline: the try is marked late */ }); },
      // The answers are marked on the server; T is the player's quiz state, render shows it if it is still on screen.
      submit: (T, render) => {
        if (T.marking) return;
        T.marking = true;
        const qs = T.p.quiz.questions;
        const button = document.getElementById("q-submit");
        const label = button && button.textContent;
        if (button) { button.disabled = true; button.textContent = "Marking\u2026"; }
        post("quiz/submit", { pageId: T.p.id, answers: qs.map((_, i) => T.ans[i] || []) })
          .then((d) => {
            T.marking = false;
            // The right answers and explanations, for the answer review.
            d.questions.forEach((k, i) => {
              const q = qs[i];
              if (!q) return;
              q.answer = k.answer;
              if (k.accept) q.accept = k.accept;
              if (k.explain) q.explain = k.explain; else delete q.explain;
            });
            T.result = { correct: d.correct, pct: d.scorePct, pass: d.passed };
            T.step = "done";
            showBest(T.p.id, d.bestPct);
            render();
            if (d.late) note("#quiz-view .quiz-splash > div", "Time ran out before your answers reached us, so this try scores 0%.", "fail");
            apply(T.p.id, d);
          })
          .catch((e) => {
            T.marking = false;
            if (button) { button.disabled = false; button.textContent = label; }
            const why = e && e.message ? e.message : "Your answers could not be sent. Check your connection and submit again.";
            note("#quiz-view .quiz-head", why, "fail");
          });
      },
    };
  }

  let shown = null;
  const onPage = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    const page = byId.get(id);
    if (!page || id === shown) return;
    shown = id;
    tell({ type: "qademy:page", pageId: id, title: page.title });
    if (!locked.has(id)) send({ pageId: id });
  };
  window.addEventListener("hashchange", () => setTimeout(onPage, 0));
  // The page around may start listening after the player loaded: it says hello, and is told the page it missed.
  window.addEventListener("message", (e) => {
    if (e.source !== window.parent || e.origin !== location.origin || !e.data || e.data.type !== "qademy:hello") return;
    const page = byId.get(shown);
    if (page) tell({ type: "qademy:page", pageId: shown, title: page.title });
  });
  window.addEventListener("load", () => { markLocked(); onPage(); });
  window.addEventListener("hashchange", () => setTimeout(markLocked, 0));
})();
`;
