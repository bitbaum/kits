import { headers } from "next/headers.js";
import { toNextJsHandler } from "better-auth/next-js";
import { asc, eq } from "drizzle-orm";
import { arrivalLimiter, rateLimitAuthRequest } from "./limits.js";
import { authAttempt, authEvent } from "./events.js";
import { authSchema } from "./schema.js";
import { authStatusFor, createAuthInstance, } from "./server.js";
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
export function createAuthRuntime(options) {
    // Built here, so a wrong number stops the product at start, not its first visitor.
    const arrivals = options.arrivalsPerHour === undefined
        ? null
        : arrivalLimiter(options.arrivalsPerHour);
    let instance = null;
    const getAuth = () => {
        instance ??= createAuthInstance({
            site: options.site,
            mail: options.mail,
            schema: options.schema,
            legacyBcrypt: options.legacyBcrypt,
            legacyPassword: options.legacyPassword,
            ids: options.ids,
            emailConfirmation: options.emailConfirmation,
            domainCredentials: options.domainCredentials,
            provisioning: options.provisioning,
            sessionLifetime: options.sessionLifetime,
            plugins: options.plugins,
            env: options.env,
            onAccountCreated: options.onAccountCreated,
            onAccountDeleted: options.onAccountDeleted,
            githubSignIn: options.githubSignIn,
            accountDeletion: options.accountDeletion,
            githubScopes: options.githubScopes,
            passwords: options.passwords,
            identify: options.identify,
            heteronyms: options.heteronyms,
            database: options.getDatabase(),
        });
        return instance;
    };
    const authStatus = (env = options.env ?? process.env) => authStatusFor(options.isDatabaseConfigured(env), env);
    const noStore = { "Cache-Control": "no-store" };
    const actorIds = new Map();
    /** The id the product's own rows use for this person. */
    async function actorIdOf(user) {
        const provider = options.legacyIdentityProvider;
        if (!provider)
            return user.id;
        const known = actorIds.get(user.id);
        if (known)
            return known;
        const table = (options.schema?.account ??
            authSchema.account);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const db = options.getDatabase();
        // The person's FIRST sign-in method decides: if it was the provider, their
        // rows were written under its subject before this account existed.
        const rows = await db
            .select({ accountId: table.accountId, providerId: table.providerId })
            .from(table)
            .where(eq(table.userId, user.id))
            .orderBy(asc(table.createdAt))
            .limit(1);
        const id = rows[0]?.providerId === provider ? rows[0].accountId : user.id;
        actorIds.set(user.id, id);
        return id;
    }
    /**
     * The session behind these request headers, with the `actorId` the
     * product's rows use — or null. The one reader both `getSession` and
     * `requireUser` go through, so the two cannot disagree about who somebody
     * is.
     *
     * `actorId` is computed HERE and not left to the caller: `getSession` used
     * to return better-auth's raw session, whose user has no `actorId`, while
     * `requireUser` attached one. A product reading `session.user.actorId` in
     * a server component got `undefined` for every signed-in person and drew
     * the signed-out page, while its API routes, going through `requireUser`,
     * worked — which is how the fault stayed invisible.
     */
    async function sessionFor(requestHeaders) {
        if (!authStatus().ready)
            return null;
        const session = (await getAuth().api.getSession({
            headers: requestHeaders,
        }));
        if (!session)
            return null;
        return {
            ...session,
            user: { ...session.user, actorId: await actorIdOf(session.user) },
        };
    }
    /** Who is signed in, for a server component. Null also when accounts are unavailable. */
    async function getSession() {
        // Always cross the request boundary, even when a build has no database or
        // secret. Otherwise Next can pre-render an anonymous redirect permanently.
        // Keep this outside the catch: framework dynamic-render signals must escape.
        const requestHeaders = await headers();
        if (!authStatus().ready)
            return null;
        try {
            return await sessionFor(requestHeaders);
        }
        catch (error) {
            console.error(`[auth] session read failed: ${error.name}`);
            return null;
        }
    }
    /** The signed-in person behind an API request, or the Response to send instead. */
    async function requireUser(request) {
        if (!authStatus().ready) {
            return {
                response: Response.json({ error: "accounts_unavailable" }, { status: 503, headers: noStore }),
            };
        }
        const session = await sessionFor(request.headers).catch(() => null);
        if (!session) {
            return {
                response: Response.json({ error: "sign_in_required" }, { status: 401, headers: noStore }),
            };
        }
        return { user: session.user };
    }
    async function guard(request) {
        const status = authStatus();
        if (!status.ready) {
            return Response.json({ error: "accounts_unavailable", reason: status.reason }, { status: 503, headers: noStore });
        }
        return rateLimitAuthRequest(request, arrivals);
    }
    async function handle(method, request) {
        const attempt = options.onAuthEvent && authAttempt(request);
        const response = (await guard(request)) ??
            (await toNextJsHandler(getAuth())[method](request));
        if (attempt && options.onAuthEvent) {
            try {
                await options.onAuthEvent(authEvent(attempt, response));
            }
            catch {
                console.error("[auth] could not record the access event");
            }
        }
        return response;
    }
    return {
        getAuth,
        authStatus,
        /** Whether the product asked for its own GitHub app to sign people in. */
        githubSignIn: options.githubSignIn === true,
        getSession,
        sessionFor,
        requireUser,
        GET: (request) => handle("GET", request),
        POST: (request) => handle("POST", request),
    };
}
//# sourceMappingURL=next.js.map