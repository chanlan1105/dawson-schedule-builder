import { json, type RequestHandler } from "@sveltejs/kit";
import { getCourseIndex } from "$lib/server/timetable";

/**
 * Returns the active semester course code to course name index.
 *
 * @returns JSON map of `courseCode` to `courseName`.
 */
export const GET: RequestHandler = () => {
    return json(getCourseIndex());
};
