import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const roots = ["packages/app/src", "packages/desktop/src", "packages/service/src", "scripts/setup-ui", "packages/desktop/build/installer"];
const attributes = new Set(["aria-label", "alt", "placeholder", "title", "label", "description", "heading", "emptyMessage"]);
const productCalls = new Set(["text", "translate", "languageText"]);
const securityTerms = /prote[cç]|protect|detect|dete[cç]|quarenten|quarantine|trust|confian[cç]|assinatura|signature|consent|cobertura|coverage|falh|error|erro|indispon|unavailab|autoriza|authentic|publisher|editor|veredic|verdict|conclus|integrity|integridade|delete|elimin|desativ|disabl|timeout/i;
const canonical = value => value.replace(/\s+/gu, " ").trim();
const git = args => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
const displayText = value => /\p{L}/u.test(value.replace(/&[a-z]+;/giu, "")) && !/^\s*(?:https?:\/\/|[A-Z0-9._/-]{2,}$)/u.test(value)
  && !/^(?:[\w-]+[./])+[\w.-]+$/u.test(value.trim())
  // Example addresses and BCP 47 tags are data, not interface copy.
  && !/^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/u.test(value.trim())
  && !/^[a-z]{2,3}(?:-[A-Z]{2})?$/u.test(value.trim())
  // Identifiers and ARIA tokens: snake/kebab case, booleans, single letters.
  && !/^[a-z0-9]+(?:[_-][a-z0-9]+)+$/u.test(value.trim())
  && !/^(?:true|false|legacy|page|step|location|date|time|active|inactive|polite|assertive|off|on|dialog|[a-z])$/u.test(value.trim());
