<script lang="ts">
    import Icon from "$lib/components/layout/Icon.svelte";
    import type { CalendarBubble } from "$lib/state/schedule.svelte";

    interface Props {
        bubble: CalendarBubble;
        mode?: "main" | "preview" | "stub";
        onDelete?: (courseKey: string) => void;
    }

    let { bubble, mode = "main", onDelete }: Props = $props();

    /**
     * Triggers deletion confirmation for this bubble's owning course.
     *
     * @param event - Click event on the delete button.
     */
    function handleDeleteClick(event: MouseEvent): void {
        event.stopPropagation();
        onDelete?.(bubble.courseKey);
    }
</script>

<div
    class={[
        "course-bubble",
        `course-bubble-${bubble.color}`,
        { preview: mode === "preview" }
    ]}
>
    {#if mode === "main"}
        <button
            type="button"
            class="course-delete"
            title="Remove course"
            aria-label={`Remove ${bubble.title}`}
            onclick={handleDeleteClick}
        >
            <Icon name="clear" />
        </button>
    {/if}

    <div class="course-title">{bubble.title}</div>

    {#if mode !== "stub"}
        {#if bubble.codeLabel}
            <div class="course-code">{bubble.codeLabel}</div>
        {/if}
        {#if bubble.teacher}
            <div class="course-teacher">{bubble.teacher}</div>
        {/if}
    {/if}
</div>
