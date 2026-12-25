/**
 * Fetches all Dawson College (school ID 12044) professor ratings from
 * RateMyProfessors' GraphQL API, fuzzy-matches them against Dawson timetable
 * teachers, prints an audit report, and writes `data/ratings/rmp.json`.
 *
 * Usage:
 *   node devtools/rmp_fetch/fetch_rmp.mjs
 *   node devtools/rmp_fetch/fetch_rmp.mjs --dry-run
 *   node devtools/rmp_fetch/fetch_rmp.mjs --save-raw rmp-raw.json
 *   node devtools/rmp_fetch/fetch_rmp.mjs --input rmp-raw.json --dry-run
 *   node devtools/rmp_fetch/fetch_rmp.mjs --show-unmatched
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
    buildInitialSurnameIndex,
    extractIndividualTeachers,
    matchTeacherToRmpProfiles,
    mergeRmpProfiles,
    parseRmpProfileName
} from "./matcher.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..", "..");
const SEMESTERS_DIR = path.join(ROOT_DIR, "data", "semesters");
const RATINGS_DIR = path.join(ROOT_DIR, "data", "ratings");
const OUTPUT_PATH = path.join(RATINGS_DIR, "rmp.json");
const OVERRIDES_PATH = path.join(RATINGS_DIR, "overrides.json");

const DAWSON_SCHOOL_ID = 12044;
const DAWSON_SCHOOL_GLOBAL_ID = Buffer.from(`School-${DAWSON_SCHOOL_ID}`).toString("base64");
const RMP_GRAPHQL_URL = "https://www.ratemyprofessors.com/graphql";
const RMP_AUTH_HEADER = "Basic dGVzdDp0ZXN0";
const PAGE_SIZE = 100;

/* --- CLI Arguments ------------------------------------------------------------------ */

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const showUnmatched = args.includes("--show-unmatched");

/**
 * Reads the value following a CLI flag, exiting if the flag is missing its argument.
 *
 * @param {string} flagName - Flag name including leading `--`.
 * @returns {string | null} Argument value or `null` if flag was not supplied.
 */
function getFlagValue(flagName) {
    const index = args.indexOf(flagName);
    if (index === -1) return null;
    const value = args[index + 1];
    if (!value || value.startsWith("--")) {
        console.error(`Error: ${flagName} requires a file path argument.`);
        process.exit(1);
    }
    return value;
}

const inputPath = getFlagValue("--input");
const saveRawPath = getFlagValue("--save-raw");

/* --- RMP GraphQL Fetcher ------------------------------------------------------------ */

const TEACHER_SEARCH_QUERY = `
query TeacherSearchPaginationQuery($query: TeacherSearchQuery!, $count: Int!, $cursor: String) {
  newSearch {
    teachers(query: $query, first: $count, after: $cursor) {
      resultCount
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          legacyId
          firstName
          lastName
          department
          avgRating
          numRatings
          avgDifficulty
          wouldTakeAgainPercent
          ratingsDistribution {
            r1
            r2
            r3
            r4
            r5
            total
          }
        }
      }
    }
  }
}
`;

/**
 * Fetches all Dawson College professor entries from RateMyProfessors via cursor pagination.
 *
 * @returns {Promise<Array<Record<string, any>>>} Complete list of Dawson RMP professor nodes.
 */
