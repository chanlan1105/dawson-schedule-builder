<script module lang="ts">
    let nextInstanceId = 0;
</script>

<script lang="ts">
    import Icon from "$lib/components/layout/Icon.svelte";
    import type { MatchedRmpRecord, RatingDistribution, TeacherRatingEntry } from "$lib/types/ratings";

    const DAWSON_SCHOOL_ID = 12044;
    const COLLAPSE_THRESHOLD = 2;
    const STAR_LEVELS = [5, 4, 3, 2, 1] as const;
    const SURNAME_PREFIXES = new Set([
        "al",
        "ben",
        "da",
        "de",
        "del",
        "della",
        "des",
        "di",
        "du",
        "el",
        "la",
        "le",
        "lo",
        "mac",
        "mc",
        "saint",
        "sainte",
        "san",
        "santa",
        "st",
        "van",
        "von"
    ]);

    interface BreakdownRow {
        stars: number;
        count: number;
        widthPct: number;
    }

    interface DisplayRatingItem {
        teacherName: string;
        shortLabel: string;
        popoverId: string;
        interestAttrs: Record<string, string>;
        rating: MatchedRmpRecord | null;
        hasRatings: boolean;
        barHeights: number[];
        breakdownRows: BreakdownRow[];
        showNameNote: boolean;
        profileUrl: string | null;
        searchUrl: string;
    }

    interface Props {
        ratings: TeacherRatingEntry[];
        updatedAt?: string;
        compact?: boolean;
    }

    let { ratings, updatedAt, compact = false }: Props = $props();

    const instancePrefix = `rmp-pop-${++nextInstanceId}`;
    let expanded = $state(false);

    /* --- Formatting Helpers --------------------------------------------------------- */

    /**
     * Extracts the display surname (including common compound prefixes like `"Lo Raso"`).
     *
     * @param fullName - Individual Dawson teacher name.
     * @returns Surname string for compact multi-teacher labelling.
     */
    function extractSurname(fullName: string): string {
        const tokens = fullName.trim().split(/\s+/).filter(Boolean);
        if (tokens.length <= 1) {
            return fullName.trim();
        }

        let start = tokens.length - 1;
        while (start > 1 && SURNAME_PREFIXES.has(tokens[start - 1].toLowerCase())) {
            start -= 1;
        }
        return tokens.slice(start).join(" ");
    }

    /**
     * Normalizes two names to detect whether the matched RMP name differs meaningfully from Dawson's name.
     *
     * @param dawsonName - Dawson timetable teacher name.
     * @param rmpName - Matched RateMyProfessors display name.
     * @returns `true` if the matched RMP name should be noted in the breakdown popover.
     */
    function shouldShowMatchedNameNote(dawsonName: string, rmpName: string): boolean {
        const norm = (value: string): string =>
            value
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .toLowerCase()
                .replace(/\s+/g, " ")
                .trim();
        return norm(dawsonName) !== norm(rmpName);
    }

    /**
     * Formats the dataset ISO timestamp into a concise human-readable date in UTC
     * so SSR and client hydration always produce identical text.
     *
     * @param isoDate - ISO 8601 timestamp string, or `undefined`.
     * @returns Formatted date string (e.g. `"Dec 25, 2026"`), or `null` if invalid.
     */
    function formatUpdatedDate(isoDate: string | undefined): string | null {
        if (!isoDate) {
            return null;
        }

        const parsed = new Date(isoDate);
        if (Number.isNaN(parsed.getTime())) {
            return null;
        }

        return parsed.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            timeZone: "UTC"
        });
    }

    /**
     * Computes scaled bar heights (`0`–`100`%) for the 5-bar mini histogram (`1★` → `5★`).
     * Non-zero buckets keep a minimum 20% sliver so rare ratings remain visible.
     *
     * @param distribution - Rating counts `[r1, r2, r3, r4, r5]`.
     * @returns Array of 5 percentage heights matching `1★` through `5★`.
     */
    function getMiniHistogramHeights(distribution: RatingDistribution): number[] {
        const maxVal = Math.max(...distribution, 1);
        return distribution.map((count) => {
            if (count <= 0) return 0;
            return Math.max(20, Math.round((count / maxVal) * 100));
        });
    }

    /**
     * Computes the 5 horizontal breakdown rows (`5★` down to `1★`) for the popover.
     *
     * @param distribution - Rating counts `[r1, r2, r3, r4, r5]`.
     * @returns Ordered breakdown rows for rendering.
     */
    function buildBreakdownRows(distribution: RatingDistribution): BreakdownRow[] {
        const maxVal = Math.max(...distribution, 1);
        return STAR_LEVELS.map((stars) => {
            const count = distribution[stars - 1];
            const widthPct = count <= 0 ? 0 : Math.max(4, Math.round((count / maxVal) * 100));
            return { stars, count, widthPct };
        });
    }

    /**
     * Builds the direct RateMyProfessors profile URL for a matched professor.
     *
     * @param legacyId - RMP numeric professor ID.
     * @returns Absolute RMP professor URL.
     */
    function getProfileUrl(legacyId: number): string {
        return `https://www.ratemyprofessors.com/professor/${legacyId}`;
    }

    /**
     * Builds a Dawson-scoped RateMyProfessors search URL for an unmatched teacher.
     *
     * @param teacherName - Dawson teacher name to search for.
     * @returns Absolute RMP Dawson professor search URL.
     */
    function getSearchUrl(teacherName: string): string {
        return `https://www.ratemyprofessors.com/search/professors/${DAWSON_SCHOOL_ID}?q=${encodeURIComponent(teacherName)}`;
    }

    /* --- Derived Display Models ----------------------------------------------------- */

    let orderedRatings = $derived.by(() => {
        if (ratings.length <= COLLAPSE_THRESHOLD) {
            return ratings;
        }
        const rated = ratings.filter((entry) => entry.rating !== null && entry.rating.numRatings > 0);
        const unrated = ratings.filter((entry) => entry.rating === null || entry.rating.numRatings === 0);
        return [...rated, ...unrated];
    });

    let hasOverflow = $derived(orderedRatings.length > COLLAPSE_THRESHOLD);
    let hiddenCount = $derived(Math.max(0, orderedRatings.length - COLLAPSE_THRESHOLD));
    let showTeacherLabels = $derived(ratings.length > 1);
    let formattedUpdatedDate = $derived(formatUpdatedDate(updatedAt));

    let displayItems = $derived.by<DisplayRatingItem[]>(() => {
        const surnames = new Map<string, string>();
        const surnameCounts = new Map<string, number>();

        for (const entry of orderedRatings) {
            const surname = extractSurname(entry.teacherName);
            const key = surname.toLowerCase();
            surnames.set(entry.teacherName, surname);
            surnameCounts.set(key, (surnameCounts.get(key) ?? 0) + 1);
        }

        const visible =
            hasOverflow && !expanded ? orderedRatings.slice(0, COLLAPSE_THRESHOLD) : orderedRatings;

        return visible.map((entry, index) => {
            const surname = surnames.get(entry.teacherName) ?? entry.teacherName;
            const isDuplicate = (surnameCounts.get(surname.toLowerCase()) ?? 0) > 1;
            const firstInitial = entry.teacherName.trim().charAt(0);
            const shortLabel = isDuplicate && firstInitial ? `${firstInitial}. ${surname}` : surname;
            const popoverId = `${instancePrefix}-${index}`;
            const rating = entry.rating;
            const hasRatings = rating !== null && rating.numRatings > 0;

            return {
                teacherName: entry.teacherName,
                shortLabel,
                popoverId,
                interestAttrs: { interestfor: popoverId },
                rating,
                hasRatings,
                barHeights: hasRatings && rating ? getMiniHistogramHeights(rating.distribution) : [],
                breakdownRows: hasRatings && rating ? buildBreakdownRows(rating.distribution) : [],
                showNameNote: rating ? shouldShowMatchedNameNote(entry.teacherName, rating.rmpName) : false,
                profileUrl: rating ? getProfileUrl(rating.legacyId) : null,
                searchUrl: getSearchUrl(entry.teacherName)
            };
        });
    });

    /* --- Event Guards --------------------------------------------------------------- */

    /**
     * Stops clicks inside rating controls from bubbling up to `SectionOptionCard`.
     *
     * @param event - Pointer or mouse click event.
     */
    function stopPropagation(event: Event): void {
        event.stopPropagation();
    }

    /**
     * Prevents Enter/Space key presses on rating buttons/links from triggering card activation.
     *
     * @param event - Keyboard event on a nested interactive control.
     */
    function stopCardKeydown(event: KeyboardEvent): void {
        if (event.key === "Enter" || event.key === " ") {
            event.stopPropagation();
        }
    }

    /**
     * Toggles expanded state for sections with 3+ teachers without activating the parent card.
     *
     * @param event - Click event on the `+N more` / `Show less` button.
     */
    function handleToggleExpand(event: MouseEvent): void {
        event.stopPropagation();
        expanded = !expanded;
    }
