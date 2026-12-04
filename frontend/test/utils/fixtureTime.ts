/**
 * @fileoverview The instant every fixture with a timestamp uses, so dates in fixtures agree.
 */

/** 2026-01-01T00:00:00.000Z as epoch milliseconds, for fixtures whose schema stores numbers. */
export const FIXTURE_TIME = 1767225600000;

/** The same instant as an ISO string, for fixtures whose schema stores strings. */
export const FIXTURE_ISO_TIME = new Date(FIXTURE_TIME).toISOString();
