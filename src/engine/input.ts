import { type Point } from "./camera";
import type { Renderer } from "./renderer";
export function bindNavigation(
  canvas: HTMLCanvasElement,
  renderer: Renderer,
  reset: () => void,
) {
  const pointers = new Map<number, Point>();
  const local = (e: { clientX: number; clientY: number }) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const midpoint = (a: Point, b: Point) => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  });
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const down = (e: PointerEvent) => {
    if (e.button !== 0 || pointers.size >= 2) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
  };
  const move = (e: PointerEvent) => {
    const previous = pointers.get(e.pointerId);
    if (!previous) return;
    const point = local(e);
    const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
    if (other)
      renderer.navigate(
        midpoint(previous, other),
        midpoint(point, other),
        distance(point, other) / Math.max(0.01, distance(previous, other)),
      );
    else renderer.navigate(previous, point, 1);
    pointers.set(e.pointerId, point);
  };
  const up = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    const p = local(e);
    const unit =
      e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
    renderer.navigate(
      p,
      p,
      Math.exp(Math.max(-2, Math.min(2, -e.deltaY * unit * 0.002))),
    );
  };
  const key = (e: KeyboardEvent) => {
    const p = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
    const shifts: Record<string, Point> = {
      ArrowLeft: { x: 60, y: 0 },
      ArrowRight: { x: -60, y: 0 },
      ArrowUp: { x: 0, y: 60 },
      ArrowDown: { x: 0, y: -60 },
    };
    if (shifts[e.key]) {
      const d = shifts[e.key];
      renderer.navigate(p, { x: p.x + d.x, y: p.y + d.y }, 1);
    } else if (["+", "=", "-"].includes(e.key))
      renderer.navigate(p, p, e.key === "-" ? 0.5 : 2);
    else if (e.key.toLowerCase() === "r") reset();
    else return;
    e.preventDefault();
  };
  const abort = new AbortController();
  const opt = { signal: abort.signal };
  canvas.addEventListener("pointerdown", down, opt);
  canvas.addEventListener("pointermove", move, opt);
  canvas.addEventListener("lostpointercapture", up, opt);
  canvas.addEventListener("pointerup", up, opt);
  canvas.addEventListener("pointercancel", up, opt);
  canvas.addEventListener("wheel", wheel, { ...opt, passive: false });
  canvas.addEventListener("keydown", key, opt);
  return () => abort.abort();
}
