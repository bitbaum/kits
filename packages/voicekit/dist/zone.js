/** Calendar and time-zone arithmetic with Intl only. */
const formatters = new Map();
function formatter(zone) {
    let f = formatters.get(zone);
    if (!f) {
        f = new Intl.DateTimeFormat("en-US", {
            timeZone: zone,
            hourCycle: "h23",
            year: "numeric",
            month: "numeric",
            day: "numeric",
            hour: "numeric",
            minute: "numeric",
            second: "numeric",
        });
        formatters.set(zone, f);
    }
    return f;
}
/** The wall clock in `zone` at an instant, as if it were UTC milliseconds. */
function wallMs(instant, zone) {
    const parts = {};
    for (const p of formatter(zone).formatToParts(new Date(instant))) {
        if (p.type !== "literal")
            parts[p.type] = Number(p.value);
    }
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second);
}
export function today(now, zone) {
    return fromUtc(wallMs(now.getTime(), zone));
}
function fromUtc(ms) {
    const date = new Date(ms);
    return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
}
export function addDays(day, n) {
    return fromUtc(Date.UTC(day.y, day.m - 1, day.d + n));
}
/** 0 = Sunday. */
export function weekday(day) {
    return new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay();
}
export function validDay(y, m, d) {
    const back = fromUtc(Date.UTC(y, m - 1, d));
    return back.y === y && back.m === m && back.d === d ? back : null;
}
export function compareDays(a, b) {
    return Date.UTC(a.y, a.m - 1, a.d) - Date.UTC(b.y, b.m - 1, b.d);
}
const pad = (n) => String(n).padStart(2, "0");
export function isoDay(day) {
    return `${day.y}-${pad(day.m)}-${pad(day.d)}`;
}
/**
 * The timestamp of a wall time in `zone`, or null when that wall time does not
 * exist (spring forward) or happens twice (autumn back).
 */
export function isoTime(day, hour, minute, zone) {
    const wall = Date.UTC(day.y, day.m - 1, day.d, hour, minute);
    const offsets = new Set([wall - 86_400_000, wall + 86_400_000].map((t) => wallMs(t, zone) - t));
    const matches = [...offsets].filter((offset) => wallMs(wall - offset, zone) === wall);
    if (matches.length !== 1)
        return null;
    const minutes = matches[0] / 60_000;
    const sign = minutes < 0 ? "-" : "+";
    const abs = Math.abs(minutes);
    return `${isoDay(day)}T${pad(hour)}:${pad(minute)}:00${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}
//# sourceMappingURL=zone.js.map