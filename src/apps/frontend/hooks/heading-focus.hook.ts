import { useEffect, useRef } from "react";
import { useLocation } from "react-router";

import { HEADING_FOCUS_STATE } from "../constants/routes";
import { hasRouteState } from "../utilities";

const useHeadingFocus = () => {
  const { state } = useLocation();
  const headingReference = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (hasRouteState(state, HEADING_FOCUS_STATE)) {
      headingReference.current?.focus();
    }
  }, [state]);

  return headingReference;
};

export default useHeadingFocus;
