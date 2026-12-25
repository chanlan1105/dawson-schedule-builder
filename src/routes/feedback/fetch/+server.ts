import { json, type RequestHandler } from "@sveltejs/kit";
import { AUTH_COOKIE_NAME, getServerSecret, verifyAdminToken } from "$lib/server/auth";
import { fetchFeedbackRows } from "$lib/server/feedback";

/* --- Route Handler ------------------------------------------------------------------ */

/**
 * Returns all stored feedback submissions ordered newest-first when authenticated
 * with a valid HS256 admin JWT cookie.
 *
 * @param event - Incoming SvelteKit GET request event.
 * @returns JSON array of `FeedbackRow` items, `403` if unauthorized, or `500` on D1 failure.
 */
export const GET: RequestHandler = async ({ cookies, platform }) => {
    const token = cookies.get(AUTH_COOKIE_NAME);
    const jwtSecret = getServerSecret(platform, "JWT_ENCODING_SECRET");
    const isAdmin = await verifyAdminToken(token, jwtSecret);

    if (!isAdmin) {
        return new Response("Forbidden", { status: 403 });
    }

    const db = platform?.env?.DB;
    if (!db) {
        console.error("D1 database binding DB is unavailable.");
        return new Response("Internal server error", { status: 500 });
    }

    try {
        const rows = await fetchFeedbackRows(db);
        return json(rows);
    } catch (error) {
        console.error("Failed to fetch feedback rows:", error);
        return new Response("Internal server error", { status: 500 });
    }
};