async function fetchAllDawsonProfiles() {
    /** @type {Array<Record<string, any>>} */
    const profiles = [];
    const seenIds = new Set();
    /** @type {string | null} */
    let cursor = null;
    let page = 0;

    console.log(`Fetching Dawson College (School-${DAWSON_SCHOOL_ID}) professors from RateMyProfessors...`);

    while (true) {
        page += 1;
        const response = await fetch(RMP_GRAPHQL_URL, {
            method: "POST",
            headers: {
                Authorization: RMP_AUTH_HEADER,
                "Content-Type": "application/json",
                Accept: "*/*",
                Referer: `https://www.ratemyprofessors.com/school/${DAWSON_SCHOOL_ID}`,
                "User-Agent":
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            },
            body: JSON.stringify({
                query: TEACHER_SEARCH_QUERY,
                variables: {
                    query: {
                        text: "",
                        schoolID: DAWSON_SCHOOL_GLOBAL_ID
                    },
                    count: PAGE_SIZE,
                    cursor
                }
            })
        });

        if (!response.ok) {
            throw new Error(`RMP GraphQL HTTP ${response.status}: ${await response.text()}`);
        }

        const payload = await response.json();
        if (payload.errors && payload.errors.length > 0) {
            throw new Error(`RMP GraphQL error: ${JSON.stringify(payload.errors)}`);
        }

        const teachersData = payload?.data?.newSearch?.teachers;
        if (!teachersData) {
            throw new Error("Unexpected RMP GraphQL response shape (missing newSearch.teachers).");
        }

        const edges = teachersData.edges ?? [];
        for (const edge of edges) {
            const node = edge?.node;
            if (!node || typeof node.legacyId !== "number") continue;
            if (!seenIds.has(node.legacyId)) {
                seenIds.add(node.legacyId);
                profiles.push(node);
            }
        }

        const total = teachersData.resultCount ?? "?";
        console.log(`  Page ${page}: fetched ${profiles.length}/${total} profiles`);

        const pageInfo = teachersData.pageInfo;
        if (!pageInfo?.hasNextPage || !pageInfo.endCursor || edges.length === 0) {
            break;
        }

        cursor = pageInfo.endCursor;

        // Gentle delay between pages to avoid triggering RMP rate limits.
        await new Promise((resolve) => setTimeout(resolve, 150));
    }

    return profiles;
}

/* --- Local Dataset Loaders ---------------------------------------------------------- */

/**
 * Collects all unique individual non-TBA teacher names across every semester JSON file.
 *
 * @returns {string[]} Sorted array of unique Dawson teacher names.
 */
function loadAllDawsonTeachers() {
    const teacherSet = new Set();
    const files = fs
        .readdirSync(SEMESTERS_DIR)
        .filter((file) => file.endsWith(".json") && file !== "manifest.json")
        .sort();

    for (const file of files) {
        const raw = JSON.parse(fs.readFileSync(path.join(SEMESTERS_DIR, file), "utf-8"));
        for (const course of Object.values(raw)) {
            for (const section of course.sections ?? []) {
                for (const teacher of extractIndividualTeachers(section.teacher)) {
                    teacherSet.add(teacher);
                }
            }
        }
    }

    return Array.from(teacherSet).sort((a, b) => a.localeCompare(b));
}

/**
 * Loads optional manual matching overrides from `data/ratings/overrides.json`.
 *
 * @returns {{ pin: Record<string, number[]>, block: Record<string, number[]>, exclude: string[] }}
 */
function loadOverrides() {
    if (!fs.existsSync(OVERRIDES_PATH)) {
        return { pin: {}, block: {}, exclude: [] };
    }
    const parsed = JSON.parse(fs.readFileSync(OVERRIDES_PATH, "utf-8"));
    return {
        pin: parsed.pin ?? {},
        block: parsed.block ?? {},
        exclude: parsed.exclude ?? []
    };
}

/* --- Main Pipeline ------------------------------------------------------------------ */

