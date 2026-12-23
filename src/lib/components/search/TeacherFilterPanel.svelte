<script lang="ts">
    interface Props {
        teachers: string[];
        onSelectTeachers: (teachers: string[]) => void;
    }

    let { teachers, onSelectTeachers }: Props = $props();

    /**
     * Collects all selected teacher strings and updates displayed section cards.
     *
     * @param event - Change event from the multi-select `<select>`.
     */
    function handleChange(event: Event): void {
        const target = event.currentTarget as HTMLSelectElement;
        const selected = Array.from(target.selectedOptions, (opt) => opt.value);
        onSelectTeachers(selected);
    }
</script>

<div id="course-search-teacher-accordion" class="card card-body py-2 px-2 mb-2">
    <div class="form-group">
        <label for="course-teacher" class="form-label small mb-0">Select desired teacher(s):</label>
        <div class="form-text mt-0 mb-1">Click and drag, or use CTRL+Click to select multiple</div>
        <select
            id="course-teacher"
            class="form-select form-select-sm"
            multiple
            onchange={handleChange}
        >
            {#each teachers as teacher (teacher)}
                <option value={teacher}>{teacher}</option>
            {/each}
        </select>
    </div>
</div>
