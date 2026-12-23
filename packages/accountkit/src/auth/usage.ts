/**
 * Everybody with an account, for the back office's Numbers screen
 * (`@bitbaum/adminkit/numbers`): when they joined, how they sign in and when
 * they were last here, from the account tables every product has. Nothing is
 * stored for it. What people DO in a product is the product's own query.
 *
 * `lastSeen` is the newest sign-in still kept. A session holds its last use
 * only, to the day, and is gone after sign-out: it says who is here now and
 * must not be read as a history.
 */
import type { Run } from "./managers.js";
import { isStaff } from "./roles.js";

export type AccountPerson = {
  id: string;
  joined: Date;
  lastSeen: Date | null;
  /** The way in they set up first: "Google", "Passkey", "Password", "Email link". */
  via: string;
  name: string | null;
  email: string | null;
};

export type AccountUsage = {
  people: AccountPerson[];
  /** Admins and staff: their own use is not customers' use. */
  team: string[];
};

export type AccountUsageOptions = {
  /** The tables' name prefix, as given to `createAuthTables`. */
  prefix?: string;
  /** `false`: names and addresses are never read (the product's privacy text says so). */
  who?: boolean;
  /** Names for the product's own providers, by provider id. */
  providers?: Readonly<Record<string, string>>;
};

const PROVIDERS: Readonly<Record<string, string>> = {
  credential: "Password",
  orangecat: "OrangeCat",
  google: "Google",
  github: "GitHub",
  apple: "Apple",
  facebook: "Facebook",
  passkey: "Passkey",
  link: "Email link",
};

const date = (value: unknown): Date | null => {
  if (value === null || value === undefined) return null;
  const at = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(at.getTime()) ? null : at;
};
const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);

export async function accountUsage(
  run: Run,
  { prefix = "", who = true, providers = {} }: AccountUsageOptions = {},
): Promise<AccountUsage> {
  // The prefix goes into the statement's text: one plain identifier, or nothing runs.
  if (!/^([a-z_][a-z0-9_]{0,40})?$/.test(prefix))
    throw new TypeError(
      "accountkit usage: the table prefix is not an identifier",
    );
  const table = (name: string) => `"${prefix}${name}"`;
  const rows = await run(
    `select u.id, u.created_at, u.role,
            ${who ? "u.name, u.email" : "null as name, null as email"},
            (select max(s.updated_at) from ${table("sessions")} s where s.user_id = u.id) as last_seen,
            coalesce(
              (select m.way from (
                 select a.provider_id as way, a.created_at from ${table("accounts")} a where a.user_id = u.id
                 union all
                 select 'passkey', p.created_at from ${table("passkeys")} p where p.user_id = u.id
               ) m order by m.created_at nulls last, m.way limit 1),
              'link') as way
       from ${table("users")} u
      order by u.created_at`,
    [],
  );
  const named = { ...PROVIDERS, ...providers };
  return {
    people: rows.map((row) => {
      const way = String(row.way);
      return {
        id: String(row.id),
        joined: date(row.created_at) ?? new Date(0),
        lastSeen: date(row.last_seen),
        via: Object.hasOwn(named, way) ? named[way]! : way,
        name: text(row.name),
        email: text(row.email),
      };
    }),
    team: rows.filter((row) => isStaff(row.role)).map((row) => String(row.id)),
  };
}
