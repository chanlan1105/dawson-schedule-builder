import {
    GRID_DEFAULT_END_HHMM,
    GRID_MAX_END_HHMM,
    GRID_START_HHMM,
    GRID_STEP_MINUTES,
    WEEKDAY_CODES,
    WEEKDAY_SHORT_LABELS
} from "$lib/constants/config";
import type { DayCode, RegularTimeslot } from "$lib/types/timetable";

/* --- Types -------------------------------------------------------------------------- */

/**
 * Weekday codes rendered as columns on the Monday–Friday calendar grid.
 */
export type WeekdayCode = Extract<DayCode, "M" | "T" | "W" | "R" | "F">;

/* --- Constants ---------------------------------------------------------------------- */

const WEEKDAY_SET = new Set<string>(WEEKDAY_CODES);

/** Earliest calendar row time in minutes since midnight (8:00 = 480). */
export const GRID_START_MINUTES = hhmmToMinutes(GRID_START_HHMM);

/** Default latest calendar row time in minutes since midnight (18:00 = 1080). */
export const GRID_DEFAULT_END_MINUTES = hhmmToMinutes(GRID_DEFAULT_END_HHMM);

/** Hard maximum calendar row time in minutes since midnight (22:00 = 1320). */
export const GRID_MAX_END_MINUTES = hhmmToMinutes(GRID_MAX_END_HHMM);

/* --- HHMM Conversion ---------------------------------------------------------------- */

/**
 * Converts a 24-hour HHMM value (e.g. `"800"`, `"1430"`, `1800`) into minutes since midnight.
 *
 * @param hhmm - Time string or number without colons.
 * @returns Minutes since midnight, or `NaN` if the input cannot be parsed.
 */
export function hhmmToMinutes(hhmm: string | number): number {
    const raw = String(hhmm).trim();
    if (!/^\d{3,4}$/.test(raw)) {
        return Number.NaN;
    }

    const numeric = Number(raw);
    const hours = Math.floor(numeric / 100);
    const minutes = numeric % 100;

    if (hours > 24 || minutes >= 60) {
        return Number.NaN;
    }

    return hours * 60 + minutes;
}

/**
 * Converts minutes since midnight back into an unpadded 24-hour HHMM string (e.g. `480` -> `"800"`).
 *
 * @param minutes - Minutes since midnight.
 * @returns HHMM string without colons.
 */
export function minutesToHhmm(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}${String(mins).padStart(2, "0")}`;
}

/**
 * Formats minutes since midnight into a human-readable `H:MM` label (e.g. `480` -> `"8:00"`).
 *
 * @param minutes - Minutes since midnight.
 * @returns Formatted `H:MM` string.
 */
export function formatMinutesLabel(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}:${String(mins).padStart(2, "0")}`;
}

/**
 * Formats a 24-hour HHMM value into a human-readable `H:MM` label.
 *
 * @param hhmm - Time string or number without colons.
 * @returns Formatted `H:MM` string, or the raw string if unparseable.
 */
export function formatHhmmLabel(hhmm: string | number): string {
    const minutes = hhmmToMinutes(hhmm);
    return Number.isNaN(minutes) ? String(hhmm) : formatMinutesLabel(minutes);
}

/* --- Day Helpers -------------------------------------------------------------------- */

/**
 * Type guard checking whether a day code is one of the Monday–Friday grid columns.
 *
 * @param day - Day code string or `null`/`undefined`.
 * @returns `true` if `day` is `"M"`, `"T"`, `"W"`, `"R"`, or `"F"`.
 */
export function isWeekdayCode(day: string | null | undefined): day is WeekdayCode {
    return typeof day === "string" && WEEKDAY_SET.has(day);
}

/**
 * Returns the zero-based column index (`0`–`4`) for a Monday–Friday weekday code.
 *
 * @param day - Weekday code.
 * @returns Column index from `0` (Monday) to `4` (Friday).
 */
export function getWeekdayColumnIndex(day: WeekdayCode): number {
    return WEEKDAY_CODES.indexOf(day);
}

/* --- Dynamic Grid Sizing ------------------------------------------------------------ */

/**
 * Computes the effective end time (in minutes since midnight) for the weekly grid.
 * Defaults to `18:00` and extends in 30-minute increments up to `22:00` when any
 * valid weekday slot ends after `18:00`.
 *
 * @param slotGroups - Arrays of regular timeslots from active, previewed, or saved courses.
 * @returns Effective grid end time in minutes since midnight.
 */
export function computeGridEndMinutes(slotGroups: readonly (readonly RegularTimeslot[])[]): number {
    let maxEnd = GRID_DEFAULT_END_MINUTES;

    for (const slots of slotGroups) {
        for (const [day, , endRaw] of slots) {
            if (!isWeekdayCode(day)) {
                continue;
            }

            const end = hhmmToMinutes(endRaw);
            if (!Number.isFinite(end)) {
                continue;
            }

            // Round up to the next half-hour row boundary so bubbles always fit cleanly.
            const snapped = Math.ceil(end / GRID_STEP_MINUTES) * GRID_STEP_MINUTES;
            if (snapped > maxEnd) {
                maxEnd = snapped;
            }
        }
    }

    return Math.min(maxEnd, GRID_MAX_END_MINUTES);
}

/**
 * Generates ordered half-hour timestamps in minutes from `8:00` through `endMinutes` inclusive.
 * The final timestamp acts as the bottom boundary row for the calendar grid.
 *
 * @param endMinutes - Effective grid end time in minutes since midnight.
 * @returns Array of minute timestamps spaced by 30 minutes.
 */
export function generateTimeSlots(endMinutes: number = GRID_DEFAULT_END_MINUTES): number[] {
    const clampedEnd = Math.min(Math.max(endMinutes, GRID_DEFAULT_END_MINUTES), GRID_MAX_END_MINUTES);
    const result: number[] = [];

    for (let current = GRID_START_MINUTES; current <= clampedEnd; current += GRID_STEP_MINUTES) {
        result.push(current);
    }

    return result;
}

/**
 * Computes the 1-based CSS grid start row for a bubble beginning at `startMinutes`.
 *
 * @param startMinutes - Slot start time in minutes since midnight.
 * @returns 1-based CSS `grid-row-start` index.
 */
export function getBubbleStartRow(startMinutes: number): number {
    return Math.floor((startMinutes - GRID_START_MINUTES) / GRID_STEP_MINUTES) + 1;
}

/**
 * Computes the number of 30-minute CSS grid rows spanned by a timeslot.
 *
 * @param startMinutes - Slot start time in minutes since midnight.
 * @param endMinutes - Slot end time in minutes since midnight.
 * @returns Row span (at least `1`).
 */
export function getBubbleRowSpan(startMinutes: number, endMinutes: number): number {
    return Math.max(1, Math.round((endMinutes - startMinutes) / GRID_STEP_MINUTES));
}

/* --- Formatting --------------------------------------------------------------------- */

/**
 * Formats a regular timeslot for display on section option cards.
 *
 * @param slot - Regular timeslot tuple `[day, startHHMM, endHHMM]`.
 * @returns Human-readable schedule line.
 */
export function formatTimeslotLabel(slot: RegularTimeslot): string {
    const [day, start, end] = slot;

    if (isWeekdayCode(day)) {
        return `${WEEKDAY_SHORT_LABELS[day]} ${formatHhmmLabel(start)}-${formatHhmmLabel(end)}`;
    }

    if (day === null && start === end) {
        return "Online / Asynchronous";
    }

    return `Weekend / Other ${formatHhmmLabel(start)}-${formatHhmmLabel(end)}`;
}
