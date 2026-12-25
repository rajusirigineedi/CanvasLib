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
