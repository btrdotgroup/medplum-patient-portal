export const hasRouteState = (
  state: unknown,
  expectedState: Readonly<Record<string, boolean>>,
): boolean =>
  typeof state === "object" &&
  state !== null &&
  Object.entries(expectedState).every(
    ([key, value]) => key in state && Reflect.get(state, key) === value,
  );
