import assert from "node:assert/strict";
import test from "node:test";
import { localEnglishVoice, spokenWorkload } from "../src/components/call-preview.ts";

test("reads both assignments, durations and deadline aloud", () => {
  const script = spokenWorkload("Order ORD-609A34. Your assigned work: cut: 25 units (~150m); stitch: 1 units (~14m). Due 26 Dec 2026.");
  assert.equal(script, "Order O R D, 6 0 9 A 3 4. Your assigned work: cut: 25 units, about 150 minutes. stitch: 1 unit, about 14 minutes. Due 26 Dec 2026.");
});

test("uses local English voices only, preferring Indian English", () => {
  const remote = { lang: "en-IN", localService: false };
  const local = { lang: "en-US", localService: true };
  const indian = { lang: "en_IN", localService: true };
  assert.equal(localEnglishVoice([remote, local, indian]), indian);
  assert.equal(localEnglishVoice([remote, local]), local);
  assert.equal(localEnglishVoice([remote, { lang: "hi-IN", localService: true }]), undefined);
});
