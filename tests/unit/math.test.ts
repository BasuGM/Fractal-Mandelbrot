import { describe, it, expect } from "vitest";
import { escapeTime, add, multiply } from "../../src/engine/math";
import {
  DEFAULT_CAMERA,
  toComplex,
  toScreen,
  transform,
  visibleHeight,
  magnification,
} from "../../src/engine/camera";
import {
  defaultView,
  serialize,
  deserialize,
  viewLink,
  fromURL,
  viewSchema,
} from "../../src/config/view";
import { destinations } from "../../src/config/destinations";
it("adds and multiplies explicit complex pairs", () => {
  const a = { re: 1, im: 2 },
    b = { re: -2, im: 1 };
  expect(add(a, b)).toEqual({ re: -1, im: 3 });
  expect(multiply(a, b)).toEqual({ re: -4, im: -3 });
});
it.each([
  [0, 0, 0],
  [-1, 0, 0],
  [-2, 0, 0],
  [0, 1, 0],
  [2, 0, 2],
  [1, 0, 3],
  [3, 0, 1],
  [-0.7453, 0.1127, 74],
])("orbit at %s + %si", (re, im, n) => {
  const r = escapeTime({ re, im }, 160);
  expect(r.escaped).toBe(n > 0);
  expect(r.iterations).toBe(n || 160);
});
it("counts the escape update and smooths its magnitude", () => {
  expect(escapeTime({ re: 1, im: 0 }, 2)).toEqual({
    escaped: false,
    iterations: 2,
    smooth: null,
  });
  expect(escapeTime({ re: 1, im: 0 }, 3).smooth).toBeCloseTo(
    4 - Math.log2(Math.log(5)),
    14,
  );
});
describe.each([
  [1440, 900],
  [390, 844],
  [512, 512],
])("camera at %d × %d", (width, height) => {
  it.each([1, 1.5, 2, 3])("preserves anchors at DPR %s", (dpr) => {
    const v = { width, height },
      p = { x: width * 0.67, y: height * 0.31 },
      q = { x: p.x + 7, y: p.y - 3 };
    for (const start of [
      DEFAULT_CAMERA,
      ...destinations.map((d) => d.view.camera),
    ]) {
      let camera = start;
      for (let n = 0; n < 24; n++) {
        const world = toComplex(camera, p, v);
        const back = toScreen(camera, world, v);
        expect(Math.hypot(back.x - p.x, back.y - p.y)).toBeLessThan(1e-8);
        expect(
          toComplex(
            camera,
            { x: p.x * dpr, y: p.y * dpr },
            { width: width * dpr, height: height * dpr },
          ).re,
        ).toBeCloseTo(world.re, 14);
        const anchor = n % 2 ? q : p;
        camera = transform(camera, v, p, anchor, n % 3 === 0 ? 0.9 : 1.17);
        const after = toComplex(camera, anchor, v);
        expect(
          Math.hypot(after.re - world.re, after.im - world.im),
        ).toBeLessThan(1e-12);
      }
    }
    expect(visibleHeight(DEFAULT_CAMERA, v)).toBeCloseTo(
      (3.6 * height) / width,
    );
    expect(magnification(DEFAULT_CAMERA)).toBe(1);
  });
});
it("retains decimal spelling across JSON and URL encoding", () => {
  const view = {
    ...defaultView,
    camera: { re: "-0.600000000000000000001", im: "0.000000", width: "3.4000" },
  };
  expect(deserialize(serialize(view))).toEqual(view);
  expect(
    fromURL(new URL(viewLink(view), "http://localhost").searchParams),
  ).toEqual({ view });
});
it.each([
  { version: 2 },
  { type: "julia" },
  { iterations: 2049 },
  { camera: { ...DEFAULT_CAMERA, width: "1e-80" } },
  { camera: { ...DEFAULT_CAMERA, re: "Infinity" } },
  { precision: "float64" },
  { palette: { ...defaultView.palette, stops: ["#bad"] } },
])("rejects unsupported configuration %j", (patch) => {
  expect(() =>
    deserialize(JSON.stringify({ ...defaultView, ...patch })),
  ).toThrow();
});
it("reserves Julia configurations and requires a Julia constant", () => {
  const j = { ...defaultView, type: "julia", constant: { re: ".2", im: "0" } };
  expect(viewSchema.safeParse(j).success).toBe(true);
  expect(() => deserialize(JSON.stringify(j))).toThrow(/Julia/);
});
it("recovers from malformed and oversized URLs", () => {
  for (const raw of ["{", "null", "x".repeat(9000)])
    expect(fromURL(new URLSearchParams({ view: raw })).error).toBeTruthy();
});
