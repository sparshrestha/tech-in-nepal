import test from "node:test";
import assert from "node:assert/strict";
import { renderStatsSvg } from "../scripts/stats-svg.mjs";

test("draws one labelled column per number in both themes", () => {
  const stats = [[120, "listings"], [17, "categories"]];
  const light = renderStatsSvg(stats, "light");

  assert.match(light, /aria-label="120 listings, 17 categories"/);
  assert.match(light, /width="360"/);
  assert.match(light, />120<\/text>.*>listings<\/text>/);
  assert.notEqual(renderStatsSvg(stats, "dark"), light);
});
