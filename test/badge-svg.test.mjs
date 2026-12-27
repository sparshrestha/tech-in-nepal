import test from "node:test";
import assert from "node:assert/strict";
import { renderBadgeSvg } from "../scripts/badge-svg.mjs";

test("draws a self-contained Listed on Tech in Nepal badge in light and dark themes", () => {
  const light = renderBadgeSvg("light");
  const dark = renderBadgeSvg("dark");

  assert.match(light, /aria-label="Listed on Tech in Nepal"/);
  assert.match(light, /width="180" height="44"/);
  assert.match(light, />LISTED ON<\/text>/);
  assert.match(light, />Tech in Nepal<\/text>/);
  assert.notEqual(dark, light);
  assert.throws(() => renderBadgeSvg("sepia"), /Unknown badge theme/);
});
