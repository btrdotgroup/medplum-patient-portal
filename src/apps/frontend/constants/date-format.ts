export const DATE_FORMAT = {
  DAY: { day: "numeric", month: "long", year: "numeric" },
  SHORT_DAY: { day: "numeric", month: "short", year: "numeric" },
  MONTH_DAY: { day: "numeric", month: "short" },
  MONTH: { month: "long", year: "numeric" },
  YEAR: { year: "numeric" },
  TIME: { hour: "numeric", minute: "2-digit", timeZoneName: "longGeneric" },
  WEEKDAY: { weekday: "long", day: "numeric", month: "long" },
  CLOCK_TIME: { hour: "numeric", minute: "2-digit" },
  CLOCK_TIME_WITH_ZONE: {
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  },
  SPECIFIC_TIME: { hour: "numeric", minute: "2-digit", timeZoneName: "long" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

export const PERIOD_SEPARATOR = " - ";
