/**
 * A free model kept for the product that needs it.
 *
 * WHY THIS EXISTS
 * ---------------
 * One free key serves every app on a machine, and the vendor counts its day
 * per MODEL: Groq's refusal names the model and its own tokens per day
 * (`./walk`, measured 2026-09-25). `freeChain()` puts the same strongest model
 * first for every app, so the app with the longest prompts spends that
 * model's day for all of them, and whoever comes later gets the next model.
 *
 * For most questions the next model is good enough. For some work it is not:
 * a language course lets only a model that cleared its measured floor correct
 * a learner, and one free model did. When that model's day is spent by other
 * apps' ordinary questions, the corrections stop, while those apps would have
 * been answered about as well by the model after it.
 *
 * So the deployment may keep a model for the apps that need it:
 *
 *   AI_RESERVED_MODELS="groq/openai/gpt-oss-120b=HEIDI"
 *
 * Every other app on that key then never asks this link: `usableChain` leaves
 * it out, and the walk refuses it without a request if a caller hands it one
 * anyway (a pinned model, a chain built by hand). Their chains are otherwise
 * unchanged, which is the state they are already in on any day that model is
 * spent.
 *
 * WHAT IT IS NOT
 * --------------
 * - Not a default. Unset, nothing is kept and no chain changes. Which app
 *   needs which model is a fact about one deployment's shared key, so it is
 *   set there (the fleet's shared env file), never in this package.
 * - Not a rule about a person's own key or a paid link: neither draws on the
 *   shared free day, so neither is bound.
 * - Not a share. The other apps get none of the kept model, also when its
 *   owner leaves most of the day unused. Simple on purpose: a share needs one
 *   count across processes, and a wrong count fails in the direction this
 *   exists to prevent.
 *
 * THE FORMAT
 * ----------
 * Entries separated by commas or spaces, each `<link>=<APP>[+<APP>…]`.
 * `<link>` is `provider/model` exactly as `linkId` gives it, which binds that
 * vendor only, or a bare model id, which binds it wherever it is served. An
 * app is named as its `freeChain` prefix or `AI_APP_ID`, in any case
 * (`canonicalApp`). An entry without both sides is ignored: a typing mistake
 * keeps nothing, and locks nobody out. A misspelt app name does lock the real
 * one out; whoever sets the line checks it (`reservations`).
 *
 * Read at CALL time, like every override here: the line is changed on the box
 * without a release.
 */
import { canonicalApp, isPaidProvider } from "./spend.js";
import type { Env, Link } from "./chain.js";

/** The setting: `<provider/model | model>=<APP>[+<APP>…]`, several separated by commas or spaces. */
export const RESERVED_MODELS_ENV = "AI_RESERVED_MODELS";

export interface Reservation {
  /** `provider/model` as `linkId` gives it, or a bare model id. */
  link: string;
  /** The apps that may ask it, canonical (`canonicalApp`). */
  apps: readonly string[];
}

// Parsed once per value of the line. Frozen: every caller is handed the same rows.
let parsed: { raw: string; rows: readonly Reservation[] } | null = null;

/** What the deployment keeps, as it is written in `AI_RESERVED_MODELS`. Nothing when unset. */
export function reservations(env: Env = process.env): readonly Reservation[] {
  const raw = env[RESERVED_MODELS_ENV]?.trim() ?? "";
  if (!raw) return [];
  if (parsed?.raw === raw) return parsed.rows;
  const byLink = new Map<string, Set<string>>();
  for (const entry of raw.split(/[\s,]+/)) {
    // The last "=": no model id holds one, and an app name cannot.
    const at = entry.lastIndexOf("=");
    if (at <= 0) continue;
    const link = entry.slice(0, at);
    const apps = entry
      .slice(at + 1)
      .split("+")
      .map((app) => canonicalApp(app))
      .filter(Boolean);
    if (apps.length === 0) continue;
    const kept = byLink.get(link) ?? new Set<string>();
    for (const app of apps) kept.add(app);
    byLink.set(link, kept);
  }
  const rows = Object.freeze(
    [...byLink].map(([link, apps]) => Object.freeze({ link, apps: Object.freeze([...apps]) })),
  );
  parsed = { raw, rows };
  return rows;
}

/**
 * The apps this link is kept for, or null when anybody may ask it.
 *
 * A reader's own key and a paid link are never kept: the first is their
 * allowance, the second is paid for, and a reservation is about the free day
 * every app on the key shares.
 */
export function reservedFor(link: Link, env: Env = process.env): readonly string[] | null {
  const rows = reservations(env);
  if (rows.length === 0) return null;
  if (link.provider.byok || isPaidProvider(link.provider)) return null;
  const id = `${link.provider.id}/${link.model}`;
  // The exact link wins over a bare model id two vendors may share (as `planTurn`'s pin does).
  const row = rows.find((r) => r.link === id) ?? rows.find((r) => r.link === link.model);
  return row ? row.apps : null;
}

/**
 * May this app ask this link? Always, unless the deployment keeps it for
 * others. `app` is every name the caller goes by (its chain's prefix, the
 * call's own `app`, `AI_APP_ID`): being the owner under any of them is enough,
 * so an owner is never locked out by the name one call happened to carry.
 */
export function mayAsk(
  link: Link,
  app: string | null | undefined | ReadonlyArray<string | null | undefined>,
  env: Env = process.env,
): boolean {
  const owners = reservedFor(link, env);
  if (!owners) return true;
  const names = typeof app === "string" || app == null ? [app] : app;
  return names.some((name) => {
    const canon = canonicalApp(name);
    return canon !== "" && owners.includes(canon);
  });
}
