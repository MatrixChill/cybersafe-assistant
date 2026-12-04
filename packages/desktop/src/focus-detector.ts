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
const MAX_MISSING_SAMPLES = 3;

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

export interface AutoGameMemory { active: boolean; busyRun: number; idleRun: number; missingRun: number }
export const AUTO_GAME_IDLE: AutoGameMemory = { active: false, busyRun: 0, idleRun: 0, missingRun: 0 };

/** Uma leitura em falta interrompe a sequência e o estado ativo tem prazo para voltar a ser confirmado. */
export function updateAutoGame(mem: AutoGameMemory, state: number | null): AutoGameMemory {
  if (state === null) {
    const missingRun = mem.missingRun + 1;
    return mem.active && missingRun < MAX_MISSING_SAMPLES
      ? { ...AUTO_GAME_IDLE, active: true, missingRun }
      : AUTO_GAME_IDLE;
  }
  const busy = isFocusBusy(state);
  const busyRun = busy ? mem.busyRun + 1 : 0;
  const idleRun = busy ? 0 : mem.idleRun + 1;
  let active = mem.active;
  if (!active && busyRun >= ENTER_SAMPLES) active = true;
  if (active && idleRun >= EXIT_SAMPLES) active = false;
  return { active, busyRun, idleRun, missingRun: 0 };
}

/** Linux: Feral GameMode `ClientCount` via busctl (só observa; nunca ativa o GameMode). */
export const GAMEMODE_BUSCTL_ARGS = [
  "--user", "--auto-start=no", "--allow-interactive-authorization=no",
  "call", "com.feralinteractive.GameMode", "/com/feralinteractive/GameMode",
  "org.freedesktop.DBus.Properties", "Get", "ss", "com.feralinteractive.GameMode", "ClientCount",
];

/** Converte a resposta do busctl para o mesmo vocabulário do Windows (3 = jogo, 5 = normal). */
export function focusStateFromGameMode(stdout: string): number | null {
  const m = /^v i (\d{1,10})$/.exec(stdout.trim());
  if (!m) return null;
  return Number(m[1]) > 0 ? QUNS_D3D_FULLSCREEN : 5;
}
