import { json, type RequestHandler } from "@sveltejs/kit";
import { getScheduleSections } from "$lib/server/timetable";

/**
 * Validates that a parsed JSON value is a non-null plain record.
 *
 * @param value - Unknown value parsed from JSON.
 * @returns True if the value is a record object (not null and not an array).
 */
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Batch-resolves section payloads for active and saved schedules.
 * Accepts `{ [courseCode]: number | number[] }` and omits unknown course codes safely.
 *
 * @param event - Incoming request containing the course-to-section lookup map.
 * @returns JSON map of resolved `Section` or `Section[]` entries.
 */
export const POST: RequestHandler = async ({ request }) => {
    let rawBody: unknown;

    try {
        rawBody = await request.json();
    } catch {
        return new Response("Invalid JSON request body", { status: 400 });
    }

    if (!isRecord(rawBody)) {
        return new Response("Request body must be a JSON object", { status: 400 });
    }

    const sanitized: Record<string, number | number[]> = {};
    for (const [courseCode, value] of Object.entries(rawBody)) {
        if (typeof value === "number" && Number.isFinite(value)) {
            sanitized[courseCode] = value;
        } else if (
            Array.isArray(value) &&
            value.every((item) => typeof item === "number" && Number.isFinite(item))
        ) {
            sanitized[courseCode] = value;
        }
    }

    return json(getScheduleSections(sanitized));
};
