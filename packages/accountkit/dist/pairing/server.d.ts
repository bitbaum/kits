/** Eight of 27 signs. */
export declare function newPairingCode(): string;
export declare const newPairingSecret: () => string;
export declare const isPairingSecret: (value: unknown) => value is string;
/** Codes, secrets and keys are looked up by this and never stored themselves. */
export declare const pairingHash: (value: string) => string;
//# sourceMappingURL=server.d.ts.map