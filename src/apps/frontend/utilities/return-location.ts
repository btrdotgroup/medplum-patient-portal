import { isObject } from "@medplum/core";
import { matchRoutes, type Location, type Path } from "react-router";

import routes, { PAGES_WITHOUT_SIGN_IN } from "../constants/routes";
import type { Nullable } from "../types";
import { addRecordIdentifier, readRecordIdentifier } from "./record-state";

interface ReturnLocation {
  path: Path;
  state: unknown;
}

interface ReturnLocationState {
  returnLocation: ReturnLocation;
}

interface RecordsOnScreen {
  lastPatientIdentifier: string | undefined;
  lastRecordIdentifier: string | undefined;
}

const PAGES_BEHIND_SIGN_IN = Object.values(routes)
  .filter((page) => !PAGES_WITHOUT_SIGN_IN.includes(page))
  .map((path) => ({ path }));

const isPageBehindSignIn = (pathname: string) =>
  matchRoutes(PAGES_BEHIND_SIGN_IN, { pathname }) !== null;

const isReturnLocation = (value: unknown): value is ReturnLocation =>
  isObject(value) &&
  isObject(value.path) &&
  typeof value.path.pathname === "string" &&
  typeof value.path.search === "string" &&
  typeof value.path.hash === "string" &&
  isPageBehindSignIn(value.path.pathname);

export const readReturnLocation = (state: unknown): Nullable<ReturnLocation> =>
  isObject(state) && isReturnLocation(state.returnLocation)
    ? state.returnLocation
    : null;

export const removeReturnLocation = (state: unknown) => {
  if (!isObject(state)) {
    return state;
  }
  const { returnLocation: _, ...rest } = state;
  return rest;
};

export const keepReturnLocation = (
  { hash, pathname, search, state }: Location,
  { lastPatientIdentifier, lastRecordIdentifier }: RecordsOnScreen,
): Nullable<ReturnLocationState> => {
  if (!isPageBehindSignIn(pathname)) {
    const returnLocation = readReturnLocation(state);
    return returnLocation ? { returnLocation } : null;
  }
  const path = { hash, pathname, search };
  if (lastPatientIdentifier === undefined) {
    return { returnLocation: { path, state } };
  }
  if (
    lastRecordIdentifier !== undefined &&
    lastRecordIdentifier !== lastPatientIdentifier
  ) {
    return null;
  }
  const keptState =
    readRecordIdentifier(state) === undefined
      ? addRecordIdentifier(state, lastPatientIdentifier)
      : state;
  return { returnLocation: { path, state: keptState } };
};
