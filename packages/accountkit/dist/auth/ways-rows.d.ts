/** One way in a person has, and the provider behind it when known (./ways). */
export interface AccountWay {
    providerId: string;
    /** The provider's label as the shared sign-in published it ("Google"). */
    idp?: string;
}
/**
 * The words for each linked way, in the order of `linked`: the i-th row of a
 * provider id takes the i-th `idp` known for it, so two rows of the shared
 * sign-in (Google and GitHub) each get their own.
 */
export declare function idpByRow(linked: readonly string[], ways: readonly AccountWay[]): (string | undefined)[];
//# sourceMappingURL=ways-rows.d.ts.map