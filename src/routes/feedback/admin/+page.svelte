<script lang="ts">
    import Navbar from "$lib/components/layout/Navbar.svelte";
    import type { FeedbackCategory, FeedbackRow } from "$lib/types/feedback";
    import type { ActionData, PageData } from "./$types";

    interface Props {
        data: PageData;
        form: ActionData;
    }

    let { data, form }: Props = $props();

    let categoryFilter = $state<"all" | FeedbackCategory>("all");
    let searchQuery = $state("");

    /* --- Derived Counts & Filtered Entries ------------------------------------------ */

    let counts = $derived.by(() => {
        const totals = { total: data.entries.length, bug: 0, feature: 0, comment: 0 };
        for (const entry of data.entries) {
            if (entry.category === "bug") {
                totals.bug += 1;
            } else if (entry.category === "feature") {
                totals.feature += 1;
            } else if (entry.category === "comment") {
                totals.comment += 1;
            }
        }
        return totals;
    });

    let filteredEntries = $derived.by(() => {
        const query = searchQuery.trim().toLowerCase();
        return data.entries.filter((entry) => {
            if (categoryFilter !== "all" && entry.category !== categoryFilter) {
                return false;
            }

            if (query.length === 0) {
                return true;
            }

            const haystack = [entry.user_name ?? "", entry.user_email ?? "", entry.feedback]
                .join(" ")
                .toLowerCase();
            return haystack.includes(query);
        });
    });

    /* --- Formatting Helpers --------------------------------------------------------- */

    /**
     * Formats an ISO-8601 timestamp into the viewer's local date and time, or returns a
     * legacy fallback label when `created_at` is `null`.
     *
     * @param isoDate - Timestamp string from D1, or `null`.
     * @returns Display timestamp string.
     */
    function formatTimestamp(isoDate: string | null): string {
        if (!isoDate) {
            return "Legacy (no date)";
        }

        const parsed = new Date(isoDate);
        if (Number.isNaN(parsed.getTime())) {
            return isoDate;
        }

        return parsed.toLocaleString();
    }

    /**
     * Maps a feedback category code to its human-readable label.
     *
     * @param category - Feedback category string.
     * @returns Friendly category label.
     */
    function getCategoryLabel(category: FeedbackCategory): string {
        switch (category) {
            case "bug":
                return "Bug Report";
            case "feature":
                return "Feature Request";
            default:
                return "Other Comment";
        }
    }

    /**
     * Maps a feedback category code to its Bootstrap badge background class.
     *
     * @param category - Feedback category string.
     * @returns Bootstrap colour utility class.
     */
    function getCategoryBadgeClass(category: FeedbackCategory): string {
        switch (category) {
            case "bug":
                return "bg-danger";
            case "feature":
                return "bg-primary";
            default:
                return "bg-secondary";
        }
    }

    /**
     * Returns trimmed email address if present, otherwise `null`.
     *
     * @param entry - Feedback database row.
     * @returns Email string or `null`.
     */
    function getTrimmedEmail(entry: FeedbackRow): string | null {
        const value = entry.user_email?.trim();
        return value && value.length > 0 ? value : null;
    }

    /**
     * Returns trimmed name if present, otherwise `null`.
     *
     * @param entry - Feedback database row.
     * @returns Name string or `null`.
     */
    function getTrimmedName(entry: FeedbackRow): string | null {
        const value = entry.user_name?.trim();
        return value && value.length > 0 ? value : null;
    }
</script>

<svelte:head>
    <title>Dawson Mock Schedule Builder - Feedback Admin</title>
    <meta name="robots" content="noindex" />
</svelte:head>

<Navbar />

