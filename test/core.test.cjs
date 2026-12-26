const assert = require("node:assert/strict");
const {
  deriveImageList,
  getCustomizerTotal,
  interpolateCanvasViewport,
  resolveCanvasFrame,
} = require("../dist/cjs/core");

const frame = resolveCanvasFrame(800, 1600, 400, 400, {
  zoom: 2,
  focusX: 0.5,
  focusY: 0,
});
assert.deepEqual(frame, {
  x: 0,
  y: 0,
  width: 400,
  height: 800,
});

const nextViewport = interpolateCanvasViewport(
  { zoom: 1, focusX: 0.5, focusY: 0.5 },
  { zoom: 2, focusX: 0, focusY: 1 },
  16,
  0,
);
assert.deepEqual(nextViewport, { zoom: 2, focusX: 0, focusY: 1 });

const product = {
  id: "pants-1",
  basePrice: 1000,
  defaultVariantId: "blue",
  currentView: 0,
  measurements: [],
  variants: [
    {
      id: "blue",
      price: 150,
      disabledSubElementIndices: {},
    },
  ],
  subElementGroups: [
    {
      id: "base",
      category: "custom",
      selectedSubElementId: 0,
      zPos: 2,
      zoom: "none",
      subElements: [
        {
          id: "base-a",
          renderLayers: [
            {
              id: "front",
              variantId: "blue",
              view: 0,
              zPos: 2,
              image: "https://cdn.example/blue/base.png",
            },
            {
              id: "rear",
              variantId: "blue",
              view: 1,
              zPos: 2,
              image: "https://cdn.example/blue/back.png",
            },
          ],
          price: 25,
          disabledSubElementIndices: {},
        },
      ],
    },
    {
      id: "global",
      category: "global",
      selectedSubElementId: 0,
      zPos: 1,
      zoom: "none",
      subElements: [
        {
          id: "global-a",
          renderLayers: [
            {
              id: "logo",
              variantId: "blue",
              view: 0,
              zPos: 1,
              image: "https://cdn.example/global/logo.png",
            },
          ],
          disabledSubElementIndices: {},
        },
      ],
    },
  ],
};

assert.equal(getCustomizerTotal(product), 1175);
assert.deepEqual(deriveImageList(product), [
  "https://cdn.example/global/logo.png",
  "https://cdn.example/blue/base.png",
]);
assert.deepEqual(deriveImageList(product, { view: 1 }), [
  "https://cdn.example/blue/back.png",
]);
assert.deepEqual(deriveImageList(product, { variantId: "missing" }), []);

console.log("fitt-canvas core contract tests passed");

const {
  previewFrameFor,
  previewViewport,
  zoomPresets,
  resolveMonogramPlacement,
  isCanvasViewportSettled,
} = require("../dist/cjs/core");
const jeans = {
  view: 0,
  sourceWidth: 1086,
  sourceHeight: 1448,
  preset: "none",
  left: 0.17,
  right: 0.8,
  top: 0,
  bottom: 1,
  align: "top",
  scale: 1,
  panX: 0,
  panY: 0,
};
assert.equal(previewFrameFor([jeans], 1, "none"), undefined);
assert.equal(previewFrameFor([jeans], 0, "none"), jeans);
for (const invalid of [
  undefined,
  { ...jeans, right: 0 },
  { ...jeans, scale: Infinity },
  { ...jeans, panX: 3 },
])
  assert.equal(previewViewport("none", invalid, 340, 560), zoomPresets.none);
for (const [w, h] of [
  [440, 742],
  [440, 510],
  [683, 828],
  [1000, 800],
  [280, 810],
]) {
  for (const preset of ["none", "upper", "middle", "lower"]) {
    const area = { ...jeans, preset };
    if (preset === "upper") area.bottom = 0.535;
    if (preset === "lower") {
      area.top = 0.455;
      area.align = "bottom";
    }
    if (preset === "middle") {
      area.top = 0.25;
      area.bottom = 0.75;
      area.align = "center";
    }
    const v = previewViewport(preset, area, w, h);
    const f = resolveCanvasFrame(1086, 1448, w, h, v);
    assert.ok(
      f.x + f.width * area.left >= -1e-6 && f.x + f.width * area.right <= w + 1e-6,
    );
    assert.ok(
      f.y + f.height * area.top >= -1e-6 && f.y + f.height * area.bottom <= h + 1e-6,
    );
    if (area.align === "top") assert.ok(Math.abs(f.y) < 1e-6);
    if (area.align === "bottom") assert.ok(Math.abs(f.y + f.height - h) < 1e-6);
    const label = resolveMonogramPlacement({ x: "10", y: "20" }, w, h, v, 1086, 1448);
    assert.ok(
      Math.abs(label.x - f.x - (10 * f.width) / 1086) < 1e-6 &&
        Math.abs(label.y - f.y - (20 * f.height) / 1448) < 1e-6,
    );
  }
}
const shifted = { ...zoomPresets.none, offsetY: 0.25 };
assert.equal(isCanvasViewportSettled(shifted, zoomPresets.none), false);
const moving = interpolateCanvasViewport(shifted, zoomPresets.none, 16, 200);
assert.ok(moving.offsetY > 0 && moving.offsetY < 0.25);
const openViewport = previewViewport("none", jeans, 440, 792, 510);
const openFrame = resolveCanvasFrame(1086, 1448, 440, 792, openViewport);
assert.ok(Math.abs(openFrame.y) < 1e-6 && Math.abs(openFrame.height - 510) < 1e-6);
