import type { DayCode } from "./timetable";

/* --- Palette ------------------------------------------------------------------------ */

/**
 * Supported colour names for course bubbles and course list swatches.
 */
export type BubbleColor =
    | "red"
    | "blue"
    | "green"
    | "orange"
    | "purple"
    | "teal"
    | "brown"
    | "crimson"
    | "indigo"
    | "cyan"
    | "stone";

/* --- Active & Saved Schedules ------------------------------------------------------- */

/**
 * Standard catalog course entry persisted in `localStorage`.
 */
export interface StandardScheduledEntry {
    s: number;
    i: boolean;
    c?: BubbleColor;
}

/**
 * User-defined custom course payload persisted under `"CUSTOM-<n>"` keys.
 */
export interface CustomCoursePayload {
    title: string;
    code?: string;
    ID?: string;
    teacher?: string;
    schedule: [DayCode, string, string][];
}

/**
 * Custom course entry persisted in `localStorage`.
 */
export interface CustomScheduledEntry {
    custom: CustomCoursePayload;
    c: BubbleColor;
}

/**
 * Entry stored inside `lucas/courseSchedule` and `lucas/schedule/list[*].s`.
 */
export type ScheduledEntry = StandardScheduledEntry | CustomScheduledEntry;

/**
 * Map of scheduled courses keyed by `courseCode` or `"CUSTOM-<n>"`.
 */
export type ActiveScheduleMap = Record<string, ScheduledEntry>;

/**
 * Named saved schedule entry persisted in `lucas/schedule/list`.
 */
export interface SavedScheduleEntry {
    n: string;
    s: ActiveScheduleMap;
}
