import { readFile } from "node:fs/promises";

const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
const section = readme.split(/^## /m).find((heading) => heading.startsWith("Downloads oficiais\n") || heading.startsWith("Downloads oficiais\r\n"));
if (!section) throw new Error("Secção de downloads ausente.");
const expected = new Map([
  ["windows", { tag: /^v\d+\.\d+\.\d+$/, asset: /^CyberSafe-Assistant-Setup-(\d+\.\d+\.\d+)\.exe$/, preview: false }],
  ["arch", { tag: /^linux-v\d+\.\d+\.\d+-arch-preview\.\d+$/, asset: /^cybersafe-assistant-linux-lite-(\d+\.\d+\.\d+)-\d+-x86_64\.pkg\.tar\.zst$/, preview: true }],
  ["nigor", { tag: /^nigor-v\d+\.\d+\.\d+-preview\.\d+$/, asset: /^cybersafe-assistant-nigor-(\d+\.\d+\.\d+)-\d+-x86_64\.pkg\.tar\.zst$/, preview: true }],
]);
const found = new Set();
const links = [...section.matchAll(/\(https:\/\/github\.com\/MatrixChill\/cybersafe-assistant\/releases\/download\/([^/\s)]+)\/([^\s)]+)\)/g)];
for (const [, tag, filename] of links) {
  if (filename === "SHA256SUMS.txt") continue;
  const [edition, contract] = [...expected].find(([, candidate]) => candidate.tag.test(tag) && candidate.asset.test(filename)) ?? [];
  if (!contract || found.has(edition)) throw new Error(`Download inesperado ou duplicado: ${filename}`);
  const version = contract.asset.exec(filename)[1];
  if (!tag.includes(`v${version}`)) throw new Error(`Versão divergente: ${filename}`);
  if (!links.some(([, checksumTag, name]) => checksumTag === tag && name === "SHA256SUMS.txt")) {
    throw new Error(`Falta o checksum: ${filename}`);
  }
  found.add(edition);
  if (process.argv.includes("--online")) {
    const url = `https://api.github.com/repos/MatrixChill/cybersafe-assistant/releases/tags/${encodeURIComponent(tag)}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000), redirect: "error" });
    if (!response.ok) throw new Error(`GitHub devolveu HTTP ${response.status} para ${tag}.`);
    const release = await response.json();
    const asset = release.assets.find(({ name }) => name === filename);
    if (release.draft || release.prerelease !== contract.preview || !asset?.size || !/^sha256:[0-9a-f]{64}$/.test(asset.digest)
      || !release.assets.some(({ name }) => name === "SHA256SUMS.txt")) {
      throw new Error(`Asset público ou estado incompatível: ${filename}`);
    }
    console.log(`${edition} ${tag} ${asset.size} bytes ${asset.digest}`);
  }
}
if (found.size !== expected.size) throw new Error("Faltam referências oficiais de Windows, Arch ou Nigor.");
console.log("Downloads oficiais coerentes com as três edições.");
