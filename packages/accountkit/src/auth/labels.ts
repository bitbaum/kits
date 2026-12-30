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

export const DEFAULT_RECOVERY_LABELS: RecoveryLabels = {
  forgot: "Forgot your password?",
  send: "Email me a reset link",
  sent: "If an account can be recovered at that address, a reset link will arrive shortly. Check your inbox and spam folder.",
  reset: "Reset password",
  newPassword: "New password",
  invalidToken:
    "This reset link is invalid or has expired. Request a new link.",
  success: "Your password has been changed. Sign in with your new password.",
};

export interface AuthLabels {
  /** Optional for compatibility with existing product label overrides. */
  passwordVisibility?: { show: string; hide: string };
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
  ways?: { more: string; notYet: string };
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

export const DEFAULT_AUTH_LABELS: AuthLabels = {
  passwordVisibility: { show: "Show password", hide: "Hide password" },
  recovery: DEFAULT_RECOVERY_LABELS,
  signIn: "Sign in",
  createAccount: "Create an account",
  withSignin: "Continue with Google, GitHub or Facebook",
  withSigninProviders: "Continue with {providers}",
  listOr: "or",
  withOrangecat: "Continue with OrangeCat",
  withGithub: "Continue with GitHub",
  withPasskey: "Sign in with a passkey",
  withLink: "Email me a sign-in link instead",
  signUpWithLink: "Email me a link instead",
  sendLink: "Email me a sign-in link",
  orEmail: "or with email",
  email: "Email",
  password: "Password",
  displayName: "Display name",
  displayNameHint:
    "Optional. Anything you like — it does not have to be your real name.",
  checkInbox:
    "We sent a link to {email}. Open it on this device to continue. It works for 10 minutes.",
  codePrompt:
    "On another device? Type the 6-digit code from the same email here.",
  signInWithCode: "Sign in with the code",
  lightning: {
    withLightning: "Sign in with a Lightning wallet",
    name: "Lightning wallet",
    prompt:
      "Scan this with your Lightning wallet, or open it in a wallet on this device. Nothing is paid.",
    qr: "QR code for your Lightning wallet",
    open: "Open in my wallet",
    expired: "This code has expired.",
    retry: "Show a new code",
    taken: "This wallet already signs in to another account.",
  },
  code: {
    invalid: "This code is not valid. Check it, or sign in with your email.",
    needsAnotherMethod:
      "This account has two-step sign-in. Sign in with your email and password or a passkey.",
    useEmail: "Sign in with email instead",
  },
  claim: {
    submit: "Set up my account",
    verifyEmail:
      "We sent a link to {email}. Open it to confirm your address, then sign in.",
    signIn:
      "Your account is linked. Sign in to finish with your second factor.",
    invalid: "This code or link is not valid, or it has expired.",
    alreadyClaimed:
      "This code already has an account. Sign in, or reset its password.",
    emailTaken:
      "This address belongs to another account. Use another address, or sign in to it first.",
    emailNeedsRecovery:
      "This address already has an account without a password. Set its password through recovery, then come back.",
    linkPasswordMismatch:
      "This address already has an account. Enter that account's password to link the two.",
    verifiedEmailMismatch:
      "This identity is tied to another confirmed address. Use that address.",
    emailInvalid: "Enter an email address that can receive mail.",
  },
  ways: {
    more: "More ways to sign in",
    notYet: "Not connected yet",
  },
  confirm: {
    title: "First, confirm it is you",
    why: "You signed in a while ago. Changing how you sign in asks again, so nobody else can do it on an open computer.",
    withPasskey: "Confirm with a passkey",
    byEmail: "Send a code to {email}",
    code: "The 6-digit code we sent to {email}",
    cancel: "Not now",
  },
  passkey: {
    name: "{browser} on {system}",
    added: "Passkey added.",
    cancelled:
      "No passkey was added: the window was closed, or it ran out of time. If this computer has no fingerprint reader, choose your phone in that window and scan the code with it.",
    exists: "This device already has a passkey for this account.",
    unsupported: "This browser cannot make passkeys. Another one can.",
    elsewhere:
      "This computer cannot keep a passkey itself. Open this page on your phone and add one there, or use a security key.",
    other: "Use a phone or a security key",
  },
  picture: {
    choose: "Choose a picture",
    change: "Change the picture",
    remove: "Remove",
    unreadable: "That file is not a picture this browser can read.",
  },
  confirmInbox:
    "We sent a link to {email}. Open it to confirm your address and finish creating your account.",
  back: "Back",
  totpPrompt: "Enter the 6-digit code from your authenticator app.",
  backupPrompt:
    "Enter one of the backup codes you saved when you set up two-factor sign-in.",
  totpCode: "Code",
  backupCode: "Backup code",
  trustDevice: "Trust this device for 30 days",
  verify: "Verify",
  useTotp: "Use the authenticator app instead",
  useBackup: "Use a backup code instead",
  resendVerification: "Send the confirmation link again",
  noAccount: "No account yet?",
  haveAccount: "Already have an account?",
  errors: {
    rateLimited: "Too many attempts. Wait a few minutes, then try again.",
    unavailable:
      "Accounts are not available right now. Try again in a little while.",
    generic: "That did not work. Try again, or choose another way to sign in.",
    emailFirst: "Enter your email address first.",
    INVALID_EMAIL_OR_PASSWORD:
      "That email and password do not match. Check both, or sign in with a link instead.",
    EMAIL_NOT_VERIFIED:
      "Confirm your email address first — the link is in your inbox.",
    USER_ALREADY_EXISTS:
      "There is already an account with this address. Sign in instead.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
      "There is already an account with this address. Sign in instead.",
    PASSWORD_TOO_SHORT: "Enter a password.",
    PASSWORD_TOO_LONG: "The password can have at most 128 characters.",
    INVALID_EMAIL: "That does not look like an email address.",
    INVALID_CODE:
      "That code is not right, or it has expired. Try the newest one.",
    INVALID_TWO_FACTOR_CODE:
      "That code is not right, or it has expired. Try the newest one.",
    SESSION_EXPIRED: "For your safety, sign in again before changing this.",
    INVALID_PASSWORD: "That password is not right.",
    notRegistered:
      "There is no account with that address yet. Create one, or check the spelling.",
    noPasswordSet:
      "This account has no password set. Sign in with a link, passkey or connected provider.",
    wrongPassword:
      "That password did not match. Try again, or sign in with a link instead.",
  },
  account: {
    profile: "Profile",
    noEmail: "not added",
    addEmail: "Add an email address",
    addEmailHint:
      "If this address can be used, we’ll send a confirmation link. Open it, then return here.",
    sendEmailVerification: "Send confirmation",
    emailVerificationSent:
      "If this address can be used, a confirmation link is on its way. Open it, then return here.",
    addPasswordByEmail: "Add a password by email",
    passwordEmailSent:
      "If this address can receive mail, a password link is on its way.",
    unverified: "not confirmed yet",
    role: "Role",
    roles: {
      customer: "Customer",
      helper: "Helper",
      professional: "Professional",
      staff: "Staff",
      admin: "Administrator",
    },
    save: "Save",
    saved: "Saved.",
    methods: "Ways to sign in",
    methodPassword: "Email and password",
    link: "Add {method}",
    passkeys: "Passkeys",
    passkeysLede:
      "Sign in with your fingerprint, face or device PIN instead of a password.",
    passkeyDefaultName: "Passkey",
    remove: "Remove",
    addPasskey: "Add a passkey",
    twoFactor: "Two-factor sign-in",
    twoFactorOn: "On. Signing in asks for a code from your authenticator app.",
    twoFactorOff:
      "Off. Turn it on to ask for a code from an authenticator app at every sign-in.",
    currentPassword: "Current password",
    currentPasswordHint:
      "Needed if your account has a password. Without one, sign in again first.",
    scan: "Add this account to your authenticator app, then enter the code it shows.",
    openAuthenticator: "Open in your authenticator app",
    scanQr: "QR code for your authenticator app",
    secret: "Or type this key in the app:",
    backupCodes:
      "Keep these backup codes somewhere safe. Each one works once if you lose your phone.",
    turnOn: "Turn on",
    turnOff: "Turn off",
    setUp: "Set up",
    leave: "Sign out or leave",
    signOut: "Sign out",
    devices: "Other devices",
    devicesLede:
      "Signed in somewhere you no longer use? This ends every session except this one.",
    signOutOthers: "Sign out everywhere else",
    othersSignedOut: "Done. Only this device is signed in.",
    linkTaken:
      "That was not added: it already signs in to another account here. Sign out, sign in with it, and delete that account first if you no longer need it.",
    linkFailed: "That was not added. Nothing was changed; you can try again.",
    deleteConfirm: "To delete your account and everything in it, type {word}",
    deleteWord: "delete",
    delete: "Delete my account",
  },
};

/** Put values into a label: `fill("Hi {name}", { name: "Ada" })`. */
export function fill(template: string, values: Record<string, string>): string {
  return template.replace(
    /\{(\w+)\}/g,
    (whole, key: string) => values[key] ?? whole,
  );
}

/** The error shape better-auth's client returns, plus our own guard's answers. */
export type AuthError =
  { code?: string; status?: number; message?: string } | null | undefined;

const CODE_ALIASES = new Set([
  "INVALID_OTP",
  "OTP_EXPIRED",
  "TOO_MANY_ATTEMPTS",
]);

const KNOWN = new Set([
  "INVALID_EMAIL_OR_PASSWORD",
  "EMAIL_NOT_VERIFIED",
  "USER_ALREADY_EXISTS",
  "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
  "PASSWORD_TOO_SHORT",
  "PASSWORD_TOO_LONG",
  "INVALID_EMAIL",
  "INVALID_CODE",
  "INVALID_TWO_FACTOR_CODE",
  "SESSION_EXPIRED",
  "INVALID_PASSWORD",
]);

/**
 * A failure in words, never a raw code: what happened and what to do next.
 * Unknown codes get the generic sentence — a provider's message can carry
 * details the person should not be shown.
 */
export function authErrorText(
  labels: AuthLabels,
  error: AuthError,
): string | null {
  if (!error) return null;
  if (error.status === 429) return labels.errors.rateLimited;
  if (error.status === 503) return labels.errors.unavailable;
  // better-auth's email-code errors read as the code errors people already know.
  if (error.code && CODE_ALIASES.has(error.code))
    return labels.errors.INVALID_CODE;
  if (error.code && KNOWN.has(error.code)) {
    return (
      labels.errors[error.code as keyof AuthLabels["errors"]] ??
      labels.errors.generic
    );
  }
  return labels.errors.generic;
}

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
export function signinProvidersBeside(
  providers: readonly string[] | undefined,
  beside: { github?: boolean },
): readonly string[] | undefined {
  if (!providers || !beside.github) return providers;
  const others = providers.filter(
    (name) => name.trim().toLowerCase() !== "github",
  );
  return others.length > 0 ? others : providers;
}

export function signinButtonLabel(
  labels: AuthLabels,
  providers: readonly string[] | undefined,
): string {
  if (!providers || providers.length === 0) return labels.withSignin;
  let template = labels.withSigninProviders;
  let or = labels.listOr;
  if (!template || !or) {
    const shape = /^(.*?)Google, .* (\S+) \S+$/u.exec(labels.withSignin);
    template ??= shape
      ? `${shape[1]}{providers}`
      : DEFAULT_AUTH_LABELS.withSigninProviders!;
    or ??= shape ? shape[2] : DEFAULT_AUTH_LABELS.listOr!;
  }
  const names =
    providers.length === 1
      ? providers[0]
      : `${providers.slice(0, -1).join(", ")} ${or} ${providers[providers.length - 1]}`;
  return fill(template, { providers: names });
}

/**
 * The shared sign-in's buttons: one for each provider it publishes, each
 * reading "Continue with <provider>" in the product's language and carrying
 * the provider's name as the hint the shared sign-in goes straight to. When
 * the list is not known (an older deployment), the one general button.
 */
export function signinButtons(
  labels: AuthLabels,
  providers: readonly string[] | undefined,
): { key: string; label: string; hint?: string }[] {
  if (!providers || providers.length === 0)
    return [{ key: "bitbaum-signin", label: labels.withSignin }];
  return providers.map((name) => ({
    key: `bitbaum-signin:${name.trim().toLowerCase()}`,
    label: signinButtonLabel(labels, [name]),
    hint: name.trim(),
  }));
}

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

const SIGNIN_ID = "bitbaum-signin";
const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The name a connected way is listed under when it is a single provider:
 * "OrangeCat", "GitHub". The shared sign-in is several, so it has none here;
 * its row is named by the provider the person used (`idp`, ./ways).
 */
export function providerName(id: string): string | undefined {
  return id === "orangecat"
    ? "OrangeCat"
    : id === "github"
      ? "GitHub"
      : undefined;
}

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
export function linkButtons(
  labels: AuthLabels,
  methods: LinkableMethods,
  linked: readonly string[],
  ways: readonly { providerId: string; idp?: string }[] = [],
): LinkButton[] {
  const add = (name: string) => fill(labels.account.link, { method: name });
  const single = (id: string): LinkButton[] => {
    const name = providerName(id)!;
    return linked.includes(id) ? [] : [{ key: id, id, name, label: add(name) }];
  };
  const shared: LinkButton[] = [];
  if (methods.signin) {
    const names = signinProvidersBeside(methods.signinProviders, {
      github: methods.github,
    });
    const rows = linked.filter((id) => id === SIGNIN_ID).length;
    const connected = ways
      .filter((w) => w.providerId === SIGNIN_ID && w.idp)
      .map((w) => w.idp!);
    if (!names || names.length === 0) {
      // An older deployment does not say which providers: the general words.
      if (rows === 0)
        shared.push({
          key: SIGNIN_ID,
          id: SIGNIN_ID,
          name: labels.withSignin,
          label: add(labels.withSignin),
        });
    } else if (connected.length >= rows) {
      for (const name of names) {
        if (connected.some((idp) => same(idp, name))) continue;
        shared.push({
          key: `${SIGNIN_ID}:${name.trim().toLowerCase()}`,
          id: SIGNIN_ID,
          name: name.trim(),
          label: add(name.trim()),
          hint: name.trim(),
        });
      }
    }
  }
  return [
    ...(methods.orangecat ? single("orangecat") : []),
    ...shared,
    ...(methods.github ? single("github") : []),
  ];
}
