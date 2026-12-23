<script lang="ts">
    import { WEEKDAY_CODES, WEEKDAY_LABELS } from "$lib/constants/config";
    import { DAY_ZERO_SELECTED_ERROR } from "$lib/utils/search";
    import type { WeekdayCode } from "$lib/utils/time";

    interface Props {
        onSearch: (selectedDays: WeekdayCode[], strict: boolean) => void;
    }

    let { onSearch }: Props = $props();

    const weekdays = WEEKDAY_CODES as readonly WeekdayCode[];

    let checkedDays = $state<Record<WeekdayCode, boolean>>({
        M: false,
        T: false,
        W: false,
        R: false,
        F: false
    });
    let strictMode = $state<boolean>(true);
    let validationError = $state<string | null>(null);

    /**
     * Validates that at least one day is checked and triggers the Day filter search.
     *
     * @param event - Form submit event.
     */
    function handleSubmit(event: SubmitEvent): void {
        event.preventDefault();
        const selectedDays = weekdays.filter((day) => checkedDays[day]);

        if (selectedDays.length === 0) {
            validationError = DAY_ZERO_SELECTED_ERROR;
            return;
        }

        validationError = null;
        onSearch(selectedDays, strictMode);
    }
</script>

<form id="course-search-day-accordion" class="card card-body py-2 px-2 mb-2" onsubmit={handleSubmit}>
    <div class="mb-2">
        {#each weekdays as day (day)}
            <div class="form-check">
                <input
                    id={`course-day-${day}`}
                    class="form-check-input"
                    type="checkbox"
                    bind:checked={checkedDays[day]}
                    onchange={() => {
                        if (validationError) {
                            validationError = null;
                        }
                    }}
                />
                <label class="form-check-label small" for={`course-day-${day}`}>
                    {WEEKDAY_LABELS[day]}
                </label>
            </div>
        {/each}
    </div>

    <div class="form-check form-switch mb-1">
        <input
            id="course-day-strict"
            class="form-check-input"
            type="checkbox"
            role="switch"
            bind:checked={strictMode}
        />
        <label class="form-check-label small fw-semibold" for="course-day-strict">Strict mode?</label>
    </div>

    <p class="form-text mt-0 mb-2">
        {#if strictMode}
            Strict mode ON: every weekly class of a section must fall on your selected day(s).
        {:else}
            Strict mode OFF: at least one weekly class of a section must fall on your selected day(s).
        {/if}
    </p>

    {#if validationError}
        <div class="invalid-feedback d-block mb-2">{validationError}</div>
    {/if}

    <button type="submit" class="btn btn-success btn-sm w-100">Search</button>
</form>
