import { redirect, type Handle } from "@sveltejs/kit";

/* --- Legacy URL Redirects ----------------------------------------------------------- */

const LEGACY_ROOT_PATHS = new Set(["/index.html", "/public.html"]);

/**
 * Redirects legacy static HTML entry points permanently to the SvelteKit root route.
 *
 * @param input - SvelteKit server handle event and `resolve` continuation.
 * @returns Resolved HTTP response or a `308` permanent redirect to `/`.
 */
export const handle: Handle = async ({ event, resolve }) => {
    if (LEGACY_ROOT_PATHS.has(event.url.pathname)) {
        redirect(308, "/");
    }

    return resolve(event);
};
