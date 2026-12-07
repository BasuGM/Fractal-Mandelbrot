# Fractal

**Infinity, beautifully explored.** A browser-local Mandelbrot atlas built with Next.js App Router, TypeScript and WebGL 2. Phase 1 provides a live landing page, an interactive explorer and three reproducible gallery destinations.

## Run locally

Use Node.js 22.18 or later on the Node 22 LTS line and npm. Fonts and fallback images ship with the project. Rendering uses the browser's GPU.

```sh
npm ci
npm run dev
```

Open [the local app](http://localhost:3000). The explorer lives at `/explore` and the gallery at `/gallery`. Drag to pan, scroll to zoom around the pointer, or use two fingers to pan and zoom around their midpoint. With the canvas focused, use the arrow keys, plus, minus and R. Reset restores the camera of the opened destination. Use the pulse button to open rendering diagnostics.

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

## Architecture

- **Routes and presentation.** `src/app/` composes the landing, gallery and explorer. Local Geist fonts, semantic theme tokens and CSS handle typography, spacing, appearance and responsive layouts. The shadcn-style button and Radix tooltip, popover and modal primitives live in `src/components/ui/`. Zustand manages the appearance preference. System appearance follows OS changes. Local storage persists the selection.
- **Mathematics and camera.** `src/engine/math.ts` provides the CPU reference. `camera.ts` owns the coordinate transforms. `input.ts` translates captured pointer, pinch, wheel and keyboard input into camera operations.
- **GPU backend.** `shaders.ts` contains a shared escape-time kernel. `backend.ts` compiles one program per context, draws one fullscreen triangle using vertex IDs, caches uniform locations and uploads gradient stops when the palette changes. Program and optional timer-query resources have explicit disposal. Context restoration rebuilds them from the retained view.
- **Scheduling.** `renderer.ts` owns the live camera, viewport, interaction state and draw scheduling. A pending animation frame coalesces invalidations. Input triggers a reduced-resolution pass with a proportional iteration budget in automatic mode. Slow active frame intervals lower quality in discrete steps. After 140 ms without input a full-detail pass runs and rendering sleeps. The full-detail DPR cap is 2 for Studio and 1.5 for previews. Resizing, DPR changes, visibility and intersection events invalidate the view. The UI receives metrics at most five times per second during interaction and once on settlement.
- **Integration.** `src/components/canvas.tsx` connects the independent engine to a DOM canvas and cleans up the renderer and input listeners on unmount. Frame-by-frame camera changes stay outside React. A read-only `canvas.fractalDiagnostics()` snapshot supports the benchmark. The debug GPU fixture readback exists only in the tests.
- **Shared views.** `src/config/view.ts` defines the versioned Zod model. `public/art/presets.json` contains the verified asset cameras and palettes used by live views and the CPU fallback generator. Each gallery link carries the full URL-encoded view.

## Mathematical conventions and precision

Start with z₀ = 0. Count updates from 1 and declare escape only when the squared magnitude exceeds 4. For c = 1 the orbit reaches 1, 2, then 5, so it escapes on update 3. Points still within the threshold at the iteration cap are recorded as _unescaped within budget_. For an escaping point the continuous count is n + 1 − log₂(ln |zₙ|). Colors interpolate cyclically between equally spaced sRGB stops.

Camera scale is the horizontal complex-plane width. Height is width × viewport height / viewport width. Magnification is 3.6 divided by the visible width. Input coordinates are top-left CSS pixels. Positive imaginary values point upward. Fragment coordinates are bottom-left pixel centers. Reopening a view preserves its center and horizontal span as the surrounding vertical framing adapts to the viewport.

Camera numbers serialize as decimal strings with their original spelling. Interactive calculations use JavaScript binary64 and the shader uses high-precision GLSL floats. Phase 1 accepts center coordinates between −4 and 4, widths from 0.0005 to 12 and iteration budgets from 8 to 2048. Interactive navigation clamps to these bounds. Floating-point precision and finite budgets can change individual pixels near sensitive boundaries.

The unit tests use an absolute tolerance of 1e−12 in the complex plane for repeated anchored zooms inside the navigable bounds, including moving pinch midpoints. Round-trip screen error must stay below 1e−8 CSS pixels. The browser suite compiles the production iteration kernel in a diagnostic shader and reads a single pixel per fixture. It requires exact escape counts for selected stable orbits and a smooth-count error below 0.015, including 1/256 readback quantization.

## Compatibility and recovery

Version 1 is the only active configuration version. The parser bounds input size and validates type, scale, center, precision, iteration budget and palette before GPU initialization. Invalid URLs open the default view with a recovery link. Julia constants have a reserved schema representation and require a future rendering backend. For a future version, keep the original schema, migrate valid older data explicitly and validate the migrated result before rendering. Unknown versions produce a recoverable error.

The landing and gallery retain mathematically generated fallback artwork during initialization, context loss or WebGL failure. Studio explains failures and allows retry. The WebGL timer query is optional. Diagnostics distinguish frame interval, CPU submission time and asynchronous GPU execution time. An empty GPU measurement means a valid sample is unavailable. Idle rendering has no active FPS.

## Performance and limitations

The baseline device is the passively cooled Apple M1 MacBook Air with 8 GB unified memory. The ordinary-exploration target is approximately 60 FPS. The benchmark records the actual GPU, effective resolution, iteration budget and frame-interval distribution, including idle and hidden-tab checks. See [benchmark procedures and results](docs/benchmarks.md).

The current renderer supports standard-precision Mandelbrot exploration. The initial gallery checks three configurations. Full Studio tools, advanced precision, collections, export and cinematic playback are later phases. Screenshot appearance can vary slightly across GPUs and display densities. Hardware acceleration and GPU timer queries depend on the browser and its settings.

## GitHub Actions

The Next.js CI workflow checks `main` pushes and pull requests with Node 22, runs lint, type checking and the unit suite, then builds and tests the production app in Chromium. GitHub's hosted runner uses software WebGL for compatibility checks. The M1 benchmark uses Chrome's hardware backend locally.

The Pages workflow builds a static export under the repository path returned by GitHub, uploads `out/`, and deploys through the `github-pages` environment. Select **GitHub Actions** as the Pages source before the first deployment. The same static export can be generated locally with `FRACTAL_STATIC_EXPORT=1 NEXT_PUBLIC_BASE_PATH=/Fractal-Mandelbrot npm run build`.
