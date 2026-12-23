import { COMPLEMENTARY_OPTION_LABEL } from "$lib/constants/config";
import type { CourseIndex, Section } from "$lib/types/timetable";
import { extractWeekdaySlots, matchesTryBestConstraints, type TryBestOptions } from "$lib/utils/conflict";
import type { WeekdayCode } from "$lib/utils/time";

/* --- Types -------------------------------------------------------------------------- */

/**
 * Available section filter modes for the search sidebar.
 */
export type FilterMode = "section" | "teacher" | "day" | "best" | "all";

/**
 * Flattened section card entry rendered inside `#course-options`.
 */
export interface SectionOptionItem {
    key: string;
    courseCode: string;
    courseName: string;
    section: Section;
}

/**
 * Autocomplete dropdown suggestion entry.
 */
export interface AutocompleteSuggestion {
    label: string;
    courseCode: string;
    isComplementary: boolean;
    matchIndex: number;
    matchLength: number;
}

/**
 * Text segment produced when splitting a section note on `<br>` tags safely.
 */
export type NoteSegment = string;

/* --- Constants ---------------------------------------------------------------------- */

export const DUPLICATE_COURSE_ERROR =
    "You have already added a section of that course to your schedule. To search for a different section, you must first remove the one you have already selected.";

export const EMPTY_FILTER_RESULTS_MESSAGE =
    "Sorry, there are no sections of this course which match your selection criteria.";

export const COMPLEMENTARY_WARNING_TEXT =
    "Note: You must select complementary courses that are outside your main field of study. Check your Program Handbook to see which courses you are eligible to take.";

export const DAY_ZERO_SELECTED_ERROR = "You must select at least one day.";

export const TRY_BEST_INVALID_ERROR =
    "There are one or more errors that must be addressed. Make sure that your minimum and maximum break times are some multiple of 30 minutes.";

export const INTENSIVE_SCHEDULE_DESCRIPTION =
    "This is an intensive, pre-semester, or compressed course. You can find the details of this course as well as Dawson's Intensive and Compressed Course Policy in the Timetable and Registration Guide.";

/* --- Autocomplete Helpers ----------------------------------------------------------- */

/**
 * Filters and annotates autocomplete suggestions for a query of at least 3 characters.
 *
 * @param query - Raw user input from the course search box.
 * @param courseList - Active semester `courseCode -> courseName` map.
 * @returns Matching suggestions with substring highlight positions.
 */
export function buildAutocompleteSuggestions(query: string, courseList: CourseIndex): AutocompleteSuggestion[] {
    const trimmed = query.trim();
    if (trimmed.length < 3) {
        return [];
    }

    const needle = trimmed.toLowerCase();
    const matches: AutocompleteSuggestion[] = [];

    for (const [courseCode, courseName] of Object.entries(courseList)) {
        const label = `${courseCode} ${courseName}`;
        const matchIndex = label.toLowerCase().indexOf(needle);
        if (matchIndex >= 0) {
            matches.push({
                label,
                courseCode,
                isComplementary: false,
                matchIndex,
                matchLength: trimmed.length
            });
        }
    }

    const compIndex = COMPLEMENTARY_OPTION_LABEL.toLowerCase().indexOf(needle);
    if (compIndex >= 0) {
        matches.push({
            label: COMPLEMENTARY_OPTION_LABEL,
            courseCode: COMPLEMENTARY_OPTION_LABEL,
            isComplementary: true,
            matchIndex: compIndex,
            matchLength: trimmed.length
        });
    }

    return matches;
}

/* --- Section Formatting Helpers ----------------------------------------------------- */

/**
 * Formats a section dropdown option label.
 * When a teacher name has no spaces (e.g. `"TBA-381-A"`), avoids prepending an initial.
 *
 * @param section - Catalog section entry.
 * @returns Formatted `<ID> Teacher: ...` option label.
 */
export function formatSectionOptionLabel(section: Section): string {
    const teacher = section.teacher.trim();
    const firstSpace = teacher.indexOf(" ");

    if (firstSpace < 0) {
        return `${section.ID} Teacher: ${teacher}`;
    }

    const firstInitial = teacher.charAt(0);
    const remainder = teacher.slice(firstSpace + 1);
    return `${section.ID} Teacher: ${firstInitial}. ${remainder}`;
}

