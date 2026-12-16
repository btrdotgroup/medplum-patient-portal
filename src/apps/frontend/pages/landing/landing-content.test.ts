import { describe, expect, it } from "vitest";

import { showDatesInTimeZone } from "../../test-time-zone";
import {
  EXAMPLE_DATA_DAY,
  formatExampleAccessEnd,
  formatExampleDay,
} from "./landing-content";

const ECZEMA_VISIT_DAY = "2026-10-20";

describe("formatExampleDay", () => {
  it.each([
    ["America/Chicago", "Jan 10, 2027", "Jan 1, 2027"],
    ["America/New_York", "Jan 10, 2027", "Jan 1, 2027"],
    ["Asia/Kolkata", "Jan 10, 2027", "Jan 1, 2027"],
    ["Pacific/Kiritimati", "Jan 11, 2027", "Jan 2, 2027"],
    ["Pacific/Pago_Pago", "Jan 9, 2027", "Dec 31, 2026"],
  ])(
    "moves the example data's days to the day a visitor in %s is on",
    (timeZone, dataDay, eczemaVisitDay) => {
      showDatesInTimeZone(timeZone);
      const today = new Date("2027-01-10T10:30:00Z");

      expect(formatExampleDay(EXAMPLE_DATA_DAY, today)).toBe(dataDay);
      expect(formatExampleDay(ECZEMA_VISIT_DAY, today)).toBe(eczemaVisitDay);
    },
  );
});

describe("formatExampleAccessEnd", () => {
  it.each([
    ["2026-10-29", "Apr 17, 2037"],
    ["2027-01-10", "Jun 29, 2037"],
    ["2028-01-10", "Jun 28, 2038"],
    ["2027-09-12", "Feb 28, 2038"],
    ["2027-09-13", "Mar 1, 2038"],
  ])(
    "ends a child's access on %s at the eighteenth birthday the example data gives them once moved, as loading it does",
    (day, accessEnd) => {
      showDatesInTimeZone("America/Chicago");
      const [year, month, dayOfMonth] = day.split("-").map(Number);

      expect(
        formatExampleAccessEnd(new Date(year, month - 1, dayOfMonth, 9)),
      ).toBe(accessEnd);
    },
  );
});
