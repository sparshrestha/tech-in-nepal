import test from "node:test";
import assert from "node:assert/strict";
import { parseFirstSeen } from "../scripts/listing-dates.mjs";

test("a listing keeps its original date when its URL changes", () => {
  const firstSeen = parseFirstSeen(
    [
      "\u0000commit 2020-07-01T00:00:00Z",
      "+- [Example](https://old.example.com/) - Old address.",
      "\u0000commit 2026-12-12T00:00:00Z",
      "-- [Example](https://old.example.com/) - Old address.",
      "+- [Example](https://new.example.com/) - New address.",
      "+- [Newcomer](https://newcomer.example.com/) - Added today."
    ].join("\n")
  );

  assert.equal(firstSeen.get("https://new.example.com/").getUTCFullYear(), 2020);
  assert.equal(firstSeen.get("https://newcomer.example.com/").getUTCFullYear(), 2026);
});
