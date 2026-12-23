<script lang="ts">
    import Icon from "$lib/components/layout/Icon.svelte";
    import type { RegularTimeslot } from "$lib/types/timetable";
    import {
        INTENSIVE_SCHEDULE_DESCRIPTION,
        splitNoteLines,
        type SectionOptionItem
    } from "$lib/utils/search";
    import { formatTimeslotLabel } from "$lib/utils/time";

    interface Props {
        item: SectionOptionItem;
        isComplementary: boolean;
        active: boolean;
        onActivate: (item: SectionOptionItem) => void;
        onConfirmAdd: (item: SectionOptionItem) => void;
        onCancel: () => void;
    }

    let {
        item,
        isComplementary,
        active,
        onActivate,
        onConfirmAdd,
        onCancel
    }: Props = $props();

    let showTitleRow = $derived(Boolean(item.section.title) || isComplementary);
    let titleText = $derived(item.section.title ?? item.courseName);
    let sectionText = $derived(
        isComplementary ? `${item.courseCode} sect. ${item.section.ID}` : item.section.ID
    );
    let scheduleLines = $derived(
        item.section.intensive
            ? []
            : (item.section.schedule as RegularTimeslot[]).map((slot) => formatTimeslotLabel(slot))
    );
    let noteLines = $derived(item.section.note ? splitNoteLines(item.section.note) : []);

    /**
     * Activates the card when inactive.
     */
    function handleCardClick(): void {
        if (!active) {
            onActivate(item);
        }
    }

    /**
     * Supports activating an inactive card via Enter or Space key.
     *
     * @param event - Keydown event on the card container.
     */
    function handleCardKeydown(event: KeyboardEvent): void {
        if (!active && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            onActivate(item);
        }
    }

    /**
     * Confirms adding this section without re-triggering card activation.
     *
     * @param event - Click event on the `Add course` button.
     */
    function handleAddClick(event: MouseEvent): void {
        event.stopPropagation();
        onConfirmAdd(item);
    }

    /**
     * Cancels active preview without re-triggering card activation.
     *
     * @param event - Click event on the `Cancel` button.
     */
    function handleCancelClick(event: MouseEvent): void {
        event.stopPropagation();
        onCancel();
    }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
    class={["card", { intensive: Boolean(item.section.intensive), active }]}
    role={active ? undefined : "button"}
    tabindex={active ? undefined : 0}
    onclick={handleCardClick}
    onkeydown={handleCardKeydown}
>
    <div class="card-body p-2">
        {#if showTitleRow}
            <Icon name="article" />
            <p class="course-option-title">{titleText}</p>
        {/if}

        <Icon name="person_outline" />
        <p class="course-option-teacher">Teacher: {item.section.teacher}</p>

        <Icon name="tag" />
        <p class="course-option-section">Section: {sectionText}</p>

        <Icon name="schedule" />
        <p class="course-option-schedule">
            {#if item.section.intensive}
                {INTENSIVE_SCHEDULE_DESCRIPTION}
            {:else}
                {#each scheduleLines as line, idx (idx)}
                    {#if idx > 0}<br />{/if}{line}
                {/each}
            {/if}
        </p>

        {#if noteLines.length > 0}
            <Icon name="notes" />
            <p class="course-option-note">
                {#each noteLines as line, idx (idx)}
                    {#if idx > 0}<br />{/if}{line}
                {/each}
            </p>
        {/if}
    </div>

    {#if active}
        <div class="course-confirm-btns text-center">
            <p class="mb-2">Are you sure you want to add this course? You can always remove it later.</p>
            <div class="btn-group btn-group-sm" role="group" aria-label="Confirm adding course">
                <button type="button" class="btn btn-success" onclick={handleAddClick}>Add course</button>
                <button type="button" class="btn btn-danger" onclick={handleCancelClick}>Cancel</button>
            </div>
        </div>
    {/if}
</div>
