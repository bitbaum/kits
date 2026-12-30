/**
 * Every word the account screens show, so each product can say them in its
 * own language. Placeholders are `{email}`, `{method}` and `{word}`; a product
 * on next-intl passes `t.raw(...)`, which keeps them as written.
 */
export interface RecoveryLabels {
    forgot: string;
    send: string;
    sent: string;
    reset: string;
    newPassword: string;
    invalidToken: string;
    success: string;
}
export declare const DEFAULT_RECOVERY_LABELS: RecoveryLabels;
export interface AuthLabels {
    /** Optional for compatibility with existing product label overrides. */
    passwordVisibility?: {
        show: string;
        hide: string;
    };
    /** Optional for compatibility with existing product label overrides. */
    recovery?: RecoveryLabels;
    signIn: string;
    createAccount: string;
    /**
     * The shared sign-in's button when no provider list is known (a capability
     * object built before 0.24). `signInMethods` never shows the button without
     * a list, so this is a fallback only.
     */
    withSignin: string;
    /**
     * The shared sign-in's button: `{providers}` is the providers the service
     * publishes, joined with `listOr` ("Google, GitHub or Facebook"). Optional
     * for products that pass their own labels; without it the button reads in
     * the words of `withSignin`'s own pattern, or English.
     */
    withSigninProviders?: string;
    /** The word before the last name of a list of alternatives ("or"). */
    listOr?: string;
    withOrangecat: string;
    /** A product's own GitHub app (`githubSignIn`). Optional; English when absent. */
    withGithub?: string;
    withPasskey: string;
    withLink: string;
    signUpWithLink: string;
    /**
     * A passwordless product's email button (`passwords: false`): the link is
     * the way in, not a way round a password. Optional; English when absent.
     */
    sendLink?: string;
    orEmail: string;
    email: string;
    password: string;
    /** @deprecated Sign-up no longer asks for a name; the account page still uses displayName. */
    displayName: string;
    /** @deprecated Unused since sign-up stopped asking for a name. */
    displayNameHint: string;
    checkInbox: string;
    /**
     * Under "we sent a link": the same email carries a code to type here
     * (./sign-in-code). Optional for products that pass their own labels.
     */
    codePrompt?: string;
    /** The button that signs in with that code. Optional, as codePrompt. */
    signInWithCode?: string;
    /** Lightning login (./lightning). Optional; English when absent. */
    lightning?: {
        /** The button on the sign-in and sign-up cards. */
        withLightning: string;
        /** The method's name in the account panel ("Add {method}"). */
        name: string;
        prompt: string;
        qr: string;
        open: string;
        expired: string;
        retry: string;
        taken: string;
    };
    /**
     * A product's own code as a way in (SignInForm's `codeDoor`, the server's
     * `domainCredentials`). Optional; English when absent.
     */
    code?: {
        /** The code names nobody, or the request was refused. */
        invalid: string;
        /** The account has a second factor: a code alone cannot open it. */
        needsAnotherMethod: string;
        /** Back from the code to email and password. */
        useEmail: string;
    };
    /**
     * Claiming an identity a product provisioned (ClaimForm, the server's
     * `provisioning`): a code or a claim link, an email and a first password.
     * Optional; English when absent.
     */
    claim?: {
        submit: string;
        /** After a claim that waits for the address to be confirmed. {email} */
        verifyEmail: string;
        /** After a claim that linked an existing account with a second factor. */
        signIn: string;
        invalid: string;
        alreadyClaimed: string;
        emailTaken: string;
        emailNeedsRecovery: string;
        linkPasswordMismatch: string;
        verifiedEmailMismatch: string;
        emailInvalid: string;
    };
    /**
     * The ways in behind the arrow (./providers), shown when a product passes
     * `moreWays`. Optional; English when absent.
     */
    ways?: {
        more: string;
        notYet: string;
    };
    /**
     * Confirming who one is before a change that needs a fresh session
     * (./confirm). {email} Optional; English when absent.
     */
    confirm?: {
        title: string;
        why: string;
        withPasskey: string;
        byEmail: string;
        code: string;
        cancel: string;
    };
    /** What adding a passkey can answer. {browser} {system} Optional; English when absent. */
    passkey?: {
        name: string;
        added: string;
        cancelled: string;
        exists: string;
        unsupported: string;
        /** In place of `passkeysLede` where the device itself can keep none. */
        elsewhere?: string;
        /** The button there: a phone or a security key. */
        other?: string;
    };
    /** A person's picture (PictureField). Optional; English when absent. */
    picture?: {
        choose: string;
        change: string;
        remove: string;
        unreadable: string;
    };
    confirmInbox: string;
    back: string;
    totpPrompt: string;
    backupPrompt: string;
    totpCode: string;
    backupCode: string;
    trustDevice: string;
    verify: string;
    useTotp: string;
    useBackup: string;
    resendVerification: string;
    noAccount: string;
    haveAccount: string;
    errors: {
        rateLimited: string;
        unavailable: string;
        generic: string;
        emailFirst: string;
        INVALID_EMAIL_OR_PASSWORD: string;
        EMAIL_NOT_VERIFIED: string;
        USER_ALREADY_EXISTS: string;
        USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: string;
        PASSWORD_TOO_SHORT: string;
        PASSWORD_TOO_LONG: string;
        INVALID_EMAIL: string;
        INVALID_CODE: string;
        INVALID_TWO_FACTOR_CODE: string;
        SESSION_EXPIRED: string;
        INVALID_PASSWORD: string;
        /** Shown when `identify: "clear"` finds no account for the typed address. */
        notRegistered?: string;
        /** Shown when `identify: "clear"` finds a provider/link-only account with no password. */
        noPasswordSet?: string;
        /** Shown when `identify: "clear"` confirms the address has a password that did not match. */
        wrongPassword?: string;
    };
    account: {
        profile: string;
        noEmail: string;
        /** Adding a deliverable address and password to a provider-first account. */
        addEmail?: string;
        addEmailHint?: string;
        sendEmailVerification?: string;
        emailVerificationSent?: string;
        addPasswordByEmail?: string;
        passwordEmailSent?: string;
        unverified: string;
        role: string;
        roles: Record<string, string>;
        save: string;
        saved: string;
        methods: string;
        methodPassword: string;
        link: string;
        passkeys: string;
        passkeysLede: string;
        passkeyDefaultName: string;
        remove: string;
        addPasskey: string;
        twoFactor: string;
        twoFactorOn: string;
        twoFactorOff: string;
        currentPassword: string;
        currentPasswordHint: string;
        scan: string;
        openAuthenticator: string;
        /** The QR code's name, and the line over the same secret in letters. Optional; English when absent. */
        scanQr?: string;
        secret?: string;
        backupCodes: string;
        turnOn: string;
        turnOff: string;
        setUp: string;
        leave: string;
        signOut: string;
        /** Ending the sessions on other devices. Optional; English when absent. */
        devices?: string;
        devicesLede?: string;
        signOutOthers?: string;
        othersSignedOut?: string;
        /** Adding a provider that was refused. Optional; English when absent. */
        linkTaken?: string;
        linkFailed?: string;
        deleteConfirm: string;
        deleteWord: string;
        delete: string;
    };
}
export declare const DEFAULT_AUTH_LABELS: AuthLabels;
/** Put values into a label: `fill("Hi {name}", { name: "Ada" })`. */
export declare function fill(template: string, values: Record<string, string>): string;
/** The error shape better-auth's client returns, plus our own guard's answers. */
export type AuthError = {
    code?: string;
    status?: number;
    message?: string;
} | null | undefined;
/**
 * A failure in words, never a raw code: what happened and what to do next.
 * Unknown codes get the generic sentence — a provider's message can carry
 * details the person should not be shown.
 */
