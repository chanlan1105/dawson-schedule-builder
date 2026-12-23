<script lang="ts">
    import { WEEKDAY_CODES, WEEKDAY_LABELS } from "$lib/constants/config";
    import type { CalendarBubble } from "$lib/state/schedule.svelte";
    import {
        formatMinutesLabel,
        generateTimeSlots,
        getBubbleRowSpan,
        getBubbleStartRow,
        type WeekdayCode
    } from "$lib/utils/time";
    import CourseBubble from "./CourseBubble.svelte";

    interface Props {
        bubbles: CalendarBubble[];
        previewBubbles?: CalendarBubble[];
        endMinutes: number;
        compact?: boolean;
        onDeleteCourse?: (courseKey: string) => void;
    }

    let {
        bubbles,
        previewBubbles = [],
        endMinutes,
        compact = false,
        onDeleteCourse
    }: Props = $props();

    const weekdays = WEEKDAY_CODES as readonly WeekdayCode[];

    let timeSlots = $derived(generateTimeSlots(endMinutes));
    let intervalCount = $derived(Math.max(1, timeSlots.length - 1));
    let compactHourLabels = $derived(timeSlots.filter((mins) => mins % 60 === 0));

    /**
     * Filters a bubble list to entries belonging to the requested weekday column.
     *
     * @param list - Bubble render models.
     * @param day - Target weekday code.
     * @returns Bubbles placed on `day`.
     */
    function bubblesForDay(list: CalendarBubble[], day: WeekdayCode): CalendarBubble[] {
        return list.filter((bubble) => bubble.day === day);
    }
</script>

<div class="schedule-container">
    <div class="schedule-header">
        <div>Time</div>
        {#each weekdays as day (day)}
            <div>{WEEKDAY_LABELS[day]}</div>
        {/each}
    </div>

    {#if compact}
        <div
            class="schedule-grid"
            id="load-schedule-main"
            style={`--grid-interval-count: ${intervalCount};`}
        >
            <div>
                {#each compactHourLabels as mins (mins)}
                    <div>{formatMinutesLabel(mins)}</div>
                {/each}
            </div>

            {#each weekdays as day (day)}
                <div>
                    {#each timeSlots as _, rowIndex (`rule-${day}-${rowIndex}`)}
                        <div style={`grid-column: 1; grid-row: ${rowIndex + 1};`}></div>
                    {/each}

                    {#each bubblesForDay(bubbles, day) as bubble (bubble.key)}
                        <div
                            class="bubble-cell"
                            style={`grid-column: 1; grid-row: ${getBubbleStartRow(bubble.startMinutes)} / span ${getBubbleRowSpan(bubble.startMinutes, bubble.endMinutes)};`}
                        >
                            <CourseBubble {bubble} mode="stub" />
                        </div>
                    {/each}
                </div>
            {/each}
        </div>
    {:else}
        <div id="schedule-overlay-parent">
            <div class="schedule-grid" id="schedule-main">
                <div>
                    {#each timeSlots as mins (mins)}
                        <div>{formatMinutesLabel(mins)}</div>
                    {/each}
                </div>

                {#each weekdays as day (day)}
                    <div>
                        {#each timeSlots as _, rowIndex (`rule-${day}-${rowIndex}`)}
                            <div style={`grid-column: 1; grid-row: ${rowIndex + 1};`}></div>
                        {/each}

                        {#each bubblesForDay(bubbles, day) as bubble (bubble.key)}
                            <div
                                class="bubble-cell"
                                style={`grid-column: 1; grid-row: ${getBubbleStartRow(bubble.startMinutes)} / span ${getBubbleRowSpan(bubble.startMinutes, bubble.endMinutes)};`}
                            >
                                <CourseBubble {bubble} mode="main" onDelete={onDeleteCourse} />
                            </div>
                        {/each}
                    </div>
                {/each}
            </div>

            <div class="schedule-grid schedule-preview-layer" id="schedule-preview" aria-hidden="true">
                <div>
                    {#each timeSlots as _ (`preview-spacer-${_}`)}
                        <div></div>
                    {/each}
                </div>

                {#each weekdays as day (day)}
                    <div>
                        {#each timeSlots as _, rowIndex (`preview-rule-${day}-${rowIndex}`)}
                            <div class="preview-rule-cell" style={`grid-column: 1; grid-row: ${rowIndex + 1};`}></div>
                        {/each}

                        {#each bubblesForDay(previewBubbles, day) as bubble (bubble.key)}
                            <div
                                class="bubble-cell"
                                style={`grid-column: 1; grid-row: ${getBubbleStartRow(bubble.startMinutes)} / span ${getBubbleRowSpan(bubble.startMinutes, bubble.endMinutes)};`}
                            >
                                <CourseBubble {bubble} mode="preview" />
                            </div>
                        {/each}
                    </div>
                {/each}
            </div>
        </div>
    {/if}
</div>

<style>
    .bubble-cell {
        border-top: none !important;
        padding: 0.1rem 0.2rem !important;
        z-index: 1;
        min-height: 0;
    }

    .schedule-preview-layer {
        pointer-events: none;
        z-index: 2;
    }

    .preview-rule-cell {
        border-top-color: transparent !important;
    }
</style>
