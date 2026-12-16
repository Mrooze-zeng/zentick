function getMarketOffsetHours(market, date) {
    if (market === 'CN' || market === 'HK')
        return 8;
    // Approximate US Eastern Time DST (Mar-Oct UTC-4, Nov-Feb UTC-5)
    const m = date.getUTCMonth() + 1;
    return m >= 3 && m <= 10 ? -4 : -5;
}
function toMarketLocalParts(unixSec, market) {
    const date = new Date(unixSec * 1000);
    const offset = getMarketOffsetHours(market, date);
    const local = new Date((unixSec + offset * 3600) * 1000);
    return {
        year: local.getUTCFullYear(),
        month: local.getUTCMonth(),
        day: local.getUTCDate(),
        weekday: local.getUTCDay(), // 0 Sun .. 6 Sat
        minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
        offset,
    };
}
/**
 * Checks whether a Unix timestamp (seconds) falls within the market's regular trading session.
 */
export function isValidTradingMinute(unixSec, market) {
    const { weekday, minutes } = toMarketLocalParts(unixSec, market);
    if (weekday === 0 || weekday === 6)
        return false;
    if (market === 'CN') {
        // 09:30 - 11:30 (570..690) and 13:00 - 15:00 (780..900)
        return (minutes >= 570 && minutes <= 690) || (minutes >= 780 && minutes <= 900);
    }
    if (market === 'HK') {
        // 09:30 - 12:00 (570..720) and 13:00 - 16:00 (780..960)
        return (minutes >= 570 && minutes <= 720) || (minutes >= 780 && minutes <= 960);
    }
    // US regular session: 09:30 - 16:00 ET (570..960)
    return minutes >= 570 && minutes <= 960;
}
/**
 * Returns valid trading-session minute timestamps (Unix seconds) for the current or most recent session.
 * If the market is currently mid-session, stops at the current minute so the intraday curve
 * naturally fills left-to-right across the day.
 */
export function getValidIntradayTimestamps(market, nowMs = Date.now()) {
    const nowSec = Math.floor(nowMs / 1000);
    const nowParts = toMarketLocalParts(nowSec, market);
    // Determine the target trading date (in market local calendar)
    let baseLocalMidnightUtcMs = Date.UTC(nowParts.year, nowParts.month, nowParts.day);
    let cutoffMinute = 9999; // full day by default
    const isWeekend = nowParts.weekday === 0 || nowParts.weekday === 6;
    const sessionStartMin = 570; // 09:30
    const sessionEndMin = market === 'CN' ? 900 : 960; // 15:00 or 16:00
    if (isWeekend) {
        // Roll back to Friday
        const backDays = nowParts.weekday === 0 ? 2 : 1;
        baseLocalMidnightUtcMs -= backDays * 86400_000;
    }
    else if (nowParts.minutes < sessionStartMin) {
        // Before market open: show previous trading day's full session
        const backDays = nowParts.weekday === 1 ? 3 : 1;
        baseLocalMidnightUtcMs -= backDays * 86400_000;
    }
    else if (nowParts.minutes <= sessionEndMin) {
        // Currently in-session (or lunch break): show from 09:30 up to current minute
        cutoffMinute = nowParts.minutes;
    }
    const ranges = market === 'CN'
        ? [
            [570, 690],
            [780, 900],
        ]
        : market === 'HK'
            ? [
                [570, 720],
                [780, 960],
            ]
            : [[570, 960]];
    const offsetSec = nowParts.offset * 3600;
    const midnightSec = Math.floor(baseLocalMidnightUtcMs / 1000);
    const timestamps = [];
    for (const [startM, endM] of ranges) {
        for (let m = startM; m <= endM; m++) {
            if (m > cutoffMinute)
                break;
            timestamps.push(midnightSec + m * 60 - offsetSec);
        }
    }
    // Ensure at least 2 points right at market open
    if (timestamps.length < 2) {
        const startM = ranges[0][0];
        return [
            midnightSec + startM * 60 - offsetSec,
            midnightSec + (startM + 1) * 60 - offsetSec,
        ];
    }
    return timestamps;
}
