/* --- Types -------------------------------------------------------------------------- */

/**
 * Zero-based step index for the 6-step guided tutorial.
 */
export type TutorialStep = 0 | 1 | 2 | 3 | 4 | 5;

/* --- Reactive State ----------------------------------------------------------------- */

let tutorialRunning = $state<boolean>(false);
let tutorialStep = $state<TutorialStep>(0);
let showLegacyColourCallout = $state<boolean>(false);

let colourCalloutTimer: ReturnType<typeof setTimeout> | undefined;

/* --- Getters ------------------------------------------------------------------------ */

/** Returns `true` while the guided tutorial is active. */
export function getTutorialRunning(): boolean {
    return tutorialRunning;
}

/** Returns the active step index (`0`–`5`) of the guided tutorial. */
export function getTutorialStep(): TutorialStep {
    return tutorialStep;
}

/** Returns `true` while the legacy 12-second colour feature callout popover is visible. */
export function getShowLegacyColourCallout(): boolean {
    return showLegacyColourCallout;
}

/* --- Actions ------------------------------------------------------------------------ */

/**
 * Starts the 6-step guided tutorial at Step 0 and dismisses any active colour callout.
 */
export function startTutorial(): void {
    if (tutorialRunning) {
        return;
    }

    clearLegacyColourCallout();
    tutorialRunning = true;
    tutorialStep = 0;

    if (typeof document !== "undefined") {
        document.getElementById("course")?.focus();
    }
}

/**
 * Moves the tutorial directly to the given step while running.
 *
 * @param step - Target tutorial step (`0`–`5`).
 */
export function setTutorialStep(step: TutorialStep): void {
    if (!tutorialRunning) {
        return;
    }
    tutorialStep = step;
}

/**
 * Advances the tutorial from `expectedStep` to `nextStep` only if currently on `expectedStep`.
 *
 * @param expectedStep - Step that must currently be active.
 * @param nextStep - Step to transition into.
 */
export function advanceTutorialFrom(expectedStep: TutorialStep, nextStep: TutorialStep): void {
    if (tutorialRunning && tutorialStep === expectedStep) {
        tutorialStep = nextStep;
    }
}

/**
 * Ends the guided tutorial and resets the step counter.
 */
export function finishTutorial(): void {
    tutorialRunning = false;
    tutorialStep = 0;
}

/**
 * Displays the legacy "New! Customize the colours" callout popover for 12 seconds,
 * then hides it and invokes `onExpire` so the caller can persist `seenColour`.
 *
 * @param onExpire - Callback executed when the 12-second callout completes.
 */
export function triggerLegacyColourCallout(onExpire: () => void): void {
    clearLegacyColourCallout();
    showLegacyColourCallout = true;

    colourCalloutTimer = setTimeout(() => {
        showLegacyColourCallout = false;
        colourCalloutTimer = undefined;
        onExpire();
    }, 12000);
}

/**
 * Hides the legacy colour callout popover and cancels its auto-dismiss timer.
 */
export function clearLegacyColourCallout(): void {
    if (colourCalloutTimer) {
        clearTimeout(colourCalloutTimer);
        colourCalloutTimer = undefined;
    }
    showLegacyColourCallout = false;
}
