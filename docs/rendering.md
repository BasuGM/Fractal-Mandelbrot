# Fractal rendering guide

Fractal renders the Mandelbrot set in the browser with WebGL 2. React mounts the canvas and displays controls and diagnostics. The renderer owns the camera and playback state and schedules the GPU work.

```mermaid
flowchart TD
    accTitle: How Fractal renders a frame
    accDescr: The React canvas passes a saved view to the renderer. The renderer schedules the draw and chooses resolution and iteration budget. The WebGL backend draws a fullscreen triangle, and the fragment shader computes the color of each pixel.
    view["React canvas and view"] --> schedule["Schedule a frame"]
    schedule --> quality["Set resolution and iteration budget"]
    quality --> draw["Draw a fullscreen triangle"]
    draw --> pixel["Compute each pixel color"]
```

The canvas supplies the view. For each draw, the renderer chooses the drawing-buffer size and iteration budget, and the backend sends those values and the camera to WebGL. The backend reuses the linked program and uploads palette values when the palette changes. One triangle covers the canvas, and its fragment shader computes pixel colors in parallel.

## From view to pixels

The camera stores a center and a horizontal span in the complex plane. The shader converts a pixel’s displacement from the middle of the drawing buffer into complex units using the span divided by the buffer width. For direct rendering, it adds that displacement to the center to obtain `c`.

Each orbit starts at `z = 0` and repeats `z = z² + c` until `|z|²` exceeds `4` or the iteration budget runs out. Escaping pixels use a smooth escape count to interpolate between palette stops. Orbits still inside the escape radius at the iteration cap use the interior color. The direct shader also skips iteration for points it identifies inside the main cardioid or period-two bulb.

## Precision and continuous zoom

**Precision transition.** Previews and ordinary views use direct float32 arithmetic. Studio starts with perturbation, which computes an orbit from a small pixel offset relative to a reference orbit. This preserves detail when adding the offset to the full coordinate would round neighboring pixels to the same value. Gallery playback opens at its saved framing and blends the colors from direct and perturbation calculations as the horizontal span narrows from `0.002` to `0.001` complex-plane units. Studio and the Mandelbrot overview use the exact periodic orbit at `c = i`. Seahorse Valley and Miniature Mandelbrot upload precomputed periodic orbit samples as shader uniforms when the WebGL program is created.

**Zoom handoff.** Once playback reaches a repeating region, the zoom sampler uses the orbit’s scale and rotation to align the outgoing and incoming views. It also offsets the escape count to keep their palettes aligned. During the overlap, the shader evaluates both views for each pixel and blends their colors while both move inward. Afterward, it samples the incoming view alone. Playback uses a bounded range of scales and keeps no rendered-frame history.

## Scheduling and adaptive quality

The renderer requests a frame when the view changes, the canvas is resized, or playback advances. It keeps at most one animation-frame request pending. Continuous playback targets **60 FPS** and can fall back to **30 FPS** when reducing the rendering workload proves insufficient. When frame timing improves, the scheduler works back toward the higher cadence and quality.

Resolution and iteration budget are separate controls. The effective device pixel ratio depends on the display, the canvas cap of 2 for Studio or 1.5 for previews, and the current resolution scale. The Performance quality setting caps the base ratio at 1. Reducing resolution lowers the number of pixels the shader evaluates. Reducing the iteration budget limits the work the shader can perform per pixel.

- **Pause or end of a gesture.** The view holds its position and redraws at higher quality before becoming idle. A paused handoff keeps its exact blend position.
- **Hidden tab or offscreen canvas.** The renderer cancels scheduled draws and freezes the playback clock. Returning to view resumes active playback from that position.
- **WebGL context loss.** The renderer stops scheduling work and reports the loss. When the browser restores the context, the renderer recreates the WebGL program and redraws from the retained view or playback position. Studio offers Retry when graphics initialization fails.

## Reading diagnostics

| Metric                                               | What it measures                                                                                                                                                                                                                                      |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frame interval and FPS                               | Time between active draws and its reciprocal expressed as frames per second. Idle views have no active FPS.                                                                                                                                           |
| CPU submission                                       | Time on the main thread spent preparing and issuing the WebGL draw.                                                                                                                                                                                   |
| GPU execution                                        | Time reported asynchronously by `EXT_disjoint_timer_query_webgl2` when available. The backend keeps at most one timer query pending and discards samples when the GPU timing becomes invalid. The UI reports unavailable until a valid sample exists. |
| Resolution, effective DPR, iterations, and precision | The drawing-buffer size, pixel ratio, iteration limit, and precision mode for the current draw. The precision indicator’s `blended` value denotes the gallery’s transition from direct float32 to perturbation.                                       |

During movement, the renderer publishes diagnostics to React about four times per second and publishes playback changes immediately. The canvas also exposes a snapshot through `fractalDiagnostics()` for the browser tests and benchmark harness. [Measured Chrome results and benchmark procedures](benchmarks.md)

## Source map

| Component                                 | Responsibility                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------ |
| [Canvas](../src/components/canvas.tsx)    | Mounts the renderer and relays status and diagnostics.                                     |
| [Renderer](../src/engine/renderer.ts)     | Owns the view, frame scheduling, quality, and visibility handling.                         |
| [WebGL backend](../src/engine/backend.ts) | Compiles the shader program, uploads uniforms, issues the draw, and reads optional timers. |
| [Shaders](../src/engine/shaders.ts)       | Compute orbits, select palette colors, and blend aligned samples.                          |
| [Zoom sampler](../src/engine/tour.ts)     | Converts elapsed playback time into camera spans, orientation, and blend weights.          |
