# Dawson Mock Schedule Builder — SvelteKit (Svelte 5 + TypeScript) Rewrite Plan

## Overview & Key Architectural Decisions

This document specifies the complete rewrite of **Dawson Mock Schedule Builder** (`Schedule_Maker`) from a legacy vanilla HTML/jQuery/Bootstrap 4 + Cloudflare Pages Functions application into **SvelteKit (Svelte 5 runes + TypeScript)** deployed on **Cloudflare Pages** (`@sveltejs/adapter-cloudflare`) with **Cloudflare D1**.

> **Instruction for Downstream Coding Agents:** Follow the specifications, data contracts, and phase acceptance criteria in this document strictly. Preserve visual fidelity and existing `localStorage` / D1 production compatibility while fixing the documented legacy bugs.

### Confirmed Product & Architecture Decisions
1. **Runtime & Hosting:** SvelteKit 2 (Svelte 5 + TypeScript) with `@sveltejs/adapter-cloudflare`, deployed to Cloudflare Pages and bound to the existing production Cloudflare D1 database (`schedule-maker-db`, binding `DB`). Local dev omits `"remote": true` on the D1 binding so `vite dev` uses Wrangler's local emulator instead of opening remote connections.
2. **Semester Data Layer (Zero Code Edits per Semester):** Timetable data lives as static JSON files in the repository alongside a single `manifest.json` metadata file. `devtools/timetable_fetch/` writes the new `<semesterId>.json` file and updates `manifest.json` automatically; committing and pushing deploys the new semester without touching application source code or consuming D1 read quotas. D1 remains dedicated strictly to the Feedback system. Legacy `Data/*.js` files (`f2023.js`–`w2025.js`) are retired/removed.
3. **Single Active Semester & `localStorage` Compatibility:** The app serves a single active semester at a time (driven by `manifest.json`). Existing `lucas/*` `localStorage` keys are preserved for seamless mid-semester migration, and the existing semester-rollover wipe behavior (with the returning-user welcome notice) is retained.
4. **Styling & UI Dependencies:** Upgrade from Bootstrap 4.3 CDN to **Bootstrap 5 (precompiled `bootstrap/dist/css/bootstrap.min.css`)** imported ahead of `src/styles/app.scss`, alongside scoped Svelte styles and existing SCSS tokens, maintaining visual parity with the current app while avoiding Sass deprecation warnings from compiling Bootstrap 5 SCSS. Drop **jQuery**, **Popper v1**, **Moment.js**, **Tempus Dominus**, **Font Awesome 4**, and dead **jsPDF** dependencies, replacing all interactive widgets (modals, popovers, accordions, autocomplete, 30-minute time selectors) with native Svelte 5 state-driven components.
5. **Calendar Grid & Timetable Edge Cases:**
   - Default the weekly grid to **8:00–18:00**, and **dynamically extend** grid rows in 30-minute increments up to **22:00** whenever an added, previewed, or loaded course has sessions ending after 18:00.
   - Support **online / unscheduled (`day: null`)** timeslots without crashing or rendering broken grid blocks.
   - Expand **Complementary Courses** matching to include **French complementary courses** (`-FW*-` and `-FX*-`) alongside English complementary courses (`-BW*-` and `-BX*-`), while continuing to exclude General Education Block B English (`BXE`) and Humanities (`BXH`, `FXH`).
6. **Auxiliary Features Included:**
   - Preserve **Print schedule** alongside **Export schedule as PNG** (using print CSS + `window.print()` rather than popup timers, and dropping unused `jsPDF`).
   - Implement a **config-driven Developer Announcement Modal** controlled via `manifest.json` with a 7-day dismissal cookie (`dismiss_dev_message`), replacing the hardcoded `#dev-message-modal`.
   - Build a **functional `/feedback/admin` dashboard UI** backed by the existing HS256 JWT cookie authentication (`authtoken` verified with `JWT_ENCODING_SECRET`) and the D1 `Feedback` table.

---

## 1. Functional & UI Specification

### 1.1 Screens & Global Shell

The application consists of three pages sharing a common top navigation bar, Bootstrap 5 base styling, Google Material Icons (`Material Icons` and `Material Icons Outlined`), and favicon `/Media/icon.png`:

| Screen | Path | Document Title | Indexing / SEO Meta |
| :--- | :--- | :--- | :--- |
| **Schedule Builder** | `/` | `Dawson Mock Schedule Builder` | Meta description (`Mock schedule builder for Dawson College. Enter your courses, search through the available sections, and build a mock schedule in preparation for registration.`) + `google-site-verification` (`VR47yePspd3cDyeyr8fFzuc_mMp-SmsSdlg-L4JnLec`) |
| **Send Feedback** | `/feedback` | `Dawson Mock Schedule Builder - Send Feedback` | `robots: noindex` |
| **Feedback Admin** | `/feedback/admin` | `Dawson Mock Schedule Builder - Feedback Admin` | `robots: noindex` |

*(Note: Requests to legacy `/public.html` or `/index.html` should redirect permanently to `/`.)*

#### Top Navigation Bar
- **Appearance:** Sticky top (`position: sticky; top: 0; z-index: 10`), dark background (`bg-dark navbar-dark`), padding `0.7rem 2rem`, bottom drop shadow `0 -0.125rem 0.3125rem 0.3125rem rgba(108, 117, 125, 0.8)`.
- **Left Brand (`flex-grow: 1`):** Displays `Dawson Mock Schedule Builder`. On the `/` route only, appends ` • Updated for <ACTIVE_SEMESTER>` (e.g., ` • Updated for W2027`) with symmetric single-space spacing on both sides of `•` (use explicit `{" "}&bull; ` in Svelte so template whitespace trimming does not collapse the leading space), which hides below `800px` viewport width (`max-width: 799px`). On `/feedback` and `/feedback/admin`, clicking the left brand navigates back to `/`.
- **Right Attribution (`flex-grow: 1`, right-aligned, `1em` font size):** Displays `Made by Lucas` followed by ` • ❤ Enriched Science` with symmetric single-space spacing on both sides of `•` (`{" "}&bull; `), where the suffix hides below `930px` viewport width (`max-width: 929px`).
- **Overflow Menu (shown on `/` only):** Rightmost nav item labeled `Menu` (`#navbar-menu`, styled with `.nav-link` and **not** `.btn`/`.btn-link` so button icon rules do not override `.nav-icon` size) preceded by a `1.5em` (`24px`) `menu` Material Icon vertically centered via flex `align-items: center` with no manual `top` offset. Clicking toggles a right-aligned dropdown menu positioned flush with `#navbar-menu`'s right edge and opening downward and inward to the left (`top: 100%; right: 0; left: auto;`, never overflowing off the right edge of the viewport; `box-shadow: 0.125rem 0.125rem 0.3rem rgba(108, 117, 125, 0.8)`). All dropdown item icons (`1.25rem` / `20px`) are vertically centered via flex `align-items: center` with no manual `top` offset, and `.dropdown-item` links (including `Send feedback`) must **not** underline on hover. Three sections separated by horizontal dividers:
  1. **Header `Schedule Tools`:**
     - `Clear schedule` (`delete` icon)
     - `Export schedule as PNG` (`image` icon)
     - `Print schedule` (`print` icon)
  2. **Header `Multiple Schedules`:**
     - `Save schedule for later` (`save` icon)
     - `Load saved schedule` (`file_upload` icon)
  3. **Header `Help`:**
     - `Send feedback` (`forum` outlined icon; anchor opening `/feedback` in a new tab `target="_blank"`)
     - `About` (`info` icon; opens the Intro / About Modal)
     - `Launch tutorial` (`help` icon; starts the 6-step guided tutorial)

---

### 1.2 Startup Lifecycle, Modals & Onboarding Flow

When `/` loads in the browser, initialization executes in the following order:

1. **Delayed Loading Banner:**
   - Start a `750ms` timer when startup data loading begins.
   - If course catalog and schedule hydration have not completed within `750ms`, display a fixed top-right warning banner (`right: 1rem`, `z-index: 1`, `.alert-warning`, shadow `0 0.1rem 0.3rem -0.1rem #856404`, `shakeX` horizontal shake animation for `1s`) containing a small spinner and `Still loading courses and schedules, please wait…`.
   - Hide the banner immediately once startup finishes.
   - If fetching the course catalog fails, display an Alert Modal: `There was an error fetching the course list. Please try again later.`
2. **Semester Rollover Check:**
   - Compare `localStorage["lucas/schedule/sem"]` against the active semester ID from the manifest (e.g., `W2027`).
   - If they do not match:
     - If `localStorage["lucas/schedule/seenIntro"] === "true"` (returning user), queue an Alert Modal: `Welcome to the new semester. Your old <previousSemester> schedules will be erased so you can start fresh for <activeSemester>.`
     - Reset `localStorage["lucas/schedule/list"]` to `[]` and `localStorage["lucas/courseSchedule"]` to `{}`.
     - Write the active semester ID to `localStorage["lucas/schedule/sem"]`.
3. **Active & Saved Schedule Hydration:**
   - Parse `lucas/courseSchedule` and `lucas/schedule/list` from `localStorage` (falling back safely to `{}` and `[]` if corrupted).
   - Batch-fetch full section data for all non-custom courses currently in `courseSchedule` and render their grid bubbles, Course List entries, and Intensive Course entries with their saved colors. Render any custom courses directly from their stored `custom` payload.
4. **Startup Modals Sequence:**
   - **Developer Announcement Modal (Config-Driven):** If `manifest.announcement.enabled` is `true` and the browser cookie `dismiss_dev_message` is not `"true"`, open a large static-backdrop modal (`modal-lg`, non-dismissible via Escape or backdrop click):
     - Header: Configured title (default `A message from the developer`).
     - Body: Configured paragraphs of announcement text.
     - Footer: `Dismiss` (secondary button; closes modal for current page load only) and `Dismiss for 7 days` (primary button; sets `dismiss_dev_message=true` cookie with `Max-Age=604800; Path=/` and closes modal).
     - Defer checking the Intro Modal until the Developer Announcement Modal closes.
   - **Intro / About Modal:** If `localStorage["lucas/schedule/seenIntro"] !== "true"` (or when opened manually via `Menu -> About`), open a large static-backdrop modal (`modal-lg`, non-dismissible via Escape or backdrop click):
     - Header: `Lucas' Mock Schedule Creator for Dawson`
     - Body: Preserves the exact disclaimer text and external links (`target="_blank"` with `rel="noopener noreferrer"`):
       - Heading warning that this is **not** an official schedule generator and official registration must be done on Omnivox (`https://dawsoncollege.omnivox.ca`).
       - Data discrepancy disclaimer referencing the Timetable and Registration Guide (`https://timetable.dawsoncollege.qc.ca/`).
       - Caution note linking Timetable and Course Seats Available (`https://myintranet.dawsoncollege.qc.ca/registration/course.seats.php`).
       - Desktop/tablet modern browser note, tutorial explanation, and Omnivox *My College Services* fallback note.
     - Footer: `Skip tutorial` (link button; closes modal) and `Close and launch tutorial` (primary button; closes modal and starts Tutorial Step 0).
     - Closing the Intro Modal (via either button) sets both `lucas/schedule/seenIntro = "true"` and `lucas/schedule/seenColour = "true"`.
   - **Legacy Colour Feature Callout:** If `seenIntro === "true"` and `seenColour !== "true"`, display a top-placed popover on the `Course List` heading (`New! Customize the colours` — `You can now customize the colour of each of your courses from this menu`) for 12 seconds, then auto-hide and set `lucas/schedule/seenColour = "true"`.

