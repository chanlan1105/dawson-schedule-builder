<script lang="ts">
    import { type Snippet, untrack } from "svelte";

    interface Props {
        open: boolean;
        id: string;
        ariaLabelledBy: string;
        modalClass?: string;
        dialogClass?: string;
        onBackdropClick?: () => void;
        onAfterClose?: () => void;
        children: Snippet;
    }

    let {
        open,
        id,
        ariaLabelledBy,
        modalClass = "",
        dialogClass = "",
        onBackdropClick,
        onAfterClose,
        children
    }: Props = $props();

    const CLOSE_FALLBACK_MS = 320;
    const REDUCED_MOTION_CLOSE_MS = 120;

    let rendered = $state(false);
    let shown = $state(false);

    let closeTimer: ReturnType<typeof setTimeout> | undefined;
    let rafOuterId = 0;
    let rafInnerId = 0;

    /**
     * Checks whether the user prefers reduced motion.
     *
     * @returns `true` when reduced motion is preferred.
     */
    function prefersReducedMotion(): boolean {
        return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    /**
     * Cancels any queued enter animation frames or close fallback timer.
     */
    function clearPendingTimers(): void {
        if (closeTimer) {
            clearTimeout(closeTimer);
            closeTimer = undefined;
        }
        cancelAnimationFrame(rafOuterId);
        cancelAnimationFrame(rafInnerId);
        rafOuterId = 0;
        rafInnerId = 0;
    }

    /**
     * Unmounts the modal after its exit transition settles and notifies the parent.
     */
    function finishClose(): void {
        if (!rendered || open) {
            return;
        }

        clearPendingTimers();
        rendered = false;
        onAfterClose?.();
    }

    /**
     * Handles transition completion for the modal dialog or fade container during dismissal.
     *
     * @param event - Transition end event bubbling from the dialog or modal wrapper.
     */
    function handleTransitionEnd(event: TransitionEvent): void {
        if (open || !rendered) {
            return;
        }

        const expectedProperty = prefersReducedMotion() ? "opacity" : "transform";
        if (event.target === event.currentTarget && event.propertyName === expectedProperty) {
            finishClose();
        }
    }

    /**
     * Invokes `onBackdropClick` when clicking outside `.modal-dialog` while open.
     *
     * @param event - Click event on the modal wrapper.
     */
    function handleWrapperClick(event: MouseEvent): void {
        if (open && onBackdropClick && event.target === event.currentTarget) {
            onBackdropClick();
        }
    }

    // Drive mount/show/hide/unmount lifecycle so Bootstrap CSS fade and slide transitions run on both entry and exit.
    $effect(() => {
        const isOpen = open;
        // Untrack `rendered` so setting `rendered = true` does not re-run this effect and cancel the entry rAF.
        const currentlyRendered = untrack(() => rendered);

        if (isOpen) {
            clearPendingTimers();

            if (!currentlyRendered) {
                rendered = true;
                // Wait two frames so the browser paints the closed starting state before adding `.show`.
                rafOuterId = requestAnimationFrame(() => {
                    rafInnerId = requestAnimationFrame(() => {
                        shown = true;
                    });
                });
            } else {
                shown = true;
            }
        } else if (currentlyRendered) {
            clearPendingTimers();
            shown = false;

            const fallbackMs = prefersReducedMotion() ? REDUCED_MOTION_CLOSE_MS : CLOSE_FALLBACK_MS;
            closeTimer = setTimeout(finishClose, fallbackMs);
        }

        return () => {
            clearPendingTimers();
        };
    });
</script>

{#if rendered}
    <div class={["modal-backdrop fade modal-backdrop-static", { show: shown }]}></div>
    <div
        class={["modal fade d-block modal-open-layer", modalClass, { show: shown }]}
        {id}
        tabindex="-1"
        role="dialog"
        aria-modal="true"
        aria-labelledby={ariaLabelledBy}
        onclick={handleWrapperClick}
        onkeydown={() => {}}
        ontransitionend={handleTransitionEnd}
    >
        <div class={["modal-dialog", dialogClass]} ontransitionend={handleTransitionEnd}>
            {@render children()}
        </div>
    </div>
{/if}
