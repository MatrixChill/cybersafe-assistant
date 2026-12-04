import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";

test("reaplica o nível ao novo serviço após reconexão, sem duplicar pedidos", () => {
  const source = fs.readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  const ast = ts.createSourceFile("main.ts", source, ts.ScriptTarget.Latest, true);
  const selected = ast.statements.filter(node =>
    ts.isFunctionDeclaration(node) && ["syncServiceResourceLevel", "wireRealtimeEvents"].includes(node.name?.text)
    || ts.isVariableStatement(node) && node.declarationList.declarations.some(decl => decl.name.getText(ast) === "sentServiceLevel"));
  assert.equal(selected.length, 3);
  const code = ts.transpileModule(selected.map(node => node.getText(ast)).join("\n"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 }
  }).outputText;
  const requests = [];
  let connection;
  const noop = () => {};
  const client = {
    isConnected: true,
    onConnectionState: callback => { connection = callback; },
    onEvent: noop,
    request: async (method, { level, gameMode }) => { requests.push([method, level, gameMode]); },
  };
  const context = vm.createContext({
    client, isQuitting: false, isServiceRunning: true, trayScanInfo: null, mainWindow: null,
    traySnapshot: { paint: noop }, DEFAULT_TRAY_SNAPSHOT: {},
    updateTrayMenu: noop, updateTrayIcon: noop, updateServiceStatus: noop,
    securityNotifications: { handleConnectionState: noop },
  });
  vm.runInContext(code + "\nwireRealtimeEvents();", context);
  const tick = () => vm.runInContext('syncServiceResourceLevel("minimal", true)', context);
  tick();
  tick();
  client.isConnected = false;
  connection(false);
  tick();
  client.isConnected = true;
  connection(true);
  tick();
  tick();
  assert.deepEqual(requests, Array.from({ length: 2 }, () => ["resources.setLevel", "minimal", true]));
});
