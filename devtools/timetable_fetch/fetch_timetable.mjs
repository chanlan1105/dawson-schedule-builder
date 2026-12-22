/**
 * Fetches or reads Dawson College timetable HTML, parses courses into JSON,
 * writes `data/semesters/<id>.json`, and updates `data/semesters/manifest.json`.
 *
 * Usage:
 *   node devtools/timetable_fetch/fetch_timetable.mjs
 *   node devtools/timetable_fetch/fetch_timetable.mjs --html path/to/search.html
 *   node devtools/timetable_fetch/fetch_timetable.mjs --html sample.html --keep-announcement
 *   node devtools/timetable_fetch/fetch_timetable.mjs --html sample.html --dry-run
 */

import * as cheerio from "cheerio";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..", "..");
const SEMESTERS_DIR = path.join(ROOT_DIR, "data", "semesters");
const MANIFEST_PATH = path.join(SEMESTERS_DIR, "manifest.json");

/* --- CLI Arguments ------------------------------------------------------------------ */

const args = process.argv.slice(2);
const htmlFlagIndex = args.indexOf("--html");
const htmlFilePath = htmlFlagIndex !== -1 ? args[htmlFlagIndex + 1] : null;
const keepAnnouncement = args.includes("--keep-announcement");
const dryRun = args.includes("--dry-run");

if (htmlFlagIndex !== -1 && !htmlFilePath) {
    console.error("Error: --html requires a file path argument.");
    process.exit(1);
}

/* --- Day & Time Helpers ------------------------------------------------------------- */

/** @type {Record<string, string>} */
const DAY_MAP = {
    monday: "M",
    tuesday: "T",
    wednesday: "W",
    thursday: "R",
    friday: "F",
    saturday: "S",
    sunday: "U"
};

/**
 * Converts a 12-hour time string (e.g. `"2:30 PM"`) into compact 24-hour HHMM format.
 *
 * @param {string} rawTime - Time string containing hours, minutes, and AM/PM marker.
 * @returns {string} Compact 24-hour time string without colon (e.g. `"1430"`).
 */
function parseTimeToHHMM(rawTime) {
    const trimmed = rawTime.trim();
    const spaceIndex = trimmed.indexOf(" ");
    const clockPart = spaceIndex === -1 ? trimmed : trimmed.substring(0, spaceIndex);
    const [rawHrs = "0", rawMin = "00"] = clockPart.split(":");

    let hrs = Number(rawHrs);
    if (trimmed.toUpperCase().includes("PM") && hrs !== 12) {
        hrs += 12;
    } else if (trimmed.toUpperCase().includes("AM") && hrs === 12) {
        hrs = 0;
    }

    return `${hrs}${rawMin}`;
}

/* --- Input Retrieval ---------------------------------------------------------------- */

/**
 * Loads timetable HTML either from `--html <path>` or via an authenticated Omnivox fetch.
 *
 * When fetching directly, paste the request headers and body copied from Chrome DevTools
 * ("Copy as fetch (Node.js)") into the `fetch` call below.
 *
 * @returns {Promise<string>} Raw HTML response from Dawson's timetable search endpoint.
 */
async function loadTimetableHtml() {
    if (htmlFilePath) {
        const resolved = path.resolve(process.cwd(), htmlFilePath);
        console.log(`Reading timetable HTML from ${resolved}...`);
        return fs.readFileSync(resolved, "utf-8");
    }

    console.log("Fetching timetable data from Omnivox...");
    const response = await fetch("https://timetable.dawsoncollege.qc.ca/wp-content/plugins/timetable/search.php", {
        headers: {
            accept: "*/*",
            "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
            "x-requested-with": "XMLHttpRequest",
            cookie: "PASTE_OMNIVOX_COOKIE_HERE",
            Referer: "https://timetable.dawsoncollege.qc.ca/"
        },
        body: "action=timetable_search&nonce=PASTE_NONCE_HERE&specific_ed=&discipline=&general_ed=&special_ed=&certificates=&learning_comm=&course_title=-&section=&teacher=&intensive=&seats=",
        method: "POST"
    });

    if (!response.ok) {
        throw new Error(`HTTP ${response.status} while fetching timetable data.`);
    }

    return response.text();
}

/* --- Main Pipeline ------------------------------------------------------------------ */

