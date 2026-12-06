import assert from "node:assert/strict";
import { test } from "node:test";
import { composeWindowsStagingLock } from "../windows-staging-lock.mjs";

const ref = "file:../tarballs/local-1.0.0.tgz";
const packed = "file:C:/work/staging/tarballs/local-1.0.0.tgz";
const external = { version: "2.0.0", resolved: "https://registry.npmjs.org/public/-/public-2.0.0.tgz", integrity: "sha512-test" };
const fixture = () => ({
  template: { name: "test", lockfileVersion: 3, packages: {
    "": { name: "test", dependencies: { local: ref } },
    "node_modules/local": { version: "1.0.0", resolved: ref, dependencies: { public: "^2.0.0" } },
    "node_modules/public": external,
  } },
  app: { name: "test", version: "1.2.3", dependencies: { local: packed } },
  locals: { local: { manifest: { name: "local", version: "1.0.0", dependencies: { public: "^2.0.0" } }, reference: packed, bytes: Buffer.from("packed bytes") } },
});

test("refaz apenas os campos locais do lock e conserva cada integridade externa", () => {
  const input = fixture();
  const actual = composeWindowsStagingLock(input);
  assert.equal(actual.version, "1.2.3");
  assert.equal(actual.packages[""].dependencies.local, packed);
  assert.match(actual.packages["node_modules/local"].integrity, /^sha512-/);
  assert.deepEqual(actual.packages["node_modules/public"], external);
  assert.equal(input.template.packages["node_modules/local"].resolved, ref);
});

test("recusa dependências de workspace novas e pacotes externos sem integridade", () => {
  const drift = fixture();
  drift.locals.local.manifest.dependencies.public = "^3.0.0";
  assert.throws(() => composeWindowsStagingLock(drift), /manifesto.*local/);
  const tampered = fixture();
  tampered.template.packages["node_modules/public"] = { ...external, integrity: undefined };
  assert.throws(() => composeWindowsStagingLock(tampered), /integridade/);
});
