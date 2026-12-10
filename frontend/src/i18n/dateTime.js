/** Formats an API timestamp without changing its instant or the caller's time zone. */
export function formatDateTime24(value, locale, timeZone) {
    return new Intl.DateTimeFormat(locale, {
        timeZone,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
        numberingSystem: "latn",
    }).format(new Date(value));
}

/** Returns a calendar date for filters and date inputs without a localized date round-trip. */
export function dateKeyInZone(date, timeZone) {
    return new Intl.DateTimeFormat("sv-SE", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(date);
}
