import { browser } from "$app/environment";
import { BUBBLE_COLORS, STORAGE_KEYS } from "$lib/constants/config";
import type {
    ActiveScheduleMap,
    BubbleColor,
    CustomCoursePayload,
    CustomScheduledEntry,
    SavedScheduleEntry,
    ScheduledEntry,
    StandardScheduledEntry
} from "$lib/types/schedule";
import type { TeacherRatingEntry } from "$lib/types/ratings";
import type { CourseIndex, IntensiveTimeslot, RegularTimeslot, Section } from "$lib/types/timetable";
import {
    extractWeekdaySlots,
    hasInternalOverlap,
    hasScheduleConflict,
    type WeekdaySlot
} from "$lib/utils/conflict";
import { computeGridEndMinutes, isWeekdayCode, type WeekdayCode } from "$lib/utils/time";
import { showAlert, showConfirm } from "./dialogs.svelte";

/* --- Types -------------------------------------------------------------------------- */

/**
 * Preview section rendered on the flashing `#schedule-preview` overlay layer.
 */
export interface PreviewCourse {
    courseCode: string;
    courseName: string;
    section: Section;
    color: BubbleColor;
}

/**
 * Render model for a single course bubble on the weekly calendar grid.
 */
export interface CalendarBubble {
    key: string;
    courseKey: string;
    title: string;
    codeLabel: string;
    teacher: string;
    color: BubbleColor;
    day: WeekdayCode;
    startMinutes: number;
    endMinutes: number;
}

/**
 * Render model for a non-intensive entry inside `#schedule-courses`.
 */
export interface CourseListEntry {
    courseKey: string;
    displayLabel: string;
    title: string;
    codeLabel: string;
    teacher: string;
    teacherRatings?: TeacherRatingEntry[];
    color: BubbleColor;
    isOnlineOnly: boolean;
}

/**
 * Render model for an intensive entry inside `#schedule-intensives`.
 */
export interface IntensiveListEntry {
    courseKey: string;
    displayLabel: string;
    title: string;
    codeLabel: string;
    teacher: string;
    teacherRatings?: TeacherRatingEntry[];
    schedule: IntensiveTimeslot[];
}

/* --- Reactive State ----------------------------------------------------------------- */

let courseSchedule = $state<ActiveScheduleMap>({});
let savedSchedules = $state<SavedScheduleEntry[]>([]);
let courseCache = $state<Record<string, Record<number, Section>>>({});
let courseNames = $state<CourseIndex>({});
let previewCourse = $state<PreviewCourse | null>(null);
let isHydrating = $state<boolean>(false);
let showSlowLoadingBanner = $state<boolean>(false);

/* --- Pure Helpers ------------------------------------------------------------------- */

/**
 * Type guard identifying a custom course entry.
 *
 * @param entry - Scheduled entry from `courseSchedule`.
 * @returns `true` if `entry` stores a `custom` payload.
 */
export function isCustomEntry(entry: ScheduledEntry): entry is CustomScheduledEntry {
    return "custom" in entry;
}

/**
 * Returns a deep clone of a schedule map so saved schedules never share mutable references.
 *
 * @param schedule - Schedule map to clone.
 * @returns Deep copy of the schedule map.
 */
export function cloneSchedule(schedule: ActiveScheduleMap): ActiveScheduleMap {
    return JSON.parse(JSON.stringify(schedule)) as ActiveScheduleMap;
}

/**
 * Safely parses JSON from `localStorage`, returning a fallback on missing or corrupt data.
 *
 * @param key - `localStorage` key name.
 * @param fallback - Value returned when missing or invalid.
 * @returns Parsed JSON value or `fallback`.
 */