// Product and module names stay the same in both languages (see
// docs/i18n/GLOSSARY.md). Keep this list short and exact.
const productNames = new Set(["CyberSafe", "CyberSafe Assistant", "CYBERSAFE ASSISTANT", "Business Security Center", "Business Center", "Matrix", "Email", "Electron", "Free", "PC Center", "MATRIX", "Ultra Lite", "Network Shield", "Developer Shield", "Archive Inspector", "Script Analyzer", "Orbital", "VirusTotal", "ClamAV", "YARA", "Windows Defender", "Microsoft Defender"]);
// Attributes whose values are never shown to the user.
const nonVisibleAttribute = /^(?:role|className|class|key|id|htmlFor|type|name|value|tone|variant|status|state|kind|mode|size|href|src|target|rel|lang|dir|aria-(?:current|live|hidden|expanded|pressed|selected|checked|controls|describedby|labelledby|haspopup|invalid|busy|disabled|modal|orientation|sort)|data-[\w-]+)$/u;
// Text already inside a branch chosen by the active language, such as
// `language === "en" ? <>…</> : <>…</>` or `language === "en" && …`.
const languageBranch = /\blanguage\s*[!=]==\s*["'](?:en|pt-PT)["']/u;

function literal(node) {
  if (ts.isStringLiteralLike(node)) return { value: node.text, variables: [], plurals: [] };
  if (!ts.isTemplateExpression(node)) return null;
  const variables = [];
  const plurals = [];
  let value = node.head.text;
  for (const { expression, literal: part } of node.templateSpans) {
    const name = expression.getText().replace(/\s/gu, "");
    if (ts.isConditionalExpression(expression)) {
      plurals.push(expression.condition.getText().replace(/\s/gu, ""));
      value += `{${expression.getText()}}${part.text}`;
    } else {
      variables.push(name);
      value += `{${name}}${part.text}`;
    }
  }
  return { value, variables: variables.sort(), plurals: plurals.sort() };
}

function auditTypeScript(file, source, rows, errors, memory) {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const location = node => ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1;
  const record = (node, kind, value, range = node) => {
    value = canonical(value);
    if (!displayText(value) || productNames.has(value.trim())) return;
    for (let ancestor = node.parent; ancestor && !ts.isFunctionLike(ancestor); ancestor = ancestor.parent) {
      // Values of non-visible attributes (role, className, data-*, key, tone…) are tokens.
      if (ts.isJsxAttribute(ancestor) && nonVisibleAttribute.test(ancestor.name.getText(ast))) return;
      // Already inside a localized call such as text(PT, EN).
      if (ts.isCallExpression(ancestor) && /^(?:text|languageText|translate)$/u.test(ancestor.expression.getText(ast))) return;
      const condition = ts.isConditionalExpression(ancestor) ? ancestor.condition
        : ts.isBinaryExpression(ancestor) && ancestor.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ? ancestor.left : null;
      if (condition && languageBranch.test(condition.getText(ast))) return;
    }
    const row = { file, line: location(node), kind, value };
    if (kind === "jsx" || kind === "attribute") {
      for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
        if (!ts.isFunctionLike(ancestor) || !ancestor.body || !ts.isBlock(ancestor.body)) continue;
        const usesLanguage = ancestor.body.statements.some(statement => ts.isVariableStatement(statement) &&
          statement.declarationList.declarations.some(decl =>
            decl.initializer && ts.isCallExpression(decl.initializer) && decl.initializer.expression.getText(ast) === "useAppLanguage" &&
            ts.isObjectBindingPattern(decl.name) && decl.name.elements.some(element => element.name.getText(ast) === "text")));
        if (usesLanguage) {
          const start = kind === "jsx" ? range.pos : range.getStart(ast);
          row.range = [start, range.end];
          break;
        }
      }
    }
    rows.push(row);
  };
  const pair = (node, pt, en) => {
    const a = literal(pt), b = literal(en);
    if (!a || !b) return;
    if (a.value && !b.value.trim() || b.value && !a.value.trim()) errors.push({ file, line: location(node), kind: "empty-pair", value: a.value || b.value });
    // A reviewed pair may use a different, equivalent expression per language
    // (for example a PT and an EN label map). Mark it on the line above with
    // "i18n-params-reviewed" and a reason; the marker never hides a new pair.
    const previousLine = ast.text.split("\n")[location(node) - 2] ?? "";
    if (JSON.stringify(a.variables) !== JSON.stringify(b.variables) && !previousLine.includes("i18n-params-reviewed")) errors.push({ file, line: location(node), kind: "parameter-mismatch", value: a.variables.join(",") + " / " + b.variables.join(",") });
    // Both sides may choose different grammar; flag it as a review candidate.
    if (a.plurals.length !== b.plurals.length || a.plurals.some((p, i) => p !== b.plurals[i])) {
      rows.push({ file, line: location(node), kind: "plural-review", value: a.value });
    }
    if (ts.isStringLiteralLike(pt) && ts.isStringLiteralLike(en) && displayText(a.value) && b.value.trim()) {
      const key = canonical(a.value);
      const translations = memory.get(key) ?? new Set();
      translations.add(canonical(b.value));
      memory.set(key, translations);
      if (key === canonical(b.value) && /[áàâãçéêíóôõú]|\b(?:não|ficheiros?|análises?|indisponível)\b/i.test(key)) {
        rows.push({ file, line: location(node), kind: "identical-review", value: key });
      }
    }
  };
  const visit = node => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && productCalls.has(node.expression.text)) {
      const offset = node.expression.text === "languageText" ? 1 : 0;
      if (node.arguments.length === offset + 2) pair(node, node.arguments[offset], node.arguments[offset + 1]);
    }
    if (ts.isJsxText(node)) record(node, "jsx", node.getFullText(ast));
    if (ts.isJsxAttribute(node) && attributes.has(node.name.getText(ast)) && node.initializer) {
      if (ts.isStringLiteral(node.initializer)) record(node, "attribute", node.initializer.text, node.initializer);
      else if (node.initializer.expression && ts.isStringLiteralLike(node.initializer.expression)) record(node, "attribute", node.initializer.expression.text);
    }
    if (ts.isJsxExpression(node) && node.expression && ts.isConditionalExpression(node.expression)) {
      for (const branch of [node.expression.whenTrue, node.expression.whenFalse]) {
        if (ts.isStringLiteralLike(branch)) record(branch, "jsx-branch", branch.text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(ast);
}

function auditNative(file, source, errors) {
  if (!file.endsWith("/orbital-installer.nsh")) return;
  const locales = new Map();
  for (const match of source.matchAll(/^LangString (CSOrbital\w+) (1033|2070) "([^"]+)"\s*$/gm)) {
    const [, id, locale, value] = match;
    const pair = locales.get(id) ?? new Map();
    pair.set(locale, value);
    locales.set(id, pair);
  }
  for (const id of new Set([...locales.keys(), ...Array.from(source.matchAll(/\$\((CSOrbital\w+)\)/g), match => match[1])])) {
    const pair = locales.get(id);
    if (!pair || pair.size !== 2) errors.push({ file, line: 1, kind: "missing-installer-language", value: id });
  }
}

function audit(revision, selected = null) {
  const rows = [], errors = [], memory = new Map();
  const names = revision
    ? git(["ls-tree", "-r", "--name-only", "-z", revision, "--", ...roots])
    : git(["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...roots]);
  for (const file of new Set(names.split("\0"))) {
    if (selected && !selected.has(file)) continue;
    if (!/\.(?:tsx?|nsh)$/.test(file) || /\.d\.ts$/.test(file)) continue;
    const source = revision ? git(["show", `${revision}:${file}`]) : readFileSync(resolve(root, file), "utf8");
    if (file.endsWith(".nsh")) auditNative(file, source, errors);
    else auditTypeScript(file, source, rows, errors, memory);
  }
  return { rows, errors, memory };
}

function addedRows(previous, current) {
  const keyOf = ({ file, kind, value }) => JSON.stringify([file, kind, value]);
  const counts = new Map();
  for (const row of previous) {
    const key = keyOf(row);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return current.filter(row => {
    const key = keyOf(row);
    const count = counts.get(key) ?? 0;
    if (count === 0) return true;
    counts.set(key, count - 1);
    return false;
  });
}

const option = process.argv[2];
if (option === "--check") {
  const base = process.argv[3];
  if (base && !/^[0-9a-f]{40}$/i.test(base)) throw new Error("Provide a full Git commit as the comparison base.");
  const selected = base ? new Set(git(["diff", "--name-only", "-z", base, "--", ...roots]).split("\0")) : null;
  const current = audit(null, selected);
  const previous = base ? audit(base, selected) : { errors: [], rows: [] };
  const regressions = addedRows(previous.errors, current.errors);
  if (base) regressions.push(...addedRows(previous.rows, current.rows).filter(row => ["jsx", "attribute", "jsx-branch"].includes(row.kind)));
  for (const row of regressions) console.error(`${row.file}:${row.line} [${row.kind}] ${row.value}`);
  console.log(`i18n audit: ${current.rows.length} review candidates; ${regressions.length} regression(s)`);
  if (regressions.length) process.exitCode = 1;
} else if (option === "--json" || option === "--apply-reuse") {
  const current = audit();
  const candidates = current.rows.map(row => {
    const reused = current.memory.get(row.value);
    return { ...row, reuse: reused?.size === 1 ? [...reused][0] : null, manualReview: securityTerms.test(row.value) || row.kind.endsWith("-review") };
  });
  if (option === "--json") {
    console.log(JSON.stringify({ candidates, errors: current.errors, translationMemory: Object.fromEntries([...current.memory].map(([key, values]) => [key, [...values].sort()])) }, null, 2));
  } else {
    const files = process.argv.slice(3);
    if (!files.length) throw new Error("Specify source files to apply unambiguous, non-security translation reuse.");
    for (const file of new Set(files)) {
      const edits = candidates.filter(row => row.file === file && row.range && row.reuse && row.reuse !== row.value &&
        !row.manualReview && !securityTerms.test(row.reuse) && !row.value.includes("&"));
      if (!edits.length) continue;
      const target = resolve(root, file);
      let source = readFileSync(target, "utf8");
      for (const { range: [start, end], value, reuse, kind } of edits.sort((a, b) => b.range[0] - a.range[0])) {
        const raw = source.slice(start, end);
        const lead = kind === "jsx" && !raw.includes("\n") ? raw.match(/^[ \t]*/)[0] : "";
        const tail = kind === "jsx" && !raw.includes("\n") ? raw.match(/[ \t]*$/)[0] : "";
        const prefix = kind === "jsx" ? raw.match(/^\s*\r?\n[ \t]*/)?.[0] ?? "" : "";
        const suffix = kind === "jsx" ? raw.match(/\r?\n[ \t]*$/)?.[0] ?? "" : "";
        const call = `{text(${JSON.stringify(lead + value + tail)}, ${JSON.stringify(lead + reuse + tail)})}`;
        source = source.slice(0, start) + prefix + call + suffix + source.slice(end);
      }
      writeFileSync(target, source);
      console.log(`${file}: ${edits.length} existing translation(s) reused`);
    }
  }
} else {
  throw new Error("Use --json, --apply-reuse <files>, or --check [base commit].");
}
