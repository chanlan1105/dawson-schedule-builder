import { browser } from "$app/environment";
import type { Section } from "$lib/types/timetable";
import type { TryBestOptions } from "$lib/utils/conflict";
import {
    DUPLICATE_COURSE_ERROR,
    EMPTY_FILTER_RESULTS_MESSAGE,
    filterSectionsByDay,
    filterSectionsByTryBest,
    flattenSectionsMap,
    getSortedUniqueTeachers,
    type FilterMode,
    type SectionOptionItem
} from "$lib/utils/search";
import type { WeekdayCode } from "$lib/utils/time";
import {
    addCatalogCourse,
    getCourseNames,
    getCourseSchedule,
    getNextBubbleColor,
    getScheduledWeekdaySlots,
    setPreviewCourse
} from "./schedule.svelte";

/* --- Reactive State ----------------------------------------------------------------- */

let searchQuery = $state<string>("");
let selectedCourseCode = $state<string | null>(null);
let isComplementaryMode = $state<boolean>(false);
let isLoadingSections = $state<boolean>(false);
let courseError = $state<string | null>(null);
let fetchedSections = $state<Record<string, Section[]>>({});
let activeFilter = $state<FilterMode | null>(null);
let filterEnabled = $state<boolean>(false);
let displayedOptions = $state<SectionOptionItem[]>([]);
let activeOptionKey = $state<string | null>(null);
let filterEmptyMessage = $state<string | null>(null);

/* --- Internal Helpers --------------------------------------------------------------- */

/**
 * Clears displayed section cards, empty-state messaging, and any active preview overlay.
 */
function clearDisplayedOptions(): void {
    displayedOptions = [];
    activeOptionKey = null;
    filterEmptyMessage = null;
    setPreviewCourse(null);
}

/**
 * Returns flattened section items for all currently fetched courses.
 *
 * @returns Ordered list of candidate section cards.
 */
function getAllFetchedItems(): SectionOptionItem[] {
    return flattenSectionsMap(fetchedSections, getCourseNames());
}

/**
 * Updates displayed option cards and sets the empty-result message when zero cards match.
 *
 * @param items - Filtered section card items to display.
 */
function setOptionResults(items: SectionOptionItem[]): void {
    activeOptionKey = null;
    setPreviewCourse(null);
    displayedOptions = items;
    filterEmptyMessage = items.length === 0 ? EMPTY_FILTER_RESULTS_MESSAGE : null;
}

/* --- Getters ------------------------------------------------------------------------ */

/** Returns the current course search input value. */
export function getSearchQuery(): string {
    return searchQuery;
}

/** Returns the selected catalog course code, or `null` if none or complementary mode. */
export function getSelectedCourseCode(): string | null {
    return selectedCourseCode;
}

/** Returns `true` when searching across all complementary courses. */
export function getIsComplementaryMode(): boolean {
    return isComplementaryMode;
}

/** Returns `true` while fetching sections from the server. */
export function getIsLoadingSections(): boolean {
    return isLoadingSections;
}

/** Returns inline error feedback for the course search input, if any. */
export function getCourseError(): string | null {
    return courseError;
}

/** Returns the currently active filter tab, or `null` if none is expanded. */
export function getActiveFilter(): FilterMode | null {
    return activeFilter;
}

/** Returns `true` once a valid course (or Complementary Courses) has loaded sections. */
export function getFilterEnabled(): boolean {
    return filterEnabled;
}

/** Returns section option cards currently rendered in `#course-options`. */
export function getDisplayedOptions(): SectionOptionItem[] {
    return displayedOptions;
}

/** Returns the key of the dark active section card, or `null` if none is active. */
export function getActiveOptionKey(): string | null {
    return activeOptionKey;
}

/** Returns the empty-results message when a filter matches zero sections. */
export function getFilterEmptyMessage(): string | null {
    return filterEmptyMessage;
}

/**
 * Returns the sections array for the currently selected standard course.
 *
 * @returns Section list, or empty array when none is loaded or in complementary mode.
 */
export function getSelectedCourseSections(): Section[] {
    if (isComplementaryMode || !selectedCourseCode) {
        return [];
    }
    return fetchedSections[selectedCourseCode] ?? [];
}

/**
 * Returns sorted unique teacher names for the currently selected standard course.
 *
 * @returns Alphabetically sorted teacher names.
 */
export function getSelectedCourseTeachers(): string[] {
    return getSortedUniqueTeachers(getSelectedCourseSections());
}

/* --- Actions ------------------------------------------------------------------------ */

/**
 * Updates the search input text and disables filter buttons until a dropdown item is selected.
 *
 * @param value - New input string.
 */
export function setSearchQuery(value: string): void {
    searchQuery = value;
    courseError = null;
    filterEnabled = false;
    activeFilter = null;
    isComplementaryMode = false;
    clearDisplayedOptions();
}

/**
 * Resets the entire search UI state after adding a course or clearing a selection.
 */
export function resetSearchState(): void {
    searchQuery = "";
    selectedCourseCode = null;
    isComplementaryMode = false;
    isLoadingSections = false;
    courseError = null;
    fetchedSections = {};
    activeFilter = null;
    filterEnabled = false;
    clearDisplayedOptions();
}

/**
 * Selects a course or `Complementary Courses` from the autocomplete dropdown and fetches its sections.
 *
 * @param label - Display label placed into the search input.
 * @param courseCode - Selected catalog course code.
 * @param isComplementary - `true` when the user selected `Complementary Courses`.
 */
