"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export const DEFAULT_AI_MARKET_LABELS = {
    yours: "What you have",
    none: "Nothing yet. A free model is enough to begin.",
    others: "What else there is",
    othersNote: "In the order of what it costs. No company can buy a better place.",
    free: "Free",
    perMonth: (price) => `${price} a month`,
    asUsed: "You pay for what you use",
    readOn: (day) => `Price read on ${day}`,
    signedIn: "Signed in. The tool does not say on which plan.",
    saidBy: (tool) => `As ${tool} says`,
    withKey: "Your key is here",
    oneOf: (names) => `One of: ${names}`,
    credits: (money) => `${money} of API money comes with it each month.`,
    creditsAtLeast: (money) => `At least ${money} of API money comes with it each month.`,
    claim: "Claim it, or see whether you did",
    left: (money) => `${money} left`,
    spent: (money) => `${money} spent this month`,
    freeLeft: (n) => `${n.toLocaleString("en")} free requests left today`,
    noAnswer: "The company did not answer just now.",
    notTold: "The company tells the balance to no program.",
    pages: { plan: "Plan", limits: "What is left", balance: "Balance", costs: "What it went to" },
    question: (from, to) => from === to ? `A question costs about ${from}` : `A question costs about ${from} to ${to}`,
    small: smallMoney,
    signIn: "Sign in",
    addKey: "Add a key",
    look: "Look at it",
};
/** "$200", "CHF 20", "110.50 CNY": the currency as the company names it. */
export function moneyWords(amount, currency) {
    const n = amount.toFixed(2).replace(/\.00$/, "");
    return currency === "USD" ? `$${n}` : currency === "CHF" ? `CHF ${n}` : `${n} ${currency}`;
}
/** A small amount as people say it: "0.1 cent", "8 cents", "$1.20". */
export function smallMoney(usd) {
    if (usd >= 1)
        return moneyWords(usd, "USD");
    const cents = usd * 100;
    const n = cents >= 1 ? String(Math.round(cents)) : cents.toFixed(1);
    return cents < 0.05 ? "less than 0.1 cent" : `${n} ${n === "1" || cents < 1 ? "cent" : "cents"}`;
}
function Out({ href, children }) {
    return (_jsx("a", { className: "ck-market-link", href: href, target: "_blank", rel: "noreferrer", children: children }));
}
export function AiMarket({ accounts, offers, onSignIn, onAddKey, more, labels }) {
    const l = { ...DEFAULT_AI_MARKET_LABELS, ...labels };
    const price = (o) => o.price === undefined
        ? null
        : o.price === null
            ? l.asUsed
            : o.price.amount === 0
                ? l.free
                : l.perMonth(moneyWords(o.price.amount, o.price.currency));
    const balance = (b) => b.state === "told"
        ? [
            ...b.left.map((x) => l.left(moneyWords(x.amount, x.currency))),
            ...(b.spentThisMonth === undefined ? [] : [l.spent(moneyWords(b.spentThisMonth, "USD"))]),
            ...(b.freeLeftToday === undefined ? [] : [l.freeLeft(b.freeLeftToday)]),
        ]
        : [b.state === "no-answer" ? l.noAnswer : l.notTold];
    return (_jsxs("div", { className: "ck-market", children: [_jsxs("section", { "aria-label": l.yours, children: [_jsx("h2", { children: l.yours }), accounts.length === 0 ? _jsx("p", { className: "ck-market-quiet", children: l.none }) : null, _jsx("ul", { children: accounts.map((a) => (_jsxs("li", { "data-company": a.company.id, children: [_jsxs("p", { className: "ck-market-head", children: [_jsx("b", { children: a.plan?.name ??
                                                (a.couldBe?.length
                                                    ? l.oneOf(a.couldBe.map((o) => o.name).join(", "))
                                                    : (a.planWord ?? a.company.label)) }), a.plan && price(a.plan) ? _jsx("span", { children: price(a.plan) }) : null] }), _jsx("p", { className: "ck-market-quiet", children: [
                                        a.plan || a.planWord ? a.company.label : null,
                                        a.saidBy ? (a.planWord ? l.saidBy(a.saidBy) : l.signedIn) : null,
                                        a.hasKey ? l.withKey : null,
                                    ]
                                        .filter(Boolean)
                                        .join(" · ") }), more?.(a), a.credits ? (_jsxs("p", { children: [(a.credits.atLeast ? l.creditsAtLeast : l.credits)(moneyWords(a.credits.usd, "USD")), " ", a.credits.how, " ", _jsx(Out, { href: a.credits.url, children: l.claim })] })) : null, a.hasKey ? (_jsx("p", { className: a.balance.state === "told" ? undefined : "ck-market-quiet", children: balance(a.balance).join(" · ") })) : null, _jsx("p", { className: "ck-market-pages", children: ["plan", "limits", "balance", "costs"].map((k) => a.company.pages[k] ? (_jsx(Out, { href: a.company.pages[k], children: l.pages[k] }, k)) : null) })] }, a.company.id))) })] }), offers.length ? (_jsxs("section", { "aria-label": l.others, children: [_jsx("h2", { children: l.others }), _jsx("p", { className: "ck-market-quiet", children: l.othersNote }), _jsx("ul", { children: offers.map((o) => {
                            const act = o.kind === "key" && onAddKey
                                ? { says: l.addKey, go: () => onAddKey(o.company) }
                                : o.reach === "sign-in" && onSignIn
                                    ? { says: l.signIn, go: () => onSignIn(o.company) }
                                    : null;
                            return (_jsxs("li", { "data-offer": o.id, children: [_jsxs("p", { className: "ck-market-head", children: [_jsx("b", { children: o.name }), price(o) ? _jsx("span", { children: price(o) }) : null] }), o.typical ? (_jsx("p", { title: `${o.typical.from.model} – ${o.typical.to.model}`, children: l.question(l.small(o.typical.from.usd), l.small(o.typical.to.usd)) })) : null, o.credits ? _jsx("p", { children: l.credits(moneyWords(o.credits, "USD")) }) : null, o.note ? _jsx("p", { className: "ck-market-quiet", children: o.note }) : null, _jsxs("p", { className: "ck-market-pages", children: [act ? (_jsx("button", { type: "button", className: "ck-market-act", onClick: act.go, children: act.says })) : null, _jsx(Out, { href: o.url, children: l.look }), o.price ? _jsx("small", { children: l.readOn(o.read) }) : null] })] }, o.id));
                        }) })] })) : null] }));
}
//# sourceMappingURL=AiMarket.js.map