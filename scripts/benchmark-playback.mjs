import { createServer, request } from "node:http";
import assert from "node:assert/strict";
import os from "node:os";
import { chromium } from "@playwright/test";

const app = new URL(process.env.FRACTAL_URL ?? "http://127.0.0.1:3100");
const duration = Number(process.env.FRACTAL_TOUR_MS ?? 900_000);
const nativeSafari = process.argv.includes("--safari");
const size = { width: 1280, height: 800 };
assert(Number.isFinite(duration) && duration >= 1000, "Use at least 1000 ms");

async function probe(duration) {
  const label = document.querySelector("output");
  const mark = (message) => {
    label.textContent = message;
  };
  const send = (body) =>
    fetch("/_playback-result", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  try {
    const iframe = document.querySelector("iframe");
    const frame = iframe.contentWindow;
    const doc = frame.document;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    let canvas;
    for (let retry = 0; retry < 100; retry++) {
      canvas = doc.querySelector("canvas[data-status=ready]");
      if (canvas) break;
      await wait(100);
    }
    if (!canvas) throw Error("The explorer did not initialize.");

    const stats = () => canvas.fractalDiagnostics();
    const gl = canvas.getContext("webgl2");
    const rendererInfo = gl.getExtension("WEBGL_debug_renderer_info");
    const adapter = rendererInfo
      ? gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL)
      : "unavailable";
    const retained = { Programs: 0, Textures: 0, Buffers: 0, Framebuffers: 0 };
    const proto = frame.WebGL2RenderingContext.prototype;
    for (const resource of Object.keys(retained)) {
      const kind = resource.slice(0, -1);
      const create = proto["create" + kind];
      const remove = proto["delete" + kind];
      const allocated = new Set();
      proto["create" + kind] = function (...args) {
        const value = create.apply(this, args);
        if (value) allocated.add(value);
        retained[resource] = allocated.size;
        return value;
      };
      proto["delete" + kind] = function (...args) {
        allocated.delete(args[0]);
        retained[resource] = allocated.size;
        return remove.apply(this, args);
      };
    }

    const toggle = () =>
      [...doc.querySelectorAll("button")].find((b) =>
        /^(Play continuous zoom|Pause zoom|Resume zoom)$/.test(
          b.textContent.trim(),
        ),
      );
    toggle().click();
    const start = performance.now();
    const rows = {};
    const allocationsAtHandoff = [];
    let frames = stats().frames;
    let lastHandoff = 0;
    let lastOctaves = 0;
    await new Promise((resolve, reject) => {
      const collect = (now) => {
        if (document.hidden || doc.hidden) {
          reject(
            Error("The benchmark tab was backgrounded during measurement."),
          );
          return;
        }
        const sample = stats();
        if (sample.frames !== frames && sample.frameInterval) {
          if (sample.zoomOctaves < lastOctaves) {
            reject(Error("Playback moved backwards."));
            return;
          }
          lastOctaves = sample.zoomOctaves;
          const phase = sample.blending ? "handoff" : "descent";
          const row = (rows[phase] ??= {
            intervals: [],
            maxPixels: 0,
            minPixels: Infinity,
          });
          row.intervals.push(sample.frameInterval);
          const pixels = sample.width * sample.height;
          row.maxPixels = Math.max(row.maxPixels, pixels);
          row.minPixels = Math.min(row.minPixels, pixels);
          frames = sample.frames;
        }
        if (sample.handoffs > lastHandoff) {
          allocationsAtHandoff.push({ ...retained });
          lastHandoff = sample.handoffs;
          fetch("/_playback-progress", {
            method: "POST",
            body: JSON.stringify({
              handoffs: lastHandoff,
              seconds: Math.round((now - start) / 1000),
              fps: Object.fromEntries(
                Object.entries(rows).map(([key, row]) => [
                  key,
                  Math.round(
                    (1000 * row.intervals.length) /
                      row.intervals.reduce(
                        (sum, interval) => sum + interval,
                        0,
                      ),
                  ),
                ]),
              ),
            }),
          }).catch(() => {});
        }
        if (now - start >= duration) resolve();
        else {
          if (
            Math.floor((now - start) / 1000) !==
            Math.floor((now - start - 17) / 1000)
          )
            mark(
              "Measuring playback · " +
                Math.floor((now - start) / 1000) +
                " s · " +
                (sample.blending ? "handoff" : "descent"),
            );
          requestAnimationFrame(collect);
        }
      };
      requestAnimationFrame(collect);
    });

    const onPause = stats();
    toggle().click();
    await wait(500);
    const pauseStart = stats().frames;
    await wait(600);
    const pausedExtraFrames = stats().frames - pauseStart;

    toggle().click();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    Object.defineProperty(doc, "hidden", { configurable: true, value: true });
    doc.dispatchEvent(new Event("visibilitychange"));
    const hiddenStart = stats().frames;
    await wait(600);
    const hiddenExtraFrames = stats().frames - hiddenStart;
    Reflect.deleteProperty(doc, "hidden");
    doc.dispatchEvent(new Event("visibilitychange"));
    toggle().click();

    const cadence = Object.fromEntries(
      Object.entries(rows).map(([key, row]) => {
        const { intervals, minPixels, maxPixels } = row;
        intervals.sort((a, b) => a - b);
        const mean =
          intervals.reduce((total, n) => total + n, 0) / intervals.length;
        const p95 = intervals[Math.ceil(intervals.length * 0.95) - 1];
        return [
          key,
          {
            frames: intervals.length,
            meanFps: +(1000 / mean).toFixed(1),
            p95Ms: +p95.toFixed(2),
            minPixels,
            maxPixels,
          },
        ];
      }),
    );
    await send({
      browser: navigator.userAgent,
      adapter,
      dpr: frame.devicePixelRatio,
      durationMs: duration,
      playbackSeconds: onPause.tourSeconds,
      handoffs: onPause.handoffs,
      precision: onPause.precision,
      cadence,
      allocationsAtHandoff,
      retained,
      pausedExtraFrames,
      hiddenExtraFrames,
    });
    mark("Playback measurement complete.");
  } catch (error) {
    mark(error.message);
    await send({ error: error.message });
  }
}

