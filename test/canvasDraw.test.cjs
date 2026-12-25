const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  drawImagesOnCanvas,
  clearImageCache,
} = require("../dist/cjs/helpers/canvasDraw");

const image = (src, naturalWidth = 1086, naturalHeight = 1448) => ({
  src,
  naturalWidth,
  naturalHeight,
});

function preview(width = 1376, height = 1756, unavailable = false) {
  const allocated = [];
  const ownerDocument = {
    createElement(tag) {
      assert.equal(tag, "canvas");
      const buffer = canvas(300, 150, unavailable);
      allocated.push(buffer);
      return buffer;
    },
  };
  function canvas(width, height, missing) {
    const draws = [],
      clears = [];
    const ctx = {
      drawImage: (...args) => draws.push(args),
      clearRect: (...args) => clears.push(args),
    };
    return {
      ownerDocument,
      width,
      height,
      draws,
      clears,
      ctx,
      getContext: () => (missing ? null : ctx),
    };
  }
  return { target: canvas(width, height, false), allocated };
}

test("registered layers are composited in source order before fractional zoom", () => {
  const { target, allocated } = preview();
  const layers = [image("seat"), image("left"), image("right")];
  drawImagesOnCanvas(target, layers, 1.6, 0.5, -0.25);
  assert.equal(allocated.length, 1);
  const [surface] = allocated;
  assert.deepEqual([surface.width, surface.height], [1086, 1448]);
  assert.equal(surface.ctx.imageSmoothingEnabled, false);
  assert.deepEqual(
    surface.draws,
    layers.map((layer) => [layer, 0, 0]),
  );
  assert.equal(target.draws.length, 1);
  assert.equal(target.draws[0][0], surface);
  assert.equal(target.draws[0][4], 1756 * 1.6);
  assert.equal(target.ctx.imageSmoothingQuality, "high");
});

test("animated zoom and resize reuse a stack, edits and removal redraw it", () => {
  const { target, allocated } = preview();
  const base = image("legs"),
    detail = image("pleat"),
    third = image("fray");
  const layers = [base, detail, third];
  const draw = () => drawImagesOnCanvas(target, layers, 1, 0.5, 0.5);
  draw();
  const [surface] = allocated;
  target.width = 920;
  drawImagesOnCanvas(target, [...layers], 2, 0.5, 0.5);
  assert.equal(surface.draws.length, 3);
  assert.equal(target.draws.length, 2);
  layers.reverse();
  draw();
  assert.deepEqual(
    surface.draws.slice(-3),
    layers.map((layer) => [layer, 0, 0]),
  );
  layers.splice(1, 1);
  draw();
  assert.deepEqual(surface.clears.at(-1), [0, 0, 1086, 1448]);
  assert.deepEqual(surface.draws.slice(-2), [
    [third, 0, 0],
    [base, 0, 0],
  ]);
  base.src = "different-wash";
  draw();
  assert.equal(surface.clears.length, 4);
  layers[0] = image("another-layer");
  draw();
  assert.equal(surface.clears.length, 5);
  assert.equal(allocated.length, 1);
  clearImageCache();
  draw();
  assert.equal(allocated.length, 2);
});

test("native pixels, one layer and mixed-size legacy art stay on the direct path", () => {
  const { target, allocated } = preview(1086, 1448);
  const a = image("a"),
    b = image("b"),
    small = image("text", 800, 1714);
  drawImagesOnCanvas(target, [a, b], 1, 0.5, 0.5);
  assert.deepEqual(target.draws, [
    [a, 0, 0, 1086, 1448],
    [b, 0, 0, 1086, 1448],
  ]);
  drawImagesOnCanvas(target, [a], 2, 0.5, 0.5);
  drawImagesOnCanvas(target, [a, small], 2, 0.5, 0.5);
  assert.equal(allocated.length, 0);
  assert.equal(target.draws.length, 5);
  target.width += 1;
  drawImagesOnCanvas(target, [a, b], 1, 0.5, 0.5);
  assert.equal(allocated.length, 1);
  assert.equal(target.draws.at(-1)[1], 0.5);
});

test("a missing intermediate context keeps the original draw fallback", () => {
  const { target, allocated } = preview(300, 400, true);
  const layers = [image("a"), image("b")];
  drawImagesOnCanvas(target, layers, 1, 0.5, 0.5);
  assert.equal(allocated.length, 1);
  assert.deepEqual(
    target.draws,
    layers.map((layer) => [layer, 0, 0, 300, 400]),
  );
});
