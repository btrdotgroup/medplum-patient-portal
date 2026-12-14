import constant from "../constants";
import { DATE_FORMAT } from "../constants/date-format";
import { joinDetails } from "./detail-line";

export const formatVisitStart = (start: Date): string =>
  joinDetails(
    start.toLocaleDateString(constant.LOCALE, DATE_FORMAT.MONTH_DAY),
    start.toLocaleTimeString(constant.LOCALE, DATE_FORMAT.CLOCK_TIME),
  );
