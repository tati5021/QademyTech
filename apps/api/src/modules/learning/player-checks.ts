/**
 * qademy-checks.js: automatic checks of a lab's code (FR-LRN-011), loaded by the course player after js/player.js.
 *
 * A lab with checks gets a Check button in the editor's toolbar and a list of its checks under the instructions. Checking
 * runs what is in the editor once for each check, with the check's input, in a worker inside a sealed frame
 * (player-sealed.ts, NFR-004), stopped after CHECK_LIMITS.seconds. For an enrolled learner, what the program printed is
 * sent to the server, which compares it and completes the page when every check passes. In a preview, where nothing is
 * recorded, the browser compares.
 *
 * Python runs in Pyodide, C and C++ in the package's own interpreters, and JavaScript in the worker itself, with the
 * console format of the package's player: there is no page (document) in a check.
 */
import { CHECK_LIMITS, checkPasses } from '@qademy/shared';

export const PLAYER_CHECKS = String.raw`/* Qademy: checks a lab's code. Served by the API; see apps/api/src/modules/learning/player-checks.ts */
(() => {
  "use strict";
  const S = window.QADEMY_SITE, Q = window.QADEMY, sealed = window.__qademySealed;
  if (!S || !Q || !sealed) return;
  const LIMITS = __LIMITS__;
  const checkPasses = __CHECK_PASSES__;
  const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
  const LANG = { c: "c", cpp: "cpp", "c++": "cpp", js: "javascript", javascript: "javascript" }[String(Q.language || "python").toLowerCase()] || "python";
  const labs = new Map();
  Q.modules.forEach((m) => m.sections.forEach((s) => s.pages.forEach((p) => { if ((p.checks && p.checks.length) || p.moreChecks) labs.set(p.id, p); })));
  if (!labs.size) return;

  // ---------- the worker ----------
  // Runs INSIDE the sealed frame's worker (its text is copied there), so it can't use anything outside itself.
  function checkWorker() {
    const EOF_HELP = "The program asked for more input than this check gives.";
    const post = (m) => self.postMessage(m);
    const realTimeout = self.setTimeout.bind(self), realClear = self.clearTimeout.bind(self);
    let py = null, prelude = null;

    const loadPython = async (d) => {
      if (py) return;
      importScripts(d.pyodide + "pyodide.js");
      const p = await self.loadPyodide({ indexURL: d.pyodide });
      prelude = p.globals.get("dict")();
      p.runPython("import sys, os, types, importlib, tempfile\nPATH = list(sys.path)\nWORK = None", { globals: prelude });
      if (d.dbm) p.runPython(d.dbm, { globals: prelude });
      py = p;
    };
    // Each check starts afresh: an empty folder, a new main program, and no modules the program wrote.
    const FRESH = [
      "sys.stdout, sys.stderr, sys.stdin = sys.__stdout__, sys.__stderr__, sys.__stdin__",
      "for name, mod in list(sys.modules.items()):",
      "    if WORK and (getattr(mod, '__file__', None) or '').startswith(WORK):",
      "        del sys.modules[name]",
      "WORK = tempfile.mkdtemp()",
      "os.chdir(WORK)",
      "sys.path[:] = [WORK] + PATH",
      "importlib.invalidate_caches()",
      "MAIN = types.ModuleType('__main__')",
      "sys.modules['__main__'] = MAIN",
      "NS = MAIN.__dict__",
    ].join("\n");
    const pythonError = (err) => {
      if (err && err.type === "SystemExit") return null;
      const text = String((err && err.message) || err).trim();
      if (err && err.type === "EOFError") return EOF_HELP;
      const at = [...text.matchAll(/File "<exec>", line (\d+)/g)].pop();
      return text.split("\n").pop() + (at ? " (line " + at[1] + ")" : "");
    };

    self.onmessage = async (e) => {
      const d = e.data;
      let out = "", over = false;
      const done = (error, stop) => { if (!over) post({ id: d.id, t: "done", output: out, error: error || null, stop: !!stop }); };
      const write = (s) => {
        if (over) return;
        out += s;
        if (out.length > d.max) { out = out.slice(0, d.max); done("The program printed too much. Is there an endless loop?", true); over = true; }
      };
      const given = String(d.input || "").split(/\r?\n/);
      if (given[given.length - 1] === "") given.pop();
      let asked = 0, short = false;
      const next = () => { if (asked < given.length) return given[asked++]; short = true; return null; };

      if (d.lang === "python") {
        try { await loadPython(d); } catch (err) { return post({ id: d.id, t: "failed" }); }
        const text = new TextDecoder();
        py.setStdout({ write: (b) => { write(text.decode(b, { stream: true })); return b.length; } });
        py.setStderr({ write: (b) => b.length });
        py.setStdin({ stdin: () => { const v = next(); return v === null ? undefined : v + "\n"; } });
        try { await py.loadPackagesFromImports(d.code); } catch (_) { /* the import reports it */ }
        py.runPython(FRESH, { globals: prelude });
        const ns = prelude.get("NS");
        let error = null;
        post({ id: d.id, t: "start" });
        try { await py.runPythonAsync(d.code, { globals: ns }); } catch (err) { error = pythonError(err); }
        try { py.runPython("sys.stdout.flush()\nsys.__stdout__.flush()", { globals: prelude }); } catch (_) { /* the program closed it */ }
        ns.destroy();
        return done(error);
      }

      if (d.lang === "c" || d.lang === "cpp") {
        for (const f of d.lang === "cpp" ? ["cppinterp.js"] : ["cinterp.js", "cppinterp.js"]) {
          if (self.QadeC) break;
          try { importScripts(f); } catch (_) { /* not in this course */ }
        }
        if (!self.QadeC) return post({ id: d.id, t: "failed" });
        const file = d.lang === "cpp" ? "main.cpp" : "main.c";
        post({ id: d.id, t: "start" });
        try {
          const r = self.QadeC.run({ [file]: d.code }, { write: write, warn: () => {}, stderr: () => {}, stdin: next });
          const er = r && r.error;
          // "Stopped", for a program that took too many steps, comes with why in extra.
          return done(er ? er.message + (er.extra ? ": " + er.extra : "") + (er.line ? " (line " + er.line + ")" : "") : null, er && er.message === "Stopped");
        } catch (err) { return done(String((err && err.message) || err)); }
      }

      // JavaScript: a new worker for each check, so nothing is left from the one before.
      let format = (args) => args.map((v) => (typeof v === "string" ? v : JSON.stringify(v))).join(" ");
      if (d.format) { try { const own = new Function(d.format + "\nreturn fmtArgs;")(); format = (args) => own(args); } catch (_) { /* the simple one */ } }
      let error = null, indent = "";
      const fail = (err) => { error = error || (err && err.name ? err.name + ": " + err.message : String(err)); };
      const line = (...a) => write(indent + format(a).replace(/\n/g, "\n" + indent) + "\n");
      const quiet = () => {};
      const group = (...a) => { if (a.length) line(...a); indent += "  "; };
      self.console = { log: line, info: line, debug: line, dir: line, table: line, warn: quiet, error: quiet, trace: quiet, assert: quiet, clear: () => { out = ""; }, time: quiet, timeEnd: quiet, timeLog: quiet, count: quiet, countReset: quiet, group: group, groupCollapsed: group, groupEnd: () => { indent = indent.slice(2); } };
      self.window = self;
      self.prompt = () => next();
      self.alert = quiet;
      self.confirm = () => true;
      // The check ends when the timers the program set have run.
      const waiting = new Set();
      self.setTimeout = (fn, ms, ...a) => {
        const id = realTimeout(() => { waiting.delete(id); try { fn(...a); } catch (err) { fail(err); } }, ms);
        waiting.add(id);
        return id;
      };
      const realInterval = self.setInterval.bind(self), realStop = self.clearInterval.bind(self);
      self.setInterval = (fn, ms, ...a) => { const id = realInterval(() => { try { fn(...a); } catch (err) { fail(err); } }, ms); waiting.add(id); return id; };
      self.clearTimeout = self.clearInterval = (id) => { waiting.delete(id); realClear(id); realStop(id); };
      self.addEventListener("unhandledrejection", (ev) => { ev.preventDefault(); fail(ev.reason); });
      post({ id: d.id, t: "start" });
      const Program = Object.getPrototypeOf(async function () {}).constructor;
      try { await new Program(d.code)(); } catch (err) { fail(err); }
      do { await new Promise((r) => realTimeout(r, 5)); } while (waiting.size && !error);
      done(error);
    };
  }
  const SOURCE = "(" + checkWorker.toString() + ")();";

  // ---------- running the checks ----------
  let worker = null, seq = 0;
  const drop = () => { if (worker) worker.terminate(); worker = null; };
  // What the worker needs of the package's player: its console format, and its stand-in for Python's dbm.
  let parts = null;
  const playerParts = () => (parts = parts || fetch("js/player.js", { credentials: "same-origin" }).then((r) => (r.ok ? r.text() : "")).catch(() => "").then((text) => ({
    format: (/\/\*FMT-START\*\/([\s\S]*?)\/\*FMT-END\*\//.exec(text) || [])[1] || "",
    dbm: (/const DBM_FALLBACK = String\.raw\x60([\s\S]*?)\x60;/.exec(text) || [])[1] || "",
  })));

  /** Run the program once; resolves to { output, error }, rejects when the language can't be loaded. */
  const runOnce = async (code, input, status) => {
    const own = await playerParts();
    if (LANG === "javascript") drop();
    const w = (worker = worker || sealed.worker(SOURCE));
    const id = ++seq;
    return new Promise((resolve, reject) => {
      let timer = 0;
      const end = (how, value, stop) => { clearTimeout(timer); w.removeEventListener("message", hear); if (stop) drop(); how(value); };
      const hear = (e) => {
        const m = e.data;
        if (!m || m.id !== id) return;
        if (m.t === "start") {
          status("Checking\u2026");
          clearTimeout(timer);
          timer = setTimeout(() => end(resolve, { output: "", error: "Stopped: the program ran for more than " + LIMITS.seconds + " seconds. Is there an endless loop?", stopped: true }, true), LIMITS.seconds * 1000);
        } else if (m.t === "done") end(resolve, { output: String(m.output).slice(0, LIMITS.output), error: m.error ? String(m.error).slice(0, LIMITS.error) : null, stopped: !!m.stop }, !!m.stop);
        else if (m.t === "failed") end(reject, new Error(LANG === "python" ? "Python could not be loaded. Checking needs an internet connection." : "This course can't run code."), true);
      };
      w.addEventListener("message", hear);
      timer = setTimeout(() => end(reject, new Error("Your code could not be started. Check your connection and try again."), true), 90000);
      w.postMessage({ id: id, lang: LANG, code: code, input: input || "", max: LIMITS.output, pyodide: PYODIDE, format: own.format, dbm: own.dbm });
    });
  };

  /** Which checks passed: compared by the server for an enrolled learner, here in a preview. */
  const compare = async (page, runs) => {
    if (!S.enrolled) return { results: page.checks.map((c, i) => checkPasses(c, runs[i])) };
    const res = await fetch("checks", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ pageId: page.id, runs: runs }) })
      .catch(() => { throw new Error("Your results could not be sent. Check your connection and try again."); });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(typeof d.message === "string" ? d.message : "Your results could not be sent. Try again.");
    return d;
  };

  // ---------- what the learner sees ----------
  const style = document.createElement("style");
  style.textContent = [
    ".qc{margin-top:1.75em;padding:1em 1.25em;border:1px solid var(--line,#d1d5db);border-radius:10px;background:var(--surface,#fff)}",
    ".qc h2{margin-top:0}",
    ".qc-status{margin-left:.75em;font-weight:600}",
    ".qc-list{list-style:none;margin:1em 0 0;padding:0}",
    ".qc-item{margin:0;padding:.7em 0;border-top:1px solid var(--line,#d1d5db)}",
    ".qc-verdict{margin-left:.5em;font-weight:700}",
    ".qc-good{color:var(--ok,#15803d)}.qc-bad{color:var(--bad,#b91c1c)}",
    ".qc-label{display:block;margin-top:.5em;font-size:.85em;color:var(--muted,#5b6178)}",
    ".qc-text{font:13px/1.5 var(--mono,monospace);white-space:pre-wrap;overflow-wrap:anywhere;max-height:220px;overflow:auto;padding:.4em .7em;border-radius:6px;background:var(--out-bg,#f7fdfc)}",
  ].join("\n");
  document.head.appendChild(style);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const box = (into, label, text) => {
    const at = el("div", "qc-text", text || "(nothing)");
    at.tabIndex = 0;
    at.setAttribute("role", "group");
    at.setAttribute("aria-label", label);
    into.append(el("span", "qc-label", label), at);
  };
  const plural = (n, one) => n + " " + one + (n === 1 ? "" : "s");

  let busy = false;
  const button = el("button", "tool hidden", "\u2713 Check");
  button.type = "button";
  button.id = "btn-check";
  button.title = "Check your code";
  const runButton = document.getElementById("btn-run");
  if (runButton) runButton.after(button);

  const shownPage = () => labs.get(decodeURIComponent(location.hash.slice(1)));
  const solved = (page) => !!(S.enrolled && window.__qademyProgress && window.__qademyProgress.isDone(page.id));

  const draw = () => {
    const lesson = document.getElementById("lesson"), page = shownPage();
    const checks = (page && page.checks) || [];
    button.classList.toggle("hidden", !checks.length);
    if (!lesson || !page || !lesson.firstChild || lesson.querySelector(".qc")) return;
    const panel = el("section", "qc");
    panel.setAttribute("aria-labelledby", "qc-title");
    const title = el("h2", "", "Check your code");
    title.id = "qc-title";
    panel.append(title);
    if (checks.length) {
      panel.append(el("p", "", "Your program is run once for each check below. " + (S.enrolled ? "Pass them all to complete this page." : "This is a preview, so nothing is recorded.")));
      const go = el("button", "btn primary qc-go", "Check my code"), status = el("span", "qc-status", solved(page) ? "Solved" : "");
      go.type = "button";
      go.addEventListener("click", check);
      status.setAttribute("role", "status");
      const row = el("div");
      row.append(go, status);
      const list = el("ol", "qc-list");
      checks.forEach((c) => {
        const item = el("li", "qc-item");
        item.append(el("b", "", c.name || "Check"), el("span", "qc-verdict"));
        if (c.expected === undefined) item.append(el("span", "qc-label", "Hidden check: you only see whether it passes."));
        else {
          if (c.input) box(item, "Input", c.input);
          box(item, c.match === "contains" ? "Expected somewhere in the output" : "Expected output", c.expected);
        }
        item.append(el("div", "qc-got"));
        list.append(item);
      });
      panel.append(row, list);
    }
    if (page.moreChecks) panel.append(el("p", "", plural(page.moreChecks, "more check") + " for learners enrolled in the course."));
    lesson.append(panel);
  };

  async function check() {
    const page = shownPage(), editor = document.getElementById("code");
    if (busy || !page || !(page.checks || []).length || !editor) return;
    busy = true;
    button.disabled = true;
    const panel = document.querySelector("#lesson .qc");
    const status = panel.querySelector(".qc-status"), items = [...panel.querySelectorAll(".qc-item")];
    const say = (text, cls) => { status.textContent = text; status.className = "qc-status" + (cls ? " " + cls : ""); };
    panel.querySelector(".qc-go").disabled = true;
    items.forEach((item) => { item.querySelector(".qc-verdict").textContent = ""; item.querySelector(".qc-got").replaceChildren(); });
    panel.scrollIntoView({ block: "nearest" });
    const code = editor.value;
    try {
      say(LANG === "python" && !worker ? "Loading Python: the first check takes a few seconds\u2026" : "Checking\u2026");
      const runs = [];
      let stopped = false;
      for (const c of page.checks) {
        // A program that had to be stopped once isn't run again: each further check could take as long.
        const run = stopped ? { output: "", error: "Not run, because an earlier check had to be stopped." } : await runOnce(code, c.input, (t) => say(t));
        stopped = stopped || !!run.stopped;
        runs.push({ output: run.output, error: run.error });
      }
      const d = await compare(page, runs);
      const passed = d.results.filter(Boolean).length, all = passed === d.results.length;
      items.forEach((item, i) => {
        const ok = d.results[i], verdict = item.querySelector(".qc-verdict"), got = item.querySelector(".qc-got");
        verdict.textContent = ok ? "\u2713 Passed" : "\u2717 Not passed";
        verdict.className = "qc-verdict " + (ok ? "qc-good" : "qc-bad");
        if (ok || page.checks[i].expected === undefined) return;
        box(got, "Your output", runs[i].output);
        if (runs[i].error) got.append(el("p", "qc-bad", runs[i].error));
      });
      say(all ? "All checks passed" + (S.enrolled ? ": this page is complete." : ".") : passed + " of " + d.results.length + " checks passed.", all ? "qc-good" : "qc-bad");
      if (S.enrolled && window.__qademyProgress) window.__qademyProgress.apply(page.id, d);
    } catch (err) {
      say(String((err && err.message) || err), "qc-bad");
    } finally {
      busy = false;
      button.disabled = false;
      panel.querySelector(".qc-go").disabled = false;
    }
  }
  button.addEventListener("click", check);

  const start = () => {
    draw();
    const lesson = document.getElementById("lesson");
    if (lesson) new MutationObserver(draw).observe(lesson, { childList: true });
    window.addEventListener("hashchange", () => setTimeout(draw, 0));
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
`
  .replace('__LIMITS__', () => JSON.stringify(CHECK_LIMITS))
  .replace('__CHECK_PASSES__', () => checkPasses.toString());
