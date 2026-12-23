<script lang="ts">
    import { GRID_MAX_END_MINUTES, GRID_START_MINUTES, formatMinutesLabel } from "$lib/utils/time";
    import { GRID_STEP_MINUTES } from "$lib/constants/config";

    interface Props {
        id?: string;
        value: number | null;
        minMinutes?: number;
        maxMinutes?: number;
        disabled?: boolean;
        required?: boolean;
        placeholder?: string;
        invalid?: boolean;
        ariaLabel?: string;
        onchange?: (minutes: number) => void;
    }

    let {
        id,
        value = $bindable(null),
        minMinutes = GRID_START_MINUTES,
        maxMinutes = GRID_MAX_END_MINUTES,
        disabled = false,
        required = false,
        placeholder,
        invalid = false,
        ariaLabel,
        onchange
    }: Props = $props();

    let options = $derived.by(() => {
        const list: number[] = [];
        const start = Math.ceil(minMinutes / GRID_STEP_MINUTES) * GRID_STEP_MINUTES;
        const end = Math.floor(maxMinutes / GRID_STEP_MINUTES) * GRID_STEP_MINUTES;

        for (let current = start; current <= end; current += GRID_STEP_MINUTES) {
            list.push(current);
        }
        return list;
    });

    /**
     * Parses the selected minute value and updates the bindable prop.
     *
     * @param event - Change event from the `<select>`.
     */
    function handleChange(event: Event): void {
        const target = event.currentTarget as HTMLSelectElement;
        const parsed = Number(target.value);
        if (Number.isFinite(parsed)) {
            value = parsed;
            onchange?.(parsed);
        }
    }
</script>

<select
    {id}
    class={["form-select", "form-select-sm", { "is-invalid": invalid }]}
    {disabled}
    {required}
    aria-label={ariaLabel}
    value={value === null ? "" : String(value)}
    onchange={handleChange}
>
    {#if placeholder}
        <option value="" disabled>{placeholder}</option>
    {/if}
    {#each options as minutes (minutes)}
        <option value={String(minutes)}>{formatMinutesLabel(minutes)}</option>
    {/each}
</select>
