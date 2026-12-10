import { readFile } from "node:fs/promises";

const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
const section = readme.split(/^## /m).find((heading) => heading.startsWith("Downloads oficiais\n") || heading.startsWith("Downloads oficiais\r\n"));
if (!section) throw new Error("Secção de downloads ausente.");
const expected = new Map([
  ["windows", { tag: /^v\d+\.\d+\.\d+$/, asset: /^CyberSafe-Assistant-Setup-(\d+\.\d+\.\d+)\.exe$/, preview: false }],
  ["arch", { tag: /^linux-v\d+\.\d+\.\d+-arch-preview\.\d+$/, asset: /^cybersafe-assistant-linux-lite-(\d+\.\d+\.\d+)-\d+-x86_64\.pkg\.tar\.zst$/, preview: true }],
  ["nigor", { tag: /^nigor-v\d+\.\d+\.\d+(?:-rc\.\d+)?-preview\.\d+$/, asset: /^cybersafe-assistant-nigor-(\d+\.\d+\.\d+(?:rc\d+)?)-\d+-x86_64\.pkg\.tar\.zst$/, preview: true }],
  ["lite-deb", { tag: /^linux-v\d+\.\d+\.\d+-lite-preview\.\d+$/, asset: /^CyberSafe-Assistant-Linux-Lite-(\d+\.\d+\.\d+)-amd64\.deb$/, preview: true }],
  ["lite-appimage", { tag: /^linux-v\d+\.\d+\.\d+-lite-preview\.\d+$/, asset: /^CyberSafe-Assistant-Linux-Lite-(\d+\.\d+\.\d+)-x86_64\.AppImage$/, preview: true }],
]);
const found = new Set();
const releases = new Map();
const links = [...section.matchAll(/\(https:\/\/github\.com\/MatrixChill\/cybersafe-assistant\/releases\/download\/([^/\s)]+)\/([^\s)]+)\)/g)];
for (const [, tag, filename] of links) {
  if (filename === "SHA256SUMS.txt") continue;
  const [edition, contract] = [...expected].find(([, candidate]) => candidate.tag.test(tag) && candidate.asset.test(filename)) ?? [];
  if (!contract || found.has(edition)) throw new Error(`Download inesperado ou duplicado: ${filename}`);
  const version = contract.asset.exec(filename)[1];
  const [major, minor, patch, candidate] = /^(?:linux-|nigor-)?v(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?/.exec(tag).slice(1);
  const tagVersion = `${major}.${minor}.${patch}${candidate ? `rc${candidate}` : ""}`;
  if (tagVersion !== version) throw new Error(`Versão divergente: ${filename}`);
  if (!links.some(([, checksumTag, name]) => checksumTag === tag && name === "SHA256SUMS.txt")) {
    throw new Error(`Falta o checksum: ${filename}`);
  }
  found.add(edition);
  if (process.argv.includes("--online")) {
    if (!releases.has(tag)) {
      const url = `https://api.github.com/repos/MatrixChill/cybersafe-assistant/releases/tags/${encodeURIComponent(tag)}`;
      const response = await fetch(url, { signal: AbortSignal.timeout(10_000), redirect: "error" });
      if (!response.ok) throw new Error(`GitHub devolveu HTTP ${response.status} para ${tag}.`);
      const release = await response.json();
      const checksumUrl = `https://github.com/MatrixChill/cybersafe-assistant/releases/download/${encodeURIComponent(tag)}/SHA256SUMS.txt`;
      const sums = await fetch(checksumUrl, { signal: AbortSignal.timeout(10_000) });
      if (!sums.ok) throw new Error(`Checksum indisponível para ${tag} (HTTP ${sums.status}).`);
      releases.set(tag, { release, checksums: (await sums.text()).split(/\r?\n/) });
    }
    const { release, checksums } = releases.get(tag);
    const asset = release.assets.find(({ name }) => name === filename);
    if (release.draft || release.prerelease !== contract.preview || !asset?.size || !/^sha256:[0-9a-f]{64}$/.test(asset.digest)
      || !release.assets.some(({ name }) => name === "SHA256SUMS.txt")) {
      throw new Error(`Asset público ou estado incompatível: ${filename}`);
    }
    const listed = checksums.map((line) => /^([0-9a-f]{64}) [ *](.+)$/i.exec(line))
      .filter((entry) => entry?.[2] === filename);
    if (listed.length !== 1 || `sha256:${listed[0][1].toLowerCase()}` !== asset.digest) {
      throw new Error(`SHA-256 divergente no ficheiro de somas: ${filename}`);
    }
    console.log(`${edition} ${tag} ${asset.size} bytes ${asset.digest}`);
  }
}
if (found.size !== expected.size) throw new Error("Faltam referências oficiais de Windows, Arch, Nigor ou Linux Lite.");
console.log("Downloads oficiais coerentes com as quatro edições.");
