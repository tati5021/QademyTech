/**
 * qademy-site.js: loaded by the course player (after content.js, before js/player.js) when the site serves it.
 * It replaces the package's old browser-side scripts (access-gate.js, learning-record.js, dashboard-return.js):
 *
 *  - Ticks: this course's entries in the player's 'qademy:visited' list are replaced by the pages the server has
 *    recorded as complete, so the contents list shows the same progress on every device.
 *  - Resume: with no #page in the address, the player opens the page the learner was last on.
 *  - Progress: for an enrolled learner, each page opened is reported to POST progress (next to this file), and a quiz
 *    score is reported whenever the best score the player keeps for it ('qademy:best:<page id>') is better than the
 *    best score the server has (S.best). So scores from before the learner enrolled, or from before progress was kept
 *    on the server, are sent when the course opens, and a quiz passed in this browser always counts.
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

  const tell = (msg) => { if (window.parent !== window) window.parent.postMessage(msg, location.origin); };

  // The best score the server has for each quiz; a better one kept in this browser is sent (on load and after each try).
  const best = S.best || {};
  const reported = {};
  quizIds.forEach((id) => { reported[id] = typeof best[id] === "number" ? best[id] : null; });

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
