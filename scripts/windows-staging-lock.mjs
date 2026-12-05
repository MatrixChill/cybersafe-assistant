import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

export function composeWindowsStagingLock({ template, app, locals }) {
  const lock = structuredClone(template);
  if (lock.lockfileVersion !== 3 || lock.name !== app.name || !lock.packages?.[""]) {
    throw new Error("Lock de staging inválido");
  }
  const packages = lock.packages;
  const references = new Map(Object.values(locals).map(({ reference }) => [
    "file:../tarballs/" + reference.split("/").at(-1), reference,
  ]));
  const resolveDependencies = (dependencies = {}) => Object.fromEntries(
    Object.entries(dependencies).map(([name, value]) => [name, references.get(value) ?? value]),
  );
  for (const [name, { manifest, reference, bytes }] of Object.entries(locals)) {
    const entry = packages["node_modules/" + name];
    if (!entry || manifest.name !== name || entry.version !== manifest.version ||
        references.get(entry.resolved) !== reference ||
        !isDeepStrictEqual(resolveDependencies(entry.dependencies), manifest.dependencies ?? {}) ||
        !isDeepStrictEqual(entry.optionalDependencies ?? {}, manifest.optionalDependencies ?? {})) {
      throw new Error("Lock de staging diverge do manifesto local: " + name);
    }
    entry.dependencies = entry.dependencies && resolveDependencies(entry.dependencies);
    entry.resolved = reference;
    entry.integrity = "sha512-" + createHash("sha512").update(bytes).digest("base64");
  }

  const workspaceReferenceSet = new Set(references.values());
  for (const [name, entry] of Object.entries(packages)) {
    if (!name) continue;
    if (!entry.integrity?.startsWith("sha512-") ||
        (!workspaceReferenceSet.has(entry.resolved) && !entry.resolved?.startsWith("https://registry.npmjs.org/"))) {
      throw new Error("Lock de staging sem origem autorizada e integridade: " + name);
    }
  }
  if (!isDeepStrictEqual(resolveDependencies(packages[""].dependencies), app.dependencies)) {
    throw new Error("Dependências do manifesto de staging divergentes do lock");
  }
  lock.version = app.version;
  packages[""].version = app.version;
  packages[""].dependencies = app.dependencies;
  return lock;
}
