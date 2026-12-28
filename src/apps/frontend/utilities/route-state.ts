import { isObject } from "@medplum/core";

export const hasRouteState = (
  state: unknown,
  expectedState: Readonly<Record<string, boolean>>,
): boolean =>
  typeof state === "object" &&
  state !== null &&
  Object.entries(expectedState).every(
    ([key, value]) => key in state && Reflect.get(state, key) === value,
  );

export const addRouteState = <AddedState extends object>(
  state: unknown,
  addedState: AddedState,
) => ({
  ...(isObject(state) ? state : undefined),
  ...addedState,
});
