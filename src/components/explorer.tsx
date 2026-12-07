"use client";
import { useRef, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Minus,
  Plus,
  RotateCcw,
  Palette,
  Activity,
  Check,
  Play,
  Pause,
} from "lucide-react";
import { destinationZoom, findGalleryDestination } from "@/config/destinations";
import type { ZoomRoute } from "@/engine/tour";
import { fromURL, palettes, type View } from "@/config/view";
import { type Renderer, type Diagnostics } from "@/engine/renderer";
import { magnification, MIN_WIDTH } from "@/engine/camera";
import { FractalCanvas } from "./canvas";
import {
  Button,
  HintProvider,
  Hint,
  InfoDialog,
  Menu,
  MenuClose,
} from "./ui/primitives";
function Workspace({
  initial,
  error,
  manual,
  title,
  route,
}: {
  initial: View;
  error?: string;
  manual: boolean;
  title?: string;
  route?: ZoomRoute;
}) {
  const engineRef = useRef<Renderer | null>(null);
  const [view, showView] = useState(initial),
    [metrics, showMetrics] = useState<Diagnostics>();
  const update = useCallback((v: View, d: Diagnostics) => {
    showView(v);
    showMetrics(d);
  }, []);
  const playback = metrics?.playback ?? "idle";
  const playing = playback === "playing" || playback === "suspended";
  const atLimit = Number(view.camera.width) <= MIN_WIDTH;
  const zoom = magnification(view.camera);
  return (
    <main className="studio">
      <h1 className="studio-title">{title ?? "Fractal Studio"}</h1>
      <FractalCanvas
        view={initial}
        label={
          manual
            ? "Mandelbrot set. Use arrow keys to pan and plus or minus to zoom."
            : (title ?? "Mandelbrot set near i") +
              ". Press Space to play or pause the zoom."
        }
        mode={manual ? "manual" : "continuous"}
        route={route}
        engineRef={engineRef}
        onUpdate={update}
      />
      {error && (
        <div role="alert" className="invalid">
          {error} <Link href="/explore">Clear link</Link>
        </div>
      )}
      {(manual || (route && playback === "idle")) && (
        <div className="readout">
          <span>Mandelbrot</span>
          <b data-testid="magnification">
            {zoom >= 1e6
              ? zoom.toExponential(2)
              : zoom.toLocaleString("en-US", {
                  maximumFractionDigits: 2,
                })}
            ×
          </b>
          <code data-testid="coordinate">
            {Number(view.camera.re).toFixed(7)}{" "}
            {Number(view.camera.im) < 0 ? "−" : "+"}{" "}
            {Math.abs(Number(view.camera.im)).toFixed(7)}i
          </code>
          {manual && atLimit && (
            <p id="zoom-limit">Manual zoom limit reached.</p>
          )}
        </div>
      )}
      <div
        className="dock"
        role="toolbar"
        aria-label={manual ? "Exploration tools" : "Playback controls"}
      >
        <HintProvider delayDuration={300}>
          {manual ? (
            <>
              <Hint label="Zoom out">
                <Button
                  variant="icon"
                  aria-label="Zoom out"
                  onClick={() => engineRef.current?.zoom(0.5)}
                >
                  <Minus />
                </Button>
              </Hint>
              <Hint label="Zoom in">
                <Button
                  variant="icon"
                  aria-label="Zoom in"
                  aria-describedby={atLimit ? "zoom-limit" : undefined}
                  disabled={atLimit}
                  onClick={() => engineRef.current?.zoom(2)}
                >
                  <Plus />
                </Button>
              </Hint>
              <Hint label="Reset camera">
                <Button
                  variant="icon"
                  aria-label="Reset camera"
                  onClick={() =>
                    engineRef.current?.setView({
                      ...engineRef.current.view,
                      camera: initial.camera,
                    })
                  }
                >
                  <RotateCcw />
                </Button>
              </Hint>
              <i />
              <Menu
                label="Color palette"
                trigger={
                  <Button variant="plain" aria-label="Color palette">
                    <Palette />
                    {view.palette.name}
                  </Button>
                }
              >
                <p>Color palette</p>
                {Object.entries(palettes).map(([name, stops]) => (
                  <MenuClose asChild key={name}>
                    <button
                      className="option"
                      onClick={() => {
                        const r = engineRef.current;
                        if (r) r.setPalette({ ...r.view.palette, name, stops });
                      }}
                    >
                      <span
                        className="swatch"
                        style={{
                          background:
                            "linear-gradient(90deg," + stops.join(",") + ")",
                        }}
                      />
                      {name}
                      {name === view.palette.name && <Check size={14} />}
                    </button>
                  </MenuClose>
                ))}
              </Menu>
              <i />
            </>
          ) : (
            <Button
              variant="plain"
              className="tour-control"
              disabled={!metrics?.frames}
              onClick={() => engineRef.current?.toggleTour()}
            >
              {playing ? (
                <Pause aria-hidden="true" />
              ) : (
                <Play aria-hidden="true" />
              )}
              {playing
                ? "Pause zoom"
                : playback === "paused"
                  ? "Resume zoom"
                  : "Play continuous zoom"}
            </Button>
          )}
          <InfoDialog
            title="Rendering diagnostics"
            description="Measurements from the current view."
            trigger={
              <Button variant="icon" aria-label="Rendering diagnostics">
                <Activity />
              </Button>
            }
          >
            <dl className="metrics">
              {Object.entries({
                Backend: metrics?.backend ?? "Initializing",
                Precision: metrics?.precision ?? "—",
                ...(!manual && {
                  Playback: playback,
                  "Completed handoffs": metrics?.handoffs ?? 0,
                }),
                Resolution: metrics
                  ? metrics.width + " × " + metrics.height
                  : "—",
                "Effective DPR": metrics?.dpr.toFixed(2) ?? "—",
                Iterations: metrics?.iterations ?? "—",
                "Frame rate": metrics?.fps
                  ? metrics.fps.toFixed(1) + " FPS"
                  : "Idle",
                "Frame interval": metrics?.frameInterval
                  ? metrics.frameInterval.toFixed(2) + " ms"
                  : "Idle",
                "CPU submission": metrics
                  ? metrics.cpuMs.toFixed(2) + " ms"
                  : "—",
                "GPU execution":
                  metrics?.gpuMs != null
                    ? metrics.gpuMs.toFixed(2) + " ms"
                    : "Unavailable",
                "Frames drawn": metrics?.frames ?? 0,
              }).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </InfoDialog>
        </HintProvider>
      </div>
    </main>
  );
}
export function Explorer() {
  const params = useSearchParams();
  const raw = params.toString();
  const { view, error } = fromURL(new URLSearchParams(raw));
  const destination =
    params.has("view") && !error
      ? findGalleryDestination(view.camera)
      : undefined;
  return (
    <Workspace
      key={raw}
      initial={view}
      error={error}
      manual={params.has("view") && !error && !destination}
      title={destination?.title}
      route={destination && destinationZoom(destination, view)}
    />
  );
}
