<script lang="ts">
    import type { TryBestOptions } from "$lib/utils/conflict";
    import { isValidBreakMinutes, TRY_BEST_INVALID_ERROR } from "$lib/utils/search";
    import { GRID_DEFAULT_END_MINUTES, GRID_MAX_END_MINUTES, GRID_START_MINUTES } from "$lib/utils/time";
    import TimeSelect30 from "./TimeSelect30.svelte";

    interface Props {
        onSearch: (options: TryBestOptions) => void;
    }

    let { onSearch }: Props = $props();

    let beforeMin = $state<number>(0);
    let beforeMax = $state<number>(60);
    let afterMin = $state<number>(0);
    let afterMax = $state<number>(60);
    let preferredStart = $state<number | null>(GRID_START_MINUTES);
    let preferredEnd = $state<number | null>(GRID_DEFAULT_END_MINUTES);

    let validated = $state<boolean>(false);
    let errorMessage = $state<string | null>(null);

    let beforeMinInvalid = $derived(
        validated && (!isValidBreakMinutes(beforeMin) || beforeMin > beforeMax)
    );
    let beforeMaxInvalid = $derived(
        validated && (!isValidBreakMinutes(beforeMax) || beforeMax < beforeMin)
    );
    let afterMinInvalid = $derived(
        validated && (!isValidBreakMinutes(afterMin) || afterMin > afterMax)
    );
    let afterMaxInvalid = $derived(
        validated && (!isValidBreakMinutes(afterMax) || afterMax < afterMin)
    );

    /**
     * Validates break intervals and preferred time bounds before executing `Try Best`.
     *
     * @param event - Form submit event.
     */
    function handleSubmit(event: SubmitEvent): void {
        event.preventDefault();
        validated = true;

        const breaksValid =
            isValidBreakMinutes(beforeMin) &&
            isValidBreakMinutes(beforeMax) &&
            isValidBreakMinutes(afterMin) &&
            isValidBreakMinutes(afterMax) &&
            beforeMin <= beforeMax &&
            afterMin <= afterMax;

        const startMins = preferredStart ?? GRID_START_MINUTES;
        const endMins = preferredEnd ?? GRID_DEFAULT_END_MINUTES;

        if (!breaksValid || startMins > endMins) {
            errorMessage = TRY_BEST_INVALID_ERROR;
            return;
        }

        errorMessage = null;
        onSearch({
            preferredStartMinutes: startMins,
            preferredEndMinutes: endMins,
            beforeMin,
            beforeMax,
            afterMin,
            afterMax
        });
    }
</script>

<form
    id="course-search-best-accordion"
    class={["card", "card-body", "py-2", "px-2", "mb-2", { validated }]}
    novalidate
    onsubmit={handleSubmit}
>
    <p class="small text-muted mb-2">
        Filter out conflicting sections and find ones that fit your preferred break lengths and daily class hours.
    </p>

    <p class="fw-semibold">Prefer break before class to be:</p>
    <div class="row g-2 mb-2">
        <div class="col-6 col-lg-12">
            <label for="course-break-before-min" class="form-label mb-1">At least (min)</label>
            <input
                id="course-break-before-min"
                type="number"
                class={["form-control", "form-control-sm", { "is-invalid": beforeMinInvalid }]}
                min="0"
                max={Number.isFinite(beforeMax) ? beforeMax : undefined}
                step="30"
                required
                bind:value={beforeMin}
            />
        </div>
        <div class="col-6 col-lg-12">
            <label for="course-break-before-max" class="form-label mb-1">At most (min)</label>
            <input
                id="course-break-before-max"
                type="number"
                class={["form-control", "form-control-sm", { "is-invalid": beforeMaxInvalid }]}
                min={Number.isFinite(beforeMin) ? beforeMin : 0}
                step="30"
                required
                bind:value={beforeMax}
            />
        </div>
    </div>

    <p class="fw-semibold">Prefer break after class to be:</p>
    <div class="row g-2 mb-2">
        <div class="col-6 col-lg-12">
            <label for="course-break-after-min" class="form-label mb-1">At least (min)</label>
            <input
                id="course-break-after-min"
                type="number"
                class={["form-control", "form-control-sm", { "is-invalid": afterMinInvalid }]}
                min="0"
                max={Number.isFinite(afterMax) ? afterMax : undefined}
                step="30"
                required
                bind:value={afterMin}
            />
        </div>
        <div class="col-6 col-lg-12">
            <label for="course-break-after-max" class="form-label mb-1">At most (min)</label>
            <input
                id="course-break-after-max"
                type="number"
                class={["form-control", "form-control-sm", { "is-invalid": afterMaxInvalid }]}
                min={Number.isFinite(afterMin) ? afterMin : 0}
                step="30"
                required
                bind:value={afterMax}
            />
        </div>
    </div>

    <p class="fw-semibold">Prefer that classes:</p>
    <div class="row g-2 mb-2">
        <div class="col-6 col-lg-12">
            <label for="course-start-min" class="form-label mb-1">Start at or after</label>
            <TimeSelect30
                id="course-start-min"
                minMinutes={GRID_START_MINUTES}
                maxMinutes={preferredEnd ?? GRID_DEFAULT_END_MINUTES}
                bind:value={preferredStart}
            />
        </div>
        <div class="col-6 col-lg-12">
            <label for="course-end-max" class="form-label mb-1">End at or before</label>
            <TimeSelect30
                id="course-end-max"
                minMinutes={preferredStart ?? GRID_START_MINUTES}
                maxMinutes={GRID_MAX_END_MINUTES}
                bind:value={preferredEnd}
            />
        </div>
    </div>

    {#if errorMessage}
        <div class="invalid-feedback d-block mb-2">{errorMessage}</div>
    {/if}

    <button type="submit" class="btn btn-success btn-sm w-100">Search</button>
</form>