function readStorageJson<T>(key: string, fallback: T): T {
    if (!browser) {
        return fallback;
    }

    try {
        const raw = window.localStorage.getItem(key);
        if (!raw) {
            return fallback;
        }
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}

/**
 * Persists the current active schedule to `localStorage["lucas/courseSchedule"]`.
 */
function persistActiveSchedule(): void {
    if (!browser) {
        return;
    }
    window.localStorage.setItem(STORAGE_KEYS.ACTIVE_SCHEDULE, JSON.stringify(courseSchedule));
}

/**
 * Persists the saved schedules list to `localStorage["lucas/schedule/list"]`.
 */
function persistSavedSchedules(): void {
    if (!browser) {
        return;
    }
    window.localStorage.setItem(STORAGE_KEYS.SAVED_SCHEDULES, JSON.stringify(savedSchedules));
}

/**
 * Returns the next bubble colour in the 11-colour palette based on non-intensive count.
 *
 * @param schedule - Schedule map to inspect.
 * @returns Next palette colour name.
 */
export function getNextBubbleColor(schedule: ActiveScheduleMap = courseSchedule): BubbleColor {
    let nonIntensiveCount = 0;

    for (const entry of Object.values(schedule)) {
        if (isCustomEntry(entry) || !entry.i) {
            nonIntensiveCount += 1;
        }
    }

    return BUBBLE_COLORS[nonIntensiveCount % BUBBLE_COLORS.length];
}

/**
 * Formats the course code and section number line for bubbles and list entries.
 * For custom courses, displays only user-provided fields instead of internal `CUSTOM-n` keys.
 *
 * @param courseKey - Key inside `courseSchedule`.
 * @param entry - Scheduled entry payload.
 * @returns Formatted code/section label (may be empty for title-only custom courses).
 */
export function formatCodeLabel(courseKey: string, entry: ScheduledEntry): string {
    if (isCustomEntry(entry)) {
        const code = entry.custom.code?.trim() ?? "";
        const rawId = entry.custom.ID?.trim() ?? "";
        const numericId = rawId ? Number(rawId) : Number.NaN;
        const hasValidId = rawId.length > 0 && Number.isFinite(numericId);

        if (code && hasValidId) {
            return `${code} sect. ${numericId}`;
        }
        if (code) {
            return code;
        }
        if (hasValidId) {
            return `Section ${numericId}`;
        }
        return "";
    }

    return `${courseKey} sect. ${Number(entry.s)}`;
}

/**
 * Returns the human-readable identifier used in removal confirmation prompts.
 *
 * @param courseKey - Key inside `courseSchedule`.
 * @param entry - Scheduled entry payload.
 * @returns Course code for catalog courses, or custom code/title for custom courses.
 */
function getDisplayLabel(courseKey: string, entry: ScheduledEntry): string {
    if (isCustomEntry(entry)) {
        const code = entry.custom.code?.trim();
        return code && code.length > 0 ? code : entry.custom.title;
    }

    return courseKey;
}

/**
 * Looks up a cached catalog `Section` for a standard scheduled entry.
 *
 * @param courseCode - Catalog course code.
 * @param sectionNumber - Numeric section ID (`Number(section.ID)`).
 * @returns Cached `Section` or `undefined` if unavailable.
 */
export function getCachedSection(courseCode: string, sectionNumber: number): Section | undefined {
    return courseCache[courseCode]?.[sectionNumber];
}

/**
 * Stores a catalog `Section` in the in-memory section cache.
 *
 * @param courseCode - Catalog course code.
 * @param section - Full section object to cache.
 */
export function cacheSection(courseCode: string, section: Section): void {
    const id = Number(section.ID);
    const existing = courseCache[courseCode] ?? {};
    courseCache = {
        ...courseCache,
        [courseCode]: {
            ...existing,
            [id]: section
        }
    };
}

/**
 * Generates a unique non-colliding `CUSTOM-<n>` key above all existing custom indices.
 *
 * @param schedule - Schedule map to inspect.
 * @returns Next available `CUSTOM-<n>` key.
 */
function getNextCustomKey(schedule: ActiveScheduleMap): string {
    let maxIndex = -1;

    for (const key of Object.keys(schedule)) {
        const match = /^CUSTOM-(\d+)$/.exec(key);
        if (match) {
            const index = Number(match[1]);
            if (Number.isFinite(index) && index > maxIndex) {
                maxIndex = index;
            }
        }
    }

    return `CUSTOM-${maxIndex + 1}`;
}

/* --- Getters ------------------------------------------------------------------------ */

/** Returns the reactive active schedule map. */
export function getCourseSchedule(): ActiveScheduleMap {
    return courseSchedule;
}

/** Returns the reactive list of saved schedules. */
export function getSavedSchedules(): SavedScheduleEntry[] {
    return savedSchedules;
}

/** Returns the reactive `courseCode -> courseName` map. */
export function getCourseNames(): CourseIndex {
    return courseNames;
}

/** Returns the active preview course, or `null` when none is selected. */
export function getPreviewCourse(): PreviewCourse | null {
    return previewCourse;
}

/** Returns `true` while initial schedule hydration is in flight. */
export function getIsHydrating(): boolean {
    return isHydrating;
}

/** Returns `true` once startup loading exceeds the 750ms warning threshold. */
export function getShowSlowLoadingBanner(): boolean {
    return showSlowLoadingBanner;
}

/**
 * Collects all parsed Monday–Friday weekday slots across currently scheduled non-intensive courses.
 *
 * @returns Array of occupied weekday slots in minutes since midnight.
 */
export function getScheduledWeekdaySlots(): WeekdaySlot[] {
    const slots: WeekdaySlot[] = [];

    for (const [courseKey, entry] of Object.entries(courseSchedule)) {
        if (isCustomEntry(entry)) {
            slots.push(...extractWeekdaySlots(entry.custom.schedule, false));
            continue;
        }

        if (entry.i) {
            continue;
        }

        const section = getCachedSection(courseKey, Number(entry.s));
        if (section) {
            slots.push(...extractWeekdaySlots(section.schedule, false));
        }
    }

    return slots;
}

/**
 * Builds render models for all non-intensive course bubbles on `#schedule-main`.
 *
 * @returns Ordered list of calendar bubbles.
 */
export function getMainBubbles(): CalendarBubble[] {
    const bubbles: CalendarBubble[] = [];

    for (const [courseKey, entry] of Object.entries(courseSchedule)) {
        if (isCustomEntry(entry)) {
            const slots = extractWeekdaySlots(entry.custom.schedule, false);
            const codeLabel = formatCodeLabel(courseKey, entry);

            for (let i = 0; i < slots.length; i += 1) {
                const slot = slots[i];
                bubbles.push({
                    key: `${courseKey}-${slot.day}-${slot.start}-${slot.end}-${i}`,
                    courseKey,
                    title: entry.custom.title,
                    codeLabel,
                    teacher: entry.custom.teacher ?? "",
                    color: entry.c,
                    day: slot.day,
                    startMinutes: slot.start,
                    endMinutes: slot.end
                });
            }
            continue;
        }

        if (entry.i) {
            continue;
        }

        const section = getCachedSection(courseKey, Number(entry.s));
        if (!section) {
            continue;
        }

        const color: BubbleColor = entry.c ?? BUBBLE_COLORS[0];
        const title = section.title || courseNames[courseKey] || courseKey;
        const codeLabel = formatCodeLabel(courseKey, entry);
        const slots = extractWeekdaySlots(section.schedule, false);

        for (let i = 0; i < slots.length; i += 1) {
            const slot = slots[i];
            bubbles.push({
                key: `${courseKey}-${slot.day}-${slot.start}-${slot.end}-${i}`,
                courseKey,
                title,
                codeLabel,
                teacher: section.teacher,
                color,
                day: slot.day,
                startMinutes: slot.start,
                endMinutes: slot.end
            });
        }
    }

    return bubbles;
}

/**
 * Builds render models for flashing preview bubbles on `#schedule-preview`.
 *
 * @returns Preview bubbles for the currently selected section card, if any.
 */
export function getPreviewBubbles(): CalendarBubble[] {
    if (!previewCourse || previewCourse.section.intensive) {
        return [];
    }

    const { courseCode, courseName, section, color } = previewCourse;
    const title = section.title || courseName || courseCode;
    const codeLabel = `${courseCode} sect. ${Number(section.ID)}`;
    const slots = extractWeekdaySlots(section.schedule, false);

    return slots.map((slot, index) => ({
        key: `preview-${courseCode}-${slot.day}-${slot.start}-${slot.end}-${index}`,
        courseKey: courseCode,
        title,
        codeLabel,
        teacher: section.teacher,
        color,
        day: slot.day,
        startMinutes: slot.start,
        endMinutes: slot.end
    }));
}

/**
 * Builds compact stub bubbles for the Load Saved Schedule modal preview grid.
 *
 * @param schedule - Saved schedule map to preview.
 * @returns Stub bubble render models.
 */
export function getStubBubblesForSchedule(schedule: ActiveScheduleMap): CalendarBubble[] {
    const bubbles: CalendarBubble[] = [];

    for (const [courseKey, entry] of Object.entries(schedule)) {
        if (isCustomEntry(entry)) {
            const slots = extractWeekdaySlots(entry.custom.schedule, false);
            for (let i = 0; i < slots.length; i += 1) {
                const slot = slots[i];
                bubbles.push({
                    key: `stub-${courseKey}-${slot.day}-${slot.start}-${i}`,
                    courseKey,
                    title: entry.custom.title,
                    codeLabel: "",
                    teacher: "",
                    color: entry.c,
                    day: slot.day,
                    startMinutes: slot.start,
                    endMinutes: slot.end
                });
            }
            continue;
        }

        if (entry.i) {
            continue;
        }

        const section = getCachedSection(courseKey, Number(entry.s));
        if (!section) {
            continue;
        }

        const color: BubbleColor = entry.c ?? BUBBLE_COLORS[0];
        const title = section.title || courseNames[courseKey] || courseKey;
        const slots = extractWeekdaySlots(section.schedule, false);

        for (let i = 0; i < slots.length; i += 1) {
            const slot = slots[i];
            bubbles.push({
                key: `stub-${courseKey}-${slot.day}-${slot.start}-${i}`,
                courseKey,
                title,
                codeLabel: "",
                teacher: "",
                color,
                day: slot.day,
                startMinutes: slot.start,
                endMinutes: slot.end
            });
        }
    }

    return bubbles;
}

/**
 * Computes the effective end time (in minutes) for the main grid, including active and previewed courses.
 *
 * @returns End time in minutes since midnight (`1080`–`1320`).
 */
export function getMainGridEndMinutes(): number {
    const groups: RegularTimeslot[][] = [];

    for (const [courseKey, entry] of Object.entries(courseSchedule)) {
        if (isCustomEntry(entry)) {
            groups.push(entry.custom.schedule);
            continue;
        }
        if (entry.i) {
            continue;
        }
        const section = getCachedSection(courseKey, Number(entry.s));
        if (section && !section.intensive) {
            groups.push(section.schedule as RegularTimeslot[]);
        }
    }

    if (previewCourse && !previewCourse.section.intensive) {
        groups.push(previewCourse.section.schedule as RegularTimeslot[]);
    }

    return computeGridEndMinutes(groups);
}

/**
 * Computes the effective end time (in minutes) for a saved schedule preview grid.
 *
 * @param schedule - Saved schedule map to inspect.
 * @returns End time in minutes since midnight (`1080`–`1320`).
 */
export function getGridEndMinutesForSchedule(schedule: ActiveScheduleMap): number {
    const groups: RegularTimeslot[][] = [];

    for (const [courseKey, entry] of Object.entries(schedule)) {
        if (isCustomEntry(entry)) {
            groups.push(entry.custom.schedule);
            continue;
        }
        if (entry.i) {
            continue;
        }
        const section = getCachedSection(courseKey, Number(entry.s));
        if (section && !section.intensive) {
            groups.push(section.schedule as RegularTimeslot[]);
        }
    }

    return computeGridEndMinutes(groups);
}

/**
 * Builds render models for all non-intensive courses in the bottom-left `Course List`.
 *
 * @returns Regular, custom, and online-only course list items.
 */
export function getRegularCourseList(): CourseListEntry[] {
    const items: CourseListEntry[] = [];

    for (const [courseKey, entry] of Object.entries(courseSchedule)) {
        if (isCustomEntry(entry)) {
            const hasWeekdaySlot = entry.custom.schedule.some(([day]) => isWeekdayCode(day));
            items.push({
                courseKey,
                displayLabel: getDisplayLabel(courseKey, entry),
                title: entry.custom.title,
                codeLabel: formatCodeLabel(courseKey, entry),
                teacher: entry.custom.teacher ?? "",
                color: entry.c,
                isOnlineOnly: entry.custom.schedule.length === 0 || !hasWeekdaySlot
            });
            continue;
        }

        if (entry.i) {
            continue;
        }

        const section = getCachedSection(courseKey, Number(entry.s));
        if (!section) {
            continue;
        }

        const hasWeekdaySlot = section.schedule.some(([day]) => isWeekdayCode(day));
        items.push({
            courseKey,
            displayLabel: getDisplayLabel(courseKey, entry),
            title: section.title || courseNames[courseKey] || courseKey,
            codeLabel: formatCodeLabel(courseKey, entry),
            teacher: section.teacher,
            teacherRatings: section.teacherRatings,
            color: entry.c ?? BUBBLE_COLORS[0],
            isOnlineOnly: !hasWeekdaySlot
        });
    }

    return items;
}

/**
 * Builds render models for all intensive courses in the bottom-right `Intensive Courses` list.
 *
 * @returns Intensive course list items.
 */
export function getIntensiveCourseList(): IntensiveListEntry[] {
    const items: IntensiveListEntry[] = [];

    for (const [courseKey, entry] of Object.entries(courseSchedule)) {
        if (isCustomEntry(entry) || !entry.i) {
            continue;
        }

        const section = getCachedSection(courseKey, Number(entry.s));
        if (!section) {
            continue;
        }

        items.push({
            courseKey,
            displayLabel: getDisplayLabel(courseKey, entry),
            title: section.title || courseNames[courseKey] || courseKey,
            codeLabel: formatCodeLabel(courseKey, entry),
            teacher: section.teacher,
            teacherRatings: section.teacherRatings,
            schedule: section.schedule as IntensiveTimeslot[]
        });
    }

    return items;
}

/* --- Hydration & Rollover ----------------------------------------------------------- */

/**
 * Batch-fetches any uncached catalog sections from `POST /course/schedule`.
 *
 * @param requestMap - Map of `courseCode` to a single section number or array of section numbers.
 */
export async function ensureSectionsCached(requestMap: Record<string, number | number[]>): Promise<void> {
    if (!browser) {
        return;
    }

    const missing: Record<string, number[]> = {};

    for (const [courseCode, ids] of Object.entries(requestMap)) {
        const normalizedIds = Array.isArray(ids) ? ids : [ids];
        const uncached = normalizedIds.filter((id) => !courseCache[courseCode]?.[id]);
        if (uncached.length > 0) {
            missing[courseCode] = Array.from(new Set(uncached));
        }
    }

    if (Object.keys(missing).length === 0) {
        return;
    }

    const response = await fetch("/course/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(missing)
    });

    if (!response.ok) {
        throw new Error(`Failed to fetch schedule sections (HTTP ${response.status}).`);
    }

    const data = (await response.json()) as Record<string, Section | Section[]>;
    const updatedCache: Record<string, Record<number, Section>> = { ...courseCache };

    for (const [courseCode, payload] of Object.entries(data)) {
        const sections = Array.isArray(payload) ? payload : [payload];
        const bucket = { ...(updatedCache[courseCode] ?? {}) };
        for (const section of sections) {
            bucket[Number(section.ID)] = section;
        }
        updatedCache[courseCode] = bucket;
    }

    courseCache = updatedCache;
}