---

### 1.3 Custom Queued Dialog Modals (Alert, Confirm, Prompt)

All modals across the application (startup Developer Announcement and Intro/About modals, Custom Course modal, Load Saved Schedule modal, and queued Alert/Confirm/Prompt dialogs) must **animate smoothly when shown and hidden** using Bootstrap's fade (`opacity`, `0.15s linear`) and vertical slide (`transform`, `0.3s ease-out`) transitions, disabling pointer events while closing and resetting transient modal form state only after the exit transition finishes. Under `prefers-reduced-motion: reduce`, disable the vertical slide and use a short `0.1s` opacity fade.

All application alerts, confirmations, and text prompts use a unified, Promise-based **FIFO modal queue** instead of native `window.alert/confirm/prompt`:
- **Visual Style & Animation:** Top-aligned Bootstrap `.modal-dialog` (no `modal-dialog-centered`) without a dark backdrop (`z-index: 1100`), modal body drop shadow `2px 2px 5px rgba(108, 117, 125, 0.8)`, heading `<h4>This page says</h4>`. Slides down from the top on open (`transform: translateY(-50px)` -> `translateY(0)`, `0.3s ease-out`, with `opacity: 0` -> `1`, `0.15s linear`), remains positioned near the top of the viewport, and slides back up on close before resolving/advancing the queue (respecting `prefers-reduced-motion: reduce`).
- **Queueing Rule:** Only one dialog modal may be visible at a time. Concurrent calls queue in FIFO order; the next queued dialog opens only after the current dialog finishes its close transition.
- **Variants:**
  - **Alert Dialog:** Message text + right-aligned `OK` (`btn-primary btn-sm`, `min-width: 3rem`, auto-focused on open; Enter/Escape dismisses).
  - **Confirm Dialog:** Message text (or multi-paragraph rich text for the post-save prompt) + right-aligned primary affirmative button (`btn-success btn-sm`, default label `Yes`, auto-focused) and negative button (`btn-outline-danger btn-sm ms-2`, default label `No`; Escape resolves `false`). Supports custom button label pairs when needed.
  - **Prompt Dialog:** Message text + small text input (`form-control form-control-sm mt-2 mb-3`, pre-filled default value/placeholder, text auto-selected on open; Enter submits) + right-aligned `OK` (`btn-success btn-sm`; resolves to `null` if trimmed value is empty, otherwise raw string) and `Cancel` (`btn-outline-danger btn-sm ms-2`; resolves to `false`, as does Escape).

---

### 1.4 Schedule Builder Workspace Layout (`/`)

Inside `<main class="container-fluid px-5 py-3">`, the page is structured into two Bootstrap `.row` bands:

1. **Upper Band (Search & Calendar):**
   - **Left Column (`col-lg-3`, `#course-options-sidebar`):** Course autocomplete, section filter buttons & collapsible filter panels, scrollable section option cards, and `Add course manually` trigger.
     - **Desktop (`>= 992px`):** Sidebar column acts as a relative scroll container (`position: relative; overflow: auto`) whose height matches the adjacent calendar column (`#course-options-container` positioned absolutely inside it so long section lists scroll vertically inside the sidebar rather than stretching the upper row).
     - **Mobile / Tablet (`<= 991px`):** Flows naturally above the calendar grid; `#course-options` becomes a horizontally scrolling flex strip of cards (`min-width: 15rem` for regular cards, `min-width: 30rem` for intensive cards).
   - **Right Column (`col-lg-9`, `#schedule`):** Weekly 5-day calendar grid (`Monday`–`Friday`) with stacked main and preview grid layers.
2. **Lower Band (Added Courses):**
   - **Left Column (`col-lg-3`, `#schedule-course-list`):** `<h4>Course List</h4>` followed by added regular and online/unscheduled courses, each with removal and color-picker controls.
   - **Right Column (`col-lg-9`, `#schedule-intensives-list`):** `<h4>Intensive Courses</h4>` followed by added intensive courses and their date/time/location tables.

---

### 1.5 Course Autocomplete & Section Filtering Flows

#### Course Search Input & Autocomplete
- **Header:** `<big>Select a course:</big>` with an inline small spinner shown only while fetching course sections.
- **Dataset:** All active-semester courses formatted as `"<courseCode> <courseName>"` (including `"ENR-SCI-XX Enriched Science"`) plus `"Complementary Courses"`.
- **Dropdown Trigger & Matching:**
  - Opens when the input value has **3 or more characters**.
  - Case-insensitive substring match against the dataset; matching characters in each suggestion are bolded (`<strong>`).
  - **Keyboard & Pointer Controls:**
    - `ArrowDown` / `ArrowUp`: Moves `.autocomplete-active` highlight (`background-color: var(--bs-primary); color: #fff`), wrapping from last to first and first to last.
    - `Enter`: Prevents form submission and selects the highlighted item (if one is active).
    - `Tab`: When the dropdown is open and non-empty, prevents default focus jump and selects the **first** matching item.
    - Clicking an item selects it; clicking anywhere outside closes the dropdown.
  - **Input Mutation Rule:** Typing or editing text in the input immediately disables all five `Search by:` buttons until an item is selected from the dropdown.
- **Selection Outcome:**
  - Resets any previously displayed section cards, active filter tab, open filter collapse panel, and validation messages.
  - If Tutorial Step 0 is active, advances to Step 1.
  - **Duplicate Guard:** If the chosen `courseCode` is already in the user's active schedule, show invalid feedback: `You have already added a section of that course to your schedule. To search for a different section, you must first remove the one you have already selected.` Do not fetch sections or enable filter buttons.
  - **Standard Course Selection:** Fetches sections for `courseCode`, hides the complementary warning alert, and enables all 5 filter buttons (`Section #`, `Teacher`, `Day`, `Try Best`, `Try All`). Shows appropriate inline error feedback on 404 or network/server failure.
  - **Complementary Courses Selection:** Fetches all English and French complementary courses matching `/^[A-Z0-9]{3}-[BF][XW][ACLMPSTX]-(?:03|DW)$/`, displays the yellow warning alert (`Note: You must select complementary courses that are outside your main field of study. Check your Program Handbook to see which courses you are eligible to take.`), enables **only** `Day`, `Try Best`, and `Try All`, and keeps `Section #` and `Teacher` disabled.

#### Section Filter Modes (`Search by:`)
Rendered as two compact outline-primary button groups (`[Section # | Teacher | Day]` and `[Try Best | Try All]`). Selecting a button marks it active, clears `#course-options`, and expands its corresponding panel (collapsing any other):

1. **`Section #` (Standard courses only):**
   - Renders `Select your section:` single `<select>` (`form-control-sm`) starting with a disabled `Select` placeholder.
   - Option label format:
     - If `teacher` contains a space (e.g., `"Geoff Carley"` or `"Alison Loader, Elliott Creton"`): `<ID> Teacher: <FirstInitial>. <SubstringAfterFirstSpace>`.
     - If `teacher` contains no space (e.g., `"TBA-381-A"`): `<ID> Teacher: <teacher>` *(fixes legacy bug that produced `T. TBA-381-A`)*.
   - Selecting an option immediately renders that section's card.
2. **`Teacher` (Standard courses only):**
   - Renders `Select desired teacher(s):` with subtext `Click and drag, or use CTRL+Click to select multiple`, and a `<select multiple>` (`min-height: 6rem; max-height: 10rem; resize: vertical`) of unique teacher strings sorted alphabetically.
   - Changing selection immediately renders all sections whose `teacher` matches any selected option.
3. **`Day`:**
   - Renders checkboxes for `Monday`, `Tuesday`, `Wednesday`, `Thursday`, `Friday`, a `Strict mode?` toggle switch (checked by default) with Strict ON/OFF explanation text, and a `Search` button (`btn-success btn-sm`).
   - **Validation:** Clicking `Search` with zero days checked displays `You must select at least one day.` *(fixes legacy `.hide()` bug)*.
   - **Filtering Logic:**
     - Non-intensive sections with weekday slots:
       - *Strict mode ON:* Every weekday slot (`M`–`F`) in the section must fall on one of the checked days (and the section must have at least one weekday slot).
       - *Strict mode OFF:* At least one weekday slot in the section falls on one of the checked days.
     - Intensive sections (and online-only sections with zero weekday slots) of the selected course(s) are included alongside matching weekday sections.
     - If zero cards are produced across the selected course(s), display `Sorry, there are no sections of this course which match your selection criteria.`
