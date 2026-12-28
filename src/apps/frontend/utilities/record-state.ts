import { isObject } from "@medplum/core";

import { addRouteState } from "./route-state";

export const readRecordIdentifier = (state: unknown): string | undefined =>
  isObject(state) && typeof state.recordIdentifier === "string"
    ? state.recordIdentifier
    : undefined;

export const addRecordIdentifier = (state: unknown, recordIdentifier: string) =>
  addRouteState(state, { recordIdentifier });
