# Changelog

This retrospective record was added on 2026-10-27 from the immutable sources
linked below. Git commit dates are source dates, not inferred npm publication
dates. A GitHub release does not itself establish npm publication.
Application adoption and deployment evidence are tracked separately.

## 0.7.1 — 2026-12-28

- The package names the repository it lives in: `repository`, `homepage` and `bugs` in `package.json` lead to bitbaum/kits and this folder, where they named the repository it was moved from. This version is published from GitHub, signed with where it was built (provenance). No code change.

## 0.7.0 — 2026-12-03

- `@bitbaum/paykit/credits`: prepaid credit, pay as you go. Owner, 2026-12-03: paykit "very powerful", with OpenRouter's way of charging beside the subscriptions. An append-only `CreditLedger` (entries `top_up`, `charge`, `refund`, `expire`, `adjust`, `hold`, `release`, each with an idempotency key) and `memoryLedger` for tests; pure `balanceOf`, `summarize`, `lotsOf` (FIFO lots, debt), `checkCharge` (402 below the app's floor, so a negative balance refuses even a free use, or over a spending key's limit with a daily, weekly or monthly UTC window), `keySpend`, `limitWindow`, `refundEligibility` (window, fee kept, rails that never refund), `expiryDue`, `activityOf`; `creditBook` (charge, hold then settle or release, top up, adjust, record a refund from the provider's cumulative total, expire, activity) deciding inside the store's transaction; `topUpQuote` and `feeFor` (percent read to a basis point, `min`, `max`, `fixed`, per rail, added or included, integer rounding); `parseAmount` and `minorDigits`; `autoTopUpDue` (threshold, in-flight wait, exponential backoff, a cap on failures in a row) and `recordAutoTopUp`; `CreditEvent`, `applyCreditEvent`, and `providerTopUp` / `topUpFromSettlement` for a top-up through any `PaymentProvider` (OrangeCat: priced in sats, never refundable). No amount is built in.
- `@bitbaum/paykit/stripe`: `stripeCredits`. A top-up Checkout Session (`mode=payment`, credit and fee as two lines, the quote as metadata on the session and its PaymentIntent; `setup_future_usage=off_session` and `customer_creation=always` when the person turns on automatic top-up), `chargeSaved` (off-session confirmed PaymentIntent with an `Idempotency-Key`; a decline is a result with Stripe's code), `refundTopUp`, and a signed webhook reduced to `top_up_paid`, `top_up_failed` and `top_up_refunded` (`STRIPE_CREDIT_EVENTS`). `stripeProvider` now ignores a top-up's checkout, so one endpoint carries passes, subscriptions and credit. `stripeHttp` takes an `idempotencyKey`; `StripeError` gains `detail` (Stripe's error object).
- `@bitbaum/paykit/react`: `CreditBalance`, `TopUp`, `AutoTopUp`, `CreditActivity`, styled in `styles.css` through the same `--pk-*` variables. `PickerTier` gains optional `rates` and `ratesLabel` for a pay-as-you-go tier; existing tiers are unchanged.

## 0.6.0 — 2026-12-03

- `@bitbaum/paykit/stripe`: `stripeBilling`, renewing subscriptions through a Stripe account, beside the one-time pass. Owner, 2026-12-03: a monthly subscription that renews until cancelled, a yearly one at a discount, and a discount on the first months. A hosted Checkout Session in `mode=subscription` with an inline recurring price (`month` or `year`); an intro price as a `duration=repeating` coupon created once under a deterministic id; a Billing Portal session to manage or cancel; `cancelSubscription` to stop one now (for the app's own reasons, such as a deleted account); the subscription read back; and a signed webhook reduced to five events (`checkout_completed`, `invoice_paid`, `payment_failed`, `subscription_updated`, `subscription_ended`), reading both the current and the pre-2025-03-31 API shape. No payment method is named: Stripe documents TWINT as supporting recurring payments. `StripeError` gains `code`. The one-time provider now ignores a subscription's checkout, so one endpoint carries both.
- `@bitbaum/paykit/checkout`: `SubscriptionPlan`, `SubscriptionEvent`, `SubscriptionRecord`, and the pure `applySubscriptionEvent` (paid period only moves later, and only a paid invoice or a subscription in good standing moves it: a `past_due` subscription already names a period nobody paid for; older events cannot undo newer ones), `subscriptionAccessUntil` and `subscriptionStanding` (renews / ends / payment failed / ended).
- `@bitbaum/paykit/plans`: `subscriptionPricing`, the year per month and the saving in whole percent (rounded down), computed from the prices.
- `@bitbaum/paykit/react` and `@bitbaum/paykit/styles.css`: `PlanPicker` (tier switch, benefits, period cards with intro and saving, one button, fine print; tiers without periods for free, your own key and contact) and `PlanReview` (summary, expandable notes, account, required terms gating the button, opt-ins, overlap warning with manage instead). Styled through `--pk-*` variables falling back to `--sk-*` and the system's light and dark colours. `react` is an optional peer dependency. No new runtime dependency.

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