4. **`Try Best`:**
   - Renders explanatory paragraph and four numeric break inputs (`step="30"`, `min="0"`, required):
     - `Prefer break before class to be:` `At least` (default `0`, max dynamically capped at `before-max`) and `At most` (default `60`, min dynamically floored at `before-min`).
     - `Prefer break after class to be:` `At least` (default `0`, max dynamically capped at `after-max`) and `At most` (default `60`, min dynamically floored at `after-min`).
   - Renders two 30-minute time selectors (`Prefer that classes:`):
     - `Start at or after` (default `8:00`, selectable in 30-min steps from `8:00` up to `End at or before`).
     - `End at or before` (default `18:00`, selectable in 30-min steps from `Start at or after` up to `22:00`).
   - **Validation:** If any break number is invalid (negative, non-multiple of 30, or `min > max`), show `There are one or more errors that must be addressed. Make sure that your minimum and maximum break times are some multiple of 30 minutes.` and apply invalid input styling.
   - **Filtering Algorithm (Pure State Arithmetic):**
     1. Exclude any non-intensive section that conflicts with the active schedule.
     2. Exclude online-only sections with no weekday slots from weekday time/break checks (or include intensive/online-only sections separately, matching legacy behavior for intensives).
     3. For each candidate weekday section, group weekday slots by day (`M`–`F`) into daily spans `[day, earliestStartMinutes, latestEndMinutes]`.
     4. Require every daily span to satisfy `earliestStartMinutes >= preferredStartMin` and `latestEndMinutes <= preferredEndMax`.
     5. **Break Before Rule:** For each daily span, find all currently scheduled weekday slots on that same day ending at or before `earliestStartMinutes`. If none exist, the day passes. Otherwise let `gapBefore = earliestStartMinutes - max(scheduledEndMinutes)`; require `beforeMin <= gapBefore <= beforeMax`.
     6. **Break After Rule:** For each daily span, find all currently scheduled weekday slots on that same day starting at or after `latestEndMinutes`. If none exist, the day passes. Otherwise let `gapAfter = min(scheduledStartMinutes) - latestEndMinutes`; require `afterMin <= gapAfter <= afterMax` *(fixes legacy 30-minute off-by-one DOM traversal quirk)*.
     7. Prepend intensive sections of the course(s) to the passing weekday sections. If zero total sections are rendered, display `Sorry, there are no sections of this course which match your selection criteria.`
5. **`Try All`:**
   - Collapses any open filter panel and immediately renders all sections of the selected course (or all sections across every complementary course, grouped in course order).

---

### 1.6 Section Option Cards, Preview Overlay & Course Addition

#### Section Card Appearance
- Rendered inside `#course-options` as clickable `.card` tiles (`transition: background-color 0.25s ease-in-out`, hover background `rgb(240, 240, 240)`). Intensive sections add `.intensive`.
- `.card-body` uses a 2-column CSS grid (`grid-template-columns: min-content auto`), pairing `1rem` Material Icons in column 1 with `<p>` text in column 2:
  1. **Title Row (shown only if `section.title` exists OR in `Complementary Courses` mode):** `article` icon + bold `section.title ?? courseName`.
  2. **Teacher Row:** `person_outline` icon + bold `Teacher: <section.teacher>`.
  3. **Section Row:** `tag` icon + bold `Section: <section.ID>` (or `<courseCode> sect. <section.ID>` in `Complementary Courses` mode).
  4. **Schedule Row (`0.78rem`):** `schedule` icon + formatted times:
     - *Intensive section:* `This is an intensive, pre-semester, or compressed course. You can find the details of this course as well as Dawson's Intensive and Compressed Course Policy in the Timetable and Registration Guide.`
     - *Standard section:* One line per timeslot:
       - Weekday slot (`M`->`Mon`, `T`->`Tues`, `W`->`Wed`, `R`->`Thurs`, `F`->`Fri`): `<DayAbbrev> <H:MM>-<H:MM>`.
       - Unscheduled/online slot (`day === null` and `start === end`): `Online / Asynchronous`.
       - Non-weekday/weekend slot (`day === null` and `start !== end`, or `Saturday`/`Sunday`): `Weekend / Other <H:MM>-<H:MM>`.
  5. **Note Row (shown only if `section.note` exists, `0.78rem`):** `notes` icon + note text, rendering `<br>` delimiters as line breaks safely (no raw HTML injection).
- When cards render during Tutorial Step 1, advance tutorial to Step 2.

#### Card Activation & Preview Flow
- Clicking an inactive card:
  - Deactivates any previously active card and clears any existing preview bubbles.
  - Marks the clicked card `.active` (`background-color: rgb(62, 62, 62); cursor: default; position: relative`) and mounts a centered confirmation overlay (`width: 75%`, white `0.8rem` text: `Are you sure you want to add this course? You can always remove it later.`) with a full-width `btn-group-sm` containing `Add course` (`btn-success`) and `Cancel` (`btn-danger`).
  - Renders flashing translucent preview bubbles (`.course-bubble.preview`) on the `#schedule-preview` grid layer for all weekday (`M`–`F`) slots of that section, assigning the next palette color. (Preview bubbles render even over conflicting slots so the user can visually see where the section lands; intensive and online-only sections have no grid preview).
- Clicking `Cancel`: Removes `.active` state, unmounts the confirmation overlay, and clears `#schedule-preview`.
- Clicking `Add course`:
  - Clears `#schedule-preview`.
  - Checks duplicate course code in `courseSchedule` (important when browsing Complementary Courses where multiple sections of different/same courses appear): if duplicate, shows Alert Modal `You already have that course in your schedule.`
  - Checks weekday time conflict against currently scheduled courses: if any weekday slot overlaps an occupied 30-minute block, shows Alert Modal `This course conflicts with one or more courses already in your schedule` and aborts addition.
  - On success:
    - Assigns the next color from the 11-color palette (for non-intensive courses), adds the course to state and `localStorage["lucas/courseSchedule"]`, renders bubbles / Course List / Intensive Courses entry, clears `#course-options`, resets filter buttons/accordions, clears and focuses `#course`, and advances Tutorial Step 2 -> Step 3 (or Step 4 if the added course has no grid bubbles).

---

### 1.7 Weekly Calendar Grid, Dynamic Evening Extension & Course Bubbles

#### Grid Structure & Dimensions
- **Header (`.schedule-header`):** 6-column CSS grid (`4rem repeat(5, minmax(0, 1fr))`), height `2rem`, centered labels: `Time`, `Monday`, `Tuesday`, `Wednesday`, `Thursday`, `Friday`.
- **Overlay Stack (`#schedule-overlay-parent`):** Single-cell CSS grid (`grid-template-areas: "overlay"`) stacking `#schedule-preview` and `#schedule-main` cleanly in the exact same coordinate space.
- **Rows & Time Axis:**
  - Each row represents **30 minutes** (`grid-auto-rows: 2rem` on main grid; `calc((100vh - 18.125rem - 1.5em - 5px) / <rowCount - 1>)` on the Load Schedule modal preview grid).
  - **Dynamic End-Time Rule:**
    - Base range is **8:00 to 18:00** (20 half-hour intervals + 1 bottom boundary row at `18:00` = 21 rows).
    - Compute `effectiveMaxTime` = maximum of `1800` and the end time of any weekday slot across currently scheduled courses + any currently active preview section (capped at `2200`). In the Load Schedule modal, compute `effectiveMaxTime` from `1800` and the currently selected saved schedule.
    - When `effectiveMaxTime > 1800`, extend the time labels and day columns in 30-minute increments through `effectiveMaxTime` (e.g., up to `20:00` or `22:00`), shrinking back to `18:00` automatically when evening courses/previews are removed.
  - Time labels in column 1 are vertically shifted (`position: relative; top: -0.8rem`) so each timestamp aligns with the `border-top: 0.0625rem solid var(--lightgray)` horizontal rule of its corresponding half-hour cell.
  - On the main grid, every 30-minute timestamp (`8:00`, `8:30`, `9:00`, …) is labeled. On the compact Load Schedule modal grid, only full-hour timestamps (`8:00`, `9:00`, …) are labeled (each spanning 2 half-hour rows except the final boundary timestamp).

#### Course Bubbles & 11-Color Palette
- **Palette Order (`colours`):**
  1. `red` — `hsl(0, 81%, 46%)`
  2. `blue` — `hsl(246, 64%, 50%)`
  3. `green` — `hsl(117, 81%, 30%)`
  4. `orange` — `hsl(28, 73%, 40%)`
  5. `purple` — `hsl(303, 81%, 38%)`
  6. `teal` — `hsl(184, 63%, 38%)`
  7. `brown` — `hsl(30, 40%, 34%)`
  8. `crimson` — `hsl(0, 46%, 39%)`
  9. `indigo` — `hsl(284, 79%, 22%)`
  10. `cyan` — `hsl(220, 51%, 51%)`
  11. `stone` — `hsl(163, 29%, 35%)`
  *(Note: `config.js` orders indices 7–10 as `crimson`, `indigo`, `cyan`, `stone`; preserve that exact array order for default color cycling: `nonIntensiveCount % 11`.)*
