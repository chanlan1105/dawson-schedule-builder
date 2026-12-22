import type { BubbleColor } from "$lib/types/schedule";
import type { DayCode } from "$lib/types/timetable";

/* --- Palette ------------------------------------------------------------------------ */

/**
 * Exact 11-colour cycling order preserved from the legacy configuration.
 */
export const BUBBLE_COLORS: readonly BubbleColor[] = [
    "red",
    "blue",
    "green",
    "orange",
    "purple",
    "teal",
    "brown",
    "crimson",
    "indigo",
    "cyan",
    "stone"
];

/* --- Course Matching ---------------------------------------------------------------- */

/**
 * Matches English (`-BW*-`, `-BX*-`) and French (`-FW*-`, `-FX*-`) complementary courses
 * while excluding General Education Block B English (`BXE`) and Humanities (`BXH`, `FXH`).
 */
export const COMPLEMENTARY_COURSE_REGEX = /^[A-Z0-9]{3}-[BF][XW][ACLMPSTX]-(?:03|DW)$/;

/**
 * Special autocomplete label used to search all complementary courses at once.
 */
export const COMPLEMENTARY_OPTION_LABEL = "Complementary Courses";

/* --- localStorage Keys -------------------------------------------------------------- */

/**
 * Existing `localStorage` key names preserved for backwards compatibility.
 */
export const STORAGE_KEYS = {
    ACTIVE_SCHEDULE: "lucas/courseSchedule",
    SAVED_SCHEDULES: "lucas/schedule/list",
    SEMESTER: "lucas/schedule/sem",
    SEEN_INTRO: "lucas/schedule/seenIntro",
    SEEN_COLOUR: "lucas/schedule/seenColour"
} as const;

/**
 * Cookie name storing 7-day dismissal of the developer announcement modal.
 */
export const DEV_MESSAGE_COOKIE = "dismiss_dev_message";

/* --- Calendar Grid Bounds ----------------------------------------------------------- */

/** Default earliest grid time in HHMM format. */
export const GRID_START_HHMM = 800;

/** Default latest grid time in HHMM format (extends dynamically past 18:00). */
export const GRID_DEFAULT_END_HHMM = 1800;

/** Hard maximum grid end time in HHMM format. */
export const GRID_MAX_END_HHMM = 2200;

/** Minutes per calendar grid row. */
export const GRID_STEP_MINUTES = 30;

/** Ordered weekday codes rendered as columns on the calendar grid. */
export const WEEKDAY_CODES: readonly DayCode[] = ["M", "T", "W", "R", "F"];

/** Full display labels for weekday codes. */
export const WEEKDAY_LABELS: Record<Extract<DayCode, "M" | "T" | "W" | "R" | "F">, string> = {
    M: "Monday",
    T: "Tuesday",
    W: "Wednesday",
    R: "Thursday",
    F: "Friday"
};

/** Short display labels for weekday codes used in section cards. */
export const WEEKDAY_SHORT_LABELS: Record<Extract<DayCode, "M" | "T" | "W" | "R" | "F">, string> = {
    M: "Mon",
    T: "Tues",
    W: "Wed",
    R: "Thurs",
    F: "Fri"
};
