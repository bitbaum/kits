import { isStaff } from "./roles.js";
const PROVIDERS = {
    credential: "Password",
    orangecat: "OrangeCat",
    google: "Google",
    github: "GitHub",
    apple: "Apple",
    facebook: "Facebook",
    passkey: "Passkey",
    link: "Email link",
};
const date = (value) => {
    if (value === null || value === undefined)
        return null;
    const at = value instanceof Date ? value : new Date(String(value));
    return Number.isNaN(at.getTime()) ? null : at;
};
const text = (value) => value === null || value === undefined || value === "" ? null : String(value);
export async function accountUsage(run, { prefix = "", who = true, providers = {} } = {}) {
    // The prefix goes into the statement's text: one plain identifier, or nothing runs.
    if (!/^([a-z_][a-z0-9_]{0,40})?$/.test(prefix))
        throw new TypeError("accountkit usage: the table prefix is not an identifier");
    const table = (name) => `"${prefix}${name}"`;
    const rows = await run(`select u.id, u.created_at, u.role,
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
      order by u.created_at`, []);
    const named = { ...PROVIDERS, ...providers };
    return {
        people: rows.map((row) => {
            const way = String(row.way);
            return {
                id: String(row.id),
                joined: date(row.created_at) ?? new Date(0),
                lastSeen: date(row.last_seen),
                via: Object.hasOwn(named, way) ? named[way] : way,
                name: text(row.name),
                email: text(row.email),
            };
        }),
        team: rows.filter((row) => isStaff(row.role)).map((row) => String(row.id)),
    };
}
//# sourceMappingURL=usage.js.map