- **Bubble Styling:**
  - `border-radius: 0.3rem`, `box-shadow: 0.1rem 0.1rem 0.3rem #0000004a`, `font-size: 0.8rem`, `padding: 0.1rem 0.4rem`, `height: 100%`, `overflow: hidden`, white text, `0.0625rem solid` darkened border.
  - Spans `((endMinutes - startMinutes) / 30)` grid rows starting at the slot's start row.
  - **Main Grid Bubble Content:**
    - Top-right `clear` Material Icon button (`.course-delete`, `float: right; position: relative; width: 1rem; height: 1rem; margin: 0 0 0 0.25rem; display: inline-flex; align-items: center; justify-content: center; line-height: 1;`, with the child `.material-icon` vertically centered at `line-height: 1`) so bubble title text wraps cleanly around it without overlapping.
      - Hidden at rest (`opacity: 0; top: -0.2rem`).
      - On bubble hover (outside `.export`/print), transitions (`top` and `opacity`, `0.25s ease-in-out`) to `opacity: 0.8; top: 0.3rem`, placing the button equidistant from the top and right edges of the bubble (`padding-top: 0.1rem` + `top: 0.3rem` = `padding-right: 0.4rem`).
      - On direct hover over `.course-delete`, provides visible feedback: `opacity: 1` and bold icon weight (`.material-icon { font-weight: bold; }`, overriding `.material-icon`'s default `font-weight: normal`).
      - Hidden during export/print. Clicking prompts confirmation to remove the course.
    - Bold **Course Title** (`section.title || courseName`).
    - **Code & Section line:**
      - Standard course: `<courseCode> sect. <Number(section.ID)>` (stripping leading zeroes, e.g., `00001` -> `1`).
      - Custom course: Uses user-provided `custom.code` and `custom.ID` (`<code > sect. <Number(ID)>` if both provided, `<code>` if only code provided, `Section <Number(ID)>` if only section provided, or omitted if neither provided — *fixes legacy bug where internal `CUSTOM-0` key rendered on the bubble*).
    - **Teacher line:** `teacher` string (if present).
  - **Preview Grid Bubble Content:** Same text lines without the `.course-delete` icon, animated with `flash` (`opacity: 0.3 <-> 0.6`, `2s linear infinite`).
  - **Load Modal Stub Bubble Content:** Bold **Course Title** only (no delete icon, no code/section, no teacher).

---

### 1.8 Course List, Colour Picker & Intensive Courses List

#### Course List (`#schedule-courses`, bottom-left `col-lg-3`)
- Lists all added non-intensive courses (including custom courses and online-only `day: null` courses).
- Layout per item: 2-column grid (`grid-template-columns: auto 5rem; margin-bottom: 1rem`).
  - **Left (`course-details`):**
    - Bold `course-title` (`cursor: pointer`, `text-decoration: line-through` on hover when not exporting). Clicking opens Confirm Dialog: `Are you sure you want to remove course <displayLabel> from your schedule?` (where `<displayLabel>` is `courseCode` for standard courses, or `custom.code || custom.title` for custom courses).
    - `course-code` (`0.85rem`, formatted identically to bubble code/section line; if an online-only course has no weekday grid slots, append a subtle `(Online)` indicator if no other schedule indicator exists).
    - `course-teacher` (`0.85rem`).
  - **Right (`course-controls`, right-aligned):**
    - Circular `2rem × 2rem` button (`border-radius: 50%`, background `var(--bubble-<colour>)`, white `format_color_fill` icon).
    - Clicking opens a popover anchored to the button (dismissed on outside click or Escape) containing a 4-column swatch grid (`repeat(4, 1.5rem)`, `gap: 0.3rem`) of all 11 circular `1.5rem × 1.5rem` color options.
    - The active color swatch displays a centered white `check` Material Icon. Clicking any swatch immediately updates the course's bubbles, swatch button, check mark, and `localStorage["lucas/courseSchedule"]`.

#### Intensive Courses List (`#schedule-intensives`, bottom-right `col-lg-9`)
- Lists all added courses with `intensive: true`.
- Layout per item: 2-column grid (`grid-template-columns: 1fr minmax(max-content, 2fr); margin-bottom: 1rem`).
  - **Left (`course-details`):** Bold clickable `course-title` (hover strikethrough + click-to-remove confirmation), `<courseCode> sect. <Number(ID)>`, and `teacher`.
  - **Right (`intensive-times` table, `0.85rem`):** Columns `Date`, `Time`, `Location`, rendering each `[date, time, room]` row from `section.schedule`.

---

### 1.9 Custom Course Modal (`Add course manually`)

- Opened via `Add course manually` button at the bottom of the left sidebar.
- **Fields & Layout:**
  - Heading `Course details` + helper `Only course title is required; other fields can be skipped.`
  - `Course title:` (required text input, `form-control-sm`).
  - Split row (`col-7` / `col-5`):
    - `Course code:` (optional text input, `form-control-sm`, CSS `text-transform: uppercase`, stored uppercased).
    - `Course section:` (optional integer input, `form-control-sm`, `min="1" step="1"`).
  - `Teacher:` (optional text input, `form-control-sm`).
  - Heading `Course schedule` + helper `Ensure that the timeslots you add do not conflict with your existing schedule!`
  - `Add time` button (`btn-sm w-100 btn-outline-secondary` with `add_circle_outline` icon) appends a row to a 4-column table (`[delete] | Day | Start Time | End Time`):
    - Column 1: Red `delete` icon (`rgb(212, 68, 68)`, opacity `0.5` -> `1` on hover) deletes the row.
    - Column 2 (`Day`): Required `<select>` (`Select` disabled placeholder + `Monday`..`Friday` -> `M, T, W, R, F`).
    - Column 3 (`Start Time`): Required 30-minute time selector (`8:00` through `21:30`).
    - Column 4 (`End Time`): Required 30-minute time selector (`8:30` through `22:00`, dynamically constrained to times **strictly greater than** `Start Time`).
  - *(Note: Zero timeslot rows is permitted if a user wants an unscheduled/online custom course entry in their Course List, matching legacy behavior where `tbody tr` can be empty.)*
- **Validation & Submission (`Create custom course`):**
  - Marks modal `.validated`. Checks that `Course title` is non-empty, every added timeslot row has Day, Start Time, and End Time with `Start Time < End Time`, **no two rows within the custom course overlap each other**, and **no row conflicts with existing active schedule courses**.
  - If any timeslot conflicts or is invalid, highlights the offending inputs with invalid red border styling and styles the schedule helper text as bold danger (`fw-bold text-danger`), keeping the modal open.
  - On valid submission:
    - Generates a unique non-colliding key `CUSTOM-<nextIndex>` (computed as `maxExistingCustomIndex + 1`, *fixing the legacy bug where `customCourseCount` was never incremented and overwrote `CUSTOM-0`*).
    - Assigns the next palette color, stores `{ custom: { title, code?, ID?, teacher?, schedule }, c: colour }` in `courseSchedule` and `localStorage`, resets all form fields/rows, and closes the modal.

---

### 1.10 Multiple Saved Schedules, Clear, Export PNG & Print

- **Clear Schedule (`Menu -> Clear schedule`):**
  - Opens Confirm Dialog: `Are you sure you want to remove all courses from your schedule and start again from scratch?`
  - On `Yes`, empties active `courseSchedule`, writes `"{}"` to `localStorage["lucas/courseSchedule"]`, and clears all grid bubbles and lists.
- **Save Schedule (`Menu -> Save schedule for later`):**
  - Opens Prompt Dialog: `What would you like to name this schedule?` (placeholder `Schedule #1`). If cancelled or blank, stops.
  - If a saved schedule with name `n` already exists, opens Confirm Dialog: `You already have a schedule called <name>. Would you like to overwrite it?` If `No`, stops; if `Yes`, replaces that entry.
  - Deep-clones the current `courseSchedule` *(fixes legacy shallow-reference mutation bug)*, appends `{ n: name, s: clonedSchedule }` to `savedSchedules`, and writes `localStorage["lucas/schedule/list"]`.
  - Opens Confirm Dialog with two paragraphs:
    - `Your schedule has been successfully saved. You can load it again from the overflow menu.`
    - `Would you like to restart and create a new schedule?`
  - If `Yes`, clears the active schedule immediately without a second confirmation prompt.
- **Load Saved Schedule (`Menu -> Load saved schedule`):**
  - If `savedSchedules` is empty, opens Alert Dialog: `You have no saved schedules.`
  - Otherwise opens `Select a schedule to load:` modal (`modal-lg`):
    - Shows `Loading, please wait` spinner while fetching any uncached section details referenced across `savedSchedules`, then displays the `<select>` dropdown (default `Select`) and the compact preview grid.
    - Footer buttons: `Cancel` (`btn-outline-danger`), `Delete saved schedule` (`btn-danger`, `delete` icon), `Load schedule` (`btn-primary`, `file_upload` icon). Both `Delete` and `Load` are **disabled** whenever no schedule is selected.
    - Selecting a schedule renders stub bubbles on the modal preview grid (dynamically extending past `18:00` if the selected schedule has evening courses) and enables `Delete` and `Load`.
    - Clicking `Delete saved schedule`: Confirms `Are you sure you want to delete this saved schedule?`. On `Yes`, deletes it from state & `localStorage`, clears stub bubbles, resets the dropdown to `Select`, and **re-disables** `Delete` and `Load` (if zero saved schedules remain, closes the modal).
    - Clicking `Load schedule`: Replaces the active schedule with a deep clone of the selected schedule, writes `localStorage["lucas/courseSchedule"]`, closes the modal, and renders the loaded schedule on the main workspace.
- **Export Schedule as PNG (`Menu -> Export schedule as PNG`):**
  - Opens Confirm Dialog: `Exclude intensive courses? (Recommended: Yes)`.
  - Applies `.export` class to `<main>` (fixing width to `65rem`, expanding `#schedule` and `#schedule-intensives-list` to `100%` full width, hiding `#course-options-sidebar`, `#schedule-course-list`, `#schedule-preview`, and `.course-delete` icons; if `Yes` was chosen, also temporarily hides `#schedule-intensives-list`).
  - Awaits `tick()` + `html2canvas(mainElement, { scale: 2 })`, downloads the resulting PNG data URL as `schedule.png`, and **awaits** canvas completion in a `finally` block before removing `.export` and restoring hidden elements *(fixes legacy async race condition)*.
- **Print Schedule (`Menu -> Print schedule`):**
  - Uses dedicated `@media print` stylesheet rules (hiding `#navbar`, `#course-options-sidebar`, `#schedule-course-list`, `#schedule-preview`, `.course-delete` icons, and any open popovers/modals, while expanding `#schedule` and `#schedule-intensives-list` to full printable page width with exact background color preservation `print-color-adjust: exact`) and invokes `window.print()`.

---

### 1.11 Guided Interactive Tutorial

Triggered from the Intro Modal (`Close and launch tutorial`) or `Menu -> Launch tutorial`. Uses positioned popovers (`title: "Tutorial"`, elevated shadow, viewport-bounded) and tracks `tutorialRunning` + `tutorialStep` (`0`–`5`). When transitioning between already-visible steps, the popover **slides smoothly** from the previous position to the next (via GPU-composited `transform: translate3d(...)` transition, ~`0.35s ease-out`), without sliding on initial appearance or lagging during scroll/resize, and respecting `prefers-reduced-motion: reduce`.

| Step | Target Element | Trigger to Enter Step | Popover Content & Action |
| :--- | :--- | :--- | :--- |
| **0** | `#course` search input (also focuses input) | `startTutorial()` | `Start by typing the name of a course or its code. Then select your course from the dropdown menu. Tip: Searching for a complementary course? Type "Complementary".` |
| **1** | `#course-search-day` button (top placement) | User selects a course from autocomplete while in Step 0 | `Select a search option to filter through the available sections of the course.` |
| **2** | `#course-options` container (right placement, anchored near top: `16px` below top edge instead of vertically centred so placement stays consistent regardless of section count) | Section cards render while in Step 1 | `Select a section to add the course to your schedule.` |
| **3** | First `.course-bubble` on main grid | Course added to schedule while in Step 2 *(if added course has no grid bubbles, skip directly to Step 4)* | `You can remove this course by hovering or tapping and clicking on the X in the top right corner.` + `Next` button advancing to Step 4 |
| **4** | `#schedule-courses-header` (`Course List` h4, top placement) | Clicking `Next` in Step 3 (or auto-skip from bubble-less Step 2 addition) | `Scroll down: Customize the colour of the course bubble here.` + `Next` button advancing to Step 5 |
| **5** | `#navbar-menu` trigger | Clicking `Next` in Step 4 | `If your browser cookies are enabled, your schedule will be saved on this device. You can clear it from this menu.` + line break + `You can also export or print your schedule.` + `Finish` button ending tutorial (`tutorialRunning = false`) |

---

### 1.12 Feedback Submission (`/feedback`) & Admin Viewer (`/feedback/admin`)

#### Public Feedback Page (`/feedback`)
- **Layout:** `<main class="container-fluid px-5 py-3">` with a 2-column `.row`:
  - **Left (`col-md-3`):** `<h2>Send Feedback</h2>` and intro paragraph (`I strive to make my schedule builder suit the needs of Dawson students as best I can. Please fill out the form to reach out. I appreciate any feedback you can provide!`).
  - **Right (`col-md-9`):** Feedback form (hidden once successfully submitted):
    - `<h4>Personal Details</h4>` + optional notice (`Optional. You can provide these details in case I need to reach out to follow up on your request.`):
      - `Your name:` (`type="text"`, `name="name"`, `autocomplete="name"`, `maxlength="50"`).
      - `Email address:` (`type="email"` or `text`, `name="email"`, `autocomplete="email"`, `maxlength="250"`).
    - `<hr />`
    - `<h4>Feedback</h4>`:
      - `Feedback type:` required `<select name="type">` with blank disabled default and options `bug` (`Bug Report`), `feature` (`Feature Request`), `comment` (`Other Comment`).
      - `Feedback detail:` required `<textarea name="feedback">` (`min-height: 8rem`, `maxlength="1250"`) + live counter `<N> characters remaining` (starts at `1250`; pressing a printable key at `0` remaining prevents input and plays the `1s ease-in-out headShake` animation on the counter text).
      - Google reCAPTCHA v2 checkbox (`g-recaptcha` using `PUBLIC_RECAPTCHA_SITE_KEY`). Submitting without completing reCAPTCHA reveals bold red `Please tick the reCAPTCHA box.`
      - `Submit` button (`btn-primary mt-2`, disabled with spinner text while request is in flight).
    - **Alerts:**
      - On `"ok"` response (or `?received` URL query param, which strips the query param via `history.replaceState`): hides the form and shows `.alert-success`: `Thanks! Your feedback has been sent.`
      - On `"captcha"` failure: resets `grecaptcha`, hides client-side tick warning, and shows `.alert-danger`: `There was an error validating the reCAPTCHA. Please try again.`
      - On unexpected server/network error: shows `.alert-danger` generic retry message without losing form input.

#### Feedback Admin Dashboard (`/feedback/admin`)
- Completes the previously unfinished (`In progress`) admin view while remaining lightweight and consistent with Bootstrap 5 styling:
- **Unauthenticated State:**
  - When `authtoken` cookie is missing, expired, or lacks `admin: true`, `/feedback/admin` renders a centered **Admin Authentication** card (`max-width: 28rem`) prompting for an Admin JWT token (generated via `devtools/auth/jwt.js`) with a `Sign In` button that sets the `authtoken` cookie (`HttpOnly`, `SameSite=Lax`, `Secure` in production, `Path=/`) and reloads the dashboard. Displays an error alert if the pasted token fails `JWT_ENCODING_SECRET` verification.
- **Authenticated State:**
  - Header bar with page title `Feedback Submissions`, summary count pills (`Total`, `Bug Reports`, `Feature Requests`, `Other Comments`), category filter dropdown (`All`, `Bug Report`, `Feature Request`, `Other Comment`), search filter input (matches name, email, or feedback text), and a `Sign Out` button (clears `authtoken` cookie).
  - Submissions table/list sorted newest-first (`created_at DESC`, with `NULL` timestamps from legacy rows sorted by `rowid DESC` at the bottom):
    - **Date / Time:** Formatted local timestamp (or `Legacy (no date)` when `created_at` is null).
    - **Category:** Color-coded Bootstrap badge (`Bug Report` = `bg-danger`, `Feature Request` = `bg-primary`, `Other Comment` = `bg-secondary`).
    - **User:** Name (or *Anonymous*) and clickable `mailto:` email link if provided.
    - **Message:** Full feedback body rendered safely with preserved line breaks (`white-space: pre-wrap`).

---

### 1.13 Bootstrap 4 to Bootstrap 5 Visual Parity Checklist

Downstream agents upgrading markup and SCSS to Bootstrap 5 must account for these behavioral and CSS differences so the app looks identical to the legacy Bootstrap 4 deployment:

| Area | Legacy Bootstrap 4 Convention | Required Bootstrap 5 Equivalent / Override |
| :--- | :--- | :--- |
| **Sidebar Desktop Positioning** | `.col-lg-3` had `position: relative` by default, anchoring `#course-options-container { position: absolute }` | Explicitly set `position: relative` on `#course-options-sidebar` at `>= 992px` (BS5 grid columns are `position: static`) |
| **Link Underlines** | `<a>` links and `.btn-link` buttons had `text-decoration: none` by default, underline on `:hover` | Scope Bootstrap 5 link underline override to `a:not(.btn):not(.nav-link):not(.navbar-brand):not(.dropdown-item)` and `.btn-link` (`none` by default, `underline` on `:hover`, preserving `.text-decoration-none` utility, `.course-title:hover` strikethrough, and non-underlined dropdown items like `Send feedback`) |
| **Dropdown Alignment** | Popper v1 positioned `.dropdown-menu-right` | Explicitly set `right: 0; left: auto;` on `.dropdown-menu-end` (and `top: 100%;` in `#navbar`) since BS5 only activates `.dropdown-menu-end` when `[data-bs-popper]` is present |
| **Form Spacing & Rows** | `.form-group` (`margin-bottom: 1rem`) and `.form-row` (`5px` column gutters) | Use `.mb-3` (or preserve a `.form-group` utility class in SCSS) and `.row.g-2` for compact form rows |
| **Input Groups** | `.input-group-prepend` / `.input-group-append` wrappers | Place `.input-group-text` and buttons as direct children of `.input-group` |
| **Checkboxes & Switches** | `.custom-control.custom-checkbox` and `.custom-control.custom-switch` | `.form-check` and `.form-check.form-switch` with `.form-check-input` / `.form-check-label` |
| **Select Inputs** | `select.form-control.form-control-sm` | `select.form-select.form-select-sm` |
| **Block Buttons** | `.btn-block` | `.w-100.d-block` |
| **Directional Utilities** | `.ml-2`, `.mr-3`, `.float-right`, `.text-right`, `.font-weight-bold` | `.ms-2`, `.me-3`, `.float-end`, `.text-end`, `.fw-bold` |
| **Sass `@import` Deprecation** | `@import "scss/..."` and `darken($bkg, lightness($bkg) * 0.2)` | Migrate SCSS partials to `@use` / `@forward` and `sass:color` |

---

## 2. Architecture & Data Contracts

### 2.1 Repository & SvelteKit Directory Structure

```text
Schedule_Maker/
├── data/
│   └── semesters/
│       ├── manifest.json             # Active semester config + optional developer announcement
│       ├── f2025.json                # Retained historical JSON semesters
│       ├── w2025.json
│       ├── w2026.json
│       └── w2027.json                # Current active semester timetable JSON
├── migrations/
│   └── 0001_create_feedback.sql      # Idempotent D1 schema definition (CREATE TABLE IF NOT EXISTS)
├── devtools/
│   ├── auth/
│   │   └── jwt.mjs                   # Admin JWT CLI generator (HS256 using JWT_ENCODING_SECRET)
│   └── timetable_fetch/
│       ├── info.md                   # Updated operator runbook for fetching & publishing a semester
│       └── fetch_timetable.mjs       # Cheerio scraper -> writes data/semesters/<id>.json & updates manifest.json
├── static/
│   └── Media/
│       └── icon.png                  # Preserves /Media/icon.png URL path
├── src/
│   ├── app.html                      # HTML shell (Material Icons fonts, viewport, charset)
│   ├── app.d.ts                      # App.Platform typing (env.DB, CAPTCHA_SECRET, JWT_ENCODING_SECRET)
│   ├── hooks.server.ts               # Legacy URL redirects (/index.html, /public.html -> /)
│   ├── styles/
│   │   ├── app.scss                  # CSS custom properties + imported partials (loaded after Bootstrap CSS)
│   │   ├── _variables.scss           # Bubble palette tokens, Bootstrap 4-matching overrides
│   │   ├── _navbar.scss
│   │   ├── _schedule-grid.scss
│   │   ├── _course-bubbles.scss
│   │   ├── _course-search.scss
│   │   ├── _course-list.scss
│   │   ├── _custom-course.scss
│   │   ├── _dialogs.scss
│   │   ├── _icons.scss
│   │   └── _print-export.scss
│   ├── lib/
│   │   ├── types/
│   │   │   ├── timetable.ts          # SemesterManifest, RawCourseMap, Section, Timeslot types
│   │   │   ├── schedule.ts           # ActiveScheduleMap, SavedScheduleEntry, CustomCoursePayload
│   │   │   └── feedback.ts           # FeedbackSubmission, FeedbackRow, FeedbackCategory
│   │   ├── constants/
│   │   │   └── config.ts             # Palette order, complementary regex, localStorage keys, time bounds
│   │   ├── server/
│   │   │   ├── timetable.ts          # Loads active semester dataset via import.meta.glob + manifest.json
│   │   │   ├── auth.ts               # jose HS256 JWT verification helper for admin cookie
│   │   │   └── recaptcha.ts          # Google reCAPTCHA siteverify helper
│   │   ├── state/
│   │   │   ├── schedule.svelte.ts    # Svelte 5 reactive state: active schedule, saved schedules, cache, localStorage sync
│   │   │   ├── search.svelte.ts      # Svelte 5 reactive state: selected course, filter mode, previewed section
│   │   │   ├── dialogs.svelte.ts     # FIFO Promise queue state for Alert / Confirm / Prompt modals
│   │   │   └── tutorial.svelte.ts    # 6-step tutorial state machine
│   │   ├── utils/
│   │   │   ├── time.ts               # HHMM <-> minutes conversion, dynamic max grid time, 30-min slot generation
│   │   │   ├── conflict.ts           # Pure overlap & Try-Best break-gap evaluation functions
│   │   │   └── export.ts             # html2canvas PNG capture & window.print trigger
│   │   └── components/
│   │       ├── layout/
│   │       │   ├── Navbar.svelte
│   │       │   └── Icon.svelte
│   │       ├── search/
│   │       │   ├── CourseAutocomplete.svelte
│   │       │   ├── FilterTabs.svelte
│   │       │   ├── SectionFilterPanel.svelte
│   │       │   ├── TeacherFilterPanel.svelte
│   │       │   ├── DayFilterPanel.svelte
│   │       │   ├── TryBestFilterPanel.svelte
│   │       │   ├── TimeSelect30.svelte
│   │       │   └── SectionOptionCard.svelte
│   │       ├── schedule/
│   │       │   ├── CalendarGrid.svelte
│   │       │   ├── CourseBubble.svelte
│   │       │   ├── CourseList.svelte
│   │       │   ├── ColourPickerPopover.svelte
│   │       │   └── IntensiveCourseList.svelte
│   │       └── modals/
│   │           ├── ModalShell.svelte
│   │           ├── DialogQueueHost.svelte
│   │           ├── IntroModal.svelte
│   │           ├── DevAnnouncementModal.svelte
│   │           ├── CustomCourseModal.svelte
│   │           ├── LoadScheduleModal.svelte
│   │           └── TutorialOverlay.svelte
│   └── routes/
│       ├── +layout.svelte            # Imports precompiled Bootstrap 5 CSS + global app.scss
│       ├── +page.server.ts           # Supplies manifest metadata (active/previous semester, announcement) + course index
│       ├── +page.svelte              # Main Schedule Builder page
│       ├── courses/
│       │   └── +server.ts            # GET /courses (courseCode -> courseName index)
│       ├── course/
│       │   ├── sections/
│       │   │   └── +server.ts        # POST /course/sections
│       │   ├── complementary/
│       │   │   └── +server.ts        # POST /course/complementary
│       │   └── schedule/
│       │       └── +server.ts        # POST /course/schedule
│       └── feedback/
│           ├── +page.svelte          # Public feedback form (/feedback)
│           ├── submit/
│           │   └── +server.ts        # POST /feedback/submit (reCAPTCHA + D1 insert)
│           ├── fetch/
│           │   └── +server.ts        # GET /feedback/fetch (JWT cookie check + D1 select)
│           └── admin/
│               ├── +page.server.ts   # Server load (verifies JWT cookie + queries D1) & login/logout form actions
│               └── +page.svelte      # Admin viewer UI (/feedback/admin)
├── svelte.config.js                  # @sveltejs/adapter-cloudflare configuration
├── vite.config.ts
├── tsconfig.json
├── wrangler.json                     # Cloudflare Pages + D1 binding configuration
└── package.json
```

---

### 2.2 Client vs. Server Responsibilities

```mermaid
flowchart LR
    subgraph Devtools["Offline Devtools"]
        Scraper["fetch_timetable.mjs"] -->|"Writes <id>.json & updates"| Manifest["data/semesters/manifest.json + *.json"]
    end

    subgraph Server["SvelteKit Server (Cloudflare Pages Worker)"]
        Manifest -->|"Bundled via Vite glob"| TimetableSvc["server/timetable.ts"]
        TimetableSvc --> PageLoad["+page.server.ts (SSR Manifest + Course List)"]
        TimetableSvc --> CourseAPIs["/courses & /course/* endpoints"]
        FeedbackSubmit["POST /feedback/submit"] -->|"Verify token"| ReCaptcha["Google reCAPTCHA API"]
        FeedbackSubmit -->|"INSERT"| D1[("Cloudflare D1: Feedback")]
        AdminRoute["/feedback/admin & /feedback/fetch"] -->|"jose jwtVerify"| D1
    end

    subgraph Client["Browser Client (Svelte 5 Runes)"]
        PageLoad --> BuilderUI["Schedule Builder State"]
        CourseAPIs <-->|"Fetch sections on demand"| BuilderUI
        BuilderUI <-->|"Read/Write lucas/*"| LS[("Browser localStorage")]
        BuilderUI -->|"html2canvas / @media print"| Export["PNG Download / Print"]
    end
```

- **Server Responsibilities:**
  - Resolve the active semester from `data/semesters/manifest.json` and expose only lightweight catalog metadata (`courseCode -> courseName` map + semester metadata + developer announcement config) during initial `/` load so the entire ~350 KB timetable JSON is **never** shipped upfront to the client.
  - Serve per-course sections (`/course/sections`), complementary sections (`/course/complementary`), and batch-hydrated schedule sections (`/course/schedule`) on demand from the active semester dataset.
  - Validate Google reCAPTCHA v2 tokens using `CAPTCHA_SECRET` and insert sanitized feedback records into Cloudflare D1 (`env.DB`).
  - Verify `authtoken` HS256 JWT cookies using `jose` and `JWT_ENCODING_SECRET` before reading feedback entries from D1 or setting/clearing session cookies on `/feedback/admin`.
- **Client Responsibilities:**
  - Manage reactive schedule state, saved schedules, section cache, pure arithmetic conflict/break detection, dynamic evening grid bounds (`8:00`–`18:00` extendable to `22:00`), custom courses, color assignments, dialog queue, and tutorial steps.
  - Persist and migrate `localStorage` keys (`lucas/courseSchedule`, `lucas/schedule/list`, `lucas/schedule/sem`, `lucas/schedule/seenIntro`, `lucas/schedule/seenColour`) strictly on the client (`browser` guard).
  - Manage `dismiss_dev_message` cookie when dismissing developer announcements for 7 days.
  - Perform client-side PNG capture (`html2canvas`) and browser print (`window.print()`).

---

### 2.3 Semester Update Pipeline (`devtools/timetable_fetch/`)

Adding a new semester must require **zero edits to application source code**:

1. **Manifest File (`data/semesters/manifest.json`):**
   | Field | Type | Required | Description |
   | :--- | :--- | :--- | :--- |
   | `activeSemester` | `string` | Yes | Uppercase semester code displayed in UI and stored in `lucas/schedule/sem` (e.g., `"W2027"`, `"F2027"`). Maps to `data/semesters/<activeSemester.toLowerCase()>.json`. |
   | `previousSemester` | `string` | Yes | Uppercase code of the prior semester shown in the returning-user rollover alert (e.g., `"F2026"`). |
   | `updatedAt` | `string` | Yes | ISO-8601 date string of when the timetable was fetched. |
   | `announcement` | `object` | Yes | `{ enabled: boolean, id: string, title: string, paragraphs: string[] }` — controls the optional startup Developer Announcement modal. |

2. **Scraper Script (`devtools/timetable_fetch/fetch_timetable.mjs`):**
   - Operator pastes the authenticated Omnivox `search.php` request headers/cookie/nonce (or passes HTML input file via CLI flag `--html <path>` as a fallback when saving HTML from DevTools).
   - Parses Dawson's HTML response with Cheerio:
     - Detects authentication error banners (`.alert.alert-danger` containing `"error occurred with your request"`) and exits with a non-zero code without modifying files.
     - Extracts term (`Winter` | `Fall` | `Summer`) and 4-digit year from the first `<h2>` heading to derive `newSemesterId` (e.g., `"W2027"`).
     - Parses `.course-wrap` and `.section-details` identically to the current schema, deduplicating repeated timeslots per section, and injecting the synthetic `"ENR-SCI-XX"` (*Enriched Science*) course entry (`ID: "00001"`, `teacher: "Chris Whittaker, Carmen Leung"`, `W 1300-1430`, `F 1300-1430`, `F 1430-1730`).
     - Preserves non-M–F day names (`"Saturday"` -> `"S"`, `"Sunday"` -> `"U"`, empty/online -> `null`) cleanly.
   - Writes `data/semesters/<newSemesterId.toLowerCase()>.json`.
   - Reads existing `data/semesters/manifest.json`: if `manifest.activeSemester !== newSemesterId`, shifts the old `activeSemester` into `previousSemester`, sets `activeSemester = newSemesterId`, updates `updatedAt`, and automatically sets `announcement.enabled = false` (unless `--keep-announcement` is passed).
   - Server loader (`src/lib/server/timetable.ts`) uses Vite's static `import.meta.glob('/data/semesters/*.json', { eager: true })` indexed by `manifest.activeSemester.toLowerCase()` so Cloudflare Workers bundles the JSON modules cleanly without `fs.readFileSync` at runtime.

---

### 2.4 Data Models & `localStorage` Contracts

#### A. Semester Timetable JSON Schema (`data/semesters/<id>.json`)
Top-level dictionary keyed by `courseCode` (e.g., `"101-SN1-RE"`, `"ENR-SCI-XX"`):

| Entity / Field | Type | Required | Constraints & Notes |
| :--- | :--- | :--- | :--- |
| `CourseRecord.courseName` | `string` | Yes | Human-readable course title (e.g., `"Cellular Biology"`). |
| `CourseRecord.sections` | `Section[]` | Yes | Non-empty array of course sections. |
| `Section.ID` | `string` | Yes | 5-digit zero-padded section string (e.g., `"00001"`, `"60001"`). Note: custom courses may store unpadded numeric strings. |
| `Section.teacher` | `string` | Yes | Single teacher or comma-separated teachers (e.g., `"TBA-101-A"`, `"Chris Whittaker, Carmen Leung"`). |
| `Section.title` | `string` | No | Section-specific topic title (common on complementaries and special topics). Overrides `courseName` on bubbles/cards when present. |
| `Section.note` | `string` | No | Timetable comment string; may contain `<br>` tags separating multiple lines. |
| `Section.intensive` | `boolean` | No | `true` for intensive/pre-semester/stage sections; omitted (`undefined`) for regular weekly sections. |
| `Section.schedule` | `Timeslot[]` | Yes | Array of 3-tuples; interpretation depends on `Section.intensive` (see below). |
| **Regular `Timeslot`** | `[WeekdayCode \| null, string, string]` | — | `[day, startHHMM, endHHMM]` where `day` is `"M" \| "T" \| "W" \| "R" \| "F"` (or `"S" \| "U" \| null` for weekend/online), and times are 3- or 4-char 24h strings without colons (`"800"`, `"1430"`, `"2200"`). |
| **Intensive `Timeslot`** | `[string, string, string]` | — | `[dateLabel, timeRangeLabel, locationLabel]` (e.g., `["Thursday May 27, 2027", "9:00 AM - 5:00 PM", "Hospital"]`). |

#### B. Client `localStorage` Keys & Backwards-Compatible Schemas
To guarantee zero data loss for returning users within the active semester, **all existing `localStorage` key names and JSON property names must be preserved verbatim**:

| `localStorage` Key | Value Type | Purpose & Backwards-Compatibility Contract |
| :--- | :--- | :--- |
| `lucas/schedule/sem` | `string` | Raw active semester string (e.g., `W2027` — *not* JSON-quoted). Mismatch triggers rollover wipe. |
| `lucas/schedule/seenIntro` | `"true" \| null` | Set to `"true"` once the Intro/About modal is closed. |
| `lucas/schedule/seenColour` | `"true" \| null` | Set to `"true"` once Intro modal closes or the 12s legacy color callout finishes. |
| `lucas/courseSchedule` | JSON `Record<string, ScheduledEntry>` | Active schedule keyed by `courseCode` (e.g., `"101-SN1-RE"`) or `"CUSTOM-<n>"`. |
| `lucas/schedule/list` | JSON `SavedSchedule[]` | Array of `{ n: string, s: Record<string, ScheduledEntry> }` objects. |

**`ScheduledEntry` Union Shape (stored inside `lucas/courseSchedule` and `lucas/schedule/list[*].s`):**
1. **Standard Catalog Course Entry:**
   - `s` (`number`, required): Numeric section ID (e.g., `1` for `"00001"`, `60001` for `"60001"` — matched against catalog sections via `Number(section.ID) === entry.s`).
   - `i` (`boolean`, required): `true` if intensive, `false` otherwise.
   - `c` (`BubbleColour | undefined`, optional): Palette color name (`"red"`, `"blue"`, etc.); omitted when `i === true`.
2. **Custom Course Entry (keyed by `"CUSTOM-<n>"`):**
   - `custom` (`object`, required): `{ title: string, code?: string, ID?: string, teacher?: string, schedule: [WeekdayCode, string, string][] }`.
   - `c` (`BubbleColour`, required): Palette color name.

*(Defensive Hydration Rule: If a returning user's `lucas/courseSchedule` or `lucas/schedule/list` references a catalog course/section that was removed in a mid-semester timetable refresh, skip rendering that missing section gracefully rather than throwing an unhandled null dereference.)*

---

### 2.5 Cloudflare D1 Schema & Environment Bindings

#### D1 Database Binding (`wrangler.json`)
- **Binding name:** `DB`
- **Database name:** `schedule-maker-db`
- **Database ID:** `a561cef3-06d0-4e90-a8c1-4e89b9922d5b`

#### `Feedback` Table Schema (`migrations/0001_create_feedback.sql`)
Must match the existing production `Feedback` table in `schedule-maker-db` without altering existing column names:

| Column | SQLite Type | Nullable | Description |
| :--- | :--- | :--- | :--- |
| `id` *(or SQLite `rowid`)* | `INTEGER PRIMARY KEY AUTOINCREMENT` | No | Row identifier (queries should select `rowid AS id, user_name, user_email, category, feedback, created_at` so it works seamlessly whether production created an explicit `id` column or relies on SQLite's implicit `rowid`!). |
| `user_name` | `TEXT` | Yes | Optional submitter name (max 50 chars). |
| `user_email` | `TEXT` | Yes | Optional submitter email (max 250 chars). |
| `category` | `TEXT` | No | One of `"bug"`, `"feature"`, `"comment"`. |
| `feedback` | `TEXT` | No | Feedback body text (max 1250 chars). |
| `created_at` | `TEXT` | Yes | ISO-8601 timestamp string (nullable because pre-Oct 2026 production rows predated `created_at`). |

#### Environment Variables
| Variable | Visibility | Used By | Purpose |
| :--- | :--- | :--- | :--- |
| `PUBLIC_RECAPTCHA_SITE_KEY` | Public (`$env/static/public`) | `/feedback` client widget | Google reCAPTCHA v2 site key (production value: `6LftykcrAAAAAGl4jrTAwlX2UfNjJG6cq7zlvqW6`). |
| `CAPTCHA_SECRET` | Secret (`platform.env` / `$env/dynamic/private`) | `POST /feedback/submit` | Google reCAPTCHA v2 secret key for `siteverify`. |
| `JWT_ENCODING_SECRET` | Secret (`platform.env` / `$env/dynamic/private`) | `/feedback/admin`, `GET /feedback/fetch`, `devtools/auth/jwt.mjs` | Shared HMAC-SHA256 secret for signing and verifying admin `authtoken` JWTs. |

---

### 2.6 HTTP & Server Route Contracts

Preserving the exact legacy endpoint paths ensures clean separation of concerns and full API parity:

| Endpoint | Method | Request Contract | Success Response | Error Responses |
| :--- | :--- | :--- | :--- | :--- |
| **`/`** (`+page.server.ts` load) | `GET` | Standard page navigation | SSR/hydration payload: `{ activeSemester, previousSemester, announcement, courseList: Record<courseCode, courseName> }` | If timetable load fails, returns empty `courseList` + `loadError: true` flag so client shows error modal |
| **`/courses`** | `GET` | None | `200 OK` (`application/json`): `Record<courseCode, courseName>` | `405` on non-GET |
| **`/course/sections`** | `POST` | JSON `{ courseCode: string }` | `200 OK` (`application/json`): `{ [courseCode]: Section[] }` | `400` if `courseCode` missing; `404` `{}` if `courseCode` not found; `405` on non-POST |
| **`/course/complementary`** | `POST` | Empty body | `200 OK` (`application/json`): `Record<courseCode, Section[]>` for all courses matching `/^[A-Z0-9]{3}-[BF][XW][ACLMPSTX]-(?:03|DW)$/` | `405` on non-POST |
| **`/course/schedule`** | `POST` | JSON `Record<courseCode, number \| number[]>` | `200 OK` (`application/json`): `Record<courseCode, Section \| Section[]>` (single `Section` when input value is a number; `Section[]` when input value is an array of numbers; omits unknown course codes safely) | `400` on invalid JSON body; `405` on non-POST |
| **`/feedback/submit`** | `POST` | `multipart/form-data` or `application/x-www-form-urlencoded` with `name`, `email`, `type`, `feedback`, `g-recaptcha-response` | `200 OK` (`text/plain`): `"ok"` on verified insert; `"captcha"` if reCAPTCHA verification fails | `400` if `type` not in `bug\|feature\|comment` or `feedback` empty / >1250 chars; `500` if D1 insert fails |
| **`/feedback/fetch`** | `GET` | `Cookie: authtoken=<jwt>` | `200 OK` (`application/json`): `FeedbackRow[]` ordered newest-first | `403 Forbidden` if cookie missing, JWT invalid, or `payload.admin !== true`; `500` on D1 error |
| **`/feedback/admin`** (`+page.server.ts`) | `GET` / `POST` | `GET`: reads `authtoken` cookie. `POST ?/login`: `FormData { token }`. `POST ?/logout`: clears cookie. | `GET`: `{ authenticated: false }` or `{ authenticated: true, entries: FeedbackRow[] }`. `POST ?/login`: verifies JWT before setting `HttpOnly` `authtoken` cookie. | `401` form fail state `{ error: "Invalid admin token" }` on bad JWT |

---

## 3. Phased Implementation Roadmap

Downstream coding agents should execute these six dependency-ordered phases sequentially. Each phase leaves the repository in a type-checked, buildable state.

> **Mandatory Phase Completion Gate:** Every phase with UI changes **must** pass a **live browser click-through** (against the running dev or preview server, verifying all interactive acceptance criteria and zero console/runtime errors) in addition to `npm run check` and `npm run build` **before** it may be marked `✅ (Complete)`. Static type checks, builds, and unit assertions alone are not sufficient.

This section should be kept up-to-date with the current implementation status. When a phase is complete (including live browser verification), it should be marked off as such.

---

### Phase 1: Project Scaffolding, Cloudflare Adapter & Semester Data Pipeline ✅ (Complete)
- **Scope:**
  - Initialize SvelteKit (Svelte 5 + TypeScript) in the repository root with `@sveltejs/adapter-cloudflare`, Vite, `sass`, `bootstrap` (v5), `html2canvas`, `jose`, and `cheerio` (devDependency), removing legacy `cookie`, `dayjs`, `jsonwebtoken`, `esbuild` bundling scripts (`devtools/build.js`, `devtools/raw/`), `_routes.json`, `jsconfig.json`, and `public/` once static assets (`Media/icon.png`) and data are migrated.
  - Configure `wrangler.json` for SvelteKit's Cloudflare Pages build output directory (`.svelte-kit/cloudflare`) while preserving the `DB` D1 binding (`schedule-maker-db`, `a561cef3-06d0-4e90-a8c1-4e89b9922d5b`) and `nodejs_compat`.
  - Migrate JSON semester files (`f2025.json`, `w2025.json`, `w2026.json`, `w2027.json`) to `data/semesters/`, remove legacy `Data/*.js` files (`f2023.js`, `w2023.js`, `w2023_mycegep.js`, `w2024.js`, `w2025.js`) and `Data/` folder, and create `data/semesters/manifest.json` (`activeSemester: "W2027"`, `previousSemester: "F2026"`, `announcement.enabled: false`).
  - Create `migrations/0001_create_feedback.sql` and rewrite `devtools/timetable_fetch/fetch_timetable.mjs` + `devtools/timetable_fetch/info.md` (retiring legacy browser `parser.html` / `parser.js` / `*.html` dumps) and `devtools/auth/jwt.mjs` (using standard Unix-second `iat`).
  - Define all core TypeScript interfaces (`src/lib/types/*`) and constants (`src/lib/constants/config.ts`).
- **Dependencies:** None.
- **Acceptance Criteria:**
  - `npm run check` (`svelte-check`) and `npm run build` succeed with zero TypeScript or adapter errors.
  - Running `fetch_timetable.mjs --html <sample>` (or dry-run test) produces valid JSON matching `CourseRecord` types and updates `data/semesters/manifest.json` automatically without modifying any files under `src/`.
  - `devtools/auth/jwt.mjs` outputs a valid HS256 JWT verifiable by `jose`.

---

### Phase 2: Server Data Layer, Timetable API Endpoints & Styling Foundation ✅ (Complete)
- **Scope:**
  - Implement `src/lib/server/timetable.ts` backed by `manifest.json` and Vite glob imports, plus server endpoints `GET /courses`, `POST /course/sections`, `POST /course/complementary` (with updated English + French complementary regex `/^[A-Z0-9]{3}-[BF][XW][ACLMPSTX]-(?:03|DW)$/`), and `POST /course/schedule` (handling both single numeric section IDs and numeric arrays, and safely ignoring missing course codes).
  - Implement `src/hooks.server.ts` to redirect legacy `/index.html` and `/public.html` requests to `/`.
  - Port and modernize all SCSS stylesheets under `src/styles/` using `@use` / `sass:color` and Bootstrap 5, including CSS custom properties (`--bubble-*`, `--lightgray`), custom scrollbar, Bootstrap 4 visual parity overrides (link underlines, sidebar relative container, compact form groups), Material `<Icon>` component, and `<Navbar>` component.
  - Implement `+page.server.ts` on `/` to return `manifest` metadata and `courseList`.
- **Dependencies:** Phase 1.
- **Acceptance Criteria:**
  - `GET /courses` returns all 578 courses from `w2027.json` including `ENR-SCI-XX`.
  - `POST /course/complementary` returns both English (`-BW*-`/`-BX*-`) and French (`-FW*-`/`-FX*-`) complementary courses while excluding `603-BXE-DW`, `345-BXH-DW`, and `345-FXH-DW`.
  - `POST /course/schedule` accurately resolves single section numbers and section number arrays.
  - Navbar renders identically to legacy across `<800px`, `800px–929px`, and `>=930px` breakpoints, with symmetric single-space padding around both `•` separators, vertically centered `Menu` (`24px`) and dropdown (`20px`) icons, a right-aligned inward-opening dropdown that does not overflow the viewport, and no hover underline on `Send feedback` / `.dropdown-item` links.

---

### Phase 3: Core Reactive State, Calendar Grid, Conflict Engine & Course Management ✅ (Complete)
- **Scope:**
  - Implement pure time & conflict utilities (`src/lib/utils/time.ts`, `src/lib/utils/conflict.ts`): HHMM-to-minutes parsing, half-hour slot generation, dynamic evening grid end-time calculation (`18:00` default, auto-extending up to `22:00` when active/previewed courses run past `18:00`), overlap detection (ignoring `intensive` and `day: null` slots), and `Try Best` break-before / break-after minute-gap arithmetic.
  - Implement FIFO Promise-queued dialog system (`dialogs.svelte.ts` + `DialogQueueHost.svelte`) supporting `alert()`, `confirm()`, and `prompt()`.
  - Implement `schedule.svelte.ts` managing `courseSchedule`, `savedSchedules`, `courseCache`, semester rollover check/wipe, initial hydration via `POST /course/schedule`, color cycling across the 11-color palette, course addition/removal, color changing, and `localStorage` synchronization under the exact `lucas/*` keys.
  - Build `CalendarGrid.svelte`, `CourseBubble.svelte` (main, flashing preview, and compact stub modes), `CourseList.svelte`, `ColourPickerPopover.svelte`, and `IntensiveCourseList.svelte`.
- **Dependencies:** Phase 2.
- **Acceptance Criteria:**
  - Existing `lucas/courseSchedule` and `lucas/schedule/list` JSON payloads from the legacy app hydrate without loss or schema changes.
  - Changing `manifest.activeSemester` triggers the returning-user welcome alert (when `seenIntro === "true"`) and resets `lucas/courseSchedule` and `lucas/schedule/list`.
  - Adding an evening course (e.g., `603-102-MQ` `16:00–20:00` or `180-212-DW` `8:00–20:00`) smoothly extends the grid to `20:00`, and removing it shrinks the grid back to `18:00`.
  - Adding an online-only course (`140-665-DW` with `[null, "1200", "1200"]`) or intensive course (`140-461-DW`) adds it to `Course List` or `Intensive Courses` respectively without grid crashes or false time conflicts.
  - Changing a course's color updates all its bubbles, swatch button, check mark, and `localStorage` immediately.
  - Multiple simultaneous `alert`/`confirm`/`prompt` calls queue cleanly one after another.

---

### Phase 4: Course Autocomplete, Section Filtering Modes & Preview Flow ✅ (Complete)
- **Scope:**
  - Implement `search.svelte.ts` and `CourseAutocomplete.svelte` (3-char threshold, bold substring highlighting, `ArrowUp`/`ArrowDown`/`Enter`/`Tab`-selects-first keyboard navigation, outside-click close, input-typing filter disablement, duplicate course check, and Complementary Courses warning banner).
  - Implement `FilterTabs.svelte` and all filter panels:
    - `SectionFilterPanel.svelte` (including space-less teacher name fix for `TBA-*` teachers).
    - `TeacherFilterPanel.svelte` (alphabetical multi-select).
    - `DayFilterPanel.svelte` (Strict ON/OFF switch + fixed zero-day validation error display).
    - `TryBestFilterPanel.svelte` + `TimeSelect30.svelte` (linked min/max break inputs in 30-min steps + linked 30-min start/end time selectors `8:00`–`22:00` without Moment.js or Tempus Dominus).
    - `Try All` action.
  - Implement `SectionOptionCard.svelte` (safe `<br>` note rendering, conditional title display, formatted weekday/online/weekend/intensive schedule text, dark active state with centered `Add course` / `Cancel` confirmation overlay, and live preview bubble rendering on `#schedule-preview`).
  - Ensure responsive sidebar behavior matches legacy (`position: relative; overflow: auto` with contained scroll on `>=992px`, horizontal card strip on `<=991px`).
- **Dependencies:** Phase 3.
- **Acceptance Criteria:**
  - Typing `>=3` characters shows bolded matches; `Tab` selects the first option; selecting an already-scheduled course displays the duplicate error message.
  - Selecting `Complementary Courses` shows the handbook warning, disables `Section #` and `Teacher`, and searches across all English and French complementaries.
  - Clicking `Search` in `Day` filter with no checkboxes checked displays `You must select at least one day.`
  - `Try Best` accurately filters out conflicting sections, enforces start/end bounds, and enforces exact minute-based `before` and `after` break ranges when other classes exist earlier/later on the same day.
  - Clicking a section card activates the dark confirmation overlay and flashes translucent preview bubbles on the calendar grid; clicking `Cancel` clears the preview, and clicking `Add course` validates conflicts and adds the course.

---

### Phase 5: Custom Courses, Saved Schedules, Export/Print, Onboarding & Tutorial ✅ (Complete)
- **Scope:**
  - Build `CustomCourseModal.svelte` using `TimeSelect30.svelte` (`Start Time < End Time` enforcement, internal row self-overlap check, active schedule conflict check, unique `CUSTOM-<nextIndex>` key generation, and proper display of user-entered `code`/`ID` on bubbles and `Course List`).
  - Build `LoadScheduleModal.svelte` (batch caching of uncached saved schedule sections via `/course/schedule`, compact preview grid with stub bubbles and dynamic evening extension, disabled `Delete`/`Load` buttons until selection, deep-clone save/load fixing shallow mutation, and post-save "restart and create a new schedule?" confirmation).
  - Implement PNG Export (`html2canvas` at `scale: 2` with awaited `finally` cleanup and optional intensive course exclusion prompt) and Print Schedule (`@media print` rules + `window.print()`).
  - Build `DevAnnouncementModal.svelte` (driven by `manifest.announcement` + 7-day `dismiss_dev_message` cookie), `IntroModal.svelte` (exact Dawson disclaimers/links + `seenIntro`/`seenColour` flags), shared `ModalShell.svelte` so all modals animate smoothly on show and hide (fade + slide, respecting `prefers-reduced-motion`), legacy 12s colour popover check, and `TutorialOverlay.svelte` (`tutorial.svelte.ts` 6-step guided tour with smooth sliding transitions between steps and Step 2 anchored `16px` below the top of `#course-options`).
- **Dependencies:** Phase 4.
- **Acceptance Criteria:**
  - Adding two or more custom courses in a row creates distinct `CUSTOM-0`, `CUSTOM-1`, … entries without overwriting earlier custom courses, and renders user-provided course codes on bubbles instead of `CUSTOM-0`.
  - Saving a schedule and continuing to edit the active schedule does **not** mutate the saved schedule in memory.
  - Deleting a saved schedule in `LoadScheduleModal` clears the preview and disables `Delete` and `Load` until another schedule is chosen.
  - Exporting as PNG downloads a crisp `2x` `schedule.png` at `65rem` width without sidebar, course list, or delete icons, and restores the UI cleanly afterward.
  - Enabling `announcement.enabled` in `manifest.json` displays the Developer Announcement modal before the Intro modal and respects the 7-day dismiss cookie.
  - Completing all 6 tutorial steps from `IntroModal` or `Menu -> Launch tutorial` advances accurately through course search, filter, section card, bubble removal, color customization, and navbar menu, sliding smoothly between positions with Step 2 consistently positioned near the top of `#course-options`.
  - All modals (`DevAnnouncementModal`, `IntroModal`, `CustomCourseModal`, `LoadScheduleModal`, and queued dialogs) animate smoothly on both open and close, and `.btn-link` buttons only show underlines on hover.

---

### Phase 6: Feedback System, Admin Dashboard & Final Verification ✅ (Complete)
- **Scope:**
  - Build `/feedback` (`src/routes/feedback/+page.svelte`) with optional personal details, required category & 1250-char feedback textarea with live counter and `headShake` animation at 0 remaining characters, Google reCAPTCHA v2 widget (`PUBLIC_RECAPTCHA_SITE_KEY`), client validation, and `?received` query-param handling.
  - Implement `POST /feedback/submit` (`src/routes/feedback/submit/+server.ts`) verifying reCAPTCHA against Google's `siteverify` API with `CAPTCHA_SECRET`, validating field constraints, and inserting into `env.DB` (`Feedback` table) with ISO-8601 `created_at`.
  - Implement `src/lib/server/auth.ts` (`jose` HS256 verification), `GET /feedback/fetch` (returning `403` or JSON rows), and `/feedback/admin` (`+page.server.ts` + `+page.svelte`) featuring the JWT token sign-in card, `HttpOnly` cookie session management, sign-out action, category/search filtering, summary badges, and safe rendering of legacy null-timestamp rows (`rowid AS id`).
  - Update `README.md` with SvelteKit development (`npm run dev`), Cloudflare D1 / Wrangler setup, environment variables (`PUBLIC_RECAPTCHA_SITE_KEY`, `CAPTCHA_SECRET`, `JWT_ENCODING_SECRET`), and the single-command semester update workflow.
- **Dependencies:** Phase 1, Phase 2.
- **Acceptance Criteria:**
  - Submitting `/feedback` without ticking reCAPTCHA triggers the inline red warning; valid submission verifies reCAPTCHA, writes to D1, hides the form, and displays the green confirmation alert.
  - `GET /feedback/fetch` returns `403` without a valid `authtoken` cookie and `200` JSON with a valid admin token.
  - `/feedback/admin` prompts for a token when unauthenticated, rejects invalid tokens, signs in with a token from `devtools/auth/jwt.mjs`, displays feedback rows (including rows where `created_at` is `NULL`), filters by category/keyword, and signs out cleanly.
  - **Security: admin JWTs expire after 1 hour.** `devtools/auth/jwt.mjs` sets `exp` to `iat + 1h`; `verifyAdminToken` requires `exp` and `iat` claims and enforces `maxTokenAge: "1h"` (tokens without expiry or older than 1 hour are rejected with `403` / "Invalid admin token"); the `authtoken` cookie `maxAge` is 3600 seconds.
  - Full production build (`npm run build`) and local Cloudflare Pages preview (`npx wrangler pages dev .svelte-kit/cloudflare`) run end-to-end with zero console errors or broken links.
