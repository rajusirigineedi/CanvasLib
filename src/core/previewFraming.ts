import type { CanvasViewport } from "./canvasGeometry";
import { zoomPresets, type ZoomPreset } from "./customizer";

/** Source bounds are fractions of the complete registered artwork. Pan is
 * measured in fractions of the unobstructed display area, not image pixels. */
export type PreviewFrame = {
  preset: ZoomPreset;
  left: number;
  top: number;
  right: number;
  bottom: number;
  align: "top" | "center" | "bottom";
  scale: number;
  panX: number;
  panY: number;
};

export type ViewFrame = PreviewFrame & {
  view: number;
  sourceWidth: number;
  sourceHeight: number;
};

export function validPreviewFrame(frame: ViewFrame): boolean {
  const {
    left,
    top,
    right,
    bottom,
    align,
    panX,
    panY,
    scale,
    sourceWidth,
    sourceHeight,
  } = frame;
  return (
    [left, top, right, bottom, panX, panY, scale].every(Number.isFinite) &&
    [sourceWidth, sourceHeight].every(
      (n) => Number.isInteger(n) && n > 0 && n <= 8192,
    ) &&
    left >= 0 &&
    top >= 0 &&
    right <= 1 &&
    bottom <= 1 &&
    right - left >= 0.099999 &&
    bottom - top >= 0.099999 &&
    ["top", "center", "bottom"].includes(align) &&
    scale >= 0.5 &&
    scale <= 3 &&
    Math.abs(panX) <= 0.5 &&
    Math.abs(panY) <= 0.5
  );
}

export function previewFrameFor(
  frames: ViewFrame[] | undefined,
  view: number,
  preset: ZoomPreset,
): ViewFrame | undefined {
  if (!Array.isArray(frames)) return undefined;
  return frames.find(
    (f) => f?.view === view && f.preset === preset && validPreviewFrame(f),
  );
}

/** Convert a source region to a uniform scale and translation. This also
 * handles letterboxing, where focus alone cannot move the image. */
export function previewViewport(
  preset: ZoomPreset,
  frame: ViewFrame | undefined,
  width: number,
  height: number,
  visibleHeight = height,
): CanvasViewport {
  if (
    !frame ||
    frame.preset !== preset ||
    !validPreviewFrame(frame) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0 ||
    !Number.isFinite(visibleHeight) ||
    visibleHeight <= 0 ||
    visibleHeight > height
  )
    return zoomPresets[preset];

  const { sourceWidth: w, sourceHeight: h, left, top, right, bottom, align } = frame;
  const fit = Math.min(width / w, height / h);
  const scale =
    frame.scale *
    Math.min(width / (w * (right - left)), visibleHeight / (h * (bottom - top)));
  const anchor = align === "top" ? 0 : align === "bottom" ? 1 : 0.5;
  const sourceY = top + (bottom - top) * anchor;
  return {
    zoom: scale / fit,
    focusX: 0.5,
    focusY: 0.5,
    offsetX: frame.panX + ((0.5 - (left + right) / 2) * w * scale) / width,
    offsetY:
      ((frame.panY + anchor) * visibleHeight) / height -
      0.5 +
      ((0.5 - sourceY) * h * scale) / height,
  };
}
