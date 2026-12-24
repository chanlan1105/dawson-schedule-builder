<script lang="ts">
    import Icon from "$lib/components/layout/Icon.svelte";
    import ModalShell from "$lib/components/modals/ModalShell.svelte";
    import TimeSelect30 from "$lib/components/search/TimeSelect30.svelte";
    import { GRID_STEP_MINUTES, WEEKDAY_CODES, WEEKDAY_LABELS } from "$lib/constants/config";
    import { getActiveDialog } from "$lib/state/dialogs.svelte";
    import { addCustomCourse, getScheduledWeekdaySlots } from "$lib/state/schedule.svelte";
    import { hasWeekdayConflict, intervalsOverlap } from "$lib/utils/conflict";
    import {
        GRID_MAX_END_MINUTES,
        GRID_START_MINUTES,
        minutesToHhmm,
        type WeekdayCode
    } from "$lib/utils/time";

    interface Props {
        open: boolean;
        onClose: () => void;
    }

    interface TimeslotRow {
        id: number;
        day: WeekdayCode | "";
        startMinutes: number | null;
        endMinutes: number | null;
        dayInvalid: boolean;
        timeInvalid: boolean;
    }

    let { open, onClose }: Props = $props();

    const weekdays = WEEKDAY_CODES as readonly WeekdayCode[];

    let nextRowId = 1;
    let title = $state("");
    let code = $state("");
    let section = $state("");
    let teacher = $state("");
    let rows = $state<TimeslotRow[]>([]);
    let validated = $state(false);
    let scheduleError = $state(false);

    let titleInvalid = $derived(validated && title.trim().length === 0);
    let sectionInvalid = $derived.by(() => {
        if (!validated) {
            return false;
        }
        const trimmed = String(section ?? "").trim();
        if (!trimmed) {
            return false;
        }
        const parsed = Number(trimmed);
        return !Number.isInteger(parsed) || parsed < 1;
    });

    /**
     * Resets all form inputs, timeslot rows, and validation flags.
     */
    function resetForm(): void {
        title = "";
        code = "";
        section = "";
        teacher = "";
        rows = [];
        validated = false;
        scheduleError = false;
    }

    /**
     * Closes the modal; form state resets after the exit animation finishes.
     */
    function closeModal(): void {
        onClose();
    }

    /**
     * Appends an empty timeslot row to the custom course table.
     */
    function addRow(): void {
        rows = [
            ...rows,
            {
                id: nextRowId++,
                day: "",
                startMinutes: null,
                endMinutes: null,
                dayInvalid: false,
                timeInvalid: false
            }
        ];
    }

    /**
     * Removes a timeslot row by its local identifier.
     *
     * @param rowId - Row identifier to delete.
     */
    function removeRow(rowId: number): void {
        rows = rows.filter((row) => row.id !== rowId);
    }

    /**
     * Updates a row's selected weekday and clears its day validation error.
     *
     * @param rowId - Target row identifier.
     * @param value - Selected weekday code.
     */
    function handleDayChange(rowId: number, value: string): void {
        rows = rows.map((row) =>
            row.id === rowId ? { ...row, day: value as WeekdayCode | "", dayInvalid: false } : row
        );
    }

    /**
     * Clears time invalid styling on a row once the user adjusts its start or end time.
     *
     * @param rowId - Target row identifier.
     */
    function clearRowTimeError(rowId: number): void {
        rows = rows.map((row) => (row.id === rowId ? { ...row, timeInvalid: false } : row));
    }

    /**
     * Validates all fields, internal overlaps, and active schedule conflicts, then creates the course.
     *
     * @param event - Form submit event.
     */
    function handleSubmit(event: SubmitEvent): void {
        event.preventDefault();
        validated = true;
        scheduleError = false;

        /* --- Validate row completeness and ordering --------------------------------- */

        const nextRows = rows.map((row) => {
            const dayMissing = row.day === "";
            const timeMissingOrInverted =
                row.startMinutes === null || row.endMinutes === null || row.endMinutes <= row.startMinutes;
            return {
                ...row,
                dayInvalid: dayMissing,
                timeInvalid: timeMissingOrInverted
            };
        });

        /* --- Validate internal row overlaps ----------------------------------------- */

        for (let i = 0; i < nextRows.length; i += 1) {
            const a = nextRows[i];
            if (!a.day || a.startMinutes === null || a.endMinutes === null || a.endMinutes <= a.startMinutes) {
                continue;
            }
            for (let j = i + 1; j < nextRows.length; j += 1) {
                const b = nextRows[j];
                if (!b.day || b.startMinutes === null || b.endMinutes === null || b.endMinutes <= b.startMinutes) {
                    continue;
                }
                if (a.day === b.day && intervalsOverlap(a.startMinutes, a.endMinutes, b.startMinutes, b.endMinutes)) {
                    a.timeInvalid = true;
                    b.timeInvalid = true;
                }
            }
        }

        /* --- Validate conflicts with active schedule -------------------------------- */

        const existingSlots = getScheduledWeekdaySlots();
        for (const row of nextRows) {
            if (!row.day || row.startMinutes === null || row.endMinutes === null || row.endMinutes <= row.startMinutes) {
                continue;
            }
            if (hasWeekdayConflict([{ day: row.day, start: row.startMinutes, end: row.endMinutes }], existingSlots)) {
                row.timeInvalid = true;
            }
        }

        rows = nextRows;

        const hasRowError = nextRows.some((row) => row.dayInvalid || row.timeInvalid);
        if (hasRowError) {
            scheduleError = true;
        }

        if (title.trim().length === 0 || sectionInvalid || hasRowError) {
            return;
        }

        /* --- Persist custom course -------------------------------------------------- */

        const schedule: [WeekdayCode, string, string][] = nextRows.map((row) => [
            row.day as WeekdayCode,
            minutesToHhmm(row.startMinutes as number),
            minutesToHhmm(row.endMinutes as number)
        ]);

        const trimmedSection = String(section ?? "").trim();
        const added = addCustomCourse({
            title: title.trim(),
            ...(code.trim() ? { code: code.trim().toUpperCase() } : {}),
            ...(trimmedSection ? { ID: trimmedSection } : {}),
            ...(teacher.trim() ? { teacher: teacher.trim() } : {}),
            schedule
        });

        if (!added) {
            scheduleError = true;
            return;
        }

        closeModal();
    }

    /**
     * Closes the modal when pressing Escape while open.
     *
     * @param event - Window keydown event.
     */
    function handleWindowKeydown(event: KeyboardEvent): void {
        if (open && !getActiveDialog() && event.key === "Escape") {
            event.preventDefault();
            closeModal();
        }
    }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<ModalShell
    {open}
    id="custom-course-modal"
    ariaLabelledBy="custom-course-modal-title"
    modalClass={validated ? "validated" : ""}
    onBackdropClick={closeModal}
    onAfterClose={resetForm}
