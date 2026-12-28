import { describe, expect, it } from "vitest";

import { showDatesInTimeZone } from "../test-time-zone";
import { formatVisitStart } from "./visit-start";

const VISIT_START = new Date("2026-12-25T16:30:00.000Z");
const TODAY = new Date("2026-12-11T15:00:00.000Z");

describe("formatVisitStart", () => {
  it.each([
    ["America/Chicago", "Dec 25 · 10:30 AM"],
    ["America/New_York", "Dec 25 · 11:30 AM"],
    ["Asia/Kolkata", "Dec 25 · 10:00 PM"],
    ["Pacific/Kiritimati", "Dec 26 · 6:30 AM"],
    ["Pacific/Pago_Pago", "Dec 25 · 5:30 AM"],
  ])(
    "words a visit's day and time for a patient in %s, in their own time",
    (timeZone, wording) => {
      showDatesInTimeZone(timeZone);

      expect(formatVisitStart(VISIT_START, TODAY)).toBe(wording);
    },
  );

  it.each([
    {
      now: "2026-03-02T16:00:00.000Z",
      start: "2027-03-05T15:00:00.000Z",
      timeZone: "America/Chicago",
      wording: "Mar 5, 2027 · 9:00 AM",
    },
    {
      now: "2027-01-01T03:00:00.000Z",
      start: "2027-01-01T05:30:00.000Z",
      timeZone: "America/Chicago",
      wording: "Dec 31 · 11:30 PM",
    },
    {
      now: "2027-01-01T03:00:00.000Z",
      start: "2027-01-01T06:30:00.000Z",
      timeZone: "America/Chicago",
      wording: "Jan 1, 2027 · 12:30 AM",
    },
    {
      now: "2026-12-31T18:00:00.000Z",
      start: "2026-12-31T19:00:00.000Z",
      timeZone: "Asia/Kolkata",
      wording: "Jan 1, 2027 · 12:30 AM",
    },
    {
      now: "2026-12-31T12:00:00.000Z",
      start: "2027-01-02T01:00:00.000Z",
      timeZone: "Pacific/Auckland",
      wording: "Jan 2 · 2:00 PM",
    },
    {
      now: "2026-12-31T12:00:00.000Z",
      start: "2027-01-02T01:00:00.000Z",
      timeZone: "Pacific/Kiritimati",
      wording: "Jan 2 · 3:00 PM",
    },
    {
      now: "2027-01-01T10:00:00.000Z",
      start: "2027-01-02T01:00:00.000Z",
      timeZone: "Pacific/Pago_Pago",
      wording: "Jan 1, 2027 · 2:00 PM",
    },
    {
      now: "2027-01-01T06:10:00.000Z",
      start: "2027-01-01T05:50:00.000Z",
      timeZone: "America/Chicago",
      wording: "Dec 31, 2026 · 11:50 PM",
    },
  ])(
    "words a visit at $start as $wording for a patient in $timeZone at $now, with its year only when their calendar is in another",
    ({ now, start, timeZone, wording }) => {
      showDatesInTimeZone(timeZone);

      expect(formatVisitStart(new Date(start), new Date(now))).toBe(wording);
    },
  );
});
