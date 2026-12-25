import { fail } from "@sveltejs/kit";
import { AUTH_COOKIE_NAME, getServerSecret, verifyAdminToken } from "$lib/server/auth";
import { fetchFeedbackRows } from "$lib/server/feedback";
import type { FeedbackRow } from "$lib/types/feedback";
import type { Actions, PageServerLoad } from "./$types";

/* --- Page Load ---------------------------------------------------------------------- */

/**
 * Verifies the `authtoken` cookie and loads feedback submissions when authenticated.
 *
 * @param event - SvelteKit server load event.
 * @returns Authentication status and feedback entries (empty when unauthenticated).
 */
export const load: PageServerLoad = async ({ cookies, platform }) => {
    const token = cookies.get(AUTH_COOKIE_NAME);
    const jwtSecret = getServerSecret(platform, "JWT_ENCODING_SECRET");
    const isAdmin = await verifyAdminToken(token, jwtSecret);

    if (!isAdmin) {
        return {
            authenticated: false,
            entries: [] as FeedbackRow[],
            loadError: null as string | null
        };
    }

    const db = platform?.env?.DB;
    if (!db) {
        return {
            authenticated: true,
            entries: [] as FeedbackRow[],
            loadError: "Database binding is unavailable."
        };
    }

    try {
        const entries = await fetchFeedbackRows(db);
        return {
            authenticated: true,
            entries,
            loadError: null as string | null
        };
    } catch (error) {
        console.error("Failed to load feedback entries for admin dashboard:", error);
        return {
            authenticated: true,
            entries: [] as FeedbackRow[],
            loadError: "Failed to load feedback submissions from the database."
        };
    }
};

/* --- Form Actions ------------------------------------------------------------------- */

export const actions: Actions = {
    /**
     * Verifies a pasted admin JWT token and sets the `HttpOnly` `authtoken` cookie.
     */
    login: async ({ request, cookies, platform, url }) => {
        const formData = await request.formData();
        const rawToken = formData.get("token");
        const token = typeof rawToken === "string" ? rawToken.trim() : "";

        const jwtSecret = getServerSecret(platform, "JWT_ENCODING_SECRET");
        if (!jwtSecret) {
            return fail(500, { error: "Server authentication secret is not configured." });
        }

        const isValid = await verifyAdminToken(token, jwtSecret);
        if (!isValid) {
            return fail(401, { error: "Invalid admin token" });
        }

        cookies.set(AUTH_COOKIE_NAME, token, {
            httpOnly: true,
            sameSite: "lax",
            // Match request protocol so local HTTP `wrangler pages dev` still persists the cookie.
            secure: url.protocol === "https:",
            path: "/",
            maxAge: 60 * 60 // 1 hour, matches JWT expiry
        });

        return { success: true };
    },

    /**
     * Clears the `authtoken` cookie to end the admin session.
     */
    logout: async ({ cookies }) => {
        cookies.delete(AUTH_COOKIE_NAME, { path: "/" });
        return { success: true };
    }
};
