# RateMyProfessors Sync Runbook

Teacher ratings are bundled statically from `data/ratings/rmp.json` so the production site makes **zero runtime requests** to RateMyProfessors and uses **zero D1 quota**.

## Refreshing Ratings

Run the sync script whenever you add a new semester or want fresher ratings:

```bash
node devtools/rmp_fetch/fetch_rmp.mjs
```

Useful flags:
- `--dry-run`: Fetch and run the matching pipeline without modifying `data/ratings/rmp.json`.
- `--save-raw path/to/raw.json`: Save the raw Dawson professor list from RMP for offline re-matching.
- `--input path/to/raw.json`: Match against a previously saved raw dump without making network requests.
- `--show-unmatched`: Print every Dawson teacher that did not match an RMP profile.

## Reviewing Fuzzy Matches & Manual Overrides

Each run prints two review sections to stdout:
1. **Fuzzy Matches**: Non-exact matches (nicknames, prefixes, hyphenated surnames, minor spelling differences).
2. **Merged Multi-Page Matches**: Teachers matched to two or more RMP profiles (their ratings and distributions are combined, and the external link targets the profile with the most ratings).

To fix any false positive or pin a missing match, edit `data/ratings/overrides.json` and re-run `fetch_rmp.mjs`:

```json
{
    "pin": {
        "Exact Dawson Teacher Name": [1918981]
    },
    "block": {
        "Exact Dawson Teacher Name": [9999999]
    },
    "exclude": [
        "Teacher To Leave Unmatched"
    ]
}
```

## Running Matcher Unit Tests

```bash
node --test devtools/rmp_fetch/matcher.test.mjs
```
