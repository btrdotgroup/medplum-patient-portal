import type { Appointment } from "@medplum/fhirtypes";
import type { Value } from "baseui/select";

import constant from "../../constants";
import { DATE_FORMAT } from "../../constants/date-format";
import type { OpenTime } from "../../types";
import {
  formatRecordDate,
  formatRecordDateTime,
  joinDetails,
} from "../../utilities";

export interface OpenTimeChoice {
  appointment: OpenTime;
  identifier: string;
  label: string;
}

export interface OpenTimeDay {
  day: string;
  times: OpenTimeChoice[];
}

const TIME_ZONE_NAME_PART = "timeZoneName";

const MINUTE_IN_MILLISECONDS = 60 * 1000;

const VISIT_LENGTH_FORMAT = new Intl.NumberFormat(constant.LOCALE, {
  style: "unit",
  unit: "minute",
  unitDisplay: "long",
});

const CLOCK_CHANGE_SHIFTS_IN_MINUTES = [-60, -30, 30, 60];

const formatWith = (start: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(constant.LOCALE, options).format(new Date(start));

const readDayAndClockTime = (instant: number): string =>
  [DATE_FORMAT.WEEKDAY, DATE_FORMAT.CLOCK_TIME]
    .map((format) =>
      new Intl.DateTimeFormat(constant.LOCALE, format).format(instant),
    )
    .join(" ");

const isRepeatedClockTime = (start: string): boolean => {
  const instant = Date.parse(start);
  const dayAndClockTime = readDayAndClockTime(instant);
  return CLOCK_CHANGE_SHIFTS_IN_MINUTES.some(
    (shift) =>
      readDayAndClockTime(instant + shift * MINUTE_IN_MILLISECONDS) ===
      dayAndClockTime,
  );
};

const labelOpenTime = (start: string): string =>
  formatWith(
    start,
    isRepeatedClockTime(start)
      ? DATE_FORMAT.CLOCK_TIME_WITH_ZONE
      : DATE_FORMAT.CLOCK_TIME,
  );

export const formatOpenTime = (start: string | undefined): string =>
  start && isRepeatedClockTime(start)
    ? joinDetails(
        formatRecordDate(start),
        formatWith(start, DATE_FORMAT.SPECIFIC_TIME),
      )
    : formatRecordDateTime(start);

export const nameTimeZone = (start: string): string =>
  new Intl.DateTimeFormat(constant.LOCALE, DATE_FORMAT.TIME)
    .formatToParts(new Date(start))
    .find(({ type }) => type === TIME_ZONE_NAME_PART)?.value ?? "";

export const describeVisitLength = ({ end, start }: Appointment): string => {
  const lengthInMilliseconds = Date.parse(end ?? "") - Date.parse(start ?? "");
  return lengthInMilliseconds > 0
    ? VISIT_LENGTH_FORMAT.format(lengthInMilliseconds / MINUTE_IN_MILLISECONDS)
    : "";
};

export const groupOpenTimes = (appointments: Appointment[]): OpenTimeDay[] => {
  const timesByDay = new Map<string, OpenTimeChoice[]>();
  const datedAppointments = appointments
    .filter((appointment): appointment is OpenTime =>
      Boolean(appointment.start),
    )
    .sort(
      (first, second) => Date.parse(first.start) - Date.parse(second.start),
    );
  for (const appointment of datedAppointments) {
    const day = formatWith(appointment.start, DATE_FORMAT.WEEKDAY);
    const times = timesByDay.get(day) ?? [];
    if (!times.some(({ identifier }) => identifier === appointment.start)) {
      times.push({
        appointment,
        identifier: appointment.start,
        label: labelOpenTime(appointment.start),
      });
    }
    timesByDay.set(day, times);
  }
  return [...timesByDay].map(([day, times]) => ({ day, times }));
};

export const findChosenOption = (options: Value, identifier: string): Value =>
  options.filter(({ id }) => id === identifier);

export const readChosenIdentifier = (value: Value): string =>
  String(value[0]?.id ?? "");
