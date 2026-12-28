import constant from "../constants";
import { DATE_FORMAT } from "../constants/date-format";
import { joinDetails } from "./detail-line";

const selectVisitDayFormat = (start: Date, today: Date) =>
  start.getFullYear() === today.getFullYear()
    ? DATE_FORMAT.MONTH_DAY
    : DATE_FORMAT.SHORT_DAY;

export const formatVisitStart = (start: Date, today: Date): string =>
  joinDetails(
    start.toLocaleDateString(
      constant.LOCALE,
      selectVisitDayFormat(start, today),
    ),
    start.toLocaleTimeString(constant.LOCALE, DATE_FORMAT.CLOCK_TIME),
  );
