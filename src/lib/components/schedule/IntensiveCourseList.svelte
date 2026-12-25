<script lang="ts">
    import TeacherRatingsRow from "$lib/components/ratings/TeacherRatingsRow.svelte";
    import type { IntensiveListEntry } from "$lib/state/schedule.svelte";

    interface Props {
        courses: IntensiveListEntry[];
        ratingsUpdatedAt?: string;
        onRemoveCourse: (courseKey: string) => void;
    }

    let { courses, ratingsUpdatedAt, onRemoveCourse }: Props = $props();
</script>

<div id="schedule-intensives-list" class="col-lg-9">
    <h4>Intensive Courses</h4>

    <div id="schedule-intensives">
        {#each courses as course (course.courseKey)}
            <div class="course-section intensive-section">
                <div class="course-details pe-3">
                    <button
                        type="button"
                        class="course-title btn btn-link p-0 text-start text-reset border-0"
                        title="Click to remove course"
                        onclick={() => onRemoveCourse(course.courseKey)}
                    >
                        {course.title}
                    </button>

                    {#if course.codeLabel}
                        <div class="course-code">{course.codeLabel}</div>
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

                <table class="table table-sm table-borderless intensive-times mb-0">
                    <thead>
                        <tr>
                            <th>Date</th>
                            <th>Time</th>
                            <th>Location</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each course.schedule as [dateLabel, timeLabel, locationLabel], index (`${course.courseKey}-${index}`)}
                            <tr>
                                <td>{dateLabel}</td>
                                <td>{timeLabel}</td>
                                <td>{locationLabel}</td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        {/each}
    </div>
</div>
