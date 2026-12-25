/* --- reCAPTCHA Verification --------------------------------------------------------- */

interface RecaptchaSiteverifyResponse {
    success?: boolean;
    "error-codes"?: string[];
}

/**
 * Verifies a Google reCAPTCHA v2 response token against Google's `siteverify` API.
 *
 * @param token - Client-submitted `g-recaptcha-response` token.
 * @param secret - Server-side `CAPTCHA_SECRET` key.
 * @returns `true` if Google confirms the token is valid.
 */
export async function verifyRecaptcha(token: string, secret: string): Promise<boolean> {
    const trimmed = token.trim();
    if (trimmed.length === 0 || secret.length === 0) {
        return false;
    }

    const body = new URLSearchParams({
        secret,
        response: trimmed
    });

    const response = await fetch("https://www.google.com/recaptcha/api/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body
    });

    if (!response.ok) {
        return false;
    }

    const result = (await response.json()) as RecaptchaSiteverifyResponse;
    return result.success === true;
}