/**
 * Initializes the reactive schedule store on client mount: performs the semester rollover
 * check, loads `localStorage` data safely, and hydrates catalog sections from `/course/schedule`.
 *
 * @param activeSemester - Current active semester code from `manifest.json`.
 * @param previousSemester - Prior semester code shown in the returning-user rollover alert.
 * @param initialCourseNames - `courseCode -> courseName` map loaded on the server.
 * @param loadError - Whether the server failed to load the course catalog.
 */
export async function initializeScheduleState(
    activeSemester: string,
    previousSemester: string,
    initialCourseNames: CourseIndex,
    loadError: boolean = false
): Promise<void> {
    if (!browser) {
        return;
    }

    courseNames = { ...initialCourseNames };
    isHydrating = true;
    showSlowLoadingBanner = false;

    const slowTimer = window.setTimeout(() => {
        if (isHydrating) {
            showSlowLoadingBanner = true;
        }
    }, 750);

    try {
        if (loadError) {
            void showAlert("There was an error fetching the course list. Please try again later.");
        }

        /* --- Semester rollover check ------------------------------------------------ */

        const storedSemester = window.localStorage.getItem(STORAGE_KEYS.SEMESTER);
        if (storedSemester !== activeSemester) {
            const seenIntro = window.localStorage.getItem(STORAGE_KEYS.SEEN_INTRO) === "true";
            if (seenIntro) {
                void showAlert(
                    `Welcome to the new semester. Your old ${previousSemester} schedules will be erased so you can start fresh for ${activeSemester}.`
                );
            }

            window.localStorage.setItem(STORAGE_KEYS.SAVED_SCHEDULES, "[]");
            window.localStorage.setItem(STORAGE_KEYS.ACTIVE_SCHEDULE, "{}");
            window.localStorage.setItem(STORAGE_KEYS.SEMESTER, activeSemester);
        }

        /* --- Load persisted schedules ----------------------------------------------- */

        const rawActive = readStorageJson<ActiveScheduleMap>(STORAGE_KEYS.ACTIVE_SCHEDULE, {});
        const rawSaved = readStorageJson<SavedScheduleEntry[]>(STORAGE_KEYS.SAVED_SCHEDULES, []);

        courseSchedule = rawActive && typeof rawActive === "object" && !Array.isArray(rawActive) ? rawActive : {};
        savedSchedules = Array.isArray(rawSaved) ? rawSaved : [];

        /* --- Hydrate active catalog courses ----------------------------------------- */

        const requestMap: Record<string, number> = {};
        for (const [courseKey, entry] of Object.entries(courseSchedule)) {
            if (!isCustomEntry(entry)) {
                requestMap[courseKey] = Number(entry.s);
            }
        }

        if (Object.keys(requestMap).length > 0) {
            await ensureSectionsCached(requestMap);
        }
    } catch (error) {
        console.error("Failed to hydrate schedule state:", error);
        void showAlert("There was an error fetching the course list. Please try again later.");
    } finally {
        window.clearTimeout(slowTimer);
        isHydrating = false;
        showSlowLoadingBanner = false;
    }
}

