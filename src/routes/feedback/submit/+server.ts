import type { RequestHandler } from "@sveltejs/kit";
import { getServerSecret } from "$lib/server/auth";
import { verifyRecaptcha } from "$lib/server/recaptcha";
import type { FeedbackCategory } from "$lib/types/feedback";

/* --- Validation Constants ----------------------------------------------------------- */

const VALID_CATEGORIES = new Set<FeedbackCategory>(["bug", "feature", "comment"]);
const MAX_NAME_LENGTH = 50;
const MAX_EMAIL_LENGTH = 250;
const MAX_FEEDBACK_LENGTH = 1250;

/**
 * Validates a string field from `FormData` without accepting `File` values.
 *
 * @param formData - Parsed request form data.
 * @param field - Form field name.
 * @returns Trimmed string value, or empty string if missing or non-string.
 */
function readFormString(formData: FormData, field: string): string {
    const value = formData.get(field);
    return typeof value === "string" ? value.trim() : "";
}

/* --- Route Handler ------------------------------------------------------------------ */

/**
 * Validates a public feedback submission, verifies Google reCAPTCHA v2, and inserts the row into D1.
 *
 * @param event - Incoming SvelteKit POST request event with form data.
 * @returns Plain-text `"ok"` on insert, `"captcha"` on reCAPTCHA failure, or an error HTTP status.
 */
export const POST: RequestHandler = async ({ request, platform }) => {
    /* --- Parse & validate form fields ----------------------------------------------- */
    let formData: FormData;
    try {
        formData = await request.formData();
    } catch {
        return new Response("Invalid form submission.", { status: 400 });
    }

    const name = readFormString(formData, "name");
    const email = readFormString(formData, "email");
    const type = readFormString(formData, "type");
    const feedback = readFormString(formData, "feedback");
    const recaptchaToken = readFormString(formData, "g-recaptcha-response");

    if (!VALID_CATEGORIES.has(type as FeedbackCategory)) {
        return new Response("Invalid feedback category.", { status: 400 });
    }

    if (feedback.length === 0 || feedback.length > MAX_FEEDBACK_LENGTH) {
        return new Response("Feedback detail must be between 1 and 1250 characters.", { status: 400 });
    }

    if (name.length > MAX_NAME_LENGTH || email.length > MAX_EMAIL_LENGTH) {
        return new Response("Personal details exceed maximum allowed length.", { status: 400 });
    }

    /* --- Verify reCAPTCHA ----------------------------------------------------------- */
    const captchaSecret = getServerSecret(platform, "CAPTCHA_SECRET");
    if (!captchaSecret) {
        console.error("CAPTCHA_SECRET is not configured.");
        return new Response("Server configuration error.", { status: 500 });
    }

    let captchaValid = false;
    try {
        captchaValid = await verifyRecaptcha(recaptchaToken, captchaSecret);
    } catch (error) {
        console.error("reCAPTCHA verification request failed:", error);
        return new Response("Failed to verify reCAPTCHA.", { status: 500 });
    }

    if (!captchaValid) {
        return new Response("captcha", {
            status: 200,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
    }

    /* --- Persist to D1 -------------------------------------------------------------- */
    const db = platform?.env?.DB;
    if (!db) {
        console.error("D1 database binding DB is unavailable.");
        return new Response("Database unavailable.", { status: 500 });
    }

    try {
        const result = await db
            .prepare(
                "INSERT INTO Feedback (user_name, user_email, category, feedback, created_at) VALUES (?1, ?2, ?3, ?4, ?5)"
            )
            .bind(name || null, email || null, type, feedback, new Date().toISOString())
            .run();

        if (!result.success) {
            return new Response("Failed to save feedback.", { status: 500 });
        }
    } catch (error) {
        console.error("D1 insert failed for feedback submission:", error);
        return new Response("Failed to save feedback.", { status: 500 });
    }

    return new Response("ok", {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
};
