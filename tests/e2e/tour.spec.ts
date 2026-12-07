import { expect, test } from "@playwright/test";
import { destinations } from "../../src/config/destinations";
import { defaultView, viewLink } from "../../src/config/view";
import { MIN_WIDTH } from "../../src/engine/camera";
import type { Surface } from "../../src/components/canvas";

test("playback is opt-in, suspends when hidden, and resumes without catching up", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Explore the infinite" }).click();
  const canvas = page.getByTestId("fractal-canvas");
  const stats = () =>
    canvas.evaluate((el) => (el as Surface).fractalDiagnostics!());
  const start = page.getByRole("button", { name: "Play continuous zoom" });
  await expect(start).toBeEnabled();
  expect((await stats()).tourSeconds).toBe(0);
  await canvas.focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Pause zoom" })).toBeVisible();
  await expect
    .poll(async () => (await stats()).tourSeconds)
    .toBeGreaterThan(0.15);

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const hidden = await stats();
  expect(hidden.playback).toBe("suspended");
  await page.waitForTimeout(650);
  expect(await stats()).toMatchObject({
    frames: hidden.frames,
    tourSeconds: hidden.tourSeconds,
  });
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect
    .poll(async () => (await stats()).tourSeconds)
    .toBeGreaterThan(hidden.tourSeconds);
  expect((await stats()).tourSeconds - hidden.tourSeconds).toBeLessThan(0.6);

  await page.getByRole("button", { name: "Pause zoom" }).click();
  const resume = page.getByRole("button", { name: "Resume zoom" });
  await expect(resume).toBeVisible();
  await expect.poll(async () => (await stats()).scale).toBe(1);
  const paused = await stats();
  await page.waitForTimeout(400);
  expect(await stats()).toMatchObject({
    frames: paused.frames,
    tourSeconds: paused.tourSeconds,
    playback: "paused",
  });
  await resume.click();
  await expect
    .poll(async () => (await stats()).tourSeconds)
    .toBeGreaterThan(paused.tourSeconds);

  await canvas.evaluate((el) => {
    const extension = (el as Surface)
      .getContext("webgl2")!
      .getExtension("WEBGL_lose_context")!;
    extension.loseContext();
    setTimeout(() => extension.restoreContext(), 350);
  });
  await expect(canvas).toHaveAttribute("data-status", "lost");
  const lost = await stats();
  expect(lost.playback).toBe("suspended");
  await expect(canvas).toHaveAttribute("data-status", "ready");
  await expect
    .poll(async () => (await stats()).tourSeconds)
    .toBeGreaterThan(lost.tourSeconds);
});

test("reports a manual zoom limit and skips redundant draws", async ({
  page,
}) => {
  await page.goto(
    viewLink({
      ...defaultView,
      camera: { ...defaultView.camera, width: String(MIN_WIDTH) },
    }),
  );
  const canvas = page.getByTestId("fractal-canvas");
  const stats = () =>
    canvas.evaluate((el) => (el as Surface).fractalDiagnostics!());
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeDisabled();
  await expect(page.getByText("Manual zoom limit reached.")).toBeVisible();
  const before = await stats();
  await canvas.focus();
  await page.keyboard.press("+");
  await page.waitForTimeout(400);
  expect((await stats()).frames).toBe(before.frames);
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeEnabled();
});

for (const chart of [
  { title: "Fractal Studio", url: "/explore" },
  ...destinations.map(({ title, view }) => ({ title, url: viewLink(view) })),
]) {
  test(`${chart.title} matches its WebGL samples and freezes an in-progress handoff`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 480, height: 400 });
    await page.addInitScript(() => {
      const schedule = window.requestAnimationFrame;
      window.requestAnimationFrame = (callback) =>
        schedule((now) => {
          callback(now * 12);
          const canvas = document.querySelector<Surface>("canvas");
          const sample = canvas?.fractalDiagnostics?.();
          if (
            !sample ||
            sample.playback !== "playing" ||
            sample.handoffs ||
            sample.blend < 0.4
          )
            return;
          const button = [...document.querySelectorAll("button")].find(
            (b) => b.textContent?.trim() === "Pause zoom",
          );
          if (!document.body.dataset.checkedHandoff && button) {
            document.body.dataset.checkedHandoff = "true";
            button.click();
          }
        });
    });
    await page.goto(chart.url);
    await expect(
      page.getByRole("heading", { name: chart.title }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Zoom in" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Zoom out" })).toHaveCount(0);
    await page.getByRole("button", { name: "Play continuous zoom" }).click();
    const resume = page.getByRole("button", { name: "Resume zoom" });
    await expect(resume).toBeVisible({ timeout: 20_000 });

    const canvas = page.getByTestId("fractal-canvas");
    const stats = () =>
      canvas.evaluate((el) => (el as Surface).fractalDiagnostics!());
    const paused = await stats();
    expect(paused).toMatchObject({
      blending: true,
      handoffs: 0,
      precision: "perturbation",
    });
    expect(paused.blend).toBeGreaterThanOrEqual(0.4);
    expect(paused.blend).toBeLessThan(0.7);
    await expect.poll(async () => (await stats()).scale).toBe(1);
    const match = await canvas.evaluate((el) => {
      const target = el as Surface;
      const gl = target.getContext("webgl2")!;
      const program = gl.getParameter(gl.CURRENT_PROGRAM);
      const blend = gl.getUniformLocation(program, "blend")!;
      const value = gl.getUniform(program, blend);
      const { width, height } = target;
      const capture = (mix: number) => {
        gl.uniform1f(blend, mix);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const pixels = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return pixels;
      };
      const outgoing = capture(0);
      const incoming = capture(1);
      gl.uniform1f(blend, value);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      let error = 0;
      let bright = 0;
      let dark = 0;
      for (let i = 0; i < outgoing.length; i += 4) {
        error += Math.abs(outgoing[i] - incoming[i]);
        error += Math.abs(outgoing[i + 1] - incoming[i + 1]);
        error += Math.abs(outgoing[i + 2] - incoming[i + 2]);
        bright += Number(outgoing[i + 1] > 85);
        dark += Number(outgoing[i + 1] < 40);
      }
      return { error: error / (3 * width * height), bright, dark };
    });
    expect(match.error).toBeLessThan(3);
    expect(match.bright).toBeGreaterThan(100);
    expect(match.dark).toBeGreaterThan(100);
    const refined = await stats();
    await page.waitForTimeout(350);
    expect(await stats()).toMatchObject({
      frames: refined.frames,
      blend: paused.blend,
      zoomOctaves: paused.zoomOctaves,
    });

    await resume.click();
    await expect.poll(async () => (await stats()).handoffs).toBeGreaterThan(0);
    expect((await stats()).zoomOctaves).toBeGreaterThan(paused.zoomOctaves);
  });
}
