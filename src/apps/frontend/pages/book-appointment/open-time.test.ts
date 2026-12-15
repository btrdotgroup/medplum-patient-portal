import type { Appointment } from "@medplum/fhirtypes";
import { describe, expect, it } from "vitest";

import { APPOINTMENT_STATUS, RESOURCE_TYPE } from "../../constants/fhir";
import { showDatesInTimeZone } from "../../test-time-zone";
import { formatOpenTime, groupOpenTimes, nameTimeZone } from "./open-time";

const proposeAt = (start: string | undefined): Appointment => ({
  resourceType: RESOURCE_TYPE.APPOINTMENT,
  status: APPOINTMENT_STATUS.PROPOSED,
  start,
  participant: [],
});

const OPEN_TIMES = [
  "2026-12-15T15:00:00.000Z",
  "2026-12-14T23:00:00.000Z",
  "2026-12-14T15:00:00.000Z",
];

const listDays = (appointments: Appointment[]) =>
  groupOpenTimes(appointments).map(({ day, times }) => ({
    day,
    times: times.map(({ label }) => label),
  }));

describe("groupOpenTimes", () => {
  it.each([
    [
      "America/Chicago",
      "Central Time",
      [
        { day: "Monday, December 14", times: ["9:00 AM", "5:00 PM"] },
        { day: "Tuesday, December 15", times: ["9:00 AM"] },
      ],
    ],
    [
      "America/Los_Angeles",
      "Pacific Time",
      [
        { day: "Monday, December 14", times: ["7:00 AM", "3:00 PM"] },
        { day: "Tuesday, December 15", times: ["7:00 AM"] },
      ],
    ],
    [
      "America/New_York",
      "Eastern Time",
      [
        { day: "Monday, December 14", times: ["10:00 AM", "6:00 PM"] },
        { day: "Tuesday, December 15", times: ["10:00 AM"] },
      ],
    ],
    [
      "Europe/London",
      "United Kingdom Time",
      [
        { day: "Monday, December 14", times: ["3:00 PM", "11:00 PM"] },
        { day: "Tuesday, December 15", times: ["3:00 PM"] },
      ],
    ],
    [
      "Asia/Kolkata",
      "India Standard Time",
      [
        { day: "Monday, December 14", times: ["8:30 PM"] },
        { day: "Tuesday, December 15", times: ["4:30 AM", "8:30 PM"] },
      ],
    ],
  ])(
    "groups open times by the patient's own day and names the time zone, in %s",
    (timeZone, zoneName, days) => {
      showDatesInTimeZone(timeZone);

      expect(listDays(OPEN_TIMES.map(proposeAt))).toEqual(days);
      expect(nameTimeZone(OPEN_TIMES[0])).toBe(zoneName);
    },
  );

  it("lists a time once when Medplum offers it twice, and leaves out an open time with no start", () => {
    showDatesInTimeZone("America/Chicago");

    expect(
      listDays([
        proposeAt(OPEN_TIMES[2]),
        proposeAt(OPEN_TIMES[2]),
        proposeAt(undefined),
      ]),
    ).toEqual([{ day: "Monday, December 14", times: ["9:00 AM"] }]);
  });

  it("names one time zone for times on either side of a daylight saving change, and shows each at its own clock time", () => {
    showDatesInTimeZone("America/Chicago");
    const beforeTheChange = "2027-03-13T15:00:00.000Z";
    const afterTheChange = "2027-03-15T14:00:00.000Z";

    expect(
      listDays([proposeAt(beforeTheChange), proposeAt(afterTheChange)]),
    ).toEqual([
      { day: "Saturday, March 13", times: ["9:00 AM"] },
      { day: "Monday, March 15", times: ["9:00 AM"] },
    ]);
    expect(nameTimeZone(beforeTheChange)).toBe("Central Time");
    expect(nameTimeZone(afterTheChange)).toBe("Central Time");
  });

  it.each([
    [
      "America/Chicago",
      "2027-11-07T06:30:00.000Z",
      "2027-11-07T07:30:00.000Z",
      "2027-11-07T15:00:00.000Z",
      ["1:30 AM CDT", "1:30 AM CST", "9:00 AM"],
    ],
    [
      "Australia/Lord_Howe",
      "2027-04-03T14:45:00.000Z",
      "2027-04-03T15:15:00.000Z",
      "2027-04-03T22:00:00.000Z",
      ["1:45 AM GMT+11", "1:45 AM GMT+10:30", "8:30 AM"],
    ],
  ])(
    "names the specific zone of a clock time that happens twice when the clocks go back in %s, and only there",
    (timeZone, earlierTime, laterTime, ordinaryTime, labels) => {
      showDatesInTimeZone(timeZone);
      const days = groupOpenTimes([
        proposeAt(ordinaryTime),
        proposeAt(laterTime),
        proposeAt(earlierTime),
      ]);

      expect(days).toHaveLength(1);
      expect(days[0].times.map(({ label }) => label)).toEqual(labels);
      expect(nameTimeZone(earlierTime)).toBe(nameTimeZone(laterTime));
    },
  );

  it("names the specific zone on the review only for a clock time that happens twice", () => {
    showDatesInTimeZone("America/Chicago");

    expect(formatOpenTime("2027-11-07T06:30:00.000Z")).toBe(
      "November 7, 2027 · 1:30 AM Central Daylight Time",
    );
    expect(formatOpenTime("2027-11-07T07:30:00.000Z")).toBe(
      "November 7, 2027 · 1:30 AM Central Standard Time",
    );
    expect(formatOpenTime("2027-11-07T15:00:00.000Z")).toBe(
      "November 7, 2027 · 9:00 AM Central Time",
    );
  });

  it("lists nothing when no time is open", () => {
    expect(groupOpenTimes([])).toEqual([]);
  });
});
