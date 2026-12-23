<script lang="ts">
    import type { FilterMode } from "$lib/utils/search";

    interface Props {
        enabled: boolean;
        isComplementary: boolean;
        activeFilter: FilterMode | null;
        onSelectFilter: (mode: FilterMode) => void;
    }

    let { enabled, isComplementary, activeFilter, onSelectFilter }: Props = $props();

    let standardDisabled = $derived(!enabled || isComplementary);
</script>

<div class="mb-2">
    <div class="small text-muted mb-1">Search by:</div>
    <div class="d-flex flex-wrap gap-1">
        <div class="btn-group btn-group-sm" role="group" aria-label="Primary course filters">
            <button
                id="course-search-section"
                type="button"
                class={["btn", "btn-outline-primary", { active: activeFilter === "section" }]}
                disabled={standardDisabled}
                onclick={() => onSelectFilter("section")}
            >
                Section #
            </button>
            <button
                id="course-search-teacher"
                type="button"
                class={["btn", "btn-outline-primary", { active: activeFilter === "teacher" }]}
                disabled={standardDisabled}
                onclick={() => onSelectFilter("teacher")}
            >
                Teacher
            </button>
            <button
                id="course-search-day"
                type="button"
                class={["btn", "btn-outline-primary", { active: activeFilter === "day" }]}
                disabled={!enabled}
                onclick={() => onSelectFilter("day")}
            >
                Day
            </button>
        </div>

        <div class="btn-group btn-group-sm" role="group" aria-label="Smart course filters">
            <button
                id="course-search-best"
                type="button"
                class={["btn", "btn-outline-primary", { active: activeFilter === "best" }]}
                disabled={!enabled}
                onclick={() => onSelectFilter("best")}
            >
                Try Best
            </button>
            <button
                id="course-search-all"
                type="button"
                class={["btn", "btn-outline-primary", { active: activeFilter === "all" }]}
                disabled={!enabled}
                onclick={() => onSelectFilter("all")}
            >
                Try All
            </button>
        </div>
    </div>
</div>
