/**
 * qademy-site.js: loaded by the course player (after content.js, before js/player.js) when the site serves it.
 * It replaces the package's old browser-side scripts (access-gate.js, learning-record.js, dashboard-return.js):
 *
 *  - Ticks: this course's entries in the player's 'qademy:visited' list are replaced by the pages the server has
 *    recorded as complete, so the contents list shows the same progress on every device.
 *  - Resume: with no #page in the address, the player opens the page the learner was last on.
 *  - Progress: for an enrolled learner, each page opened is reported to POST progress (next to this file), and a quiz
 *    score is reported when the player records a new best score for it ('qademy:best:<page id>').
 *  - The /learn page around the player hears about each page and the course progress through postMessage
 *    (same origin only).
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
  // Resume where the learner left off, unless the address names a page.
  if (!byId.has(decodeURIComponent(location.hash.slice(1))) && S.resume && byId.has(S.resume)) {
    history.replaceState(null, "", "#" + encodeURIComponent(S.resume));
  }

  // Inside the site, the /learn page's bar shows the logo; locked pages get a lock icon in the contents list.
  if (window.parent !== window) document.documentElement.classList.add("in-site");
  const markLocked = () => document.querySelectorAll(".toc-page[data-id]").forEach((a) => a.classList.toggle("locked", locked.has(a.dataset.id)));

  const tell = (msg) => { if (window.parent !== window) window.parent.postMessage(msg, location.origin); };

  // Quiz scores already known in this browser are not reported again; only a new best score is.
  const reported = {};
  quizIds.forEach((id) => { reported[id] = read("best:" + id, null); });

  let queue = Promise.resolve();
  const send = (body) => {
    if (!S.enrolled) return;
    queue = queue.then(() =>
      fetch("progress", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify(body) })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (d) tell({ type: "qademy:progress", progressPct: d.progressPct, completedAt: d.completedAt }); })
        .catch(() => { /* offline: the next page view reports again */ }));
  };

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
      const best = read("best:" + id, null);
      if (typeof best === "number" && best !== reported[id]) { reported[id] = best; send({ pageId: id, scorePct: best }); }
    });
  };

  window.addEventListener("hashchange", () => setTimeout(onPage, 0));
  window.addEventListener("load", () => { markLocked(); onPage(); });
  window.addEventListener("hashchange", () => setTimeout(markLocked, 0));
  let timer;
  document.addEventListener("click", () => { clearTimeout(timer); timer = setTimeout(checkScores, 300); }, true);
  window.addEventListener("pagehide", checkScores);
})();
`;
