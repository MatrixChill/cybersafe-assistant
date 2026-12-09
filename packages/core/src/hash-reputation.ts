import type { VirusTotalResult } from "@cybersafe/shared-types";

/**
 * Fornecedor opcional de reputação por hash usado pelo motor.
 * O núcleo não inclui nenhum fornecedor externo. A consulta pública por hash
 * vive no desktop (reputation.ts), com consentimento e chave cifrada, e só
 * existe nas edições que a podem usar (ver scripts/edition.mjs).
 */
export interface HashReputationProvider {
  isEnabled(): boolean;
  scanHash(sha256: string, sourceTag?: string): Promise<VirusTotalResult | null>;
}

export const disabledHashReputation: HashReputationProvider = Object.freeze({
  isEnabled: () => false,
  scanHash: async () => null,
});