<main class="container-fluid px-5 py-3">
    {#if !data.authenticated}
        <div class="d-flex justify-content-center py-5">
            <div class="card shadow-sm w-100 auth-card">
                <div class="card-body p-4">
                    <h2 class="h4 mb-2">Admin Authentication</h2>
                    <p class="text-muted small mb-3">
                        Enter your signed admin JWT token (generated with
                        <code>devtools/auth/jwt.mjs</code>) to view feedback submissions.
                    </p>

                    {#if form?.error}
                        <div class="alert alert-danger py-2 px-3 small" role="alert">
                            {form.error}
                        </div>
                    {/if}

                    <form method="POST" action="?/login">
                        <div class="mb-3">
                            <label class="form-label" for="admin-token">Admin JWT token</label>
                            <input
                                type="password"
                                class="form-control"
                                id="admin-token"
                                name="token"
                                autocomplete="off"
                                required
                            />
                        </div>
                        <button type="submit" class="btn btn-primary w-100">Sign In</button>
                    </form>
                </div>
            </div>
        </div>
    {:else}
        <div
            class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3 pb-2 border-bottom"
        >
            <div class="d-flex flex-wrap align-items-center gap-2">
                <h2 class="h3 mb-0 me-2">Feedback Submissions</h2>
                <span class="badge rounded-pill bg-dark">Total: {counts.total}</span>
                <span class="badge rounded-pill bg-danger">Bug Reports: {counts.bug}</span>
                <span class="badge rounded-pill bg-primary">
                    Feature Requests: {counts.feature}
                </span>
                <span class="badge rounded-pill bg-secondary">
                    Other Comments: {counts.comment}
                </span>
            </div>

            <form method="POST" action="?/logout">
                <button type="submit" class="btn btn-outline-secondary btn-sm">Sign Out</button>
            </form>
        </div>

        {#if data.loadError}
            <div class="alert alert-danger" role="alert">{data.loadError}</div>
        {/if}

        <div class="row g-2 mb-3">
            <div class="col-sm-4 col-md-3 col-lg-2">
                <label class="form-label small text-muted mb-1" for="category-filter">
                    Category
                </label>
                <select
                    id="category-filter"
                    class="form-select form-select-sm"
                    bind:value={categoryFilter}
                >
                    <option value="all">All</option>
                    <option value="bug">Bug Report</option>
                    <option value="feature">Feature Request</option>
                    <option value="comment">Other Comment</option>
                </select>
            </div>

            <div class="col-sm-8 col-md-6 col-lg-4">
                <label class="form-label small text-muted mb-1" for="search-filter">Search</label>
                <input
                    id="search-filter"
                    type="search"
                    class="form-control form-control-sm"
                    placeholder="Filter by name, email, or message..."
                    bind:value={searchQuery}
                />
            </div>
        </div>

        {#if filteredEntries.length === 0}
            <div class="alert alert-secondary" role="status">
                {#if data.entries.length === 0}
                    No feedback submissions found yet.
                {:else}
                    No submissions match the current filters.
                {/if}
            </div>
        {:else}
            <div class="table-responsive">
                <table class="table table-hover align-middle feedback-table">
                    <thead class="table-light">
                        <tr>
                            <th scope="col" class="col-date">Date / Time</th>
                            <th scope="col" class="col-category">Category</th>
                            <th scope="col" class="col-user">User</th>
                            <th scope="col">Message</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each filteredEntries as entry (entry.id)}
                            <tr>
                                <td class="small text-nowrap">
                                    <span class={{ "text-muted": !entry.created_at }}>
                                        {formatTimestamp(entry.created_at)}
                                    </span>
                                </td>
                                <td>
                                    <span class={["badge", getCategoryBadgeClass(entry.category)]}>
                                        {getCategoryLabel(entry.category)}
                                    </span>
                                </td>
                                <td class="small">
                                    {#if getTrimmedName(entry)}
                                        <div class="fw-semibold">{getTrimmedName(entry)}</div>
                                    {:else}
                                        <div class="fst-italic text-muted">Anonymous</div>
                                    {/if}

                                    {#if getTrimmedEmail(entry)}
                                        <a href={`mailto:${getTrimmedEmail(entry)}`}
                                            >{getTrimmedEmail(entry)}</a
                                        >
                                    {/if}
                                </td>
                                <td class="feedback-message">{entry.feedback}</td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        {/if}
    {/if}
</main>

<style lang="scss">
    .auth-card {
        max-width: 28rem;
    }

    .feedback-table {
        min-width: 42rem;
    }

    .col-date {
        width: 12rem;
    }

    .col-category {
        width: 9rem;
    }

    .col-user {
        width: 14rem;
    }

    .feedback-message {
        white-space: pre-wrap;
        word-break: break-word;
    }
</style>