>
    <form class="modal-content" novalidate onsubmit={handleSubmit}>
                <div class="modal-header">
                    <h3 class="modal-title" id="custom-course-modal-title">Add a custom course</h3>
                    <button
                        type="button"
                        class="btn-close"
                        aria-label="Close"
                        onclick={closeModal}
                    ></button>
                </div>

                <div class="modal-body">
                    <h4>Course details</h4>
                    <small class="d-block mb-2">Only course title is required; other fields can be skipped.</small>

                    <div class="form-group">
                        <label for="custom-course-title">Course title:</label>
                        <input
                            id="custom-course-title"
                            class={["form-control form-control-sm", { invalid: titleInvalid }]}
                            type="text"
                            required
                            bind:value={title}
                        />
                    </div>

                    <div class="row g-2">
                        <div class="form-group col-7">
                            <label for="custom-course-code">Course code:</label>
                            <input
                                id="custom-course-code"
                                class="form-control form-control-sm"
                                type="text"
                                bind:value={code}
                            />
                        </div>

                        <div class="form-group col-5">
                            <label for="custom-course-section">Course section:</label>
                            <input
                                id="custom-course-section"
                                class={["form-control form-control-sm", { invalid: sectionInvalid }]}
                                type="number"
                                min="1"
                                step="1"
                                bind:value={section}
                            />
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="custom-course-teacher">Teacher:</label>
                        <input
                            id="custom-course-teacher"
                            class="form-control form-control-sm"
                            type="text"
                            bind:value={teacher}
                        />
                    </div>

                    <h4 class="mt-3">Course schedule</h4>
                    <small class={["d-block mb-2", { "fw-bold text-danger": scheduleError }]}>
                        Ensure that the timeslots you add do not conflict with your existing schedule!
                    </small>

                    <button
                        type="button"
                        class="btn btn-sm w-100 d-block btn-outline-secondary"
                        id="custom-course-time-btn"
                        onclick={addRow}
                    >
                        Add time <Icon name="add_circle_outline" />
                    </button>

                    <table class="table table-sm text-center mt-3" id="custom-course-time-table">
                        <thead>
                            <tr>
                                <th></th>
                                <th>Day</th>
                                <th>Start Time</th>
                                <th>End Time</th>
                            </tr>
                        </thead>

                        <tbody>
                            {#each rows as row (row.id)}
                                <tr>
                                    <td>
                                        <button
                                            type="button"
                                            class="btn btn-link p-0 border-0 text-decoration-none"
                                            title="Remove timeslot"
                                            aria-label="Remove timeslot"
                                            onclick={() => removeRow(row.id)}
                                        >
                                            <Icon name="delete" />
                                        </button>
                                    </td>
                                    <td>
                                        <select
                                            class={["form-select form-select-sm", { invalid: row.dayInvalid }]}
                                            required
                                            aria-label="Day"
                                            value={row.day}
                                            onchange={(e) => handleDayChange(row.id, (e.currentTarget as HTMLSelectElement).value)}
                                        >
                                            <option value="" disabled>Select</option>
                                            {#each weekdays as day (day)}
                                                <option value={day}>{WEEKDAY_LABELS[day]}</option>
                                            {/each}
                                        </select>
                                    </td>
                                    <td>
                                        <TimeSelect30
                                            bind:value={row.startMinutes}
                                            minMinutes={GRID_START_MINUTES}
                                            maxMinutes={row.endMinutes !== null
                                                ? row.endMinutes - GRID_STEP_MINUTES
                                                : GRID_MAX_END_MINUTES - GRID_STEP_MINUTES}
                                            required
                                            placeholder="Select"
                                            invalid={row.timeInvalid}
                                            ariaLabel="Start time"
                                            onchange={() => clearRowTimeError(row.id)}
                                        />
                                    </td>
                                    <td>
                                        <TimeSelect30
                                            bind:value={row.endMinutes}
                                            minMinutes={row.startMinutes !== null
                                                ? row.startMinutes + GRID_STEP_MINUTES
                                                : GRID_START_MINUTES + GRID_STEP_MINUTES}
                                            maxMinutes={GRID_MAX_END_MINUTES}
                                            required
                                            placeholder="Select"
                                            invalid={row.timeInvalid}
                                            ariaLabel="End time"
                                            onchange={() => clearRowTimeError(row.id)}
                                        />
                                    </td>
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                </div>

        <div class="modal-footer">
            <button type="submit" class="btn btn-success w-100 d-block" id="create-custom-course-btn">
                Create custom course
            </button>
        </div>
    </form>
</ModalShell>
