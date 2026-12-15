import { readFile } from "node:fs/promises";
import ts from "typescript";

export async function loadUiModule(file) {
  const source = await readFile(file, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  // A data: module has no package-resolution base. Load the real shared workspace.
  const resolved = compiled.replace(/from ["']@cybersafe\/shared-types["']/g,
    `from ${JSON.stringify(import.meta.resolve("@cybersafe/shared-types"))}`);
  return import(`data:text/javascript;base64,${Buffer.from(resolved).toString("base64")}`);
}
