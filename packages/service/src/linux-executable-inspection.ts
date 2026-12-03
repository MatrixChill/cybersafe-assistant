import { createHash } from "node:crypto";
import { constants, type BigIntStats } from "node:fs";
import { lstat, mkdtemp, open, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, isAbsolute, join } from "node:path";
import type { ExecutableInspectionResult, FileScanResult } from "@cybersafe/shared-types";

type Inconclusive = Extract<ExecutableInspectionResult, { verdict: "inconclusive" }>;
type Observation = Pick<FileScanResult, "verdict" | "analysisState" | "sha256">;
const MAX_BYTES = 64 * 1024 * 1024;

function identity(stat: BigIntStats): string {
  return `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`;
}

export function inconclusiveInspection(reason: Inconclusive["reason"]): Inconclusive {
  return { verdict: "inconclusive", reason, launchAuthorised: false };
}

/** Local evidence for one snapshot. It never gives permission to execute a path. */
export async function inspectLinuxExecutable(
  target: string,
  analyze: (snapshot: string, signal: AbortSignal) => Promise<Observation | undefined>,
): Promise<ExecutableInspectionResult> {
  if (process.platform !== "linux" || typeof target !== "string" || !isAbsolute(target) ||
    target.includes("\0") || !/\.(exe|msi)$/i.test(basename(target))) {
    return inconclusiveInspection("invalid-target");
  }
  const signal = AbortSignal.timeout(90_000);
  let directory: string | undefined;
  try {
    const source = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const before = await source.stat({ bigint: true });
      if (!before.isFile() || before.size <= 0n || before.size > BigInt(MAX_BYTES)) {
        return inconclusiveInspection("invalid-target");
      }
      const stillCurrent = async () => {
        const current = await lstat(target, { bigint: true }).catch(() => null);
        return current?.isFile() === true && identity(before) === identity(current) &&
          identity(before) === identity(await source.stat({ bigint: true }));
      };
      directory = await mkdtemp(join(tmpdir(), "cybersafe-inspect-"));
      const snapshot = join(directory, basename(target));
      const copy = await open(snapshot, "wx", 0o400);
      const hash = createHash("sha256");
      const size = Number(before.size);
      const chunk = Buffer.allocUnsafe(128 * 1024);
      try {
        for (let offset = 0; offset < size;) {
          signal.throwIfAborted();
          const { bytesRead } = await source.read(chunk, 0, Math.min(chunk.length, size - offset), offset);
          if (!bytesRead) return inconclusiveInspection("source-changed");
          const bytes = chunk.subarray(0, bytesRead);
          hash.update(bytes);
          await copy.writeFile(bytes);
          offset += bytesRead;
        }
      } finally {
        await copy.close();
      }
      if (!await stillCurrent()) return inconclusiveInspection("source-changed");
      const sha256 = hash.digest("hex");
      const item = await analyze(snapshot, signal);
      signal.throwIfAborted();
      if (!await stillCurrent()) return inconclusiveInspection("source-changed");
      if (!item || !item.sha256) return inconclusiveInspection("coverage-incomplete");
      if (item.sha256 !== sha256) return inconclusiveInspection("snapshot-unverified");
      if (item.verdict === "malicious") return { verdict: "threat", launchAuthorised: false, sha256, size };
      if (item.analysisState !== "completed" || item.verdict === "inconclusive") {
        return inconclusiveInspection("coverage-incomplete");
      }
      if (item.verdict === "suspicious" || item.verdict === "safe") {
        return { verdict: item.verdict === "safe" ? "no-indicator" : item.verdict, launchAuthorised: false, sha256, size };
      }
      return inconclusiveInspection("coverage-incomplete");
    } finally {
      await source.close();
    }
  } catch {
    return inconclusiveInspection(signal.aborted ? "timeout" : "input-unavailable");
  } finally {
    if (directory) await rm(directory, { recursive: true, force: true });
  }
}
