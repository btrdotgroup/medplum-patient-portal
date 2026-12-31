import type { Nullable } from "../../types";

const RECORD_TITLE_ATTRIBUTE = "data-record-title";

export const buildRecordTitleProperties = (recordIdentifier?: string) =>
  recordIdentifier === undefined
    ? {}
    : { [RECORD_TITLE_ATTRIBUTE]: recordIdentifier, tabIndex: -1 };

export const findRecordTitle = (
  recordList: Nullable<HTMLElement>,
  recordIdentifier: string,
): Nullable<HTMLElement> =>
  Array.from(
    recordList?.querySelectorAll<HTMLElement>(`[${RECORD_TITLE_ATTRIBUTE}]`) ??
      [],
  ).find(
    (title) => title.getAttribute(RECORD_TITLE_ATTRIBUTE) === recordIdentifier,
  ) ?? null;
