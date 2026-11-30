# Changelog

This retrospective record was added on 2026-10-27 from the immutable sources
linked below. Git commit dates are source dates, not inferred npm publication
dates. A GitHub release does not itself establish npm publication.
Application adoption and deployment evidence are tracked separately.

## 0.5.0 — 2026-11-30

- `@bitbaum/paykit/plans`: what a product offers before it can take money. Owner, 2026-11-30: "we can put the real prices there, what we will charge, but we can say wait list". `Tier` (`price`, `period`, `access`: `open`, `waitlist`, `checkout` or `contact`), `formatMoney(money, locale)` (smallest unit in, "CHF 12" or "21,000 sats" out), `readWaitlistEntry` (a request can only join a list the product keeps; one person is one row), `WaitlistStore` and `joinWaitlist`, which is the whole of a product's waitlist route. A tier goes on sale by changing `waitlist` to `checkout`. The screen is `@bitbaum/sitekit/react`'s `PlanTable`. No new dependency.

## 0.4.0 — 2026-11-26

- `@bitbaum/paykit/stripe`: a second provider, cards, TWINT and wallets through a Stripe account. One-time hosted Checkout Sessions, the session read back for `status`, and the `Stripe-Signature` webhook check. Which methods are offered is the seller's Stripe Dashboard. No Stripe SDK and no new dependency.

## 0.3.1 — 2026-11-21

- Published from GitLab to complete its trusted publishing (no npm login needed for releases from now on). No code change.

## 0.3.0

- OrangeCat provider: with `apiKey` a payment is started and read through the keyed v1 API. A key owned by the payee is refused by OrangeCat; the provider then falls back to the account-less call so the customer still gets an invoice.

## 0.2.1

- `payee().payable` is `true` or `null`, never `false`: an entity with no address on its public record can still be paid through its owner's connected wallet.

## 0.2.0

- `@bitbaum/paykit/checkout`: a provider-neutral `PaymentProvider` (create a checkout for a plan, read its status, authenticate the provider's settlement call), time-boxed entitlement helpers and `applySettlement`, idempotent on the payment's id.
- `@bitbaum/paykit/orangecat`: the first provider, Bitcoin through an OrangeCat account, with its webhook signature check.

## 0.1.1

- [Tagged source `v0.1.1`](https://github.com/bitbaum/paykit/tree/d3038e303e6fe9e97a171131c7001637d104fd77)
- [Source commit](https://github.com/bitbaum/paykit/commit/d3038e303e6fe9e97a171131c7001637d104fd77), dated 2026-10-26.
- [GitHub release](https://github.com/bitbaum/paykit/releases/tag/v0.1.1), published 2026-10-26.

### Recorded release notes

#### What's Changed
* ci(publish): tag-driven npm Trusted Publishing by @catomean in https://github.com/bitbaum/paykit/pull/1
* Handle malformed payment URI escapes safely by @catomean in https://github.com/bitbaum/paykit/pull/3
* build: ship verified Git releases without install scripts by @catomean in https://github.com/bitbaum/paykit/pull/4

#### New Contributors
* @catomean made their first contribution in https://github.com/bitbaum/paykit/pull/1

**Full Changelog**: https://github.com/bitbaum/paykit/commits/v0.1.1
