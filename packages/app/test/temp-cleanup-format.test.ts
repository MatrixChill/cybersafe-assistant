import { test } from "node:test";
import assert from "node:assert/strict";
import { formatBytes } from "../src/lib/tempCleanup";

test("formatBytes reports measured bytes without inventing precision", () => {
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(1023), "1023 B");
  assert.equal(formatBytes(1536), "1,5 KB");
  assert.equal(formatBytes(250 * 1024 * 1024), "250 MB");
  assert.equal(formatBytes(-1), "—");
});
