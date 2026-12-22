import { json, type RequestHandler } from "@sveltejs/kit";
import { getComplementarySections } from "$lib/server/timetable";

/**
 * Returns sections for all English and French complementary courses in the active semester.
 *
 * @returns JSON map of complementary `courseCode` keys to their section arrays.
 */
export const POST: RequestHandler = () => {
    return json(getComplementarySections());
};
