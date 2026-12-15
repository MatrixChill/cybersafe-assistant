import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chmod, mkdtemp, readFile, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { inspectLinuxExecutable } from "../dist/linux-executable-inspection.js";

const benign = Buffer.from("This is a non-executable test fixture.");
const sha256 = createHash("sha256").update(benign).digest("hex");

test("Linux inspection reports snapshot evidence, coverage gaps and source replacement without authorising launch", {
  skip: process.platform !== "linux",
}, async () => {
  const dir = await mkdtemp(join(tmpdir(), "cs-inspection-test-"));
  const original = join(dir, "setup with spaces.exe");
  try {
    await writeFile(original, benign);
    let inspectedPath;
    const result = await inspectLinuxExecutable(original, async (snapshot, signal, bytes) => {
      inspectedPath = snapshot;
      assert.notEqual(snapshot, original);
      assert.deepEqual(await readFile(snapshot), benign);
      assert.equal(bytes, benign.length);
      assert.equal(signal.aborted, false);
      assert.equal((await stat(snapshot)).mode & 0o777, 0o400);
      return { verdict: "safe", analysisState: "completed", sha256 };
    });
    assert.deepEqual(result, { verdict: "no-indicator", launchAuthorised: false, sha256, size: benign.length });
    await assert.rejects(stat(inspectedPath), { code: "ENOENT" });

    const incomplete = await inspectLinuxExecutable(original, async () => ({ verdict: "safe", sha256 }));
    assert.equal(incomplete.verdict, "inconclusive");
    assert.equal(incomplete.reason, "coverage-incomplete");

    const mismatchedHash = await inspectLinuxExecutable(original, async () => ({ verdict: "safe", analysisState: "completed", sha256: "f".repeat(64) }));
    assert.equal(mismatchedHash.reason, "snapshot-unverified");

    const linked = join(dir, "linked.exe");
    await symlink(original, linked);
    const never = () => assert.fail("An invalid target reached the scanner");
    assert.equal((await inspectLinuxExecutable(linked, never)).reason, "input-unavailable");
    assert.equal((await inspectLinuxExecutable(join(dir, "document.txt"), never)).reason, "invalid-target");

    const changed = await inspectLinuxExecutable(original, async () => {
      await rename(original, join(dir, "original.exe"));
      await writeFile(original, "Another benign fixture");
      return { verdict: "safe", analysisState: "completed", sha256 };
    });
    assert.equal(changed.reason, "source-changed");
    assert.equal(changed.launchAuthorised, false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("Linux inspection discards stale evidence when the private snapshot changes during analysis", {
  skip: process.platform !== "linux",
}, async () => {
  const dir = await mkdtemp(join(tmpdir(), "cs-inspection-change-"));
  const original = join(dir, "control.exe");
  try {
    await writeFile(original, benign);
    const result = await inspectLinuxExecutable(original, async snapshot => {
      assert.deepEqual(await readFile(snapshot), benign);
      await chmod(snapshot, 0o600);
      await writeFile(snapshot, Buffer.alloc(benign.length));
      return { verdict: "safe", analysisState: "completed", sha256 };
    });
    assert.deepEqual(result, { verdict: "inconclusive", reason: "snapshot-unverified", launchAuthorised: false });
    assert.deepEqual(await readFile(original), benign);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
