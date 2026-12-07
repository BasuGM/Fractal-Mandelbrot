import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import os from "node:os";
import { setTimeout as delay } from "node:timers/promises";

const origin = process.env.FRACTAL_URL ?? "http://127.0.0.1:3100";
const duration = Number(process.env.FRACTAL_BENCH_MS ?? 4000);
assert(
  Number.isFinite(duration) && duration >= 1000,
  "Use at least 1000 ms per gesture",
);
const viewport = { width: 1280, height: 800 };
const selector = '[data-testid="fractal-canvas"]';
const browser = await chromium.launch({
  channel: "chrome",
  headless: process.env.FRACTAL_HEADLESS === "1",
  ignoreDefaultArgs: [
    "--disable-renderer-backgrounding",
    "--disable-background-timer-throttling",
  ],
});
const context = await browser.newContext({
  viewport,
  deviceScaleFactor: 2,
  reducedMotion: "reduce",
});
const page = await context.newPage();
const canvas = page.locator(selector);
const snapshot = () =>
  canvas.evaluate((element) => element.fractalDiagnostics());
const report = {
  browser: "Google Chrome " + browser.version(),
  host: {
    arch: os.arch(),
    cpu: os.cpus()[0].model,
    memoryGiB: os.totalmem() / 2 ** 30,
    os: os.release(),
  },
  viewport,
  emulatedDpr: 2,
  gestureDurationMs: duration,
  headless: process.env.FRACTAL_HEADLESS === "1",
  scenarios: {},
};

async function ready() {
  await page.waitForFunction(
    (s) => document.querySelector(s)?.fractalDiagnostics?.()?.frames > 0,
    selector,
  );
}

function summary(samples) {
  if (!samples.length) return null;
  const sorted = samples.slice().sort((a, b) => a - b);
  const quantile = (p) => sorted[Math.ceil(sorted.length * p) - 1];
  const round = (v) => Math.round(v * 100) / 100;
  return {
    samples: sorted.length,
    mean: round(sorted.reduce((a, b) => a + b, 0) / sorted.length),
    median: round(quantile(0.5)),
    p95: round(quantile(0.95)),
  };
}

