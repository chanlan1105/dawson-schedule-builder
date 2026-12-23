<script lang="ts">
    import Icon from "$lib/components/layout/Icon.svelte";
    import { BUBBLE_COLORS } from "$lib/constants/config";
    import type { BubbleColor } from "$lib/types/schedule";

    interface Props {
        currentColor: BubbleColor;
        courseTitle: string;
        onSelectColor: (color: BubbleColor) => void;
    }

    let { currentColor, courseTitle, onSelectColor }: Props = $props();

    let open = $state(false);
    let containerEl: HTMLDivElement | undefined = $state();

    /**
     * Toggles the colour picker popover open or closed.
     */
    function toggleOpen(): void {
        open = !open;
    }

    /**
     * Applies the chosen swatch colour and closes the popover.
     *
     * @param color - Selected palette colour name.
     */
    function chooseColor(color: BubbleColor): void {
        onSelectColor(color);
        open = false;
    }

    /**
     * Closes the popover when clicking outside its container.
     *
     * @param event - Window click event.
     */
    function handleWindowClick(event: MouseEvent): void {
        if (!open || !containerEl) {
            return;
        }
        const target = event.target as Node | null;
        if (target && !containerEl.contains(target)) {
            open = false;
        }
    }

    /**
     * Closes the popover when pressing Escape.
     *
     * @param event - Window keydown event.
     */
    function handleWindowKeydown(event: KeyboardEvent): void {
        if (open && event.key === "Escape") {
            open = false;
        }
    }
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleWindowKeydown} />

<div class="colour-picker-anchor" bind:this={containerEl}>
    <button
        type="button"
        class="course-colour"
        style={`background-color: var(--bubble-${currentColor});`}
        title="Change colour"
        aria-label={`Change colour for ${courseTitle}`}
        aria-expanded={open}
        onclick={toggleOpen}
    >
        <Icon name="format_color_fill" />
    </button>

    {#if open}
        <div class="popover bs-popover-top colour-popover" role="dialog" aria-label="Choose course colour">
            <div class="popover-body p-2">
                <div class="course-colour-options">
                    {#each BUBBLE_COLORS as color (color)}
                        <button
                            type="button"
                            style={`background-color: var(--bubble-${color});`}
                            title={color}
                            aria-label={`Set colour to ${color}`}
                            aria-pressed={color === currentColor}
                            onclick={() => chooseColor(color)}
                        >
                            {#if color === currentColor}
                                <Icon name="check" />
                            {/if}
                        </button>
                    {/each}
                </div>
            </div>
        </div>
    {/if}
</div>

<style>
    .colour-picker-anchor {
        position: relative;
        display: inline-block;
    }

    .colour-popover {
        position: absolute;
        bottom: calc(100% + 0.5rem);
        right: 0;
        z-index: 1060;
        background-color: #fff;
        border: 1px solid rgba(0, 0, 0, 0.2);
        border-radius: 0.3rem;
        width: max-content;
    }
</style>
