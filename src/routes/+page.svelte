<script lang="ts">
    import { onMount } from "svelte";
    import Navbar from "$lib/components/layout/Navbar.svelte";
    import DialogQueueHost from "$lib/components/modals/DialogQueueHost.svelte";
    import CalendarGrid from "$lib/components/schedule/CalendarGrid.svelte";
    import CourseList from "$lib/components/schedule/CourseList.svelte";
    import IntensiveCourseList from "$lib/components/schedule/IntensiveCourseList.svelte";
    import CourseAutocomplete from "$lib/components/search/CourseAutocomplete.svelte";
    import DayFilterPanel from "$lib/components/search/DayFilterPanel.svelte";
    import FilterTabs from "$lib/components/search/FilterTabs.svelte";
    import SectionFilterPanel from "$lib/components/search/SectionFilterPanel.svelte";
    import SectionOptionCard from "$lib/components/search/SectionOptionCard.svelte";
    import TeacherFilterPanel from "$lib/components/search/TeacherFilterPanel.svelte";
    import TryBestFilterPanel from "$lib/components/search/TryBestFilterPanel.svelte";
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
    import {
        activateOptionCard,
        applyDayFilter,
        applySectionFilter,
        applyTeacherFilter,
        applyTryBestFilter,
        cancelActiveOptionCard,
        confirmAddOptionCard,
        getActiveFilter,
        getActiveOptionKey,
        getCourseError,
        getDisplayedOptions,
        getFilterEmptyMessage,
        getFilterEnabled,
        getIsComplementaryMode,
        getIsLoadingSections,
        getSearchQuery,
        getSelectedCourseSections,
        getSelectedCourseTeachers,
        selectCourse,
        selectFilterMode,
        setSearchQuery
    } from "$lib/state/search.svelte";
    import type { BubbleColor } from "$lib/types/schedule";
    import type { AutocompleteSuggestion, SectionOptionItem } from "$lib/utils/search";
    import type { PageData } from "./$types";

    interface Props {
        data: PageData;
    }

    let { data }: Props = $props();

    let courseInputEl = $state<HTMLInputElement | null>(null);

    let mainBubbles = $derived(getMainBubbles());
    let previewBubbles = $derived(getPreviewBubbles());
    let gridEndMinutes = $derived(getMainGridEndMinutes());
    let regularCourses = $derived(getRegularCourseList());
    let intensiveCourses = $derived(getIntensiveCourseList());
    let showSlowLoadingBanner = $derived(getShowSlowLoadingBanner());

    let searchQuery = $derived(getSearchQuery());
    let isLoadingSections = $derived(getIsLoadingSections());
    let courseError = $derived(getCourseError());
    let isComplementaryMode = $derived(getIsComplementaryMode());
    let filterEnabled = $derived(getFilterEnabled());
    let activeFilter = $derived(getActiveFilter());
    let selectedCourseSections = $derived(getSelectedCourseSections());
    let selectedCourseTeachers = $derived(getSelectedCourseTeachers());
    let displayedOptions = $derived(getDisplayedOptions());
    let activeOptionKey = $derived(getActiveOptionKey());
    let filterEmptyMessage = $derived(getFilterEmptyMessage());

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

    /**
     * Fetches sections for the course chosen from autocomplete.
     *
     * @param suggestion - Selected autocomplete suggestion.
     */
    function handleSelectCourse(suggestion: AutocompleteSuggestion): void {
        void selectCourse(suggestion.label, suggestion.courseCode, suggestion.isComplementary);
    }

    /**
     * Confirms adding a section option card and returns focus to `#course` on success.
     *
     * @param item - Section option item to add.
     */
    async function handleConfirmAddOption(item: SectionOptionItem): Promise<void> {
        const added = await confirmAddOptionCard(item);
        if (added) {
            courseInputEl?.focus();
        }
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
                <CourseAutocomplete
                    courseList={data.courseList}
                    value={searchQuery}
                    isLoading={isLoadingSections}
                    error={courseError}
                    isComplementary={isComplementaryMode}
                    bind:inputEl={courseInputEl}
                    onInput={setSearchQuery}
                    onSelect={handleSelectCourse}
                />

                <FilterTabs
                    enabled={filterEnabled}
                    isComplementary={isComplementaryMode}
                    {activeFilter}
                    onSelectFilter={selectFilterMode}
                />

                <div id="course-search-accordion">
                    {#if activeFilter === "section"}
                        <SectionFilterPanel
                            sections={selectedCourseSections}
                            onSelectSection={applySectionFilter}
                        />
                    {:else if activeFilter === "teacher"}
                        <TeacherFilterPanel
                            teachers={selectedCourseTeachers}
                            onSelectTeachers={applyTeacherFilter}
                        />
                    {:else if activeFilter === "day"}
                        <DayFilterPanel onSearch={applyDayFilter} />
                    {:else if activeFilter === "best"}
                        <TryBestFilterPanel onSearch={applyTryBestFilter} />
                    {/if}
                </div>

                {#if filterEmptyMessage}
                    <div class="alert alert-secondary py-2 px-2 mb-2 small" role="status">
                        {filterEmptyMessage}
                    </div>
                {/if}

                <div id="course-options">
                    {#each displayedOptions as item (item.key)}
                        <SectionOptionCard
                            {item}
                            isComplementary={isComplementaryMode}
                            active={activeOptionKey === item.key}
                            onActivate={activateOptionCard}
                            onConfirmAdd={handleConfirmAddOption}
                            onCancel={cancelActiveOptionCard}
                        />
                    {/each}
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
