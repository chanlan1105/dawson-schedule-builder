import type { RegularTimeslot, Timeslot } from "$lib/types/timetable";
import { hhmmToMinutes, isWeekdayCode, type WeekdayCode } from "./time";

/* --- Types -------------------------------------------------------------------------- */

/**
 * Parsed Monday–Friday timeslot represented in minutes since midnight.
 */
export interface WeekdaySlot {
    day: WeekdayCode;
    start: number;
    end: number;
}

/**
 * Constraints evaluated by the `Try Best` section filter.
 */
export interface TryBestOptions {
    preferredStartMinutes: number;
    preferredEndMinutes: number;
    beforeMin: number;
    beforeMax: number;
    afterMin: number;
    afterMax: number;
}

/* --- Slot Extraction ---------------------------------------------------------------- */

/**
 * Checks whether a section's timeslot list contains regular (non-intensive) tuples.
 *
 * @param slot - Timeslot tuple to inspect.
 * @param intensive - Whether the owning section is marked intensive.
 * @returns `true` if `slot` should be treated as a `RegularTimeslot`.
 */
export function isRegularTimeslot(slot: Timeslot, intensive: boolean = false): slot is RegularTimeslot {
    return !intensive && Array.isArray(slot) && slot.length === 3;
}

/**
 * Extracts all valid Monday–Friday timeslots from a section schedule, ignoring intensive
 * and online/unscheduled (`day: null`) entries.
 *
 * @param schedule - Raw timeslot list from a catalog or custom section.
 * @param intensive - Whether the owning section is intensive.
 * @returns Parsed weekday slots in minutes since midnight.
 */
export function extractWeekdaySlots(schedule: readonly Timeslot[], intensive: boolean = false): WeekdaySlot[] {
    if (intensive) {
        return [];
    }

    const slots: WeekdaySlot[] = [];

    for (const rawSlot of schedule) {
        const [day, startRaw, endRaw] = rawSlot;
        if (!isWeekdayCode(day)) {
            continue;
        }

        const start = hhmmToMinutes(startRaw);
        const end = hhmmToMinutes(endRaw);
        if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
            continue;
        }

        slots.push({ day, start, end });
    }

    return slots;
}

/* --- Overlap Detection -------------------------------------------------------------- */

/**
 * Determines whether two half-open minute intervals `[startA, endA)` and `[startB, endB)` overlap.
 *
 * @param startA - Start of the first interval in minutes.
 * @param endA - End of the first interval in minutes.
 * @param startB - Start of the second interval in minutes.
 * @param endB - End of the second interval in minutes.
 * @returns `true` when the intervals share positive duration.
 */
export function intervalsOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
    return startA < endB && startB < endA;
}

/**
 * Checks whether any candidate weekday slot conflicts with any currently scheduled weekday slot.
 *
 * @param candidateSlots - Candidate section's parsed weekday slots.
 * @param existingSlots - Currently scheduled weekday slots.
 * @returns `true` if at least one overlap exists.
 */
export function hasWeekdayConflict(candidateSlots: readonly WeekdaySlot[], existingSlots: readonly WeekdaySlot[]): boolean {
    for (const candidate of candidateSlots) {
        for (const existing of existingSlots) {
            if (candidate.day === existing.day && intervalsOverlap(candidate.start, candidate.end, existing.start, existing.end)) {
                return true;
            }
        }
    }

    return false;
}

/**
 * Checks whether a candidate schedule conflicts with currently scheduled weekday slots.
 * Intensive and online-only (`day: null`) sections never conflict.
 *
 * @param candidateSchedule - Raw timeslot list of the candidate section.
 * @param candidateIntensive - Whether the candidate section is intensive.
 * @param existingSlots - Currently scheduled weekday slots.
 * @returns `true` if a weekday time conflict exists.
 */
export function hasScheduleConflict(
    candidateSchedule: readonly Timeslot[],
    candidateIntensive: boolean | undefined,
    existingSlots: readonly WeekdaySlot[]
): boolean {
    const candidateSlots = extractWeekdaySlots(candidateSchedule, Boolean(candidateIntensive));
    if (candidateSlots.length === 0) {
        return false;
    }

    return hasWeekdayConflict(candidateSlots, existingSlots);
}

/**
 * Checks whether any two weekday slots within the same list overlap each other.
 *
 * @param slots - Parsed weekday slots to check for internal self-overlap.
 * @returns `true` if two distinct entries overlap on the same weekday.
 */
export function hasInternalOverlap(slots: readonly WeekdaySlot[]): boolean {
    for (let i = 0; i < slots.length; i += 1) {
        const a = slots[i];
        for (let j = i + 1; j < slots.length; j += 1) {
            const b = slots[j];
            if (a.day === b.day && intervalsOverlap(a.start, a.end, b.start, b.end)) {
                return true;
            }
        }
    }

    return false;
}

/* --- Try Best Evaluation ------------------------------------------------------------ */

/**
 * Evaluates whether a candidate section's weekday slots satisfy the `Try Best` rules:
 * no conflict with existing slots, within preferred start/end bounds, and within the
 * requested break-before / break-after minute ranges on each day it meets.
 *
 * @param candidateSlots - Candidate section's parsed weekday slots.
 * @param existingSlots - Currently scheduled weekday slots.
 * @param options - Preferred start/end bounds and min/max break gaps in minutes.
 * @returns `true` if the section satisfies every constraint.
 */
export function matchesTryBestConstraints(
    candidateSlots: readonly WeekdaySlot[],
    existingSlots: readonly WeekdaySlot[],
    options: TryBestOptions
): boolean {
    if (candidateSlots.length === 0) {
        return false;
    }

    if (hasWeekdayConflict(candidateSlots, existingSlots)) {
        return false;
    }

    /* --- Group candidate slots by day into daily spans ------------------------------ */

    const dailySpans = new Map<WeekdayCode, { earliestStart: number; latestEnd: number }>();

    for (const slot of candidateSlots) {
        const existingSpan = dailySpans.get(slot.day);
        if (!existingSpan) {
            dailySpans.set(slot.day, { earliestStart: slot.start, latestEnd: slot.end });
        } else {
            existingSpan.earliestStart = Math.min(existingSpan.earliestStart, slot.start);
            existingSpan.latestEnd = Math.max(existingSpan.latestEnd, slot.end);
        }
    }

    /* --- Validate bounds and break gaps for each day -------------------------------- */

    for (const [day, span] of dailySpans) {
        if (span.earliestStart < options.preferredStartMinutes || span.latestEnd > options.preferredEndMinutes) {
            return false;
        }

        let latestPriorEnd = Number.NEGATIVE_INFINITY;
        let earliestFollowingStart = Number.POSITIVE_INFINITY;

        for (const existing of existingSlots) {
            if (existing.day !== day) {
                continue;
            }

            if (existing.end <= span.earliestStart && existing.end > latestPriorEnd) {
                latestPriorEnd = existing.end;
            }

            if (existing.start >= span.latestEnd && existing.start < earliestFollowingStart) {
                earliestFollowingStart = existing.start;
            }
        }

        if (latestPriorEnd !== Number.NEGATIVE_INFINITY) {
            const gapBefore = span.earliestStart - latestPriorEnd;
            if (gapBefore < options.beforeMin || gapBefore > options.beforeMax) {
                return false;
            }
        }

        if (earliestFollowingStart !== Number.POSITIVE_INFINITY) {
            const gapAfter = earliestFollowingStart - span.latestEnd;
            if (gapAfter < options.afterMin || gapAfter > options.afterMax) {
                return false;
            }
        }
    }

    return true;
}
