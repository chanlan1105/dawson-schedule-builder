<script lang="ts">
    import Icon from "$lib/components/layout/Icon.svelte";
    import ModalShell from "$lib/components/modals/ModalShell.svelte";
    import CalendarGrid from "$lib/components/schedule/CalendarGrid.svelte";
    import { getActiveDialog, showAlert, showConfirm } from "$lib/state/dialogs.svelte";
    import {
        deleteSavedSchedule,
        ensureSectionsCached,
        getGridEndMinutesForSchedule,
        getSavedSchedules,
        getStubBubblesForSchedule,
        isCustomEntry,
        loadSavedSchedule
    } from "$lib/state/schedule.svelte";
    import { GRID_DEFAULT_END_MINUTES } from "$lib/utils/time";

    interface Props {
        open: boolean;
        onClose: () => void;
    }

    let { open, onClose }: Props = $props();

    let isLoading = $state(false);
    let selectedName = $state("");

    let savedSchedules = $derived(getSavedSchedules());
    let selectedEntry = $derived(savedSchedules.find((item) => item.n === selectedName) ?? null);
    let previewBubbles = $derived(selectedEntry ? getStubBubblesForSchedule(selectedEntry.s) : []);
    let previewEndMinutes = $derived(
        selectedEntry ? getGridEndMinutesForSchedule(selectedEntry.s) : GRID_DEFAULT_END_MINUTES
    );

    // Fetch uncached catalog sections for all saved schedules whenever the modal opens.
    $effect(() => {
        if (!open) {
            return;
        }

        let cancelled = false;
        selectedName = "";
        isLoading = true;

        const requestMap: Record<string, number[]> = {};
        for (const saved of getSavedSchedules()) {
            for (const [courseCode, entry] of Object.entries(saved.s)) {
                if (isCustomEntry(entry)) {
                    continue;
                }
                const sectionId = Number(entry.s);
                if (!requestMap[courseCode]) {
                    requestMap[courseCode] = [sectionId];
                } else if (!requestMap[courseCode].includes(sectionId)) {
                    requestMap[courseCode].push(sectionId);
                }
            }
        }

        void (async () => {
            try {
                if (Object.keys(requestMap).length > 0) {
                    await ensureSectionsCached(requestMap);
                }
            } catch (error) {
                console.error("Failed to fetch saved schedule sections:", error);
                if (!cancelled) {
                    void showAlert("There was an error loading your saved schedules. Please try again later.");
                    onClose();
                }
            } finally {
                if (!cancelled) {
                    isLoading = false;
                }
            }
        })();

        return () => {
            cancelled = true;
        };
    });

    /**
     * Confirms and deletes the currently selected saved schedule.
     */
    async function handleDelete(): Promise<void> {
        if (!selectedEntry) {
            return;
        }

        const confirmed = await showConfirm("Are you sure you want to delete this saved schedule?");
        if (!confirmed) {
            return;
        }

        deleteSavedSchedule(selectedEntry.n);
        selectedName = "";

        if (getSavedSchedules().length === 0) {
            onClose();
        }
    }

    /**
     * Replaces the active schedule with a deep clone of the selected saved schedule.
     */
    function handleLoad(): void {
        if (!selectedEntry) {
            return;
        }

        loadSavedSchedule(selectedEntry.n);
        onClose();
    }

    /**
     * Closes the modal on Escape when open.
     *
     * @param event - Window keydown event.
     */
    function handleWindowKeydown(event: KeyboardEvent): void {
        if (open && !getActiveDialog() && event.key === "Escape") {
            event.preventDefault();
            onClose();
        }
    }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<ModalShell
    {open}
    id="load-schedule-modal"
    ariaLabelledBy="load-schedule-modal-title"
    dialogClass="modal-lg"
    onBackdropClick={onClose}
>
    <div class="modal-content">
                <div class="modal-header">
                    <h3 class="modal-title" id="load-schedule-modal-title">Select a schedule to load:</h3>
                </div>

                <div class="modal-body">
                    {#if isLoading}
                        <div id="load-schedule-loading">
                            Loading, please wait <span class="spinner-border spinner-border-sm" aria-hidden="true"></span>
                        </div>
                    {:else}
                        <select
                            class="form-select mb-2"
                            id="load-schedule-select"
                            aria-label="Saved schedule"
                            bind:value={selectedName}
                        >
                            <option value="" disabled>Select</option>
                            {#each savedSchedules as item (item.n)}
                                <option value={item.n}>{item.n}</option>
                            {/each}
                        </select>

                        <div id="load-schedule-container">
                            <CalendarGrid
                                bubbles={previewBubbles}
                                endMinutes={previewEndMinutes}
                                compact={true}
                            />
                        </div>
                    {/if}
                </div>

        <div class="modal-footer">
            <button type="button" class="btn btn-outline-danger" onclick={onClose}>
                Cancel
            </button>
            <button
                type="button"
                class="btn btn-danger d-inline-flex align-items-center gap-1"
                id="delete-saved-schedule-btn"
                disabled={!selectedEntry || isLoading}
                onclick={handleDelete}
            >
                <Icon name="delete" /> Delete saved schedule
            </button>
            <button
                type="button"
                class="btn btn-primary d-inline-flex align-items-center gap-1"
                id="load-saved-schedule-btn"
                disabled={!selectedEntry || isLoading}
                onclick={handleLoad}
            >
                <Icon name="file_upload" /> Load schedule
            </button>
        </div>
    </div>
</ModalShell>
