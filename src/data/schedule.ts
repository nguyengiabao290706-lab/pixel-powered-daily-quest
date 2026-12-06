// The study plan. Edit this file to change the schedule.
// Times are "HH:MM-HH:MM". Classes repeat every week between CLASS_WEEKS.from and .to.
// Each block gets its id from its date, start time and type, so keep those stable
// for blocks you have already ticked.

export const SUBJECTS = [
  { code: "PLUE410", name: "Law" },
  { code: "KDOE408", name: "International Business Operations" },
  { code: "KDOE402", name: "Risk Management" },
  { code: "KDOE305", name: "Business Ethics" },
] as const;
export type SubjectCode = (typeof SUBJECTS)[number]["code"];

export type Kind = "class" | "study" | "project" | "rest" | "exam";
export interface PlanBlock {
  time: string;
  type: Kind;
  title: string;
  subject?: SubjectCode;
}

const study = (time: string, subject: SubjectCode, title: string): PlanBlock => ({ time, type: "study", subject, title });
const project = (time: string, optional = false): PlanBlock => ({
  time,
  type: "project",
  title: `Personal project (topic TBD)${optional ? " (optional)" : ""}`,
});
const exam = (time: string, subject: SubjectCode): PlanBlock => ({ time, type: "exam", subject, title: `EXAM ${subject}` });
const rest = (time: string, title: string): PlanBlock => ({ time, type: "rest", title });
const cls = (time: string, subject: SubjectCode): PlanBlock => ({ time, type: "class", subject, title: `${subject} class` });

/** Weekly classes, by weekday (1 = Monday). Display-only. */
export const CLASS_WEEKS = { from: "2026-12-07", to: "2026-12-18" };
export const WEEKLY_CLASSES: Record<number, PlanBlock[]> = {
  1: [cls("12:15-14:45", "KDOE402")],
  2: [cls("12:15-14:45", "KDOE408")],
  3: [cls("06:45-09:00", "PLUE410"), cls("12:15-14:45", "KDOE305"), cls("14:50-17:15", "KDOE402")],
  4: [cls("14:50-17:15", "KDOE408")],
  5: [cls("09:20-11:45", "PLUE410"), cls("14:50-17:15", "KDOE305")],
};

/** Optional label shown under the date. */
export const DAY_NOTES: Record<string, string> = {
  "2026-12-06": "First day",
  "2026-12-13": "Buffer day",
  "2026-12-24": "Law day",
  "2026-12-27": "Buffer day",
  "2026-12-31": "Free day",
};

