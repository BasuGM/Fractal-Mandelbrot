import { expect, it } from "vitest";
import { destinations, destinationZoom } from "../../src/config/destinations";
import { orbitCenter, referenceOrbit } from "../../src/engine/orbit";
import {
  overlapOctaves,
  sampleZoom,
  sectionOctaves,
  zoomStartSpan,
} from "../../src/engine/tour";

it("opens on detail and preserves scale and orientation at the start of an overlap", () => {
  const rate = sampleZoom(1).octaves;
  expect(sampleZoom(0).span).toBe(zoomStartSpan);
  const boundary = sectionOctaves / rate;
  const before = sampleZoom(boundary - 0.00001);
  const overlap = sampleZoom(boundary + 0.00001);
  expect(before.blending).toBe(false);
  expect(overlap.blending).toBe(true);
  expect(overlap.blend).toBeLessThan(1e-8);
  expect(overlap.span / before.span).toBeCloseTo(1, 4);
  expect(overlap.nextSpan / overlap.span).toBe(2 ** sectionOctaves);
  expect(overlap.escapeShift - overlap.nextEscapeShift).toBeCloseTo(16, 12);
  expect(overlap.rotation[0]).toBeCloseTo(before.rotation[0], 5);
  expect(overlap.rotation[1]).toBeCloseTo(before.rotation[1], 5);
});

it("keeps both samples moving inward and retires the previous sample after the overlap", () => {
  const rate = sampleZoom(1).octaves;
  for (const section of [1, 2, 300_000]) {
    const frame = (depth: number) =>
      sampleZoom((section * sectionOctaves + depth) / rate);
    const start = frame(0.01);
    const end = frame(overlapOctaves - 0.01);
    const complete = frame(overlapOctaves + 0.01);
    expect(start.blend).toBeLessThan(end.blend);
    expect(end.blend).toBeGreaterThan(0.999);
    expect(end.span).toBeLessThan(start.span);
    expect(end.nextSpan).toBeLessThan(start.nextSpan);
    expect(complete.span).toBeLessThan(end.nextSpan);
    expect(complete.blending).toBe(false);
    expect(complete.handoffs).toBe(section);
    expect(complete.octaves).toBeGreaterThan(end.octaves);
  }
});

it("independently verifies the exact periodic reference used in WebGL", () => {
  const { data, escaped } = referenceOrbit(orbitCenter.re, orbitCenter.im, 8);
  expect(escaped).toBe(0);
  expect([...data]).toEqual([
    0, 0, 0, 1, -1, 1, 0, -1, -1, 1, 0, -1, -1, 1, 0, -1, -1, 1,
  ]);
});

it.each(destinations)(
  "$title descends from its exact saved framing into its own repeating region",
  (destination) => {
    const { view } = destination;
    const route = destinationZoom(destination, view);
    const rate = sampleZoom(1).octaves;
    const entryDepth = Math.log2(Number(view.camera.width) / route.startSpan);
    const first = sampleZoom(0, route);
    expect(first.center).toEqual([
      Number(view.camera.re),
      Number(view.camera.im),
    ]);
    expect(first.span).toBe(Number(view.camera.width));
    expect(first.budget).toBe(view.iterations);
    expect(first.precisionMix).toBe(0);
    let previousSpan = first.span;
    for (
      let depth = 0.01;
      depth < entryDepth + route.sectionOctaves;
      depth += 0.05
    ) {
      const sample = sampleZoom(depth / rate, route);
      expect(sample.span).toBeLessThan(previousSpan);
      previousSpan = sample.span;
    }
    const entered = sampleZoom((entryDepth + 0.001) / rate, route);
    expect(entered.center).toEqual(route.center);
    expect(entered.precisionMix).toBe(1);
    const handoff = sampleZoom(
      (entryDepth + route.sectionOctaves + overlapOctaves / 2) / rate,
      route,
    );
    expect(handoff.blending).toBe(true);
    expect(handoff.nextSpan / handoff.span).toBeCloseTo(
      2 ** route.sectionOctaves,
    );
    if (route.orbit) {
      const { points, period, center } = route.orbit;
      const { data, escaped } = referenceOrbit(
        center[0],
        center[1],
        points.length - 1 + period,
      );
      expect(escaped).toBe(0);
      points.forEach(([re, im], i) => {
        expect(data[i * 2]).toBe(Math.fround(re));
        expect(data[i * 2 + 1]).toBe(Math.fround(im));
      });
      const firstPeriodic = (points.length - period) * 2;
      expect(data[points.length * 2]).toBe(data[firstPeriodic]);
      expect(data[points.length * 2 + 1]).toBe(data[firstPeriodic + 1]);
    }
  },
);
