/**
 * What to call the passkey made here, so two of them can be told apart
 * ("Chrome on Linux", "Safari on iPhone"). Read in the browser, shown only to
 * the person themselves, and kept only as the passkey's name.
 */
export declare function deviceName(agent: string, touchPoints?: number): {
    browser: string;
    system: string;
} | null;
//# sourceMappingURL=device.d.ts.map