import { activeView, type View } from "../config/view";
import { WebGLBackend, type RenderPrecision } from "./backend";
import { transform, type Point } from "./camera";
import { sampleZoom, type ZoomFrame, type ZoomRoute } from "./tour";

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
  precision: RenderPrecision;
  backend: string;
  interacting: boolean;
  scale: number;
  playback: "idle" | "playing" | "paused" | "suspended";
  tourSeconds: number;
  zoomOctaves: number;
  handoffs: number;
  blending: boolean;
  blend: number;
};
type Callbacks = {
  status: (status: RenderState, message?: string) => void;
  update: (view: View, metrics: Diagnostics) => void;
};
export class Renderer {
  private gpu?: WebGLBackend;
  private frame = 0;
  private settle = 0;
  private refinement = 0;
  private manual = false;
  private visible = true;
  private disposed = false;
  private lost = false;
  private ready = false;
  private scale = 1;
  private iterationScale = 1;
  private slowFrames = 0;
  private fastFrames = 0;
  private previous = 0;
  private nextTourDraw = 0;
  private gpuSample = 0;
  private drawEveryOtherFrame = false;
  private lastPublish = 0;
  private playback: "idle" | "playing" | "paused" = "idle";
  private seconds = 0;
  private zoomFrame?: ZoomFrame;
  private dprQuery?: MediaQueryList;
  private resize: ResizeObserver;
  private intersection: IntersectionObserver;
  private viewport: { width: number; height: number };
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
    playback: "idle",
    tourSeconds: 0,
    zoomOctaves: 0,
    handoffs: 0,
    blending: false,
    blend: 0,
  };

  constructor(
    private canvas: HTMLCanvasElement,
    view: View,
    private callbacks: Callbacks,
    private maxDpr = 2,
    private zoomRoute?: ZoomRoute,
  ) {
    this.view = activeView(view);
    this.zoomFrame = zoomRoute ? sampleZoom(0, zoomRoute) : undefined;
    this.viewport = { width: canvas.clientWidth, height: canvas.clientHeight };
    canvas.addEventListener("webglcontextlost", this.onLoss);
    canvas.addEventListener("webglcontextrestored", this.initialize);
    document.addEventListener("visibilitychange", this.visibility);
    this.resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width !== this.viewport.width || height !== this.viewport.height) {
        this.viewport = { width, height };
        this.invalidate();
      }
    });
    this.resize.observe(canvas);
    this.intersection = new IntersectionObserver(([entry]) => {
      if (this.visible === entry.isIntersecting) return;
      this.visible = entry.isIntersecting;
      this.visibility();
    });
    this.intersection.observe(canvas);
    this.watchDpr();
    this.initialize();
  }

  private get onScreen() {
    return !this.disposed && !this.lost && this.visible && !document.hidden;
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
    this.ready = false;
    this.gpuSample = 0;
    if (this.playback !== "playing") this.fullQuality();
    this.callbacks.status("initializing");
    try {
      this.gpu = new WebGLBackend(this.canvas, this.zoomRoute);
      this.invalidate();
    } catch (error) {
      this.callbacks.status(
        "error",
        error instanceof Error
          ? error.message
          : "Graphics initialization failed.",
      );
    }
  };

  private onLoss = (event: Event) => {
    event.preventDefault();
    this.lost = true;
    this.stopScheduledWork();
    this.gpu = undefined;
    this.updatePlayback();
    this.publish();
    this.callbacks.status(
      "lost",
      "Graphics context lost. Waiting for the browser to restore it.",
    );
  };

  private stopScheduledWork() {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.settle);
    clearTimeout(this.refinement);
    this.frame = 0;
    this.settle = 0;
    this.refinement = 0;
    this.manual = false;
    this.previous = 0;
    this.nextTourDraw = 0;
    this.diagnostics.frameInterval = null;
    this.diagnostics.fps = null;
    this.diagnostics.interacting = false;
  }

  private visibility = () => {
    if (!this.onScreen) {
      this.stopScheduledWork();
      if (this.playback !== "playing") this.fullQuality();
      this.updatePlayback();
      this.publish();
    } else {
      this.invalidate();
    }
  };

  invalidate = () => {
    if (this.gpu && !this.frame && this.onScreen)
      this.frame = requestAnimationFrame(this.render);
  };

  private updatePlayback() {
    Object.assign(this.diagnostics, {
      playback:
        this.playback === "playing" && !this.onScreen
          ? "suspended"
          : this.playback,
      tourSeconds: this.seconds,
      zoomOctaves: this.zoomFrame?.octaves ?? 0,
      handoffs: this.zoomFrame?.handoffs ?? 0,
      blending: this.zoomFrame?.blending ?? false,
      blend: this.zoomFrame?.blend ?? 0,
    });
  }

  private publish(now = performance.now()) {
    this.callbacks.update(this.view, { ...this.diagnostics });
    this.lastPublish = now;
  }

  private fullQuality() {
    this.scale = 1;
    this.iterationScale = 1;
    this.previous = 0;
    this.nextTourDraw = 0;
    this.slowFrames = 0;
    this.fastFrames = 0;
    this.drawEveryOtherFrame = false;
  }

  private beginMotion() {
    clearTimeout(this.refinement);
    this.refinement = 0;
    this.fullQuality();
    if (this.playback === "playing" || this.view.quality !== "quality") {
      this.scale = this.playback === "playing" ? 0.7 : 0.85;
      this.iterationScale = 0.85;
    }
  }

  private refine() {
    this.previous = 0;
    this.drawEveryOtherFrame = false;
    if (this.scale >= 0.9) {
      this.fullQuality();
    } else {
      this.scale = 0.9;
      this.iterationScale = Math.max(0.9, this.iterationScale);
      this.refinement = window.setTimeout(() => {
        this.refinement = 0;
        this.fullQuality();
        this.invalidate();
      }, 90);
    }
    this.invalidate();
  }

  private tune(interval: number) {
    if (
      !interval ||
      (this.playback !== "playing" && this.view.quality === "quality")
    )
      return;
    const { gpuMs, gpuSample } = this.gpu!;
    const newSample = gpuSample !== this.gpuSample;
    this.gpuSample = gpuSample;
    const overloaded =
      interval > (this.drawEveryOtherFrame ? 42 : 23) ||
      (newSample &&
        gpuMs !== null &&
        gpuMs > (this.drawEveryOtherFrame ? 22 : 13));
    if (overloaded) {
      this.slowFrames++;
      this.fastFrames = 0;
    } else if (
      interval < (this.drawEveryOtherFrame ? 41 : 22) &&
      (gpuMs === null || gpuMs < (this.drawEveryOtherFrame ? 11 : 9))
    ) {
      this.fastFrames++;
      if (this.fastFrames % 8 === 0)
        this.slowFrames = Math.max(0, this.slowFrames - 1);
    } else {
      this.fastFrames = 0;
    }

    if (this.slowFrames >= 3) {
      if (this.scale > 0.55) {
        this.scale = Math.max(0.55, this.scale - 0.15);
      } else if (this.iterationScale > 0.65) {
        this.iterationScale = Math.max(0.65, this.iterationScale - 0.1);
      } else if (this.scale > 0.4) {
        this.scale = Math.max(0.4, this.scale - 0.15);
      } else if (this.playback === "playing") {
        this.drawEveryOtherFrame = true;
      }
      this.slowFrames = 0;
    } else if (this.playback === "playing" && this.fastFrames >= 60) {
      if (this.drawEveryOtherFrame) {
        this.drawEveryOtherFrame = false;
      } else if (this.iterationScale < 1) {
        this.iterationScale = Math.min(1, this.iterationScale + 0.1);
      } else {
        this.scale = Math.min(1, this.scale + 0.15);
      }
      this.fastFrames = 0;
      this.slowFrames = 0;
    }
  }

  private render = (now: number) => {
    this.frame = 0;
    if (!this.gpu || !this.onScreen) return;
    const { width: cssWidth, height: cssHeight } = this.viewport;
    if (!cssWidth || !cssHeight) {
      this.previous = 0;
      this.nextTourDraw = 0;
      return;
    }
    const playing = this.playback === "playing";
    const moving = playing || this.manual;
    const interval = moving && this.previous ? now - this.previous : 0;
    if (playing && now + 1 < this.nextTourDraw) {
      this.invalidate();
      return;
    }
    this.previous = moving ? now : 0;
    this.tune(interval);

    if (playing) {
      // Anchor to the draw cadence even on high-refresh displays. Late frames
      // start a new deadline so the renderer never submits a catch-up burst.
      const period = 1000 / (this.drawEveryOtherFrame ? 30 : 60);
      const deadline = this.nextTourDraw;
      this.nextTourDraw =
        (deadline && now - deadline < period ? deadline : now) + period;
      this.seconds += Math.min(100, interval) / 1000;
      this.zoomFrame = sampleZoom(this.seconds, this.zoomRoute);
    }

    const dpr =
      Math.min(
        devicePixelRatio,
        this.maxDpr,
        this.view.quality === "performance" ? 1 : 2,
      ) * this.scale;
    const width = Math.max(1, Math.round(cssWidth * dpr));
    const height = Math.max(1, Math.round(cssHeight * dpr));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    const iterations = Math.max(
      8,
      Math.round(
        (this.zoomFrame?.budget ?? this.view.iterations) * this.iterationScale,
      ),
    );
    const start = performance.now();
    this.gpu.draw(
      this.view,
      width,
      height,
      iterations,
      this.diagnostics.frames % 12 === 0,
      this.zoomFrame,
    );
    Object.assign(this.diagnostics, {
      frames: this.diagnostics.frames + 1,
      frameInterval: interval || null,
      fps: interval ? 1000 / interval : null,
      cpuMs: performance.now() - start,
      gpuMs: this.gpu.gpuMs,
      width,
      height,
      dpr: width / cssWidth,
      iterations: iterations + Math.ceil(this.zoomFrame?.escapeShift ?? 0),
      precision: !this.zoomFrame?.precisionMix
        ? "float32"
        : this.zoomFrame.precisionMix < 1
          ? "blended"
          : "perturbation",
      interacting: moving,
      scale: this.scale,
    });
    const previousPlayback = this.diagnostics.playback;
    this.updatePlayback();
    if (!this.ready) {
      this.ready = true;
      this.callbacks.status("ready");
    }
    if (
      !moving ||
      this.diagnostics.playback !== previousPlayback ||
      now - this.lastPublish >= 250
    )
      this.publish(now);
    if (playing) this.invalidate();
  };

  toggleTour() {
    if (this.playback === "playing") {
      this.playback = "paused";
      this.updatePlayback();
      this.publish();
      if (this.onScreen) this.refine();
      return;
    }
    if (!this.zoomFrame || !this.gpu || !this.onScreen) return;
    this.playback = "playing";
    this.beginMotion();
    this.updatePlayback();
    this.publish();
    this.invalidate();
  }

  zoom(factor: number) {
    const { width, height } = this.viewport;
    const center = { x: width / 2, y: height / 2 };
    this.navigate(center, center, factor);
  }

  navigate(from: Point, to: Point, factor: number) {
    if (
      this.zoomFrame ||
      !this.gpu ||
      !this.onScreen ||
      !this.viewport.width ||
      !Number.isFinite(factor) ||
      factor <= 0
    )
      return;
    const old = this.view.camera;
    const camera = transform(old, this.viewport, from, to, factor);
    if (
      Number(camera.re) === Number(old.re) &&
      Number(camera.im) === Number(old.im) &&
      Number(camera.width) === Number(old.width)
    )
      return;
    this.view = { ...this.view, camera };
    if (!this.manual) {
      this.manual = true;
      this.beginMotion();
    }
    clearTimeout(this.settle);
    this.settle = window.setTimeout(() => {
      this.settle = 0;
      this.manual = false;
      this.refine();
    }, 140);
    this.invalidate();
  }

  setPalette(palette: View["palette"]) {
    this.view = { ...this.view, palette };
    this.invalidate();
  }

  setView(input: View) {
    this.view = activeView(input);
    this.stopScheduledWork();
    this.fullQuality();
    this.invalidate();
  }

  dispose() {
    this.disposed = true;
    this.stopScheduledWork();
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
