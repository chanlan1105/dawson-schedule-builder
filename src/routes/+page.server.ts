import type { PageServerLoad } from "./$types";
import { getCourseIndex, getManifest } from "$lib/server/timetable";

/**
 * Loads active semester metadata and the lightweight course index for initial SSR hydration.
 *
 * @returns Manifest metadata, course index, and a `loadError` flag if loading fails.
 */
export const load: PageServerLoad = () => {
    const manifest = getManifest();

    try {
        return {
            activeSemester: manifest.activeSemester,
            previousSemester: manifest.previousSemester,
            announcement: manifest.announcement,
            courseList: getCourseIndex(),
            loadError: false
        };
    } catch {
        return {
            activeSemester: manifest.activeSemester,
            previousSemester: manifest.previousSemester,
            announcement: manifest.announcement,
            courseList: {} as Record<string, string>,
            loadError: true
        };
    }
};
