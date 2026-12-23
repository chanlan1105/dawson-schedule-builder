<script lang="ts">
    import { tick } from "svelte";
    import { type DialogQueueItem, getActiveDialog, resolveActiveDialog } from "$lib/state/dialogs.svelte";

    const CLOSE_FALLBACK_MS = 320;

    let activeDialog = $derived(getActiveDialog());
    let displayedDialog = $state<DialogQueueItem | null>(null);
    let isOpen = $state(false);
    let isClosing = $state(false);
    let promptValue = $state("");

    let pendingResult: boolean | string | null | undefined;
    let closeTimer: ReturnType<typeof setTimeout> | undefined;

    let alertOkEl: HTMLButtonElement | undefined = $state();
    let confirmYesEl: HTMLButtonElement | undefined = $state();
    let promptInputEl: HTMLInputElement | undefined = $state();

    // Mirror the head of the FIFO queue into displayedDialog while idle.
    $effect(() => {
        const nextDialog = activeDialog;
        if (nextDialog && !displayedDialog && !isClosing) {
            displayedDialog = nextDialog;
            if (nextDialog.kind === "prompt") {
                promptValue = nextDialog.defaultValue;
            }
        }
    });

    // Separate enter animation & focus so updating displayedDialog cannot cancel rAF.
    $effect(() => {
        const dialog = displayedDialog;
        if (!dialog || isClosing) {
            return;
        }

        const frameId = requestAnimationFrame(() => {
            isOpen = true;
        });

        void tick().then(() => {
            if (dialog.kind === "alert") {
                alertOkEl?.focus();
            } else if (dialog.kind === "confirm") {
                confirmYesEl?.focus();
            } else if (dialog.kind === "prompt") {
                promptInputEl?.focus();
                promptInputEl?.select();
            }
        });

        return () => cancelAnimationFrame(frameId);
    });

    /**
     * Completes closing the active dialog and releases the FIFO queue for the next item.
     */
    function finishClose(): void {
        if (!isClosing) {
            return;
        }

        if (closeTimer) {
            clearTimeout(closeTimer);
            closeTimer = undefined;
        }

        const result = pendingResult;
        pendingResult = undefined;
        displayedDialog = null;
        isClosing = false;
        resolveActiveDialog(result);
    }

    /**
     * Begins the slide-up close animation before resolving the active dialog.
     *
     * @param result - Resolution payload matching the active dialog kind.
     */
    function closeDialog(result?: boolean | string | null): void {
        if (!displayedDialog || isClosing) {
            return;
        }

        pendingResult = result;
        isClosing = true;
        isOpen = false;

        // Fallback ensures the queue advances even when transitions are disabled or skipped.
        closeTimer = setTimeout(finishClose, CLOSE_FALLBACK_MS);
    }

    /**
     * Handles the end of the dialog slide transition during dismissal.
     *
     * @param event - Transition end event from the modal dialog element.
     */
    function handleDialogTransitionEnd(event: TransitionEvent): void {
        if (event.target === event.currentTarget && event.propertyName === "transform" && isClosing) {
            finishClose();
        }
    }

    /**
     * Submits the active prompt dialog, returning `null` for whitespace-only input.
     */
    function submitPrompt(): void {
        const trimmed = promptValue.trim();
        closeDialog(trimmed.length === 0 ? null : promptValue);
    }

    /**
     * Handles Escape dismissal and Enter submission for the active dialog.
     *
     * @param event - Window keydown event.
     */
    function handleWindowKeydown(event: KeyboardEvent): void {
        const dialog = displayedDialog;
        if (!dialog || isClosing) {
            return;
        }

        if (event.key === "Escape") {
            event.preventDefault();
            if (dialog.kind === "alert") {
                closeDialog();
            } else {
                closeDialog(false);
            }
        }
    }

    /**
     * Handles Enter inside the prompt text input.
     *
     * @param event - Input keydown event.
     */
    function handlePromptKeydown(event: KeyboardEvent): void {
        if (event.key === "Enter") {
            event.preventDefault();
            submitPrompt();
        }
    }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#if displayedDialog}
    <div
        class={["modal fade d-block dialog-queue-modal", { show: isOpen }]}
        tabindex="-1"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-queue-title"
    >
        <div class="modal-dialog" ontransitionend={handleDialogTransitionEnd}>
            <div class="modal-content">
                <div class="modal-body">
                    <h4 id="dialog-queue-title" class="mb-2">This page says</h4>

                    {#each displayedDialog.paragraphs as paragraph, index (index)}
                        <p class={index === displayedDialog.paragraphs.length - 1 ? "mb-3" : "mb-2"}>{paragraph}</p>
                    {/each}

                    {#if displayedDialog.kind === "alert"}
                        <div class="text-end">
                            <button
                                bind:this={alertOkEl}
                                type="button"
                                class="btn btn-primary btn-sm dialog-ok-btn"
                                onclick={() => closeDialog()}
                            >
                                OK
                            </button>
                        </div>
                    {:else if displayedDialog.kind === "confirm"}
                        <div class="text-end">
                            <button
                                bind:this={confirmYesEl}
                                type="button"
                                class="btn btn-success btn-sm"
                                onclick={() => closeDialog(true)}
                            >
                                {displayedDialog.yesLabel}
                            </button>
                            <button
                                type="button"
                                class="btn btn-outline-danger btn-sm ms-2"
                                onclick={() => closeDialog(false)}
                            >
                                {displayedDialog.noLabel}
                            </button>
                        </div>
                    {:else}
                        <input
                            bind:this={promptInputEl}
                            bind:value={promptValue}
                            type="text"
                            class="form-control form-control-sm mt-2 mb-3"
                            placeholder={displayedDialog.placeholder}
                            onkeydown={handlePromptKeydown}
                        />
                        <div class="text-end">
                            <button
                                type="button"
                                class="btn btn-success btn-sm"
                                onclick={submitPrompt}
                            >
                                {displayedDialog.okLabel}
                            </button>
                            <button
                                type="button"
                                class="btn btn-outline-danger btn-sm ms-2"
                                onclick={() => closeDialog(false)}
                            >
                                {displayedDialog.cancelLabel}
                            </button>
                        </div>
                    {/if}
                </div>
            </div>
        </div>
    </div>
{/if}
