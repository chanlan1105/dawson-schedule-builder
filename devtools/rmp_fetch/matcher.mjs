/**
 * Fuzzy name matching and multi-page aggregation for Dawson College teachers
 * against RateMyProfessors profiles.
 */

/* --- Constants ---------------------------------------------------------------------- */

const TBA_PATTERN = /^tba\b/i;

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

/**
 * Bidirectional nickname equivalence groups (normalized lowercase ASCII).
 *
 * @type {string[][]}
 */
const NICKNAME_GROUPS = [
    ["alan", "al", "allan", "allen"],
    ["albert", "al", "bert"],
    ["alexander", "alex", "alexandre", "alexis"],
    ["alexandra", "alex", "sandra", "sandy"],
    ["andrew", "andy", "drew"],
    ["anthony", "tony"],
    ["arthur", "art"],
    ["barbara", "barb"],
    ["benjamin", "ben", "benny"],
    ["bradley", "brad"],
    ["catherine", "cathy", "kate", "katie", "kathy", "katharine", "katherine", "kathleen"],
    ["charles", "charlie", "chuck"],
    ["christine", "chris", "christina", "tina"],
    ["christopher", "chris", "christophe"],
    ["daniel", "dan", "danny"],
    ["david", "dave", "davy"],
    ["deborah", "deb", "debbie", "debra"],
    ["dominic", "dom", "dominique"],
    ["donald", "don", "donny"],
    ["douglas", "doug"],
    ["edward", "ed", "eddie", "ted", "teddy"],
    ["elizabeth", "liz", "lizzy", "beth", "betty", "eliza", "lisa"],
    ["francis", "fran", "frank", "francois"],
    ["frances", "fran", "frannie"],
    ["frederick", "fred", "freddy", "frederic"],
    ["gabriel", "gabe"],
    ["geoffrey", "geoff", "jeff", "jeffrey"],
    ["gerald", "gerry", "jerry", "gerard"],
    ["gregory", "greg"],
    ["james", "jim", "jimmy", "jamie"],
    ["jennifer", "jen", "jenny"],
    ["jessica", "jess", "jessie"],
    ["jonathan", "jon", "john", "johnny"],
    ["joseph", "joe", "joey"],
    ["joshua", "josh"],
    ["kenneth", "ken", "kenny"],
    ["laurence", "larry", "lawrence", "laurent"],
    ["louis", "lou", "luigi"],
    ["manuel", "manny"],
    ["margaret", "meg", "maggie", "peggy", "marge"],
    ["matthew", "matt", "mathew", "mathieu"],
    ["michael", "mike", "mikey", "michel"],
    ["nicholas", "nick", "nicolas", "nico"],
    ["pamela", "pam"],
    ["patricia", "pat", "patty", "trish"],
    ["patrick", "pat"],
    ["peter", "pete", "pierre"],
    ["philip", "phil", "phillip", "philippe"],
    ["raymond", "ray", "raymon"],
    ["rebecca", "becky", "becca"],
    ["richard", "rich", "rick", "ricky", "dick"],
    ["robert", "rob", "bob", "bobby", "robbie"],
    ["ronald", "ron", "ronny"],
    ["samuel", "sam", "sammy"],
    ["sebastian", "seb", "sebastien"],
    ["stephanie", "steph"],
    ["steven", "steve", "stephen", "stephane"],
    ["susan", "sue", "suzanne", "suzy"],
    ["thomas", "tom", "tommy"],
    ["timothy", "tim", "timmy"],
    ["valerie", "val"],
    ["victoria", "vicky", "vicki", "vic"],
    ["vincent", "vince", "vinny"],
    ["william", "will", "bill", "billy", "liam"]
];

/** @type {Map<string, Set<string>>} */
const NICKNAME_MAP = new Map();
for (const group of NICKNAME_GROUPS) {
    const groupSet = new Set(group);
    for (const name of group) {
        const existing = NICKNAME_MAP.get(name);
        if (existing) {
            for (const alias of groupSet) {
                existing.add(alias);
            }
        } else {
            NICKNAME_MAP.set(name, new Set(groupSet));
        }
    }
}

