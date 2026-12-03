import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStartupList, listStartupApps, setStartupEnabled, isProtected } from "../src/startup-apps.ts";

const listing = {
  hkcuRun: [{ name: "Discord", data: "C:\\Users\\u\\AppData\\Local\\Discord\\Update.exe --processStart Discord.exe" },
            { name: "CyberSafe Assistant", data: "C:\\Program Files\\CyberSafe\\CyberSafe.exe --hidden" }],
  hklmRun: [{ name: "SecurityHealth", data: "%windir%\\system32\\SecurityHealthSystray.exe" },
            { name: "Vendor", data: "C:\\vendor.exe" }],
  hklmRun32: { name: "Old32", data: "C:\\old.exe" },
  userFolder: [{ name: "Notes.lnk", data: "C:\\...\\Startup\\Notes.lnk" }],
  commonFolder: [],
  approved: { "user-run": { Discord: 3 }, "user-folder": { "Notes.lnk": 2 } },
};

test("listing marks disabled entries, scope and protection", async () => {
  const apps = await listStartupApps(async () => JSON.stringify(listing));
  const by = Object.fromEntries(apps.map((a) => [a.name, a]));
  assert.equal(by.Discord.enabled, false, "0x03 = disabled");
  assert.equal(by.Discord.canToggle, true);
  assert.equal(by["Notes.lnk"].enabled, true);
  assert.equal(by["CyberSafe Assistant"].canToggle, false);
  assert.equal(by["CyberSafe Assistant"].reason, "protected");
  assert.equal(by.SecurityHealth.reason, "protected");
  assert.equal(by.Vendor.canToggle, false);
  assert.equal(by.Vendor.reason, "needs-admin");
  assert.equal(by.Old32.source, "machine-run32", "single PowerShell object is accepted as a one-item list");
});

test("toggle passes the name through the environment and verifies Windows' answer", async () => {
  const calls = [];
  const run = async (script, env) => {
    calls.push(env);
    if (!env) return JSON.stringify(listing);
    return "2"; // enabled
  };
  const { before, after } = await setStartupEnabled("user-run:Discord", true, run);
  assert.equal(before.enabled, false);
  assert.equal(after.enabled, true);
  assert.deepEqual(calls[1], { CS_STARTUP_NAME: "Discord", CS_STARTUP_KIND: "user-run", CS_STARTUP_ENABLE: "1" });
});

test("toggle refuses unknown, machine-wide and protected entries, and an unconfirmed write", async () => {
  const run = async (_s, env) => (env ? "3" : JSON.stringify(listing));
  await assert.rejects(setStartupEnabled("user-run:Nope", false, run), /já não está/);
  await assert.rejects(setStartupEnabled("machine-run:Vendor", false, run), /não pode ser alterado/);
  await assert.rejects(setStartupEnabled("user-run:CyberSafe Assistant", false, run), /não pode ser alterado/);
  await assert.rejects(setStartupEnabled(42, false, run), /inválido/);
  await assert.rejects(setStartupEnabled("user-run:Discord", true, run), /não confirmou/);
});

test("protection matches security software by name or command", () => {
  assert.ok(isProtected("x", "C:\\Program Files\\Windows Defender\\MSASCuiL.exe"));
  assert.ok(!isProtected("Spotify", "C:\\Spotify.exe"));
  assert.equal(buildStartupList({ ...listing, approved: undefined }).find((a) => a.name === "Discord").enabled, true);
});
