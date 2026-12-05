import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

const dashboard = new URL("../../packages/app/src/v2/dashboard/", import.meta.url);

test("o código-fonte do Dashboard exclui os efeitos React Bits", () => {
  const effects = new URL("effects/", dashboard);
  assert.ok(!readdirSync(effects).some((name) => /^(Aurora|SpotlightCard)\./.test(name)));
  const entrypoints = [
    new URL("LabDashboard.tsx", dashboard),
    new URL("effects/Effects.tsx", dashboard),
    new URL("../../packages/app/src/main.tsx", import.meta.url),
  ];
  for (const file of entrypoints) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /['"][^'"]*\/(Aurora|SpotlightCard)(?:\.css)?['"]/);
  }
  if (process.env.CYBERSAFE_RENDERER_DIST) {
    const dist = path.resolve(process.env.CYBERSAFE_RENDERER_DIST, "assets");
    for (const file of readdirSync(dist)) {
      if (!/\.(js|css)$/.test(file)) continue;
      assert.doesNotMatch(readFileSync(path.join(dist, file), "utf8"), /aurora-canvas|aurora-container|spotlight-card__grain/);
    }
  }
});
