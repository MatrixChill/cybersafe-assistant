import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("Arch recipes keep release and local RC artifacts distinct", { skip: process.platform !== "linux" }, t => {
  const root = mkdtempSync(join(tmpdir(), "cs-arch-recipe-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const recipe = join(root, "scripts/linux-lite/arch");
  mkdirSync(recipe, { recursive: true });
  for (const name of ["prepare-recipe.sh", "PKGBUILD.in"]) {
    copyFileSync(new URL("../linux-lite/arch/" + name, import.meta.url), join(recipe, name));
  }
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  git("init");
  const commitVersion = version => {
    writeFileSync(join(root, "product-version.json"), JSON.stringify({ version }));
    git("add", "product-version.json", "scripts");
    git("-c", "user.name=Recipe fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", "commit", "-m", version);
  };
  const prepare = (...args) => spawnSync("bash", [join(recipe, "prepare-recipe.sh"), ...args], { cwd: root, encoding: "utf8" });

  commitVersion("0.2.6-rc.1");
  assert.equal(prepare("--nigor", "unauthorised").status, 1);
  assert.equal(prepare("--nigor", "--lab", "0", "bad").status, 2);
  const lab = prepare("--nigor", "--lab", "1", "lab");
  assert.equal(lab.status, 0, lab.stderr);
  const labRecipe = readFileSync(join(root, "lab", "PKGBUILD"), "utf8");
  assert.match(labRecipe, /^pkgver=0\.2\.6rc1$/m);
  assert.match(labRecipe, /^_lab_release=1$/m);
  assert.match(readFileSync(join(root, "lab", "SOURCE-IDENTITY"), "utf8"), /distribution=local-lab\npackage_version=0\.2\.6rc1-1\n/);

  assert.equal(prepare("--manual-preview", "2", "wrong-edition").status, 2);
  const manual = prepare("--nigor", "--manual-preview", "2", "manual");
  assert.equal(manual.status, 0, manual.stderr);
  const manualRecipe = readFileSync(join(root, "manual", "PKGBUILD"), "utf8");
  assert.match(manualRecipe, /^_distribution=manual-preview$/m);
  assert.match(manualRecipe, /^_lab_release=2$/m);
  assert.match(manualRecipe, new RegExp("^_source_commit=" + git("rev-parse", "HEAD").trim() + "$", "m"));
  const manualIdentity = readFileSync(join(root, "manual", "SOURCE-IDENTITY"), "utf8");
  assert.match(manualIdentity, /distribution=manual-preview\npackage_version=0\.2\.6rc1-2\nsource_date_epoch=\d+\n/);

  commitVersion("0.2.6");
  assert.equal(prepare("--lab", "1", "ambiguous").status, 1);
  const release = prepare("release");
  assert.equal(release.status, 0, release.stderr);
  const releaseRecipe = readFileSync(join(root, "release", "PKGBUILD"), "utf8");
  assert.match(releaseRecipe, /^pkgver=0\.2\.6$/m);
  assert.match(releaseRecipe, /^_lab_release=0$/m);
  assert.doesNotMatch(readFileSync(join(root, "release", "SOURCE-IDENTITY"), "utf8"), /local-lab/);
});
