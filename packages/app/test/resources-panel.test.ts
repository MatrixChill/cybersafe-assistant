import test from "node:test";
import assert from "node:assert/strict";
import { mergeSelfUsage } from "../src/components/ResourcesPanel";

test("service and API usage come from the Monitor process list by pid; unknown stays unmeasured", () => {
  const merged = mergeSelfUsage(
    [{ pid: 1, role: "interface", cpuPercent: 1, memoryMb: 100 }, { pid: 2, role: "service", cpuPercent: null, memoryMb: null }, { pid: 3, role: "api", cpuPercent: null, memoryMb: null }],
    [{ pid: 2, name: "node", cpu: 0.44, memoryMb: 80.6 } as never],
  );
  assert.deepEqual(merged[1], { pid: 2, role: "service", cpuPercent: 0.4, memoryMb: 81 });
  assert.equal(merged[2].memoryMb, null);
});
