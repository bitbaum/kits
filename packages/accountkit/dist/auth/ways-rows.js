/**
 * The words for each linked way, in the order of `linked`: the i-th row of a
 * provider id takes the i-th `idp` known for it, so two rows of the shared
 * sign-in (Google and GitHub) each get their own.
 */
export function idpByRow(linked, ways) {
    const seen = new Map();
    return linked.map((id) => {
        const n = seen.get(id) ?? 0;
        seen.set(id, n + 1);
        return ways.filter((w) => w.providerId === id)[n]?.idp;
    });
}
//# sourceMappingURL=ways-rows.js.map