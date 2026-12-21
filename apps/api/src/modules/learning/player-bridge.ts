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
 *  - Progress: for an enrolled learner, each page opened is reported to POST progress (next to this file), and a quiz
 *    score is reported whenever the best score the player keeps for it ('qademy:best:<page id>') is better than the
 *    best score the server has (S.best). So scores from before the learner enrolled, or from before progress was kept
 *    on the server, are sent when the course opens, and a quiz passed in this browser always counts.
 *  - Durations (FR-LRN-004): the contents list shows each page's length, and the total of each lesson and module.
 *  - Assignments (FR-LRN-008): an assignment page is not complete when opened, only once the work handed in passes.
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
  // Best quiz scores: the browser keeps one per quiz, whoever took it. For an enrolled learner, a score this browser
  // kept for someone else is dropped (the first learner to open the course here after this check came in keeps theirs),
  // and the server's best score is shown when it is higher, so the score is the same on every device.
  if (S.enrolled && S.learner) {
    const ownerKey = "best-owner:" + S.slug, owner = read(ownerKey, null), mine = owner === null || owner === S.learner;
    quizIds.forEach((id) => {
      const local = mine ? read("best:" + id, null) : null, server = (S.best || {})[id];
      const top = [local, server].filter((v) => typeof v === "number");
      if (top.length) write("best:" + id, Math.max(...top));
      else { try { localStorage.removeItem("qademy:best:" + id); } catch (e) { /* storage blocked */ } }
    });
    write(ownerKey, S.learner);
  }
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

  // The best score the server has for each quiz; a better one kept in this browser is sent (on load and after each try).
  const best = S.best || {};
  const reported = {};
  quizIds.forEach((id) => { reported[id] = typeof best[id] === "number" ? best[id] : null; });

  // The player's ticks and progress bars, from the pages that are complete: the server's list, each page without a quiz,
  // an assignment or a video as it opens, and the others once the server says they are passed, graded as a pass or watched. js/player.js keeps its own list, which can't be
  // reached from here, so what it draws is corrected as soon as it draws it (before the browser shows it).
  const done = new Set(S.completed || []);
  const videos = new Set(S.videos || []);
  const setText = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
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
      if (page && page.type !== "quiz" && !page.assignment && !videos.has(page.id)) done.add(page.id);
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

  let shown = null;
  const onPage = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    const page = byId.get(id);
    if (!page || id === shown) return;
    shown = id;
    tell({ type: "qademy:page", pageId: id, title: page.title });
    if (!locked.has(id)) send({ pageId: id });
  };
  const checkScores = () => {
    quizIds.forEach((id) => {
      const mine = read("best:" + id, null);
      if (typeof mine === "number" && (reported[id] === null || mine > reported[id])) { reported[id] = mine; send({ pageId: id, scorePct: mine }); }
    });
  };

  window.addEventListener("hashchange", () => setTimeout(onPage, 0));
  window.addEventListener("load", () => { markLocked(); onPage(); checkScores(); });
  window.addEventListener("hashchange", () => setTimeout(markLocked, 0));
  let timer;
  document.addEventListener("click", () => { clearTimeout(timer); timer = setTimeout(checkScores, 300); }, true);
  window.addEventListener("pagehide", checkScores);
})();
`;
