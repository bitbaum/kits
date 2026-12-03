/** The ids of the tiers somebody can ask to be told about. */
export function waitlistTiers(tiers) {
    return tiers.filter((tier) => tier.access === "waitlist").map((tier) => tier.id);
}
/**
 * A price as a reader of `locale` writes it: "CHF 12.00", "12,00 CHF", "21 000 sats".
 *
 * The amount is in the currency's smallest unit, as everywhere in paykit; how
 * many of those make one unit is the currency's own (`Intl` knows: 2 for CHF,
 * 0 for JPY). A whole amount drops its ".00": "CHF 12" reads as a price, "CHF
 * 12.00" as an invoice. Bitcoin is counted in `SAT` and written in sats.
 */
export function formatMoney(money, locale = "en") {
    const currency = money.currency.toUpperCase();
    if (currency === "SAT" || currency === "SATS")
        return `${new Intl.NumberFormat(locale).format(money.amount)} sats`;
    let digits = 2;
    try {
        digits =
            new Intl.NumberFormat(locale, { style: "currency", currency }).resolvedOptions()
                .maximumFractionDigits ?? 2;
    }
    catch {
        // Not a currency Intl knows: written as a number and its code.
        return `${new Intl.NumberFormat(locale).format(money.amount)} ${currency}`;
    }
    const value = money.amount / 10 ** digits;
    const whole = Number.isInteger(value);
    return new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        minimumFractionDigits: whole ? 0 : digits,
        maximumFractionDigits: whole ? 0 : digits,
    }).format(value);
}
const MAX_EMAIL = 254;
// One @, something before it, a dot in what follows, no spaces. Whether the
// address exists is found out by writing to it, not by a longer pattern.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/**
 * What arrived at the product's waitlist route, read before any of it is
 * stored. The tier must be one the product offers on a waitlist: a request
 * cannot put a name on a list that does not exist. The email is lower-cased
 * and trimmed, so one person is one row.
 */
export function readWaitlistEntry(raw, tiers) {
    if (!raw || typeof raw !== "object")
        return { ok: false, reason: "malformed" };
    const v = raw;
    const email = typeof v.email === "string" ? v.email.trim().toLowerCase() : "";
    if (!email || email.length > MAX_EMAIL || !EMAIL.test(email))
        return { ok: false, reason: "email" };
    const tier = typeof v.tier === "string" ? v.tier : "";
    if (!tiers.includes(tier))
        return { ok: false, reason: "tier" };
    const locale = typeof v.locale === "string" && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(v.locale)
        ? v.locale
        : undefined;
    const source = typeof v.source === "string" && /^[a-z0-9][a-z0-9-]{0,39}$/.test(v.source)
        ? v.source
        : undefined;
    return {
        ok: true,
        entry: { email, tier, ...(locale ? { locale } : {}), ...(source ? { source } : {}) },
    };
}
/**
 * The whole of a product's waitlist route: the body it was sent, the status to
 * answer with and the JSON to send. The route around it is the product's,
 * because the rate limit and the origin check in front of it are.
 *
 * The answer never says whether an address was already on the list unless it
 * is the caller's own request that put it there twice: `already` only tells
 * the person who just typed it that they need not do so again.
 */
export async function joinWaitlist(opts) {
    const read = readWaitlistEntry(opts.body, opts.tiers);
    if (!read.ok)
        return { status: 400, body: { ok: false, reason: read.reason } };
    const at = (opts.now?.() ?? new Date()).toISOString();
    const result = await opts.store.add({ ...read.entry, at });
    return { status: 200, body: { ok: true, ...(result === "already" ? { already: true } : {}) } };
}
export function subscriptionPricing(input) {
    const month = input.month && input.month.amount > 0 ? input.month : null;
    const year = input.year && input.year.amount > 0 ? input.year : null;
    const yearPerMonth = year ? { amount: Math.round(year.amount / 12), currency: year.currency } : null;
    let savePercent = null;
    if (month && year && month.currency.toUpperCase() === year.currency.toUpperCase()) {
        const percent = Math.floor((1 - year.amount / (12 * month.amount)) * 100);
        savePercent = percent > 0 ? percent : null;
    }
    const intro = month &&
        input.intro &&
        Number.isInteger(input.intro.months) &&
        input.intro.months > 0 &&
        input.intro.amount.currency.toUpperCase() === month.currency.toUpperCase() &&
        input.intro.amount.amount >= 0 &&
        input.intro.amount.amount < month.amount
        ? input.intro
        : null;
    return { month, year, yearPerMonth, savePercent, intro };
}
