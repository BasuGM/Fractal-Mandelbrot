"use client";
import { useRef, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Minus, Plus, RotateCcw, Palette, Activity, Check } from "lucide-react";
import { fromURL, palettes, type View } from "@/config/view";
import { type Renderer, type Diagnostics } from "@/engine/renderer";
import { magnification } from "@/engine/camera";
import { FractalCanvas } from "./canvas";
import {
  Button,
  HintProvider,
  Hint,
  InfoDialog,
  Menu,
  MenuClose,
} from "./ui/primitives";
function Workspace({ initial, error }: { initial: View; error?: string }) {
  const engineRef = useRef<Renderer | null>(null);
  const [view, showView] = useState(initial),
    [metrics, showMetrics] = useState<Diagnostics>();
  const update = useCallback((v: View, d: Diagnostics) => {
    showView(v);
    showMetrics(d);
  }, []);
  const zoom = (factor: number) => {
    const el = document.querySelector(".studio canvas");
    if (!el) return;
    const p = { x: el.clientWidth / 2, y: el.clientHeight / 2 };
    engineRef.current?.navigate(p, p, factor);
  };
  return (
    <main className="studio">
      <h1 className="studio-title">Fractal Studio</h1>
      <FractalCanvas
        view={initial}
        label="Mandelbrot set. Use arrow keys to pan and plus or minus to zoom."
        interactive
        engineRef={engineRef}
        onUpdate={update}
      />
      {error && (
        <div role="alert" className="invalid">
          {error} <Link href="/explore">Clear link</Link>
        </div>
      )}
      <div className="readout">
        <span>Mandelbrot</span>
        <b data-testid="magnification">
          {magnification(view.camera).toLocaleString("en-US", {
            maximumFractionDigits: 2,
          })}
          ×
        </b>
        <code data-testid="coordinate">
          {Number(view.camera.re).toFixed(7)}{" "}
          {Number(view.camera.im) < 0 ? "−" : "+"}{" "}
          {Math.abs(Number(view.camera.im)).toFixed(7)}i
        </code>
      </div>
      <div className="dock" role="toolbar" aria-label="Exploration tools">
        <HintProvider delayDuration={300}>
          <Hint label="Zoom out">
            <Button
              variant="icon"
              aria-label="Zoom out"
              onClick={() => zoom(0.5)}
            >
              <Minus />
            </Button>
          </Hint>
          <Hint label="Zoom in">
            <Button variant="icon" aria-label="Zoom in" onClick={() => zoom(2)}>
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
                    if (r)
                      r.setView({
                        ...r.view,
                        palette: { ...r.view.palette, name, stops },
                      });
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
  return <Workspace key={raw} initial={view} error={error} />;
}
