<script lang="ts">
    import Icon from "./Icon.svelte";

    interface Props {
        activeSemester?: string;
        showHomeExtras?: boolean;
        onClearSchedule?: () => void;
        onExportPng?: () => void;
        onPrintSchedule?: () => void;
        onSaveSchedule?: () => void;
        onLoadSchedule?: () => void;
        onOpenAbout?: () => void;
        onLaunchTutorial?: () => void;
    }

    let {
        activeSemester = "",
        showHomeExtras = false,
        onClearSchedule,
        onExportPng,
        onPrintSchedule,
        onSaveSchedule,
        onLoadSchedule,
        onOpenAbout,
        onLaunchTutorial
    }: Props = $props();

    let menuOpen = $state(false);
    let menuContainerEl: HTMLLIElement | undefined = $state();

    /**
     * Toggles the visibility of the overflow menu dropdown.
     */
    function toggleMenu(): void {
        menuOpen = !menuOpen;
    }

    /**
     * Closes the dropdown menu and invokes an optional action callback.
     *
     * @param action - Optional callback to execute after closing the menu.
     */
    function runAction(action?: () => void): void {
        menuOpen = false;
        action?.();
    }

    /**
     * Closes the dropdown when clicking outside the menu container.
     *
     * @param event - Document click event.
     */
    function handleWindowClick(event: MouseEvent): void {
        if (!menuOpen || !menuContainerEl) {
            return;
        }

        const target = event.target as Node | null;
        if (target && !menuContainerEl.contains(target)) {
            menuOpen = false;
        }
    }

    /**
     * Closes the dropdown when pressing Escape.
     *
     * @param event - Document keydown event.
     */
    function handleWindowKeydown(event: KeyboardEvent): void {
        if (menuOpen && event.key === "Escape") {
            menuOpen = false;
        }
    }
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleWindowKeydown} />

<nav class="navbar navbar-expand bg-dark navbar-dark" id="navbar">
    {#if showHomeExtras}
        <span class="navbar-brand">
            Dawson Mock Schedule Builder{#if activeSemester}<span class="navbar-brand-800"
                >{" "}&bull; Updated for {activeSemester}</span
            >{/if}
        </span>
    {:else}
        <a class="navbar-brand" href="/">Dawson Mock Schedule Builder</a>
    {/if}

    <span class="navbar-brand text-end nav-attribution">
        Made by Lucas<span class="navbar-brand-930">{" "}&bull; &#10084; Enriched Science</span>
    </span>

    {#if showHomeExtras}
        <ul class="navbar-nav ms-3">
            <li class="nav-item dropdown" bind:this={menuContainerEl}>
                <button
                    type="button"
                    class="nav-link border-0 bg-transparent"
                    id="navbar-menu"
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                    onclick={toggleMenu}
                >
                    <Icon name="menu" class="nav-icon" />Menu
                </button>

                {#if menuOpen}
                    <div class="dropdown-menu dropdown-menu-end show" role="menu" aria-labelledby="navbar-menu">
                        <h6 class="dropdown-header">Schedule Tools</h6>
                        <button
                            type="button"
                            class="dropdown-item"
                            role="menuitem"
                            onclick={() => runAction(onClearSchedule)}
                        >
                            <Icon name="delete" class="dropdown-icon" />Clear schedule
                        </button>
                        <button
                            type="button"
                            class="dropdown-item"
                            role="menuitem"
                            onclick={() => runAction(onExportPng)}
                        >
                            <Icon name="image" class="dropdown-icon" />Export schedule as PNG
                        </button>
                        <button
                            type="button"
                            class="dropdown-item"
                            role="menuitem"
                            onclick={() => runAction(onPrintSchedule)}
                        >
                            <Icon name="print" class="dropdown-icon" />Print schedule
                        </button>

                        <div class="dropdown-divider"></div>

                        <h6 class="dropdown-header">Multiple Schedules</h6>
                        <button
                            type="button"
                            class="dropdown-item"
                            role="menuitem"
                            onclick={() => runAction(onSaveSchedule)}
                        >
                            <Icon name="save" class="dropdown-icon" />Save schedule for later
                        </button>
                        <button
                            type="button"
                            class="dropdown-item"
                            role="menuitem"
                            onclick={() => runAction(onLoadSchedule)}
                        >
                            <Icon name="file_upload" class="dropdown-icon" />Load saved schedule
                        </button>

                        <div class="dropdown-divider"></div>

                        <h6 class="dropdown-header">Help</h6>
                        <a
                            class="dropdown-item"
                            href="/feedback"
                            target="_blank"
                            rel="noopener noreferrer"
                            role="menuitem"
                            onclick={() => (menuOpen = false)}
                        >
                            <Icon name="forum" outlined class="dropdown-icon" />Send feedback
                        </a>
                        <button
                            type="button"
                            class="dropdown-item"
                            role="menuitem"
                            onclick={() => runAction(onOpenAbout)}
                        >
                            <Icon name="info" class="dropdown-icon" />About
                        </button>
                        <button
                            type="button"
                            class="dropdown-item"
                            role="menuitem"
                            onclick={() => runAction(onLaunchTutorial)}
                        >
                            <Icon name="help" class="dropdown-icon" />Launch tutorial
                        </button>
                    </div>
                {/if}
            </li>
        </ul>
    {/if}
</nav>