async function main() {
    const rawProfiles = inputPath
        ? JSON.parse(fs.readFileSync(path.resolve(process.cwd(), inputPath), "utf-8"))
        : await fetchAllDawsonProfiles();

    if (saveRawPath) {
        const resolvedSave = path.resolve(process.cwd(), saveRawPath);
        fs.writeFileSync(resolvedSave, `${JSON.stringify(rawProfiles, null, 2)}\n`);
        console.log(`Saved ${rawProfiles.length} raw RMP profiles to ${resolvedSave}.`);
    }

    // Pre-parse RMP names once for fast matching across all Dawson teachers.
    const parsedProfiles = rawProfiles.map((profile) => ({
        ...profile,
        _parsed: parseRmpProfileName(profile)
    }));

    const dawsonTeachers = loadAllDawsonTeachers();
    const overrides = loadOverrides();
    const initialSurnameCounts = buildInitialSurnameIndex(dawsonTeachers);

    /** @type {Record<string, ReturnType<typeof mergeRmpProfiles>>} */
    const matchedTeachers = {};

    const stats = {
        exact: 0,
        "middle-stripped": 0,
        fuzzy: 0,
        pinned: 0,
        merged: 0,
        unmatched: 0
    };

    /** @type {Array<{ dawson: string, rmpName: string, legacyId: number, numRatings: number, reasons: string[] }>} */
    const fuzzyReview = [];
    /** @type {Array<{ dawson: string, pages: Array<{ name: string, id: number, n: number }> }>} */
    const mergedReview = [];
    /** @type {string[]} */
    const unmatchedList = [];

    for (const teacher of dawsonTeachers) {
        const result = matchTeacherToRmpProfiles(teacher, parsedProfiles, {
            overrides,
            initialSurnameCounts
        });

        stats[result.matchType] += 1;

        if (result.profiles.length === 0) {
            unmatchedList.push(teacher);
            continue;
        }

        const merged = mergeRmpProfiles(result.profiles);
        matchedTeachers[teacher] = merged;

        if (result.profiles.length > 1) {
            stats.merged += 1;
            mergedReview.push({
                dawson: teacher,
                pages: result.profiles.map((profile) => ({
                    name: `${profile.firstName} ${profile.lastName}`.trim(),
                    id: profile.legacyId,
                    n: profile.numRatings
                }))
            });
        }

        if (result.matchType === "fuzzy") {
            fuzzyReview.push({
                dawson: teacher,
                rmpName: merged.rmpName,
                legacyId: merged.legacyId,
                numRatings: merged.numRatings,
                reasons: result.reasons
            });
        }
    }

    /* --- Print Audit Summary -------------------------------------------------------- */

    const matchedCount = Object.keys(matchedTeachers).length;
    console.log("\n=== RateMyProfessors Match Summary ===");
    console.log(`RMP profiles fetched:    ${rawProfiles.length}`);
    console.log(`Dawson teachers indexed: ${dawsonTeachers.length}`);
    console.log(
        `Matched:                 ${matchedCount} (${((matchedCount / Math.max(1, dawsonTeachers.length)) * 100).toFixed(1)}%)`
    );
    console.log(`  - Exact:               ${stats.exact}`);
    console.log(`  - Middle-stripped:     ${stats["middle-stripped"]}`);
    console.log(`  - Fuzzy:               ${stats.fuzzy}`);
    console.log(`  - Pinned (override):   ${stats.pinned}`);
    console.log(`  - Merged multi-page:   ${stats.merged}`);
    console.log(`Unmatched:               ${stats.unmatched}`);

    if (fuzzyReview.length > 0) {
        console.log("\n--- Fuzzy Matches (Review for False Positives) ---");
        for (const item of fuzzyReview) {
            console.log(
                `  ${item.dawson}  ->  ${item.rmpName} [#${item.legacyId}, ${item.numRatings} ratings] (${item.reasons.join("; ")})`
            );
        }
    }

    if (mergedReview.length > 0) {
        console.log("\n--- Merged Multi-Page Matches ---");
        for (const item of mergedReview) {
            const pagesText = item.pages.map((p) => `${p.name} (#${p.id}, ${p.n})`).join(" + ");
            console.log(`  ${item.dawson}  ->  ${pagesText}`);
        }
    }

    if (showUnmatched && unmatchedList.length > 0) {
        console.log("\n--- Unmatched Teachers ---");
        for (const teacher of unmatchedList) {
            console.log(`  ${teacher}`);
        }
    }

    if (dryRun) {
        console.log("\nDry run complete; no files were modified.");
        return;
    }

    /* --- Write Output Dataset ------------------------------------------------------- */

    fs.mkdirSync(RATINGS_DIR, { recursive: true });
    const output = {
        schoolId: DAWSON_SCHOOL_ID,
        updatedAt: new Date().toISOString(),
        teachers: matchedTeachers
    };

    fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output));
    console.log(`\nWrote ${path.relative(ROOT_DIR, OUTPUT_PATH)} (${matchedCount} teachers).`);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
