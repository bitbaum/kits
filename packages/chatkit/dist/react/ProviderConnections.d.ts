export interface ProviderConnection {
    /** Opaque grant target supplied by the app. This must never contain a credential. */
    id: string;
    provider: string;
    savedIn: string;
    allowed: boolean;
    /** A link to an authorized usage view for this connection, if available. */
    usageHref?: string;
}
export interface ProviderConnectionsProps {
    appName: string;
    connections: readonly ProviderConnection[];
    /** The host authenticates the person and persists this app's grant server-side. */
    onChange: (id: string, allowed: boolean) => Promise<void>;
}
export declare function ProviderConnections({ appName, connections, onChange }: ProviderConnectionsProps): import("react").JSX.Element | null;
//# sourceMappingURL=ProviderConnections.d.ts.map