import {
  APIError,
  createAuthEndpoint,
  getSessionFromCtx,
  originCheckMiddleware,
} from "better-auth/api";
import { deleteSessionCookie, setSessionCookie } from "better-auth/cookies";
import type { BetterAuthPlugin } from "better-auth";
import { z } from "zod";
import {
  HETERONYM_KINDS,
  HeteronymRefusal,
  MAX_HETERONYMS,
  createHeteronyms,
  heteronymTableNames,
  toAccountTargets,
  type HeteronymRefusalCode,
  type HeteronymTables,
  type Run,
} from "./index.js";

/**
 * Better Auth server plugin for Heteronyms (circles of independent identities
 * under one keeper).
 *
 * Mounts under `/api/auth/heteronyms/*`:
 * - `GET  /heteronyms/circle`          — list members & switch targets
 * - `POST /heteronyms/create`          — create a new life under the keeper
 * - `POST /heteronyms/switch`          — switch active browser session atomically
 * - `POST /heteronyms/remove`          — delete a life owned by the keeper
 * - `POST /heteronyms/handover/offer`  — create a single-use handover token
 * - `POST /heteronyms/handover/cancel` — cancel an open handover token
 * - `GET  /heteronyms/handover/peek`   — preview a handover without spending it
 * - `POST /heteronyms/handover/accept` — D9 atomic handover acceptance
 * - `POST /heteronyms/sign-out-all`    — D6 sign out every active life in circle
 */
export interface HeteronymsPluginOptions {
  run: Run;
  tables?: Partial<HeteronymTables>;
  maxHeteronyms?: number;
  handoverTtlMs?: number;
}

const KIND_ENUM = z.enum(HETERONYM_KINDS);

function toApiError(error: unknown): never {
  if (error instanceof HeteronymRefusal) {
    const statusByCode: Record<
      HeteronymRefusalCode,
      "UNAUTHORIZED" | "FORBIDDEN" | "CONFLICT" | "BAD_REQUEST"
    > = {
      "signed-out": "UNAUTHORIZED",
      "not-holder": "FORBIDDEN",
      "not-in-circle": "FORBIDDEN",
      "lost-circle": "FORBIDDEN",
      "already-an-identity": "FORBIDDEN",
      "limit-reached": "CONFLICT",
      "email-taken": "CONFLICT",
      "self-target": "BAD_REQUEST",
      "holder-needs-email": "BAD_REQUEST",
      "invalid-input": "BAD_REQUEST",
      "handover-invalid": "BAD_REQUEST",
    };
    throw new APIError(statusByCode[error.code], {
      code: error.code,
      message: error.message,
    });
  }
  throw error;
}

