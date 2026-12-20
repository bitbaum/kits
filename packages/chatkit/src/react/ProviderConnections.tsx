"use client";

import { useId, useState } from "react";
import { ProviderAppLimit, type ProviderAppLimitProps } from "./ProviderAppLimit.js";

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
  appLimit?: ProviderAppLimitProps;
  connections: readonly ProviderConnection[];
  /** The host authenticates the person and persists this app's grant server-side. */
  onChange: (id: string, allowed: boolean) => Promise<void>;
}

export function ProviderConnections({
  appName,
  connections,
  onChange,
  appLimit,
}: ProviderConnectionsProps) {
  const headingId = useId();
  const [pending, setPending] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  if (!connections.length && !appLimit) return null;

  async function change(connection: ProviderConnection) {
    setPending(connection.id);
    setFailed(null);
    try {
      await onChange(connection.id, !connection.allowed);
    } catch {
      setFailed(connection.id);
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="ck-model-connections" aria-labelledby={headingId}>
      <h3 id={headingId} className="ck-model-label">
        Provider access
      </h3>
      <p className="ck-model-hint">
        Allow {appName} to use a connection. The key stays where you saved it and the provider may
        charge for usage.
      </p>
      {appLimit && <ProviderAppLimit {...appLimit} />}
      <ul>
        {connections.map((connection) => (
          <li key={connection.id}>
            <div>
              <strong>{connection.provider}</strong>
              <p className="ck-model-hint">
                Saved in {connection.savedIn}.{" "}
                {connection.allowed ? "Allowed here." : "Approval required."}
              </p>
              {connection.allowed && connection.usageHref && (
                <a className="ck-model-link" href={connection.usageHref}>
                  View {connection.provider} usage
                </a>
              )}
            </div>
            <button
              type="button"
              className={connection.allowed ? "ck-model-remove" : "ck-model-use"}
              disabled={pending !== null}
              onClick={() => void change(connection)}
            >
              {pending === connection.id
                ? "Saving…"
                : connection.allowed
                  ? `Revoke ${connection.provider} access`
                  : `Allow ${connection.provider}`}
            </button>
            {failed === connection.id && (
              <p className="ck-model-error" role="alert">
                Access couldn’t be updated. Try again.
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
