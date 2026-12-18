import { isObject } from "@medplum/core";

import constant from "../constants";

export const readRecordIdentifier = (state: unknown): string | undefined =>
  isObject(state) && typeof state.recordIdentifier === "string"
    ? state.recordIdentifier
    : undefined;

export const addRecordIdentifier = (
  state: unknown,
  recordIdentifier: string,
) => ({
  ...(isObject(state) ? state : undefined),
  recordIdentifier,
});

export const readLastRecordIdentifier = (): string | undefined =>
  sessionStorage.getItem(constant.LAST_RECORD_STORAGE_KEY) ?? undefined;

export const writeLastRecordIdentifier = (recordIdentifier: string) =>
  sessionStorage.setItem(constant.LAST_RECORD_STORAGE_KEY, recordIdentifier);
