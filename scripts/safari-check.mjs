// Native Safari smoke test. Requires the user's existing Safari WebDriver permission.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const origin = process.env.FRACTAL_URL ?? "http://127.0.0.1:3100";
const port = process.env.FRACTAL_SAFARI_PORT ?? "5116";
const driverURL = "http://127.0.0.1:" + port;
const driver = spawn("/usr/bin/safaridriver", ["--port", port], {
  stdio: "inherit",
});
let session;

async function command(path, body, method = "POST") {
  const response = await fetch(driverURL + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const { value } = await response.json();
  if (!response.ok || value?.error)
    throw Error(value?.message ?? response.statusText);
  return value;
}

async function evaluate(script) {
  return command("/session/" + session + "/execute/sync", { script, args: [] });
}

async function waitFor(script) {
  for (let i = 0; i < 80; i++) {
    const value = await evaluate(script);
    if (value) return value;
    await delay(100);
  }
  throw Error("Timed out waiting for " + script);
}

try {
  let available = false;
  for (let i = 0; i < 30; i++) {
    if (driver.exitCode !== null)
      throw Error(
        "safaridriver exited. Check the port and Safari WebDriver permission.",
      );
    try {
      available = (await fetch(driverURL + "/status")).ok;
    } catch {
      /* driver starting */
    }
    if (available) break;
    await delay(150);
  }
  assert(available, "safaridriver did not start");
  const created = await command("/session", {
    capabilities: { alwaysMatch: { browserName: "safari" } },
  });
  session = created.sessionId;
  await command("/session/" + session + "/url", { url: origin + "/gallery" });
  const urls = await waitFor(
    `const links = [...new Set(Array.from(document.querySelectorAll('a[href*="/explore?"]'), a=>a.href))]; return links.length >= 3 && links;`,
  );
  const stats =
    "return document.querySelector('[data-testid=fractal-canvas]')?.fractalDiagnostics?.()";
  const results = [];
  for (const url of urls) {
    await command("/session/" + session + "/url", { url });
    await waitFor(stats + "?.frames > 0");
    await delay(350);
    const view = await evaluate(stats);
    await delay(600);
    assert.equal(
      (await evaluate(stats)).frames,
      view.frames,
      "Idle Safari draw",
    );
    results.push(view);
  }
  console.log(
    JSON.stringify(
      {
        browser: created.capabilities.browserName,
        version: created.capabilities.browserVersion,
        galleryViews: results,
      },
      null,
      2,
    ),
  );
} finally {
  if (session)
    await command("/session/" + session, undefined, "DELETE").catch(
      console.error,
    );
  driver.kill();
}
