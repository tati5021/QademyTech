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
 *  - the place in each video and the chosen speed and captions are remembered in this browser.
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
    ".qv button,.qv select{flex:none;background:rgba(255,255,255,.12);color:#fff;border:1px solid rgba(255,255,255,.25);border-radius:6px;height:30px;padding:0 8px;font:inherit;cursor:pointer}",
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

  function mount(fig) {
    if (fig.dataset.ready) return;
    fig.dataset.ready = "1";
    if (!document.getElementById("qv-style")) document.head.appendChild(el("style", { id: "qv-style" }, CSS));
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
    const posKey = "pos:" + src;
    let lastSaved = 0;
    const savePos = () => {
      if (!isFinite(video.duration)) return;
      const nearEnd = video.currentTime > video.duration - 2; // finished: start again next time
      store.set(posKey, nearEnd ? 0 : Math.floor(video.currentTime));
    };
    video.addEventListener("timeupdate", () => { if (Math.abs(video.currentTime - lastSaved) >= 5) { lastSaved = video.currentTime; savePos(); } });
    video.addEventListener("pause", savePos);
    video.addEventListener("ended", savePos);
    video.addEventListener("loadedmetadata", () => {
      const at = store.get(posKey, 0);
      if (at >= 2 && at < video.duration - 2) { video.currentTime = at; fig.dataset.resumed = String(at); }
    }, { once: true });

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
    const setCaptions = (lang) => {
      tracks().forEach((t) => (t.mode = t.language === lang ? "showing" : "disabled"));
      captions.value = tracks().some((t) => t.language === lang) ? lang : "off";
      store.set("captions", captions.value);
    };
    const offerCaptions = () => {
      const list = tracks();
      if (!list.length) return;
      captions.innerHTML = "";
      captions.appendChild(el("option", { value: "off" }, "Captions off"));
      list.forEach((t) => captions.appendChild(el("option", { value: t.language }, t.label || t.language)));
      captions.hidden = false;
      setCaptions(store.get("captions", "off"));
    };
    captions.addEventListener("change", () => setCaptions(captions.value));
    offerCaptions();
    const lastCaptions = () => { const l = tracks(); return (l.find((t) => t.language === store.get("lastCaptions", "")) || l[0] || {}).language; };
    const toggleCaptions = () => {
      if (!tracks().length) return;
      if (captions.value === "off") setCaptions(lastCaptions());
      else { store.set("lastCaptions", captions.value); setCaptions("off"); }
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
    video.addEventListener("error", failed);

    // HLS goes through hls.js wherever Media Source Extensions work (every current desktop browser and Android), so the
    // quality menu is there too; browsers that play HLS themselves (Chrome 141+, Safari) give no say over the quality.
    // Where hls.js can't run (Safari on iPhone), the browser plays the stream itself.
    const native = () => (video.canPlayType("application/vnd.apple.mpegurl") ? video.load() : say("This browser cannot play this video."));
    if (kind === "hls") {
      loadHls().then((Hls) => {
        if (!Hls.isSupported()) return native();
        video.querySelectorAll("source").forEach((s) => s.remove());
        const hls = new Hls({ capLevelToPlayerSize: false });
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

  const scan = (root) => (root.querySelectorAll ? root.querySelectorAll("figure.qv:not([data-ready])").forEach(mount) : null);
  scan(document);
  new MutationObserver((records) => records.forEach((r) => r.addedNodes.forEach((n) => n.nodeType === 1 && (n.matches && n.matches("figure.qv") ? mount(n) : scan(n))))).observe(document.documentElement, { childList: true, subtree: true });
})();
`;
