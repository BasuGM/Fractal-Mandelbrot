# Apple-inspired UI

Fractal takes cues from Apple product pages and macOS window materials. Large artwork sets the focus, typography guides the reader, and compact controls stay within reach. Use this guide when changing the landing page, gallery, or Studio.

## Artwork and hierarchy

- **Landing page.** The Mandelbrot spiral fills the hero behind a large headline and one primary action, **Explore the infinite**. A gradient shades the area behind the copy. On narrow screens, the text moves toward the bottom so the upper part of the artwork stays visible.
- **Gallery.** Each destination pairs a preview with a name, palette label, and short description. The whole preview and caption open the saved view. The desktop grid stacks into one column on narrow screens.
- **Studio.** The canvas occupies the workspace below the navigation. A small title identifies the current view and the floating dock brings playback and rendering diagnostics together. Coordinates appear in the manual view and in a gallery destination before playback starts.

## Materials and typography

![Fractal Studio showing a compact title in the upper left and a rounded playback dock over a bright blue and copper fractal](images/fractal-studio.jpg)

- **Translucent dock.** The dock in the screenshot uses a tinted CSS surface, a thin border, rounded corners, and `backdrop-filter` blur. The same surface token is used for navigation and transient controls. Keep the tint strong enough for labels and icons to read as the image behind them changes. [Apple’s Materials guidance](https://developer.apple.com/design/human-interface-guidelines/materials)
- **Display and interface text.** The landing headline uses large Geist Sans type. Studio uses a smaller, medium-weight title and makes the playback action easy to find at the bottom. [Apple’s Typography guidance](https://developer.apple.com/design/human-interface-guidelines/typography)
- **Technical values.** Geist Mono and tabular numerals help keep coordinates and diagnostics aligned as their values change. Keep these readouts visually secondary to the current view and its controls.

## Appearance, keyboard, and motion

The interface defaults to Dark and offers Light and System in the Appearance menu. The browser saves the selection locally. System follows the device’s color scheme. The theme changes interface surfaces and text, while each fractal keeps its configured palette.

Navigation links, buttons, and the focusable canvas have visible keyboard focus. Space toggles playback when the continuous-zoom canvas is focused. The dock exposes a text label for playback and an accessible name for the diagnostics button.

Continuous zoom starts on request and suspends when the tab is hidden. When the browser reports `prefers-reduced-motion: reduce`, the stylesheet disables CSS animations and transitions and uses instant scrolling. Visitors can still start and pause the WebGL zoom with the playback controls. [Apple’s Accessibility guidance](https://developer.apple.com/design/human-interface-guidelines/accessibility)

## Where to make changes

| Change                                                                      | Start here                                                                                    |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Theme colors, spacing, blur, borders, focus outlines, and responsive layout | [Global styles](../src/app/globals.css)                                                       |
| Font setup and the saved theme applied before the first paint               | [App layout](../src/app/layout.tsx)                                                           |
| Appearance menu, theme persistence, and system color-scheme changes         | [Navigation](../src/components/navigation.tsx)                                                |
| Landing artwork, copy, and gallery previews                                 | [Landing page](../src/app/page.tsx) · [Destination cards](../src/components/destinations.tsx) |
| Studio labels, dock actions, and keyboard playback                          | [Studio controls](../src/components/explorer.tsx) · [Canvas](../src/components/canvas.tsx)    |

## Review checklist

- [ ] Check the title, dock labels, icons, and focus outlines over both bright and dark parts of the fractal.
- [ ] Try Light, Dark, and System appearance. Confirm the preference survives a reload and the fractal keeps its palette.
- [ ] Navigate by keyboard through the header, gallery, canvas, and dock. Check Space on the playback canvas and focus when closing the diagnostics dialog.
- [ ] At a narrow viewport and with enlarged text, check that the dock stays reachable above the safe-area inset and the gallery stacks without horizontal scrolling.
- [ ] With reduced motion enabled, check that CSS transitions are disabled and playback waits for an explicit action.
- [ ] For changes to blur, translucency, or other effects over the canvas, compare frame cadence before and after using the same scene, viewport, and browser on the 8 GB MacBook Air M1. [Benchmark procedures](benchmarks.md)
