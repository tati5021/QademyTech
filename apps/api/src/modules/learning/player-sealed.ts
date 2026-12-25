/**
 * Running lesson code sealed off from Qademy (NFR-004).
 *
 * The course packages ran Python in the player's own page, and the Python and JavaScript of "Try it" boxes in a worker of
 * the site's own origin. Code in a lesson is written by its instructor, so it could have read and changed the account of
 * whoever pressed Run. As the site serves them, js/player.js and js/try-it.js run it through window.__qademySealed
 * instead: a frame with sandbox="allow-scripts allow-modals", which the browser gives an origin of its own, with no
 * cookies, no storage and no way to reach the page around it. (JavaScript, C and C++ lesson pages already ran like that.)
 *
 * The frame gets the code, and sends back what the program printed, which is shown as text only.
 */

/** From loading Python to the end of the run, in every version of js/player.js. The code that runs is the first group. */
const PLAYER_PYTHON =
  /await loadPython\(\);[\s\S]*?await pyodide\.runPythonAsync\(([\w.[\]]+), \{ globals: ns \}\);[\s\S]*?print\("\\n>>> Program finished\\n", "sys"\);/;
const TRY_IT_WORKER = /new Worker\(workerUrl\)/;

export const canSealPlayer = (source: string) => PLAYER_PYTHON.test(source);
export const canSealTryIt = (source: string) => TRY_IT_WORKER.test(source);

