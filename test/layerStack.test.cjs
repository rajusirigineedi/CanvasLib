const { test } = require("node:test");
const assert = require("node:assert/strict");
const initCanvasKit = require("canvaskit-wasm");
const { prepareLayerStack } = require("../dist/cjs/native/layerStack");

test("Skia combines a transparent overlay at source size before filtering", async (t) => {
  const kit = await initCanvasKit();
  const info = {
    width: 3,
    height: 1,
    colorSpace: kit.ColorSpace.SRGB,
    colorType: kit.ColorType.RGBA_8888,
    alphaType: kit.AlphaType.Unpremul,
  };
  function layer(source, bytes) {
    const image = kit.MakeImage(info, Uint8Array.from(bytes), 12);
    t.after(() => image.delete());
    return { source, image };
  }
  const denim = [80, 140, 200, 255];
  const clear = [0, 0, 0, 0];
  const base = layer("base", [...clear, ...denim, ...denim]);
  const pocket = layer("pocket", [...clear, ...clear, 140, 100, 60, 128]);
  const skia = {
    Surface: { Make: (w, h) => kit.MakeSurface(w, h) },
    Color: () => kit.TRANSPARENT,
  };
  const stack = prepareLayerStack([base, pocket], skia);
  assert.equal(stack.layers.length, 1);
  const image = stack.composite;
  t.after(() => image.delete());
  assert.equal(stack.layers[0].image, image);
  assert.deepEqual(
    [...image.readPixels(0, 0, info)],
    [...clear, ...denim, 110, 120, 130, 255],
  );
  // Reusing the cached inputs in a different order must change the result.
  const reversed = prepareLayerStack([pocket, base], skia).composite;
  t.after(() => reversed.delete());
  assert.deepEqual(
    [...reversed.readPixels(0, 0, info)],
    [...clear, ...denim, ...denim],
  );
});

const layer = (width) => ({ image: { width: () => width, height: () => 8 } });

test("empty, single and mixed-size stacks keep the original draw path", () => {
  let allocations = 0;
  const skia = {
    Surface: {
      Make() {
        allocations++;
      },
    },
  };
  for (const layers of [[], [layer(8)], [layer(8), layer(9)]]) {
    assert.equal(prepareLayerStack(layers, skia).layers, layers);
  }
  assert.equal(allocations, 0);
});

test("a failed surface or snapshot leaves cached inputs available for direct drawing", () => {
  const layers = [layer(8), layer(8)];
  let disposed = 0;
  const surface = {
    getCanvas: () => ({ clear() {}, drawImage() {} }),
    flush() {},
    makeImageSnapshot() {
      throw Error("out of memory");
    },
    dispose() {
      disposed++;
    },
  };
  for (const result of [null, surface]) {
    const skia = { Surface: { Make: () => result }, Color: () => 0 };
    assert.equal(prepareLayerStack(layers, skia).layers, layers);
  }
  assert.equal(disposed, 1);
});
