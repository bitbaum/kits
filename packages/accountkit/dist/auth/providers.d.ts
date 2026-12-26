import type { ReactNode } from "react";
import { type AuthLabels } from "./labels.js";
import type { SignInMethods } from "./methods.js";
/**
 * The accounts people already have, whether or not this deployment can take
 * them yet. Every sign-in and sign-up screen shows the ones that are not
 * connected behind an arrow, greyed out and saying so, so the screen is
 * complete before every provider's own registration is.
 *
 * A provider becomes a real button by itself the moment the shared sign-in
 * publishes it (./methods): nothing changes here or in the product.
 */
export interface KnownProvider {
    id: string;
    name: string;
    /** Other names the shared sign-in may publish it under. */
    also?: readonly string[];
}
export declare const KNOWN_PROVIDERS: readonly KnownProvider[];
export declare function ProviderMark({ id }: {
    id: string;
}): import("react").JSX.Element | null;
/** The mark for a provider by the name the shared sign-in publishes, if we have one. */
export declare function knownProviderId(name: string): string | null;
/** The known providers this deployment does not offer. */
export declare function unconnectedProviders(methods: SignInMethods): KnownProvider[];
/**
 * The arrow and what is behind it. `children` is what already works and is
 * only less common. Native `<details>`: it opens without a script.
 */
export declare function MoreWays({ methods, labels, children, }: {
    methods: SignInMethods;
    labels: AuthLabels;
    children?: ReactNode;
}): import("react").JSX.Element | null;
//# sourceMappingURL=providers.d.ts.map