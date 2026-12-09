export declare const EDITIONS: readonly ['community', 'research', 'professional'];
export type Edition = (typeof EDITIONS)[number];
export declare function resolveEdition(env?: Record<string, string | undefined>): Readonly<{ edition: Edition; publicReputationAdapter: boolean }>;
