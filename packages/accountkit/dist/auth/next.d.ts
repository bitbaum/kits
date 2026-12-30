import { type AuthEvent } from "./events.js";
import { type Auth, type CreateAuthOptions, type AuthSite, type AuthMailer, type AuthStatus } from "./server.js";
export type { AuthEvent } from "./events.js";
export interface AuthRuntimeOptions {
    site: AuthSite;
    mail: AuthMailer;
    /** Map an existing deployment's secret/config names without mutating process.env. */
    env?: NodeJS.ProcessEnv;
    /** Whether the product has a database to keep accounts in. */
    isDatabaseConfigured: (env: NodeJS.ProcessEnv) => boolean;
    /** The Drizzle database. Called on first use, never at import. */
    getDatabase: () => unknown;
    /** Only if the product keeps the account tables under its own definitions. */
    schema?: Record<string, unknown>;
    /** See CreateAuthOptions.emailConfirmation: default "after-sign-in", no wall. */
    emailConfirmation?: CreateAuthOptions["emailConfirmation"];
    /** See CreateAuthOptions.ids: UUIDs for a product whose rows key on a uuid. */
    ids?: CreateAuthOptions["ids"];
    /** See CreateAuthOptions.legacyBcrypt; only needed for imported credentials. */
    legacyBcrypt?: CreateAuthOptions["legacyBcrypt"];
    /** See CreateAuthOptions.legacyPassword: a product's own pre-AccountKit hash format. */
    legacyPassword?: CreateAuthOptions["legacyPassword"];
    domainCredentials?: CreateAuthOptions["domainCredentials"];
    /** See CreateAuthOptions.provisioning: first passwords and identity linking. */
    provisioning?: CreateAuthOptions["provisioning"];
    /** See CreateAuthOptions.sessionLifetime: a shorter idle limit for some people. */
    sessionLifetime?: CreateAuthOptions["sessionLifetime"];
    /** See CreateAuthOptions.plugins: the product's own domain plugins. */
    plugins?: CreateAuthOptions["plugins"];
    /**
     * For a product whose rows were keyed on an OIDC subject before it had
     * accounts (an OrangeCat actor id). A person who FIRST came in through that
     * provider keeps the subject as their `actorId`, so every existing row stays
     * theirs with no data migration. Everyone else's `actorId` is their user id.
     * Linking the provider later never changes an id that already has data.
     */
    legacyIdentityProvider?: string;
    /** See CreateAuthOptions.onAccountCreated. */
    onAccountCreated?: CreateAuthOptions["onAccountCreated"];
    /** Product-owned recording of sign-in and registration outcomes. */
    onAuthEvent?: (event: AuthEvent) => void | Promise<void>;
    /** See CreateAuthOptions.onAccountDeleted. */
    onAccountDeleted?: CreateAuthOptions["onAccountDeleted"];
    /** See CreateAuthOptions.githubSignIn. */
    githubSignIn?: CreateAuthOptions["githubSignIn"];
    /** See CreateAuthOptions.accountDeletion. */
    accountDeletion?: CreateAuthOptions["accountDeletion"];
    /** See CreateAuthOptions.githubScopes. */
    githubScopes?: CreateAuthOptions["githubScopes"];
    /**
     * How many people may make an account from one address in an hour. Default:
     * 5, with everything else that sends mail. Raise it only in a product that
     * whole teams join together (a care home on one Wi-Fi). At most 100.
     */
    arrivalsPerHour?: number;
    /** See CreateAuthOptions.passwords: `false` for a passwordless product. */
    passwords?: CreateAuthOptions["passwords"];
    /** See CreateAuthOptions.identify: `"clear"` for opt-in clear sign-in guidance. */
    identify?: CreateAuthOptions["identify"];
    /** See CreateAuthOptions.heteronyms: enable `/api/auth/heteronyms/*` routes. */
    heteronyms?: CreateAuthOptions["heteronyms"];
}
type SessionUser = {
    id: string;
    actorId: string;
    role?: unknown;
};
/**
 * Everything a Next.js product needs from accounts, from one call:
 *
 *   export const { GET, POST, getSession, requireUser, authStatus } =
 *     createAuthRuntime({ site, mail, isDatabaseConfigured, getDatabase });
 *
 * Built on first request, never at import: `next build` evaluates route
 * modules, and an instance built there would make the build need a database
 * and a secret. A running server without them answers "accounts unavailable"
 * on every auth surface instead of crashing.
 */
export declare function createAuthRuntime(options: AuthRuntimeOptions): {
    getAuth: () => Auth;
    authStatus: (env?: NodeJS.ProcessEnv) => AuthStatus;
    /** Whether the product asked for its own GitHub app to sign people in. */
    githubSignIn: boolean;
    getSession: () => Promise<AuthSession | null>;
    sessionFor: (requestHeaders: Headers) => Promise<AuthSession | null>;
    requireUser: (request: Request) => Promise<{
        user: SessionUser;
        response?: never;
    } | {
        user?: never;
        response: Response;
    }>;
    GET: (request: Request) => Promise<Response>;
    POST: (request: Request) => Promise<Response>;
};
/** The signed-in person, as the products read them. */
export interface AuthSession {
    user: {
        id: string;
        /** The id the product's rows use: the user id, or a legacy subject (see legacyIdentityProvider). */
        actorId: string;
        createdAt?: Date | string;
        name: string;
        email: string;
        emailVerified: boolean;
        image?: string | null;
        role?: string;
        twoFactorEnabled?: boolean;
    };
    session: {
        id: string;
        expiresAt: Date;
    };
}
//# sourceMappingURL=next.d.ts.map