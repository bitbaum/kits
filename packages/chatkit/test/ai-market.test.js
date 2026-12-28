/** The screen of the AI market: what is known is shown, and nothing else. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AiMarket, moneyWords, smallMoney } from "../dist/react/index.js";

const company = (id, label) => ({ id, label, pages: { balance: `https://${id}.example/balance` } });
const offer = (o) => ({
  company: "a",
  kind: "plan",
  reach: "sign-in",
  url: "https://a.example",
  read: "2026-12-28",
  ...o,
});
const draw = (props) =>
  renderToStaticMarkup(createElement(AiMarket, { accounts: [], offers: [], ...props }));

test("a plan with its price, its API money and how to claim it", () => {
  const html = draw({
    accounts: [
      {
        company: company("anthropic", "Anthropic"),
        plan: offer({ id: "u", name: "Claude Ultra", price: { amount: 200, currency: "USD" } }),
        planWord: "max_20x",
        saidBy: "Claude Code",
        hasKey: false,
        credits: { usd: 200, how: "Link an organisation once.", url: "https://claim.example" },
        balance: { state: "not-told" },
      },
    ],
  });
  for (const s of [
    "Claude Ultra",
    "$200 a month",
    "As Claude Code says",
    "$200 of API money",
    "https://claim.example",
    "https://anthropic.example/balance",
  ])
    assert.ok(html.includes(s), s);
  assert.ok(!html.includes("tells the balance to no program"), "no key, no word about its balance");
});

test("a balance that was told, one that was not, and a plan nobody knows", () => {
  const base = { plan: null, saidBy: null, credits: null };
  const html = draw({
    accounts: [
      {
        ...base,
        company: company("d", "D"),
        planWord: null,
        hasKey: true,
        balance: { state: "told", left: [{ amount: 110.5, currency: "CNY" }], freeLeftToday: 48 },
      },
      {
        ...base,
        company: company("e", "E"),
        planWord: null,
        hasKey: true,
        balance: { state: "no-answer" },
      },
      {
        ...base,
        company: company("f", "F"),
        planWord: "team_of_ten",
        saidBy: "F tool",
        hasKey: false,
        balance: { state: "not-told" },
      },
    ],
  });
  for (const s of [
    "110.50 CNY left",
    "48 free requests left today",
    "did not answer just now",
    "team_of_ten",
  ])
    assert.ok(html.includes(s), s);
});

test("a word that means several plans names them all and claims none", () => {
  const html = draw({
    accounts: [
      {
        company: company("o", "O"),
        plan: null,
        planWord: "pro",
        saidBy: "Codex",
        hasKey: false,
        couldBe: [offer({ id: "1", name: "Pro 100" }), offer({ id: "2", name: "Pro 200" })],
        credits: { usd: 100, atLeast: true, how: "Link it.", url: "https://claim.example" },
        balance: { state: "not-told" },
      },
    ],
  });
  assert.ok(
    html.includes("One of: Pro 100, Pro 200") && html.includes("At least $100 of API money"),
  );
});

test("offers keep the order they come in; an unread price is not drawn; the way to get one is on it", () => {
  const offers = [
    offer({ id: "1", name: "First", kind: "free", price: { amount: 0, currency: "USD" } }),
    offer({
      id: "2",
      name: "Second",
      kind: "key",
      reach: "key",
      price: null,
      typical: { from: { model: "s", usd: 0.001 }, to: { model: "l", usd: 0.08 } },
    }),
    offer({ id: "3", name: "Third", reach: "own-tool" }),
  ];
  const html = draw({ offers, onSignIn() {}, onAddKey() {} });
  assert.deepEqual(
    [...html.matchAll(/data-offer="(\d)"/g)].map((m) => m[1]),
    ["1", "2", "3"],
  );
  assert.equal(
    html.match(/<button/g).length,
    2,
    "a sign-in and a key; the third only has its page",
  );
  assert.ok(html.includes("A question costs about 0.1 cent to 8 cents"));
  assert.ok(html.includes("Free") && html.includes("You pay for what you use"));
  assert.ok(!/undefined|NaN/.test(html));
  assert.equal(
    draw({ offers }).match(/<button/g),
    null,
    "without a way to do it there is no button",
  );
});

test("money is written as the company names it", () => {
  assert.deepEqual(
    [moneyWords(200, "USD"), moneyWords(14.99, "USD"), moneyWords(20, "CHF")],
    ["$200", "$14.99", "CHF 20"],
  );
});

test("a small amount is said in cents, and never as nothing", () => {
  assert.deepEqual([0.0001, 0.001, 0.01, 0.048, 1.27].map(smallMoney), [
    "less than 0.1 cent",
    "0.1 cent",
    "1 cent",
    "5 cents",
    "$1.27",
  ]);
});

test("a product in another language says small amounts its own way", () => {
  const offers = [
    offer({
      id: "k",
      name: "K",
      kind: "key",
      price: null,
      typical: { from: { model: "s", usd: 0.001 }, to: { model: "l", usd: 0.08 } },
    }),
  ];
  const labels = {
    question: (a, b) => `Eine Frage kostet ${a} bis ${b}`,
    small: (usd) => `${(usd * 100).toLocaleString("de")} Cent`,
  };
  const html = draw({ offers, labels });
  assert.ok(html.includes("Eine Frage kostet 0,1 Cent bis 8 Cent"));
  assert.ok(!html.includes("cents"));
});
