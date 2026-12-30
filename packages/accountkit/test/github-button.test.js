import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { signInMethods } from "../dist/auth/methods.js";
import { AccountPanel, SignInForm, SignUpForm } from "../dist/auth/react.js";
import { authLabelsFor } from "../dist/auth/translations.js";

const GITHUB = { GITHUB_CLIENT_ID: "app", GITHUB_CLIENT_SECRET: "secret" };
const client = { signIn: {}, signUp: {} };

test("a product's own GitHub app shows only when the product asked for it", () => {
  assert.equal(
    signInMethods(GITHUB, false).github,
    false,
    "the two variables alone offer nothing",
  );
  assert.equal(
    signInMethods(GITHUB, false, { githubSignIn: true }).github,
    true,
  );
  assert.equal(
    signInMethods({}, false, { githubSignIn: true }).github,
    false,
    "both variables, or nothing",
  );
});

test("the screens draw it beside OrangeCat, in the page's language", () => {
  const methods = signInMethods(
    {
      ...GITHUB,
      ORANGECAT_OAUTH_CLIENT_ID: "a",
      ORANGECAT_OAUTH_CLIENT_SECRET: "b",
    },
    false,
    { githubSignIn: true },
  );
  const words = (html) => html.replace(/<[^<>]*>/g, "\n");
  const de = authLabelsFor("de");
  const signIn = words(
    renderToStaticMarkup(
      createElement(SignInForm, {
        client,
        methods,
        labels: de,
        next: "/",
        signInPath: "/de/sign-in",
        signUpLink: null,
      }),
    ),
  );
  assert.ok(
    signIn.indexOf("Weiter mit OrangeCat") <
      signIn.indexOf("Weiter mit GitHub"),
  );
  const signUp = words(
    renderToStaticMarkup(
      createElement(SignUpForm, {
        client,
        methods,
        next: "/",
        signUpPath: "/sign-up",
        signInLink: null,
      }),
    ),
  );
  assert.match(signUp, /Continue with GitHub/);
  const without = renderToStaticMarkup(
    createElement(SignInForm, {
      client,
      methods: signInMethods(GITHUB, false),
      next: "/",
      signInPath: "/sign-in",
      signUpLink: null,
    }),
  );
  assert.doesNotMatch(
    without,
    /Continue with GitHub/,
    "no GitHub button without githubSignIn",
  );
});

test("GitHub is offered once: the shared button names the other providers", async () => {
  const { signinButtonLabel, signinProvidersBeside } =
    await import("../dist/auth/labels.js");
  const en = authLabelsFor("en");
  assert.deepEqual(
    signinProvidersBeside(["Google", "GitHub"], { github: true }),
    ["Google"],
  );
  assert.deepEqual(
    signinProvidersBeside(["Google", "GitHub"], { github: false }),
    ["Google", "GitHub"],
    "without the product's own GitHub button the shared one still names it",
  );
  assert.deepEqual(
    signinProvidersBeside(["GitHub"], { github: true }),
    ["GitHub"],
    "a button has to say where it leads",
  );
  assert.equal(signinProvidersBeside(undefined, { github: true }), undefined);

  // On the screen: one button says GitHub, not two.
  const methods = {
    ...signInMethods(
      {
        ...GITHUB,
        ORANGECAT_OAUTH_CLIENT_ID: "a",
        ORANGECAT_OAUTH_CLIENT_SECRET: "b",
      },
      false,
      { githubSignIn: true },
    ),
    signin: true,
    signinProviders: ["Google", "GitHub"],
  };
  const html = renderToStaticMarkup(
    createElement(SignInForm, {
      client,
      methods,
      labels: en,
      next: "/",
      signInPath: "/sign-in",
      signUpLink: null,
    }),
  );
  const text = html.replace(/<[^<>]*>/g, "\n").replace(/&nbsp;|\u00a0/g, " ");
  assert.equal((text.match(/GitHub/g) ?? []).length, 1, text);
  assert.ok(
    text.includes(signinButtonLabel(en, ["Google"]).replace(/\u00a0/g, " ")),
  );
});

