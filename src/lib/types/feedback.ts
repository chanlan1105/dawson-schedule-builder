/* --- Feedback ----------------------------------------------------------------------- */

/**
 * Allowed feedback submission categories matching the D1 `category` column.
 */
export type FeedbackCategory = "bug" | "feature" | "comment";

/**
 * Incoming payload validated by `POST /feedback/submit`.
 */
export interface FeedbackSubmission {
    name?: string;
    email?: string;
    type: FeedbackCategory;
    feedback: string;
    recaptchaToken: string;
}

/**
 * Row returned from D1 `Feedback` table queries.
 */
export interface FeedbackRow {
    id: number;
    user_name: string | null;
    user_email: string | null;
    category: FeedbackCategory;
    feedback: string;
    created_at: string | null;
}