let report;
const completed = new Promise((resolve) => {
  report = resolve;
});
const server = createServer((req, res) => {
  if (
    (req.url === "/_playback-result" || req.url === "/_playback-progress") &&
    req.method === "POST"
  ) {
    let raw = "";
    req.setEncoding("utf8").on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      res.end("ok");
      if (req.url === "/_playback-progress") console.log(raw);
      else report(JSON.parse(raw));
    });
  } else if (req.url === "/_playback-benchmark") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(`<!doctype html><title>Fractal playback benchmark</title>
<style>body{margin:0}iframe{display:block;border:0}output{position:fixed;right:12px;top:60px;background:#090f19;color:white;padding:8px;font:14px system-ui;border-radius:8px}</style>
<iframe title="Fractal Studio" width="${size.width}" height="${size.height}"></iframe>
<output>Starting playback measurement…</output>
<script>
  const frame = document.querySelector("iframe");
  frame.addEventListener("load", () => (${probe})(${duration}), { once: true });
  frame.src = "/explore";
</script>`);
  } else {
    const path = new URL(req.url, app);
    const upstream = request(
      {
        hostname: app.hostname,
        port: app.port,
        path: path.pathname + path.search,
      },
      (response) => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      },
    );
    upstream.on("error", () =>
      res.writeHead(502).end("Start the production app first."),
    );
    upstream.end();
  }
});

let browser;
let timeout;
try {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}/_playback-benchmark`;
  console.log(url);
  if (!nativeSafari) {
    browser = await chromium.launch({ channel: "chrome", headless: false });
    const page = await browser.newPage({
      viewport: size,
      deviceScaleFactor: 2,
    });
    await page.goto(url);
  }
  timeout = setTimeout(
    () => report({ error: "The browser did not report a result." }),
    duration + 120_000,
  );
  const result = await completed;
  console.log(
    JSON.stringify(
      {
        host: os.cpus()[0].model,
        memoryGiB: os.totalmem() / 2 ** 30,
        ...result,
      },
      null,
      2,
    ),
  );
  assert(!result.error, result.error);
  assert.equal(
    result.pausedExtraFrames,
    0,
    "Paused playback continued drawing",
  );
  assert.equal(result.hiddenExtraFrames, 0, "Hidden playback submitted a draw");
  if (duration >= 25_000) {
    assert(result.handoffs > 0, "No handoff completed");
    assert(result.cadence.descent?.meanFps >= 57, "Descent fell below 57 FPS");
    assert(result.cadence.handoff?.meanFps >= 30, "Handoff fell below 30 FPS");
    assert(
      result.allocationsAtHandoff.every((handoff) =>
        Object.keys(handoff).every(
          (resource) => handoff[resource] === result.retained[resource],
        ),
      ),
      "WebGL allocations grew across handoffs",
    );
  }
} finally {
  clearTimeout(timeout);
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
