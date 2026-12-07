import { test, expect, type Locator } from "@playwright/test";
import { destinations } from "../../src/config/destinations";
import { defaultView, deserialize, viewLink } from "../../src/config/view";
import type { Surface } from "../../src/components/canvas";
const ready = async (canvas: Locator) =>
  expect(canvas).toHaveAttribute("data-status", "ready");
const metrics = (canvas: Locator) =>
  canvas.evaluate((el) => (el as Surface).fractalDiagnostics!());
test("landing, persistent appearance, explorer controls and palette", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page.locator("canvas").first());
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Infinity.",
  );
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("button", { name: "light", exact: true }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("link", { name: "Explore the infinite" }).click();
  await expect(page).toHaveURL("/explore");
  const c = page
    .getByRole("main")
    .filter({ has: page.getByRole("heading", { name: "Fractal Studio" }) })
    .getByTestId("fractal-canvas");
  await ready(c);
  await expect(
    page.getByRole("button", { name: "Play continuous zoom" }),
  ).toBeEnabled();
  await expect(page.getByRole("button", { name: "Zoom in" })).toHaveCount(0);
  await page.goto(viewLink(defaultView));
  await ready(c);
  const coord = page.getByTestId("coordinate");
  const origin = await coord.innerText();
  await page.mouse.move(810, 380);
  await page.mouse.wheel(0, -160);
  await expect(page.getByTestId("magnification")).not.toHaveText("1×");
  await page.getByRole("button", { name: "Reset camera" }).click();
  await expect(coord).toHaveText(origin);
  await page.mouse.move(600, 340);
  await page.mouse.down();
  await page.mouse.move(670, 360, { steps: 5 });
  await page.mouse.up();
  await expect(coord).not.toHaveText(origin);
  await page.getByRole("button", { name: "Color palette" }).click();
  await page.getByRole("button", { name: "Solar" }).click();
  await expect(page.getByRole("button", { name: "Color palette" })).toHaveText(
    "Solar",
  );
  await page.getByRole("button", { name: "Rendering diagnostics" }).click();
  await expect(page.getByRole("dialog")).toContainText("WebGL 2");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("gallery links reproduce the rendered source view", async ({ page }) => {
  for (const d of destinations) {
    await page.goto("/gallery");
    const tile = page
      .getByRole("link")
      .filter({ has: page.getByRole("heading", { name: d.title }) });
    await tile.scrollIntoViewIfNeeded();
    await ready(tile.locator("canvas"));
    await tile.click();
    await expect(page).toHaveURL(viewLink(d.view));
    await ready(page.locator("canvas"));
    const raw = new URL(page.url()).searchParams.get("view")!;
    expect(deserialize(raw)).toEqual(d.view);
    await expect(page.getByTestId("coordinate")).toContainText(
      Number(d.view.camera.re).toFixed(7),
    );
    expect((await metrics(page.locator("canvas"))).iterations).toBe(
      d.view.iterations,
    );
  }
});
test("invalid link opens recoverable default", async ({ page }) => {
  await page.goto("/explore?view=broken");
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("invalid");
  await ready(page.locator("canvas"));
  await page.getByRole("link", { name: "Clear link" }).click();
  await expect(alert).toHaveCount(0);
});
test("mobile and desktop composition with reduced motion", async ({
  page,
}, info) => {
  for (const [size, width, height] of [
    ["desktop", 1280, 800],
    ["mobile", 390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const route of ["/", "/explore", "/gallery"]) {
      await page.goto(route);
      await ready(page.locator("canvas").first());
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
      if (route === "/explore")
        await expect(page.getByRole("toolbar")).toBeInViewport();
      await page.screenshot({
        path: info.outputPath(
          size + "-" + (route.slice(1) || "landing") + ".png",
        ),
        animations: "disabled",
      });
    }
  }
});
test("fallback artwork and retry state", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: Parameters<typeof original>
    ) {
      if (String(args[0]) === "webgl2") return null;
      return original.apply(this, args);
    } as typeof original;
  });
  await page.goto("/");
  await expect(page.locator("canvas").first()).toHaveAttribute(
    "data-status",
    "error",
  );
  await expect(page.locator(".hero .surface")).toHaveCSS(
    "background-image",
    /hero.png/,
  );
  await page.goto("/explore");
  await expect(page.getByRole("status")).toContainText(
    "WebGL 2 is unavailable",
  );
  await page.getByRole("button", { name: "Retry renderer" }).click();
  await expect(page.getByRole("status")).toContainText("Renderer unavailable");
});