export function heteronymsPlugin(
  options: HeteronymsPluginOptions,
): BetterAuthPlugin {
  const max = options.maxHeteronyms ?? MAX_HETERONYMS;
  const tables = options.tables
    ? { ...heteronymTableNames(), ...options.tables }
    : undefined;
  const store = createHeteronyms({
    run: options.run,
    tables,
    maxIdentities: max,
    handoverTtlMs: options.handoverTtlMs,
  });

  return {
    id: "accountkit-heteronyms",
    endpoints: {
      heteronymCircle: createAuthEndpoint(
        "/heteronyms/circle",
        { method: "GET" },
        async (ctx) => {
          const current = await getSessionFromCtx(ctx);
          if (!current) throw new APIError("UNAUTHORIZED");
          try {
            const members = await store.circleOf(current.user.id);
            const me = members.find((m) => m.isCurrent);
            const holderId = members.find((m) => m.isHolder)?.id ?? null;
            const nonHolderCount = members.filter((m) => !m.isHolder).length;
            const canCreate = Boolean(me?.isHolder && nonHolderCount < max);
            return ctx.json({
              members,
              targets: toAccountTargets(members),
              holderId,
              currentId: current.user.id,
              canCreate,
              max,
            });
          } catch (error) {
            toApiError(error);
          }
        },
      ),

      heteronymCreate: createAuthEndpoint(
        "/heteronyms/create",
        {
          method: "POST",
          use: [originCheckMiddleware],
          body: z.object({
            name: z.string().trim().min(1).max(80),
            kind: KIND_ENUM.optional(),
            note: z.string().trim().max(80).nullable().optional(),
            image: z.string().trim().max(512).nullable().optional(),
          }),
        },
        async (ctx) => {
          const current = await getSessionFromCtx(ctx);
          if (!current) throw new APIError("UNAUTHORIZED");
          try {
            const member = await store.create(current.user.id, {
              name: ctx.body.name,
              kind: ctx.body.kind,
              note: ctx.body.note ?? null,
              image: ctx.body.image ?? null,
            });
            return ctx.json({ member });
          } catch (error) {
            toApiError(error);
          }
        },
      ),

      heteronymSwitch: createAuthEndpoint(
        "/heteronyms/switch",
        {
          method: "POST",
          use: [originCheckMiddleware],
          body: z.object({
            targetUserId: z.string().trim().min(1).max(128),
          }),
        },
        async (ctx) => {
          const current = await getSessionFromCtx(ctx);
          if (!current) throw new APIError("UNAUTHORIZED");
          try {
            const decision = await store.canSwitch(
              current.user.id,
              ctx.body.targetUserId,
            );
            if (!decision.allowed || !decision.target) {
              throw new HeteronymRefusal(decision.code ?? "not-in-circle");
            }
            const targetUser = await ctx.context.internalAdapter.findUserById(
              ctx.body.targetUserId,
            );
            if (!targetUser) {
              throw new HeteronymRefusal("not-in-circle");
            }
            const session = await ctx.context.internalAdapter.createSession(
              targetUser.id,
            );
            if (!session) {
              throw new APIError("INTERNAL_SERVER_ERROR", {
                message: "Unable to create switched session",
              });
            }
            await setSessionCookie(ctx, { session, user: targetUser });
            return ctx.json({
              ok: true,
              target: decision.target,
            });
          } catch (error) {
            toApiError(error);
          }
        },
      ),

      heteronymRemove: createAuthEndpoint(
        "/heteronyms/remove",
        {
          method: "POST",
          use: [originCheckMiddleware],
          body: z.object({
            identityUserId: z.string().trim().min(1).max(128),
          }),
        },
        async (ctx) => {
          const current = await getSessionFromCtx(ctx);
          if (!current) throw new APIError("UNAUTHORIZED");
          try {
            await store.deleteIdentity(
              current.user.id,
              ctx.body.identityUserId,
            );
            return ctx.json({ deleted: true });
          } catch (error) {
            toApiError(error);
          }
        },
      ),

      heteronymHandoverOffer: createAuthEndpoint(
        "/heteronyms/handover/offer",
        {
          method: "POST",
          use: [originCheckMiddleware],
          body: z.object({
            identityUserId: z.string().trim().min(1).max(128),
          }),
        },
        async (ctx) => {
          const current = await getSessionFromCtx(ctx);
          if (!current) throw new APIError("UNAUTHORIZED");
          try {
            const offer = await store.offerHandover(
              current.user.id,
              ctx.body.identityUserId,
            );
            return ctx.json({
              token: offer.token,
              expiresAt: offer.expiresAt.toISOString(),
            });
          } catch (error) {
            toApiError(error);
          }
        },
      ),

      heteronymHandoverCancel: createAuthEndpoint(
        "/heteronyms/handover/cancel",
        {
          method: "POST",
          use: [originCheckMiddleware],
          body: z.object({
            identityUserId: z.string().trim().min(1).max(128),
          }),
        },
        async (ctx) => {
          const current = await getSessionFromCtx(ctx);
          if (!current) throw new APIError("UNAUTHORIZED");
          try {
            const result = await store.cancelHandover(
              current.user.id,
              ctx.body.identityUserId,
            );
            return ctx.json(result);
          } catch (error) {
            toApiError(error);
          }
        },
      ),

      heteronymHandoverPeek: createAuthEndpoint(
        "/heteronyms/handover/peek",
        {
          method: "GET",
          query: z.object({
            token: z.string().min(16).max(256),
          }),
        },
        async (ctx) => {
          const preview = await store.peekHandover(ctx.query.token);
          if (!preview) {
            throw new APIError("NOT_FOUND", {
              code: "handover-invalid",
              message: "Handover link is invalid or has expired.",
            });
          }
          return ctx.json({
            preview: {
              ...preview,
              expiresAt: preview.expiresAt.toISOString(),
            },
          });
        },
      ),

      heteronymHandoverAccept: createAuthEndpoint(
        "/heteronyms/handover/accept",
        {
          method: "POST",
          use: [originCheckMiddleware],
          body: z.object({
            token: z.string().min(16).max(256),
            email: z.string().trim().email().max(254),
            name: z.string().trim().min(1).max(80).optional(),
          }),
        },
        async (ctx) => {
          try {
            const accepted = await store.acceptHandover(ctx.body.token, {
              email: ctx.body.email,
              name: ctx.body.name,
            });
            return ctx.json(accepted);
          } catch (error) {
            toApiError(error);
          }
        },
      ),

      heteronymSignOutAll: createAuthEndpoint(
        "/heteronyms/sign-out-all",
        {
          method: "POST",
          use: [originCheckMiddleware],
          body: z.object({}),
        },
        async (ctx) => {
          const current = await getSessionFromCtx(ctx);
          if (!current) throw new APIError("UNAUTHORIZED");
          try {
            const result = await store.signOutCircle(current.user.id);
            deleteSessionCookie(ctx);
            return ctx.json(result);
          } catch (error) {
            toApiError(error);
          }
        },
      ),
    },
  };
}
