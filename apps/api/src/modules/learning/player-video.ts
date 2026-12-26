import { CONSENT_COOKIE, CONSENT_VERSION, LECTURE_COMPLETE_THRESHOLD, WATCHED_PARTS_MAX } from '@qademy/shared';

/**
 * qademy-video.js: Qademy's video player (FR-LRN-001), loaded by the course player after js/player.js.
 *
 * Lesson pages show a video file or stream as <figure class="qv" data-kind="hls|mp4|webm" data-src="…"> around a plain
 * <video> (see videoFileHtml in @qademy/shared). This script turns each one into the player:
 *  - play and pause (button, click on the picture, Space or K), seek (bar, ← → 5 s, J L 10 s, Home End, 0–9),
 *  - speed 0.5x to 2x (menu, < and >), volume and mute (↑ ↓, M),
 *  - quality: Auto or a fixed height, for HLS streams with several qualities,
 *  - captions: Off or a language (menu, C), from the page's WebVTT files,
 *  - full screen (button, double click, F),
 *  - the chosen speed and captions are remembered in this browser.
 *
 * The place in each video (FR-LRN-002): an enrolled learner's is kept on the server (POST position, next to this file)
 * every 10 seconds of playing, on pause and on leaving, so the video carries on there on any device. It is also kept in
 * this browser until the server has it, and sent when the connection is back. Guests and previews keep it in this
 * browser only. YouTube and Vimeo videos keep their own players; this script follows their time through the messages
 * those players send (no script of theirs is loaded) and starts them at the learner's place.
 *
 * Completion (FR-LRN-003): for an enrolled learner the parts of the video that really played (not those skipped over)
 * are sent with the place, added up over visits and devices, and the server completes the page at 90%. A row under the
 * video shows how much was watched and has Mark as complete, for completing the page by hand.
 *
 * Notes (FR-LRN-009): the /learn page around the player hears where the video on the page is ('qademy:video', about once a
 * second while it plays, and at once when it stops or jumps), so a note is kept at that time. It can ask for a time
 * ('qademy:seek'): on another page of the course, the player opens that page and its video starts there. It can also
 * pause the video ('qademy:pause') while the learner writes. Only the page around the player, on the same origin, is heard.
 * Transcripts (FR-LRN-010): when a video file is set up, the page around the player is told its captions files
 * ('qademy:captions', none when it has no captions), and shows the text with the time it follows from 'qademy:video'.
 *
 * HLS plays through hls.js (served next to this file as qademy-hls.js) wherever Media Source Extensions work, for the
 * quality menu; elsewhere (Safari on iPhone) the browser plays the stream itself.
 *
 * Kept as a string so it ships with the compiled API without a build step for assets.
 */
