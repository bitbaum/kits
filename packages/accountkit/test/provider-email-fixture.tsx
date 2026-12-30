import React from "react";
import { createRoot } from "react-dom/client";
import { AccountPanel } from "../src/auth/react.js";

const calls: { method: string; input: unknown }[] = [];
let failChange = false;
const client = {
  changeEmail: async (input: unknown) => {
    calls.push({ method: "changeEmail", input });
    if (failChange) throw new Error("synthetic connection failure");
    return {};
  },
  requestPasswordReset: async (input: unknown) => {
    calls.push({ method: "requestPasswordReset", input });
    return {};
  },
  passkey: { listUserPasskeys: async () => ({ data: [] }) },
};
const root = createRoot(document.getElementById("root")!);
function draw(email: string | null) {
  root.render(
    <AccountPanel
      client={client as never}
      methods={{
        password: true,
        passwordReset: true,
        emailChange: true,
        passkey: false,
        twoFactor: false,
        magicLink: true,
        verifyEmail: false,
        signin: false,
        orangecat: true,
      }}
      user={{
        name: "",
        email,
        emailVerified: false,
        role: "customer",
        twoFactorEnabled: false,
      }}
      linked={["orangecat"]}
      accountPath="/ru/account"
      signInPath="/ru/sign-in"
      homePath="/ru"
    />,
  );
}
Object.assign(window, {
  testCalls: calls,
  showVerifiedAddress: () => draw("learner@example.test"),
  failNextChange: () => {
    failChange = true;
  },
});
draw(null);