/* --- String & Name Normalization ---------------------------------------------------- */

/**
 * Splits a raw timetable teacher string on commas and removes TBA placeholders.
 *
 * @param {string} rawTeacher - Raw `section.teacher` field from the semester timetable.
 * @returns {string[]} Deduplicated array of individual non-TBA teacher names.
 */
export function extractIndividualTeachers(rawTeacher) {
    if (!rawTeacher || typeof rawTeacher !== "string") {
        return [];
    }

    const seen = new Set();
    /** @type {string[]} */
    const results = [];

    for (const part of rawTeacher.split(",")) {
        const cleaned = part.trim().replace(/\s+/g, " ");
        if (!cleaned || TBA_PATTERN.test(cleaned)) {
            continue;
        }
        if (!seen.has(cleaned)) {
            seen.add(cleaned);
            results.push(cleaned);
        }
    }

    return results;
}

/**
 * Normalizes a name string to lowercase ASCII tokens without diacritics or punctuation.
 *
 * @param {string} text - Raw display name or name fragment.
 * @returns {string} Space-separated lowercase ASCII text.
 */
export function normalizeText(text) {
    return String(text ?? "")
        .replace(/[œŒ]/g, "oe")
        .replace(/[æÆ]/g, "ae")
        .replace(/[øØ]/g, "o")
        .replace(/ß/g, "ss")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/['’`.]/g, " ")
        .replace(/[^a-z0-9-\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * Removes spaces and hyphens to compare compound spellings (e.g. `"Lo Raso"` vs `"LoRaso"`).
 *
 * @param {string} text - Normalized text string.
 * @returns {string} Compact alphanumeric string.
 */
function compactKey(text) {
    return text.replace(/[\s-]+/g, "");
}

/**
 * Parses a full name into structured first, middle, and surname representations.
 *
 * @param {string} fullName - Raw full name string.
 * @returns {{
 *   full: string,
 *   fullCompact: string,
 *   first: string,
 *   firstParts: string[],
 *   middles: string[],
 *   last: string,
 *   lastCompact: string,
 *   lastParts: string[],
 *   tokens: string[]
 * }} Structured name parts for multi-stage matching.
 */
export function parseName(fullName) {
    const normalized = normalizeText(fullName);
    const spaceTokens = normalized.replace(/-/g, " ").split(" ").filter(Boolean);
    const rawTokens = normalized.split(" ").filter(Boolean);

    if (rawTokens.length === 0) {
        return {
            full: "",
            fullCompact: "",
            first: "",
            firstParts: [],
            middles: [],
            last: "",
            lastCompact: "",
            lastParts: [],
            tokens: []
        };
    }

    if (rawTokens.length === 1) {
        const single = rawTokens[0].replace(/-/g, "");
        return {
            full: spaceTokens.join(" "),
            fullCompact: compactKey(normalized),
            first: single,
            firstParts: rawTokens[0].split("-").filter(Boolean),
            middles: [],
            last: single,
            lastCompact: single,
            lastParts: rawTokens[0].split("-").filter(Boolean),
            tokens: spaceTokens
        };
    }

    const rawFirst = rawTokens[0];
    const firstParts = rawFirst.split("-").filter(Boolean);
    const first = firstParts.join(" ");

    // Detect compound surname prefixes (e.g. "Lo Raso", "De Luca", "Saint Laurent").
    let surnameStartIndex = rawTokens.length - 1;
    while (surnameStartIndex > 1 && SURNAME_PREFIXES.has(rawTokens[surnameStartIndex - 1])) {
        surnameStartIndex -= 1;
    }

    const rawLastTokens = rawTokens.slice(surnameStartIndex);
    const lastParts = rawLastTokens.flatMap((token) => token.split("-")).filter(Boolean);
    const last = lastParts.join(" ");
    const middles = rawTokens
        .slice(1, surnameStartIndex)
        .flatMap((token) => token.split("-"))
        .filter(Boolean);

    return {
        full: spaceTokens.join(" "),
        fullCompact: compactKey(normalized),
        first,
        firstParts,
        middles,
        last,
        lastCompact: compactKey(last),
        lastParts,
        tokens: spaceTokens
    };
}

/**
 * Parses an RMP profile with separate `firstName` and `lastName` fields.
 *
 * @param {{ firstName: string, lastName: string }} profile - Raw RMP teacher profile.
 * @returns {ReturnType<typeof parseName>} Structured name parts.
 */
export function parseRmpProfileName(profile) {
    const firstNorm = normalizeText(profile.firstName);
    const lastNorm = normalizeText(profile.lastName);
    const combined = `${firstNorm} ${lastNorm}`.trim();
    const parsed = parseName(combined);

    // Preserve explicit RMP surname boundaries when both first and last are present.
    if (firstNorm && lastNorm) {
        const firstTokens = firstNorm.split(" ").filter(Boolean);
        const firstParts = firstTokens[0].split("-").filter(Boolean);
        const middles = firstTokens.slice(1).flatMap((token) => token.split("-")).filter(Boolean);
        const lastParts = lastNorm.split(/[\s-]+/).filter(Boolean);
        const last = lastParts.join(" ");

        return {
            full: combined.replace(/-/g, " ").replace(/\s+/g, " ").trim(),
            fullCompact: compactKey(combined),
            first: firstParts.join(" "),
            firstParts,
            middles,
            last,
            lastCompact: compactKey(last),
            lastParts,
            tokens: combined.replace(/-/g, " ").split(" ").filter(Boolean)
        };
    }

    return parsed;
}

/* --- Similarity Metrics ------------------------------------------------------------- */

/**
 * Computes Levenshtein edit distance between two strings.
 *
 * @param {string} a - First string.
 * @param {string} b - Second string.
 * @returns {number} Minimum single-character edit distance.
 */
export function levenshteinDistance(a, b) {
    if (a === b) return 0;
    if (a.length === 0) return b.length;
    if (b.length === 0) return a.length;

    /** @type {number[]} */
    let prev = Array.from({ length: b.length + 1 }, (_, idx) => idx);
    /** @type {number[]} */
    let curr = new Array(b.length + 1).fill(0);

    for (let i = 1; i <= a.length; i += 1) {
        curr[0] = i;
        for (let j = 1; j <= b.length; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        }
        [prev, curr] = [curr, prev];
    }

    return prev[b.length];
}

/**
 * Computes Jaro-Winkler similarity in `[0, 1]` between two strings.
 *
 * @param {string} a - First string.
 * @param {string} b - Second string.
 * @returns {number} Similarity score where `1` is an exact match.
 */
export function jaroWinklerSimilarity(a, b) {
    if (a === b) return 1;
    if (a.length === 0 || b.length === 0) return 0;

    const matchWindow = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
    const aMatched = new Array(a.length).fill(false);
    const bMatched = new Array(b.length).fill(false);

    let matches = 0;
    for (let i = 0; i < a.length; i += 1) {
        const start = Math.max(0, i - matchWindow);
        const end = Math.min(b.length - 1, i + matchWindow);
        for (let j = start; j <= end; j += 1) {
            if (!bMatched[j] && a[i] === b[j]) {
                aMatched[i] = true;
                bMatched[j] = true;
                matches += 1;
                break;
            }
        }
    }

    if (matches === 0) return 0;

    let transpositions = 0;
    let bIndex = 0;
    for (let i = 0; i < a.length; i += 1) {
        if (!aMatched[i]) continue;
        while (!bMatched[bIndex]) bIndex += 1;
        if (a[i] !== b[bIndex]) transpositions += 1;
        bIndex += 1;
    }

    const jaro =
        (matches / a.length + matches / b.length + (matches - transpositions / 2) / matches) / 3;

    let prefix = 0;
    const maxPrefix = Math.min(4, a.length, b.length);
    while (prefix < maxPrefix && a[prefix] === b[prefix]) {
        prefix += 1;
    }

    return jaro + prefix * 0.1 * (1 - jaro);
}

/**
 * Checks whether two normalized first names belong to the same nickname group.
 *
 * @param {string} a - Normalized first name token.
 * @param {string} b - Normalized first name token.
 * @returns {boolean} `true` if `a` and `b` are recognized nickname equivalents.
 */
function areNicknameEquivalents(a, b) {
    if (a === b) return true;
    const group = NICKNAME_MAP.get(a);
    return group ? group.has(b) : false;
}

/* --- Multi-Stage Matching ----------------------------------------------------------- */

/**
 * Evaluates surname compatibility between a Dawson teacher and an RMP profile.
 *
 * @param {ReturnType<typeof parseName>} dawson - Parsed Dawson name.
 * @param {ReturnType<typeof parseName>} rmp - Parsed RMP name.
 * @returns {"exact" | "hyphen-part" | "typo" | null} Surname match strength, or `null`.
 */
function matchSurname(dawson, rmp) {
    if (!dawson.lastCompact || !rmp.lastCompact) {
        return null;
    }

    if (dawson.lastCompact === rmp.lastCompact) {
        return "exact";
    }

    // Handle cases where a multi-word surname drops its prefix or uses one half of a hyphenated name.
    const dawsonTail = dawson.lastParts[dawson.lastParts.length - 1];
    const rmpTail = rmp.lastParts[rmp.lastParts.length - 1];

    if (dawson.lastParts.length > 1 && rmp.lastParts.length === 1) {
        if (dawson.lastParts.some((part) => part.length >= 3 && part === rmp.lastParts[0])) {
            return "hyphen-part";
        }
    }

    if (rmp.lastParts.length > 1 && dawson.lastParts.length === 1) {
        if (rmp.lastParts.some((part) => part.length >= 3 && part === dawson.lastParts[0])) {
            return "hyphen-part";
        }
    }

    if (
        dawson.lastParts.length > 1 &&
        rmp.lastParts.length > 1 &&
        dawsonTail &&
        dawsonTail === rmpTail &&
        dawsonTail.length >= 4
    ) {
        return "hyphen-part";
    }

    // Minor spelling/typo tolerance on longer surnames (requires strong first-name match later).
    const minLen = Math.min(dawson.lastCompact.length, rmp.lastCompact.length);
    if (minLen >= 5) {
        const dist = levenshteinDistance(dawson.lastCompact, rmp.lastCompact);
        if (dist <= 1) {
            return "typo";
        }
        if (jaroWinklerSimilarity(dawson.lastCompact, rmp.lastCompact) >= 0.93) {
            return "typo";
        }
    }

    return null;
}

/**
 * Evaluates first-name compatibility between a Dawson teacher and an RMP profile.
 *
 * @param {ReturnType<typeof parseName>} dawson - Parsed Dawson name.
 * @param {ReturnType<typeof parseName>} rmp - Parsed RMP name.
 * @param {boolean} allowUniqueInitial - Whether single-letter initial match is unique in Dawson's dataset.
 * @returns {"exact" | "hyphen-part" | "nickname" | "prefix" | "typo" | "middle-as-first" | "initial" | null}
 */
function matchFirstName(dawson, rmp, allowUniqueInitial) {
    const dFirst = compactKey(dawson.first);
    const rFirst = compactKey(rmp.first);

    if (!dFirst || !rFirst) {
        return null;
    }

    if (dFirst === rFirst) {
        return "exact";
    }

    // Compare hyphenated first names (e.g. "Jean-Francois" vs "Jean" or "Francois").
    if (dawson.firstParts.length > 1 && rmp.firstParts.length === 1) {
        if (dawson.firstParts.some((part) => part.length >= 3 && part === rmp.firstParts[0])) {
            return "hyphen-part";
        }
    }
    if (rmp.firstParts.length > 1 && dawson.firstParts.length === 1) {
        if (rmp.firstParts.some((part) => part.length >= 3 && part === dawson.firstParts[0])) {
            return "hyphen-part";
        }
    }

    // Check curated nickname equivalences against first-name tokens.
    for (const dPart of dawson.firstParts) {
        for (const rPart of rmp.firstParts) {
            if (areNicknameEquivalents(dPart, rPart)) {
                return "nickname";
            }
        }
    }

    // Prefix match (e.g. "Raymon" vs "Raymond", "Steph" vs "Stephanie").
    const minLen = Math.min(dFirst.length, rFirst.length);
    if (minLen >= 3 && (dFirst.startsWith(rFirst) || rFirst.startsWith(dFirst))) {
        return "prefix";
    }

    // Minor typo on first name (length >= 4).
    if (minLen >= 4) {
        const dist = levenshteinDistance(dFirst, rFirst);
        if (dist <= 1) {
            return "typo";
        }
        if (jaroWinklerSimilarity(dFirst, rFirst) >= 0.89) {
            return "typo";
        }
    }

    // Teacher goes by their Dawson middle name on RMP (e.g. "M. Pierre Smith" -> "Pierre Smith").
    if (dawson.middles.some((mid) => mid.length >= 3 && (mid === rFirst || areNicknameEquivalents(mid, rFirst)))) {
        return "middle-as-first";
    }

    // Single-letter first initial (e.g. RMP "A. Gear" -> Dawson "André Armand Gear"), guarded for uniqueness.
    if (allowUniqueInitial && ((rFirst.length === 1 && dFirst.startsWith(rFirst)) || (dFirst.length === 1 && rFirst.startsWith(dFirst)))) {
        return "initial";
    }

    return null;
}

/**
 * Builds a lookup counting how many Dawson teachers share a `(firstInitial, lastCompact)` pair.
 *
 * @param {string[]} allDawsonTeachers - All unique Dawson teacher names in the dataset.
 * @returns {Map<string, number>} Count map keyed by `"<initial>|<lastCompact>"`.
 */
export function buildInitialSurnameIndex(allDawsonTeachers) {
    /** @type {Map<string, number>} */
    const counts = new Map();

    for (const teacher of allDawsonTeachers) {
        const parsed = parseName(teacher);
        if (!parsed.first || !parsed.lastCompact) continue;
        const key = `${parsed.first[0]}|${parsed.lastCompact}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    return counts;
}

/**
 * Matches a single Dawson teacher name against all Dawson RMP profiles.
 *
 * @param {string} dawsonName - Exact individual teacher name from Dawson's timetable.
 * @param {Array<{
 *   legacyId: number,
 *   firstName: string,
 *   lastName: string,
 *   department?: string,
 *   avgRating: number,
 *   numRatings: number,
 *   avgDifficulty?: number,
 *   wouldTakeAgainPercent?: number,
 *   ratingsDistribution?: { r1: number, r2: number, r3: number, r4: number, r5: number, total?: number },
 *   _parsed?: ReturnType<typeof parseName>
 * }>} rmpProfiles - List of Dawson RMP teacher objects.
 * @param {{
 *   overrides?: { pin?: Record<string, number[]>, block?: Record<string, number[]>, exclude?: string[] },
 *   initialSurnameCounts?: Map<string, number>
 * }} [options] - Optional manual overrides and uniqueness index.
 * @returns {{
 *   profiles: typeof rmpProfiles,
 *   matchType: "pinned" | "exact" | "middle-stripped" | "fuzzy" | "unmatched",
 *   reasons: string[]
 * }} Matched RMP profiles and diagnostic classification.
 */
export function matchTeacherToRmpProfiles(dawsonName, rmpProfiles, options = {}) {
    const overrides = options.overrides ?? {};
    const excluded = new Set(overrides.exclude ?? []);

    if (excluded.has(dawsonName)) {
        return { profiles: [], matchType: "unmatched", reasons: ["excluded"] };
    }

    /* --- Stage 0: Manual pins ------------------------------------------------------- */

    const pinnedIds = overrides.pin?.[dawsonName];
    if (Array.isArray(pinnedIds) && pinnedIds.length > 0) {
        const pinSet = new Set(pinnedIds.map((id) => Number(id)));
        const pinned = rmpProfiles.filter((profile) => pinSet.has(Number(profile.legacyId)));
        return {
            profiles: pinned,
            matchType: pinned.length > 0 ? "pinned" : "unmatched",
            reasons: pinned.length > 0 ? ["manual-pin"] : ["pin-not-found"]
        };
    }

    const blockedIds = new Set((overrides.block?.[dawsonName] ?? []).map((id) => Number(id)));
    const dawson = parseName(dawsonName);

    if (!dawson.first || !dawson.lastCompact) {
        return { profiles: [], matchType: "unmatched", reasons: [] };
    }

    const initialKey = `${dawson.first[0]}|${dawson.lastCompact}`;
    const allowUniqueInitial = (options.initialSurnameCounts?.get(initialKey) ?? 1) === 1;

    /** @type {Array<{ profile: typeof rmpProfiles[number], tier: "exact" | "middle-stripped" | "fuzzy", reason: string }>} */
    const matches = [];

    /* --- Evaluate every candidate RMP profile --------------------------------------- */

    for (const profile of rmpProfiles) {
        if (blockedIds.has(Number(profile.legacyId))) {
            continue;
        }

        const rmp = profile._parsed ?? parseRmpProfileName(profile);
        if (!rmp.first || !rmp.lastCompact) {
            continue;
        }

        // Stage 1: Exact normalized full name.
        if (dawson.full === rmp.full || dawson.fullCompact === rmp.fullCompact) {
            matches.push({ profile, tier: "exact", reason: "exact" });
            continue;
        }

        const surnameMatch = matchSurname(dawson, rmp);
        if (!surnameMatch) {
            continue;
        }

        const firstMatch = matchFirstName(dawson, rmp, allowUniqueInitial && surnameMatch === "exact");
        if (!firstMatch) {
            continue;
        }

        // Stage 2: Exact first + exact surname (differing only by middle name/initial).
        if (surnameMatch === "exact" && firstMatch === "exact") {
            matches.push({ profile, tier: "middle-stripped", reason: "middle-stripped" });
            continue;
        }

        // Stage 3: Strict anti-false-positive gates for fuzzy variants.
        // Never allow simultaneous fuzzy first name AND fuzzy surname.
        if (surnameMatch === "typo" && firstMatch !== "exact" && firstMatch !== "nickname") {
            continue;
        }
        if (surnameMatch === "hyphen-part" && firstMatch !== "exact" && firstMatch !== "nickname") {
            continue;
        }

        matches.push({
            profile,
            tier: "fuzzy",
            reason: `first:${firstMatch},last:${surnameMatch}`
        });
    }

    if (matches.length === 0) {
        return { profiles: [], matchType: "unmatched", reasons: [] };
    }

    // If we have exact/middle-stripped matches, exclude weaker "middle-as-first" or "typo" matches
    // that might belong to a different professor with the same last name.
    const hasStrongMatch = matches.some((entry) => entry.tier === "exact" || entry.tier === "middle-stripped");
    const filtered = hasStrongMatch
        ? matches.filter(
              (entry) =>
                  entry.tier !== "fuzzy" ||
                  (!entry.reason.includes("middle-as-first") && !entry.reason.includes("last:typo"))
          )
        : matches;

    const topTier = filtered.some((entry) => entry.tier === "exact")
        ? "exact"
        : filtered.some((entry) => entry.tier === "middle-stripped")
          ? "middle-stripped"
          : "fuzzy";

    return {
        profiles: filtered.map((entry) => entry.profile),
        matchType: topTier,
        reasons: filtered.map((entry) => entry.reason)
    };
}

/* --- Multi-Page Merging ------------------------------------------------------------- */

/**
 * Merges one or more matched RMP profiles into a single `MatchedRmpRecord`.
 * Selects the profile with the most ratings as the primary link target.
 *
 * @param {Array<{
 *   legacyId: number,
 *   firstName: string,
 *   lastName: string,
 *   avgRating: number,
 *   numRatings: number,
 *   avgDifficulty?: number,
 *   wouldTakeAgainPercent?: number,
 *   ratingsDistribution?: { r1: number, r2: number, r3: number, r4: number, r5: number }
 * }>} profiles - One or more matched RMP profiles for the same teacher.
 * @returns {{
 *   legacyId: number,
 *   rmpName: string,
 *   avgRating: number,
 *   numRatings: number,
 *   distribution: [number, number, number, number, number],
 *   avgDifficulty: number | null,
 *   wouldTakeAgainPercent: number | null,
 *   mergedCount?: number
 * }} Aggregated rating record ready for static JSON output.
 */
export function mergeRmpProfiles(profiles) {
    if (profiles.length === 0) {
        throw new RangeError("Cannot merge an empty list of RMP profiles.");
    }

    const sorted = [...profiles].sort((a, b) => {
        if (b.numRatings !== a.numRatings) return b.numRatings - a.numRatings;
        if (b.avgRating !== a.avgRating) return b.avgRating - a.avgRating;
        return a.legacyId - b.legacyId;
    });

    const primary = sorted[0];
    const rmpName = `${primary.firstName ?? ""} ${primary.lastName ?? ""}`.trim().replace(/\s+/g, " ");

    let totalRatings = 0;
    let weightedRatingSum = 0;
    let difficultyWeight = 0;
    let weightedDifficultySum = 0;
    let wtaWeight = 0;
    let weightedWtaSum = 0;

    /** @type {[number, number, number, number, number]} */
    const distribution = [0, 0, 0, 0, 0];

    for (const profile of sorted) {
        const count = Number(profile.numRatings) || 0;
        const avg = Number(profile.avgRating) || 0;

        if (count > 0) {
            totalRatings += count;
            weightedRatingSum += avg * count;

            if (typeof profile.avgDifficulty === "number" && profile.avgDifficulty > 0) {
                difficultyWeight += count;
                weightedDifficultySum += profile.avgDifficulty * count;
            }

            if (typeof profile.wouldTakeAgainPercent === "number" && profile.wouldTakeAgainPercent >= 0) {
                wtaWeight += count;
                weightedWtaSum += profile.wouldTakeAgainPercent * count;
            }
        }

        const dist = profile.ratingsDistribution;
        if (dist) {
            distribution[0] += Number(dist.r1) || 0;
            distribution[1] += Number(dist.r2) || 0;
            distribution[2] += Number(dist.r3) || 0;
            distribution[3] += Number(dist.r4) || 0;
            distribution[4] += Number(dist.r5) || 0;
        }
    }

    const avgRating = totalRatings > 0 ? Math.round((weightedRatingSum / totalRatings) * 10) / 10 : 0;
    const avgDifficulty =
        difficultyWeight > 0 ? Math.round((weightedDifficultySum / difficultyWeight) * 10) / 10 : null;
    const wouldTakeAgainPercent = wtaWeight > 0 ? Math.round(weightedWtaSum / wtaWeight) : null;

    /** @type {{
     *   legacyId: number,
     *   rmpName: string,
     *   avgRating: number,
     *   numRatings: number,
     *   distribution: [number, number, number, number, number],
     *   avgDifficulty: number | null,
     *   wouldTakeAgainPercent: number | null,
     *   mergedCount?: number
     * }} */
    const merged = {
        legacyId: Number(primary.legacyId),
        rmpName,
        avgRating,
        numRatings: totalRatings,
        distribution,
        avgDifficulty,
        wouldTakeAgainPercent
    };

    const ratedProfileCount = sorted.filter((profile) => (Number(profile.numRatings) || 0) > 0).length;
    if (ratedProfileCount > 1) {
        merged.mergedCount = ratedProfileCount;
    }

    return merged;
}
