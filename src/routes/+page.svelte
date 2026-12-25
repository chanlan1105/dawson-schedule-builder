<script lang="ts">
    import { onMount } from "svelte";
    import Icon from "$lib/components/layout/Icon.svelte";
    import Navbar from "$lib/components/layout/Navbar.svelte";
    import CustomCourseModal from "$lib/components/modals/CustomCourseModal.svelte";
    import DevAnnouncementModal from "$lib/components/modals/DevAnnouncementModal.svelte";
    import DialogQueueHost from "$lib/components/modals/DialogQueueHost.svelte";
    import IntroModal from "$lib/components/modals/IntroModal.svelte";
    import LoadScheduleModal from "$lib/components/modals/LoadScheduleModal.svelte";
    import TutorialOverlay from "$lib/components/modals/TutorialOverlay.svelte";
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
    import { DEV_MESSAGE_COOKIE, STORAGE_KEYS } from "$lib/constants/config";
    import { showAlert, showConfirm, showPrompt } from "$lib/state/dialogs.svelte";
    import {
        clearSchedule,
        confirmAndRemoveCourse,
        getIntensiveCourseList,
        getMainBubbles,
        getMainGridEndMinutes,
        getPreviewBubbles,
        getRegularCourseList,
        getSavedSchedules,
        getShowSlowLoadingBanner,
        initializeScheduleState,
        saveScheduleByName,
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
        getSearchQuery,
        getIsLoadingSections,
        getSelectedCourseSections,
        getSelectedCourseTeachers,
        selectCourse,
        selectFilterMode,
        setSearchQuery
    } from "$lib/state/search.svelte";
    import {
        advanceTutorialFrom,
        clearLegacyColourCallout,
        startTutorial,
        triggerLegacyColourCallout
    } from "$lib/state/tutorial.svelte";
    import type { BubbleColor } from "$lib/types/schedule";
    import { extractWeekdaySlots } from "$lib/utils/conflict";
    import { exportScheduleAsPng, printSchedule } from "$lib/utils/export";
    import { initHintPopovers } from "$lib/utils/hint-popover";
    import type { AutocompleteSuggestion, SectionOptionItem } from "$lib/utils/search";
    import type { PageData } from "./$types";

    interface Props {
        data: PageData;
    }

    let { data }: Props = $props();

    let courseInputEl = $state<HTMLInputElement | null>(null);
    let mainEl = $state<HTMLElement | null>(null);

    let devAnnouncementOpen = $state(false);
    let introModalOpen = $state(false);
    let customCourseModalOpen = $state(false);
    let loadScheduleModalOpen = $state(false);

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

    /**
     * Reads a browser cookie value by name.
     *
     * @param name - Cookie key to look up.
     * @returns Cookie value string, or `null` if absent.
     */
    function getCookie(name: string): string | null {
        const prefix = `${name}=`;
        for (const part of document.cookie.split(";")) {
            const trimmed = part.trim();
            if (trimmed.startsWith(prefix)) {
                return trimmed.slice(prefix.length);
            }
        }
        return null;
    }

    /**
     * Checks onboarding flags after any developer announcement modal closes.
     */
    function showIntroOrCalloutIfNeeded(): void {
        const seenIntro = window.localStorage.getItem(STORAGE_KEYS.SEEN_INTRO) === "true";
        const seenColour = window.localStorage.getItem(STORAGE_KEYS.SEEN_COLOUR) === "true";

        if (!seenIntro) {
            introModalOpen = true;
            return;
        }

        if (!seenColour) {
            triggerLegacyColourCallout(() => {
                window.localStorage.setItem(STORAGE_KEYS.SEEN_COLOUR, "true");
            });
        }
    }

    // Advance tutorial from Step 1 to Step 2 as soon as section cards render.
    $effect(() => {
        if (displayedOptions.length > 0) {
            advanceTutorialFrom(1, 2);
        }
    });

    onMount(() => {
        initHintPopovers();

        void (async () => {
            await initializeScheduleState(
                data.activeSemester,
                data.previousSemester,
                data.courseList,
                data.loadError
            );

            if (data.announcement.enabled && getCookie(DEV_MESSAGE_COOKIE) !== "true") {
                devAnnouncementOpen = true;
            } else {
                showIntroOrCalloutIfNeeded();
            }
        })();

        return () => {
            clearLegacyColourCallout();
        };
    });

    /**
     * Closes the developer announcement modal and continues the startup modal sequence.
     */
    function handleCloseDevAnnouncement(): void {
        devAnnouncementOpen = false;
        showIntroOrCalloutIfNeeded();
    }

    /**
     * Closes the Intro / About modal, persists onboarding flags, and optionally launches the tutorial.
     *
     * @param shouldLaunchTutorial - `true` when the user clicked `Close and launch tutorial`.
     */
    function handleCloseIntro(shouldLaunchTutorial: boolean): void {
        introModalOpen = false;
        window.localStorage.setItem(STORAGE_KEYS.SEEN_INTRO, "true");
        window.localStorage.setItem(STORAGE_KEYS.SEEN_COLOUR, "true");

        if (shouldLaunchTutorial) {
            startTutorial();
        }
    }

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
     * Prompts whether to exclude intensive courses and exports the schedule grid as a 2x PNG.
     */
    async function handleExportPng(): Promise<void> {
        if (!mainEl) {
            return;
        }

        const excludeIntensives = await showConfirm("Exclude intensive courses? (Recommended: Yes)");
        try {
            await exportScheduleAsPng(mainEl, excludeIntensives);
        } catch (error) {
            console.error("Failed to export schedule as PNG:", error);
            await showAlert("There was an error exporting your schedule as an image. Please try again.");
        }
    }

    /**
     * Prompts for a schedule name, handles overwrite confirmation, saves a deep clone,
     * and optionally clears the active schedule to start fresh.
     */
    async function handleSaveSchedule(): Promise<void> {
        const name = await showPrompt("What would you like to name this schedule?", {
            placeholder: "Schedule #1"
        });
        if (!name) {
            return;
        }

        const exists = getSavedSchedules().some((item) => item.n === name);
        if (exists) {
            const overwrite = await showConfirm(
                `You already have a schedule called ${name}. Would you like to overwrite it?`
            );
            if (!overwrite) {
                return;
            }
        }

        saveScheduleByName(name);

        const restart = await showConfirm([
            "Your schedule has been successfully saved. You can load it again from the overflow menu.",
            "Would you like to restart and create a new schedule?"
        ]);
        if (restart) {
            clearSchedule();
        }
    }

    /**
     * Opens the Load Saved Schedule modal, or alerts when none are saved.
     */
    function handleOpenLoadModal(): void {
        if (getSavedSchedules().length === 0) {
            void showAlert("You have no saved schedules.");
            return;
        }

        loadScheduleModalOpen = true;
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
     * Fetches sections for the course chosen from autocomplete and advances tutorial Step 0.
     *
     * @param suggestion - Selected autocomplete suggestion.
     */
    function handleSelectCourse(suggestion: AutocompleteSuggestion): void {
        advanceTutorialFrom(0, 1);
        void selectCourse(suggestion.label, suggestion.courseCode, suggestion.isComplementary);
    }

    /**
     * Confirms adding a section option card, advances tutorial Step 2, and refocuses `#course`.
     *
     * @param item - Section option item to add.
     */
    async function handleConfirmAddOption(item: SectionOptionItem): Promise<void> {
        const added = await confirmAddOptionCard(item);
        if (added) {
            const hasGridBubbles =
                !item.section.intensive && extractWeekdaySlots(item.section.schedule, false).length > 0;
            advanceTutorialFrom(2, hasGridBubbles ? 3 : 4);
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
    onExportPng={handleExportPng}
    onPrintSchedule={printSchedule}
    onSaveSchedule={handleSaveSchedule}
    onLoadSchedule={handleOpenLoadModal}
    onOpenAbout={() => (introModalOpen = true)}
    onLaunchTutorial={startTutorial}
/>

{#if showSlowLoadingBanner}
    <div id="main-page-loading-alert" class="alert alert-warning shake mt-2" role="status">
        <span class="spinner-border spinner-border-sm" aria-hidden="true"></span>
        <span>Still loading courses and schedules, please wait&hellip;</span>
    </div>
{/if}

<main class="container-fluid px-5 py-3" bind:this={mainEl}>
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

                <div id="course-options" class="mt-4">
                    {#each displayedOptions as item (item.key)}
                        <SectionOptionCard
                            {item}
                            isComplementary={isComplementaryMode}
                            active={activeOptionKey === item.key}
                            ratingsUpdatedAt={data.ratingsUpdatedAt}
                            onActivate={activateOptionCard}
                            onConfirmAdd={handleConfirmAddOption}
                            onCancel={cancelActiveOptionCard}
                        />
                    {/each}
                </div>

                <big>Or enter your course manually:</big>
                <small class="d-block">You can also use this option to add a custom course!</small>

                <button
                    class="btn btn-sm w-100 d-block btn-outline-secondary my-2"
                    type="button"
                    id="course-manual"
                    onclick={() => (customCourseModalOpen = true)}
                >
                    Add course manually <Icon name="add_circle_outline" />
                </button>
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
            ratingsUpdatedAt={data.ratingsUpdatedAt}
            onRemoveCourse={handleRemoveCourse}
            onChangeColor={handleChangeColor}
        />

        <IntensiveCourseList
            courses={intensiveCourses}
            ratingsUpdatedAt={data.ratingsUpdatedAt}
            onRemoveCourse={handleRemoveCourse}
        />
    </div>
</main>

<DevAnnouncementModal
    open={devAnnouncementOpen}
    announcement={data.announcement}
    onClose={handleCloseDevAnnouncement}
/>

<IntroModal open={introModalOpen} onClose={handleCloseIntro} />

<CustomCourseModal
    open={customCourseModalOpen}
    onClose={() => (customCourseModalOpen = false)}
/>

<LoadScheduleModal
    open={loadScheduleModalOpen}
    onClose={() => (loadScheduleModalOpen = false)}
/>

<TutorialOverlay />

<DialogQueueHost />