/* --- Mutations ---------------------------------------------------------------------- */

/**
 * Adds a catalog course section to the active schedule after duplicate and conflict checks.
 *
 * @param courseCode - Catalog course code.
 * @param section - Full section object to add.
 * @returns `true` if added successfully, or `false` if blocked by a duplicate or conflict.
 */
export async function addCatalogCourse(courseCode: string, section: Section): Promise<boolean> {
    if (courseCode in courseSchedule) {
        await showAlert("You already have that course in your schedule.");
        return false;
    }

    const existingSlots = getScheduledWeekdaySlots();
    if (hasScheduleConflict(section.schedule, section.intensive, existingSlots)) {
        await showAlert("This course conflicts with one or more courses already in your schedule");
        return false;
    }

    cacheSection(courseCode, section);

    const entry: StandardScheduledEntry = section.intensive
        ? { s: Number(section.ID), i: true }
        : { s: Number(section.ID), i: false, c: getNextBubbleColor() };

    courseSchedule = {
        ...courseSchedule,
        [courseCode]: entry
    };
    persistActiveSchedule();
    return true;
}

/**
 * Adds a custom course to the active schedule using a unique `CUSTOM-<n>` key.
 *
 * @param payload - Validated custom course details and optional weekday timeslots.
 * @returns `true` if added successfully, or `false` if internal/external conflicts exist.
 */