</script>

<div class={["rmp-ratings", { "rmp-compact": compact }]}>
    {#each displayItems as item (item.teacherName)}
        <div class="rmp-entry">
            {#if showTeacherLabels}
                <span class="rmp-teacher-label" title={item.teacherName}>{item.shortLabel}:</span>
            {/if}

            {#if item.hasRatings && item.rating && item.profileUrl}
                <button
                    type="button"
                    class="rmp-summary-btn"
                    popovertarget={item.popoverId}
                    popovertargetaction="show"
                    {...item.interestAttrs}
                    aria-expanded="false"
                    aria-label={`Rating ${item.rating.avgRating.toFixed(1)} out of 5 from ${item.rating.numRatings} ratings for ${item.teacherName}. Activate for rating breakdown.`}
                    onclick={stopPropagation}
                    onkeydown={stopCardKeydown}
                >
                    <span class="rmp-score-group">
                        <span class="rmp-score">{item.rating.avgRating.toFixed(1)}</span><span class="rmp-scale">/5</span>
                        <span class="rmp-count">({item.rating.numRatings})</span>
                    </span>
                    <span class="rmp-hist-bars" aria-hidden="true">
                        {#each item.barHeights as heightPct, barIndex (barIndex)}
                            <span class="rmp-hist-col">
                                {#if heightPct > 0}
                                    <span class="rmp-hist-bar" style={`height: ${heightPct}%`}></span>
                                {/if}
                            </span>
                        {/each}
                    </span>
                </button>

                <div id={item.popoverId} popover="hint" role="tooltip" class="rmp-breakdown-popover">
                    <div class="rmp-popover-header">
                        <div class="rmp-popover-title">{item.teacherName}</div>
                        {#if item.showNameNote}
                            <div class="rmp-popover-subtitle">RMP: {item.rating.rmpName}</div>
                        {/if}
                        {#if item.rating.mergedCount && item.rating.mergedCount > 1}
                            <div class="rmp-popover-subtitle">
                                Combined from {item.rating.mergedCount} RMP profiles
                            </div>
                        {/if}
                    </div>

                    <div class="rmp-dist-rows">
                        {#each item.breakdownRows as row (row.stars)}
                            <div class="rmp-dist-row">
                                <span class="rmp-dist-label">{row.stars}&#9733;</span>
                                <span class="rmp-dist-track" aria-hidden="true">
                                    {#if row.widthPct > 0}
                                        <span class="rmp-dist-fill" style={`width: ${row.widthPct}%`}></span>
                                    {/if}
                                </span>
                                <span class="rmp-dist-count">{row.count}</span>
                            </div>
                        {/each}
                    </div>

                    {#if item.rating.avgDifficulty !== null || item.rating.wouldTakeAgainPercent !== null}
                        <div class="rmp-popover-meta">
                            {#if item.rating.avgDifficulty !== null}
                                <span>Difficulty: {item.rating.avgDifficulty.toFixed(1)}/5</span>
                            {/if}
                            {#if item.rating.wouldTakeAgainPercent !== null}
                                <span>Would take again: {item.rating.wouldTakeAgainPercent}%</span>
                            {/if}
                        </div>
                    {/if}

                    {#if formattedUpdatedDate}
                        <div class="rmp-popover-footer">Data from RateMyProfessors as of {formattedUpdatedDate}</div>
                    {/if}
                </div>

                <a
                    class="rmp-link-btn"
                    href={item.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Open ${item.rating.rmpName} on RateMyProfessors`}
                    aria-label={`Open ${item.rating.rmpName} on RateMyProfessors (opens in new tab)`}
                    onclick={stopPropagation}
                    onkeydown={stopCardKeydown}
                >
                    <Icon name="open_in_new" />
                </a>
            {:else if item.rating && item.profileUrl}
                <span class="rmp-empty">No ratings</span>
                <a
                    class="rmp-link-btn"
                    href={item.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Open ${item.rating.rmpName} on RateMyProfessors`}
                    aria-label={`Open ${item.rating.rmpName} on RateMyProfessors (opens in new tab)`}
                    onclick={stopPropagation}
                    onkeydown={stopCardKeydown}
                >
                    <Icon name="open_in_new" />
                </a>
            {:else}
                <span class="rmp-empty">No ratings</span>
                <a
                    class="rmp-link-btn"
                    href={item.searchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Search ${item.teacherName} on RateMyProfessors`}
                    aria-label={`Search ${item.teacherName} on RateMyProfessors (opens in new tab)`}
                    onclick={stopPropagation}
                    onkeydown={stopCardKeydown}
                >
                    <Icon name="open_in_new" />
                </a>
            {/if}
        </div>
    {/each}

    {#if hasOverflow}
        <button
            type="button"
            class="rmp-more-btn"
            onclick={handleToggleExpand}
            onkeydown={stopCardKeydown}
        >
            {#if expanded}
                Show less
            {:else}
                +{hiddenCount} more
            {/if}
        </button>
    {/if}
</div>
