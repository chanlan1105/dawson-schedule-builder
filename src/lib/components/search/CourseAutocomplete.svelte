<script lang="ts">
    import type { CourseIndex } from "$lib/types/timetable";
    import {
        buildAutocompleteSuggestions,
        COMPLEMENTARY_WARNING_TEXT,
        type AutocompleteSuggestion
    } from "$lib/utils/search";

    interface Props {
        courseList: CourseIndex;
        value: string;
        isLoading: boolean;
        error: string | null;
        isComplementary: boolean;
        inputEl?: HTMLInputElement | null;
        onInput: (value: string) => void;
        onSelect: (suggestion: AutocompleteSuggestion) => void;
    }

    let {
        courseList,
        value,
        isLoading,
        error,
        isComplementary,
        inputEl = $bindable(null),
        onInput,
        onSelect
    }: Props = $props();

    let containerEl = $state<HTMLDivElement | null>(null);
    let isOpen = $state<boolean>(false);
    let activeIndex = $state<number>(-1);

    let suggestions = $derived(buildAutocompleteSuggestions(value, courseList));
    let showDropdown = $derived(isOpen && suggestions.length > 0);

    /**
     * Handles typing in the search box and opens the suggestion dropdown.
     *
     * @param event - Input event from `#course`.
     */
    function handleInput(event: Event): void {
        const target = event.currentTarget as HTMLInputElement;
        activeIndex = -1;
        isOpen = true;
        onInput(target.value);
    }

    /**
     * Selects a suggestion from the dropdown and closes the menu.
     *
     * @param suggestion - Chosen autocomplete suggestion.
     */
    function chooseSuggestion(suggestion: AutocompleteSuggestion): void {
        isOpen = false;
        activeIndex = -1;
        onSelect(suggestion);
    }

    /**
     * Supports ArrowUp/ArrowDown wrapping, Enter selection, Tab-select-first, and Escape close.
     *
     * @param event - Keyboard event from `#course`.
     */
    function handleKeydown(event: KeyboardEvent): void {
        if (!showDropdown) {
            return;
        }

        if (event.key === "ArrowDown") {
            event.preventDefault();
            activeIndex = (activeIndex + 1) % suggestions.length;
            return;
        }

        if (event.key === "ArrowUp") {
            event.preventDefault();
            activeIndex = activeIndex <= 0 ? suggestions.length - 1 : activeIndex - 1;
            return;
        }

        if (event.key === "Enter") {
            event.preventDefault();
            if (activeIndex >= 0 && activeIndex < suggestions.length) {
                chooseSuggestion(suggestions[activeIndex]);
            }
            return;
        }

        if (event.key === "Tab") {
            event.preventDefault();
            chooseSuggestion(suggestions[0]);
            return;
        }

        if (event.key === "Escape") {
            isOpen = false;
            activeIndex = -1;
        }
    }

    /**
     * Closes the autocomplete dropdown when clicking outside its container.
     *
     * @param event - Window click event.
     */
    function handleWindowClick(event: MouseEvent): void {
        if (!isOpen || !containerEl) {
            return;
        }

        const target = event.target as Node | null;
        if (target && !containerEl.contains(target)) {
            isOpen = false;
            activeIndex = -1;
        }
    }
</script>

<svelte:window onclick={handleWindowClick} />

<div class="mb-2" bind:this={containerEl}>
    <div class="d-flex align-items-center mb-1">
        <label for="course" class="fs-5 mb-0">Select a course:</label>
        {#if isLoading}
            <span
                id="course-search-spinner"
                class="spinner-border spinner-border-sm text-secondary"
                role="status"
                aria-label="Loading course sections"
            ></span>
        {/if}
    </div>

    <div class="position-relative">
        <input
            bind:this={inputEl}
            id="course"
            type="text"
            class={["form-control", "form-control-sm", { "is-invalid": Boolean(error) }]}
            placeholder="Course code or name"
            autocomplete="off"
            {value}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showDropdown}
            aria-controls="course-autocomplete-list"
            oninput={handleInput}
            onkeydown={handleKeydown}
            onfocus={() => {
                if (value.trim().length >= 3) {
                    isOpen = true;
                }
            }}
        />

        {#if showDropdown}
            <div id="course-autocomplete-list" class="autocomplete-items" role="listbox">
                {#each suggestions as suggestion, index (`${suggestion.courseCode}-${index}`)}
                    <button
                        type="button"
                        role="option"
                        aria-selected={index === activeIndex}
                        class={{ "autocomplete-active": index === activeIndex }}
                        onclick={() => chooseSuggestion(suggestion)}
                        onmouseenter={() => {
                            activeIndex = index;
                        }}
                    >
                        {suggestion.label.slice(0, suggestion.matchIndex)}<strong>{suggestion.label.slice(
                            suggestion.matchIndex,
                            suggestion.matchIndex + suggestion.matchLength
                        )}</strong>{suggestion.label.slice(suggestion.matchIndex + suggestion.matchLength)}
                    </button>
                {/each}
            </div>
        {/if}
    </div>

    {#if error}
        <div class="invalid-feedback d-block">{error}</div>
    {/if}

    {#if isComplementary && !error}
        <div id="course-complementary-warning" class="alert alert-warning py-2 px-2 mt-2 mb-0" role="note">
            {COMPLEMENTARY_WARNING_TEXT}
        </div>
    {/if}
</div>
