import { copyToCanvas, createTempCanvas } from "./canvasHelpers";
import { resolveCanvasFrame } from "../core";

// ---------------------------------------------------------------------------
// Image cache – avoids re-decoding the same URL on every draw call.
// ---------------------------------------------------------------------------
const IMAGE_CACHE_MAX = 200;
const imageCache = new Map<string, HTMLImageElement>();

// Keep just the current composition for each live preview. Zoom, pan and
// layout changes can resample it without blending the layers every frame.
type Composition = {
  surface: HTMLCanvasElement;
  layers: { image: HTMLImageElement; src: string }[];
};
let compositions = new WeakMap<HTMLCanvasElement, Composition>();

function getCachedImage(src: string): HTMLImageElement {
  const cached = imageCache.get(src);
  if (cached) return cached;

  const image = new Image();
  image.crossOrigin = "Anonymous";
  image.src = src;

  if (imageCache.size >= IMAGE_CACHE_MAX) {
    const firstKey = imageCache.keys().next().value!;
    imageCache.delete(firstKey);
  }
  imageCache.set(src, image);
  return image;
}

/** Clear the internal image cache. */
export function clearImageCache() {
  imageCache.clear();
  compositions = new WeakMap();
}

function composeLayers(
  target: HTMLCanvasElement,
  images: HTMLImageElement[],
  width: number,
  height: number,
): HTMLCanvasElement | null {
  const previous = compositions.get(target);
  const surface =
    previous?.surface ?? target.ownerDocument.createElement("canvas");
  if (
    previous &&
    surface.width === width &&
    surface.height === height &&
    previous.layers.length === images.length &&
    previous.layers.every(
      ({ image, src }, i) =>
        image === images[i] && src === (image.currentSrc || image.src),
    )
  ) {
    return surface;
  }

  compositions.delete(target);
  if (surface.width !== width) surface.width = width;
  if (surface.height !== height) surface.height = height;
  const ctx = surface.getContext("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;
  for (const image of images) ctx.drawImage(image, 0, 0);
  compositions.set(target, {
    surface,
    layers: images.map((image) => ({
      image,
      src: image.currentSrc || image.src,
    })),
  });
  return surface;
}

// ---------------------------------------------------------------------------
// Core drawing – dimension-agnostic, driven entirely by caller params
// ---------------------------------------------------------------------------

/**
 * Draws pre-loaded images stacked on top of each other onto `canvas`,
 * scaled and positioned by zoom/focus parameters.
 *
 * Images are fit to the canvas (contain mode) then scaled by `zoom`.
 * `focusX`/`focusY` (0–1) control which part of the image stays centered
 * when zoomed beyond the canvas bounds.
 */
export function drawImagesOnCanvas(
  canvas: HTMLCanvasElement,
  images: HTMLImageElement[],
  zoom: number,
  focusX: number,
  focusY: number,
  offsetX = 0,
  offsetY = 0,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx || images.length === 0) return;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Use first image as reference for native dimensions.
  const imgNativeW = images[0].naturalWidth || images[0].width;
  const imgNativeH = images[0].naturalHeight || images[0].height;
  if (imgNativeW === 0 || imgNativeH === 0) return;

  const frame = resolveCanvasFrame(
    imgNativeW,
    imgNativeH,
    canvas.width,
    canvas.height,
    { zoom, focusX, focusY, offsetX, offsetY },
  );
  if (!frame) return;

  // Filtering each mask separately can expose transparent black at a pocket
  // edge or a gap where two pieces meet. Blend registered layers 1:1 first.
  // Legacy layers with different resolutions retain their individual fit.
  const resampling =
    frame.width !== imgNativeW ||
    frame.height !== imgNativeH ||
    !Number.isInteger(frame.x) ||
    !Number.isInteger(frame.y);
  if (
    resampling &&
    images.length > 1 &&
    images.every(
      (image) =>
        image.naturalWidth === imgNativeW && image.naturalHeight === imgNativeH,
    )
  ) {
    const merged = composeLayers(canvas, images, imgNativeW, imgNativeH);
    if (merged) {
      ctx.drawImage(merged, frame.x, frame.y, frame.width, frame.height);
      return;
    }
  } else {
    compositions.delete(canvas);
  }

  for (let i = 0; i < images.length; i++) {
    ctx.drawImage(images[i], frame.x, frame.y, frame.width, frame.height);
  }
}

// ---------------------------------------------------------------------------
// Image loading
// ---------------------------------------------------------------------------

/**
 * Loads all images from URLs using the internal cache.
 * Returns loaded HTMLImageElements and a list of URLs that failed.
 */
export async function loadImages(urls: string[]): Promise<{
  loaded: HTMLImageElement[];
  failed: string[];
}> {
  const images: HTMLImageElement[] = [];
  const failed: string[] = [];

  const results = await Promise.allSettled(
    urls.map(async (src) => {
      const image = getCachedImage(src);
      await image.decode();
      return image;
    }),
  );

  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    if (result.status === "fulfilled") {
      images.push(result.value);
    } else {
      failed.push(urls[i]);
      imageCache.delete(urls[i]);
    }
  }

  return { loaded: images, failed };
}

// ---------------------------------------------------------------------------
// Public convenience API
// ---------------------------------------------------------------------------

/**
 * Loads and draws images (by URL) stacked onto a canvas, with zoom/focus.
 * Uses double-buffering for flicker-free updates.
 */
export async function drawOnCanvas(
  canvasElement: HTMLCanvasElement,
  imageList: string[],
  zoom: number = 1,
  focusX: number = 0.5,
  focusY: number = 0.5,
  onDrawComplete?: () => void,
  onImageError?: (failedUrls: string[]) => void,
) {
  if (!canvasElement || !canvasElement.width || !canvasElement.height) return;

  const { tempCanvas } = createTempCanvas(canvasElement);
  const { loaded, failed } = await loadImages(imageList);

  if (failed.length > 0) onImageError?.(failed);
  if (loaded.length === 0) return;

  drawImagesOnCanvas(tempCanvas, loaded, zoom, focusX, focusY);

  requestAnimationFrame(() => {
    copyToCanvas(tempCanvas, canvasElement);
    onDrawComplete?.();
  });
}
