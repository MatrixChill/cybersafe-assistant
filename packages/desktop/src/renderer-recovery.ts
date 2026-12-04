/**
 * Política de recuperação do renderer.
 *
 * Antes, cada `render-process-gone` recarregava a janela de imediato. Quando o
 * zygote do Chromium já morreu (encerramento da sessão, `systemctl stop`, que
 * envia SIGTERM a todo o cgroup), cada recarga falha com `launch-failed` em
 * poucos milissegundos e volta a disparar o evento. O ciclo terminava com o
 * processo principal abortado por um CHECK do Chromium (SIGTRAP, `status=5/TRAP`).
 *
 * A política limita as recargas: espera antes de recarregar, dá mais tempo a
 * `launch-failed` e desiste depois de demasiadas quedas seguidas na janela de
 * observação. Desistir só deixa a janela por pintar: a tray, o serviço e a
 * proteção continuam, e a janela volta a ser criada quando é pedida.
 */
export type RendererRecoveryDecision =
  | { action: "reload"; delayMs: number }
  | { action: "give-up"; reason: "quitting" | "too-many-failures" };

export interface RendererRecoveryOptions {
  windowMs?: number;
  maxReloads?: number;
  baseDelayMs?: number;
  launchFailedDelayMs?: number;
}

export function createRendererRecovery(options: RendererRecoveryOptions = {}) {
  const windowMs = options.windowMs ?? 60_000;
  const maxReloads = options.maxReloads ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 250;
  const launchFailedDelayMs = options.launchFailedDelayMs ?? 2_000;
  let recentes: number[] = [];

  return {
    decide(reason: string | undefined, nowMs: number, quitting: boolean): RendererRecoveryDecision {
      if (quitting) return { action: "give-up", reason: "quitting" };
      recentes = recentes.filter((t) => nowMs - t < windowMs);
      if (recentes.length >= maxReloads) return { action: "give-up", reason: "too-many-failures" };
      recentes.push(nowMs);
      const base = reason === "launch-failed" ? launchFailedDelayMs : baseDelayMs;
      return { action: "reload", delayMs: base * recentes.length };
    },
    /** Uma janela recriada de raiz começa com o contador limpo. */
    reset() {
      recentes = [];
    },
  };
}
