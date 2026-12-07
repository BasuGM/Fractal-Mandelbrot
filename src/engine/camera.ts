import type { Complex } from "./math";
export type Camera = { re: string; im: string; width: string };
export type Viewport = { width: number; height: number };
export type Point = { x: number; y: number };
export const DEFAULT_CAMERA: Camera = { re: "-0.65", im: "0", width: "3.6" };
export const MIN_WIDTH = 0.0005;
export const MAX_WIDTH = 12;
export const magnification = (camera: Camera) =>
  Number(DEFAULT_CAMERA.width) / Number(camera.width);
export const visibleHeight = (camera: Camera, v: Viewport) =>
  (Number(camera.width) * v.height) / v.width;
export function toComplex(camera: Camera, p: Point, v: Viewport): Complex {
  const step = Number(camera.width) / v.width;
  return {
    re: Number(camera.re) + (p.x - v.width / 2) * step,
    im: Number(camera.im) - (p.y - v.height / 2) * step,
  };
}
export function toScreen(camera: Camera, c: Complex, v: Viewport): Point {
  const scale = v.width / Number(camera.width);
  return {
    x: (c.re - Number(camera.re)) * scale + v.width / 2,
    y: (Number(camera.im) - c.im) * scale + v.height / 2,
  };
}
// Moving the focal point permits simultaneous pinch translation and scale.
export function transform(
  camera: Camera,
  v: Viewport,
  from: Point,
  to: Point,
  factor: number,
): Camera {
  const previousWidth = Number(camera.width);
  const width = Math.min(
    MAX_WIDTH,
    Math.max(MIN_WIDTH, previousWidth / factor),
  );
  if (width === previousWidth && from.x === to.x && from.y === to.y)
    return camera;
  const anchor = toComplex(camera, from, v);
  const step = width / v.width;
  const clamp = (x: number) => String(Math.min(4, Math.max(-4, x)));
  return {
    re: clamp(anchor.re - (to.x - v.width / 2) * step),
    im: clamp(anchor.im + (to.y - v.height / 2) * step),
    width: String(width),
  };
}
