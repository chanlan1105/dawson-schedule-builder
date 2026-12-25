import type { TeacherRatingEntry } from "./ratings";

/* --- Semester Manifest -------------------------------------------------------------- */

/**
 * Configuration for the optional startup developer announcement modal.
 */
export interface AnnouncementConfig {
    enabled: boolean;
    id: string;
    title: string;
    paragraphs: string[];
}

/**
 * Metadata describing the active semester and optional announcement.
 */
export interface SemesterManifest {
    activeSemester: string;
    previousSemester: string;
    updatedAt: string;
    announcement: AnnouncementConfig;
}

/* --- Timetable Dataset -------------------------------------------------------------- */

/**
 * Single-letter day code used in regular course timeslots.
 * `S` = Saturday, `U` = Sunday; `null` indicates online/unscheduled.
 */
export type DayCode = "M" | "T" | "W" | "R" | "F" | "S" | "U";

/**
 * Regular weekly timeslot tuple: `[day, startHHMM, endHHMM]`.
 */
export type RegularTimeslot = [DayCode | null, string, string];

/**
 * Intensive course timeslot tuple: `[dateLabel, timeRangeLabel, locationLabel]`.
 */
export type IntensiveTimeslot = [string, string, string];

/**
 * Timeslot tuple whose interpretation depends on `Section.intensive`.
 */
export type Timeslot = RegularTimeslot | IntensiveTimeslot;

/**
 * Single section entry belonging to a course in the timetable dataset.
 */
export interface Section {
    ID: string;
    teacher: string;
    teacherRatings?: TeacherRatingEntry[];
    title?: string;
    note?: string;
    intensive?: boolean;
    schedule: Timeslot[];
}

/**
 * Course entry containing its display name and available sections.
 */
export interface CourseRecord {
    courseName: string;
    sections: Section[];
}

/**
 * Full timetable dataset keyed by `courseCode` (e.g. `"101-SN1-RE"`, `"ENR-SCI-XX"`).
 */
export type RawCourseMap = Record<string, CourseRecord>;

/**
 * Lightweight course index mapping `courseCode` to `courseName`.
 */
export type CourseIndex = Record<string, string>;
