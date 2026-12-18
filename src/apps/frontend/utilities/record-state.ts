import { isObject } from "@medplum/core";

import constant from "../constants";
import { writeStorageItem } from "./browser-storage";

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

let unsavedLastRecordIdentifier: string | undefined;

export const readLastRecordIdentifier = (): string | undefined =>
  sessionStorage.getItem(constant.LAST_RECORD_STORAGE_KEY) ??
  unsavedLastRecordIdentifier;

export const writeLastRecordIdentifier = (recordIdentifier: string) => {
  const isSaved = writeStorageItem(
    sessionStorage,
    constant.LAST_RECORD_STORAGE_KEY,
    recordIdentifier,
  );
  unsavedLastRecordIdentifier = isSaved ? undefined : recordIdentifier;
};
