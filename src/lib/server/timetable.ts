import manifestData from "../../../data/semesters/manifest.json";
import { COMPLEMENTARY_COURSE_REGEX } from "$lib/constants/config";
import { enrichSectionWithRatings } from "$lib/server/ratings";
import type { CourseIndex, RawCourseMap, Section, SemesterManifest } from "$lib/types/timetable";

/* --- Bundled Semester Datasets ------------------------------------------------------ */

interface JsonModule<T> {
    default?: T;
}

const semesterModules = import.meta.glob<JsonModule<RawCourseMap>>("/data/semesters/*.json", {
    eager: true
});

/**
 * Resolves the raw object exported by a Vite-globbed JSON module.
 *
 * @param moduleValue - Module namespace or raw JSON object returned by `import.meta.glob`.
 * @returns Unwrapped JSON payload.
 */
function unwrapJsonModule<T>(moduleValue: JsonModule<T> | T): T {
    if (
        typeof moduleValue === "object" &&
        moduleValue !== null &&
        "default" in moduleValue &&
        moduleValue.default !== undefined
    ) {
        return moduleValue.default;
    }

    return moduleValue as T;
}

/* --- Public Server Helpers ---------------------------------------------------------- */

/**
 * Returns the active semester manifest bundled from `data/semesters/manifest.json`.
 *
 * @returns Active semester metadata and optional developer announcement configuration.
 */
export function getManifest(): SemesterManifest {
    return manifestData as SemesterManifest;
}

/**
 * Loads the full timetable dataset for the active semester specified in `manifest.json`.
 *
 * @returns Dictionary mapping each `courseCode` to its course record.
 * @throws {Error} If the active semester JSON file is missing from the bundled datasets.
 */
export function getActiveTimetable(): RawCourseMap {
    const manifest = getManifest();
    const expectedPath = `/data/semesters/${manifest.activeSemester.toLowerCase()}.json`;
    const matchedModule = semesterModules[expectedPath];

    if (!matchedModule) {
        throw new Error(
            `Active semester dataset not found for "${manifest.activeSemester}" (${expectedPath}).`
        );
    }

    return unwrapJsonModule(matchedModule);
}

/**
 * Builds a lightweight course code to course name index for autocomplete and SSR hydration.
 *
 * @returns Map of `courseCode` to human-readable `courseName`.
 */
export function getCourseIndex(): CourseIndex {
    const timetable = getActiveTimetable();
    const index: CourseIndex = {};

    for (const [courseCode, record] of Object.entries(timetable)) {
        index[courseCode] = record.courseName;
    }

    return index;
}

/**
 * Looks up all sections for a single course code.
 *
 * @param courseCode - Exact course code key (e.g. `"101-SN1-RE"` or `"ENR-SCI-XX"`).
 * @returns Array of sections for the course, or `null` if the course code does not exist.
 */
export function getCourseSections(courseCode: string): Section[] | null {
    const timetable = getActiveTimetable();

    if (!(courseCode in timetable)) {
        return null;
    }

    return timetable[courseCode].sections.map(enrichSectionWithRatings);
}

/**
 * Collects sections for all English and French complementary courses matching the configured regex.
 *
 * @returns Map of complementary `courseCode` keys to their available sections.
 */
export function getComplementarySections(): Record<string, Section[]> {
    const timetable = getActiveTimetable();
    const result: Record<string, Section[]> = {};

    for (const [courseCode, record] of Object.entries(timetable)) {
        if (COMPLEMENTARY_COURSE_REGEX.test(courseCode)) {
            result[courseCode] = record.sections.map(enrichSectionWithRatings);
        }
    }

    return result;
}

/**
 * Resolves a batch of requested course sections for hydrating active and saved schedules.
 * Single numeric values resolve to a single `Section`; arrays resolve to `Section[]`.
 * Unknown course codes or missing section numbers are omitted safely.
 *
 * @param requestMap - Map of `courseCode` to a single section number or array of section numbers.
 * @returns Map of resolved `Section` or `Section[]` entries keyed by `courseCode`.
 */
export function getScheduleSections(
    requestMap: Record<string, number | number[]>
): Record<string, Section | Section[]> {
    const timetable = getActiveTimetable();
    const result: Record<string, Section | Section[]> = {};

    for (const [courseCode, requested] of Object.entries(requestMap)) {
        const record = timetable[courseCode];
        if (!record) {
            continue;
        }

        if (Array.isArray(requested)) {
            const numericIds = new Set(requested.map((value) => Number(value)));
            result[courseCode] = record.sections
                .filter((section) => numericIds.has(Number(section.ID)))
                .map(enrichSectionWithRatings);
        } else {
            const targetId = Number(requested);
            const matchedSection = record.sections.find((section) => Number(section.ID) === targetId);
            if (matchedSection) {
                result[courseCode] = enrichSectionWithRatings(matchedSection);
            }
        }
    }

    return result;
}
