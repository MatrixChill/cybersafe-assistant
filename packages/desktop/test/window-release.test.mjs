import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { hiddenReleaseDelayMs, hiddenReleaseRemainingMs, shouldReleaseHiddenWindow, hiddenReleaseLevel } from "../src/window-release.ts";

test("liberta mais cedo quanto mais apertado está o computador", () => {
  assert.ok(hiddenReleaseDelayMs("minimal") < hiddenReleaseDelayMs("reduced"));
  assert.ok(hiddenReleaseDelayMs("reduced") < hiddenReleaseDelayMs("normal"));
  assert.equal(hiddenReleaseDelayMs(null), hiddenReleaseDelayMs("normal"));
  assert.equal(hiddenReleaseDelayMs("minimal"), 30_000);
});

test("agravar a pressão usa o tempo já passado com o renderer escondido", () => {
  assert.equal(hiddenReleaseRemainingMs("normal", 20_000), 580_000);
  assert.equal(hiddenReleaseRemainingMs("minimal", 20_000), 10_000);
  assert.equal(hiddenReleaseRemainingMs("minimal", 35_000), 0);
  assert.equal(hiddenReleaseRemainingMs("reduced", 35_000), 85_000);
});

test("só liberta uma janela escondida e sem diálogo pendente", () => {
  const hidden = { visible: false, minimized: false, quitting: false, awaitingRenderer: false };
  assert.equal(shouldReleaseHiddenWindow(hidden), true);
  for (const guard of Object.keys(hidden)) {
    assert.equal(shouldReleaseHiddenWindow({ ...hidden, [guard]: true }), false, guard);
  }
});

test("o prazo armado não recua quando a pressão alivia antes dos 30 segundos", () => {
  let scheduled = hiddenReleaseLevel("normal");
  scheduled = hiddenReleaseLevel("minimal", scheduled);
  assert.equal(hiddenReleaseRemainingMs(scheduled, 18_000), 12_000);
  scheduled = hiddenReleaseLevel("reduced", scheduled);
  assert.equal(hiddenReleaseRemainingMs(scheduled, 27_000), 3_000);
  assert.equal(hiddenReleaseRemainingMs(scheduled, 30_000), 0);
  assert.equal(hiddenReleaseLevel("normal"), "normal");
});

test("se Minimal só for decidido aos 70 segundos, liberta no próprio tick", () => {
  const scheduled = hiddenReleaseLevel("minimal", "reduced");
  assert.equal(hiddenReleaseRemainingMs(scheduled, 70_000), 0);
});

test("o temporizador do processo principal preserva 30 s até destruir só a janela oculta", () => {
  const src = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  const ast = ts.createSourceFile("main.ts", src, ts.ScriptTarget.Latest, true);
  const names = new Set(["cancelHiddenRelease", "scheduleHiddenRelease"]);
  const functions = ast.statements.filter((n) => ts.isFunctionDeclaration(n) && names.has(n.name?.text));
  assert.equal(functions.length, names.size);
  const compiled = ts.transpileModule(functions.map((n) => n.getText(ast)).join("\n"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;

  let now = 0;
  const timers = new Map();
  const releases = [];
  const win = {
    isDestroyed: () => false, isVisible: () => false, isMinimized: () => false,
    destroy: () => releases.push(now),
  };
  const state = { level: "normal" };
  const context = runInNewContext(compiled + "\n({ scheduleHiddenRelease, cancelHiddenRelease })", {
    hiddenRelease: null, controllerState: state, mainWindow: win, isQuitting: false,
    exitConfirmResolve: null, initialWindowPresentation: null, performance: { now: () => now },
    hiddenReleaseDelayMs, hiddenReleaseLevel, hiddenReleaseRemainingMs, shouldReleaseHiddenWindow,
    logExitEvent: () => {},
    setTimeout: (callback, delay) => { timers.set(callback, now + delay); return callback; },
    clearTimeout: (timer) => timers.delete(timer),
  });
  const advance = (at) => {
    now = at;
    for (const [run, deadline] of timers) {
      if (deadline > now) continue;
      timers.delete(run);
      run();
    }
  };
  const step = (at, level) => {
    advance(at);
    state.level = level;
    context.scheduleHiddenRelease(win);
  };
  step(0, "normal");
  step(18_000, "minimal");
  step(27_000, "reduced");
  advance(29_999);
  assert.deepEqual(releases, []);
  advance(30_000);
  assert.deepEqual(releases, [30_000]);
  assert.equal(timers.size, 0);
});
