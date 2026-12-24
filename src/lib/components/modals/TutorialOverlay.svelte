<script lang="ts">
    import { onDestroy, tick } from "svelte";
    import {
        finishTutorial,
        getShowLegacyColourCallout,
        getTutorialRunning,
        getTutorialStep,
        setTutorialStep,
        type TutorialStep
    } from "$lib/state/tutorial.svelte";

    type Placement = "top" | "bottom" | "right" | "left";

    interface PopoverConfig {
        key: string;
        selector: string;
        title: string;
        paragraphs: string[];
        preferredPlacement: Placement;
        topOffset?: number;
        buttonLabel?: string;
        onButtonClick?: () => void;
    }

    const VIEWPORT_MARGIN = 8;
    const TARGET_OFFSET = 10;
    const SECTION_TOP_OFFSET = 16;
    const SLIDE_DURATION_MS = 350;

    let tutorialRunning = $derived(getTutorialRunning());
    let tutorialStep = $derived(getTutorialStep());
    let showLegacyCallout = $derived(getShowLegacyColourCallout());

    let popoverEl: HTMLDivElement | undefined = $state();
    let positionStyle = $state("transform: translate3d(-9999px, -9999px, 0);");
    let activePlacement = $state<Placement>("bottom");
    let visible = $state(false);
    let isSliding = $state(false);

    let hasPositioned = false;
    let previousConfigKey = "";
    let slideTimer: ReturnType<typeof setTimeout> | undefined;

    let activeConfig = $derived.by((): PopoverConfig | null => {
        if (tutorialRunning) {
            return getStepConfig(tutorialStep);
        }

        if (showLegacyCallout) {
            return {
                key: "legacy-colour",
                selector: "#schedule-courses-header",
                title: "New! Customize the colours",
                paragraphs: ["You can now customize the colour of each of your courses from this menu"],
                preferredPlacement: "top"
            };
        }

        return null;
    });

    /**
     * Returns copy, target selector, placement, and optional CTA for a given tutorial step.
     *
     * @param step - Active zero-based tutorial step index.
     * @returns Popover configuration object.
     */
    function getStepConfig(step: TutorialStep): PopoverConfig {
        switch (step) {
            case 0:
                return {
                    key: "step-0",
                    selector: "#course",
                    title: "Tutorial",
                    paragraphs: [
                        'Start by typing the name of a course or its code. Then select your course from the dropdown menu. Tip: Searching for a complementary course? Type "Complementary".'
                    ],
                    preferredPlacement: "right"
                };
            case 1:
                return {
                    key: "step-1",
                    selector: "#course-search-day",
                    title: "Tutorial",
                    paragraphs: ["Select a search option to filter through the available sections of the course."],
                    preferredPlacement: "top"
                };
            case 2:
                return {
                    key: "step-2",
                    selector: "#course-options",
                    title: "Tutorial",
                    paragraphs: ["Select a section to add the course to your schedule."],
                    preferredPlacement: "right",
                    topOffset: SECTION_TOP_OFFSET
                };
            case 3:
                return {
                    key: "step-3",
                    selector: "#schedule-main .course-bubble",
                    title: "Tutorial",
                    paragraphs: [
                        "You can remove this course by hovering or tapping and clicking on the X in the top right corner."
                    ],
                    preferredPlacement: "right",
                    buttonLabel: "Next",
                    onButtonClick: () => setTutorialStep(4)
                };
            case 4:
                return {
                    key: "step-4",
                    selector: "#schedule-courses-header",
                    title: "Tutorial",
                    paragraphs: ["Scroll down: Customize the colour of the course bubble here."],
                    preferredPlacement: "top",
                    buttonLabel: "Next",
                    onButtonClick: () => setTutorialStep(5)
                };
            case 5:
                return {
                    key: "step-5",
                    selector: "#navbar-menu",
                    title: "Tutorial",
                    paragraphs: [
                        "If your browser cookies are enabled, your schedule will be saved on this device. You can clear it from this menu.",
                        "You can also export or print your schedule."
                    ],
                    preferredPlacement: "left",
                    buttonLabel: "Finish",
                    onButtonClick: () => finishTutorial()
                };
        }
    }

    /**
     * Clamps a numeric coordinate within `[min, max]`.
     *
     * @param value - Unclamped value.
     * @param min - Minimum allowed coordinate.
     * @param max - Maximum allowed coordinate.
     * @returns Clamped value.
     */
    function clamp(value: number, min: number, max: number): number {
        return Math.min(Math.max(value, min), Math.max(min, max));
    }

    /**
     * Clears the active slide transition state and fallback timer.
     */
    function endSlide(): void {
        if (slideTimer) {
            clearTimeout(slideTimer);
            slideTimer = undefined;
        }
        isSliding = false;
    }

    /**
     * Ends sliding cleanly once the transform transition finishes.
     *
     * @param event - Transition end event on the popover element.
     */
    function handleTransitionEnd(event: TransitionEvent): void {
        if (event.target === event.currentTarget && event.propertyName === "transform") {
            endSlide();
        }
    }

    /**
     * Computes fixed viewport-bounded popover coordinates relative to the target element.
     */
    function updatePosition(): void {
        const config = activeConfig;
        if (!config || !popoverEl) {
            visible = false;
            hasPositioned = false;
            endSlide();
            return;
        }

        const target = document.querySelector(config.selector) as HTMLElement | null;
        if (!target) {
            visible = false;
            hasPositioned = false;
            endSlide();
            return;
        }

        const targetRect = target.getBoundingClientRect();
        const popWidth = popoverEl.offsetWidth;
        const popHeight = popoverEl.offsetHeight;
        const vw = window.innerWidth;
        const vh = window.innerHeight;

        let placement: Placement = config.preferredPlacement;

        // Flip to the opposite side when the preferred side lacks room inside the viewport.
        if (placement === "right" && targetRect.right + TARGET_OFFSET + popWidth > vw - VIEWPORT_MARGIN) {
            placement = "bottom";
        } else if (placement === "left" && targetRect.left - TARGET_OFFSET - popWidth < VIEWPORT_MARGIN) {
            placement = "bottom";
        } else if (placement === "top" && targetRect.top - TARGET_OFFSET - popHeight < VIEWPORT_MARGIN) {
            placement = "bottom";
        }

        let top = 0;
        let left = 0;

        switch (placement) {
            case "top":
                top = targetRect.top - popHeight - TARGET_OFFSET;
                left = targetRect.left + (targetRect.width - popWidth) / 2;
                break;
            case "bottom":
                top = targetRect.bottom + TARGET_OFFSET;
                left = targetRect.left + (targetRect.width - popWidth) / 2;
                break;
            case "right":
                top =
                    config.topOffset !== undefined
                        ? targetRect.top + config.topOffset
                        : targetRect.top + (targetRect.height - popHeight) / 2;
                left = targetRect.right + TARGET_OFFSET;
                break;
            case "left":
                top =
                    config.topOffset !== undefined
                        ? targetRect.top + config.topOffset
                        : targetRect.top + (targetRect.height - popHeight) / 2;
                left = targetRect.left - popWidth - TARGET_OFFSET;
                break;
        }

        const clampedLeft = Math.round(clamp(left, VIEWPORT_MARGIN, vw - popWidth - VIEWPORT_MARGIN));
        const clampedTop = Math.round(clamp(top, VIEWPORT_MARGIN, vh - popHeight - VIEWPORT_MARGIN));

        activePlacement = placement;
        positionStyle = `transform: translate3d(${clampedLeft}px, ${clampedTop}px, 0);`;
        visible = true;
        hasPositioned = true;
    }

    // Recompute position whenever the active step/callout changes or layout shifts.
    $effect(() => {
        const config = activeConfig;
        if (!config) {
            visible = false;
            hasPositioned = false;
            previousConfigKey = "";
            endSlide();
            return;
        }

        const stepChanged = config.key !== previousConfigKey;
        previousConfigKey = config.key;

        let disposed = false;
        let rafId = 0;
        // Sticky per-effect so a concurrent ResizeObserver cannot swallow a step-change slide.
        let pendingSlide = false;

        const scheduleUpdate = (allowSlide: boolean): void => {
            if (disposed) {
                return;
            }
            if (allowSlide) {
                pendingSlide = true;
            }
            cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
                // Only slide when transitioning between already-visible steps, not on initial mount or scroll.
                if (pendingSlide && hasPositioned) {
                    isSliding = true;
                    if (slideTimer) {
                        clearTimeout(slideTimer);
                    }
                    slideTimer = setTimeout(endSlide, SLIDE_DURATION_MS + 50);
                }
                pendingSlide = false;
                updatePosition();
            });
        };

        void tick().then(() => scheduleUpdate(stepChanged));

        const onScrollOrResize = (): void => {
            endSlide();
            scheduleUpdate(false);
        };
        const onBodyResize = (): void => scheduleUpdate(false);

        window.addEventListener("resize", onScrollOrResize);
        window.addEventListener("scroll", onScrollOrResize, true);

        const resizeObserver = new ResizeObserver(onBodyResize);
        resizeObserver.observe(document.body);

        return () => {
            disposed = true;
            cancelAnimationFrame(rafId);
            window.removeEventListener("resize", onScrollOrResize);
            window.removeEventListener("scroll", onScrollOrResize, true);
            resizeObserver.disconnect();
        };
    });

    onDestroy(endSlide);
