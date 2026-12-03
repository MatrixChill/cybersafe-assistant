import { lstat } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { ServiceClient } from "./service-client";
import { projectNigorStatus, projectNigorProcesses } from "./nigor-status";

async function withClient<T>(
  pipeName: string | undefined, token: string,
  action: (client: ServiceClient) => Promise<T>, timeoutMs = 5000,
): Promise<T> {
  const client = new ServiceClient(pipeName, token, console.error);
  const signal = AbortSignal.timeout(timeoutMs);
  const disconnect = () => client.disconnect();
  signal.addEventListener("abort", disconnect, { once: true });
  try {
    return await action(client);
  } finally {
    signal.removeEventListener("abort", disconnect);
    disconnect();
  }
}

export async function readNigorStatus(pipeName: string | undefined, token: string, timeoutMs = 5000) {
  return withClient(pipeName, token, async (client) => {
    const [protection, scans, events, hardware, definitions] = await Promise.all([
      client.request("protection.getState", undefined),
      client.request("scan.history", { limit: 5 }),
      client.request("events.list", { limit: 250 }),
      client.request("hardware.snapshot", undefined),
      client.request("definitions.status", undefined).catch(() => undefined),
    ]);
    return projectNigorStatus({ protection, scans, events, hardware, definitions });
  }, timeoutMs);
}

export async function readNigorProcesses(pipeName: string | undefined, token: string, timeoutMs = 5000) {
  return withClient(pipeName, token, async (client) =>
    projectNigorProcesses(await client.request("processes.list", undefined)), timeoutMs);
}

export async function startNigorScan(
  pipeName: string | undefined, token: string, targetPath: string, consent: boolean,
) {
  if (consent !== true || !isAbsolute(targetPath) || targetPath.includes("\0")) {
    throw new Error("É necessário consentimento e um destino absoluto.");
  }
  const target = await lstat(targetPath);
  if (target.isSymbolicLink() || (!target.isDirectory() && !target.isFile())) {
    throw new Error("Selecione um ficheiro ou pasta regular.");
  }
  return withClient(pipeName, token, async (client) => {
    const result = await client.request("scan.start", { type: "custom", targetPath });
    if (!result.success || !result.id) throw new Error("Análise recusada pelo serviço.");
    return { version: 1, accepted: true, scanId: result.id };
  });
}

export async function cancelNigorScan(
  pipeName: string | undefined, token: string, scanId: string, consent: boolean,
) {
  if (consent !== true || !/^[a-zA-Z0-9-]{1,128}$/.test(scanId)) {
    throw new Error("É necessário consentimento e um identificador de análise válido.");
  }
  return withClient(pipeName, token, async (client) => {
    const result = await client.request("scan.cancel", { id: scanId });
    return { version: 1, success: result.success === true };
  });
}

export async function startNigorScheduledScan(
  pipeName: string | undefined, token: string, type: string, consent: boolean,
) {
  if (consent !== true || (type !== "quick" && type !== "full")) {
    throw new Error("É necessário consentimento e um tipo de análise agendada válido.");
  }
  return withClient(pipeName, token, async (client) => {
    const deadline = performance.now() + 45_000;
    while (performance.now() < deadline) {
      const result = await client.request("scan.start", { type, scheduled: true });
      if (result.success && result.id) return { version: 1, accepted: true, scanId: result.id };
      if (!result.deferred) throw new Error("Análise agendada recusada pelo serviço.");
      // Modo de jogo: adiada de propósito; o próximo disparo do temporizador tenta de novo.
      if (result.deferred === "game-mode") return { version: 1, accepted: false, reason: "game-mode" };
      await delay(750);
    }
    return { version: 1, accepted: false, reason: "readiness-deadline" };
  }, 50_000);
}

export async function inspectNigorExecutable(
  pipeName: string | undefined, token: string, target: string, consent: boolean,
) {
  if (consent !== true || !isAbsolute(target) || target.includes("\0")) {
    throw new Error("É necessário consentimento e um ficheiro absoluto.");
  }
  return withClient(pipeName, token, async (client) => ({
    version: 1,
    ...await client.request("scan.inspectExecutable", { path: target, consent: true }),
  }), 100_000);
}

if (process.env.CYBERSAFE_NIGOR_STATUS === "1") {
  const token = process.env.CYBERSAFE_PIPE_TOKEN;
  const args = process.argv.slice(2);
  const inspection = args[0] === "inspect";
  if (process.platform !== "linux" || !token || !/^[a-f0-9]{64}$/.test(token)) {
    process.exitCode = inspection ? 3 : 2;
  } else {
    async function runCommand() {
      if (args.length === 0) return readNigorStatus(undefined, token!);
      if (args.length === 1 && args[0] === "processes") return readNigorProcesses(undefined, token!);
      if (args.length !== 3 || args[1] !== "--consent") throw new Error("Argumentos inválidos.");
      switch (args[0]) {
        case "scan": return startNigorScan(undefined, token!, args[2], true);
        case "scheduled-scan": return startNigorScheduledScan(undefined, token!, args[2], true);
        case "inspect": return inspectNigorExecutable(undefined, token!, args[2], true);
        case "cancel": return cancelNigorScan(undefined, token!, args[2], true);
        default: throw new Error("Operação desconhecida.");
      }
    }
    runCommand().then(
      (snapshot) => {
        console.log(JSON.stringify(snapshot));
        if ("launchAuthorised" in snapshot) {
          process.exitCode = snapshot.verdict === "no-indicator" ? 0 : snapshot.verdict === "threat" ? 1 : 2;
        }
        if ("accepted" in snapshot && snapshot.accepted === false) process.exitCode = 1;
      },
      () => { console.error("Não foi possível concluir a operação CyberSafe. Consulte o estado antes de repetir."); process.exitCode = inspection ? 3 : 1; },
    );
  }
}
