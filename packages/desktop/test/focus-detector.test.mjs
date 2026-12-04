import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFocusState, updateAutoGame, AUTO_GAME_IDLE, isFocusBusy } from "../src/focus-detector.ts";

test("parseFocusState aceita só a saída esperada", () => {
  assert.equal(parseFocusState('{"ok":true,"state":3}\n'), 3);
  assert.equal(parseFocusState('{"ok":false}'), null);
  assert.equal(parseFocusState('{"ok":true,"state":99}'), null);
  assert.equal(parseFocusState("lixo"), null);
});

test("ecrã inteiro, D3D e apresentação contam; o estado normal não", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(isFocusBusy), [false, true, true, true, false, false, false]);
});

test("histerese: entra após 2 leituras ocupadas e sai após 3 livres", () => {
  let m = AUTO_GAME_IDLE;
  m = updateAutoGame(m, 3); assert.equal(m.active, false);
  m = updateAutoGame(m, null); assert.equal(m.active, false);
  m = updateAutoGame(m, 3); assert.equal(m.active, false, "uma falha interrompe a sequência de entrada");
  m = updateAutoGame(m, 3); assert.equal(m.active, true);
  m = updateAutoGame(m, 5); m = updateAutoGame(m, 5); assert.equal(m.active, true);
  m = updateAutoGame(m, 2); assert.equal(m.active, true, "voltar a ocupado reinicia a contagem de saída");
  m = updateAutoGame(m, 5); m = updateAutoGame(m, 5); m = updateAutoGame(m, 5); assert.equal(m.active, false);
});

test("três leituras em falta expiram o modo automático; uma falha breve é tolerada", () => {
  const active = updateAutoGame(updateAutoGame(AUTO_GAME_IDLE, 3), 3);
  const missed = updateAutoGame(updateAutoGame(active, null), null);
  assert.equal(missed.active, true);
  assert.equal(updateAutoGame(missed, null).active, false);
  const recovered = updateAutoGame(missed, 3);
  assert.equal(updateAutoGame(recovered, null).active, true);
});
test("Linux GameMode: ClientCount > 0 conta como jogo; resposta estranha é leitura nula", async () => {
  const { focusStateFromGameMode } = await import("../src/focus-detector.ts");
  assert.equal(focusStateFromGameMode("v i 2\n"), 3);
  assert.equal(focusStateFromGameMode("v i 0"), 5);
  assert.equal(focusStateFromGameMode("Failed to connect"), null);
});
