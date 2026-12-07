# Fractal

![Node.js 22](https://img.shields.io/badge/Node.js-22-43853D?logo=nodedotjs&logoColor=white)
![Next.js 16](https://img.shields.io/badge/Next.js-16-111827?logo=nextdotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white)
![TypeScript 5.9](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
[![Next.js CI](https://github.com/BasuGM/Fractal-Mandelbrot/actions/workflows/nextjs.yml/badge.svg?branch=main&event=push)](https://github.com/BasuGM/Fractal-Mandelbrot/actions/workflows/nextjs.yml)

**Infinity, beautifully explored.** A Mandelbrot atlas that runs in your browser.

![An icy blue and copper spiral on the Mandelbrot boundary](public/art/hero.png)

- **Continuous zoom.** Descend through fractal detail and pause or resume at any point.
- **Three gallery destinations.** Explore the Mandelbrot overview, Seahorse Valley, and Miniature Mandelbrot from their saved framing and palettes.
- **Adaptive WebGL 2 rendering.** The renderer adjusts resolution and iteration depth as the GPU workload changes.

## Quick start

Use npm and Node.js 22.18 or later on the Node 22 LTS line.

```sh
npm ci
npm run dev
```

Open the app and select **Explore the infinite**. Choose **Play continuous zoom** or press Space with the canvas focused. Select a chart in the gallery to start from its saved view. The pulse button opens rendering diagnostics. [Open Fractal locally](http://localhost:3000)

Other valid shared views support drag to pan, scroll or pinch to zoom, and R to restore the saved camera.

## Calculations

The Mandelbrot set starts with a simple question for each pixel. Does the orbit of its complex number `c` escape? For `c = 1`, the orbit is `0 → 1 → 2 → 5`. Its squared magnitude first exceeds 4 on update 3, so the renderer takes the smooth-color branch below.

```mermaid
flowchart TD
    accTitle: How Fractal colors a pixel
    accDescr: Map a canvas pixel to a complex number and iterate from zero. An orbit that escapes within the budget gets a smooth palette color. Otherwise the pixel gets the interior color.
    pixel["Canvas pixel"] --> point["Complex number c"]
    point --> orbit["Iterate z² + c from zero"]
    orbit --> escape{"Escapes within the limit?"}
    escape -->|Yes| palette["Smooth palette color"]
    escape -->|No| interior["Interior color"]
```

<details>
<summary>Camera, smooth coloring, and deep-zoom math</summary>

- **Camera mapping.** One pixel spans `visible width / render width` units in the complex plane. Positive imaginary values point upward. The camera stores the center and horizontal span, and the viewport sets the visible height. The manual readout divides the overview width of `3.6` by the current span. Version 1 saves camera values as decimal strings and supports widths from 0.0005 to 12, center coordinates from −4 to 4, and iteration budgets from 8 to 2048.
- **Smooth coloring.** Escape counts start at 1. For an orbit that escapes on update `n`, the shader uses the continuous count `n + 1 − log₂(ln |zₙ|)`. Palette frequency and offset map that value onto a cycle of equally spaced sRGB stops. An orbit that reaches the iteration limit uses the interior color.
- **Perturbation.** At small scales, float32 can round neighboring pixels to the same coordinate. Keeping the offset `δc` separate lets the shader use a reference orbit `Zₙ` and evolve the relative orbit as `δzₙ₊₁ = 2Zₙ·δzₙ + (δzₙ)² + δc`. It checks the reconstructed orbit `Zₙ + δzₙ` for escape.
- **Matching zoom levels.** At `c = i`, the orbit lands on a two-step cycle with multiplier `4 + 4i`. Each repeat changes scale by `√32` and rotates by 45°. Eight repeats restore the orientation at a scale ratio of 2²⁰. Studio and the Mandelbrot overview use this landmark. Seahorse Valley and Miniature Mandelbrot each use a separate reference orbit. Matching scale, orientation, and escape counts lets successive views blend through the descent.

[CPU reference](src/engine/math.ts) · [Camera transforms](src/engine/camera.ts) · [Continuous zoom calculations](src/engine/tour.ts)

</details>

## Rendering

Each WebGL 2 draw uses one triangle that covers the canvas. Its fragment shader evaluates pixel orbits in parallel. When a repeating feature lines up at two scales, the shader briefly blends the aligned views while both move inward. The next section continues on its own once the blend ends.

```mermaid
flowchart TD
    accTitle: Continuous playback and pause
    accDescr: Play draws successive inward frames. Pause sharpens the frozen frame and stops drawing. Hiding the tab freezes playback until it becomes visible again.
    play["Play or Resume"] --> frame["Draw inward frames"]
    frame -->|Pause| refine["Sharpen paused view"]
    refine --> idle["Idle"]
    frame -->|Tab hidden| hidden["Freeze playback"]
    hidden --> done["Continue when visible"]
```

- **Precision.** Ordinary views use direct float32 calculations. Gallery playback blends into perturbation as it approaches the reference orbit. Precomputed orbit values occupy shader uniforms, and playback keeps no rendered-frame history.
- **Quality.** The scheduler adjusts resolution and iteration budget separately. Full-detail device pixel ratio is capped at 2 for Studio and 1.5 for previews.
- **Scheduling.** Pause refines the frozen frame before drawing stops. Hidden tabs and offscreen canvases suspend draws and the playback clock. Camera updates run outside React, and active diagnostics publish about four times per second.

[Rendering guide](docs/rendering.md) · [Fragment shaders](src/engine/shaders.ts) · [WebGL backend](src/engine/backend.ts) · [Render scheduler](src/engine/renderer.ts)

## Performance on Apple M1

![FPS ranges for gallery playback. Descent measured 59.8–60.0 FPS and handoffs measured 56.5–59.6 FPS. The ordinary-exploration target is 60 FPS.](docs/images/gallery-cadence.svg)

Headed Chrome on an 8 GB MacBook Air M1 measured **59.8–60.0 FPS during descent** and **56.5–59.6 FPS through the first handoff** across the three gallery charts. The test used a 1280 × 800 CSS viewport at DPR 2. Native Safari playback cadence remains unmeasured. [Benchmark setup and results](docs/benchmarks.md)

## Apple UI inspiration

![Fractal Studio with an edge-to-edge Mandelbrot view and a translucent play and diagnostics dock](docs/images/fractal-studio.jpg)

- **Full-viewport artwork.** The fractal fills the workspace, drawing on the large visual presentations of Apple product pages.
- **Quiet typography.** A compact Geist heading gives the workspace a clear title and leaves the artwork room. Geist Mono handles coordinates in saved views.
- **Translucent controls.** The rounded dock borrows from macOS materials and keeps playback and diagnostics together.

Light, Dark, and System appearance change the interface independently of the fractal palette. Playback starts on request. Reduced motion disables CSS animations and transitions. [Apple-inspired UI design guide](docs/apple-inspired-ui.md)

## Roadmap

- **Shipped.** WebGL 2, Studio and gallery playback, adaptive quality, diagnostics, versioned links, and CI.
- **Next.** Measure sustained playback and memory on the 8 GB MacBook Air M1 in native Safari and Chrome.
- **Planned.**
  - Add a mathematical inspector, editable palettes, and a Julia set explorer.
  - Save collections in IndexedDB and support import and export while preserving version 1 links.
  - Extend deep zoom beyond the curated landmarks with worker-based reference calculations. Add tiled 4K and 8K image export with progress and cancellation.
  - Add interactive math demonstrations and validate keyboard navigation and reduced motion across Studio and the gallery.

## Developer notes

<details>
<summary>Commands and test tolerances</summary>

- `npm run dev` starts the development server. `npm run build` and `npm start` build and serve the production app.
- `npm run typecheck`, `npm run lint`, and `npm run format:check` validate the code. `npm run format` applies formatting.
- `npm test` runs the unit suite. `npm run test:e2e` runs browser and GPU checks in Chrome and Playwright WebKit locally.
- `npm run benchmark` measures a production server on port 3100. `node scripts/generate-artwork.mjs` rebuilds the CPU-rendered fallback images.

Install Chrome before running the local browser suite. Playwright starts or reuses the production server on port 3100 and writes screenshots to `test-results/`. The GPU tests require WebGL 2.

```sh
npx playwright install webkit
npm run build
npm run test:e2e
```

Camera tests use a complex-plane tolerance of 1e−12 and a round-trip screen tolerance of 1e−8 CSS pixels. GPU fixtures require exact escape counts and a smooth-count error below 0.015, including 1/256 readback quantization.

</details>

<details>
<summary>Architecture, compatibility, and recovery</summary>

- **Interface.** `src/app/` defines the routes. Radix primitives handle menus and dialogs. Zustand manages the appearance preference and local storage preserves it.
- **Canvas integration.** `src/components/canvas.tsx` connects the renderer to the canvas and releases resources on unmount. Benchmarks read diagnostics through `canvas.fractalDiagnostics()`. GPU fixture readback runs in tests.
- **Shared views.** `src/config/view.ts` validates the version 1 model and `public/art/presets.json` supplies saved cameras and palettes. Gallery links carry the full configuration. Invalid links open continuous zoom with a recovery link. Julia constants are reserved in the schema for a future renderer.
- **Graphics recovery.** Landing and gallery views use local fallback artwork during initialization, context loss, or WebGL failure. Studio reports failures and offers Retry. GPU timer samples depend on browser support and are separate from CPU submission time.
- **Current limits.** Continuous playback uses a bounded range of scales around each view’s repeating region. Arbitrary deep zoom, saved collections, and image export are planned.

</details>

<details>
<summary>GitHub Actions and Pages</summary>

Next.js CI runs lint, type checking, unit tests, a production build, and Chromium tests on `main` pushes and pull requests. The hosted runner uses software WebGL. The M1 benchmark uses Chrome’s hardware backend.

The Pages workflow exports the site under the repository base path and deploys it through the `github-pages` environment. Set the Pages source to **GitHub Actions** before the first deployment.

```sh
FRACTAL_STATIC_EXPORT=1 NEXT_PUBLIC_BASE_PATH=/Fractal-Mandelbrot npm run build
```

</details>
