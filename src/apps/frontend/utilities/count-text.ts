import type { Nullable } from "../types";

interface CountWords {
  none: string;
  plural: string;
  singular: string;
}

const MINUTE_COUNT_WORDS: CountWords = {
  none: "no time",
  plural: "minutes",
  singular: "minute",
};

export const describeCount = (
  count: Nullable<number>,
  { none, plural, singular }: CountWords,
): string => {
  if (!count) {
    return none;
  }
  return `${count} ${count === 1 ? singular : plural}`;
};

export const describeMinutes = (minutes: number): string =>
  describeCount(minutes, MINUTE_COUNT_WORDS);
