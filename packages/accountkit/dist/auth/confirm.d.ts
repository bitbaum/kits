import { type AuthError, type AuthLabels } from "./labels.js";
import type { SignInMethods } from "./methods.js";
import type { AuthClasses, AuthClientLike } from "./react.js";
/**
 * Codes the server answers when a change asks for a younger session than this
 * one (15 minutes, ./server `freshAge`).
 */
export declare function needsFreshSession(error: AuthError): boolean;
/**
 * "First, confirm it is you", in the place where the change was asked for.
 *
 * Until 0.41 a person who had been signed in for more than 15 minutes and
 * pressed "Add a passkey" was told "That did not work. Try again, or choose
 * another way to sign in", above the fold, and trying again could never work.
 * Now the same press asks for one of the ways in this account has, and then
 * goes on with what was asked.
 */
export declare function ConfirmIdentity({ client, methods, labels, classes: c, email, linked, hasPasskey, accountPath, signInPath, onConfirmed, onCancel, }: {
    client: AuthClientLike;
    methods: SignInMethods;
    labels: AuthLabels;
    classes: AuthClasses;
    email: string | null;
    linked: string[];
    hasPasskey: boolean;
    accountPath: string;
    signInPath: string;
    /** A fresh session is there. `by` says how, so the caller can check whose. */
    onConfirmed: (by: "passkey" | "other") => void;
    onCancel: () => void;
}): import("react").JSX.Element;
//# sourceMappingURL=confirm.d.ts.map