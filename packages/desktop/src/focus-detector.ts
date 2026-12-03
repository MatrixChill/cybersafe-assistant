/**
 * Deteção automática do modo de jogo (Windows): lê o estado de notificação do
 * utilizador (SHQueryUserNotificationState) através de `scan-engine --focus-state`.
 * Só leitura; nada é terminado nem alterado. Histerese para não oscilar.
 */
export const QUNS_BUSY = 2; // aplicação em ecrã inteiro
export const QUNS_D3D_FULLSCREEN = 3; // jogo Direct3D em ecrã inteiro exclusivo
export const QUNS_PRESENTATION = 4; // modo de apresentação

export const ENTER_SAMPLES = 2;
export const EXIT_SAMPLES = 3;

export function isFocusBusy(state: number | null): boolean {
  return state === QUNS_BUSY || state === QUNS_D3D_FULLSCREEN || state === QUNS_PRESENTATION;
}

export function parseFocusState(stdout: string): number | null {
  try {
    const v = JSON.parse(stdout.trim()) as { ok?: unknown; state?: unknown };
    return v.ok === true && Number.isInteger(v.state) && (v.state as number) >= 1 && (v.state as number) <= 7 ? (v.state as number) : null;
  } catch {
    return null;
  }
}

export interface AutoGameMemory { active: boolean; busyRun: number; idleRun: number }
export const AUTO_GAME_IDLE: AutoGameMemory = { active: false, busyRun: 0, idleRun: 0 };

/** Estado desconhecido (null) não muda nada: não entra nem sai por falta de leitura. */
export function updateAutoGame(mem: AutoGameMemory, state: number | null): AutoGameMemory {
  if (state === null) return mem;
  const busy = isFocusBusy(state);
  const busyRun = busy ? mem.busyRun + 1 : 0;
  const idleRun = busy ? 0 : mem.idleRun + 1;
  let active = mem.active;
  if (!active && busyRun >= ENTER_SAMPLES) active = true;
  if (active && idleRun >= EXIT_SAMPLES) active = false;
  return { active, busyRun, idleRun };
}
