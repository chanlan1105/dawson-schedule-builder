import { json, type RequestHandler } from "@sveltejs/kit";
import { getCourseSections } from "$lib/server/timetable";

interface SectionsRequestBody {
    courseCode?: unknown;
}

/**
 * Returns all available sections for a requested course code.
 *
 * @param event - Incoming request containing `{ courseCode: string }` JSON body.
 * @returns JSON object `{ [courseCode]: Section[] }`, `400` if invalid, or `404` if not found.
 */
export const POST: RequestHandler = async ({ request }) => {
    let body: SectionsRequestBody;

    try {
        body = (await request.json()) as SectionsRequestBody;
    } catch {
        return new Response("Invalid JSON request body", { status: 400 });
    }

    if (typeof body?.courseCode !== "string" || body.courseCode.trim().length === 0) {
        return new Response("Missing 'courseCode' property in request body", { status: 400 });
    }

    const courseCode = body.courseCode.trim();
    const sections = getCourseSections(courseCode);

    if (!sections) {
        return json({}, { status: 404 });
    }

    return json({ [courseCode]: sections });
};