/** js/player.js with its Python sealed off. A player it doesn't know can't load Python at all, rather than run it open. */
export function sealPlayer(source: string): string {
  return source
    .replace(
      PLAYER_PYTHON,
      (_m, code: string) =>
        `if (!pyReady) $("py-status").textContent = "Loading Python (first run only)\\u2026";
      await window.__qademySealed.python({
        win: promptWin, code: ${code}, print: print, dbm: typeof DBM_FALLBACK === "undefined" ? "" : DBM_FALLBACK,
        tests: typeof TEST_RUNNER === "undefined" || !current || !/^(pytest|unittest)$/.test(current.runner) ? null
          : { script: TEST_RUNNER, runner: current.runner, file: current.file || "main", args: current.args || ["-v"], files: current.files || {} },
        ready: () => { pyReady = true; $("py-status").textContent = typeof READY === "undefined" ? "Python ready" : READY; },
      });
      print("\\n>>> Program finished\\n", "sys");`,
    )
    .replace(/\bloadPyodide\(|\bpyodide\.runPythonAsync\(/g, 'window.__qademySealed.refuse(');
}

/** js/try-it.js with its worker inside a sealed frame; one it doesn't know can't start a worker. */
export function sealTryIt(source: string): string {
  return source.replace(TRY_IT_WORKER, 'window.__qademySealed.worker(WORKER)').replace(/\bnew Worker\(/g, 'window.__qademySealed.refuse(');
}

/** qademy-sealed.js, loaded before js/player.js. */
export const PLAYER_SEALED = String.raw`/* Qademy: runs lesson code sealed off from the site. Served by the API; see apps/api/src/modules/learning/player-sealed.ts */
(() => {
  "use strict";
  const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";

  /** A sealed frame in a window, running boot (a function, as text). Messages wait until it is ready. */
  const sealed = (win, boot, onMessage) => {
    const el = win.document.createElement("iframe");
    el.setAttribute("sandbox", "allow-scripts allow-modals");
    el.setAttribute("title", "Runs your program");
    el.setAttribute("aria-hidden", "true");
    el.tabIndex = -1;
    el.style.cssText = "position:fixed;left:-10px;top:0;width:1px;height:1px;border:0";
    let waiting = [];
    const listen = (e) => {
      if (e.source !== el.contentWindow || !e.data) return;
      if (e.data.t !== "sealed-ready") return onMessage(e.data);
      const now = waiting || [];
      waiting = null;
      now.forEach((m) => el.contentWindow.postMessage(m, "*"));
    };
    win.addEventListener("message", listen);
    el.srcdoc = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Program</title></head><body><script>(' + boot.toString() + ")(" + JSON.stringify(PYODIDE) + ");<\/script></body></html>";
    win.document.body.appendChild(el);
    return {
      send: (m) => { if (waiting) waiting.push(m); else if (el.contentWindow) el.contentWindow.postMessage(m, "*"); },
      close: () => { win.removeEventListener("message", listen); el.remove(); },
    };
  };

  // ---------- lesson pages: Python ----------
  // Runs INSIDE the sealed frame (its text is copied there), so it can't use anything outside itself.
  function pythonFrame(PYODIDE) {
    const post = (t, text) => parent.postMessage({ t: t, text: text }, "*");
    let loading = null, prelude = null;
    const load = () => {
      loading = loading || new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = PYODIDE + "pyodide.js";
        s.onload = () => loadPyodide({ indexURL: PYODIDE }).then((py) => {
          py.setStdout({ batched: (t) => post("out", t + "\n") });
          py.setStderr({ batched: (t) => post("err", t + "\n") });
          py.setStdin({ stdin: () => { const v = prompt("Your program is asking for input:"); if (v !== null) post("sys", v + "\n"); return v === null ? "" : v; } });
          resolve(py);
        }).catch(reject);
        s.onerror = () => reject(new Error("offline"));
        document.head.appendChild(s);
      });
      loading.catch(() => { loading = null; });
      return loading;
    };
    addEventListener("message", async (e) => {
      if (e.source !== parent || !e.data || e.data.t !== "run") return;
      let py;
      try {
        py = await load();
        // A fresh start for every run (RN-02): the main program, in the home folder, with the original import path and no
        // stale copies of modules the learner wrote.
        if (!prelude) {
          prelude = py.globals.get("dict")();
          py.runPython("import sys, os, importlib, types\nHOME = os.getcwd()\nPATH = list(sys.path)", { globals: prelude });
          if (e.data.dbm) py.runPython(e.data.dbm, { globals: prelude });
        }
        py.runPython([
          "os.chdir(HOME)",
          "sys.path[:] = PATH",
          "for name, mod in list(sys.modules.items()):",
          "    where = [getattr(mod, '__file__', None) or ''] + [str(p) for p in (getattr(mod, '__path__', None) or [])]",
          "    if any(w.startswith(HOME) for w in where):",
          "        del sys.modules[name]",
          "importlib.invalidate_caches()",
          // A new __main__ module for each run, so that pickle and shelve find the learner's classes.
          "MAIN = types.ModuleType('__main__')",
          "sys.modules['__main__'] = MAIN",
          "NS = MAIN.__dict__",
        ].join("\n"), { globals: prelude });
      } catch (err) { return post("failed", String((err && err.message) || err)); }
      post("ready");
      const ns = prelude.get("NS");
      try {
        // Packages the program imports, such as sqlite3; if one can't be loaded, its import says so.
        try { await py.loadPackagesFromImports(e.data.code); } catch (_) { /* the import reports it */ }
        const T = e.data.tests;
        if (T) {
          // A page about testing: the learner's file is run by pytest or unittest, with the course's own script.
          prelude.set("FNAME", (T.file.startsWith("test_") ? T.file : "test_" + T.file) + ".py");
          prelude.set("SRC", e.data.code);
          prelude.set("RUNNER", T.runner);
          prelude.set("ARGS", py.toPy(T.args));
          prelude.set("EXTRA", py.toPy(T.files));
          if (T.runner === "pytest") await py.loadPackage("pytest"); // test files needn't import it
          await py.runPythonAsync(T.script, { globals: prelude });
        } else await py.runPythonAsync(e.data.code, { globals: ns });
      } catch (err) {
        // Only the useful end of the traceback.
        const msg = String((err && err.message) || err).split("\n");
        const i = msg.findIndex((l) => l.includes('File "<exec>"'));
        post("err", (i >= 0 ? ["Traceback (most recent call last):"].concat(msg.slice(i)) : msg).join("\n").replace(/<exec>/g, "main.py") + "\n");
      } finally { ns.destroy(); }
      post("done");
    });
    post("sealed-ready");
  }

  // One frame for each window that runs programs: the player, and its pop-out editor, so input() asks there.
  const pythons = new WeakMap();
  /** Run a program; resolves when it ends, rejects when Python can't be loaded. */
  const python = (o) => new Promise((resolve, reject) => {
    const win = o.win;
    let p = pythons.get(win);
    if (!p) {
      p = { job: null };
      p.frame = sealed(win, pythonFrame, (m) => p.job && p.job(m));
      pythons.set(win, p);
    }
    // The pop-out closed while its program ran.
    const watch = setInterval(() => { if (win.closed) end(resolve); }, 1000);
    const end = (how, value) => { clearInterval(watch); p.job = null; how(value); };
    p.job = (m) => {
      if (m.t === "out") o.print(String(m.text));
      else if (m.t === "err" || m.t === "sys") o.print(String(m.text), m.t);
      else if (m.t === "ready") o.ready();
      else if (m.t === "done") end(resolve);
      else if (m.t === "failed") { p.frame.close(); pythons.delete(win); end(reject, new Error(String(m.text))); }
    };
    p.frame.send({ t: "run", code: String(o.code), dbm: o.dbm, tests: o.tests || null });
  });

  // ---------- "Try it" boxes ----------
  // Runs INSIDE the sealed frame: a worker there has the frame's own origin.
  function workerFrame() {
    let w = null;
    const url = (text) => URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
    addEventListener("message", (e) => {
      if (e.source !== parent || !e.data) return;
      if (e.data.t === "sealed-start") {
        // The C and C++ interpreters come with the message: the frame has no session to fetch them with.
        const libs = {};
        for (const name in e.data.libs) libs[name] = url(e.data.libs[name]);
        w = new Worker(url("{ const L = " + JSON.stringify(libs) + ", load = self.importScripts.bind(self); self.importScripts = (...u) => load(...u.map((x) => L[String(x).split('/').pop()] || x)); }\n" + e.data.source));
        w.onmessage = (m) => parent.postMessage(m.data, "*");
      } else if (w) w.postMessage(e.data);
    });
    parent.postMessage({ t: "sealed-ready" }, "*");
  }
  const text = (path) => fetch(new URL(path, document.baseURI), { credentials: "same-origin" }).then((r) => (r.ok ? r.text() : null)).catch(() => null);
  /** What js/try-it.js uses of a Worker, with the worker inside a sealed frame. */
  const worker = (source) => {
    const listeners = new Set();
    const frame = sealed(window, workerFrame, (data) => listeners.forEach((fn) => fn({ data: data })));
    let started = null, closed = false;
    const start = async (lang) => {
      const libs = {};
      for (const f of lang === "cpp" ? ["cppinterp.js"] : lang === "c" ? ["cinterp.js", "cppinterp.js"] : []) {
        const t = await text("js/" + f);
        if (t !== null) libs[f] = t;
      }
      if (!closed) frame.send({ t: "sealed-start", source: source, libs: libs });
    };
    return {
      postMessage: (m) => { started = started || start(m.lang); started.then(() => { if (!closed) frame.send(m); }); },
      addEventListener: (type, fn) => { if (type === "message") listeners.add(fn); },
      removeEventListener: (type, fn) => listeners.delete(fn),
      terminate: () => { closed = true; frame.close(); },
    };
  };

  const refuse = () => { throw new Error("This player can't run code sealed off from the site."); };
  window.__qademySealed = Object.freeze({ python: python, worker: worker, refuse: refuse });
})();
`;