test("the shared sign-in is one button for each provider, and each says where it goes", async () => {
  const { signinButtons } = await import("../dist/auth/index.js");
  const { DEFAULT_AUTH_LABELS, authLabelsFor } =
    await import("../dist/auth/index.js");
  const buttons = signinButtons(DEFAULT_AUTH_LABELS, ["Google", "GitHub"]);
  assert.deepEqual(
    buttons.map((b) => [b.label, b.hint]),
    [
      ["Continue with Google", "Google"],
      ["Continue with GitHub", "GitHub"],
    ],
  );
  assert.equal(new Set(buttons.map((b) => b.key)).size, 2);
  assert.match(
    signinButtons(authLabelsFor("de"), ["Google"])[0].label,
    /Google$/,
  );
  // An older deployment that does not publish its providers keeps one button.
  const one = signinButtons(DEFAULT_AUTH_LABELS, undefined);
  assert.equal(one.length, 1);
  assert.equal(one[0].hint, undefined);
});

test("the sign-in form draws those buttons, never one that names two providers", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { SignInForm } = await import("../dist/auth/react.js");
  const html = renderToStaticMarkup(
    createElement(SignInForm, {
      client: {},
      methods: {
        password: false,
        passkey: false,
        magicLink: false,
        lightning: false,
        orangecat: false,
        github: false,
        signin: true,
        signinProviders: ["Google", "GitHub"],
      },
      next: "/",
      signInPath: "/sign-in",
      signUpLink: null,
    }),
  );
  const text = html.replace(/<[^<>]*>/g, "\n").replace(/&nbsp;|\u00a0/g, " ");
  assert.match(text, /Continue with Google\n/);
  assert.match(text, /Continue with GitHub\n/);
  assert.doesNotMatch(text, /Google or GitHub/);
});

test("a product can omit a provider from broker buttons and unavailable placeholders", async () => {
  const { unconnectedProviders } = await import("../dist/auth/providers.js");
  const methods = signInMethods(
    {
      SIGNIN_ISSUER: "https://signin.example",
      SIGNIN_CLIENT_ID: "a",
      SIGNIN_CLIENT_SECRET: "b",
      ...GITHUB,
    },
    true,
    {
      signinProviders: ["Google", "GitHub"],
      githubSignIn: true,
      hiddenProviders: ["GITHUB"],
    },
  );
  assert.deepEqual(methods.signinProviders, ["Google"]);
  assert.equal(methods.signin, true);
  assert.equal(methods.github, false);
  assert.equal(
    unconnectedProviders(methods).some((p) => p.id === "github"),
    false,
  );
  for (const Form of [SignInForm, SignUpForm]) {
    const html = renderToStaticMarkup(
      createElement(Form, {
        client,
        methods,
        next: "/",
        signInPath: "/sign-in",
        signUpPath: "/sign-up",
        signUpLink: null,
        signInLink: null,
      }),
    );
    assert.match(html, /Google/);
    assert.doesNotMatch(html, /GitHub/i);
  }
  const account = renderToStaticMarkup(
    createElement(AccountPanel, {
      client,
      methods,
      user: {
        name: "",
        email: "a@example.test",
        emailVerified: true,
        role: "customer",
        twoFactorEnabled: false,
      },
      linked: [],
      accountPath: "/account",
      homePath: "/",
    }),
  );
  assert.match(account, /Google/);
  assert.doesNotMatch(account, /GitHub/i);
  const onlyHidden = signInMethods(
    {
      SIGNIN_ISSUER: "https://signin.example",
      SIGNIN_CLIENT_ID: "a",
      SIGNIN_CLIENT_SECRET: "b",
    },
    true,
    { signinProviders: ["GitHub"], hiddenProviders: ["github"] },
  );
  assert.equal(onlyHidden.signin, false);
  assert.deepEqual(onlyHidden.signinProviders, []);
});
