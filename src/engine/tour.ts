import type { Camera } from "./camera";

const octavesPerSecond = 1.15;
export const overlapOctaves = 1.25;
export const zoomStartSpan = 0.000016;

type Intro = {
  camera: Camera;
  iterations: number;
};

export type PeriodicOrbit = {
  center: string[];
  period: number;
  // Starts at z₀. The final `period` points are the repeating cycle.
  points: number[][];
};

export type ZoomRoute = {
  center: readonly [number, number];
  startSpan: number;
  sectionOctaves: number;
  turn: number;
  escapePerOctave: number;
  intro?: Intro;
  orbit?: PeriodicOrbit;
};

// At c = i, eight repeats of the multiplier 4 + 4i give 20 octaves
// and a whole turn, so no additional rotation is needed at the handoff.
export const sectionOctaves = 20;
export const defaultZoom: ZoomRoute = {
  center: [0, 1],
  startSpan: zoomStartSpan,
  sectionOctaves,
  turn: 0,
  escapePerOctave: 2 / 2.5,
};

export function galleryZoom(
  intro: Intro,
  orbit?: PeriodicOrbit,
  startSpan = zoomStartSpan,
): ZoomRoute {
  if (!orbit) return { ...defaultZoom, intro };
  const { center, points, period } = orbit;
  let re = 1;
  let im = 0;
  for (const [x, y] of points.slice(-period)) {
    [re, im] = [2 * (re * x - im * y), 2 * (re * y + im * x)];
  }
  const periodOctaves = Math.log2(Math.hypot(re, im));
  const repeats = Math.max(1, Math.round(18 / periodOctaves));
  return {
    center: [Number(center[0]), Number(center[1])],
    startSpan,
    sectionOctaves: repeats * periodOctaves,
    turn: repeats * Math.atan2(im, re),
    escapePerOctave: period / periodOctaves,
    intro,
    orbit,
  };
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const rotate = (angle: number) => [Math.cos(angle), Math.sin(angle)] as const;
const zero = [0, 0] as const;
const deepBudget = 96;

export type ZoomFrame = ReturnType<typeof sampleZoom>;

export function sampleZoom(seconds: number, route = defaultZoom) {
  const octaves = seconds * octavesPerSecond;
  const { startSpan, sectionOctaves, escapePerOctave, intro } = route;
  const entrySpan = intro ? Number(intro.camera.width) : startSpan;
  const entryDepth = Math.log2(entrySpan / startSpan);
  if (intro && octaves < entryDepth) {
    const scale = 2 ** -octaves;
    const span = entrySpan * scale;
    // Keep the target at its initial screen position as the camera begins
    // moving inward, then ease the target to the center over five octaves.
    const pan = scale * (1 - smooth(clamp01(octaves / 5)));
    const [re, im] = route.center;
    const delta = [
      (Number(intro.camera.re) - re) * pan,
      (Number(intro.camera.im) - im) * pan,
    ] as const;
    const center =
      octaves === 0
        ? ([Number(intro.camera.re), Number(intro.camera.im)] as const)
        : ([re + delta[0], im + delta[1]] as const);
    const switchSpan = 0.002;
    return {
      octaves,
      handoffs: 0,
      blending: false,
      blend: 0,
      span,
      nextSpan: span,
      escapeShift: 0,
      nextEscapeShift: 0,
      rotation: rotate(0),
      nextRotation: rotate(0),
      focalOffset: zero,
      center,
      delta,
      precisionMix: smooth(clamp01(Math.log2(switchSpan / span))),
      budget: Math.round(
        intro.iterations +
          (deepBudget - intro.iterations) * smooth(clamp01(octaves / 5)),
      ),
    };
  }

  const descent = octaves - entryDepth;
  const section = Math.floor(descent / sectionOctaves);
  const depth = descent - section * sectionOctaves;
  const blending = section > 0 && depth < overlapOctaves;
  const outgoingDepth = blending ? depth + sectionOctaves : depth;
  const blend = blending ? smooth(depth / overlapOctaves) : 0;
  const elapsed = descent / octavesPerSecond;
  const roll = ((elapsed % 173) / 173) * 2 * Math.PI;
  const drift = ((elapsed % 67) / 67) * 2 * Math.PI;
  const driftAmount = intro ? smooth(clamp01(elapsed / 3)) : 1;
  const angle = (section * route.turn) % (2 * Math.PI);

  return {
    octaves,
    handoffs: section - Number(blending),
    blending,
    blend,
    span: startSpan * 2 ** -outgoingDepth,
    escapeShift: outgoingDepth * escapePerOctave,
    nextSpan: startSpan * 2 ** -depth,
    nextEscapeShift: depth * escapePerOctave,
    rotation: rotate(roll + angle - (blending ? route.turn : 0)),
    nextRotation: rotate(roll + angle),
    focalOffset: [
      0.055 * driftAmount * Math.sin(drift),
      0.035 * driftAmount * Math.cos(drift),
    ] as const,
    center: route.center,
    delta: zero,
    precisionMix: 1,
    budget: deepBudget,
  };
}
