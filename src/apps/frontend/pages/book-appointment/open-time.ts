import type { Appointment } from "@medplum/fhirtypes";
import type { Value } from "baseui/select";

import constant from "../../constants";
import { DATE_FORMAT } from "../../constants/date-format";
import type { OpenTime } from "../../types";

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

const formatWith = (start: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(constant.LOCALE, options).format(new Date(start));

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
        label: formatWith(appointment.start, DATE_FORMAT.CLOCK_TIME),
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
