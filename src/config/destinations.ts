import artwork from "../../public/art/presets.json";
import { activeView, defaultView, palettes } from "./view";
function preset(key: keyof typeof artwork.views) {
  const { camera, iterations, palette, frequency, offset } = artwork.views[key];
  return activeView({
    ...defaultView,
    camera,
    iterations,
    palette: {
      ...defaultView.palette,
      name: palette,
      stops: palettes[palette as keyof typeof palettes],
      frequency,
      offset,
    },
  });
}
export const heroView = preset("hero");
export const destinations = [
  {
    title: "Mandelbrot overview",
    image: "overview",
    description: "The familiar silhouette, framed by bands of escaping orbits.",
    view: preset("overview"),
  },
  {
    title: "Seahorse Valley",
    image: "seahorse-valley",
    description:
      "Delicate coils gather where the main cardioid meets its largest bulb.",
    view: preset("seahorse"),
  },
  {
    title: "Miniature Mandelbrot",
    image: "miniature",
    description: "A small echo of the whole set along the western filament.",
    view: preset("miniature"),
  },
];
