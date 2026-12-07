import artwork from "../../public/art/presets.json";
import { z } from "zod";
import { DEFAULT_CAMERA, MAX_WIDTH, MIN_WIDTH } from "../engine/camera";
const decimal = (min: number, max: number) =>
  z
    .string()
    .min(1)
    .max(96)
    .regex(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/)
    .refine(
      (s) => Number(s) >= min && Number(s) <= max,
      "Outside supported coordinate or scale range",
    );
export const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const palettes = artwork.palettes;
const base = z
  .object({
    version: z.literal(1),
    camera: z
      .object({
        re: decimal(-4, 4),
        im: decimal(-4, 4),
        width: decimal(MIN_WIDTH, MAX_WIDTH),
      })
      .strict(),
    iterations: z.number().int().min(8).max(2048),
    palette: z
      .object({
        name: z.string().min(1).max(48),
        stops: z.array(color).min(2).max(16),
        interior: color,
        frequency: z.number().min(0.01).max(8),
        offset: z.number().min(-8).max(8),
      })
      .strict(),
    quality: z.enum(["automatic", "performance", "quality"]),
    precision: z.literal("float32"),
  })
  .strict();
export const viewSchema = z.discriminatedUnion("type", [
  base.extend({ type: z.literal("mandelbrot") }),
  base.extend({
    type: z.literal("julia"),
    constant: z.object({ re: decimal(-4, 4), im: decimal(-4, 4) }).strict(),
  }),
]);
export type View = z.infer<typeof viewSchema>;
export const defaultView: View = {
  version: 1,
  type: "mandelbrot",
  camera: { ...DEFAULT_CAMERA },
  iterations: 240,
  palette: {
    name: "Glacier",
    stops: [...palettes.Glacier],
    interior: artwork.interior,
    frequency: 0.8,
    offset: 0,
  },
  precision: "float32",
  quality: "automatic",
};
export function activeView(input: unknown): View {
  const view = viewSchema.parse(input);
  if (view.type !== "mandelbrot")
    throw new Error("Julia rendering is unavailable in this version.");
  return view;
}
export function serialize(view: View) {
  return JSON.stringify(viewSchema.parse(view));
}
export function deserialize(raw: string) {
  if (raw.length > 8192) throw new Error("Configuration is too large.");
  return activeView(JSON.parse(raw));
}
export function viewLink(view: View) {
  return (
    "/explore?" + new URLSearchParams({ view: serialize(view) }).toString()
  );
}
export function fromURL(params: URLSearchParams): {
  view: View;
  error?: string;
} {
  const raw = params.get("view");
  if (raw === null) return { view: defaultView };
  try {
    return { view: deserialize(raw) };
  } catch {
    return {
      view: defaultView,
      error:
        "This view contains an invalid or unsupported configuration. Opening continuous zoom.",
    };
  }
}
