import { createAuthEndpoint, originCheckMiddleware } from "better-auth/api";
import { z } from "zod";
export function identifyPlugin() {
    return {
        id: "accountkit-identify",
        endpoints: {
            accountIdentify: createAuthEndpoint("/account/identify", {
                method: "POST",
                use: [originCheckMiddleware],
                body: z.object({ email: z.string().trim().email().max(254) }),
            }, async (ctx) => {
                const email = ctx.body.email.trim().toLowerCase();
                const found = await ctx.context.internalAdapter.findUserByEmail(email, { includeAccounts: true });
                if (!found) {
                    const result = {
                        exists: false,
                        hasPassword: false,
                        hasProvider: false,
                    };
                    return ctx.json(result);
                }
                const accounts = found.accounts ?? [];
                const hasPassword = accounts.some((a) => a.providerId === "credential" &&
                    typeof a.password === "string" &&
                    a.password.length > 0);
                const hasProvider = accounts.some((a) => a.providerId !== "credential");
                const result = {
                    exists: true,
                    hasPassword,
                    hasProvider,
                };
                return ctx.json(result);
            }),
        },
    };
}
//# sourceMappingURL=identify.js.map