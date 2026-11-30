/**
 * What a person is to this product. One account, one role, held in the app's
 * own `users` table — customers, the people who help them, professionals,
 * staff and admins all sign in the same way (fleet STACK.md, "Identity").
 *
 * Adding a role is one line here. A role is never chosen by the person it
 * describes: sign-up ignores it. Two things change it: `pnpm run role:grant`,
 * and the back office (./managers), where an admin's single-use invitation
 * gives `staff` or `admin` and an admin's removal gives `customer` back.
 */
export const ROLES = [
    "customer",
    "helper",
    "professional",
    "staff",
    "admin",
];
export const DEFAULT_ROLE = "customer";
export function isRole(value) {
    return (typeof value === "string" && ROLES.includes(value));
}
/** Roles that may see other people's records. Everyone else sees only their own. */
const STAFF = ["staff", "admin"];
export function isStaff(role) {
    return isRole(role) && STAFF.includes(role);
}
/** Only an admin may change roles, and nobody may change their own. */
export function mayGrantRole(actor, targetId) {
    return actor.role === "admin" && actor.id !== targetId;
}
//# sourceMappingURL=roles.js.map