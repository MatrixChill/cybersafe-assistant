// Edição do build. Lida de CYBERSAFE_EDITION em tempo de compilação.
// community (omissão) e research incluem o adaptador de reputação por hash
// (API pública do VirusTotal, só para usos não comerciais).
// professional exclui-o por completo: o código, os endpoints e a configuração
// de chaves não entram nos bundles. Ver docs/commercial/ARQUITETURA-EDICOES-VIRUSTOTAL.md.
export const EDITIONS = Object.freeze(['community', 'research', 'professional']);

export function resolveEdition(env = process.env) {
  const raw = env.CYBERSAFE_EDITION ?? 'community';
  if (!EDITIONS.includes(raw)) throw new Error(`CYBERSAFE_EDITION inválida: ${raw}. Valores: ${EDITIONS.join(', ')}`);
  return Object.freeze({ edition: raw, publicReputationAdapter: raw !== 'professional' });
}
