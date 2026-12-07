# Rendering benchmarks

## Continuous zoom

Use the production server on port 3100 and run one browser at a time on the M1 MacBook Air. Keep the benchmark tab visible throughout the measurement.

```sh
node scripts/benchmark-playback.mjs
node scripts/benchmark-playback.mjs --safari
```

The first command opens headed Chrome at DPR 2. The Safari command prints a local benchmark URL to open in native Safari with page zoom at 100% on the Retina display. It uses the browser UI and works with Remote Automation disabled. Both render a 1280 × 800 CSS viewport for 15 minutes by default. Set `FRACTAL_TOUR_MS` for a shorter run.

The report includes separate cadence measurements for descent and handoffs, the internal render area, and WebGL resources allocated during playback. Runs of 25 seconds or longer require a completed handoff, at least 57 FPS during ordinary descent, and at least 30 FPS while blending. Each run checks for forward movement, zero draws after pause refinement and while hidden, and stable WebGL object counts across handoffs.

A 65-second headed Chrome 158 run on the 8 GB MacBook Air M1 completed three handoffs at DPR 2. It averaged 60.0 FPS in both phases, with a 21.3 ms 95th-percentile frame interval. It allocated no additional WebGL objects during playback and submitted zero draws after pause refinement or while hidden. The Chrome and Playwright WebKit tests also compare the two rendered samples during a handoff and check that a mid-handoff pause preserves the frame. Native Safari cadence for continuous zoom remains unmeasured.

A separate headed Chrome run measured each gallery chart through its first handoff at the same viewport and DPR. Average cadence during single-sample rendering was 59.8–60.0 FPS across the three charts. Gallery handoffs averaged 56.5–59.6 FPS. The short precision transition averaged 55.7–60.2 FPS. Every chart submitted zero additional draws after pause refinement.

## Manual exploration

### Reproduction

Use the production build. Close other graphics-heavy applications, use a foreground browser window, and record power source and display configuration when comparing runs. From the project root, run:

```sh
npm ci
npm run build
npm start -- --hostname 127.0.0.1 --port 3100
```

In a second terminal, run:

```sh
npm run --silent benchmark > /tmp/fractal-chrome.json
node scripts/safari-check.mjs
```

The benchmark launches the installed Google Chrome in a temporary profile. It uses a 1280 × 800 CSS viewport at DPR 2. The reported internal drawing-buffer dimensions and effective DPR show the actual workload. Set `FRACTAL_URL` to benchmark another local production server, `FRACTAL_BENCH_MS=60000` for a longer interaction, or `FRACTAL_HEADLESS=1` for unattended comparisons. Confirm the WebGL adapter in each report before interpreting hardware results.

The scenarios initialize the overview, pan along a reproducible curved path, alternate cursor-centered wheel zooms, open all gallery configurations, resize the viewport, and exercise context loss and recovery. Two idle snapshots 1.2 seconds apart should show the same draw count. A hidden page receives a wheel input and should submit zero draws. The report identifies whether Chrome backgrounded the page or the harness simulated the visibility event. The installed native Safari driver smoke test opens each gallery destination and verifies that its canvas renders and becomes idle.

The Chrome harness records interval mean, median, and nearest-rank 95th percentile from sampled active draws. These intervals measure cadence between application draws and include input delivery and scheduling. CPU submission measures time spent in the submission call. GPU timers, when available and valid, measure execution asynchronously. Timing instrumentation and generated input add overhead. The harness records the resolution and iterations used throughout each gesture and after refinement. A single run characterizes one interaction on one system.

### Browser availability

The test host is a MacBook Air with Apple M1 and 8 GB of unified memory, running macOS 27.2.1. Native Safari 27.2's driver returned `session not created` because the user's Safari setting **Allow remote automation** is disabled. A native Safari UI smoke test displayed the live overview, zoomed to 2×, and showed WebGL 2 diagnostics at 2560 × 1042. For the automated native Safari checks, enable remote automation in Safari’s Developer settings and run the Safari command above. The script leaves browser settings under user control.

### Measured production run

A headed Google Chrome 158.0.8127.108 run on the MacBook Air reported `ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)`. The benchmark used WebGL 2, float32 precision, automatic quality, DPR 2, and four seconds per gesture. Pointer moves and wheel events were generated inside the page at animation-frame cadence. The CSS canvas was 1280 × 744 below the navigation bar.

| Gesture              | Sampled active intervals |  Average |   Median | 95th percentile | FPS from mean interval | CPU submission p95 |
| -------------------- | -----------------------: | -------: | -------: | --------------: | ---------------------: | -----------------: |
| Pan                  |                      238 | 16.67 ms | 16.70 ms |        17.70 ms |                   60.0 |            0.10 ms |
| Cursor-centered zoom |                      232 | 17.10 ms | 16.70 ms |        17.70 ms |                   58.5 |            0.10 ms |

Pan used 2176 × 1265 at 204 iterations. Zoom started at that workload, then adapted to 1792 × 1042 at 168 iterations. Both refined to 2560 × 1488 at 240 iterations. The latest available GPU timer samples captured after pan and zoom were 6.26 ms and 8.26 ms respectively. Each is a single asynchronous timing from a preceding draw.

| Scenario                           | Observation                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Initial overview                   | Settled at 2560 × 1488, 240 iterations.                                                                |
| Three gallery links                | Each rendered at 2560 × 1488 with its configured iteration count of 160, 240, or 320.                  |
| Resize to 920 × 650 CSS viewport   | Canvas resized to 1840 × 1188 with DPR 2.                                                              |
| Idle for 1.2 seconds               | Zero additional draws.                                                                                 |
| Hidden for 600 ms with wheel input | Zero additional draws using a simulated visibility transition.                                         |
| WebGL loss and restoration         | The browser restored the context and the renderer submitted the next frame at the expected dimensions. |

These short runs establish manual interaction cadence on this machine. Sustained thermal behavior requires a longer run.