export function addCustomCourse(payload: CustomCoursePayload): boolean {
    const slots = extractWeekdaySlots(payload.schedule, false);
    if (hasInternalOverlap(slots)) {
        return false;
    }

    if (hasScheduleConflict(payload.schedule, false, getScheduledWeekdaySlots())) {
        return false;
    }

    const key = getNextCustomKey(courseSchedule);
    const entry: CustomScheduledEntry = {
        custom: {
            title: payload.title.trim(),
            ...(payload.code?.trim() ? { code: payload.code.trim().toUpperCase() } : {}),
            ...(payload.ID?.trim() ? { ID: payload.ID.trim() } : {}),
            ...(payload.teacher?.trim() ? { teacher: payload.teacher.trim() } : {}),
            schedule: payload.schedule
        },
        c: getNextBubbleColor()
    };

    courseSchedule = {
        ...courseSchedule,
        [key]: entry
    };
    persistActiveSchedule();
    return true;
}

/**
 * Removes a course from the active schedule immediately and updates `localStorage`.
 *
 * @param courseKey - Key inside `courseSchedule` to delete.
 */
export function removeCourse(courseKey: string): void {
    if (!(courseKey in courseSchedule)) {
        return;
    }

    const next = { ...courseSchedule };
    delete next[courseKey];
    courseSchedule = next;
    persistActiveSchedule();
}

