import type { Skia, SkImage } from "@shopify/react-native-skia";

export type LoadedLayer = { source: string; image: SkImage };
export type LayerStack = { layers: LoadedLayer[]; composite?: SkImage };

// Skia filters each image before blending. With transparent cutouts, doing
// that at a fractional scale can draw the mask edges into the denim.
export function prepareLayerStack(
  layers: LoadedLayer[],
  skia: Pick<typeof Skia, "Surface" | "Color">,
): LayerStack {
  if (layers.length < 2) return { layers };
  const first = layers[0].image;
  const width = first.width();
  const height = first.height();
  if (
    width <= 0 ||
    height <= 0 ||
    layers.some(
      ({ image }) => image.width() !== width || image.height() !== height,
    )
  ) {
    return { layers };
  }

  // A raster snapshot can be used by both the display and the export
  // surface without opening a new WebGL context for every option change.
  try {
    const surface = skia.Surface.Make(width, height);
    if (!surface) return { layers };
    try {
      const canvas = surface.getCanvas();
      canvas.clear(skia.Color("transparent"));
      for (const { image } of layers) canvas.drawImage(image, 0, 0);
      surface.flush();
      const composite = surface.makeImageSnapshot();
      return {
        layers: [{ source: layers[0].source, image: composite }],
        composite,
      };
    } finally {
      surface.dispose();
    }
  } catch {
    // Keep the direct rendering path on devices that cannot allocate the surface.
    return { layers };
  }
}
