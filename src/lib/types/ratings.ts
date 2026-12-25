/* --- RateMyProfessors Rating Types -------------------------------------------------- */

/**
 * Count of ratings per star bucket ordered `[1★, 2★, 3★, 4★, 5★]`.
 */
export type RatingDistribution = [number, number, number, number, number];

/**
 * Aggregated RateMyProfessors record stored in `data/ratings/rmp.json`.
 * When multiple RMP profiles match one teacher, ratings and distributions are combined
 * and `legacyId`/`rmpName` point to the page with the highest `numRatings`.
 */
export interface MatchedRmpRecord {
    legacyId: number;
    rmpName: string;
    avgRating: number;
    numRatings: number;
    distribution: RatingDistribution;
    avgDifficulty: number | null;
    wouldTakeAgainPercent: number | null;
    mergedCount?: number;
}

/**
 * Static RateMyProfessors snapshot bundled from `data/ratings/rmp.json`.
 */
export interface RmpRatingsDataset {
    schoolId: number;
    updatedAt: string;
    teachers: Record<string, MatchedRmpRecord>;
}

/**
 * Resolved per-teacher rating entry attached to a `Section` for UI rendering.
 * `rating === null` indicates an unmatched non-TBA teacher.
 */
export interface TeacherRatingEntry {
    teacherName: string;
    rating: MatchedRmpRecord | null;
}