export const PLAN: Record<string, PlanBlock[]> = {
  "2026-12-06": [
    study("09:00-10:00", "PLUE410", "Law: sources of law for contracts"),
    study("10:10-11:10", "PLUE410", "Law: formation of contracts (part 1)"),
    study("11:20-11:50", "KDOE408", "KDOE408: Lec 1-2 theories"),
    project("15:00-17:30"),
  ],
  "2026-12-07": [
    study("08:30-09:30", "PLUE410", "Law: formation of contracts (part 2)"),
    study("09:40-10:40", "KDOE402", "KDOE402: Ch.1 risk overview (part 1)"),
    project("15:30-17:30"),
  ],
  "2026-12-08": [
    study("08:30-09:30", "PLUE410", "Law: validity, performance, liability"),
    study("09:40-10:40", "KDOE408", "KDOE408: Export"),
    project("15:45-17:45"),
  ],
  "2026-12-09": [study("09:30-10:30", "PLUE410", "Law: remedies for breach (+ review notes)"), project("19:00-20:00")],
  "2026-12-10": [
    study("08:30-09:30", "PLUE410", "Law: drafting and reviewing sale contracts"),
    study("09:40-10:40", "KDOE402", "KDOE402: Ch.1 risk overview (part 2)"),
    project("19:00-21:00"),
  ],
  "2026-12-11": [
    study("07:00-08:00", "PLUE410", "Law: Chapter 3 enterprise types"),
    study("12:45-13:15", "KDOE305", "KDOE305: Intro + Lec 1-2"),
    project("18:30-20:00"),
  ],
  "2026-12-12": [
    study("08:30-09:30", "PLUE410", "Law: law tables and summary"),
    study("09:45-10:45", "KDOE408", "KDOE408: Licensing"),
    study("11:00-11:30", "KDOE402", "KDOE402: insurance overview"),
    project("14:00-16:30"),
  ],
  "2026-12-13": [
    study("09:00-10:00", "KDOE402", "KDOE402: Ch.2 market risk"),
    study("10:00-10:30", "KDOE305", "KDOE305: Lec 3"),
    project("15:00-16:30", true),
  ],
  "2026-12-14": [
    study("08:30-09:30", "KDOE408", "KDOE408: Franchising + Outsourcing"),
    study("09:40-10:40", "PLUE410", "Law: review L1-L2"),
    project("15:30-17:30"),
  ],
  "2026-12-15": [
    study("08:30-09:30", "KDOE402", "KDOE402: Ch.3 operational risk"),
    study("09:40-10:40", "PLUE410", "Law: review L3-L4"),
    project("15:45-17:45"),
  ],
  "2026-12-16": [study("09:30-10:30", "PLUE410", "Law: practice reviewing a contract"), project("19:00-20:00")],
  "2026-12-17": [
    study("08:30-09:30", "PLUE410", "Law: review Chapter 3 and tables"),
    study("09:40-10:40", "KDOE305", "KDOE305: Lec 4-5"),
    project("19:00-21:00"),
  ],
  "2026-12-18": [
    study("07:00-08:00", "KDOE305", "KDOE305: Lec 6-7"),
    study("12:45-13:15", "KDOE402", "KDOE402: flashcards Ch.1"),
    project("18:30-20:00"),
  ],
  "2026-12-19": [
    study("08:30-10:00", "PLUE410", "Law: practice questions and cases"),
    study("10:15-10:45", "KDOE408", "KDOE408: flashcards, whole course"),
    study("10:50-11:20", "KDOE402", "KDOE402: flashcards Ch.1-2"),
    study("11:30-12:00", "KDOE305", "KDOE305: Lec 8 + Final page"),
    project("14:00-17:00"),
  ],
  "2026-12-20": [
    study("09:00-10:00", "PLUE410", "Law: quick review of articles and tables"),
    study("10:10-11:10", "KDOE408", "KDOE408: recall"),
    study("11:20-11:50", "KDOE305", "KDOE305: review Lec 1-4"),
    project("15:00-17:30"),
  ],
  "2026-12-21": [
    study("08:30-10:00", "KDOE408", "KDOE408: key points"),
    study("10:15-11:15", "KDOE402", "KDOE402: key points"),
    study("11:30-12:00", "PLUE410", "Law: skim"),
    project("15:00-16:00"),
  ],
  "2026-12-22": [
    study("08:30-10:00", "KDOE408", "KDOE408: quick recall"),
    exam("13:30-15:00", "KDOE408"),
    study("18:30-19:30", "KDOE402", "KDOE402: review"),
    study("19:40-20:40", "KDOE402", "KDOE402: review"),
  ],
  "2026-12-23": [
    study("08:30-09:30", "KDOE402", "KDOE402: review"),
    study("09:40-10:40", "KDOE402", "KDOE402: review"),
    study("10:50-11:30", "KDOE402", "KDOE402: mini quiz"),
    exam("15:30-17:00", "KDOE402"),
    study("19:30-20:30", "PLUE410", "Law: skim topic list"),
  ],
  "2026-12-24": [
    study("08:30-09:45", "PLUE410", "Law: review"),
    study("10:00-11:15", "PLUE410", "Law: review"),
    study("14:00-15:00", "PLUE410", "Law: practice test"),
    study("15:15-15:45", "PLUE410", "Law: recap of mistakes"),
  ],
  "2026-12-25": [
    study("07:00-08:00", "PLUE410", "Law: skim"),
    exam("09:30-11:00", "PLUE410"),
    rest("13:00-17:00", "Afternoon rest"),
    study("19:30-20:30", "KDOE305", "KDOE305: Lec 1-4"),
  ],
  "2026-12-26": [
    study("08:30-09:30", "KDOE305", "KDOE305: recall by lecture"),
    study("09:45-10:45", "KDOE305", "KDOE305: recall by lecture"),
    study("11:00-11:30", "KDOE305", "KDOE305: recall by lecture"),
    project("14:00-16:30"),
  ],
  "2026-12-27": [study("09:00-10:30", "KDOE305", "KDOE305: catch-up"), project("15:00-16:30", true)],
  "2026-12-28": [
    study("08:30-09:30", "KDOE305", "KDOE305: flashcards and write-your-own answers"),
    study("09:40-10:40", "KDOE305", "KDOE305: flashcards and write-your-own answers"),
    study("10:50-11:20", "KDOE305", "KDOE305: flashcards and write-your-own answers"),
    project("15:00-17:30"),
  ],
  "2026-12-29": [
    study("08:30-09:30", "KDOE305", "KDOE305: key points + Final page"),
    study("09:40-10:40", "KDOE305", "KDOE305: key points + Final page"),
  ],
  "2026-12-30": [
    study("08:30-09:30", "KDOE305", "KDOE305: light skim"),
    exam("13:30-15:00", "KDOE305"),
    rest("15:30-22:00", "Rest for the rest of the day"),
  ],
  "2026-12-31": [project("14:00-16:00", true)],
};
