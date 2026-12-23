<script lang="ts">
    import { onMount } from "svelte";
    import Navbar from "$lib/components/layout/Navbar.svelte";
    import DialogQueueHost from "$lib/components/modals/DialogQueueHost.svelte";
    import CalendarGrid from "$lib/components/schedule/CalendarGrid.svelte";
    import CourseList from "$lib/components/schedule/CourseList.svelte";
    import IntensiveCourseList from "$lib/components/schedule/IntensiveCourseList.svelte";
    import { showConfirm } from "$lib/state/dialogs.svelte";
    import {
        clearSchedule,
        confirmAndRemoveCourse,
        getIntensiveCourseList,
        getMainBubbles,
        getMainGridEndMinutes,
        getPreviewBubbles,
        getRegularCourseList,
        getShowSlowLoadingBanner,
        initializeScheduleState,
        setCourseColor
    } from "$lib/state/schedule.svelte";
    import type { BubbleColor } from "$lib/types/schedule";
    import type { PageData } from "./$types";

    interface Props {
        data: PageData;
    }

    let { data }: Props = $props();

    let courseCount = $derived(Object.keys(data.courseList).length);
    let mainBubbles = $derived(getMainBubbles());
    let previewBubbles = $derived(getPreviewBubbles());
    let gridEndMinutes = $derived(getMainGridEndMinutes());
    let regularCourses = $derived(getRegularCourseList());
    let intensiveCourses = $derived(getIntensiveCourseList());
    let showSlowLoadingBanner = $derived(getShowSlowLoadingBanner());

    onMount(() => {
        void initializeScheduleState(
            data.activeSemester,
            data.previousSemester,
            data.courseList,
            data.loadError
        );
    });

    /**
     * Prompts for confirmation before clearing all courses from the active schedule.
     */
    async function handleClearSchedule(): Promise<void> {
        const confirmed = await showConfirm(
            "Are you sure you want to remove all courses from your schedule and start again from scratch?"
        );
        if (confirmed) {
            clearSchedule();
        }
    }

    /**
     * Prompts for confirmation before removing a single course.
     *
     * @param courseKey - Key inside the active schedule map.
     */
    function handleRemoveCourse(courseKey: string): void {
        void confirmAndRemoveCourse(courseKey);
    }

    /**
     * Updates a course's bubble colour immediately.
     *
     * @param courseKey - Key inside the active schedule map.
     * @param color - Selected palette colour name.
     */
    function handleChangeColor(courseKey: string, color: BubbleColor): void {
        setCourseColor(courseKey, color);
    }
</script>

<svelte:head>
    <title>Dawson Mock Schedule Builder</title>
    <meta
        name="description"
        content="Mock schedule builder for Dawson College. Enter your courses, search through the available sections, and build a mock schedule in preparation for registration."
    />
    <meta name="google-site-verification" content="VR47yePspd3cDyeyr8fFzuc_mMp-SmsSdlg-L4JnLec" />
</svelte:head>

<Navbar
    activeSemester={data.activeSemester}
    showHomeExtras={true}
    onClearSchedule={handleClearSchedule}
/>

{#if showSlowLoadingBanner}
    <div id="main-page-loading-alert" class="alert alert-warning shake mt-2" role="status">
        <span class="spinner-border spinner-border-sm" aria-hidden="true"></span>
        <span>Still loading courses and schedules, please wait&hellip;</span>
    </div>
{/if}

<main class="container-fluid px-5 py-3">
    <div class="row">
        <div id="course-options-sidebar" class="col-lg-3">
            <div id="course-options-container">
                <div class="alert alert-secondary mb-0">
                    Loaded <strong>{courseCount}</strong> courses for <strong>{data.activeSemester}</strong>.
                    Course search &amp; filtering will be wired in Phase 4.
                </div>
            </div>
        </div>

        <div id="schedule" class="col-lg-9">
            <CalendarGrid
                bubbles={mainBubbles}
                {previewBubbles}
                endMinutes={gridEndMinutes}
                onDeleteCourse={handleRemoveCourse}
            />
        </div>
    </div>

    <div class="row mt-4">
        <CourseList
            courses={regularCourses}
            onRemoveCourse={handleRemoveCourse}
            onChangeColor={handleChangeColor}
        />

        <IntensiveCourseList
            courses={intensiveCourses}
            onRemoveCourse={handleRemoveCourse}
        />
    </div>
</main>

<DialogQueueHost />
