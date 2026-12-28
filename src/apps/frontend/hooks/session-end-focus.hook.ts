import { useEffect, type RefObject } from "react";

import { useAuthenticationContext } from "../contexts";

const useSessionEndFocus = (
  headingReference: RefObject<HTMLHeadingElement>,
) => {
  const { finishSessionEndFocus, isSessionEndFocusDue } =
    useAuthenticationContext();

  useEffect(() => {
    if (isSessionEndFocusDue) {
      headingReference.current?.focus();
      finishSessionEndFocus();
    }
  }, [finishSessionEndFocus, headingReference, isSessionEndFocusDue]);
};

export default useSessionEndFocus;
