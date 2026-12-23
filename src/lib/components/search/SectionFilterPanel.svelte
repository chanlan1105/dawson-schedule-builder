<script lang="ts">
    import type { Section } from "$lib/types/timetable";
    import { formatSectionOptionLabel } from "$lib/utils/search";

    interface Props {
        sections: Section[];
        onSelectSection: (sectionId: string) => void;
    }

    let { sections, onSelectSection }: Props = $props();

    let selectedId = $state<string>("");

    /**
     * Emits the chosen section ID whenever the dropdown selection changes.
     *
     * @param event - Change event from the section `<select>`.
     */
    function handleChange(event: Event): void {
        const target = event.currentTarget as HTMLSelectElement;
        selectedId = target.value;
        onSelectSection(selectedId);
    }
</script>

<div id="course-search-section-accordion" class="card card-body py-2 px-2 mb-2">
    <div class="form-group">
        <label for="course-section" class="form-label small mb-1">Select your section:</label>
        <select
            id="course-section"
            class="form-select form-select-sm"
            value={selectedId}
            onchange={handleChange}
        >
            <option value="" disabled>Select</option>
            {#each sections as section (section.ID)}
                <option value={section.ID}>{formatSectionOptionLabel(section)}</option>
            {/each}
        </select>
    </div>
</div>