export async function selectCourse(label: string, courseCode: string, isComplementary: boolean): Promise<void> {
    if (!browser) {
        return;
    }

    searchQuery = label;
    activeFilter = null;
    filterEnabled = false;
    courseError = null;
    fetchedSections = {};
    clearDisplayedOptions();

    /* --- Handle complementary courses search ---------------------------------------- */

    if (isComplementary) {
        selectedCourseCode = null;
        isComplementaryMode = true;
        isLoadingSections = true;

        try {
            const response = await fetch("/course/complementary", { method: "POST" });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            fetchedSections = (await response.json()) as Record<string, Section[]>;
            filterEnabled = true;
        } catch (error) {
            console.error("Failed to fetch complementary courses:", error);
            courseError = "There was an error fetching the complementary courses. Please try again later.";
            isComplementaryMode = false;
        } finally {
            isLoadingSections = false;
        }
        return;
    }

    /* --- Guard against duplicate courses already in schedule ------------------------ */

    isComplementaryMode = false;
    selectedCourseCode = courseCode;

    if (courseCode in getCourseSchedule()) {
        courseError = DUPLICATE_COURSE_ERROR;
        return;
    }

    /* --- Fetch sections for standard course ----------------------------------------- */

    isLoadingSections = true;

    try {
        const response = await fetch("/course/sections", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ courseCode })
        });

        if (response.status === 404) {
            courseError = "No sections were found for that course. Please select a course from the dropdown menu.";
            return;
        }

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        fetchedSections = (await response.json()) as Record<string, Section[]>;
        filterEnabled = true;
    } catch (error) {
        console.error("Failed to fetch course sections:", error);
        courseError = "There was an error fetching the sections for this course. Please try again later.";
    } finally {
        isLoadingSections = false;
    }
}

/**
 * Switches the active filter mode, clears previous cards, and runs `Try All` immediately when selected.
 *
 * @param mode - Selected filter mode button.
 */
export function selectFilterMode(mode: FilterMode): void {
    if (!filterEnabled) {
        return;
    }

    if (isComplementaryMode && (mode === "section" || mode === "teacher")) {
        return;
    }

    clearDisplayedOptions();

    if (mode === "all") {
        activeFilter = null;
        setOptionResults(getAllFetchedItems());
        return;
    }

    activeFilter = mode;
}

/**
 * Filters cards down to a single section ID for the selected standard course.
 *
 * @param sectionId - Zero-padded `Section.ID` string chosen in the dropdown.
 */
export function applySectionFilter(sectionId: string): void {
    if (!sectionId || isComplementaryMode || !selectedCourseCode) {
        clearDisplayedOptions();
        return;
    }

    const match = getAllFetchedItems().filter((item) => item.section.ID === sectionId);
    setOptionResults(match);
}

/**
 * Filters cards to sections taught by any of the selected teachers.
 *
 * @param teachers - Selected teacher names from the multi-select list.
 */
export function applyTeacherFilter(teachers: readonly string[]): void {
    if (teachers.length === 0 || isComplementaryMode) {
        clearDisplayedOptions();
        return;
    }

    const allowed = new Set(teachers);
    const matches = getAllFetchedItems().filter((item) => allowed.has(item.section.teacher));
    setOptionResults(matches);
}

/**
 * Filters cards by checked weekday columns with Strict ON or OFF matching.
 *
 * @param selectedDays - Checked weekday codes.
 * @param strict - Whether all weekday slots must fall on checked days.
 */
export function applyDayFilter(selectedDays: readonly WeekdayCode[], strict: boolean): void {
    const matches = filterSectionsByDay(getAllFetchedItems(), selectedDays, strict);
    setOptionResults(matches);
}

/**
 * Filters cards using `Try Best` time bounds and break-gap ranges.
 *
 * @param options - Preferred start/end bounds and min/max break gaps in minutes.
 */
export function applyTryBestFilter(options: TryBestOptions): void {
    const matches = filterSectionsByTryBest(getAllFetchedItems(), getScheduledWeekdaySlots(), options);
    setOptionResults(matches);
}

/**
 * Activates a section option card, showing its confirmation overlay and flashing grid preview.
 *
 * @param item - Clicked section option item.
 */
export function activateOptionCard(item: SectionOptionItem): void {
    if (activeOptionKey === item.key) {
        return;
    }

    activeOptionKey = item.key;
    setPreviewCourse({
        courseCode: item.courseCode,
        courseName: item.courseName,
        section: item.section,
        color: getNextBubbleColor()
    });
}

/**
 * Cancels the active section card confirmation overlay and clears preview bubbles.
 */
export function cancelActiveOptionCard(): void {
    activeOptionKey = null;
    setPreviewCourse(null);
}

/**
 * Confirms adding the active section card to the schedule.
 * Clears the preview first, validates duplicates/conflicts, and resets search state on success.
 *
 * @param item - Section option item being added.
 * @returns `true` if the course was added and the search input should regain focus.
 */
export async function confirmAddOptionCard(item: SectionOptionItem): Promise<boolean> {
    setPreviewCourse(null);

    const added = await addCatalogCourse(item.courseCode, item.section);
    if (!added) {
        activeOptionKey = null;
        return false;
    }

    resetSearchState();
    return true;
}
