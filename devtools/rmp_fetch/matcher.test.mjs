import assert from "node:assert/strict";
import test from "node:test";
import {
    buildInitialSurnameIndex,
    extractIndividualTeachers,
    matchTeacherToRmpProfiles,
    mergeRmpProfiles
} from "./matcher.mjs";

const SAMPLE_PROFILES = [
    {
        legacyId: 1918981,
        firstName: "Andre",
        lastName: "Gear",
        avgRating: 4.6,
        numRatings: 38,
        avgDifficulty: 2.8,
        wouldTakeAgainPercent: 89,
        ratingsDistribution: { r1: 1, r2: 1, r3: 3, r4: 9, r5: 24 }
    },
    {
        legacyId: 2918981,
        firstName: "André",
        lastName: "Gear",
        avgRating: 5.0,
        numRatings: 2,
        avgDifficulty: 2.0,
        wouldTakeAgainPercent: 100,
        ratingsDistribution: { r1: 0, r2: 0, r3: 0, r4: 0, r5: 2 }
    },
    {
        legacyId: 10001,
        firstName: "Chris",
        lastName: "Whittaker",
        avgRating: 4.4,
        numRatings: 15,
        avgDifficulty: 3.1,
        wouldTakeAgainPercent: 80,
        ratingsDistribution: { r1: 0, r2: 1, r3: 2, r4: 4, r5: 8 }
    },
    {
        legacyId: 10002,
        firstName: "Jane",
        lastName: "Smith",
        avgRating: 3.5,
        numRatings: 10,
        avgDifficulty: 3.0,
        wouldTakeAgainPercent: 60,
        ratingsDistribution: { r1: 1, r2: 1, r3: 3, r4: 2, r5: 3 }
    },
    {
        legacyId: 10003,
        firstName: "Rosario",
        lastName: "Lo Raso",
        avgRating: 4.2,
        numRatings: 12,
        avgDifficulty: 2.5,
        wouldTakeAgainPercent: 83,
        ratingsDistribution: { r1: 0, r2: 1, r3: 1, r4: 5, r5: 5 }
    },
    {
        legacyId: 10004,
        firstName: "Daniel",
        lastName: "Ruiz",
        avgRating: 4.8,
        numRatings: 20,
        avgDifficulty: 2.2,
        wouldTakeAgainPercent: 95,
        ratingsDistribution: { r1: 0, r2: 0, r3: 1, r4: 2, r5: 17 }
    },
    {
        legacyId: 10005,
        firstName: "Raymond",
        lastName: "Fong",
        avgRating: 3.9,
        numRatings: 7,
        avgDifficulty: 3.4,
        wouldTakeAgainPercent: -1,
        ratingsDistribution: { r1: 1, r2: 0, r3: 1, r4: 2, r5: 3 }
    }
];

test("extractIndividualTeachers splits commas and omits TBA entries", () => {
    assert.deepEqual(extractIndividualTeachers("TBA-221-A, Caroline Harvey"), ["Caroline Harvey"]);
    assert.deepEqual(extractIndividualTeachers("TBA-381-A"), []);
    assert.deepEqual(extractIndividualTeachers("Chris Whittaker, Carmen Leung, Chris Whittaker"), [
        "Chris Whittaker",
        "Carmen Leung"
    ]);
});

test("matches accented middle-name teacher and collects duplicate RMP pages", () => {
    const result = matchTeacherToRmpProfiles("André Armand Gear", SAMPLE_PROFILES);
    assert.equal(result.matchType, "middle-stripped");
    assert.deepEqual(
        result.profiles.map((p) => p.legacyId).sort((a, b) => a - b),
        [1918981, 2918981]
    );
});

