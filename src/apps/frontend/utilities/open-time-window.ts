import type { OpenTimeWindow } from "../types";

const OPEN_TIME_DAYS = 14;

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

export const readOpenTimeWindow = (start = new Date()): OpenTimeWindow => ({
  end: new Date(start.getTime() + OPEN_TIME_DAYS * DAY_IN_MILLISECONDS),
  start,
});
