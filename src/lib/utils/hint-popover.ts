import { browser } from "$app/environment";

/* --- Module State ------------------------------------------------------------------- */

const POPOVER_CLASS = "rmp-breakdown-popover";
const DISMISS_GUARD_MS = 350;
const VIEWPORT_PADDING_PX = 8;

let initialized = false;
let lastDismissedAt = 0;

/* --- Internal Helpers --------------------------------------------------------------- */

/**
 * Checks whether the current browser natively supports `popover="hint"`.
 *
 * @returns `true` if `popover="hint"` is supported without degrading to `"manual"`.
 */
function supportsNativeHintPopover(): boolean {
    const probe = document.createElement("div");
    probe.setAttribute("popover", "hint");
    return "popover" in probe && (probe as HTMLElement & { popover: string }).popover === "hint";
}

/**
 * Finds the interactive trigger button associated with a breakdown popover element.
 *
 * @param popoverEl - Popover element whose `id` is referenced by a trigger.
 * @returns Matching trigger element, or `null` if none is found.
 */
function findTriggerForPopover(popoverEl: HTMLElement): HTMLElement | null {
    if (!popoverEl.id) {
        return null;
    }

    const escaped = CSS.escape(popoverEl.id);
    return document.querySelector<HTMLElement>(
        `[popovertarget="${escaped}"], [interestfor="${escaped}"]`
    );
}

/**
 * Synchronizes `aria-expanded` on all triggers pointing at a toggled breakdown popover.
 *
 * @param popoverEl - Popover element whose open state changed.
 * @param isOpen - Whether the popover is now open.
 */
function syncTriggerExpandedState(popoverEl: HTMLElement, isOpen: boolean): void {
    if (!popoverEl.id) {
        return;
    }

    const escaped = CSS.escape(popoverEl.id);
    const triggers = document.querySelectorAll<HTMLElement>(
        `[popovertarget="${escaped}"], [interestfor="${escaped}"]`
    );
    for (const trigger of triggers) {
        trigger.setAttribute("aria-expanded", String(isOpen));
    }
}

/**
 * Positions a breakdown popover relative to its trigger when CSS Anchor Positioning
 * (`position-area: block-end`) is unavailable (e.g. Firefox).
 *
 * @param popoverEl - Breakdown popover being opened.
 */
function positionFallbackPopover(popoverEl: HTMLElement): void {
    const trigger = findTriggerForPopover(popoverEl);
    if (!trigger) {
        return;
    }

    const rect = trigger.getBoundingClientRect();
    const estimatedWidth = 236;
    const estimatedHeight = 190;

    let left = rect.left;
    if (left + estimatedWidth > window.innerWidth - VIEWPORT_PADDING_PX) {
        left = Math.max(VIEWPORT_PADDING_PX, window.innerWidth - estimatedWidth - VIEWPORT_PADDING_PX);
    }
    left = Math.max(VIEWPORT_PADDING_PX, left);

    let top = rect.bottom + 6;
    if (top + estimatedHeight > window.innerHeight - VIEWPORT_PADDING_PX) {
        top = Math.max(VIEWPORT_PADDING_PX, rect.top - estimatedHeight - 6);
    }

    popoverEl.style.position = "fixed";
    popoverEl.style.inset = "auto";
    popoverEl.style.margin = "0";
    popoverEl.style.left = `${Math.round(left)}px`;
    popoverEl.style.top = `${Math.round(top)}px`;
}

/**
 * Clears inline fallback positioning styles once a breakdown popover closes.
 *
 * @param popoverEl - Breakdown popover being closed.
 */
function clearFallbackPosition(popoverEl: HTMLElement): void {
    popoverEl.style.removeProperty("position");
    popoverEl.style.removeProperty("inset");
    popoverEl.style.removeProperty("margin");
    popoverEl.style.removeProperty("left");
    popoverEl.style.removeProperty("top");
}

/* --- Public API --------------------------------------------------------------------- */

/**
 * Returns `true` if a rating breakdown popover was dismissed within the current pointer
 * interaction window, preventing mobile light-dismiss taps from activating a card underneath.
 *
 * @returns `true` when card click handlers should ignore a click-through event.
 */
export function wasRatingPopoverJustDismissed(): boolean {
    if (!browser) {
        return false;
    }
    return performance.now() - lastDismissedAt < DISMISS_GUARD_MS;
}

/**
 * Initializes progressive-enhancement support for rating breakdown `popover="hint"` toggletips:
 * conditionally loads polyfills only where missing, promotes `hint` to `auto` on unsupported
 * engines (e.g. Safari), tethers popovers when CSS Anchor Positioning is unsupported, and keeps
 * `aria-expanded` in sync via a capturing `toggle` listener.
 */
export function initHintPopovers(): void {
    if (!browser || initialized) {
        return;
    }
    initialized = true;

    const supportsHint = supportsNativeHintPopover();
    const supportsAnchorArea =
        typeof CSS !== "undefined" &&
        typeof CSS.supports === "function" &&
        CSS.supports("position-area: block-end");

    /* --- Conditionally load polyfills only when native APIs are absent -------------- */

    if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
        void import("@oddbird/popover-polyfill");
    }

    if (!("interestForElement" in HTMLButtonElement.prototype)) {
        void import("interestfor");
    }

    /* --- Capturing beforetoggle listener (safari hint fallback + positioning) ------- */

    document.addEventListener(
        "beforetoggle",
        (event: Event) => {
            const target = event.target;
            if (!(target instanceof HTMLElement) || !target.classList.contains(POPOVER_CLASS)) {
                return;
            }

            const toggleEvent = event as ToggleEvent;
            if (toggleEvent.newState === "open") {
                // Promote `hint` to `auto` on browsers without native hint support so click/tap light-dismiss works.
                if (!supportsHint && target.getAttribute("popover") === "hint") {
                    target.setAttribute("popover", "auto");
                }

                if (!supportsAnchorArea) {
                    positionFallbackPopover(target);
                }
            } else if (toggleEvent.newState === "closed") {
                lastDismissedAt = performance.now();
                if (!supportsAnchorArea) {
                    clearFallbackPosition(target);
                }
            }
        },
        true
    );

    /* --- Capturing toggle listener (sync aria-expanded with popover state) ---------- */

    document.addEventListener(
        "toggle",
        (event: Event) => {
            const target = event.target;
            if (!(target instanceof HTMLElement) || !target.classList.contains(POPOVER_CLASS)) {
                return;
            }

            const toggleEvent = event as ToggleEvent;
            syncTriggerExpandedState(target, toggleEvent.newState === "open");
        },
        true
    );
}