export const PLAYER_VIDEO = String.raw`/* Qademy video player. Served by the API; see apps/api/src/modules/learning/player-video.ts */
(() => {
  "use strict";
  if (window.__qademyVideo) return;
  window.__qademyVideo = true;

  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem("qademy:video:" + k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("qademy:video:" + k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } },
  };
  const time = (s) => {
    if (!isFinite(s) || s < 0) s = 0;
    s = Math.floor(s);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = String(s % 60).padStart(2, "0");
    return h ? h + ":" + String(m).padStart(2, "0") + ":" + sec : m + ":" + sec;
  };
  // ---------- the place in each video (FR-LRN-002) ----------
  const S = window.QADEMY_SITE || {};
  const learner = S.enrolled && S.learner ? S.learner : null;
  const known = Object.assign({}, S.positions); // page id -> { seconds, at }, "at" by the server's clock
  const ahead = typeof S.now === "number" ? S.now - Date.now() : 0;
  const progress = window.__qademyProgress || null; // completion, kept by qademy-site.js for enrolled learners
  const ENOUGH = __THRESHOLD__;
  /** Parts in order, with those that touch joined (the same rule as joinWatched in @qademy/shared). */
  const join = (parts) => {
    const out = [];
    parts.slice().sort((a, b) => a[0] - b[0]).forEach((p) => {
      const last = out[out.length - 1];
      if (last && p[0] <= last[1] + 0.5) last[1] = Math.max(last[1], p[1]);
      else out.push([p[0], p[1]]);
    });
    return out;
  };
  const watched = {}; // page id -> { video, duration, parts } watched so far
  Object.keys(S.watched || {}).forEach((page) => { watched[page] = { video: S.watched[page].video, duration: 0, parts: join(S.watched[page].parts) }; });
  const tenth = (x) => Math.round(x * 10) / 10;
  const toSend = (w) => ({ video: w.video, duration: w.duration, parts: w.parts.map((p) => [tenth(p[0]), tenth(p[1])]).sort((a, b) => b[1] - b[0] - (a[1] - a[0])).slice(0, __PARTS_MAX__) });
  const share = (w) => (w.duration > 0 ? Math.min(1, w.parts.reduce((n, p) => n + Math.max(0, Math.min(p[1], w.duration) - p[0]), 0) / w.duration) : 0);
  const UNSENT = "unsent:" + learner + ":" + S.slug + ":";
  const drop = (k) => { try { localStorage.removeItem("qademy:video:" + k); } catch (e) { /* storage blocked */ } };
  const unsent = {}; // page id -> { seconds, at, watched }: not on the server yet; also in localStorage, for the next visit
  const send = (page) => {
    const p = unsent[page];
    if (!p) return Promise.resolve();
    // keepalive: the request outlives the page when the learner leaves.
    return fetch("position", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ pageId: page, seconds: p.seconds, watched: p.watched }) })
      .then((r) => {
        // Kept for another try when signed out or the server is in trouble; not when it says no for good.
        if (!r.ok && (r.status === 401 || r.status === 429 || r.status >= 500)) return;
        if (unsent[page] === p) { delete unsent[page]; drop(UNSENT + page); }
        if (r.ok) return r.json().then((d) => { if (progress) progress.apply(page, d); });
      })
      .catch(() => { /* offline: sent with the next place, when back online, or at the next visit */ });
  };
  let queue = Promise.resolve();
  const keep = (page, seconds, leaving, more) => {
    const last = known[page] ? known[page].seconds : 0;
    if (seconds !== last || more) {
      known[page] = unsent[page] = { seconds: seconds, at: Date.now() + ahead, watched: more ? toSend(watched[page]) : (unsent[page] || {}).watched };
      store.set(UNSENT + page, unsent[page]);
    }
    if (leaving) send(page); // no time to wait for the ones before it
    else if (unsent[page]) queue = queue.then(() => send(page));
  };
  const sendAll = () => Object.keys(unsent).forEach((page) => { queue = queue.then(() => send(page)); });
  if (learner) {
    // Places an earlier visit could not send: they count unless the server has heard of the page since.
    try {
      const start = "qademy:video:" + UNSENT;
      Object.keys(localStorage).filter((k) => k.startsWith(start)).forEach((k) => {
        const page = k.slice(start.length), p = store.get(UNSENT + page, null);
        if (!p || typeof p.seconds !== "number") return drop(UNSENT + page);
        // What was watched then always counts, even when the place is older than the server's.
        const w = p.watched && progress && !progress.isDone(page) ? p.watched : null;
        if (w) watched[page] = { video: w.video, duration: w.duration, parts: join((watched[page] && watched[page].video === w.video ? watched[page].parts : []).concat(w.parts)) };
        if (!known[page] || p.at > known[page].at) known[page] = unsent[page] = p;
        else if (w) unsent[page] = { seconds: known[page].seconds, at: known[page].at, watched: w };
        else drop(UNSENT + page);
      });
    } catch (e) { /* storage blocked */ }
    sendAll();
    window.addEventListener("online", sendAll);
  }
  const pageNow = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch (e) { return ""; } };

  let live = []; // the videos on the page now, to save their places when the learner leaves

  // ---------- the Notes panel around the player (FR-LRN-009) ----------
  let host = null;
  try { host = window.parent !== window && window.parent.location.origin === location.origin ? window.parent : null; } catch (e) { /* another origin */ }
  let told = 0;
  /** Tell the page around the player where the video is: at most about once a second, unless it stopped or jumped. */
  const report = (place, now, duration, playing, urgent) => {
    if (!host || !place.page || !isFinite(now)) return;
    if (!urgent && Date.now() - told < 400) return; // often enough for the transcript to follow the words
    told = Date.now();
    host.postMessage({ type: "qademy:video", pageId: place.page, seconds: Math.max(0, now), duration: isFinite(duration) ? duration : 0, playing: !!playing }, location.origin);
  };
  let asked = null; // { pageId, seconds }: a time asked for on a page whose video is not there yet
  window.addEventListener("message", (e) => {
    if (!host || e.source !== host || e.origin !== location.origin || !e.data || typeof e.data !== "object") return;
    const m = e.data;
    const here = live.filter((p) => p.node.isConnected && p.page === pageNow());
    if (m.type === "qademy:pause") here.forEach((p) => p.pause && p.pause());
    else if (m.type === "qademy:hello") here.forEach((p) => p.tellCaptions && p.tellCaptions());
    else if (m.type === "qademy:seek" && typeof m.pageId === "string" && typeof m.seconds === "number" && isFinite(m.seconds)) {
      const to = here.find((p) => p.page === m.pageId && p.seek);
      if (to && pageNow() === m.pageId) return to.seek(Math.max(0, m.seconds));
      asked = { pageId: m.pageId, seconds: Math.max(0, Math.floor(m.seconds)) };
      if (pageNow() !== m.pageId) location.hash = encodeURIComponent(m.pageId);
    }
  });
  /**
   * Keeps the place in one video, and what was watched of it: "at" is where to start, tick() hears the time as it plays,
   * still() says it stopped or jumped, save() keeps it now, row() puts the completion row under the video.
   */
  function placeIn(node, src) {
    const page = pageNow(), local = "pos:" + src, remote = !!(learner && page);
    let at = store.get(local, 0);
    if (remote) {
      // One kept in this browser only (before enrolling, or before places were kept on the server) moves to the server.
      if (at && !(known[page] && known[page].seconds)) keep(page, at);
      drop(local);
      at = known[page] ? known[page].seconds : 0;
    }
    // A time asked for from the Notes panel wins over the learner's place.
    let wanted = false;
    if (asked && asked.pageId === page) { at = asked.seconds; asked = null; wanted = true; }
    let t = null, length = 0, saved = at;
    const counts = remote && progress && progress.isVideo(page);
    if (counts && !(watched[page] && watched[page].video === src)) watched[page] = { video: src, duration: 0, parts: [] };
    const w = counts ? watched[page] : null;
    let from = null, fromAt = 0, more = false, reached = false, show = () => {};
    /** Count the time since the last tick as watched, unless the video jumped: at most 2x speed, with room for late ticks. */
    const count = (now) => {
      const step = from === null ? 0 : now - from;
      if (step > 0 && step <= 5 && step <= ((Date.now() - fromAt) / 1000) * 3 + 1) {
        w.parts = join(w.parts.concat([[from, now]]));
        more = true;
      }
      from = now;
      fromAt = Date.now();
      show();
    };
    const place = {
      node: node,
      page: page,
      at: at,
      wanted: wanted,
      seek: null, // set by the player: put the video at a time and play
      pause: null,
      tellCaptions: null, // set by the player of a video file: list its captions files to the page around
      tick(now, duration) {
        if (!isFinite(now) || !isFinite(duration) || duration <= 0) return;
        t = now;
        length = duration;
        const end = length - 2;
        if (w && !progress.isDone(page)) {
          w.duration = duration;
          count(now);
          if (more && !reached && share(w) >= ENOUGH) { reached = true; return place.save(); } // complete: tell the server now
        }
        if (Math.abs(t - saved) >= (remote ? 10 : 5) || (t > end && saved <= end)) place.save();
      },
      still() { from = null; },
      length(duration) { if (w && isFinite(duration) && duration > 0) { w.duration = duration; show(); } },
      row(under) { if (w) show = completionRow(page, w, under); },
      save(leaving) {
        if (t === null) return;
        saved = t;
        const seconds = t > length - 2 ? 0 : Math.floor(t); // finished: start again next time
        if (remote) { keep(page, seconds, leaving, more); more = false; }
        else store.set(local, seconds);
      },
    };
    live = live.filter((p) => p.node.isConnected);
    live.push(place);
    return place;
  }
  const leave = () => live.forEach((p) => p.node.isConnected && p.save(true));
  window.addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") leave(); });

  /** The row under a video: how much was watched and Mark as complete, or that the page is complete. Returns its update. */
  function completionRow(page, w, under) {
    style();
    const row = el("div", { class: "qv-done" });
    const text = el("span", { class: "qv-done-text" });
    const status = el("span", { class: "qv-done-status", role: "status", tabindex: "-1" });
    const button = el("button", { type: "button", class: "qv-done-btn" }, "Mark as complete");
    [status, text, button].forEach((n) => row.appendChild(n));
    under.after(row);
    const show = () => {
      const done = progress.isDone(page);
      row.classList.toggle("is-done", done);
      const says = done ? "" : "Watched " + Math.floor(share(w) * 100) + "%. The page completes at " + Math.round(ENOUGH * 100) + "%.";
      if (text.textContent !== says) text.textContent = says;
      if (done && status.textContent !== "\u2713 Completed") {
        const focused = document.activeElement === button;
        status.textContent = "\u2713 Completed";
        button.hidden = true;
        if (focused) status.focus();
      }
    };
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-disabled")) return;
      button.setAttribute("aria-disabled", "true");
      status.textContent = "";
      progress.complete(page).then((ok) => {
        button.removeAttribute("aria-disabled");
        if (ok) show();
        else status.textContent = "Not saved. Check your connection and try again.";
      });
    });
    progress.onChange(() => { if (row.isConnected) show(); });
    show();
    return show;
  }

  const style = () => { if (!document.getElementById("qv-style")) document.head.appendChild(el("style", { id: "qv-style" }, CSS)); };
  const el = (tag, attrs, text) => {
    const n = document.createElement(tag);
    for (const k in attrs || {}) n.setAttribute(k, attrs[k]);
    if (text) n.textContent = text;
    return n;
  };

  const CSS = [
    ".qv{position:relative;container-type:inline-size;margin:0 0 1.2em;background:#000;border-radius:10px;overflow:hidden;aspect-ratio:16/9;outline:none;color:#fff;font:14px/1.2 Inter,system-ui,sans-serif}",
    ".qv:focus-visible{box-shadow:0 0 0 3px #f5b041}",
    ".qv video{position:absolute;inset:0;width:100%;height:100%;background:#000}",
    ".qv-bar{position:absolute;left:0;right:0;bottom:0;display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:22px 8px 8px;background:linear-gradient(transparent,rgba(0,0,0,.78));transition:opacity .2s}",
    ".qv.qv-idle.qv-playing .qv-bar{opacity:0}",
    ".qv-seek{flex:1 1 100%;width:100%;margin:0 0 4px;accent-color:#14b8a6;height:4px;cursor:pointer}",
    ".qv button,.qv select{flex:none;background:rgba(255,255,255,.12);color:#fff;border:1px solid rgba(255,255,255,.55);border-radius:6px;height:30px;padding:0 8px;font:inherit;cursor:pointer}",
    ".qv select{max-width:118px;padding:0 4px}",
    ".qv button:hover,.qv select:hover{background:rgba(255,255,255,.22)}",
    ".qv button:focus-visible,.qv select:focus-visible,.qv input:focus-visible{outline:2px solid #f5b041;outline-offset:1px}",
    ".qv select option{color:#111}",
    ".qv-time{flex:none;min-width:84px;font-variant-numeric:tabular-nums;opacity:.9}",
    ".qv-vol{width:70px;accent-color:#14b8a6}",
    ".qv-gap{flex:1;min-width:0}",
    // Narrow players keep the essentials on one row.
    "@container (max-width: 700px){.qv-vol,.qv-skip{display:none}.qv-time{min-width:0}}",
    "@container (max-width: 420px){.qv-time{display:none}}",
    ".qv-big{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:68px;height:68px;border-radius:50%;background:rgba(15,118,110,.92)!important;border:0!important;font-size:26px!important;padding:0!important}",
    ".qv.qv-playing .qv-big{display:none}",
    ".qv-msg{position:absolute;left:12px;right:12px;top:12px;padding:8px 12px;border-radius:6px;background:rgba(180,35,24,.9)}",
    ".qv video::cue{background:rgba(0,0,0,.75);color:#fff;font-size:1.05em}",
    // Captions move up while the control bar shows, so it never covers them (Chrome, Edge).
    ".qv video::-webkit-media-text-track-container{transition:transform .2s}",
    ".qv:not(.qv-idle) video::-webkit-media-text-track-container,.qv:not(.qv-playing) video::-webkit-media-text-track-container{transform:translateY(-76px)}",
    ".qv:fullscreen{border-radius:0;aspect-ratio:auto}",
    // The completion row, under the video (FR-LRN-003).
    ".qv-done{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:0 0 1.2em;font-size:.9em;color:var(--muted)}",
    ".qv-done-status{font-weight:600;color:var(--bad)}.qv-done-status:empty{display:none}.qv-done.is-done .qv-done-status{color:var(--ok)}",
    ".qv-done-btn{margin-left:auto;min-height:36px;padding:0 14px;border:1px solid var(--brand);border-radius:8px;background:transparent;color:var(--brand);font:inherit;font-weight:600;cursor:pointer}",
    ".qv-done-btn[hidden]{display:none}.qv-done-btn:hover{background:var(--tint)}.qv-done-btn[aria-disabled]{opacity:.6;cursor:default}",
    ".qv-done-btn:focus-visible{outline:2px solid var(--brand);outline-offset:2px}",
  ].join("\n");

  let hlsLoad = null;
  /** hls.js, loaded once, from next to this file. */
  function loadHls() {
    if (window.Hls) return Promise.resolve(window.Hls);
    if (!hlsLoad) {
      hlsLoad = new Promise((resolve, reject) => {
        const s = el("script", { src: "qademy-hls.js" });
        s.onload = () => (window.Hls ? resolve(window.Hls) : reject(new Error("hls.js did not load")));
        s.onerror = () => reject(new Error("hls.js did not load"));
        document.head.appendChild(s);
      });
    }
    return hlsLoad;
  }

  /**
   * The signed address of an uploaded video (NFR-002), asked for next to this file, where the server checks that this
   * person may watch it. It works for an hour or two; called for every request, this asks for a new one before that ends,
   * so a long lesson or a break doesn't stop the video. Null for a video on another site.
   */
  function signedSource(src) {
    const id = (/^\/media\/videos\/([a-f0-9]{24})\/master\.m3u8$/.exec(src) || [])[1];
    if (!id) return null;
    let has = null, asking = null;
    return () => {
      if (has && Date.now() < has.until) return Promise.resolve(has.url);
      asking = asking || fetch("videos/" + id, { credentials: "same-origin" })
        .then((r) => { if (!r.ok) throw new Error("No address for this video (" + r.status + ")"); return r.json(); })
        .then((a) => { has = { url: a.url, until: Date.now() + a.expiresInSeconds * 1000 - 60000 }; asking = null; return a.url; })
        .catch((e) => { asking = null; throw e; });
      return asking;
    };
  }

  function mount(fig) {
    if (fig.dataset.ready) return;
    fig.dataset.ready = "1";
    style();
    const video = fig.querySelector("video");
    if (!video) return;
    const kind = fig.dataset.kind, src = fig.dataset.src, title = fig.dataset.title || "Video";
    video.removeAttribute("controls");
    video.setAttribute("tabindex", "-1");
    fig.setAttribute("tabindex", "0");
    fig.setAttribute("role", "region");
    fig.setAttribute("aria-label", "Video player: " + title + ". Space plays or pauses; arrows seek and change the volume; F is full screen; C turns captions on or off.");

    // ---------- controls ----------
    const big = el("button", { type: "button", class: "qv-big", "aria-label": "Play" }, "▶");
    const bar = el("div", { class: "qv-bar" });
    const seek = el("input", { type: "range", class: "qv-seek", min: "0", max: "0", step: "0.1", value: "0", "aria-label": "Seek" });
    const play = el("button", { type: "button", class: "qv-play", "aria-label": "Play" }, "▶");
    const back = el("button", { type: "button", class: "qv-skip", "aria-label": "Back 10 seconds", title: "Back 10 s (J)" }, "↺ 10");
    const fwd = el("button", { type: "button", class: "qv-skip", "aria-label": "Forward 10 seconds", title: "Forward 10 s (L)" }, "10 ↻");
    const clock = el("span", { class: "qv-time", "aria-live": "off" }, "0:00 / 0:00");
    const mute = el("button", { type: "button", class: "qv-mute", "aria-label": "Mute" }, "🔊");
    const vol = el("input", { type: "range", class: "qv-vol", min: "0", max: "1", step: "0.05", value: "1", "aria-label": "Volume" });
    const gap = el("span", { class: "qv-gap" });
    const speed = el("select", { class: "qv-speed", "aria-label": "Speed", title: "Speed (< and >)" });
    SPEEDS.forEach((r) => speed.appendChild(el("option", { value: String(r) }, r + "x")));
    const quality = el("select", { class: "qv-quality", "aria-label": "Quality", title: "Quality", hidden: "" });
    const captions = el("select", { class: "qv-captions", "aria-label": "Captions", title: "Captions (C)", hidden: "" });
    const full = el("button", { type: "button", class: "qv-full", "aria-label": "Full screen", title: "Full screen (F)" }, "⛶");
    [seek, play, back, fwd, clock, mute, vol, gap, speed, quality, captions, full].forEach((n) => bar.appendChild(n));
    fig.appendChild(big);
    fig.appendChild(bar);
    const say = (text) => {
      let m = fig.querySelector(".qv-msg");
      if (!m) { m = el("div", { class: "qv-msg", role: "alert" }); fig.appendChild(m); }
      m.textContent = text;
    };

    // ---------- playing, seeking, time ----------
    const toggle = () => (video.paused || video.ended ? video.play().catch(() => {}) : video.pause());
    const jump = (t) => { if (isFinite(video.duration)) video.currentTime = Math.max(0, Math.min(video.duration, t)); };
    const showState = () => {
      const playing = !video.paused && !video.ended;
      fig.classList.toggle("qv-playing", playing);
      play.textContent = playing ? "❚❚" : "▶";
      play.setAttribute("aria-label", playing ? "Pause" : "Play");
      big.setAttribute("aria-label", playing ? "Pause" : "Play");
    };
    const showTime = () => {
      if (isFinite(video.duration)) seek.max = String(video.duration);
      if (!seeking) seek.value = String(video.currentTime);
      seek.setAttribute("aria-valuetext", time(video.currentTime) + " of " + time(video.duration));
      clock.textContent = time(video.currentTime) + " / " + time(video.duration);
    };
    let seeking = false;
    seek.addEventListener("input", () => { seeking = true; clock.textContent = time(+seek.value) + " / " + time(video.duration); });
    seek.addEventListener("change", () => { seeking = false; jump(+seek.value); });
    play.addEventListener("click", toggle);
    big.addEventListener("click", toggle);
    video.addEventListener("click", toggle);
    back.addEventListener("click", () => jump(video.currentTime - 10));
    fwd.addEventListener("click", () => jump(video.currentTime + 10));
    ["play", "pause", "ended"].forEach((e) => video.addEventListener(e, showState));
    ["timeupdate", "durationchange", "loadedmetadata", "seeked"].forEach((e) => video.addEventListener(e, showTime));

    // The place in this video, kept so the learner can carry on later.
    const place = placeIn(fig, src);
    place.seek = (t) => { jump(t); video.play().catch(() => {}); report(place, video.currentTime, video.duration, !video.paused, true); };
    place.pause = () => video.pause();
    // The captions files, for the transcript beside the player (FR-LRN-010).
    place.tellCaptions = () => {
      if (!host || !place.page) return;
      const files = Array.from(video.querySelectorAll("track"))
        .filter((t) => (t.kind === "subtitles" || t.kind === "captions") && t.src)
        .map((t) => ({ lang: t.srclang || "", label: t.label || t.srclang || "Captions", url: t.src }));
      host.postMessage({ type: "qademy:captions", pageId: place.page, tracks: files }, location.origin);
    };
    place.tellCaptions();
    video.addEventListener("timeupdate", () => report(place, video.currentTime, video.duration, !video.paused && !video.ended, false));
    ["pause", "seeked", "loadedmetadata"].forEach((ev) => video.addEventListener(ev, () => report(place, video.currentTime, video.duration, !video.paused && !video.ended, true)));
    let started = false; // nothing is kept before the video is at its starting place
    const savePos = () => { if (started) { place.tick(video.currentTime, video.duration); place.still(); place.save(); } };
    place.row(fig);
    video.addEventListener("loadedmetadata", () => {
      const at = place.at;
      if (place.wanted && at < video.duration) video.currentTime = at;
      else if (at >= 2 && at < video.duration - 2) { video.currentTime = at; fig.dataset.resumed = String(at); }
      started = true;
      place.length(video.duration);
    }, { once: true });
    video.addEventListener("seeking", place.still); // what is skipped over was not watched
    video.addEventListener("timeupdate", () => { if (started) place.tick(video.currentTime, video.duration); });
    video.addEventListener("pause", savePos);
    video.addEventListener("ended", savePos);

    // ---------- volume ----------
    const showVolume = () => {
      vol.value = String(video.muted ? 0 : video.volume);
      mute.textContent = video.muted || video.volume === 0 ? "🔇" : "🔊";
      mute.setAttribute("aria-label", video.muted ? "Unmute" : "Mute");
    };
    mute.addEventListener("click", () => { video.muted = !video.muted; });
    vol.addEventListener("input", () => { video.volume = +vol.value; video.muted = +vol.value === 0; });
    video.addEventListener("volumechange", showVolume);

    // ---------- speed ----------
    const setSpeed = (r) => {
      r = SPEEDS.reduce((a, b) => (Math.abs(b - r) < Math.abs(a - r) ? b : a), 1);
      video.playbackRate = r;
      video.defaultPlaybackRate = r;
      speed.value = String(r);
      store.set("speed", r);
    };
    speed.addEventListener("change", () => setSpeed(+speed.value));
    // A new source resets the rate in some browsers; put it back.
    video.addEventListener("loadedmetadata", () => { if (video.playbackRate !== +speed.value) video.playbackRate = +speed.value; });
    setSpeed(store.get("speed", 1));

    // ---------- captions ----------
    const tracks = () => Array.from(video.textTracks || []).filter((t) => t.kind === "subtitles" || t.kind === "captions");
    // The chosen language, or the same one for another region (ta for ta-IN).
    const inLang = (lang) => { const l = tracks(), base = (x) => String(x).split("-")[0].toLowerCase(); return (l.find((t) => t.language === lang) || l.find((t) => base(t.language) === base(lang)) || {}).language || "off"; };
    // Kept only when the learner chooses: a video without their language must not make them choose again.
    const setCaptions = (lang, keep) => {
      tracks().forEach((t) => (t.mode = t.language === lang ? "showing" : "disabled"));
      captions.value = tracks().some((t) => t.language === lang) ? lang : "off";
      if (keep) store.set("captions", captions.value);
    };
    const offerCaptions = () => {
      const list = tracks();
      if (!list.length) return;
      captions.innerHTML = "";
      captions.appendChild(el("option", { value: "off" }, "Captions off"));
      list.forEach((t) => captions.appendChild(el("option", { value: t.language }, t.label || t.language)));
      captions.hidden = false;
      setCaptions(inLang(store.get("captions", "off")));
    };
    captions.addEventListener("change", () => setCaptions(captions.value, true));
    offerCaptions();
    const lastCaptions = () => { const l = tracks(); return (l.find((t) => t.language === store.get("lastCaptions", "")) || l[0] || {}).language; };
    const toggleCaptions = () => {
      if (!tracks().length) return;
      if (captions.value === "off") setCaptions(lastCaptions(), true);
      else { store.set("lastCaptions", captions.value); setCaptions("off", true); }
    };

    // ---------- full screen ----------
    const isFull = () => document.fullscreenElement === fig;
    const toggleFull = () => {
      if (isFull()) document.exitFullscreen().catch(() => {});
      else if (fig.requestFullscreen) fig.requestFullscreen().catch(() => {});
      else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
    };
    full.addEventListener("click", toggleFull);
    video.addEventListener("dblclick", toggleFull);
    document.addEventListener("fullscreenchange", () => {
      full.setAttribute("aria-label", isFull() ? "Exit full screen" : "Full screen");
      fig.dataset.fullscreen = isFull() ? "1" : "";
    });

    // ---------- keyboard ----------
    fig.addEventListener("keydown", (e) => {
      const t = e.target;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (t && (t.tagName === "SELECT" || (t.tagName === "INPUT" && /^(ArrowLeft|ArrowRight|ArrowUp|ArrowDown|Home|End)$/.test(e.key)))) return;
      if (t && t.tagName === "BUTTON" && (e.key === " " || e.key === "Enter")) return;
      const k = e.key;
      let done = true;
      if (k === " " || k === "k" || k === "K") toggle();
      else if (k === "ArrowLeft") jump(video.currentTime - 5);
      else if (k === "ArrowRight") jump(video.currentTime + 5);
      else if (k === "j" || k === "J") jump(video.currentTime - 10);
      else if (k === "l" || k === "L") jump(video.currentTime + 10);
      else if (k === "Home") jump(0);
      else if (k === "End") jump(video.duration);
      else if (k === "ArrowUp") { video.muted = false; video.volume = Math.min(1, Math.round((video.volume + 0.1) * 10) / 10); }
      else if (k === "ArrowDown") video.volume = Math.max(0, Math.round((video.volume - 0.1) * 10) / 10);
      else if (k === "m" || k === "M") video.muted = !video.muted;
      else if (k === "f" || k === "F") toggleFull();
      else if (k === "c" || k === "C") toggleCaptions();
      else if (k === ">" || k === ".") setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.indexOf(+speed.value) + 1)]);
      else if (k === "<" || k === ",") setSpeed(SPEEDS[Math.max(0, SPEEDS.indexOf(+speed.value) - 1)]);
      else if (/^[0-9]$/.test(k) && isFinite(video.duration)) jump((video.duration * +k) / 10);
      else done = false;
      if (done) { e.preventDefault(); e.stopPropagation(); }
    });

    // The bar hides while playing when the mouse rests.
    let idle = 0;
    const wake = () => { fig.classList.remove("qv-idle"); clearTimeout(idle); idle = setTimeout(() => fig.classList.add("qv-idle"), 2500); };
    fig.addEventListener("mousemove", wake);
    fig.addEventListener("focusin", wake);

    // ---------- quality and the source ----------
    const offerLevels = (hls) => {
      const levels = hls.levels.map((l, i) => ({ i, h: l.height || 0 })).filter((l) => l.h).sort((a, b) => b.h - a.h);
      if (levels.length < 2) return;
      quality.innerHTML = "";
      quality.appendChild(el("option", { value: "-1" }, "Auto"));
      levels.forEach((l) => quality.appendChild(el("option", { value: String(l.i) }, l.h + "p")));
      quality.hidden = false;
      quality.addEventListener("change", () => {
        hls.currentLevel = +quality.value; // -1 is automatic; a level switches now
        fig.dataset.quality = quality.value === "-1" ? "auto" : levels.find((l) => String(l.i) === quality.value).h + "p";
      });
      fig.dataset.quality = "auto";
      fig.dataset.levels = levels.map((l) => l.h + "p").join(",");
    };
    const failed = () => say("The video could not be loaded. Check your connection and reload the page.");
    const signed = signedSource(src);
    if (!signed) video.addEventListener("error", failed);

    // HLS goes through hls.js wherever Media Source Extensions work (every current desktop browser and Android), so the
    // quality menu is there too; browsers that play HLS themselves (Chrome 141+, Safari) give no say over the quality.
    // Where hls.js can't run (Safari on iPhone), the browser plays the stream itself.
    const native = () => {
      if (!video.canPlayType("application/vnd.apple.mpegurl")) return say("This browser cannot play this video.");
      if (!signed) return video.load();
      let url = "";
      const load = () => signed().then((u) => { url = u; video.src = u; }).catch(failed);
      // Playing on after the address ended: go on from the same place at a new one, once for each address.
      video.addEventListener("error", () => {
        const at = video.currentTime, going = !video.paused, was = url;
        signed().then((u) => {
          if (u === was) return failed();
          url = u;
          video.src = u;
          video.addEventListener("loadedmetadata", () => { video.currentTime = at; if (going) video.play().catch(() => {}); }, { once: true });
        }).catch(failed);
      });
      return load();
    };
    if (kind === "hls") {
      loadHls().then((Hls) => {
        if (!Hls.isSupported()) return native();
        video.querySelectorAll("source").forEach((s) => s.remove());
        const hls = new Hls({
          capLevelToPlayerSize: false,
          // Each playlist and piece of an uploaded video is asked for at the address that works now.
          ...(signed ? { xhrSetup: (xhr, url) => signed().then((now) => xhr.open("GET", now.replace(/[^/]*$/, url.split("/").pop()), true)) } : {}),
        });
        if (signed) video.addEventListener("error", failed);
        fig.__hls = hls;
        hls.on(Hls.Events.MANIFEST_PARSED, () => { offerLevels(hls); showTime(); });
        hls.on(Hls.Events.LEVEL_SWITCHED, (_, d) => {
          const h = hls.levels[d.level] && hls.levels[d.level].height;
          fig.dataset.playing = h ? h + "p" : "";
          const auto = quality.querySelector('option[value="-1"]');
          if (auto) auto.textContent = h && hls.autoLevelEnabled ? "Auto (" + h + "p)" : "Auto";
        });
        hls.on(Hls.Events.ERROR, (_, d) => { if (d.fatal) failed(); });
        hls.loadSource(src);
        hls.attachMedia(video);
      }, native);
    } else video.load();

    showState();
    showVolume();
    fig.dataset.player = "qademy";
  }

  /**
   * A YouTube or Vimeo video: its own player, started at the learner's place, and followed through the messages it posts
   * (YouTube's IFrame API and Vimeo's player.js speak the same ones).
   */
  // Their frames come without an address (data-outside-src): it is given once the person allows videos from YouTube and
  // Vimeo in Cookie settings, or shows this one (NFR-005; the cookie is written by writeConsent in @qademy/shared).
  const allowsOutside = () => /(?:^|; )__CONSENT__(?:\.\w+)*\.videos(?:[.;]|$)/.test(document.cookie);
  function ask(frame) {
    if (frame.dataset.asked) return;
    if (allowsOutside()) return follow(frame);
    frame.dataset.asked = "1";
    const site = frame.dataset.outsideSrc.includes("vimeo") ? "Vimeo" : "YouTube";
    const note = document.createElement("div");
    note.className = "qv-ask";
    note.style.cssText = "position:absolute;inset:0;overflow:auto;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:10px;padding:12px;box-sizing:border-box;background:#16191f;color:#fff;text-align:center;font-size:14px;line-height:1.45";
    note.innerHTML = '<p style="margin:0;max-width:28em;color:#fff">This video is on ' + site + ". If you show it, " + site + ' sees your IP address and can keep information on your device.</p><button type="button" style="font:inherit;font-weight:600;min-height:44px;padding:0 20px;border:0;border-radius:8px;background:#fff;color:#16191f;cursor:pointer">Show the video</button><a href="/cookies" target="_blank" style="color:#fff;text-decoration:underline">Cookie settings (opens in a new tab)</a>';
    note.querySelector("button").addEventListener("click", () => { note.remove(); box.style.minHeight = ""; follow(frame); });
    const box = frame.parentElement;
    box.style.maxWidth = "100%";
    box.style.minHeight = "230px"; // room for the words on a small phone
    frame.hidden = true;
    frame.after(note);
  }
  function follow(frame) {
    if (frame.dataset.place) return;
    const url = new URL(frame.dataset.outsideSrc), vimeo = url.hostname === "player.vimeo.com", src = url.origin + url.pathname;
    const copy = frame.cloneNode(false); // a new frame, not a new address: that would add a step to the Back button
    const place = placeIn(copy, src);
    const from = place.wanted || place.at >= 2 ? place.at : 0;
    if (vimeo) { if (from) url.hash = "t=" + from + "s"; }
    else {
      url.searchParams.set("enablejsapi", "1");
      url.searchParams.set("origin", location.origin);
      if (from) url.searchParams.set("start", String(from));
    }
    copy.dataset.place = String(place.at);
    copy.hidden = false;
    copy.removeAttribute("data-outside-src");
    copy.src = url.href;
    const post = (msg) => copy.contentWindow && copy.contentWindow.postMessage(JSON.stringify(msg), url.origin);
    const hear = () => (vimeo
      ? ["timeupdate", "pause", "ended"].forEach((e) => post({ method: "addEventListener", value: e }))
      : post({ event: "listening", id: 1, channel: "widget" }));
    copy.addEventListener("load", hear);
    place.seek = (t) => {
      if (vimeo) { post({ method: "setCurrentTime", value: t }); post({ method: "play" }); }
      else { post({ event: "command", func: "seekTo", args: [t, true] }); post({ event: "command", func: "playVideo", args: [] }); }
    };
    place.pause = () => post(vimeo ? { method: "pause" } : { event: "command", func: "pauseVideo", args: [] });
    let length = 0, played = false, state = -1;
    const onMessage = (e) => {
      if (!copy.isConnected) return window.removeEventListener("message", onMessage);
      if (e.source !== copy.contentWindow || e.origin !== url.origin) return;
      let m = e.data;
      if (typeof m === "string") { try { m = JSON.parse(m); } catch (err) { return; } }
      if (!m || typeof m !== "object") return;
      if (vimeo) {
        if (m.event === "ready") hear();
        else if (m.data && typeof m.data.seconds === "number") {
          report(place, m.data.seconds, m.data.duration, m.event !== "pause" && m.event !== "ended", m.event !== "timeupdate" && m.event !== "playProgress");
          place.tick(m.data.seconds, m.data.duration);
          if (m.event === "pause" || m.event === "ended") place.still();
          if (m.event === "pause") place.save(); // the others are the time as it plays (playProgress) and the end
        }
        return;
      }
      const info = m.info;
      if (!info || typeof info !== "object") return;
      if (typeof info.duration === "number" && info.duration > 0) { length = info.duration; place.length(length); }
      if (typeof info.playerState === "number") state = info.playerState;
      if (info.playerState === 1) played = true; // before it plays, YouTube reports 0, not the starting place
      if (played && typeof info.currentTime === "number") place.tick(info.currentTime, length);
      // Before it plays, YouTube says 0: the video starts at the place it was given.
      if (typeof info.currentTime === "number" || typeof info.playerState === "number")
        report(place, played && typeof info.currentTime === "number" ? info.currentTime : place.at, length, state === 1, typeof info.playerState === "number");
      if (state !== 1) place.still(); // paused, loading or ended: a jump from here was not watched
      if (played && (info.playerState === 2 || info.playerState === 0)) place.save();
    };
    window.addEventListener("message", onMessage);
    // Leaving the page in the course removes the frame without a last message, so its place is saved then.
    new MutationObserver((_, o) => { if (!copy.isConnected) { o.disconnect(); window.removeEventListener("message", onMessage); place.save(); } }).observe(document.documentElement, { childList: true, subtree: true });
    frame.replaceWith(copy);
    place.row(copy.closest('[style*="aspect-ratio"]') || copy);
  }

  const FIGURES = "figure.qv:not([data-ready])";
  const FRAMES = "iframe[data-outside-src]:not([data-asked])";
  const scan = (root) => {
    if (!root.querySelectorAll) return;
    root.querySelectorAll(FIGURES).forEach(mount);
    root.querySelectorAll(FRAMES).forEach(ask);
  };
  scan(document);
  new MutationObserver((records) => records.forEach((r) => r.addedNodes.forEach((n) => n.nodeType === 1 && (n.matches && n.matches(FIGURES) ? mount(n) : n.matches && n.matches(FRAMES) ? ask(n) : scan(n))))).observe(document.documentElement, { childList: true, subtree: true });
})();
`
  .replace('__CONSENT__', `${CONSENT_COOKIE}=v${CONSENT_VERSION}`)
  .replace('__THRESHOLD__', String(LECTURE_COMPLETE_THRESHOLD))
  .replace('__PARTS_MAX__', String(WATCHED_PARTS_MAX));
