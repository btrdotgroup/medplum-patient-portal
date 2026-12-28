import { useMemo, useState } from "react";
import { useLocation } from "react-router";

import { HEADING_FOCUS_STATE } from "../constants/routes";
import { useAuthenticationContext } from "../contexts";
import type { Nullable } from "../types";
import { addRouteState } from "../utilities";

const useStateAfterSignIn = (state: unknown) => {
  const { isUserAuthenticated } = useAuthenticationContext();
  const { key } = useLocation();
  const [visitorLocationKey, setVisitorLocationKey] =
    useState<Nullable<string>>(null);
  if (!isUserAuthenticated && visitorLocationKey !== key) {
    setVisitorLocationKey(key);
  }
  const hasSignedInHere = isUserAuthenticated && visitorLocationKey === key;

  return {
    hasSignedInHere,
    stateAfterSignIn: useMemo(
      () =>
        hasSignedInHere ? addRouteState(state, HEADING_FOCUS_STATE) : state,
      [hasSignedInHere, state],
    ),
  };
};

export default useStateAfterSignIn;
