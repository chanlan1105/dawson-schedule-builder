<script lang="ts">
    import ModalShell from "$lib/components/modals/ModalShell.svelte";
    import { DEV_MESSAGE_COOKIE } from "$lib/constants/config";
    import type { AnnouncementConfig } from "$lib/types/timetable";

    interface Props {
        open: boolean;
        announcement: AnnouncementConfig;
        onClose: () => void;
    }

    let { open, announcement, onClose }: Props = $props();

    const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;

    let headingText = $derived(announcement.title?.trim() || "A message from the developer");

    /**
     * Dismisses the announcement for the current page load only.
     */
    function handleDismiss(): void {
        onClose();
    }

    /**
     * Stores a 7-day dismissal cookie and closes the announcement modal.
     */
    function handleDismissSevenDays(): void {
        document.cookie = `${DEV_MESSAGE_COOKIE}=true; Max-Age=${SEVEN_DAYS_SECONDS}; Path=/; SameSite=Lax`;
        onClose();
    }
</script>

<ModalShell {open} id="dev-message-modal" ariaLabelledBy="dev-message-modal-title" dialogClass="modal-lg">
    <div class="modal-content">
        <div class="modal-header">
            <h3 class="modal-title" id="dev-message-modal-title">{headingText}</h3>
        </div>

        <div class="modal-body">
            {#each announcement.paragraphs as paragraph, index (index)}
                <p>{paragraph}</p>
            {/each}
        </div>

        <div class="modal-footer">
            <button
                type="button"
                class="btn btn-secondary"
                id="dev-message-dismiss-btn"
                onclick={handleDismiss}
            >
                Dismiss
            </button>
            <button
                type="button"
                class="btn btn-primary"
                id="dev-message-dismiss-7-btn"
                onclick={handleDismissSevenDays}
            >
                Dismiss for 7 days
            </button>
        </div>
    </div>
</ModalShell>
