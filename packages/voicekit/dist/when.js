import { WORDS } from "./when-words.js";
import { addDays, compareDays, isoDay, isoTime, today, validDay, weekday, } from "./zone.js";
export const DEFAULT_ZONE = "Europe/Zurich";
const PART_HOUR = {
    morning: 8,
    noon: 12,
    afternoon: 15,
    evening: 18,
    night: 22,
};
/** Whole words, including accented and Cyrillic ones (\b only knows ASCII). */
function words(source) {
    return new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})(?![\\p{L}\\p{N}])`, "giu");
}
function overlaps(a, list) {
    return list.some((b) => a.start < b.end && b.start < a.end);
}
/** The latest date that is not in the future, for a day said without a year. */
function mostRecent(now, m, d) {
    for (const y of [now.y, now.y - 1]) {
        const day = validDay(y, m, d);
        if (day && compareDays(day, now) <= 0)
            return day;
    }
    return null;
}
function explicitDates(text, lang, now) {
    const hits = [];
    const add = (m, day) => {
        const hit = { start: m.index, end: m.index + m[0].length, day, confidence: 0.9 };
        if (day && !overlaps(hit, hits))
            hits.push(hit);
    };
    for (const m of text.matchAll(words("(\\d{1,2})[./](\\d{1,2})[./](\\d{4})"))) {
        add(m, validDay(Number(m[3]), Number(m[2]), Number(m[1])));
    }
    for (const m of text.matchAll(words("(\\d{4})-(\\d{2})-(\\d{2})"))) {
        add(m, validDay(Number(m[1]), Number(m[2]), Number(m[3])));
    }
    const months = WORDS[lang].months;
    const month = `(?<month>${months.join("|")})`;
    const year = "(?:(?:,| de| del)?\\s+(?<year>(?:19|20)\\d{2}))?";
    const ordinal = "(?:st|nd|rd|th|er|º|°|\\.|-?го)?";
    const patterns = [`(?<d>\\d{1,2})${ordinal}\\s*(?:of\\s+|de\\s+)?${month}${year}`];
    if (lang === "en")
        patterns.push(`${month}\\s+(?<d>\\d{1,2})${ordinal}${year}`);
    for (const pattern of patterns) {
        for (const m of text.matchAll(words(pattern))) {
            const g = m.groups;
            const index = months.findIndex((alt) => new RegExp(`^(?:${alt})$`, "iu").test(g.month));
            const d = Number(g.d);
            add(m, g.year ? validDay(Number(g.year), index + 1, d) : mostRecent(now, index + 1, d));
        }
    }
    return hits;
}
function relativeDates(text, w, now, taken) {
    const hits = [];
    for (const rel of w.relative) {
        for (const m of text.matchAll(words(rel.re))) {
            const hit = {
                start: m.index,
                end: m.index + m[0].length,
                day: addDays(now, rel.days),
                part: rel.part,
                confidence: 0.85,
            };
            if (!overlaps(hit, [...taken, ...hits]))
                hits.push(hit);
        }
    }
    return hits;
}
function weekdayDates(text, w, now, taken) {
    const hits = [];
    for (const [index, name] of w.weekdays.entries()) {
        for (const m of text.matchAll(words(name))) {
            const start = m.index;
            const end = start + m[0].length;
            const around = text.slice(Math.max(0, start - 20), end + 20);
            const ahead = words(w.future).test(around);
            const back = (weekday(now) - index + 7) % 7 || 7;
            const hit = { start, end, day: ahead ? null : addDays(now, -back), confidence: 0.6 };
            if (!overlaps(hit, taken))
                hits.push(hit);
        }
    }
    return hits;
}
/** The part of day said right after, or right before, a date. */
function partNear(text, w, date) {
    const windows = [
        [date.end, date.end + 25],
        [Math.max(0, date.start - 20), date.start],
    ];
    for (const [from, to] of windows) {
        const slice = text.slice(from, to);
        for (const p of w.parts) {
            const m = words(p.re).exec(slice);
            if (m)
                return { start: from + m.index, end: from + m.index + m[0].length, part: p.part };
        }
    }
    return null;
}
function to24(hour, part) {
    if (part === "afternoon" || part === "evening")
        return hour < 12 ? hour + 12 : hour;
    if (part === "night") {
        if (hour === 12)
            return 0;
        return hour >= 6 && hour < 12 ? hour + 12 : hour;
    }
    return hour;
}
function times(text, w, part, taken) {
    const hits = [];
    const patterns = [...w.times, "(?<h>\\d{1,2})[:h](?<min>\\d{2})"];
    for (const pattern of patterns) {
        for (const m of text.matchAll(words(pattern))) {
            const g = m.groups;
            const said = Number(g.h);
            const minute = Number(g.min ?? g.min2 ?? 0);
            const span = { start: m.index, end: m.index + m[0].length };
            if (said > 23 || minute > 59 || overlaps(span, [...taken, ...hits]))
                continue;
            let hour = to24(said, part);
            if (g.ampm) {
                hour = (said % 12) + (g.ampm.toLowerCase().startsWith("p") ? 12 : 0);
            }
            else if (!w.clock24 && !part && said >= 1 && said <= 12 && !g.h.startsWith("0")) {
                hour = null;
            }
            hits.push({ ...span, hour, minute });
        }
    }
    return hits;
}
export function matchWhen(input, lang, now, zone = DEFAULT_ZONE) {
    const text = input.normalize("NFC");
    const w = WORDS[lang];
    const day0 = today(now, zone);
    const explicit = explicitDates(text, lang, day0);
    const relative = relativeDates(text, w, day0, explicit);
    // A weekday beside a full date ("Montag, 3. Dezember") adds nothing.
    const named = explicit.length ? [] : weekdayDates(text, w, day0, relative);
    const dates = [...explicit, ...relative, ...named].sort((a, b) => a.start - b.start);
    const first = dates[0];
    const part = first ? partNear(text, w, first) : null;
    const partName = first?.part ?? part?.part;
    const clock = times(text, w, partName, dates);
    const said = (from, to) => text.slice(from, to).trim();
    // Two different days ("yesterday ... today I report it"): which one is meant
    // is not something a rule can know.
    const days = new Set(dates.map((d) => (d.day ? isoDay(d.day) : "?")));
    if (first && days.size > 1) {
        return { value: { text: said(first.start, first.end) }, confidence: 0.4 };
    }
    const time = clock.length === 1 ? clock[0] : null;
    const spans = [first, part, time].filter((s) => !!s);
    if (!spans.length)
        return null;
    const anchor = spans[0];
    const near = spans.filter((s) => s.start - anchor.end <= 40 && anchor.start - s.end <= 40);
    const phrase = said(Math.min(...near.map((s) => s.start)), Math.max(...near.map((s) => s.end)));
    if (!first) {
        return { value: { text: phrase, precision: "time" }, confidence: 0.5 };
    }
    if (!first.day)
        return { value: { text: phrase }, confidence: 0.4 };
    const day = first.day;
    const dayOnly = {
        value: { text: phrase, iso: isoDay(day), precision: "day" },
        confidence: first.confidence,
    };
    const timed = (hour, minute, precision) => {
        const iso = isoTime(day, hour, minute, zone);
        return iso
            ? { value: { text: phrase, iso, precision }, confidence: first.confidence }
            : dayOnly;
    };
    if (time && time.hour !== null)
        return timed(time.hour, time.minute, "time");
    if (!clock.length && partName)
        return timed(PART_HOUR[partName], 0, "part-of-day");
    return dayOnly;
}
/** Rules only, no network. */
export function extractWhenByRules(text, lang, now, zone = DEFAULT_ZONE) {
    return matchWhen(text, lang, now, zone)?.value ?? null;
}
//# sourceMappingURL=when.js.map