/**
 * Collects unique teacher strings across sections in alphabetical order.
 *
 * @param sections - List of sections for the selected course.
 * @returns Sorted array of unique teacher names.
 */
export function getSortedUniqueTeachers(sections: readonly Section[]): string[] {
    const unique = new Set<string>();
    for (const section of sections) {
        unique.add(section.teacher);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
}

/**
 * Splits a timetable note string on HTML `<br>` tags without injecting raw HTML.
 *
 * @param note - Raw section note string.
 * @returns Array of plain text lines.
 */
export function splitNoteLines(note: string): NoteSegment[] {
    return note.split(/<br\s*\/?>/gi);
}

/* --- Filtering Helpers -------------------------------------------------------------- */

/**
 * Flattens a map of `courseCode -> Section[]` into ordered `SectionOptionItem` cards.
 *
 * @param sectionsByCourse - Map of fetched sections keyed by course code.
 * @param courseNames - Course name lookup map.
 * @returns Flat list of section cards preserving course order.
 */
export function flattenSectionsMap(
    sectionsByCourse: Record<string, Section[]>,
    courseNames: CourseIndex
): SectionOptionItem[] {
    const items: SectionOptionItem[] = [];

    for (const [courseCode, sections] of Object.entries(sectionsByCourse)) {
        const courseName = courseNames[courseCode] ?? courseCode;
        for (const section of sections) {
            items.push({
                key: `${courseCode}::${section.ID}`,
                courseCode,
                courseName,
                section
            });
        }
    }

    return items;
}

/**
 * Filters sections by selected weekday checkboxes using Strict ON or OFF mode.
 * Intensive and online-only sections (zero weekday slots) are always included alongside matches.
 *
 * @param items - Candidate flattened section items.
 * @param selectedDays - Checked weekday codes.
 * @param strict - When `true`, every weekday slot must fall on a checked day.
 * @returns Matching section items in original order.
 */
export function filterSectionsByDay(
    items: readonly SectionOptionItem[],
    selectedDays: readonly WeekdayCode[],
    strict: boolean
): SectionOptionItem[] {
    const allowedDays = new Set<WeekdayCode>(selectedDays);
    if (allowedDays.size === 0) {
        return [];
    }

    return items.filter(({ section }) => {
        if (section.intensive) {
            return true;
        }

        const weekdaySlots = extractWeekdaySlots(section.schedule, false);
        // Online-only / unscheduled sections have no weekday slots and remain visible.
        if (weekdaySlots.length === 0) {
            return true;
        }

        if (strict) {
            return weekdaySlots.every((slot) => allowedDays.has(slot.day));
        }

        return weekdaySlots.some((slot) => allowedDays.has(slot.day));
    });
}

/**
 * Filters sections using `Try Best` break-gap and preferred time bounds.
 * Intensive sections are prepended before passing weekday sections.
 *
 * @param items - Candidate flattened section items.
 * @param existingSlots - Currently scheduled weekday slots.
 * @param options - Preferred start/end bounds and min/max break gaps in minutes.
 * @returns Matching intensive and weekday section items.
 */
export function filterSectionsByTryBest(
    items: readonly SectionOptionItem[],
    existingSlots: ReturnType<typeof extractWeekdaySlots>,
    options: TryBestOptions
): SectionOptionItem[] {
    const intensives: SectionOptionItem[] = [];
    const regularMatches: SectionOptionItem[] = [];

    for (const item of items) {
        if (item.section.intensive) {
            intensives.push(item);
            continue;
        }

        const candidateSlots = extractWeekdaySlots(item.section.schedule, false);
        if (matchesTryBestConstraints(candidateSlots, existingSlots, options)) {
            regularMatches.push(item);
        }
    }

    return [...intensives, ...regularMatches];
}

/**
 * Validates the four `Try Best` numeric break inputs (non-negative multiples of 30, min <= max).
 *
 * @param value - Raw numeric value to check.
 * @returns `true` if `value` is a finite non-negative multiple of 30.
 */
export function isValidBreakMinutes(value: number): boolean {
    return Number.isFinite(value) && value >= 0 && value % 30 === 0;
}
