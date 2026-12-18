import { isObject } from "@medplum/core";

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