async function gesture(kind) {
  const bounds = await canvas.boundingBox();
  const x = Math.round(bounds.x + bounds.width * 0.58);
  const y = Math.round(bounds.y + bounds.height * 0.47);
  await page.mouse.move(x, y);
  const before = await snapshot();
  await canvas.evaluate((element) => {
    // Poll only in the benchmark. The application's idle scheduler stays observable.
    let previous = element.fractalDiagnostics().frames;
    const rows = [];
    let request;
    function sample() {
      const d = element.fractalDiagnostics();
      if (d.frames !== previous) {
        rows.push({ ...d });
        previous = d.frames;
      }
      request = requestAnimationFrame(sample);
    }
    request = requestAnimationFrame(sample);
    window.endFractalSampling = () => {
      cancelAnimationFrame(request);
      return rows;
    };
  });
  if (kind === "pan") {
    await canvas.evaluate((element) =>
      element.addEventListener(
        "pointerdown",
        (event) => {
          window.benchmarkPointerId = event.pointerId;
        },
        { once: true },
      ),
    );
    await page.mouse.down();
  }
  // Generate input in-page at display cadence. A WebDriver round-trip per movement
  // would measure driver latency as part of the application's render interval.
  const inputIntervals = await canvas.evaluate(
    (element, options) =>
      new Promise((resolve) => {
        const intervals = [];
        let start, last;
        function step(now) {
          start ??= now;
          if (last !== undefined) intervals.push(now - last);
          last = now;
          const seconds = (now - start) / 1000;
          if (options.kind === "pan") {
            element.dispatchEvent(
              new PointerEvent("pointermove", {
                pointerId: window.benchmarkPointerId,
                pointerType: "mouse",
                isPrimary: true,
                buttons: 1,
                bubbles: true,
                cancelable: true,
                clientX: options.x + 95 * Math.sin(2 * seconds),
                clientY: options.y + 42 * Math.sin(3 * seconds),
              }),
            );
          } else {
            element.dispatchEvent(
              new WheelEvent("wheel", {
                bubbles: true,
                cancelable: true,
                clientX: options.x,
                clientY: options.y,
                deltaY: Math.floor(seconds) % 2 === 0 ? -7 : 7,
              }),
            );
          }
          if (now - start >= options.duration) resolve(intervals);
          else requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      }),
    { kind, x, y, duration },
  );
  if (kind === "pan") await page.mouse.up();
  const rows = await page.evaluate(() => window.endFractalSampling());
  const active = rows.filter((row) => row.interacting && row.frameInterval > 0);
  assert(active.length > 0, "No active frames were sampled during " + kind);
  await delay(850);
  const after = await snapshot();
  const qualityStates = [
    ...new Set(
      rows.map(
        (r) => r.width + "×" + r.height + " @ " + r.iterations + " iterations",
      ),
    ),
  ];
  return {
    frames: after.frames - before.frames,
    intervalMs: summary(active.map((row) => row.frameInterval)),
    inputIntervalMs: summary(inputIntervals),
    cpuSubmitMs: summary(active.map((row) => row.cpuMs)),
    qualityStates,
    settled: after,
  };
}

try {
  await page.goto(origin + "/gallery");
  const overview = await page
    .getByRole("link")
    .filter({
      has: page.getByRole("heading", {
        name: "Mandelbrot overview",
        exact: true,
      }),
    })
    .getAttribute("href");
  const manual = new URL(overview, origin);
  const configuration = JSON.parse(manual.searchParams.get("view"));
  configuration.camera = { re: "-0.65", im: "0", width: "3.6" };
  configuration.iterations = 240;
  manual.searchParams.set("view", JSON.stringify(configuration));
  await page.goto(manual.href);
  await ready();
  await delay(500);
  report.adapter = await canvas.evaluate((element) => {
    const gl = element.getContext("webgl2");
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unavailable";
  });
  report.scenarios.overview = await snapshot();
  report.scenarios.pan = await gesture("pan");
  report.scenarios.zoom = await gesture("zoom");
  const idleStart = await snapshot();
  await delay(1200);
  const idleEnd = await snapshot();
  report.scenarios.idle = {
    milliseconds: 1200,
    extraFrames: idleEnd.frames - idleStart.frames,
  };
  assert.equal(
    idleEnd.frames,
    idleStart.frames,
    "Renderer kept issuing draws while idle",
  );

  const other = await context.newPage();
  await other.bringToFront();
  const realBackground = await page.evaluate(() => document.hidden);
  if (!realBackground) {
    await page.evaluate(() => {
      Object.defineProperties(document, {
        hidden: { configurable: true, value: true },
        visibilityState: { configurable: true, value: "hidden" },
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
  }
  const hiddenStart = await snapshot();
  await canvas.evaluate((element) =>
    element.dispatchEvent(
      new WheelEvent("wheel", {
        deltaY: -30,
        clientX: 240,
        clientY: 220,
        cancelable: true,
        bubbles: true,
      }),
    ),
  );
  await delay(600);
  const hiddenEnd = await snapshot();
  report.scenarios.hidden = {
    visibility: realBackground ? "browser" : "simulated",
    milliseconds: 600,
    extraFrames: hiddenEnd.frames - hiddenStart.frames,
  };
  assert.equal(
    hiddenEnd.frames,
    hiddenStart.frames,
    "Hidden canvas submitted a draw",
  );
  if (!realBackground) {
    await page.evaluate(() => {
      delete document.hidden;
      delete document.visibilityState;
      document.dispatchEvent(new Event("visibilitychange"));
    });
  }
  await other.close();
  await page.bringToFront();

  await page.setViewportSize({ width: 920, height: 650 });
  await page.waitForFunction(
    ({ s, w }) => document.querySelector(s)?.fractalDiagnostics().width !== w,
    { s: selector, w: idleStart.width },
  );
  report.scenarios.resized = await snapshot();

  const lost = await canvas.evaluate((element) => {
    const ext = element
      .getContext("webgl2")
      ?.getExtension("WEBGL_lose_context");
    if (!ext) return false;
    window.fractalDidRestore = false;
    element.addEventListener(
      "webglcontextlost",
      () => setTimeout(() => ext.restoreContext(), 150),
      { once: true },
    );
    element.addEventListener(
      "webglcontextrestored",
      () => {
        window.fractalDidRestore = true;
      },
      { once: true },
    );
    ext.loseContext();
    return true;
  });
  if (lost) {
    await page.waitForFunction(() => window.fractalDidRestore);
    await page.waitForFunction(
      ({ selector, before }) =>
        document.querySelector(selector).fractalDiagnostics().frames > before,
      { selector, before: report.scenarios.resized.frames },
    );
    await delay(400);
    report.scenarios.contextRecovery = await snapshot();
  } else report.scenarios.contextRecovery = "WEBGL_lose_context unavailable";

  await page.setViewportSize(viewport);
  await page.goto(origin + "/gallery");
  const urls = await page
    .locator('a[href*="/explore?"]')
    .evaluateAll((links) => [...new Set(links.map((link) => link.href))]);
  assert(
    urls.length >= 3,
    "Gallery should offer three different configured destinations",
  );
  report.scenarios.gallery = [];
  for (const url of urls) {
    await page.goto(url);
    await ready();
    await delay(400);
    report.scenarios.gallery.push({
      location: new URL(url).pathname + new URL(url).search,
      settled: await snapshot(),
    });
  }
} finally {
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
}
