# Fractal

**Infinity, beautifully explored.** A browser-local Mandelbrot atlas built with Next.js App Router, TypeScript and WebGL 2. Play a continuous inward zoom in Studio or from any of the gallery’s three saved views.

## Run locally

Use Node.js 22.18 or later on the Node 22 LTS line and npm. Fonts and fallback images ship with the project. Rendering uses the browser's GPU.

```sh
npm ci
npm run dev
```

Open [the local app](http://localhost:3000) and select **Explore the infinite**. Studio opens on fractal detail. Select **Play continuous zoom** or press Space while the canvas has focus. Use Pause to hold the view and Resume to continue from the same point. Switching tabs suspends playback. The pulse button opens rendering diagnostics.

Each destination in `/gallery` opens at its saved framing and palette with the same Play, Pause, and Resume control. Playback descends from there into a repeating region within that chart. Other valid version 1 shared views support drag to pan, scroll or pinch to zoom, and R to restore the saved camera.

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
- **GPU backend.** `backend.ts` draws a fullscreen triangle with a float32 shader for shared views or a perturbation shader for continuous playback. The playback shader uses the exact periodic orbit at `c = i` or precomputed periodic orbits for Seahorse Valley and Miniature Mandelbrot. It evaluates two aligned samples only during handoffs and the brief transition from direct rendering to perturbation. It allocates no textures or history buffers.
- **Scheduling.** `renderer.ts` owns the live camera, viewport and animation frame. Slow frames lower internal resolution and iteration budget in separate steps. Still views refine progressively and then stop drawing. The full-detail DPR cap is 2 for Studio and 1.5 for previews. Hidden tabs and offscreen canvases suspend drawing and freeze the playback clock. Active metrics publish about four times per second, with immediate playback state updates.
- **Integration.** `src/components/canvas.tsx` connects the independent engine to a DOM canvas and cleans up the renderer and input listeners on unmount. Frame-by-frame camera changes stay outside React. A read-only `canvas.fractalDiagnostics()` snapshot supports the benchmark. The debug GPU fixture readback exists only in the tests.
- **Shared views.** `src/config/view.ts` defines the versioned Zod model. `public/art/presets.json` contains the verified asset cameras and palettes used by live views and the CPU fallback generator. Each gallery link carries the full URL-encoded view.

## Mathematical conventions and precision

Start with z₀ = 0. Count updates from 1 and declare escape only when the squared magnitude exceeds 4. For c = 1 the orbit reaches 1, 2, then 5, so it escapes on update 3. Points still within the threshold at the iteration cap are recorded as _unescaped within budget_. For an escaping point the continuous count is n + 1 − log₂(ln |zₙ|). Colors interpolate cyclically between equally spaced sRGB stops.

Camera scale is the horizontal complex-plane width. Height is width × viewport height / viewport width. Magnification is 3.6 divided by the visible width. Input coordinates are top-left CSS pixels. Positive imaginary values point upward. Fragment coordinates are bottom-left pixel centers. Reopening a view preserves its center and horizontal span as the surrounding vertical framing adapts to the viewport.

Camera numbers in saved views serialize as decimal strings with their original spelling. Manual and version 1 URL views support widths from 0.0005 to 12, center coordinates between −4 and 4, and iteration budgets from 8 to 2048.

Near `c = i` the orbit lands on a period-two cycle with multiplier `4 + 4i`. Eight repeats give the same orientation and a scale difference of 2²⁰. The continuous zoom uses that local self-similarity to match position, scale, and color across each handoff. After the blend the shader samples the incoming section alone. The overview descends into this same region. Seahorse Valley and Miniature Mandelbrot each use a separate landmark, with the rotation and scale for each handoff derived from that landmark’s periodic orbit. The gallery orbit samples are computed in advance and uploaded once as shader uniforms.

The unit tests use an absolute tolerance of 1e−12 in the complex plane for repeated anchored zooms inside the navigable bounds, including moving pinch midpoints. Round-trip screen error must stay below 1e−8 CSS pixels. The browser suite compiles the production iteration kernel in a diagnostic shader and reads a single pixel per fixture. It requires exact escape counts for selected stable orbits and a smooth-count error below 0.015, including 1/256 readback quantization.

## Compatibility and recovery

Version 1 is the only active configuration version. The parser bounds input size and validates type, scale, center, precision, iteration budget and palette before GPU initialization. Invalid URLs open continuous zoom with a recovery link. Julia constants have a reserved schema representation and require a future rendering backend. For a future version, keep the original schema, migrate valid older data explicitly and validate the migrated result before rendering. Unknown versions produce a recoverable error.

The landing and gallery retain mathematically generated fallback artwork during initialization, context loss or WebGL failure. Studio explains failures and allows retry. The WebGL timer query is optional. Diagnostics distinguish frame interval, CPU submission time and asynchronous GPU execution time. An empty GPU measurement means a valid sample is unavailable. Idle rendering has no active FPS.

## Performance and limitations

The baseline device is the passively cooled Apple M1 MacBook Air with 8 GB unified memory. The ordinary-exploration target is approximately 60 FPS. The benchmark records the actual GPU, effective resolution, iteration budget and frame-interval distribution, including idle and hidden-tab checks. See [benchmark procedures and results](docs/benchmarks.md).

Continuous playback simulates an endless descent using a bounded range of scales around each chart’s self-similar region. Arbitrary deep-zoom destinations, collections and export are outside the current Studio feature set. Screenshot appearance can vary slightly across GPUs and display densities. Hardware acceleration and GPU timer queries depend on the browser and its settings.

## GitHub Actions

The Next.js CI workflow checks `main` pushes and pull requests with Node 22, runs lint, type checking and the unit suite, then builds and tests the production app in Chromium. GitHub's hosted runner uses software WebGL for compatibility checks. The M1 benchmark uses Chrome's hardware backend locally.

The Pages workflow builds a static export under the repository path returned by GitHub, uploads `out/`, and deploys through the `github-pages` environment. Select **GitHub Actions** as the Pages source before the first deployment. The same static export can be generated locally with `FRACTAL_STATIC_EXPORT=1 NEXT_PUBLIC_BASE_PATH=/Fractal-Mandelbrot npm run build`.
