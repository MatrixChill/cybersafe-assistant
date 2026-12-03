import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { listXdgAutostart, setXdgAutostart, parseDesktopEntry, parseProfileList, readLinuxPower, setLinuxPower, xdgDirs } from "../src/linux-optimize.ts";
import { planTempCleanup } from "../src/temp-cleanup.ts";

function memFs(files) {
  const m = new Map(Object.entries(files));
  return {
    m,
    readdir: (d) => [...m.keys()].filter((k) => path.dirname(k) === d).map((k) => path.basename(k)),
    readFile: (p) => { if (!m.has(p)) throw new Error("ENOENT"); return m.get(p); },
    writeFile: (p, d) => m.set(p, d),
    unlink: (p) => m.delete(p),
    exists: (p) => m.has(p),
    mkdirp: () => {},
    isSymlink: () => false,
  };
}
const dirs = { user: path.join("/h", ".config", "autostart"), system: [path.join("/etc", "xdg", "autostart")] };
const U = (f) => path.join(dirs.user, f), S = (f) => path.join(dirs.system[0], f);

test("XDG dirs honour XDG_CONFIG_HOME only when absolute", () => {
  assert.equal(xdgDirs({ XDG_CONFIG_HOME: "rel" }, "/h").user, path.join("/h", ".config", "autostart"));
  assert.equal(xdgDirs({ XDG_CONFIG_HOME: "/c" }, "/h").user, path.join("/c", "autostart"));
});

test("desktop entry parsing keeps only [Desktop Entry]", () => {
  assert.deepEqual(parseDesktopEntry("[Desktop Entry]\nName=A\nExec=a\n[Desktop Action x]\nName=B"), { Name: "A", Exec: "a" });
});

test("list merges user overrides, filters by desktop and protects security entries", () => {
  const f = memFs({
    [S("tracker.desktop")]: "[Desktop Entry]\nName=Tracker\nExec=tracker",
    [U("tracker.desktop")]: "[Desktop Entry]\nHidden=true",
    [S("kde-only.desktop")]: "[Desktop Entry]\nName=K\nExec=k\nOnlyShowIn=KDE;",
    [S("clamav.desktop")]: "[Desktop Entry]\nName=ClamTk\nExec=clamtk",
    [U("chat.desktop")]: "[Desktop Entry]\nName=Chat\nExec=chat",
  });
  const list = listXdgAutostart(dirs, f, "GNOME");
  assert.deepEqual(list.map((a) => a.name), ["Chat", "ClamTk", "Tracker"]);
  assert.equal(list.find((a) => a.name === "Tracker").enabled, false);
  assert.equal(list.find((a) => a.name === "ClamTk").canToggle, false);
});

test("disabling a system entry writes a marked user copy; enabling removes it (system file untouched)", () => {
  const sys = "[Desktop Entry]\nName=Tracker\nExec=tracker";
  const f = memFs({ [S("tracker.desktop")]: sys });
  setXdgAutostart("xdg-system:tracker.desktop", false, dirs, f, "GNOME");
  assert.match(f.m.get(U("tracker.desktop")), /Hidden=true/);
  assert.match(f.m.get(U("tracker.desktop")), /X-CyberSafe-Override=true/);
  setXdgAutostart("xdg-system:tracker.desktop", true, dirs, f, "GNOME");
  assert.equal(f.m.has(U("tracker.desktop")), false);
  assert.equal(f.m.get(S("tracker.desktop")), sys);
});

test("a user entry is toggled in place and keeps its other keys", () => {
  const f = memFs({ [U("chat.desktop")]: "[Desktop Entry]\nName=Chat\nExec=chat --min" });
  setXdgAutostart("xdg-user:chat.desktop", false, dirs, f, "");
  setXdgAutostart("xdg-user:chat.desktop", true, dirs, f, "");
  assert.equal(f.m.get(U("chat.desktop")), "[Desktop Entry]\nName=Chat\nExec=chat --min");
});

test("unknown, protected or path-like ids are refused", () => {
  const f = memFs({ [S("clamav.desktop")]: "[Desktop Entry]\nName=ClamTk\nExec=clamtk" });
  assert.throws(() => setXdgAutostart("xdg-system:../../etc/passwd", false, dirs, f), /já não está/);
  assert.throws(() => setXdgAutostart("xdg-system:clamav.desktop", false, dirs, f), /não pode/);
  assert.throws(() => setXdgAutostart(42, false, dirs, f), /inválido/);
});

const LIST = "  performance:\n    CpuDriver: intel_pstate\n\n* balanced:\n    CpuDriver: intel_pstate\n\n  power-saver:\n    CpuDriver: intel_pstate\n";

test("powerprofilesctl list is parsed and the active profile found", () => {
  const { plans, active } = parseProfileList(LIST);
  assert.deepEqual(plans.map((p) => p.guid), ["performance", "balanced", "power-saver"]);
  assert.equal(active, "balanced");
});

test("without power-profiles-daemon power is unavailable, not emulated", async () => {
  assert.equal(await readLinuxPower(true, async () => { throw new Error("ENOENT"); }), null);
});

test("on battery with performance → advise balanced", async () => {
  const s = await readLinuxPower(true, async () => LIST.replace("* balanced", "  balanced").replace("  performance", "* performance"));
  assert.equal(s.recommendation.guid, "balanced");
});

test("set validates the profile name and verifies the result", async () => {
  const calls = [];
  let active = "balanced";
  const run = async (a) => { calls.push(a.join(" ")); if (a[0] === "set") active = a[1]; return a[0] === "get" ? active + "\n" : LIST; };
  await assert.rejects(setLinuxPower("turbo; rm -rf /", run), /inválido/);
  const r = await setLinuxPower("power-saver", run);
  assert.deepEqual(r, { previousGuid: "balanced", activeGuid: "power-saver" });
  assert.ok(calls.includes("set power-saver"));
});

test("temp plan skips files of other users on shared /tmp", async () => {
  const st = (uid, file = true) => ({ isFile: () => file, isDirectory: () => !file, isSymbolicLink: () => false, size: 10, mtimeMs: 0, uid });
  const R = path.resolve("/tmp"), J = (...p) => path.join(R, ...p);
  const tree = { [R]: ["mine", "root", "sub"], [J("sub")]: ["deep"] };
  const stats = { [J("mine")]: st(1000), [J("root")]: st(0), [J("sub")]: st(1000, false), [J("sub", "deep")]: st(1000) };
  const plan = await planTempCleanup(R, { readdir: (d) => tree[d] ?? [], lstat: (p) => stats[p], now: 10 ** 13, ownerUid: 1000 });
  assert.equal(plan.eligibleFiles, 2);
  assert.ok(plan.files.every((f) => !f.path.endsWith("root")));
});