test("merges duplicate RMP pages with weighted average and primary link by highest count", () => {
    const result = matchTeacherToRmpProfiles("André Armand Gear", SAMPLE_PROFILES);
    const merged = mergeRmpProfiles(result.profiles);

    assert.equal(merged.legacyId, 1918981);
    assert.equal(merged.rmpName, "Andre Gear");
    assert.equal(merged.numRatings, 40);
    assert.equal(merged.avgRating, 4.6); // (4.6*38 + 5.0*2) / 40 = 4.62 -> 4.6
    assert.deepEqual(merged.distribution, [1, 1, 3, 9, 26]);
    assert.equal(merged.avgDifficulty, 2.8); // (2.8*38 + 2.0*2) / 40 = 2.76 -> 2.8
    assert.equal(merged.wouldTakeAgainPercent, 90); // (89*38 + 100*2) / 40 = 89.55 -> 90
    assert.equal(merged.mergedCount, 2);
});

test("matches nickname, compound surname, hyphenated surname, and prefix variants", () => {
    const nick = matchTeacherToRmpProfiles("Christopher Whittaker", SAMPLE_PROFILES);
    assert.equal(nick.matchType, "fuzzy");
    assert.equal(nick.profiles[0]?.legacyId, 10001);

    const compound = matchTeacherToRmpProfiles("Rosario Lo Raso", SAMPLE_PROFILES);
    assert.equal(compound.matchType, "exact");
    assert.equal(compound.profiles[0]?.legacyId, 10003);

    const hyphen = matchTeacherToRmpProfiles("Daniel Ruiz-Serna", SAMPLE_PROFILES);
    assert.equal(hyphen.matchType, "fuzzy");
    assert.equal(hyphen.profiles[0]?.legacyId, 10004);

    const prefix = matchTeacherToRmpProfiles("Raymon Fong", SAMPLE_PROFILES);
    assert.equal(prefix.matchType, "fuzzy");
    assert.equal(prefix.profiles[0]?.legacyId, 10005);

    const mergedFong = mergeRmpProfiles(prefix.profiles);
    assert.equal(mergedFong.wouldTakeAgainPercent, null);
});

test("rejects false positives with same surname and different first name", () => {
    const result = matchTeacherToRmpProfiles("John Smith", SAMPLE_PROFILES);
    assert.equal(result.matchType, "unmatched");
    assert.equal(result.profiles.length, 0);
});

test("respects overrides pin, block, and exclude", () => {
    const blocked = matchTeacherToRmpProfiles("André Armand Gear", SAMPLE_PROFILES, {
        overrides: { block: { "André Armand Gear": [2918981] } }
    });
    assert.deepEqual(
        blocked.profiles.map((p) => p.legacyId),
        [1918981]
    );

    const excluded = matchTeacherToRmpProfiles("André Armand Gear", SAMPLE_PROFILES, {
        overrides: { exclude: ["André Armand Gear"] }
    });
    assert.equal(excluded.matchType, "unmatched");

    const pinned = matchTeacherToRmpProfiles("Custom Alias", SAMPLE_PROFILES, {
        overrides: { pin: { "Custom Alias": [10001] } }
    });
    assert.equal(pinned.matchType, "pinned");
    assert.deepEqual(
        pinned.profiles.map((p) => p.legacyId),
        [10001]
    );
});

test("guards single-initial match when ambiguous across Dawson teachers", () => {
    const initialRmp = [
        {
            legacyId: 55555,
            firstName: "A.",
            lastName: "Gear",
            avgRating: 4.0,
            numRatings: 5,
            avgDifficulty: 3.0,
            wouldTakeAgainPercent: 75,
            ratingsDistribution: { r1: 0, r2: 0, r3: 1, r4: 2, r5: 2 }
        }
    ];

    const uniqueIndex = buildInitialSurnameIndex(["André Armand Gear"]);
    const uniqueMatch = matchTeacherToRmpProfiles("André Armand Gear", initialRmp, {
        initialSurnameCounts: uniqueIndex
    });
    assert.equal(uniqueMatch.profiles.length, 1);

    const ambiguousIndex = buildInitialSurnameIndex(["André Armand Gear", "Alice Gear"]);
    const ambiguousMatch = matchTeacherToRmpProfiles("André Armand Gear", initialRmp, {
        initialSurnameCounts: ambiguousIndex
    });
    assert.equal(ambiguousMatch.profiles.length, 0);
});