</script>

{#if activeConfig}
    <div
        bind:this={popoverEl}
        class={[
            "popover fade show tutorial-popover",
            `bs-popover-${activePlacement}`,
            { "tutorial-hidden": !visible, "tutorial-slide": isSliding }
        ]}
        style={positionStyle}
        role="tooltip"
        aria-live="polite"
        ontransitionend={handleTransitionEnd}
    >
        <h3 class="popover-header">{activeConfig.title}</h3>
        <div class="popover-body">
            {#each activeConfig.paragraphs as paragraph, index (index)}
                <p class={index === activeConfig.paragraphs.length - 1 && !activeConfig.buttonLabel ? "mb-0" : "mb-1"}>
                    {paragraph}
                </p>
            {/each}
            {#if activeConfig.buttonLabel && activeConfig.onButtonClick}
                <button
                    type="button"
                    class="btn btn-link btn-sm p-0 mt-1"
                    onclick={activeConfig.onButtonClick}
                >
                    {activeConfig.buttonLabel}
                </button>
            {/if}
        </div>
    </div>
{/if}

<style>
    .tutorial-popover {
        position: fixed;
        top: 0;
        left: 0;
        z-index: 1080;
        max-width: 276px;
        width: max-content;
        background-color: #fff;
    }

    @media (prefers-reduced-motion: no-preference) {
        .tutorial-popover.tutorial-slide {
            transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
            will-change: transform;
        }
    }

    .tutorial-hidden {
        visibility: hidden;
        opacity: 0;
    }
</style>
