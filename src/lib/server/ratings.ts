import rmpRawData from "../../../data/ratings/rmp.json";
import type { RmpRatingsDataset, TeacherRatingEntry } from "$lib/types/ratings";
import type { Section } from "$lib/types/timetable";

/* --- Bundled RMP Dataset ------------------------------------------------------------ */

const TBA_PATTERN = /^tba\b/i;

const rmpDataset = rmpRawData as unknown as RmpRatingsDataset;

/* --- Public Server Helpers ---------------------------------------------------------- */

/**
 * Returns the ISO timestamp recording when `data/ratings/rmp.json` was generated.
 *
 * @returns ISO 8601 timestamp string from the bundled RMP dataset.
 */
export function getRatingsUpdatedAt(): string {
    return rmpDataset.updatedAt;
}

/**
 * Splits a section's raw `teacher` string into individual non-TBA teacher entries
 * paired with their pre-matched RateMyProfessors record (or `null` when unmatched).
 *
 * @param rawTeacher - Raw `Section.teacher` field from the semester timetable.
 * @returns Ordered list of individual non-TBA teacher rating entries.
 */
export function resolveSectionTeacherRatings(rawTeacher: string): TeacherRatingEntry[] {
    if (!rawTeacher) {
        return [];
    }

    const seen = new Set<string>();
    const entries: TeacherRatingEntry[] = [];

    for (const part of rawTeacher.split(",")) {
        const teacherName = part.trim().replace(/\s+/g, " ");
        if (!teacherName || TBA_PATTERN.test(teacherName) || seen.has(teacherName)) {
            continue;
        }

        seen.add(teacherName);
        const rating = rmpDataset.teachers[teacherName] ?? null;
        entries.push({ teacherName, rating });
    }

    return entries;
}

/**
 * Returns a shallow copy of a `Section` enriched with resolved `teacherRatings`.
 * Does not mutate the bundled semester JSON object.
 *
 * @param section - Raw section entry from the active semester dataset.
 * @returns Section copy with `teacherRatings` attached when non-TBA teachers exist.
 */
export function enrichSectionWithRatings(section: Section): Section {
    const teacherRatings = resolveSectionTeacherRatings(section.teacher);
    if (teacherRatings.length === 0) {
        return section;
    }

    return {
        ...section,
        teacherRatings
    };
}
