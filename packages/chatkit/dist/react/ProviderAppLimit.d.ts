export interface ProviderAppLimitProps {
    /** The limit across all shared connections for the app, in USD cents. */
    monthlyLimitCents: number | null;
    /** The app persists only the dollar limit. Saving never grants access. */
    onSave: (cents: number | null) => Promise<void>;
}
export declare function ProviderAppLimit({ monthlyLimitCents, onSave }: ProviderAppLimitProps): import("react").JSX.Element;
//# sourceMappingURL=ProviderAppLimit.d.ts.map