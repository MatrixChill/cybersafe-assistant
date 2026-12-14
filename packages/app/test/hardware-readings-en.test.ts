import { test } from "node:test";
import assert from "node:assert/strict";
import { cpuUsageDisplay } from "../src/lib/cpuUsage";
import { ramUsageDisplay } from "../src/lib/ramUsageDisplay";
import { networkReadingDisplay } from "../src/lib/networkReadings";
import { humanAge } from "../src/lib/diskDisplay";

test("leituras de hardware em EN sem mudar os números nem o estado", () => {
  const cpu = cpuUsageDisplay({ usage: 42, usageStatus: "stale" } as never, "en");
  assert.equal(cpu.text, "42% (last reading)");
  assert.equal(cpu.state, "stale");
  assert.equal(ramUsageDisplay(null as never, "en").text, "Not confirmed");
  assert.equal(networkReadingDisplay({ readStatus: "pending" } as never, "en").label, "Measuring…");
  assert.equal(humanAge(125_000, "en"), "2 min ago");
});

test("PT-PT continua a ser o omisso", () => {
  assert.equal(cpuUsageDisplay({ usage: 42, usageStatus: "stale" } as never).text, "42% (última leitura)");
  assert.equal(humanAge(125_000), "há 2 min");
});
