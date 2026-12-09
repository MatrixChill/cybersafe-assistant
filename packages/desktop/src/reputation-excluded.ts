// Substitui reputation.ts nas edições sem o adaptador público de reputação.
// Não regista canais IPC: o preload destas edições também não os expõe.
export function createReputationStore(..._args: unknown[]) { return null; }
export function registerReputationIpc(..._args: unknown[]) { /* sem adaptador nesta edição */ }
