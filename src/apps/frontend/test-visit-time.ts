import { MINUTE_IN_MILLISECONDS } from "./test-medplum";

interface VisitTime {
  description: string;
  end: string;
  nextVisitText: string;
  nextVisitTextAsItEnds?: string;
  scheduledText: string;
  start: string;
  timeZone: string;
}

interface VisitMoment {
  description: string;
  hasEnded: boolean;
  isAsItEnds: boolean;
  readInstant: (visitTime: VisitTime) => string;
}

const moveInstant = (instant: string, offsetInMilliseconds: number) =>
  new Date(Date.parse(instant) + offsetInMilliseconds).toISOString();

const VISIT_TIMES: VisitTime[] = [
  {
    description: "across midnight",
    end: "2026-12-21T06:20:00.000Z",
    nextVisitText: "Dec 20 · 11:50 PM",
    scheduledText: "December 20, 2026 · 11:50 PM Central Time",
    start: "2026-12-21T05:50:00.000Z",
    timeZone: "America/Chicago",
  },
  {
    description: "as the clocks go back an hour",
    end: "2026-11-01T07:10:00.000Z",
    nextVisitText: "Nov 1 · 1:40 AM",
    scheduledText: "November 1, 2026 · 1:40 AM Central Time",
    start: "2026-11-01T06:40:00.000Z",
    timeZone: "America/Chicago",
  },
  {
    description: "as the clocks go forward an hour",
    end: "2026-03-08T07:20:00.000Z",
    nextVisitText: "Mar 8 · 1:50 AM",
    scheduledText: "March 8, 2026 · 1:50 AM Eastern Time",
    start: "2026-03-08T06:50:00.000Z",
    timeZone: "America/New_York",
  },
  {
    description: "across midnight",
    end: "2026-12-20T18:45:00.000Z",
    nextVisitText: "Dec 20 · 11:45 PM",
    scheduledText: "December 20, 2026 · 11:45 PM India Standard Time",
    start: "2026-12-20T18:15:00.000Z",
    timeZone: "Asia/Kolkata",
  },
  {
    description: "across midnight into the new year",
    end: "2026-12-31T10:20:00.000Z",
    nextVisitText: "Dec 31 · 11:50 PM",
    nextVisitTextAsItEnds: "Dec 31, 2026 · 11:50 PM",
    scheduledText: "December 31, 2026 · 11:50 PM Line Islands Time",
    start: "2026-12-31T09:50:00.000Z",
    timeZone: "Pacific/Kiritimati",
  },
  {
    description: "across midnight",
    end: "2026-12-21T11:20:00.000Z",
    nextVisitText: "Dec 20 · 11:50 PM",
    scheduledText: "December 20, 2026 · 11:50 PM American Samoa Standard Time",
    start: "2026-12-21T10:50:00.000Z",
    timeZone: "Pacific/Pago_Pago",
  },
];

const VISIT_MOMENTS: VisitMoment[] = [
  {
    description: "a minute before it starts",
    hasEnded: false,
    isAsItEnds: false,
    readInstant: ({ start }) => moveInstant(start, -MINUTE_IN_MILLISECONDS),
  },
  {
    description: "a millisecond after it starts",
    hasEnded: false,
    isAsItEnds: false,
    readInstant: ({ start }) => moveInstant(start, 1),
  },
  {
    description: "a millisecond before it ends",
    hasEnded: false,
    isAsItEnds: true,
    readInstant: ({ end }) => moveInstant(end, -1),
  },
  {
    description: "the moment it ends",
    hasEnded: false,
    isAsItEnds: true,
    readInstant: ({ end }) => end,
  },
  {
    description: "a millisecond after it ends",
    hasEnded: true,
    isAsItEnds: true,
    readInstant: ({ end }) => moveInstant(end, 1),
  },
];

export const VISIT_TIME_CASES = VISIT_TIMES.flatMap((visitTime) =>
  VISIT_MOMENTS.map(({ description, hasEnded, isAsItEnds, readInstant }) => ({
    hasEnded,
    moment: description,
    nextVisitText:
      (isAsItEnds && visitTime.nextVisitTextAsItEnds) ||
      visitTime.nextVisitText,
    now: readInstant(visitTime),
    visitTime,
  })),
);
