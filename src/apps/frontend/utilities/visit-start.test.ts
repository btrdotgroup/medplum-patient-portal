import { describe, expect, it } from "vitest";

import { showDatesInTimeZone } from "../test-time-zone";
import { formatVisitStart } from "./visit-start";

const VISIT_START = new Date("2026-12-25T16:30:00.000Z");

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

      expect(formatVisitStart(VISIT_START)).toBe(wording);
    },
  );
});