async function main() {
    const html = await loadTimetableHtml();
    const $ = cheerio.load(html);

    // Abort immediately if Dawson returned an authentication or request error banner.
    let authError = false;
    $(".alert.alert-danger").each(function () {
        if ($(this).text().match(/error occurred with your request/i)) {
            authError = true;
            return false;
        }
    });

    if (authError) {
        console.error("Failed to obtain timetable data. Authentication may have expired.");
        process.exit(1);
    }

    const headingMatch = $("h2:first").text().match(/(Winter|Fall|Summer)\s+([0-9]{4})/i);
    if (!headingMatch) {
        console.error("Could not determine semester term and year from timetable <h2> heading.");
        process.exit(1);
    }

    const [, term, year] = headingMatch;
    const newSemesterId = `${term[0].toUpperCase()}${year}`;
    console.log(`Parsing timetable data for ${term} ${year} (${newSemesterId})...`);

    /** @type {Record<string, { courseName: string, sections: Array<Record<string, unknown>> }>} */
    const courses = {};

    $(".course-wrap").each(function () {
        const $course = $(this);
        const courseNum = $course.find(".cnumber").text().trim();
        const courseName = $course.find(".ctitle").text().trim();

        /** @type {Array<Record<string, unknown>>} */
        const sections = [];

        $course.find(".section-details").each(function () {
            const $section = $(this);
            const rawHtml = ($section.html() ?? "").replace(/^ +/gm, "").replace(/[\t\n\r]+/g, "");

            const ID = rawHtml.match(
                /(?<=<label class="col-md-2">Section<\/label><div class="col-md-10"><strong>)[0-9]{5}(?=<\/strong><\/div>)/
            )?.[0];
            const title = rawHtml.match(
                /(?<=<label class="col-md-2">Section Title<\/label><div class="col-md-10">).+?(?=<\/div>)/
            )?.[0];
            const teacher = rawHtml.match(
                /(?<=<label class="col-md-2">Teachers?<\/label><div class="col-md-10">).+?(?=<\/div>)/
            )?.[0];
            const note = rawHtml.match(
                /(?<=<label class="col-md-2">Comment<\/label><div class="col-md-10">).+?(?=<\/div>)/
            )?.[0];

            const intensive = /<td data-label="Type">intensive<\/td>/i.test(rawHtml) ? true : undefined;

            /** @type {Array<[string | null, string, string]>} */
            let schedule = [];
            $section.find(".schedule-details tr").each(function () {
                const $row = $(this);

                if (!intensive) {
                    const dayText = $row.find('[data-label="Day"]').text().trim().toLowerCase();
                    const day = DAY_MAP[dayText] ?? null;
                    const timeParts = $row.find('[data-label="Time"]').text().split(" - ");
                    const startTime = timeParts[0] ? parseTimeToHHMM(timeParts[0]) : "000";
                    const endTime = timeParts[1] ? parseTimeToHHMM(timeParts[1]) : startTime;

                    schedule.push([day, startTime, endTime]);
                } else {
                    const dateLabel = `${$row.find('[data-label="Day"]').text().trim()} ${$row.find('[data-label="Start Date"]').text().trim()}`.trim();
                    const timeLabel = $row.find('[data-label="Time"]').text().trim();
                    const roomLabel = $row.find('[data-label="Room"]').text().trim();

                    schedule.push([dateLabel, timeLabel, roomLabel]);
                }
            });

            // Deduplicate identical timeslots within the same section.
            schedule = schedule
                .map((slot) => JSON.stringify(slot))
                .filter((entry, index, list) => index === list.indexOf(entry))
                .map((entry) => JSON.parse(entry));

            /** @type {Record<string, unknown>} */
            const sectionObj = {
                ID: ID ?? "",
                teacher: teacher ?? "",
                schedule
            };

            if (title !== undefined) sectionObj.title = title;
            if (note !== undefined) sectionObj.note = note;
            if (intensive) sectionObj.intensive = true;

            sections.push(sectionObj);
        });

        courses[courseNum] = { courseName, sections };
    });

    // Inject the synthetic Enriched Science seminar/activity entry.
    courses["ENR-SCI-XX"] = {
        courseName: "Enriched Science",
        sections: [
            {
                ID: "00001",
                teacher: "Chris Whittaker, Carmen Leung",
                schedule: [
                    ["W", "1300", "1430"],
                    ["F", "1300", "1430"],
                    ["F", "1430", "1730"]
                ],
                note: "Select this course to add the Enriched Science seminar and activity periods to your mock schedule."
            }
        ]
    };

    const courseCount = Object.keys(courses).length;
    console.log(`Parsed ${courseCount} courses (including ENR-SCI-XX).`);

    if (dryRun) {
        console.log("Dry run complete; no files were modified.");
        return;
    }

    fs.mkdirSync(SEMESTERS_DIR, { recursive: true });
    const outputFilename = `${newSemesterId.toLowerCase()}.json`;
    const outputPath = path.join(SEMESTERS_DIR, outputFilename);
    fs.writeFileSync(outputPath, JSON.stringify(courses));
    console.log(`Wrote ${path.relative(ROOT_DIR, outputPath)}.`);

    /* --- Update Manifest ------------------------------------------------------------ */

    const existingManifest = fs.existsSync(MANIFEST_PATH)
        ? JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf-8"))
        : {
              activeSemester: "",
              previousSemester: "",
              updatedAt: "",
              announcement: {
                  enabled: false,
                  id: "initial",
                  title: "A message from the developer",
                  paragraphs: []
              }
          };

    const semesterChanged = existingManifest.activeSemester !== newSemesterId;
    const updatedManifest = {
        ...existingManifest,
        previousSemester:
            semesterChanged && existingManifest.activeSemester
                ? existingManifest.activeSemester
                : existingManifest.previousSemester,
        activeSemester: newSemesterId,
        updatedAt: new Date().toISOString(),
        announcement:
            semesterChanged && !keepAnnouncement
                ? { ...existingManifest.announcement, enabled: false }
                : existingManifest.announcement
    };

    fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(updatedManifest, null, 4)}\n`);
    console.log(`Updated ${path.relative(ROOT_DIR, MANIFEST_PATH)} (activeSemester: ${newSemesterId}).`);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