export declare function authErrorText(labels: AuthLabels, error: AuthError): string | null;
/**
 * "Continue with Google, GitHub or Facebook" for exactly the providers the
 * shared sign-in publishes, in its order. A product's own labels that predate
 * `withSigninProviders` still read in their language: the template and the
 * word for "or" are taken from their `withSignin` when it has the shape every
 * shipped one had ("<words> Google, …, <or> <last>"); otherwise English.
 */
/**
 * The providers the shared sign-in button NAMES, beside the product's other
 * buttons. A product with its own GitHub app draws "Continue with GitHub";
 * with the shared button also reading "Continue with Google or GitHub", the
 * screen offered GitHub twice and a reader could not tell which one was
 * theirs (Loki's sign-in, 2026-11-12). The shared button then names the
 * others only. Both ways in stay: an account made through either still signs
 * in the way it was made. Where GitHub is the ONLY shared provider the list
 * is left as it is, since a button has to say where it leads.
 */
export declare function signinProvidersBeside(providers: readonly string[] | undefined, beside: {
    github?: boolean;
}): readonly string[] | undefined;
export declare function signinButtonLabel(labels: AuthLabels, providers: readonly string[] | undefined): string;
/**
 * The shared sign-in's buttons: one for each provider it publishes, each
 * reading "Continue with <provider>" in the product's language and carrying
 * the provider's name as the hint the shared sign-in goes straight to. When
 * the list is not known (an older deployment), the one general button.
 */
export declare function signinButtons(labels: AuthLabels, providers: readonly string[] | undefined): {
    key: string;
    label: string;
    hint?: string;
}[];
/** One way in the account page offers to connect. */
export interface LinkButton {
    key: string;
    /** The provider id the link request names ("bitbaum-signin", "github"). */
    id: string;
    /** The one provider this button is for, by its name ("Google"). */
    name: string;
    /** What the button reads: "Add Google", in the product's language. */
    label: string;
    /** What the shared sign-in is told, so it goes straight to that provider. */
    hint?: string;
}
/** What `linkButtons` reads of a deployment's sign-in methods. */
export interface LinkableMethods {
    signin: boolean;
    signinProviders?: readonly string[];
    orangecat: boolean;
    github?: boolean;
}
/**
 * The name a connected way is listed under when it is a single provider:
 * "OrangeCat", "GitHub". The shared sign-in is several, so it has none here;
 * its row is named by the provider the person used (`idp`, ./ways).
 */
export declare function providerName(id: string): string | undefined;
/**
 * The account page's buttons for connecting a further way in: one for each
 * provider, as on the sign-in screen, never one naming two. The page read
 * "Add Continue with Google or GitHub", and a person with Google connected
 * had no way to add GitHub (tlonix.com, 2026-12-26).
 *
 * A provider the person already has is left out; it is a row of the list
 * above the buttons. For the shared sign-in that is known per provider:
 * `ways` says which one is behind each of its rows (`idp`). While that is not
 * known for a row (an account from before 0.44 that has not signed in since,
 * or a client without `waysClient()`), no shared provider is offered, since
 * the page cannot tell which of them is the connected one.
 */
export declare function linkButtons(labels: AuthLabels, methods: LinkableMethods, linked: readonly string[], ways?: readonly {
    providerId: string;
    idp?: string;
}[]): LinkButton[];
//# sourceMappingURL=labels.d.ts.map