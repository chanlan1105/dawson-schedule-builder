# Dawson Mock Schedule Builder

Mock schedule builder for Dawson College. Add proposed courses, search through available sections, and build a mock schedule in preparation for registration.

- **Frontend:** SvelteKit 2 (Svelte 5 runes + TypeScript), Bootstrap 5, SCSS
- **Backend:** SvelteKit server routes deployed on Cloudflare Pages (`@sveltejs/adapter-cloudflare`)
- **Data:** Static semester JSON files in `data/semesters/` (zero D1 read quota for timetables) + Cloudflare D1 for the Feedback system

Live site: https://dawson-schedule-builder.pages.dev/

## Usage

1. Begin typing a course name or code (3+ characters) and select from the dropdown menu. Type `Complementary` to search English and French complementary courses.
2. Use the filter buttons (`Section #`, `Teacher`, `Day`, `Try Best`, `Try All`) to find matching sections.
3. Click a section card to preview its timeslots on the weekly calendar grid, then click **Add course**.
4. Customize course bubble colours from the **Course List**, add manual/custom courses, or save/load multiple schedules from the **Menu**.
5. Export your schedule as a crisp `2x` PNG image or print it directly from the **Menu**.

## Running Locally

1. Clone this repository and install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables (see `.env.example`):
   - Create `.env` for Vite/SvelteKit (`PUBLIC_RECAPTCHA_SITE_KEY`, plus `CAPTCHA_SECRET` and `JWT_ENCODING_SECRET` for `vite dev`).
   - Create `.dev.vars` with `CAPTCHA_SECRET` and `JWT_ENCODING_SECRET` when running `npm run preview` (`wrangler pages dev`).

   | Variable | Visibility | Purpose |
   | :--- | :--- | :--- |
   | `PUBLIC_RECAPTCHA_SITE_KEY` | Public (`$env/static/public`) | Google reCAPTCHA v2 site key for `/feedback` |
   | `CAPTCHA_SECRET` | Secret | Google reCAPTCHA v2 secret key for `POST /feedback/submit` |
   | `JWT_ENCODING_SECRET` | Secret | Shared HS256 secret for `/feedback/admin`, `GET /feedback/fetch`, and `devtools/auth/jwt.mjs` |

3. Apply the D1 feedback schema locally (first time only):
   ```bash
   npx wrangler d1 execute schedule-maker-db --local --file=./migrations/0001_create_feedback.sql
   ```

4. Start the development server:
   ```bash
   npm run dev
   ```
   Open the site via `http://localhost:5173` (not `127.0.0.1`) so Google reCAPTCHA validates properly.

5. Type-check, build, and preview the Cloudflare Pages bundle locally:
   ```bash
   npm run check
   npm run build
   npm run preview
   ```

## Updating Semester Timetable Data

Adding a new semester requires **zero edits to application source code**:

```bash
node devtools/timetable_fetch/fetch_timetable.mjs
# or from a saved search.php HTML file:
node devtools/timetable_fetch/fetch_timetable.mjs --html path/to/search.html
```

This writes `data/semesters/<semesterId>.json` and updates `data/semesters/manifest.json` automatically. Commit and push to deploy the new semester. See [devtools/timetable_fetch/info.md](devtools/timetable_fetch/info.md) for full instructions.

## Updating RateMyProfessors Ratings

Teacher ratings are bundled statically from `data/ratings/rmp.json`. Refresh them whenever you update a semester:

```bash
node devtools/rmp_fetch/fetch_rmp.mjs
```

Review the printed fuzzy-match summary, add any manual pins or false-positive blocks to `data/ratings/overrides.json`, and commit the updated JSON. See [devtools/rmp_fetch/info.md](devtools/rmp_fetch/info.md) for full instructions.

## Feedback Admin Dashboard

Generate an HS256 admin JWT token using your configured `JWT_ENCODING_SECRET`:

```bash
node devtools/auth/jwt.mjs
```

Open `/feedback/admin` and paste the generated token to sign in.

## Cloudflare Pages Setup

- **Build command:** `npm run build`
- **Build output directory:** `.svelte-kit/cloudflare`
- **D1 binding:** `DB` -> `schedule-maker-db` (`a561cef3-06d0-4e90-a8c1-4e89b9922d5b`, configured in `wrangler.json`)
- **Environment variables:** Set `PUBLIC_RECAPTCHA_SITE_KEY`, `CAPTCHA_SECRET`, and `JWT_ENCODING_SECRET` in the Cloudflare Pages dashboard (**Settings** > **Environment variables**).
