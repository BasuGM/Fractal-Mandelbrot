import artwork from "../../public/art/presets.json";
import orbits from "./zoom-orbits.json";
import { galleryZoom } from "../engine/tour";
import { activeView, defaultView, palettes, type View } from "./view";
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

export function findGalleryDestination(camera: View["camera"]) {
  return destinations.find(
    ({ view }) =>
      Number(view.camera.re) === Number(camera.re) &&
      Number(view.camera.im) === Number(camera.im) &&
      Number(view.camera.width) === Number(camera.width),
  );
}

export function destinationZoom(
  destination: (typeof destinations)[number],
  view: View,
) {
  switch (destination.image) {
    case "seahorse-valley":
      return galleryZoom(view, orbits.seahorse, 5e-7);
    case "miniature":
      return galleryZoom(view, orbits.miniature, 4e-7);
    default:
      return galleryZoom(view);
  }
}
