# Fractal

![Node.js 22](https://img.shields.io/badge/Node.js-22-43853D?logo=nodedotjs&logoColor=white)
![Next.js 16](https://img.shields.io/badge/Next.js-16-111827?logo=nextdotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white)
![TypeScript 5.9](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
[![Next.js CI](https://github.com/BasuGM/Fractal-Mandelbrot/actions/workflows/nextjs.yml/badge.svg?branch=main&event=push)](https://github.com/BasuGM/Fractal-Mandelbrot/actions/workflows/nextjs.yml)

**Infinity, beautifully explored.** A browser-local Mandelbrot atlas built with Next.js App Router, TypeScript and WebGL 2. Play a continuous inward zoom in Studio or from any of the gallery’s three saved views.

## Run locally

Use Node.js 22.18 or later on the Node 22 LTS line and npm. Fonts and fallback images ship with the project. Rendering uses the browser's GPU.

```sh
npm ci
npm run dev
```

Open [the local app](http://localhost:3000) and select **Explore the infinite**. Studio opens on fractal detail. Select **Play continuous zoom** or press Space while the canvas has focus. Use Pause to hold the view and Resume to continue from the same point. Switching tabs suspends playback. The pulse button opens rendering diagnostics.

Each destination in `/gallery` opens at its saved framing and palette with the same Play, Pause, and Resume control. Playback descends from there into a repeating region within that chart. Other valid version 1 shared views support drag to pan, scroll or pinch to zoom, and R to restore the saved camera.

## Project plan

| Status  | Milestone                          | Deliverable                                                                                                                                                                 |
| ------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shipped | Foundation and Mandelbrot renderer | Responsive landing page, Studio and gallery, WebGL 2 rendering, adaptive quality, rendering diagnostics, versioned links, and CI.                                           |
| Shipped | Continuous zoom                    | Forward-only playback in Studio and all three gallery views, with Pause and Resume, matched transitions, and hidden-tab suspension.                                         |
| Next    | Apple Silicon verification         | Measure sustained playback and rendering cadence in native Safari and Chrome on the 8 GB M1 MacBook Air. Check idle draws and memory stability across repeated transitions. |
| Planned | Studio tools and Julia sets        | Add a mathematical inspector, editable palettes, and a Julia explorer with a configurable complex constant.                                                                 |
| Planned | Save and share discoveries         | Save collections locally in IndexedDB and add configuration import and export while preserving version 1 links.                                                             |
| Planned | Deep zoom and image export         | Extend precision beyond curated regions with worker-based reference calculations. Add native-resolution, tiled 4K and 8K image export with progress and cancellation.       |
| Planned | Learning and accessibility         | Add interactive orbit and complex-plane demonstrations. Validate keyboard navigation and reduced-motion behavior across Studio and the gallery.                             |

The rendering target remains approximately 60 FPS during ordinary exploration on the passively cooled M1 MacBook Air. Adaptive resolution and iteration limits keep interaction responsive, and paused views refine before rendering stops. [Benchmark procedures and results](docs/benchmarks.md)

## Commands

| Command                                   | Purpose                                                                            |
| ----------------------------------------- | ---------------------------------------------------------------------------------- |
| `npm run dev`                             | Start the development server                                                       |
| `npm run build`                           | Type-check and produce the optimized static routes                                 |
| `npm start`                               | Serve the production build                                                         |
| `npm run typecheck`                       | Run strict TypeScript validation                                                   |
| `npm run lint`                            | Run ESLint and the React hooks checks                                              |
| `npm run format:check` / `npm run format` | Check or apply Prettier                                                            |
| `npm test`                                | Run deterministic math, camera and configuration tests                             |
| `npm run test:e2e`                        | Run browser and GPU integration tests using installed Chrome and Playwright WebKit |
| `npm run benchmark`                       | Measure an existing production server on port 3100                                 |
| `node scripts/generate-artwork.mjs`       | Rebuild the CPU-rendered PNG fallback images from the shared presets               |

For the browser suite, install Chrome and run the following commands. Playwright starts or reuses the production server on port 3100. Screenshots of fixed views are written to `test-results/` at desktop and mobile sizes. The GPU tests require WebGL 2.

```sh
npx playwright install webkit
npm run build
npm run test:e2e
```

## Calculations

### From a pixel to the Mandelbrot set

Each pixel corresponds to a complex number `c`. Fractal maps its horizontal and vertical offsets from the camera center into the complex plane at `visible width / render width` units per pixel. Positive imaginary values point upward, so browser input measured from the top of the canvas reverses its vertical direction. The viewport determines the visible height, while the camera stores the center and horizontal span. The manual magnification readout divides the overview width of `3.6` by the current span.

For each `c`, start at `z₀ = 0` and repeatedly calculate `zₙ₊₁ = zₙ² + c`. Count updates from 1 and declare escape when `|zₙ|² > 4`. For `c = 1`, the orbit goes from `0` to `1`, `2`, then `5`, so it escapes on update 3. Points still within the threshold at the iteration cap are recorded as _unescaped within budget_ and use the interior color.

Escaping points use the continuous count `n + 1 − log₂(ln |zₙ|)`. The fractional value gives nearby pixels smoothly varying colors between integer escape counts. Palette frequency and offset control where that value falls on the cycle of equally spaced sRGB stops. [CPU reference](src/engine/math.ts) · [Camera transforms](src/engine/camera.ts)

Camera numbers in saved views serialize as decimal strings with their original spelling. Manual and version 1 URL views support widths from 0.0005 to 12, center coordinates between −4 and 4, and iteration budgets from 8 to 2048.

### Deep detail and continuous zoom

At deep scales, adding a tiny pixel offset to a large coordinate in float32 can round neighboring pixels to the same value. Perturbation keeps the offset separate. It starts with a reference orbit `Zₙ` at a known landmark and computes the relative orbit for a pixel offset `δc` using `δzₙ₊₁ = 2Zₙ·δzₙ + (δzₙ)² + δc`. The shader checks the reconstructed orbit `Zₙ + δzₙ` for escape.

At `c = i`, the reference orbit lands on a two-step cycle with multiplier `4 + 4i`. Each repeat corresponds to a scale change of `√32` and a 45° rotation. Eight repeats restore the orientation at a scale ratio of 2²⁰. Studio and the Mandelbrot overview use this landmark. Seahorse Valley and Miniature Mandelbrot use their own precomputed periodic orbits. Playback uses these scale and rotation relationships to align the two views at each handoff and adjusts escape counts so their colors line up. [Continuous zoom calculations](src/engine/tour.ts)

The unit tests use an absolute tolerance of 1e−12 in the complex plane for repeated anchored zooms inside the navigable bounds, including moving pinch midpoints. Round-trip screen error must stay below 1e−8 CSS pixels. The browser suite compiles the production iteration kernel in a diagnostic shader and reads a single pixel per fixture. It requires exact escape counts for selected stable orbits and a smooth-count error below 0.015, including 1/256 readback quantization.

## Rendering

WebGL 2 draws a single triangle that covers the canvas. The fragment shader evaluates the orbit and chooses the color of each pixel in parallel on the GPU. Ordinary views use direct float32 calculations. Gallery playback starts with that same calculation and blends into perturbation as the camera gets closer to its landmark. During a handoff the shader evaluates two aligned samples and blends them while both move inward. Once the blend finishes, it samples the incoming section alone. Precomputed orbit values are uploaded once as shader uniforms. The renderer keeps no history of rendered frames and allocates no textures for playback. [Shaders](src/engine/shaders.ts) · [WebGL backend](src/engine/backend.ts)

The scheduler measures frame cadence and GPU time where supported. It can lower the internal resolution and iteration budget separately during playback or interaction. Full-detail device pixel ratio is capped at 2 for Studio and 1.5 for previews. When movement stops, the current view progressively sharpens and drawing goes idle. Hidden tabs and offscreen canvases suspend drawing and freeze the playback clock. Camera updates run outside React, while diagnostics publish about four times per second during motion and immediately when playback changes state. [Render scheduler](src/engine/renderer.ts)

## Apple UI inspiration

Fractal takes its visual cues from Apple product pages and macOS. The landing page uses a large headline, generous spacing, and edge-to-edge fractal imagery to give the artwork room. Studio follows the same hierarchy with a full-viewport canvas and a compact floating dock that puts Play or Pause within reach.

Translucent surfaces, background blur, thin borders, and rounded corners give the navigation and dock a macOS-inspired appearance. Geist Sans handles headings and controls, while Geist Mono makes coordinates easy to scan. Light, Dark, and System appearance change the interface without recoloring the fractal. Playback starts on request, and the interface disables CSS animations and transitions when reduced motion is enabled. [Design styles](src/app/globals.css)

## Architecture

- **Routes and presentation.** `src/app/` composes the landing, gallery and explorer. The shadcn-style button and Radix tooltip, popover and modal primitives live in `src/components/ui/`. Zustand manages the appearance preference. System appearance follows OS changes. Local storage persists the selection.
- **Mathematics and camera.** `src/engine/math.ts` provides the CPU reference. `camera.ts` owns the coordinate transforms. `input.ts` translates captured pointer, pinch, wheel and keyboard input into camera operations.
- **Integration.** `src/components/canvas.tsx` connects the independent engine to a DOM canvas and cleans up the renderer and input listeners on unmount. A read-only `canvas.fractalDiagnostics()` snapshot supports the benchmark. The debug GPU fixture readback exists only in the tests.
- **Shared views.** `src/config/view.ts` defines the versioned Zod model. `public/art/presets.json` contains the verified asset cameras and palettes used by live views and the CPU fallback generator. Each gallery link carries the full URL-encoded view.

## Compatibility and recovery

Version 1 is the only active configuration version. The parser bounds input size and validates type, scale, center, precision, iteration budget and palette before GPU initialization. Invalid URLs open continuous zoom with a recovery link. Julia constants have a reserved schema representation and require a future rendering backend. For a future version, keep the original schema, migrate valid older data explicitly and validate the migrated result before rendering. Unknown versions produce a recoverable error.

The landing and gallery retain mathematically generated fallback artwork during initialization, context loss or WebGL failure. Studio explains failures and allows retry. The WebGL timer query is optional. Diagnostics distinguish frame interval, CPU submission time and asynchronous GPU execution time. An empty GPU measurement means a valid sample is unavailable. Idle rendering has no active FPS.

## Performance and limitations

The baseline device is the passively cooled Apple M1 MacBook Air with 8 GB unified memory. The ordinary-exploration target is approximately 60 FPS. The benchmark records the actual GPU, effective resolution, iteration budget and frame-interval distribution, including idle and hidden-tab checks. See [benchmark procedures and results](docs/benchmarks.md).

Continuous playback simulates an endless descent using a bounded range of scales around each chart’s self-similar region. Arbitrary deep-zoom destinations, collections and export are outside the current Studio feature set. Screenshot appearance can vary slightly across GPUs and display densities. Hardware acceleration and GPU timer queries depend on the browser and its settings.

## GitHub Actions

The Next.js CI workflow checks `main` pushes and pull requests with Node 22, runs lint, type checking and the unit suite, then builds and tests the production app in Chromium. GitHub's hosted runner uses software WebGL for compatibility checks. The M1 benchmark uses Chrome's hardware backend locally.

The Pages workflow builds a static export under the repository path returned by GitHub, uploads `out/`, and deploys through the `github-pages` environment. Select **GitHub Actions** as the Pages source before the first deployment. The same static export can be generated locally with `FRACTAL_STATIC_EXPORT=1 NEXT_PUBLIC_BASE_PATH=/Fractal-Mandelbrot npm run build`.
