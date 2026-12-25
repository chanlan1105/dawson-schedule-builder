import { env as privateEnv } from "$env/dynamic/private";
import { jwtVerify } from "jose";

/* --- Constants ---------------------------------------------------------------------- */

/** Name of the cookie holding the signed admin JWT. */
export const AUTH_COOKIE_NAME = "authtoken";

/* --- Environment Helpers ------------------------------------------------------------ */

/**
 * Reads a server-side secret from Cloudflare Pages bindings, falling back to `$env/dynamic/private`
 * during local Vite development when `platform.env` is not populated.
 *
 * @param platform - Optional SvelteKit Cloudflare platform object.
 * @param key - Environment variable name.
 * @returns Secret string, or `undefined` if not configured.
 */
export function getServerSecret(
    platform: App.Platform | undefined,
    key: "CAPTCHA_SECRET" | "JWT_ENCODING_SECRET"
): string | undefined {
    const fromPlatform = platform?.env?.[key];
    if (typeof fromPlatform === "string" && fromPlatform.length > 0) {
        return fromPlatform;
    }

    const fromDynamicEnv = privateEnv[key];
    if (typeof fromDynamicEnv === "string" && fromDynamicEnv.length > 0) {
        return fromDynamicEnv;
    }

    return undefined;
}

/* --- JWT Verification --------------------------------------------------------------- */

/**
 * Verifies an HS256 admin JWT token signed with `JWT_ENCODING_SECRET`.
 *
 * @param token - Raw JWT string from cookie or login form.
 * @param secret - Shared HMAC-SHA256 secret string.
 * @returns `true` if the signature is valid, unexpired, and `payload.admin === true`.
 */
export async function verifyAdminToken(
    token: string | undefined,
    secret: string | undefined
): Promise<boolean> {
    if (!token || !secret) {
        return false;
    }

    const trimmed = token.trim();
    if (trimmed.length === 0) {
        return false;
    }

    try {
        const key = new TextEncoder().encode(secret);
        const { payload } = await jwtVerify(trimmed, key, {
            algorithms: ["HS256"],
            // Tokens must carry `exp` and may not be older than 1 hour.
            requiredClaims: ["exp", "iat"],
            maxTokenAge: "1h"
        });
        return payload.admin === true;
    } catch {
        return false;
    }
}
