import type { FeedbackRow } from "$lib/types/feedback";

/* --- D1 Queries --------------------------------------------------------------------- */

/**
 * Fetches all feedback rows ordered newest-first, keeping legacy rows with `NULL`
 * `created_at` timestamps at the bottom ordered by `rowid DESC`.
 *
 * @param db - Cloudflare D1 database binding.
 * @returns Array of feedback submission rows.
 * @throws {Error} If the D1 query reports failure.
 */
export async function fetchFeedbackRows(db: App.Platform["env"]["DB"]): Promise<FeedbackRow[]> {
    // Use `rowid AS id` so queries work whether production created an explicit `id` column or not.
    const result = await db
        .prepare(
            `SELECT rowid AS id, user_name, user_email, category, feedback, created_at
             FROM Feedback
             ORDER BY created_at IS NULL, created_at DESC, rowid DESC`
        )
        .all<FeedbackRow>();

    if (!result.success) {
        throw new Error("Failed to query feedback submissions from D1.");
    }

    return result.results ?? [];
}
