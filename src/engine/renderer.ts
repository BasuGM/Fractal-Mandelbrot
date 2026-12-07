import { activeView, type View } from "../config/view";
import { WebGLBackend } from "./backend";
import { transform, type Point } from "./camera";
export type RenderState = "initializing" | "ready" | "lost" | "error";
export type Diagnostics = {
  frames: number;
  frameInterval: number | null;
  fps: number | null;
  cpuMs: number;
  gpuMs: number | null;
  width: number;
  height: number;
  dpr: number;
  iterations: number;
  precision: string;
  backend: string;
  interacting: boolean;
  scale: number;
};
type Callbacks = {
  status: (status: RenderState, message?: string) => void;
  update: (view: View, metrics: Diagnostics) => void;
};
export class Renderer {
  private gpu?: WebGLBackend;
  private frame = 0;
  private settle = 0;
  private active = false;
  private visible = true;
  private disposed = false;
  private lost = false;
  private scale = 1;
  private slowFrames = 0;
  private previous = 0;
  private lastPublish = 0;
  private lastDpr = 0;
  private dprQuery?: MediaQueryList;
  private resize: ResizeObserver;
  private intersection: IntersectionObserver;
  view: View;
  readonly diagnostics: Diagnostics = {
    frames: 0,
    frameInterval: null,
    fps: null,
    cpuMs: 0,
    gpuMs: null,
    width: 0,
    height: 0,
    dpr: 1,
    iterations: 0,
    precision: "float32",
    backend: "WebGL 2",
    interacting: false,
    scale: 1,
  };
  constructor(
    private canvas: HTMLCanvasElement,
    view: View,
    private callbacks: Callbacks,
    private maxDpr = 2,
  ) {
    this.view = activeView(view);
    canvas.addEventListener("webglcontextlost", this.onLoss);
    canvas.addEventListener("webglcontextrestored", this.initialize);
    document.addEventListener("visibilitychange", this.visibility);
    this.resize = new ResizeObserver(() => this.invalidate());
    this.resize.observe(canvas);
    this.intersection = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.visibility();
    });
    this.intersection.observe(canvas);
    this.watchDpr();
    this.initialize();
  }
  private watchDpr = () => {
    this.dprQuery?.removeEventListener("change", this.watchDpr);
    this.dprQuery = matchMedia(
      "(resolution: " + window.devicePixelRatio + "dppx)",
    );
    this.dprQuery.addEventListener("change", this.watchDpr);
    this.invalidate();
  };
  private initialize = () => {
    this.lost = false;
    this.lastDpr = 0;
    this.callbacks.status("initializing");
    try {
      this.gpu = new WebGLBackend(this.canvas);
      this.invalidate();
    } catch (e) {
      this.callbacks.status(
        "error",
        e instanceof Error ? e.message : "Graphics initialization failed.",
      );
    }
  };
  private onLoss = (event: Event) => {
    event.preventDefault();
    this.lost = true;
    this.suspend();
    this.gpu = undefined;
    this.callbacks.status(
      "lost",
      "Graphics context lost. Waiting for the browser to restore it.",
    );
  };
  private suspend() {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.settle);
    this.frame = 0;
    this.previous = 0;
    this.active = false;
    this.scale = 1;
    this.slowFrames = 0;
  }
  private visibility = () => {
    if (document.hidden || !this.visible) this.suspend();
    else this.invalidate();
  };
  invalidate = () => {
    if (
      this.gpu &&
      !this.frame &&
      !this.disposed &&
      !this.lost &&
      this.visible &&
      !document.hidden
    )
      this.frame = requestAnimationFrame(this.render);
  };
  private render = (now: number) => {
    this.frame = 0;
    if (!this.gpu || document.hidden || !this.visible) return;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const interval = this.active && this.previous ? now - this.previous : 0;
    this.previous = this.active ? now : 0;
    if (this.active && interval > 20 && this.view.quality !== "quality")
      this.slowFrames++;
    if (this.slowFrames >= 3) {
      this.scale = Math.max(0.5, this.scale - 0.15);
      this.slowFrames = 0;
    }
    const dpr =
      Math.min(
        devicePixelRatio,
        this.maxDpr,
        this.view.quality === "performance" ? 1 : 2,
      ) * this.scale;
    const width = Math.max(1, Math.round(rect.width * dpr)),
      height = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    const iterations = Math.max(
      8,
      Math.round(this.view.iterations * this.scale),
    );
    const start = performance.now();
    this.gpu.draw(
      this.view,
      width,
      height,
      iterations,
      this.diagnostics.frames % 12 === 0,
    );
    const cpuMs = performance.now() - start;
    Object.assign(this.diagnostics, {
      frames: this.diagnostics.frames + 1,
      frameInterval: interval || null,
      fps: interval ? 1000 / interval : null,
      cpuMs,
      gpuMs: this.gpu.gpuMs,
      width,
      height,
      dpr: width / rect.width,
      iterations,
      interacting: this.active,
      scale: this.scale,
    });
    if (!this.lastDpr) {
      this.callbacks.status("ready");
    }
    this.lastDpr = dpr;
    if (!this.active || now - this.lastPublish >= 200) {
      this.callbacks.update(this.view, { ...this.diagnostics });
      this.lastPublish = now;
    }
  };
  navigate(from: Point, to: Point, factor: number) {
    const v = this.canvas.getBoundingClientRect();
    if (!this.gpu || !v.width || !Number.isFinite(factor) || factor <= 0)
      return;
    this.view = {
      ...this.view,
      camera: transform(this.view.camera, v, from, to, factor),
    };
    if (!this.active) {
      this.active = true;
      this.scale = this.view.quality === "quality" ? 1 : 0.85;
    }
    clearTimeout(this.settle);
    this.settle = window.setTimeout(() => {
      this.active = false;
      this.previous = 0;
      this.slowFrames = 0;
      this.scale = 1;
      this.invalidate();
    }, 140);
    this.invalidate();
  }
  setView(input: View) {
    this.view = activeView(input);
    this.suspend();
    this.invalidate();
  }
  dispose() {
    this.disposed = true;
    this.suspend();
    this.resize.disconnect();
    this.intersection.disconnect();
    this.dprQuery?.removeEventListener("change", this.watchDpr);
    document.removeEventListener("visibilitychange", this.visibility);
    this.canvas.removeEventListener("webglcontextlost", this.onLoss);
    this.canvas.removeEventListener("webglcontextrestored", this.initialize);
    this.gpu?.dispose();
    this.gpu = undefined;
  }
}
