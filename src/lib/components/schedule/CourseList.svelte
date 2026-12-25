<script lang="ts">
    import TeacherRatingsRow from "$lib/components/ratings/TeacherRatingsRow.svelte";
    import type { CourseListEntry } from "$lib/state/schedule.svelte";
    import type { BubbleColor } from "$lib/types/schedule";
    import ColourPickerPopover from "./ColourPickerPopover.svelte";

    interface Props {
        courses: CourseListEntry[];
        ratingsUpdatedAt?: string;
        onRemoveCourse: (courseKey: string) => void;
        onChangeColor: (courseKey: string, color: BubbleColor) => void;
    }

    let { courses, ratingsUpdatedAt, onRemoveCourse, onChangeColor }: Props = $props();
</script>

<div id="schedule-course-list" class="col-lg-3">
    <h4 id="schedule-courses-header">Course List</h4>

    <div id="schedule-courses">
        {#each courses as course (course.courseKey)}
            <div class="course-section">
                <div class="course-details">
                    <button
                        type="button"
                        class="course-title btn btn-link p-0 text-start text-reset border-0"
                        title="Click to remove course"
                        onclick={() => onRemoveCourse(course.courseKey)}
                    >
                        {course.title}
                    </button>

                    {#if course.codeLabel || course.isOnlineOnly}
                        <div class="course-code">
                            {course.codeLabel}{#if course.isOnlineOnly}{course.codeLabel ? " " : ""}(Online){/if}
                        </div>
                    {/if}

                    {#if course.teacher}
                        <div class="course-teacher">{course.teacher}</div>
                    {/if}

                    {#if course.teacherRatings && course.teacherRatings.length > 0}
                        <TeacherRatingsRow
                            ratings={course.teacherRatings}
                            updatedAt={ratingsUpdatedAt}
                            compact={true}
                        />
                    {/if}
                </div>

                <div class="course-controls">
                    <ColourPickerPopover
                        currentColor={course.color}
                        courseTitle={course.title}
                        onSelectColor={(color) => onChangeColor(course.courseKey, color)}
                    />
                </div>
            </div>
        {/each}
    </div>
</div>