/**
 * Prompts the user for confirmation before removing a course from the active schedule.
 *
 * @param courseKey - Key inside `courseSchedule` to delete.
 * @returns Promise resolving to `true` if the user confirmed removal.
 */
export async function confirmAndRemoveCourse(courseKey: string): Promise<boolean> {
    const entry = courseSchedule[courseKey];
    if (!entry) {
        return false;
    }

    const displayLabel = getDisplayLabel(courseKey, entry);
    const confirmed = await showConfirm(`Are you sure you want to remove course ${displayLabel} from your schedule?`);
    if (confirmed) {
        removeCourse(courseKey);
    }

    return confirmed;
}

/**
 * Updates a non-intensive course's bubble colour and immediately persists to `localStorage`.
 *
 * @param courseKey - Key inside `courseSchedule`.
 * @param color - Selected palette colour name.
 */
export function setCourseColor(courseKey: string, color: BubbleColor): void {
    const entry = courseSchedule[courseKey];
    if (!entry || (!isCustomEntry(entry) && entry.i)) {
        return;
    }

    courseSchedule = {
        ...courseSchedule,
        [courseKey]: {
            ...entry,
            c: color
        }
    };
    persistActiveSchedule();
}

/**
 * Clears all courses from the active schedule and writes `"{}"` to `localStorage`.
 */
