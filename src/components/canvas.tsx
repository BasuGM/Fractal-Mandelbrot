"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import {
  Renderer,
  type Diagnostics,
  type RenderState,
} from "@/engine/renderer";
import { bindNavigation } from "@/engine/input";
import type { View } from "@/config/view";
export type Surface = HTMLCanvasElement & {
  fractalDiagnostics?: () => Diagnostics;
};
export function FractalCanvas({
  view,
  label,
  poster,
  interactive = false,
  engineRef,
  onUpdate,
}: {
  view: View;
  label: string;
  poster?: string;
  interactive?: boolean;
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
      interactive ? 2 : 1.5,
    );
    canvas.fractalDiagnostics = () => ({ ...renderer.diagnostics });
    if (engineRef) engineRef.current = renderer;
    const unbind = interactive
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
  }, [view, attempt, interactive, engineRef, onUpdate]);
  return (
    <div
      className={"surface " + (interactive ? "interactive" : "")}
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
        tabIndex={interactive ? 0 : undefined}
        role="img"
        aria-label={label}
        style={{ opacity: status === "ready" ? 1 : 0 }}
      />
      {interactive && status !== "ready" && (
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
}
