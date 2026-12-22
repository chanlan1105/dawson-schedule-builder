# Timetable Update Runbook

Adding a new semester requires **zero edits to application source code**.

## Option 1: Fetch directly from Omnivox

1. Sign in to Omnivox and open the Dawson Timetable search page.
2. Open Chrome DevTools -> **Network** tab.
3. Search for `-` in **Course Title/Number**.
4. Right-click the `search.php` request -> **Copy as fetch (Node.js)**.
5. Paste the `cookie` header and `body` (`nonce=...`) into `devtools/timetable_fetch/fetch_timetable.mjs`.
6. Run:
   ```bash
   node devtools/timetable_fetch/fetch_timetable.mjs
   ```

## Option 2: Parse a saved HTML file

If you saved the `search.php` HTML response locally:

```bash
node devtools/timetable_fetch/fetch_timetable.mjs --html path/to/search.html
```

Useful flags:
- `--dry-run`: Parse and validate without writing JSON or updating `manifest.json`.
- `--keep-announcement`: Do not automatically set `announcement.enabled = false` when switching to a new semester.

## Publishing the new semester

1. Review the generated `data/semesters/<semesterId>.json` and `data/semesters/manifest.json`.
2. Commit and push to deploy via Cloudflare Pages.
