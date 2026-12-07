"use client";
import { memo, useEffect, useRef, useState, type RefObject } from "react";
import {
  Renderer,
  type Diagnostics,
  type RenderState,
} from "@/engine/renderer";
import { defaultZoom, type ZoomRoute } from "@/engine/tour";
import { bindNavigation } from "@/engine/input";
import type { View } from "@/config/view";
export type Surface = HTMLCanvasElement & {
  fractalDiagnostics?: () => Diagnostics;
};
export const FractalCanvas = memo(function FractalCanvas({
  view,
  label,
  poster,
  mode,
  route,
  engineRef,
  onUpdate,
}: {
  view: View;
  label: string;
  poster?: string;
  mode?: "manual" | "continuous";
  route?: ZoomRoute;
  engineRef?: RefObject<Renderer | null>;
  onUpdate?: (v: View, d: Diagnostics) => void;
}) {
  const ref = useRef<Surface>(null);
  const [status, setStatus] = useState<RenderState>("initializing"),
    [message, setMessage] = useState(""),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const renderer = new Renderer(
      canvas,
      view,
      {
        status: (s, m) => {
          setStatus(s);
          setMessage(m ?? "");
        },
        update: (v, d) => onUpdate?.(v, d),
      },
      mode ? 2 : 1.5,
      mode === "continuous" ? (route ?? defaultZoom) : undefined,
    );
    canvas.fractalDiagnostics = () => ({ ...renderer.diagnostics });
    if (engineRef) engineRef.current = renderer;
    const unbind =
      mode === "manual"
        ? bindNavigation(canvas, renderer, () =>
            renderer.setView({ ...renderer.view, camera: view.camera }),
          )
        : undefined;
    return () => {
      unbind?.();
      renderer.dispose();
      delete canvas.fractalDiagnostics;
      if (engineRef) engineRef.current = null;
    };
  }, [view, attempt, mode, route, engineRef, onUpdate]);
  return (
    <div
      className={"surface " + (mode === "manual" ? "interactive" : "")}
      style={
        poster
          ? {
              backgroundImage: `url(${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/art/${poster}.png)`,
            }
          : undefined
      }
    >
      <canvas
        ref={ref}
        data-testid="fractal-canvas"
        data-status={status}
        tabIndex={mode ? 0 : undefined}
        onKeyDown={
          mode === "continuous"
            ? (event) => {
                if (
                  event.code !== "Space" ||
                  event.altKey ||
                  event.ctrlKey ||
                  event.metaKey
                )
                  return;
                event.preventDefault();
                if (!event.repeat) engineRef?.current?.toggleTour();
              }
            : undefined
        }
        role="img"
        aria-label={label}
        style={{ opacity: status === "ready" ? 1 : 0 }}
      />
      {mode && status !== "ready" && (
        <div className="canvas-message" role="status">
          {status === "initializing" ? (
            "Preparing the Mandelbrot set…"
          ) : (
            <>
              <strong>Renderer unavailable</strong>
              <p>{message}</p>
              <button
                className="button primary"
                onClick={() => retry((a) => a + 1)}
              >
                Retry renderer
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
});