export function clearSchedule(): void {
    courseSchedule = {};
    persistActiveSchedule();
}

/**
 * Sets or clears the section preview rendered on `#schedule-preview`.
 *
 * @param preview - Preview course object or `null` to clear.
 */
export function setPreviewCourse(preview: PreviewCourse | null): void {
    previewCourse = preview;
}

/**
 * Saves a deep clone of the current active schedule under the given name.
 *
 * @param name - User-supplied schedule name.
 */
export function saveScheduleByName(name: string): void {
    const cloned = cloneSchedule(courseSchedule);
    const existingIndex = savedSchedules.findIndex((item) => item.n === name);

    if (existingIndex >= 0) {
        const next = [...savedSchedules];
        next[existingIndex] = { n: name, s: cloned };
        savedSchedules = next;
    } else {
        savedSchedules = [...savedSchedules, { n: name, s: cloned }];
    }

    persistSavedSchedules();
}

/**
 * Deletes a saved schedule by name and updates `localStorage`.
 *
 * @param name - Name of the saved schedule to remove.
 */
export function deleteSavedSchedule(name: string): void {
    savedSchedules = savedSchedules.filter((item) => item.n !== name);
    persistSavedSchedules();
}

/**
 * Loads a deep clone of a saved schedule into the active schedule and updates `localStorage`.
 *
 * @param name - Name of the saved schedule to load.
 * @returns `true` if the named schedule existed and was loaded.
 */
export function loadSavedSchedule(name: string): boolean {
    const found = savedSchedules.find((item) => item.n === name);
    if (!found) {
        return false;
    }

    courseSchedule = cloneSchedule(found.s);
    persistActiveSchedule();
    return true;
}
